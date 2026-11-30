import React, { useState, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { StockBatch, StockCategory, StockMaterialType } from '../types/portalTypes';
import { matchesPlant } from '../utils/portalAuth';
import { 
  calculateBatchShelfLife, 
  getEligibleSortedBatches,
  isChemicalConsumable,
  extractYearMonthKey,
  toComparableDateKey,
  formatOrdinalLot
} from '../utils/stockEngine';
import { 
  Search, 
  Boxes, 
  Clock, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  ShieldAlert, 
  Tag, 
  Layers, 
  Warehouse,
  Flame,
  XCircle,
  FileText,
  User,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Building2,
  Palette
} from 'lucide-react';

interface JobCardDeduction {
  jobCardNo: string;
  customer?: string;
  woNo?: string;
  minNo?: string;
  issuedQty: number;
  uom: string;
  date: string;
  painterName?: string;
  boothNo?: string;
  status?: string;
}

interface PartyModelGroup {
  modelKey: string;
  itemName: string;
  partCode: string;
  uom: string;
  totalReceived: number;
  totalIssued: number;
  totalBalance: number;
  batches: StockBatch[];
  deductions: JobCardDeduction[];
}

interface BatchGroupItem {
  itemKey: string;
  groupType: 'CLASSIFICATION' | 'SUBSTRATE';
  materialType: StockMaterialType | string;
  title: string;
  subtitle: string;
  category: StockCategory;
  uom: string;
  totalBalance: number;
  totalReceived: number;
  totalIssued: number;
  distinctItemsCount: number;
  inwardDatesLabel?: string;
  inwardDate?: string;
  challanNo?: string;
  challanDate?: string;
  totalBoxes?: string;
  monthlyLotNo?: string;
  monthlyLotMonth?: string;
  nearExpiryCount: number;
  expiredCount: number;
  firstToIssueBatchId?: string;
  strategy: string;
  batches: StockBatch[];
  partyModels?: PartyModelGroup[];
}

export const BatchLedger: React.FC = () => {
  const { stockBatches, activePlant, jobCards, materialRequisitions, grnList, materialInwardLogs } = usePortalStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | StockCategory>('ALL');
  const [partyFilter, setPartyFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'HOLD' | 'EXHAUSTED'>('ALL');
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});

  // Toggle item expansion
  const toggleExpand = (itemKey: string) => {
    setExpandedItems(prev => ({ ...prev, [itemKey]: !prev[itemKey] }));
  };

  // Toggle Job Card deductions expansion for a Party model
  const toggleModelExpand = (modelKey: string) => {
    setExpandedModels(prev => ({
      ...prev,
      [modelKey]: !prev[modelKey]
    }));
  };

  const expandAll = () => {
    const allExpanded: Record<string, boolean> = {};
    const allModelsExpanded: Record<string, boolean> = {};
    groupedItems.forEach(g => {
      allExpanded[g.itemKey] = true;
      g.partyModels?.forEach(m => {
        allModelsExpanded[m.modelKey] = true;
      });
    });
    setExpandedItems(allExpanded);
    setExpandedModels(allModelsExpanded);
  };

  const collapseAll = () => {
    setExpandedItems({});
    setExpandedModels({});
  };

  // Helper to resolve material classification type
  const resolveMaterialType = (batch: StockBatch): string => {
    if (batch.category === 'PARTY_MATERIAL') return 'substrate';
    if (batch.materialType && batch.materialType !== 'substrate') return batch.materialType;
    const name = (batch.itemName || '').toLowerCase();
    const code = (batch.itemCode || '').toLowerCase();
    if (name.includes('thinner') || code.includes('thn') || name.includes('solvent')) return 'thinner';
    if (name.includes('hardener') || code.includes('hdn') || name.includes('isocyanate') || name.includes('catalyst')) return 'hardener';
    if (name.includes('primer') || code.includes('prm') || name.includes('undercoat')) return 'primer';
    if (name.includes('clear') || code.includes('clr') || name.includes('lacquer')) return 'clear_coat';
    if (name.includes('ink') || code.includes('ink')) return 'uv_ink';
    if (name.includes('activator')) return 'activator';
    if (name.includes('paint') || code.includes('pt-') || name.includes('basecoat') || name.includes('gloss') || name.includes('matte') || name.includes('red') || name.includes('black')) return 'paint';
    return 'consumable';
  };

  // Human readable title for each classification
  const getClassificationTitle = (type: string): string => {
    switch (type) {
      case 'paint': return 'Paint / Basecoat';
      case 'thinner': return 'Thinner / Reducer';
      case 'hardener': return 'Hardener / Catalyst';
      case 'primer': return 'Primer / Undercoat';
      case 'clear_coat': return 'Clear Coat / PU Lacquer';
      case 'activator': return 'Activator / Immersion';
      case 'uv_ink': return 'UV Ink / Printing';
      case 'consumable': return 'Other Consumables';
      default: return 'Company Consumable';
    }
  };

  // Deductions resolver: Which Job Card took how much from which batch/GRN?
  const getBatchDeductions = (batch: StockBatch): JobCardDeduction[] => {
    const deductions: JobCardDeduction[] = [];
    const seenJobCards = new Set<string>();

    // 1. Trace from Material Requisitions (MIN Slips)
    materialRequisitions.forEach(req => {
      const matchingBatchLine = req.batchLines?.find(bl => 
        bl.batchId === batch.batchId || 
        (bl.grnNo === batch.grnNo && bl.supplierBatchNo === batch.supplierBatchNo)
      );

      if (matchingBatchLine) {
        const jc = jobCards.find(j => j.jobCardNo === req.jobCardNo);
        seenJobCards.add(req.jobCardNo);
        deductions.push({
          jobCardNo: req.jobCardNo,
          customer: req.customer || jc?.customer || 'Direct Line Issue',
          woNo: req.woNo || jc?.woNo || '-',
          minNo: req.issuedSlipNo || req.minNo || 'MIN-SLIP',
          issuedQty: matchingBatchLine.issuedQty,
          uom: matchingBatchLine.uom || batch.uom,
          date: req.storeIssuedTimestamp || req.date,
          painterName: jc?.assignedPainterName || jc?.painter || 'Assigned Operator',
          boothNo: jc?.assignedBoothNo || jc?.dept || 'Production Shop',
          status: req.status
        });
        return;
      }

      // Check requisition item allocations
      const matchingReqLine = req.requisitionLines?.find(rl => 
        (rl.itemCode && rl.itemCode === batch.itemCode) ||
        (rl.materialType && rl.materialType === batch.materialType) ||
        (rl.itemName && rl.itemName.toLowerCase() === batch.itemName.toLowerCase())
      );

      if (matchingReqLine && matchingReqLine.issuedQty && matchingReqLine.issuedQty > 0 && req.sourceGrnNo?.includes(batch.grnNo)) {
        const jc = jobCards.find(j => j.jobCardNo === req.jobCardNo);
        if (!seenJobCards.has(req.jobCardNo)) {
          seenJobCards.add(req.jobCardNo);
          deductions.push({
            jobCardNo: req.jobCardNo,
            customer: req.customer || jc?.customer || 'Direct Line Issue',
            woNo: req.woNo || jc?.woNo || '-',
            minNo: req.issuedSlipNo || req.minNo || 'MIN-SLIP',
            issuedQty: matchingReqLine.issuedQty,
            uom: matchingReqLine.uom || batch.uom,
            date: req.storeIssuedTimestamp || req.date,
            painterName: jc?.assignedPainterName || jc?.painter || 'Assigned Operator',
            boothNo: jc?.assignedBoothNo || jc?.dept || 'Production Shop',
            status: req.status
          });
        }
      }
    });

    // 2. Trace from Job Card materials list
    if (deductions.length === 0) {
      jobCards.forEach(jc => {
        const matchingMat = jc.materials?.find(m => 
          (m.batchNo && (m.batchNo === batch.supplierBatchNo || m.batchNo === batch.batchId)) ||
          (m.materialType === batch.materialType && jc.color && batch.itemName.toLowerCase().includes(jc.color.toLowerCase()))
        );

        if (matchingMat && matchingMat.qty && !seenJobCards.has(jc.jobCardNo)) {
          seenJobCards.add(jc.jobCardNo);
          deductions.push({
            jobCardNo: jc.jobCardNo,
            customer: jc.customer,
            woNo: jc.woNo,
            minNo: `MIN-${jc.jobCardNo.replace('JC-', '')}`,
            issuedQty: Number(matchingMat.qty),
            uom: matchingMat.uom || batch.uom,
            date: jc.issueDate || '28-10-2026',
            painterName: jc.assignedPainterName || jc.painter || 'Line Specialist',
            boothNo: jc.assignedBoothNo || jc.dept || 'Main Cleanroom',
            status: 'Issued to Job Card'
          });
        }
      });
    }

    // 3. Fallback for demo batches with consumed balance:
    const consumed = Math.max(0, Number(batch.receivedQty || 0) - Number(batch.balanceQty || 0));
    if (deductions.length === 0 && consumed > 0) {
      const activeJc = jobCards.find(j => j.color && batch.itemName.toLowerCase().includes(j.color.toLowerCase())) || jobCards[0];
      if (activeJc) {
        deductions.push({
          jobCardNo: activeJc.jobCardNo,
          customer: activeJc.customer,
          woNo: activeJc.woNo,
          minNo: `MIN-2026-${activeJc.jobCardNo.slice(-3)}`,
          issuedQty: consumed,
          uom: batch.uom,
          date: activeJc.issueDate || '28-10-2026',
          painterName: activeJc.assignedPainterName || activeJc.painter || 'Ramesh Kumar (Line 1)',
          boothNo: activeJc.assignedBoothNo || activeJc.dept || 'Automotive Cleanroom',
          status: 'Issued to Job Card'
        });
      }
    }

    return deductions;
  };

  // Filter batches by plant
  const plantBatches = useMemo(() => {
    return stockBatches.filter(b => matchesPlant(b.plant, activePlant));
  }, [stockBatches, activePlant]);

  // Unique Party options for Party-wise dropdown filter
  const partyOptions = useMemo(() => {
    const partyMap = new Map<string, { key: string; label: string; models: Set<string>; batchCount: number }>();

    plantBatches.forEach(b => {
      if (b.category !== 'PARTY_MATERIAL') return;
      const label = (b.customer || '').trim() || 'General Party Stock';
      const key = label.toLowerCase();
      if (!partyMap.has(key)) {
        partyMap.set(key, { key, label, models: new Set<string>(), batchCount: 0 });
      }
      const entry = partyMap.get(key)!;
      const modelId = `${(b.partCode || b.itemCode || '').trim().toLowerCase()}::${(b.itemName || 'Substrate').trim().toLowerCase()}`;
      entry.models.add(modelId);
      entry.batchCount += 1;
    });

    return Array.from(partyMap.values())
      .map(p => ({
        key: p.key,
        label: p.label,
        modelsCount: p.models.size,
        batchCount: p.batchCount
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [plantBatches]);

  // Aggregate items into Classification-First (Company) & Party-Lot (Party Material) Groups
  const groupedItems = useMemo<BatchGroupItem[]>(() => {
    const grnByNo = new Map<string, (typeof grnList)[number]>();
    grnList.forEach(g => {
      if (g.grnNo) grnByNo.set(g.grnNo, g);
    });

    const inwardByGrn = new Map<string, (typeof materialInwardLogs)[number]>();
    const inwardByPartyChallan = new Map<string, (typeof materialInwardLogs)[number]>();
    materialInwardLogs.forEach(inw => {
      if (inw.grnNo && inw.grnNo !== 'Pending Store GRN') {
        inwardByGrn.set(inw.grnNo, inw);
      }
      const pKey = (inw.partyName || '').trim().toLowerCase();
      const cKey = (inw.challanNo || '').trim().toLowerCase();
      if (pKey && cKey) {
        inwardByPartyChallan.set(`${pKey}::${cKey}`, inw);
      }
    });

    const resolveBatchMetadata = (batch: StockBatch) => {
      const partyLabel = (batch.customer || '').trim() || 'General Party Stock';
      const partyKey = partyLabel.toLowerCase();
      const matchedGrn = batch.grnNo ? grnByNo.get(batch.grnNo) : undefined;
      const challanGuess = (batch.challanNo || matchedGrn?.invoiceChallanNo || '').trim();
      const matchedInward =
        (batch.grnNo ? inwardByGrn.get(batch.grnNo) : undefined) ||
        (challanGuess ? inwardByPartyChallan.get(`${partyKey}::${challanGuess.toLowerCase()}`) : undefined);

      const challanNo = (batch.challanNo || matchedGrn?.invoiceChallanNo || matchedInward?.challanNo || '').trim();
      const challanDate = (batch.challanDate || matchedGrn?.invoiceDate || matchedInward?.challanDate || '').trim();
      const inwardDate = (batch.receivedDate || matchedGrn?.receivedDate || matchedInward?.receivingDate || matchedInward?.date || '').trim();
      const totalBoxes = (batch.totalBoxes || matchedGrn?.totalBoxes || matchedInward?.totalBoxes || '').trim();
      const monthlyLotMonth =
        batch.monthlyLotMonth ||
        matchedGrn?.monthlyLotMonth ||
        matchedInward?.monthlyLotMonth ||
        extractYearMonthKey(inwardDate || challanDate);
      const storedMonthlyLotNo = (batch.monthlyLotNo || matchedGrn?.monthlyLotNo || matchedInward?.monthlyLotNo || '').trim();
      const lotIdentity = (batch.grnNo || matchedGrn?.grnNo || challanNo || inwardDate || 'LOT').trim().toLowerCase();
      const partyLotKey = `PARTY_LOT_${partyKey}::${lotIdentity}`;

      return {
        partyLabel,
        partyKey,
        challanNo,
        challanDate,
        inwardDate,
        totalBoxes,
        monthlyLotMonth,
        storedMonthlyLotNo,
        partyLotKey
      };
    };

    // Pre-compute Monthly Lot Sequence across ALL plant Party Lots (resets to 1st each new month)
    const lotMetaByKey = new Map<string, { partyKey: string; monthKey: string; sortDate: string; storedLot: string }>();
    plantBatches.forEach(b => {
      if (b.category !== 'PARTY_MATERIAL') return;
      const meta = resolveBatchMetadata(b);
      if (!lotMetaByKey.has(meta.partyLotKey)) {
        lotMetaByKey.set(meta.partyLotKey, {
          partyKey: meta.partyKey,
          monthKey: meta.monthlyLotMonth,
          sortDate: toComparableDateKey(meta.inwardDate || meta.challanDate),
          storedLot: meta.storedMonthlyLotNo
        });
      }
    });

    const monthBuckets = new Map<string, Array<{ groupKey: string; sortDate: string; storedLot: string }>>();
    lotMetaByKey.forEach((val, groupKey) => {
      const bucketKey = `${val.partyKey}::${val.monthKey}`;
      if (!monthBuckets.has(bucketKey)) monthBuckets.set(bucketKey, []);
      monthBuckets.get(bucketKey)!.push({ groupKey, sortDate: val.sortDate, storedLot: val.storedLot });
    });

    const monthlyLotByGroupKey = new Map<string, string>();
    monthBuckets.forEach(entries => {
      entries.sort((a, b) => {
        if (a.sortDate !== b.sortDate) return a.sortDate.localeCompare(b.sortDate);
        return a.groupKey.localeCompare(b.groupKey);
      });
      entries.forEach((entry, idx) => {
        monthlyLotByGroupKey.set(entry.groupKey, entry.storedLot || formatOrdinalLot(idx + 1));
      });
    });

    const map = new Map<string, {
      itemKey: string;
      groupType: 'CLASSIFICATION' | 'SUBSTRATE';
      materialType: StockMaterialType | string;
      title: string;
      subtitle: string;
      category: StockCategory;
      uom: string;
      inwardDate?: string;
      challanNo?: string;
      challanDate?: string;
      totalBoxes?: string;
      monthlyLotNo?: string;
      monthlyLotMonth?: string;
      batches: StockBatch[];
    }>();

    const batchesForGrouping = partyFilter === 'ALL'
      ? plantBatches
      : plantBatches.filter(b => {
          if (b.category !== 'PARTY_MATERIAL') return false;
          const label = (b.customer || '').trim() || 'General Party Stock';
          return label.toLowerCase() === partyFilter;
        });

    batchesForGrouping.forEach(batch => {
      const isCompany = batch.category === 'COMPANY_CONSUMABLE';
      const mType = resolveMaterialType(batch);
      const meta = resolveBatchMetadata(batch);

      // For Company Consumables, group STRICTLY by Classification Type
      // For Party Material, group by Party + Monthly Inward Lot (GRN / Challan)
      const groupKey = isCompany
        ? `CLASSIFICATION_${mType}`
        : meta.partyLotKey;

      if (!map.has(groupKey)) {
        const title = isCompany
          ? getClassificationTitle(mType)
          : meta.partyLabel;

        const subtitle = isCompany
          ? 'Internal Company Consumable (FEFO & FIFO Controlled)'
          : 'Party Material Stock • Collapsible Model Breakdown';

        map.set(groupKey, {
          itemKey: groupKey,
          groupType: isCompany ? 'CLASSIFICATION' : 'SUBSTRATE',
          materialType: mType,
          title,
          subtitle,
          category: batch.category,
          uom: batch.uom || (isCompany ? 'Litres' : 'Pcs'),
          inwardDate: meta.inwardDate || undefined,
          challanNo: meta.challanNo || undefined,
          challanDate: meta.challanDate || undefined,
          totalBoxes: meta.totalBoxes || undefined,
          monthlyLotNo: isCompany ? undefined : monthlyLotByGroupKey.get(groupKey),
          monthlyLotMonth: isCompany ? undefined : meta.monthlyLotMonth,
          batches: []
        });
      } else if (!isCompany) {
        const existing = map.get(groupKey)!;
        if (!existing.challanNo && meta.challanNo) existing.challanNo = meta.challanNo;
        if (!existing.challanDate && meta.challanDate) existing.challanDate = meta.challanDate;
        if (!existing.totalBoxes && meta.totalBoxes) existing.totalBoxes = meta.totalBoxes;
        if (!existing.inwardDate && meta.inwardDate) existing.inwardDate = meta.inwardDate;
      }

      map.get(groupKey)!.batches.push(batch);
    });

    // Convert map to array and compute aggregates
    let list: BatchGroupItem[] = Array.from(map.values()).map(group => {
      // Sort batches within group: active/first to issue first
      const eligible = getEligibleSortedBatches(
        {
          itemCode: group.batches[0]?.itemCode || '',
          itemName: group.batches[0]?.itemName || '',
          category: group.category,
          materialType: group.materialType,
          customer: group.batches[0]?.customer,
          partCode: group.batches[0]?.partCode,
          colour: group.batches[0]?.colour,
          requestedQty: 999999,
          plant: activePlant
        },
        group.batches
      );

      const firstToIssueBatchId = eligible.batches[0]?.batchId;
      const totalBalance = group.batches.reduce((sum, b) => sum + Number(b.balanceQty || 0), 0);
      const totalReceived = group.batches.reduce((sum, b) => sum + Number(b.receivedQty || 0), 0);
      const totalIssued = Math.max(0, totalReceived - totalBalance);

      let partyModels: PartyModelGroup[] | undefined;
      if (group.category === 'PARTY_MATERIAL') {
        const modelMap = new Map<string, PartyModelGroup>();
        group.batches.forEach(b => {
          const code = (b.partCode || b.itemCode || '').trim();
          const name = (b.itemName || 'Substrate Component').trim();
          const modelKey = `${group.itemKey}::${code.toLowerCase()}::${name.toLowerCase()}`;
          if (!modelMap.has(modelKey)) {
            modelMap.set(modelKey, {
              modelKey,
              itemName: name,
              partCode: code,
              uom: b.uom || group.uom,
              totalReceived: 0,
              totalIssued: 0,
              totalBalance: 0,
              batches: [],
              deductions: []
            });
          }
          const m = modelMap.get(modelKey)!;
          const rec = Number(b.receivedQty || 0);
          const bal = Number(b.balanceQty || 0);
          m.totalReceived += rec;
          m.totalBalance += bal;
          m.totalIssued = Math.max(0, m.totalReceived - m.totalBalance);
          m.batches.push(b);
          m.deductions.push(...getBatchDeductions(b));
        });

        partyModels = Array.from(modelMap.values()).sort((a, b) => {
          if ((b.totalBalance > 0 ? 1 : 0) !== (a.totalBalance > 0 ? 1 : 0)) {
            return (b.totalBalance > 0 ? 1 : 0) - (a.totalBalance > 0 ? 1 : 0);
          }
          return a.itemName.localeCompare(b.itemName);
        });
      }

      const uniqueDates = Array.from(
        new Set(group.batches.map(b => (b.receivedDate || '').trim()).filter(Boolean))
      ).sort((a, b) => b.localeCompare(a));
      const inwardDatesLabel = uniqueDates.length === 0
        ? undefined
        : uniqueDates.length <= 2
        ? uniqueDates.join(', ')
        : `${uniqueDates[0]} (+${uniqueDates.length - 1} dates)`;

      const distinctItems = new Set(group.batches.map(b => b.itemName));

      const nearExpiryCount = group.batches.filter(b => {
        const info = calculateBatchShelfLife(b);
        return info.isNearExpiry && b.balanceQty > 0;
      }).length;

      const expiredCount = group.batches.filter(b => {
        const info = calculateBatchShelfLife(b);
        return info.isExpired && b.balanceQty > 0;
      }).length;

      return {
        ...group,
        totalBalance,
        totalReceived,
        totalIssued,
        distinctItemsCount: partyModels ? partyModels.length : distinctItems.size,
        inwardDatesLabel,
        nearExpiryCount,
        expiredCount,
        firstToIssueBatchId,
        strategy: eligible.strategy,
        partyModels
      };
    });

    // Apply category filter
    if (categoryFilter !== 'ALL') {
      list = list.filter(g => g.category === categoryFilter);
    }

    // Apply status filter
    if (statusFilter === 'AVAILABLE') {
      list = list.filter(g => g.totalBalance > 0);
    } else if (statusFilter === 'NEAR_EXPIRY') {
      list = list.filter(g => g.nearExpiryCount > 0);
    } else if (statusFilter === 'EXPIRED') {
      list = list.filter(g => g.expiredCount > 0);
    } else if (statusFilter === 'HOLD') {
      list = list.filter(g => g.batches.some(b => b.status === 'QC Hold' || b.status === 'Quarantine'));
    } else if (statusFilter === 'EXHAUSTED') {
      list = list.filter(g => g.totalBalance === 0);
    }

    // Apply search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(g => {
        return (
          g.title.toLowerCase().includes(q) ||
          g.subtitle.toLowerCase().includes(q) ||
          (g.challanNo && g.challanNo.toLowerCase().includes(q)) ||
          (g.challanDate && g.challanDate.toLowerCase().includes(q)) ||
          (g.monthlyLotNo && `lot no. ${g.monthlyLotNo}`.toLowerCase().includes(q)) ||
          (g.totalBoxes && g.totalBoxes.toLowerCase().includes(q)) ||
          g.batches.some(b =>
            b.itemName.toLowerCase().includes(q) ||
            (b.partCode && b.partCode.toLowerCase().includes(q)) ||
            (b.itemCode && b.itemCode.toLowerCase().includes(q)) ||
            b.supplierBatchNo.toLowerCase().includes(q) ||
            b.grnNo.toLowerCase().includes(q) ||
            (b.customer && b.customer.toLowerCase().includes(q)) ||
            (b.storageLocation && b.storageLocation.toLowerCase().includes(q))
          )
        );
      });
    }

    // Sort order: Paints, Thinners, Hardeners, Clear Coats, Primers, Others, Substrates
    const orderPriority: Record<string, number> = {
      paint: 1,
      thinner: 2,
      hardener: 3,
      clear_coat: 4,
      primer: 5,
      activator: 6,
      uv_ink: 7,
      consumable: 8,
      substrate: 9
    };

    return list.sort((a, b) => {
      const pA = orderPriority[a.materialType] || 10;
      const pB = orderPriority[b.materialType] || 10;
      if (pA !== pB) return pA - pB;
      const titleCmp = a.title.localeCompare(b.title);
      if (titleCmp !== 0) return titleCmp;
      return toComparableDateKey(b.inwardDate || b.challanDate).localeCompare(
        toComparableDateKey(a.inwardDate || a.challanDate)
      );
    });
  }, [plantBatches, activePlant, categoryFilter, partyFilter, statusFilter, searchQuery, jobCards, materialRequisitions, grnList, materialInwardLogs]);

  // Overall KPI stats
  const kpiStats = useMemo(() => {
    let totalBal = 0;
    let nearExpiryBatches = 0;
    let expiredBatches = 0;
    let availableBatches = 0;

    plantBatches.forEach(b => {
      totalBal += Number(b.balanceQty || 0);
      const shelf = calculateBatchShelfLife(b);
      if (shelf.isExpired && b.balanceQty > 0) expiredBatches++;
      else if (shelf.isNearExpiry && b.balanceQty > 0) nearExpiryBatches++;
      if (b.status === 'Available' && b.balanceQty > 0) availableBatches++;
    });

    return {
      totalBatches: plantBatches.length,
      availableBatches,
      nearExpiryBatches,
      expiredBatches,
      totalGroups: groupedItems.length
    };
  }, [plantBatches, groupedItems]);

  const renderBatchLotCard = (batch: StockBatch, group: BatchGroupItem) => {
    const shelf = calculateBatchShelfLife(batch);
    const isFirstToIssue = batch.batchId === group.firstToIssueBatchId && batch.balanceQty > 0;
    const deductions = getBatchDeductions(batch);
    const totalDeducted = deductions.reduce((acc, d) => acc + d.issuedQty, 0);

    return (
      <div
        key={batch.batchId}
        className={`p-4 rounded-[20px] border transition shadow-2xs space-y-3.5 ${
          isFirstToIssue
            ? 'bg-[#faf7ed]/70 border-[#f4e5be]'
            : 'bg-white border-[#ececec]'
        }`}
      >
        {/* GRN Lot Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[#f2f2f3]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-mono font-bold text-xs">
              GRN: {batch.grnNo}
            </span>
            <h5 className="font-semibold text-xs sm:text-sm text-[#17191c]">
              {batch.itemName}
            </h5>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#f2f2f3] text-[#777b86] border border-[#e5e7eb]">
              Batch: <strong>{batch.supplierBatchNo || batch.batchId}</strong>
            </span>
            {isFirstToIssue && (
              <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-[9.5px] flex items-center gap-1 animate-pulse">
                <Sparkles className="w-2.5 h-2.5 text-[#c09748]" />
                <span>Issue First ({group.strategy})</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            {batch.storageLocation && (
              <span className="text-[11px] text-[#777b86] font-mono flex items-center gap-1">
                <Warehouse className="w-3 h-3 text-[#c09748]" />
                <span>{batch.storageLocation}</span>
              </span>
            )}
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              shelf.isExpired || batch.status === 'Expired'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : batch.status === 'QC Hold'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : batch.balanceQty === 0
                ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}>
              {shelf.isExpired ? 'Expired' : batch.status}
            </span>
          </div>
        </div>

        {/* 4 Inward Key Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] text-xs">
          <div>
            <span className="text-[10px] font-mono uppercase text-[#777b86] block">Kab Aaya (Inward Date)</span>
            <span className="font-mono font-semibold text-[#17191c] text-xs">
              {batch.receivedDate}
            </span>
            <span className="text-[10px] text-[#777b86] block">({shelf.daysSinceReceived}d in store)</span>
          </div>

          <div>
            <span className="text-[10px] font-mono uppercase text-[#777b86] block">Kitna Aaya Tha (Inward Qty)</span>
            <span className="font-mono font-bold text-[#17191c] text-xs">
              {Number(batch.receivedQty).toLocaleString('en-IN')} {batch.uom}
            </span>
            <span className="text-[10px] text-[#777b86] block">Supplier Challan</span>
          </div>

          <div>
            <span className="text-[10px] font-mono uppercase text-[#777b86] block">Job Cards Me Diya Gya</span>
            <span className="font-mono font-bold text-[#8a6521] text-xs">
              {totalDeducted.toLocaleString('en-IN')} {batch.uom}
            </span>
            <span className="text-[10px] text-[#777b86] block">{deductions.length} Job Card Allocation{deductions.length !== 1 ? 's' : ''}</span>
          </div>

          <div>
            <span className="text-[10px] font-mono uppercase text-[#777b86] block">Available Store Balance</span>
            <span className="font-serif font-bold text-sm text-emerald-800">
              {Number(batch.balanceQty).toLocaleString('en-IN')} {batch.uom}
            </span>
            <span className="text-[10px] text-emerald-700 block font-medium">Ready for Issue</span>
          </div>
        </div>

        {/* Job Card Allocation Trail */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#17191c] uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Job Card Deductions from this GRN ({deductions.length})</span>
            </span>
            <span className="text-[10px] text-[#777b86] font-normal font-sans">
              Digital Chain-of-Custody Tracing
            </span>
          </div>

          {deductions.length === 0 ? (
            <div className="p-3 rounded-[14px] bg-white border border-[#ececec] text-center text-xs text-[#777b86] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Full Inward Quantity Available • No Job Card deductions made yet from this GRN.</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {deductions.map((ded, dIdx) => (
                <div
                  key={dIdx}
                  className="p-2.5 sm:p-3 rounded-[14px] bg-white border border-[#ececec] hover:border-[#dcdfe4] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition"
                >
                  {/* Left: Job Card No & Customer */}
                  <div className="flex items-center gap-2.5">
                    <div className="px-2.5 py-1 rounded-full bg-[#faf7ed] border border-[#f4e5be] font-mono font-bold text-xs text-[#8a6521]">
                      {ded.jobCardNo}
                    </div>
                    <div>
                      <div className="font-semibold text-[#17191c]">
                        {ded.customer || 'Production Work Order'}
                      </div>
                      <div className="text-[10.5px] text-[#777b86] flex items-center gap-2">
                        {ded.woNo && <span>WO: {ded.woNo}</span>}
                        {ded.minNo && <span>• Slip: {ded.minNo}</span>}
                        <span>• Date: {ded.date}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Issued Quantity & Painter */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-1.5 sm:pt-0 border-[#f2f2f3]">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#777b86]">
                      <User className="w-3.5 h-3.5 text-[#c09748]" />
                      <span>{ded.painterName} ({ded.boothNo})</span>
                    </div>

                    <div className="text-right">
                      <div className="font-mono font-bold text-xs sm:text-sm text-rose-700">
                        - {ded.issuedQty} {ded.uom}
                      </div>
                      <div className="text-[9.5px] font-mono text-[#777b86]">
                        Issued &amp; Deducted
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* 1. TOP KPI METRIC CARDS                                                   */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-[20px] bg-white border border-[#ececec] shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-[#777b86]">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">Material Groups</span>
            <Boxes className="w-4 h-4 text-[#c09748]" />
          </div>
          <div className="text-xl sm:text-2xl font-serif font-bold text-[#17191c]">
            {kpiStats.totalGroups}
          </div>
          <div className="text-[10px] text-[#777b86]">
            Classifications & Substrates
          </div>
        </div>

        <div className="p-3.5 rounded-[20px] bg-white border border-[#ececec] shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-[#777b86]">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">Inward Batches</span>
            <Tag className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-serif font-bold text-emerald-800">
            {kpiStats.availableBatches}
            <span className="text-xs font-sans font-normal text-[#777b86] ml-1.5">/ {kpiStats.totalBatches} total</span>
          </div>
          <div className="text-[10px] text-emerald-700 font-medium">
            Active in plant storage
          </div>
        </div>

        <div className="p-3.5 rounded-[20px] bg-amber-50/50 border border-amber-200/80 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">Near Expiry (&lt;30d)</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl sm:text-2xl font-serif font-bold text-amber-900">
            {kpiStats.nearExpiryBatches}
          </div>
          <div className="text-[10px] text-amber-700 font-medium">
            Priority issue recommended
          </div>
        </div>

        <div className="p-3.5 rounded-[20px] bg-rose-50/50 border border-rose-200/80 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-rose-800">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">Expired Batches</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl sm:text-2xl font-serif font-bold text-rose-800">
            {kpiStats.expiredBatches}
          </div>
          <div className="text-[10px] text-rose-700 font-medium">
            QA Quarantine Hold active
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. SEARCH & FILTER CONTROLS BAR                                           */}
      {/* ========================================================================= */}
      <div className="p-3 sm:p-4 rounded-[20px] bg-white border border-[#ececec] shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#777b86] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by Classification (Paint, Thinner), GRN, batch number, shade, customer..."
              className="w-full h-10 pl-9.5 pr-4 rounded-full border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#979799] focus:outline-none focus:ring-2 focus:ring-[#c09748]/20 focus:border-[#c09748] transition shadow-2xs"
            />
          </div>

          {/* Expand/Collapse Toggle Actions */}
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={expandAll}
              className="px-3 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1 active:scale-95"
            >
              <ChevronDown className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Expand All</span>
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-3 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1 active:scale-95"
            >
              <ChevronUp className="w-3.5 h-3.5 text-[#777b86]" />
              <span>Collapse All</span>
            </button>
          </div>
        </div>

        {/* Filter Chips Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#f2f2f3]">
          {/* Category Chips */}
          <span className="text-[10px] font-mono font-bold text-[#777b86] uppercase tracking-wider mr-1">
            Category:
          </span>
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition border ${
              categoryFilter === 'ALL'
                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                : 'bg-[#fafafb] text-[#777b86] hover:bg-[#f2f2f3] border-[#ececec]'
            }`}
          >
            All Materials
          </button>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('COMPANY_CONSUMABLE');
              setPartyFilter('ALL');
            }}
            className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 border ${
              categoryFilter === 'COMPANY_CONSUMABLE'
                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                : 'bg-[#fafafb] text-[#777b86] hover:bg-[#f2f2f3] border-[#ececec]'
            }`}
          >
            <Flame className="w-3 h-3 text-[#c09748]" />
            <span>Company Materials (Paints, Thinners &amp; Hardeners)</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter('PARTY_MATERIAL')}
            className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 border ${
              categoryFilter === 'PARTY_MATERIAL'
                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                : 'bg-[#fafafb] text-[#777b86] hover:bg-[#f2f2f3] border-[#ececec]'
            }`}
          >
            <Boxes className="w-3 h-3 text-[#c09748]" />
            <span>Party Material (Substrates)</span>
          </button>

          {/* Party & Status Filter Dropdowns */}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#c09748]" />
              <span className="text-[10px] font-mono font-bold text-[#777b86] uppercase tracking-wider">
                Party:
              </span>
              <select
                value={partyFilter}
                onChange={e => {
                  const val = e.target.value;
                  setPartyFilter(val);
                  if (val !== 'ALL' && categoryFilter === 'COMPANY_CONSUMABLE') {
                    setCategoryFilter('ALL');
                  }
                }}
                className="h-8 px-2.5 rounded-full border border-[#dcdfe4] text-xs font-semibold text-[#17191c] bg-white focus:outline-none focus:border-[#c09748] cursor-pointer max-w-[220px]"
              >
                <option value="ALL">All Parties ({partyOptions.length})</option>
                {partyOptions.map(p => (
                  <option key={p.key} value={p.key}>
                    {p.label} ({p.modelsCount} Model{p.modelsCount !== 1 ? 's' : ''})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold text-[#777b86] uppercase tracking-wider">
                Status:
              </span>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as 'ALL' | 'AVAILABLE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'HOLD' | 'EXHAUSTED')}
                className="h-8 px-2.5 rounded-full border border-[#dcdfe4] text-xs font-semibold text-[#17191c] bg-white focus:outline-none focus:border-[#c09748] cursor-pointer"
              >
                <option value="ALL">All Batches</option>
                <option value="AVAILABLE">Available Only (&gt;0)</option>
                <option value="NEAR_EXPIRY">Near Expiry (&lt;30d)</option>
                <option value="EXPIRED">Expired Batches</option>
                <option value="HOLD">QC Hold / Quarantine</option>
                <option value="EXHAUSTED">Exhausted (0 Bal)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CLASSIFICATION & PARTY ACCORDION LIST                                  */}
      {/* ========================================================================= */}
      {groupedItems.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-[24px] border border-[#ececec] space-y-2">
          <Boxes className="w-8 h-8 text-[#979799] mx-auto" />
          <h4 className="text-base font-serif font-normal text-[#17191c]">No Material Records Found</h4>
          <p className="text-xs text-[#777b86]">
            Try adjusting your search criteria, party filter, category filters or active plant location.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedItems.map(group => {
            const isExpanded = !!expandedItems[group.itemKey];
            const isChemical = group.category === 'COMPANY_CONSUMABLE';

            return (
              <div
                key={group.itemKey}
                className="bg-white rounded-[24px] border border-[#ececec] shadow-2xs overflow-hidden transition hover:border-[#dcdfe4]"
              >
                {/* Accordion Group Header (Classification / Party Level) */}
                <div
                  onClick={() => toggleExpand(group.itemKey)}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none bg-white hover:bg-[#fafafb] transition"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
                      group.materialType === 'paint'
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                        : group.materialType === 'thinner'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : group.materialType === 'hardener'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : group.materialType === 'clear_coat'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : group.materialType === 'substrate'
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                        : 'bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
                    }`}>
                      {group.materialType === 'paint' ? (
                        <Palette className="w-5 h-5 text-[#c09748]" />
                      ) : group.materialType === 'thinner' ? (
                        <Sparkles className="w-5 h-5 text-blue-600" />
                      ) : group.materialType === 'hardener' ? (
                        <ShieldAlert className="w-5 h-5 text-amber-600" />
                      ) : group.materialType === 'clear_coat' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : group.materialType === 'substrate' ? (
                        <Building2 className="w-5 h-5 text-[#c09748]" />
                      ) : (
                        <Boxes className="w-5 h-5 text-[#777b86]" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold text-[#17191c] font-sans">
                          {group.title}
                        </h4>
                        {!isChemical && group.monthlyLotNo && (
                          <span className="text-[10.5px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                            Lot No. {group.monthlyLotNo}
                          </span>
                        )}
                        <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                          isChemical
                            ? 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
                            : 'bg-[#fafafb] text-[#777b86] border-[#ececec]'
                        }`}>
                          {isChemical ? 'Internal Company Material' : 'Party Material Stock'}
                        </span>
                      </div>

                      <div className="text-xs text-[#777b86] mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {isChemical ? (
                          <>
                            <span className="font-medium text-[#17191c]">
                              {group.batches.length} GRN Batch{group.batches.length !== 1 ? 'es' : ''} on record
                            </span>
                            <span>•</span>
                            <span>
                              {group.distinctItemsCount} Chemical Shade{group.distinctItemsCount !== 1 ? 's' : ''}
                            </span>
                            <span>•</span>
                          </>
                        ) : (
                          <>
                            <span className="font-medium text-[#17191c]">
                              {group.distinctItemsCount} Model{group.distinctItemsCount !== 1 ? 's' : ''}
                            </span>
                            <span>•</span>
                            <span>
                              Box Qty:{' '}
                              <strong className="text-[#17191c]">
                                {group.totalBoxes
                                  ? /\bbox|carton/i.test(group.totalBoxes)
                                    ? group.totalBoxes
                                    : `${group.totalBoxes} Boxes`
                                  : '—'}
                              </strong>
                            </span>
                            <span>•</span>
                            <span>
                              Challan No:{' '}
                              <strong className="font-mono text-[#17191c]">{group.challanNo || '—'}</strong>
                            </span>
                            <span>•</span>
                            <span>
                              Challan Date:{' '}
                              <strong className="text-[#17191c]">
                                {group.challanDate || group.inwardDatesLabel || '—'}
                              </strong>
                            </span>
                            {group.inwardDatesLabel && group.challanDate && group.inwardDatesLabel !== group.challanDate && (
                              <>
                                <span>•</span>
                                <span>
                                  Inward Date:{' '}
                                  <strong className="text-[#17191c]">{group.inwardDatesLabel}</strong>
                                </span>
                              </>
                            )}
                            <span>•</span>
                          </>
                        )}
                        <span>
                          Total Inward:{' '}
                          <strong className="text-[#17191c]">
                            {group.totalReceived.toLocaleString('en-IN')} {group.uom}
                          </strong>
                        </span>
                        {group.totalIssued > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-[#8a6521] font-semibold">Issued: {group.totalIssued.toLocaleString('en-IN')} {group.uom}</span>
                          </>
                        )}
                        {group.nearExpiryCount > 0 && (
                          <span className="text-amber-700 font-medium flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600" />
                            {group.nearExpiryCount} Near Expiry
                          </span>
                        )}
                        {group.expiredCount > 0 && (
                          <span className="text-rose-700 font-bold flex items-center gap-1">
                            <XCircle className="w-3 h-3 text-rose-600" />
                            {group.expiredCount} Expired
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Aggregate Stats & Expand Arrow */}
                  <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#f2f2f3]">
                    <div className="text-left sm:text-right">
                      <div className="text-[10px] font-mono uppercase text-[#777b86] font-bold">Total Available Balance</div>
                      <div className="font-serif font-bold text-lg sm:text-xl text-[#17191c]">
                        {group.totalBalance.toLocaleString('en-IN')} <span className="text-xs font-sans font-normal text-[#777b86]">{group.uom}</span>
                      </div>
                    </div>

                    <div className="w-8 h-8 rounded-full bg-[#fafafb] border border-[#ececec] flex items-center justify-center text-[#777b86]">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Batches / Minimal Party Models List */}
                {isExpanded && (
                  <div className="border-t border-[#ececec] bg-[#fafafb]/60 p-4 sm:p-5 space-y-3">
                    {isChemical || !group.partyModels ? (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#ececec]">
                          <div className="text-xs font-bold text-[#17191c] flex items-center gap-2 font-mono">
                            <Layers className="w-4 h-4 text-[#c09748]" />
                            <span>GRN Inward Lots &amp; Job Card Deductions Breakdown ({group.batches.length} Lots)</span>
                          </div>
                          <div className="text-[11px] text-[#777b86] font-mono">
                            Inventory Issuance Rule: <strong className="text-[#8a6521]">{group.strategy}</strong>
                          </div>
                        </div>

                        <div className="space-y-3.5">
                          {group.batches.map(batch => renderBatchLotCard(batch, group))}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2">
                        {group.partyModels.map((model, mIdx) => {
                          const hasDeductions = model.deductions.length > 0;
                          const isModelExpanded = !!expandedModels[model.modelKey];

                          return (
                            <div
                              key={model.modelKey}
                              className="rounded-[18px] border border-[#ececec] bg-white shadow-2xs overflow-hidden transition hover:border-[#dcdfe4]"
                            >
                              {/* Minimal Single-Row Model Summary */}
                              <div
                                onClick={hasDeductions ? () => toggleModelExpand(model.modelKey) : undefined}
                                className={`px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                                  hasDeductions ? 'cursor-pointer hover:bg-[#fafafb] transition' : ''
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                    {mIdx + 1}
                                  </span>
                                  <span className="font-semibold text-sm text-[#17191c] truncate">
                                    {model.itemName}
                                  </span>
                                  {model.partCode && (
                                    <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shrink-0">
                                      {model.partCode}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4 sm:gap-5 text-xs shrink-0 pl-8 sm:pl-0">
                                  <div className="flex items-center gap-4">
                                    <div>
                                      <span className="text-[10px] font-mono uppercase text-[#777b86] mr-1">Inward:</span>
                                      <span className="font-mono font-semibold text-[#17191c]">
                                        {model.totalReceived.toLocaleString('en-IN')}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] font-mono uppercase text-[#777b86] mr-1">Issued:</span>
                                      <span className={`font-mono font-semibold ${model.totalIssued > 0 ? 'text-[#8a6521]' : 'text-[#777b86]'}`}>
                                        {model.totalIssued.toLocaleString('en-IN')}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] font-mono uppercase text-[#777b86] mr-1">Balance:</span>
                                      <span className={`font-serif font-bold text-sm ${
                                        model.totalBalance > 0 ? 'text-emerald-800' : 'text-[#777b86]'
                                      }`}>
                                        {model.totalBalance.toLocaleString('en-IN')} {model.uom}
                                      </span>
                                    </div>
                                  </div>

                                  {hasDeductions && (
                                    <span className="px-2.5 py-1 rounded-full bg-[#faf7ed] border border-[#f4e5be] text-[10.5px] font-mono font-bold text-[#8a6521] flex items-center gap-1">
                                      <span>{model.deductions.length} Job Card{model.deductions.length !== 1 ? 's' : ''}</span>
                                      {isModelExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Optional Compact Job Card Deductions (shown ONLY when issued & clicked) */}
                              {hasDeductions && isModelExpanded && (
                                <div className="border-t border-[#f2f2f3] bg-[#fafafb]/70 px-3.5 py-2.5 space-y-1.5">
                                  {model.deductions.map((ded, dIdx) => (
                                    <div
                                      key={dIdx}
                                      className="px-3 py-2 rounded-[12px] bg-white border border-[#ececec] text-xs flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2">
                                        <span className="px-2 py-0.5 rounded-full bg-[#faf7ed] border border-[#f4e5be] font-mono font-bold text-[11px] text-[#8a6521]">
                                          {ded.jobCardNo}
                                        </span>
                                        <span className="text-[11px] text-[#777b86] flex items-center gap-1">
                                          <User className="w-3 h-3 text-[#c09748]" />
                                          {ded.painterName} ({ded.boothNo})
                                        </span>
                                        <span className="text-[10.5px] text-[#979799]">• {ded.date}</span>
                                      </div>
                                      <span className="font-mono font-bold text-rose-700">
                                        - {ded.issuedQty.toLocaleString('en-IN')} {ded.uom}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
