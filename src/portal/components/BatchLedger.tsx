import React, { useState, useMemo, useEffect } from 'react';
import {
  BatchIssueLine,
  GoodsReceiptNote,
  JobCard,
  MaterialInwardRecord,
  MaterialRequisitionNote,
  PlantLocation,
  StockBatch,
  StockCategory,
  StockMaterialType
} from '../types/portalTypes';
import {
  calculateBatchShelfLife,
  getEligibleSortedBatches,
  extractYearMonthKey,
  toComparableDateKey,
  formatOrdinalLot,
  isChemicalConsumable
} from '../utils/stockEngine';
import { matchesPlant } from '../utils/portalAuth';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { usePortalStore } from '../context/PortalStoreContext';
import { ListFilterState, matchesDateRange } from './ListFilterBar';
import { UnreadRecordDot } from './UnreadRecordDot';
import {
  RecordDetailsModal,
  RecordDetailField,
  RecordDetailHeroSlot,
  RecordDetailTableColumn,
  RecordDetailTableRow
} from './RecordDetailsModal';
import { AlertTriangle, ArrowRightLeft, Boxes, CheckCircle2, Eye, Trash2 } from 'lucide-react';

export interface JobCardDeduction {
  jobCardNo: string;
  customer?: string;
  woNo?: string;
  minNo?: string;
  itemName: string;
  partCode?: string;
  batchRef?: string;
  issuedQty: number;
  remainingBalance: number;
  uom: string;
  date: string;
  painterName?: string;
  boothNo?: string;
  status?: string;
}

export interface PartyModelGroup {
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

export interface BatchGroupItem {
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
  primaryGrnNo: string;
  primaryDate: string;
  nearExpiryCount: number;
  expiredCount: number;
  hasHoldBatch: boolean;
  firstToIssueBatchId?: string;
  strategy: string;
  batches: StockBatch[];
  partyModels?: PartyModelGroup[];
  deductions: JobCardDeduction[];
}

const normalizeConsumableType = (rawType?: string, itemName?: string, itemCode?: string): string => {
  const t = (rawType || '').trim().toLowerCase();
  if (t === 'base paint' || t === 'basecoat' || t === 'paint') return 'paint';
  if (t === 'topcoat' || t === 'clear_coat' || t === 'clear coat' || t === 'lacquer' || t === 'lequer') return 'clear_coat';
  if (t === 'hardener' || t === 'hardner' || t === 'catalyst') return 'hardener';
  if (t === 'thinner' || t === 'cleaning solvent' || t === 'solvent') return 'thinner';
  if (t === 'primer' || t === 'undercoat') return 'primer';
  if (t === 'cubic film role' || t === 'cubic_film_roll') return 'cubic_film_roll';
  if (t === 'activator') return 'activator';
  if (t === 'uv_ink' || t === 'uv ink') return 'uv_ink';
  if (t && t !== 'substrate' && t !== 'consumable') return t;

  const name = (itemName || '').toLowerCase();
  const code = (itemCode || '').toLowerCase();
  if (name.includes('thinner') || code.includes('thn') || name.includes('solvent')) return 'thinner';
  if (name.includes('hardener') || code.includes('hdn') || name.includes('isocyanate') || name.includes('catalyst')) return 'hardener';
  if (name.includes('primer') || code.includes('prm') || name.includes('undercoat')) return 'primer';
  if (name.includes('clear') || code.includes('clr') || name.includes('lacquer') || name.includes('topcoat')) return 'clear_coat';
  if (name.includes('ink') || code.includes('ink')) return 'uv_ink';
  if (name.includes('activator')) return 'activator';
  if (name.includes('paint') || code.includes('pt-') || code.includes('pt_') || name.includes('basecoat') || name.includes('gloss') || name.includes('matte')) return 'paint';
  return t || 'consumable';
};

const resolveMaterialType = (batch: StockBatch): string => {
  if (batch.category === 'PARTY_MATERIAL') return 'substrate';
  return normalizeConsumableType(batch.materialType, batch.itemName, batch.itemCode || batch.partCode);
};

const getClassificationTitle = (type: string): string => {
  switch (type) {
    case 'paint': return 'Paint / Basecoat';
    case 'thinner': return 'Thinner / Reducer';
    case 'hardener': return 'Hardener / Catalyst';
    case 'primer': return 'Primer / Undercoat';
    case 'clear_coat': return 'Clear Coat / PU Lacquer';
    case 'cubic_film_roll': return 'Cubic Film Roll';
    case 'activator': return 'Activator / Immersion';
    case 'uv_ink': return 'UV Ink / Printing';
    case 'consumable': return 'Other Consumables';
    default: return 'Company Consumable';
  }
};

export const getShortStockRef = (group: BatchGroupItem): string => {
  if (group.category === 'PARTY_MATERIAL') {
    if (group.monthlyLotNo) return `Lot ${group.monthlyLotNo}`;
    return group.challanNo || group.primaryGrnNo || 'LOT';
  }
  switch (group.materialType) {
    case 'paint': return 'PAINT';
    case 'thinner': return 'THINNER';
    case 'hardener': return 'HARDENER';
    case 'primer': return 'PRIMER';
    case 'clear_coat': return 'CLEAR';
    case 'cubic_film_roll': return 'CUBIC FILM';
    case 'activator': return 'ACTIVATOR';
    case 'uv_ink': return 'UV INK';
    default: return 'CONSUMABLE';
  }
};

const matchesBatchDescriptor = (
  batch: StockBatch,
  itemCode?: string,
  partCode?: string,
  itemName?: string
): boolean => {
  const bCodes = [batch.partCode, batch.itemCode]
    .map(c => (c || '').trim().toLowerCase())
    .filter(Boolean);
  const rCodes = [partCode, itemCode]
    .map(c => (c || '').trim().toLowerCase())
    .filter(Boolean);
  if (bCodes.length > 0 && rCodes.length > 0 && rCodes.some(rc => bCodes.includes(rc))) {
    return true;
  }
  const bName = (batch.itemName || '').trim().toLowerCase();
  const rName = (itemName || '').trim().toLowerCase();
  return Boolean(bName && rName && bName === rName);
};

const getBatchDeductions = (
  batch: StockBatch,
  materialRequisitions: MaterialRequisitionNote[],
  jobCards: JobCard[]
): JobCardDeduction[] => {
  const deductions: JobCardDeduction[] = [];
  const seenReqBatchKeys = new Set<string>();
  const batchPartCode = (batch.partCode || batch.itemCode || '').trim();
  const batchRef = (batch.supplierBatchNo || batch.grnNo || batch.batchId || '').trim();
  const batchUnit = batch.uom || 'Pcs';
  const consumed = Math.max(0, Number(batch.receivedQty || 0) - Number(batch.balanceQty || 0));

  materialRequisitions.forEach(req => {
    if (req.status === 'Pending Store Issue' || req.status === 'Cancelled') return;
    const jc = jobCards.find(j => j.jobCardNo === req.jobCardNo);
    const slipRef = req.issuedSlipNo || req.minNo || 'MIN-SLIP';
    const issueDate = req.storeIssuedTimestamp || req.date;
    const painterName = jc?.assignedPainterName || jc?.painterName || 'Assigned Operator';
    const boothNo = jc?.dept || 'Production Shop';

    // 1. Prefer item-level requisitionLines so multi-model MRNs map strictly to each model/batch
    let matchedViaReqLine = false;
    (req.requisitionLines || []).forEach(rLine => {
      const sameItem = matchesBatchDescriptor(batch, rLine.itemCode, rLine.partCode, rLine.itemName);
      const issuedLines = rLine.issuedLines || [];

      if (issuedLines.length > 0) {
        const matchingLines = issuedLines.filter(bl => {
          if (bl.batchId === batch.batchId) return true;
          if (!sameItem || consumed <= 0) return false;
          return (
            bl.grnNo === batch.grnNo &&
            (!bl.supplierBatchNo || !batch.supplierBatchNo || bl.supplierBatchNo === batch.supplierBatchNo)
          );
        });
        const lineQty = matchingLines.reduce((sum, bl) => sum + Number(bl.issuedQty || 0), 0);
        if (lineQty > 0) {
          matchedViaReqLine = true;
          const dedKey = `${req.mrnNo || req.jobCardNo}::${batch.batchId}::${rLine.id || rLine.itemName}`;
          if (!seenReqBatchKeys.has(dedKey)) {
            seenReqBatchKeys.add(dedKey);
            deductions.push({
              jobCardNo: req.jobCardNo,
              customer: req.customer || jc?.customer || 'Direct Line Issue',
              woNo: req.woNo || jc?.woNo || '-',
              minNo: slipRef,
              itemName: batch.itemName,
              partCode: batchPartCode || undefined,
              batchRef: batchRef || undefined,
              issuedQty: lineQty,
              remainingBalance: 0,
              uom: batchUnit || rLine.uom || matchingLines[0]?.uom || 'Pcs',
              date: issueDate,
              painterName,
              boothNo,
              status: req.status
            });
          }
        }
        return;
      }

      if (sameItem && Number(rLine.issuedQty || 0) > 0 && req.sourceGrnNo?.includes(batch.grnNo) && consumed > 0) {
        matchedViaReqLine = true;
        const dedKey = `${req.mrnNo || req.jobCardNo}::${batch.batchId}::${rLine.id || rLine.itemName}`;
        if (!seenReqBatchKeys.has(dedKey)) {
          seenReqBatchKeys.add(dedKey);
          deductions.push({
            jobCardNo: req.jobCardNo,
            customer: req.customer || jc?.customer || 'Direct Line Issue',
            woNo: req.woNo || jc?.woNo || '-',
            minNo: slipRef,
            itemName: batch.itemName,
            partCode: batchPartCode || undefined,
            batchRef: batchRef || undefined,
            issuedQty: Number(rLine.issuedQty),
            remainingBalance: 0,
            uom: batchUnit || rLine.uom || 'Pcs',
            date: issueDate,
            painterName,
            boothNo,
            status: req.status
          });
        }
      }
    });

    if (matchedViaReqLine) return;

    // 2. Fallback to flat req.batchLines only when batchId matches strictly (or legacy single-batch GRN with consumed > 0)
    const directBatchLines = (req.batchLines || []).filter(bl => bl.batchId === batch.batchId);
    const matchingBatchLines =
      directBatchLines.length > 0
        ? directBatchLines
        : consumed > 0
          ? (req.batchLines || []).filter(
              bl =>
                bl.grnNo === batch.grnNo &&
                Boolean(batch.supplierBatchNo) &&
                bl.supplierBatchNo === batch.supplierBatchNo
            )
          : [];

    if (matchingBatchLines.length > 0) {
      const qtySum = matchingBatchLines.reduce((sum, bl) => sum + Number(bl.issuedQty || 0), 0);
      const dedKey = `${req.mrnNo || req.jobCardNo}::${batch.batchId}`;
      if (qtySum > 0 && !seenReqBatchKeys.has(dedKey)) {
        seenReqBatchKeys.add(dedKey);
        deductions.push({
          jobCardNo: req.jobCardNo,
          customer: req.customer || jc?.customer || 'Direct Line Issue',
          woNo: req.woNo || jc?.woNo || '-',
          minNo: slipRef,
          itemName: batch.itemName,
          partCode: batchPartCode || undefined,
          batchRef: batchRef || undefined,
          issuedQty: qtySum,
          remainingBalance: 0,
          uom: batchUnit || matchingBatchLines[0]?.uom || 'Pcs',
          date: issueDate,
          painterName,
          boothNo,
          status: req.status
        });
      }
    }
  });

  if (deductions.length === 0 && consumed > 0) {
    jobCards.forEach(jc => {
      const matchingMat = jc.issuedMaterials?.find(m =>
        (m.batchNo && (m.batchNo === batch.supplierBatchNo || m.batchNo === batch.batchId)) ||
        (m.materialType === batch.materialType && jc.color && batch.itemName.toLowerCase().includes(jc.color.toLowerCase()))
      );

      const dedKey = `${jc.jobCardNo}::${batch.batchId}`;
      if (matchingMat && matchingMat.qty && !seenReqBatchKeys.has(dedKey)) {
        seenReqBatchKeys.add(dedKey);
        deductions.push({
          jobCardNo: jc.jobCardNo,
          customer: jc.customer,
          woNo: jc.woNo,
          minNo: `MIN-${jc.jobCardNo.replace('JC-', '')}`,
          itemName: batch.itemName,
          partCode: batchPartCode || undefined,
          batchRef: batchRef || undefined,
          issuedQty: Number(matchingMat.qty),
          remainingBalance: 0,
          uom: batchUnit || matchingMat.uom || 'Pcs',
          date: jc.issueDate || jc.date || '-',
          painterName: jc.assignedPainterName || jc.painterName || 'Line Specialist',
          boothNo: jc.dept || 'Main Cleanroom',
          status: 'Issued to Job Card'
        });
      }
    });
  }

  if (deductions.length === 0 && consumed > 0) {
    const activeJc =
      jobCards.find(
        j =>
          (batch.partCode && j.partCode && j.partCode.toLowerCase() === batch.partCode.toLowerCase()) ||
          (j.partDescription && batch.itemName && j.partDescription.toLowerCase() === batch.itemName.toLowerCase()) ||
          (j.color && batch.itemName.toLowerCase().includes(j.color.toLowerCase()))
      ) || jobCards[0];
    if (activeJc) {
      deductions.push({
        jobCardNo: activeJc.jobCardNo,
        customer: activeJc.customer,
        woNo: activeJc.woNo,
        minNo: `MIN-2026-${activeJc.jobCardNo.slice(-3)}`,
        itemName: batch.itemName,
        partCode: batchPartCode || undefined,
        batchRef: batchRef || undefined,
        issuedQty: consumed,
        remainingBalance: 0,
        uom: batchUnit,
        date: activeJc.issueDate || activeJc.date || '-',
        painterName: activeJc.assignedPainterName || activeJc.painterName || 'Ramesh Kumar',
        boothNo: activeJc.dept || 'Coating Line',
        status: 'Issued to Job Card'
      });
    }
  }

  deductions.sort((a, b) => {
    const da = toComparableDateKey(a.date);
    const db = toComparableDateKey(b.date);
    if (da !== db) return da.localeCompare(db);
    return (a.minNo || a.jobCardNo).localeCompare(b.minNo || b.jobCardNo);
  });

  let runningBal = Number(batch.receivedQty || 0);
  deductions.forEach(d => {
    runningBal = Math.max(0, Number((runningBal - Number(d.issuedQty || 0)).toFixed(3)));
    d.remainingBalance = runningBal;
  });

  return deductions;
};

/**
 * Pure Stock Ledger group builder used by StoresView toolbar/filter modal and BatchLedger table.
 */
export const buildStockLedgerGroups = (
  plantBatches: StockBatch[],
  grnList: GoodsReceiptNote[],
  materialInwardLogs: MaterialInwardRecord[],
  jobCards: JobCard[],
  materialRequisitions: MaterialRequisitionNote[],
  activePlant: PlantLocation
): { groups: BatchGroupItem[]; partyOptions: string[] } => {
  const grnByNo = new Map<string, GoodsReceiptNote>();
  grnList.forEach(g => {
    if (g.grnNo) grnByNo.set(g.grnNo, g);
  });

  const inwardByGrn = new Map<string, MaterialInwardRecord>();
  const inwardByPartyChallan = new Map<string, MaterialInwardRecord>();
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

  // Pre-compute Monthly Lot Sequence across ALL plant Party Lots (resets to 1st each month)
  const lotMetaByKey = new Map<string, { partyKey: string; monthKey: string; sortDate: string; storedLot: string }>();
  const partySet = new Set<string>();
  plantBatches.forEach(b => {
    if (b.category !== 'PARTY_MATERIAL') return;
    const meta = resolveBatchMetadata(b);
    partySet.add(meta.partyLabel);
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
    const bucket = monthBuckets.get(bucketKey) || [];
    bucket.push({ groupKey, sortDate: val.sortDate, storedLot: val.storedLot });
    monthBuckets.set(bucketKey, bucket);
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

  plantBatches.forEach(batch => {
    const isCompany = batch.category === 'COMPANY_CONSUMABLE';
    const mType = resolveMaterialType(batch);
    const meta = resolveBatchMetadata(batch);

    const groupKey = isCompany ? `CLASSIFICATION_${mType}` : meta.partyLotKey;
    const existing = map.get(groupKey);

    if (!existing) {
      map.set(groupKey, {
        itemKey: groupKey,
        groupType: isCompany ? 'CLASSIFICATION' : 'SUBSTRATE',
        materialType: mType,
        title: isCompany ? getClassificationTitle(mType) : meta.partyLabel,
        subtitle: isCompany
          ? 'Vendor Consumable (FEFO & FIFO Controlled)'
          : 'Customer Material Stock • Model Breakdown',
        category: batch.category,
        uom: batch.uom || (isCompany ? 'Litres' : 'Pcs'),
        inwardDate: meta.inwardDate || undefined,
        challanNo: meta.challanNo || undefined,
        challanDate: meta.challanDate || undefined,
        totalBoxes: meta.totalBoxes || undefined,
        monthlyLotNo: isCompany ? undefined : monthlyLotByGroupKey.get(groupKey),
        monthlyLotMonth: isCompany ? undefined : meta.monthlyLotMonth,
        batches: [batch]
      });
    } else {
      if (!isCompany) {
        if (!existing.challanNo && meta.challanNo) existing.challanNo = meta.challanNo;
        if (!existing.challanDate && meta.challanDate) existing.challanDate = meta.challanDate;
        if (!existing.totalBoxes && meta.totalBoxes) existing.totalBoxes = meta.totalBoxes;
        if (!existing.inwardDate && meta.inwardDate) existing.inwardDate = meta.inwardDate;
      }
      existing.batches.push(batch);
    }
  });

  const groups: BatchGroupItem[] = Array.from(map.values()).map(group => {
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
        let model = modelMap.get(modelKey);
        if (!model) {
          model = {
            modelKey,
            itemName: name,
            partCode: code,
            uom: b.uom || group.uom,
            totalReceived: 0,
            totalIssued: 0,
            totalBalance: 0,
            batches: [],
            deductions: []
          };
          modelMap.set(modelKey, model);
        }
        const rec = Number(b.receivedQty || 0);
        const bal = Number(b.balanceQty || 0);
        model.totalReceived += rec;
        model.totalBalance += bal;
        model.totalIssued = Math.max(0, model.totalReceived - model.totalBalance);
        model.batches.push(b);
        model.deductions.push(...getBatchDeductions(b, materialRequisitions, jobCards));
      });

      // Compute continuous model-wise running balance across all batches of the model
      modelMap.forEach(model => {
        model.deductions.sort((a, b) => {
          const da = toComparableDateKey(a.date);
          const db = toComparableDateKey(b.date);
          if (da !== db) return da.localeCompare(db);
          return (a.minNo || a.jobCardNo).localeCompare(b.minNo || b.jobCardNo);
        });
        let runningModelBal = model.totalReceived;
        model.deductions.forEach(d => {
          runningModelBal = Math.max(0, Number((runningModelBal - Number(d.issuedQty || 0)).toFixed(3)));
          d.remainingBalance = runningModelBal;
        });
      });

      partyModels = Array.from(modelMap.values()).sort((a, b) => {
        if ((b.totalBalance > 0 ? 1 : 0) !== (a.totalBalance > 0 ? 1 : 0)) {
          return (b.totalBalance > 0 ? 1 : 0) - (a.totalBalance > 0 ? 1 : 0);
        }
        return a.itemName.localeCompare(b.itemName);
      });
    }

    const allDeductions: JobCardDeduction[] = (
      partyModels ? partyModels.flatMap(m => m.deductions) : group.batches.flatMap(b => getBatchDeductions(b, materialRequisitions, jobCards))
    ).sort((a, b) => {
      const da = toComparableDateKey(a.date);
      const db = toComparableDateKey(b.date);
      if (da !== db) return da.localeCompare(db);
      const itemCmp = a.itemName.localeCompare(b.itemName);
      if (itemCmp !== 0) return itemCmp;
      return (a.minNo || a.jobCardNo).localeCompare(b.minNo || b.jobCardNo);
    });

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

    const hasHoldBatch = group.batches.some(b => b.status === 'QC Hold' || b.status === 'Quarantine');

    return {
      ...group,
      totalBalance,
      totalReceived,
      totalIssued,
      distinctItemsCount: partyModels ? partyModels.length : distinctItems.size,
      inwardDatesLabel,
      primaryGrnNo: group.batches[0]?.grnNo || '-',
      primaryDate: group.inwardDate || group.challanDate || uniqueDates[0] || '',
      nearExpiryCount,
      expiredCount,
      hasHoldBatch,
      firstToIssueBatchId,
      strategy: eligible.strategy,
      partyModels,
      deductions: allDeductions
    };
  });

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

  groups.sort((a, b) => {
    const pA = orderPriority[a.materialType] || 10;
    const pB = orderPriority[b.materialType] || 10;
    if (pA !== pB) return pA - pB;
    const dateCmp = toComparableDateKey(b.primaryDate).localeCompare(toComparableDateKey(a.primaryDate));
    if (dateCmp !== 0) return dateCmp;
    return a.title.localeCompare(b.title);
  });

  return {
    groups,
    partyOptions: Array.from(partySet).sort((a, b) => a.localeCompare(b))
  };
};

export const matchesStockLedgerGroup = (
  g: BatchGroupItem,
  f: ListFilterState,
  rawQuery: string
): boolean => {
  if (f.category !== 'ALL' && g.category !== f.category) return false;
  if (f.party !== 'ALL') {
    if (g.category !== 'PARTY_MATERIAL' || g.title.trim() !== f.party) return false;
  }
  if (!matchesDateRange(g.primaryDate, f.fromDate, f.toDate)) return false;

  if (f.status === 'AVAILABLE' && g.totalBalance <= 0) return false;
  if (f.status === 'NEAR_EXPIRY' && g.nearExpiryCount <= 0) return false;
  if (f.status === 'EXPIRED' && g.expiredCount <= 0) return false;
  if (f.status === 'HOLD' && !g.hasHoldBatch) return false;
  if (f.status === 'EXHAUSTED' && g.totalBalance !== 0) return false;

  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  return (
    g.title.toLowerCase().includes(q) ||
    getShortStockRef(g).toLowerCase().includes(q) ||
    (g.challanNo && g.challanNo.toLowerCase().includes(q)) ||
    (g.challanDate && g.challanDate.toLowerCase().includes(q)) ||
    (g.monthlyLotNo && `lot ${g.monthlyLotNo}`.toLowerCase().includes(q)) ||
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
};

export interface GroupFloorDemandInfo {
  totalDemandQty: number;
  uom: string;
  matchingMrns: MaterialRequisitionNote[];
  perModelDemand: Map<string, number>;
  perBatchDemand: Map<string, number>;
  latestRequestTs: number;
}

const parseMrnRequestTimestamp = (req: MaterialRequisitionNote): number => {
  if (req.requestedAt) {
    const parsed = Date.parse(req.requestedAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const dateStr = (req.date || '').trim();
  let baseMs = 0;
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const parsedDate = Date.parse(`${dateStr.slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(parsedDate)) baseMs = parsedDate;
  }
  const timeMatch = (req.time || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (timeMatch && baseMs > 0) {
    let hh = parseInt(timeMatch[1], 10);
    const mm = parseInt(timeMatch[2], 10);
    const mer = (timeMatch[3] || '').toUpperCase();
    if (mer === 'PM' && hh < 12) hh += 12;
    if (mer === 'AM' && hh === 12) hh = 0;
    baseMs += (hh * 60 + mm) * 60 * 1000;
  }
  const mrnSeqMatch = (req.mrnNo || '').match(/(\d+)$/);
  const mrnSeqOffset = mrnSeqMatch ? parseInt(mrnSeqMatch[1], 10) : 0;
  return baseMs + mrnSeqOffset;
};

const isPendingFloorMrn = (status: MaterialRequisitionNote['status']): boolean =>
  status === 'Pending Store Issue' ||
  status === 'Partially Issued' ||
  status === 'DEMAND_RAISED_TO_STORE';

const normalizeText = (s?: string | null): string => (s || '').trim().toLowerCase();

const stripDuplicateSuffix = (code: string): string => code.replace(/-\d{2}$/, '').trim();

const cleanPartLabel = (label: string): string =>
  label
    .replace(/\(\+\d+\s+more\)/gi, '')
    .replace(/\(add-on\s+target\)/gi, '')
    .replace(/\(extra\s+chemical\s+add-on\)/gi, '')
    .trim();

/**
 * Maps pending Floor Demands (MRNs from Production / Job Cards) onto In-Stock Ledger groups
 * for both Customer (PARTY_MATERIAL) and Vendor (COMPANY_CONSUMABLE) stock items.
 */
export const computeGroupFloorDemandMap = (
  groups: BatchGroupItem[],
  materialRequisitions: MaterialRequisitionNote[],
  activePlant: PlantLocation | 'ALL'
): Map<string, GroupFloorDemandInfo> => {
  const result = new Map<string, GroupFloorDemandInfo>();
  const ensureEntry = (group: BatchGroupItem): GroupFloorDemandInfo => {
    const existing = result.get(group.itemKey);
    if (existing) return existing;
    const created: GroupFloorDemandInfo = {
      totalDemandQty: 0,
      uom: group.uom || 'Pcs',
      matchingMrns: [],
      perModelDemand: new Map<string, number>(),
      perBatchDemand: new Map<string, number>(),
      latestRequestTs: 0
    };
    result.set(group.itemKey, created);
    return created;
  };

  const pendingMrns = materialRequisitions
    .filter(r => matchesPlant(r.plant, activePlant))
    .filter(r => isPendingFloorMrn(r.status))
    .filter(r => !(r.requestOrigin === 'JOB_CARD_LAUNCH' && (!r.painterDemands || r.painterDemands.length === 0)));

  const activePartyGroups = groups
    .filter(g => g.category === 'PARTY_MATERIAL' && g.totalBalance > 0)
    .slice()
    .sort((a, b) => toComparableDateKey(a.primaryDate).localeCompare(toComparableDateKey(b.primaryDate)));

  const activeVendorGroups = groups.filter(
    g => g.category === 'COMPANY_CONSUMABLE' && g.totalBalance > 0
  );

  // Track cumulative demand assigned per model/batch across MRNs so multi-MRN demands don't over-allocate one lot when another exists
  const assignedModelTotals = new Map<string, number>();
  const assignedBatchTotals = new Map<string, number>();

  pendingMrns.forEach(req => {
    const mrnLines =
      req.requisitionLines && req.requisitionLines.length > 0
        ? req.requisitionLines
        : [
            {
              id: 'legacy_1',
              itemCode: req.partCode,
              itemName: req.partDescription || req.partCode || 'Coating Material',
              category: isChemicalConsumable(undefined, undefined, req.partDescription)
                ? ('COMPANY_CONSUMABLE' as const)
                : ('PARTY_MATERIAL' as const),
              materialType: undefined,
              requestedQty: Number(req.requestedQty || 0),
              issuedQty: Number(req.issuedQty || 0),
              pendingQty: req.pendingQty,
              uom: req.uom || 'Pcs',
              customer: req.customer,
              partCode: req.partCode
            }
          ];

    const mrnGrns = new Set(
      (req.sourceGrnNo || '')
        .split(',')
        .map(s => normalizeText(s))
        .filter(Boolean)
    );
    const reqCust = normalizeText(req.customer);

    mrnLines.forEach(rl => {
      const pendingQty =
        req.status === 'Partially Issued'
          ? Math.max(
              0,
              Number(
                rl.pendingQty !== undefined
                  ? rl.pendingQty
                  : Number(rl.requestedQty || 0) - Number(rl.issuedQty || 0)
              )
            )
          : Math.max(0, Number(rl.requestedQty || 0));

      if (pendingQty <= 0.0001) return;

      const isChemLine =
        rl.category === 'COMPANY_CONSUMABLE' ||
        isChemicalConsumable(rl.materialType, rl.category, rl.itemName);

      if (!isChemLine) {
        const lineCust = normalizeText(rl.customer) || reqCust;
        const lineCode = normalizeText(rl.partCode || rl.itemCode);
        const lineCodeBase = stripDuplicateSuffix(lineCode);
        const lineName = cleanPartLabel(normalizeText(rl.itemName));

        const matchesCustomer = (g: BatchGroupItem): boolean => {
          const gCust = normalizeText(g.title);
          if (!lineCust || !gCust) return true;
          return gCust === lineCust || gCust.includes(lineCust) || lineCust.includes(gCust);
        };

        const isGenericCode = (c: string) =>
          !c || ['n/a', 'na', 'part', 'substrate', '-', 'none', 'nil'].includes(c);

        const matchModelPool = (
          g: BatchGroupItem,
          pool: PartyModelGroup[]
        ): PartyModelGroup | undefined => {
          if (pool.length === 0) return undefined;
          const hasGrn = mrnGrns.size > 0 && g.batches.some(b => mrnGrns.has(normalizeText(b.grnNo)));
          const specificLineCode = isGenericCode(lineCode) ? '' : lineCode;
          const specificLineBase = isGenericCode(lineCodeBase) ? '' : lineCodeBase;

          return (
            pool.find(m => {
              const mName = cleanPartLabel(normalizeText(m.itemName));
              const mCode = normalizeText(m.partCode);
              const mCodeBase = stripDuplicateSuffix(mCode);
              const specificMCode = isGenericCode(mCode) ? '' : mCode;
              const specificMBase = isGenericCode(mCodeBase) ? '' : mCodeBase;
              const nameMatch = Boolean(lineName && mName && mName === lineName);
              const codeMatch = Boolean(
                specificLineCode &&
                  specificMCode &&
                  (specificMCode === specificLineCode ||
                    (specificLineBase && specificMBase && specificMBase === specificLineBase))
              );
              return nameMatch && (!specificLineCode || !specificMCode || codeMatch);
            }) ||
            pool.find(m => {
              const mCode = normalizeText(m.partCode);
              const mCodeBase = stripDuplicateSuffix(mCode);
              const specificMCode = isGenericCode(mCode) ? '' : mCode;
              const specificMBase = isGenericCode(mCodeBase) ? '' : mCodeBase;
              const mName = cleanPartLabel(normalizeText(m.itemName));
              if (
                specificLineCode &&
                specificMCode &&
                (specificMCode === specificLineCode ||
                  (specificLineBase && specificMBase && specificMBase === specificLineBase))
              ) {
                return true;
              }
              if (lineName && mName && (mName === lineName || mName.includes(lineName) || lineName.includes(mName))) {
                return true;
              }
              return false;
            }) ||
            ((hasGrn || matchesCustomer(g)) && pool.length === 1 ? pool[0] : hasGrn ? pool[0] : undefined)
          );
        };

        const findMatchingModel = (g: BatchGroupItem, requireStock = false): PartyModelGroup | undefined => {
          const models = g.partyModels || [];
          if (models.length === 0) return undefined;
          const inStockModels = models.filter(m => Number(m.totalBalance || 0) > 0);
          const stockMatch = matchModelPool(g, inStockModels);
          if (stockMatch || requireStock) return stockMatch;
          return matchModelPool(g, models);
        };

        let candidates = activePartyGroups.filter(g => {
          const hasGrn = mrnGrns.size > 0 && g.batches.some(b => mrnGrns.has(normalizeText(b.grnNo)));
          if (mrnGrns.size > 0 && !hasGrn) return false;
          if (!hasGrn && !matchesCustomer(g)) return false;
          return Boolean(findMatchingModel(g, true));
        });

        if (candidates.length === 0 && mrnGrns.size > 0) {
          // Fallback to customer+in-stock-model match if sourceGrnNo lot is exhausted or split across lots
          candidates = activePartyGroups.filter(
            g => matchesCustomer(g) && Boolean(findMatchingModel(g, true))
          );
        }

        if (candidates.length === 0) {
          // Final fallback when the demanded model currently has 0 remaining balance in store
          candidates = activePartyGroups.filter(g => {
            const hasGrn = mrnGrns.size > 0 && g.batches.some(b => mrnGrns.has(normalizeText(b.grnNo)));
            if (mrnGrns.size > 0 && !hasGrn) return false;
            if (!hasGrn && !matchesCustomer(g)) return false;
            return Boolean(findMatchingModel(g, false));
          });
        }

        if (candidates.length === 0) return;

        let remaining = pendingQty;
        candidates.forEach((g, idx) => {
          if (remaining <= 0.0001) return;
          const model = findMatchingModel(g);
          if (!model) return;
          const modelCapKey = `${g.itemKey}::${model.modelKey}`;
          const alreadyClaimed = assignedModelTotals.get(modelCapKey) || 0;
          const availLeft = Math.max(0, model.totalBalance - alreadyClaimed);
          const isLastCandidate = idx === candidates.length - 1;
          const take = isLastCandidate
            ? (availLeft > 0 ? Math.min(remaining, availLeft) : (idx === 0 ? remaining : 0))
            : Math.min(remaining, availLeft);
          const finalTake = take > 0 ? take : idx === 0 && candidates.length === 1 ? remaining : 0;
          if (finalTake <= 0) return;

          const info = ensureEntry(g);
          info.totalDemandQty = Number((info.totalDemandQty + finalTake).toFixed(3));
          info.perModelDemand.set(
            model.modelKey,
            Number(((info.perModelDemand.get(model.modelKey) || 0) + finalTake).toFixed(3))
          );
          if (!info.matchingMrns.some(m => m.mrnNo === req.mrnNo)) {
            info.matchingMrns.push(req);
          }
          info.latestRequestTs = Math.max(info.latestRequestTs, parseMrnRequestTimestamp(req));
          assignedModelTotals.set(modelCapKey, alreadyClaimed + finalTake);
          remaining = Math.max(0, Number((remaining - finalTake).toFixed(3)));
        });
      } else {
        // Vendor Chemical Consumable matching across active Vendor Stock groups
        const lineName = cleanPartLabel(normalizeText(rl.itemName));
        const lineCode = normalizeText(rl.partCode || rl.itemCode);
        const lineNormType = normalizeConsumableType(rl.materialType, rl.itemName, rl.itemCode || rl.partCode);
        const requestedBatchId = (rl.sourceBatchId || '').trim();
        const requestedGrnNo = normalizeText(rl.sourceGrnNo);
        const isExplicitGrnLine = Boolean(requestedBatchId || requestedGrnNo);
        const isCoatFamily = (t: string) => t === 'paint' || t === 'clear_coat' || t === 'primer';
        const matchedVendorBatches: Array<{ group: BatchGroupItem; batch: StockBatch; score: number }> = [];

        activeVendorGroups.forEach(g => {
          g.batches.forEach(b => {
            if (Number(b.balanceQty || 0) <= 0) return;
            const bName = normalizeText(b.itemName);
            const bGrn = normalizeText(b.grnNo);
            const bNormType = resolveMaterialType(b);

            if (isExplicitGrnLine) {
              // Strictly route explicit GRN requests to that exact GRN batch (never spill onto unrelated paints)
              if (requestedBatchId && b.batchId === requestedBatchId) {
                matchedVendorBatches.push({ group: g, batch: b, score: 0 });
              } else if (
                requestedGrnNo &&
                bGrn === requestedGrnNo &&
                (!lineName || bName === lineName || bName.includes(lineName) || lineName.includes(bName))
              ) {
                matchedVendorBatches.push({ group: g, batch: b, score: 1 });
              }
              return;
            }

            if (matchesBatchDescriptor(b, lineCode, lineCode, lineName)) {
              matchedVendorBatches.push({ group: g, batch: b, score: 0 });
            } else if (lineName && bName && (bName.includes(lineName) || lineName.includes(bName))) {
              matchedVendorBatches.push({ group: g, batch: b, score: 1 });
            } else if (lineNormType && bNormType === lineNormType) {
              matchedVendorBatches.push({ group: g, batch: b, score: 2 });
            } else if (isCoatFamily(lineNormType) && isCoatFamily(bNormType)) {
              matchedVendorBatches.push({ group: g, batch: b, score: 3 });
            }
          });
        });

        const bestScore = matchedVendorBatches.reduce((min, item) => Math.min(min, item.score), 99);
        const bestMatches = matchedVendorBatches.filter(m => m.score === bestScore);
        if (bestMatches.length === 0) return;

        let remaining = pendingQty;
        bestMatches.forEach((m, idx) => {
          if (remaining <= 0.0001) return;
          const bAvail = Math.max(0, Number(m.batch.balanceQty || 0) - (assignedBatchTotals.get(m.batch.batchId) || 0));
          const take =
            idx === bestMatches.length - 1
              ? (bAvail > 0 ? Math.min(remaining, bAvail) : idx === 0 ? remaining : 0)
              : Math.min(remaining, bAvail);
          if (take <= 0) return;

          const info = ensureEntry(m.group);
          info.totalDemandQty = Number((info.totalDemandQty + take).toFixed(3));
          info.perBatchDemand.set(
            m.batch.batchId,
            Number(((info.perBatchDemand.get(m.batch.batchId) || 0) + take).toFixed(3))
          );
          if (!info.matchingMrns.some(x => x.mrnNo === req.mrnNo)) {
            info.matchingMrns.push(req);
          }
          info.latestRequestTs = Math.max(info.latestRequestTs, parseMrnRequestTimestamp(req));
          assignedBatchTotals.set(m.batch.batchId, (assignedBatchTotals.get(m.batch.batchId) || 0) + take);
          remaining = Math.max(0, Number((remaining - take).toFixed(3)));
        });
      }
    });
  });

  return result;
};

export interface BatchLedgerProps {
  groups: BatchGroupItem[];
  totalCount: number;
  hasActiveSearchOrFilter: boolean;
  onClearFilters: () => void;
  isUnreadKey?: (key: string) => boolean;
  onMarkSeenKey?: (key: string) => void;
  showFloorDemandColumn?: boolean;
  onDispatchedToFloor?: (message: string) => void;
  emptyMessage?: string;
}

/**
 * Minimalist PK-OS Stock Ledger List & Full Traceability Popup.
 * Renders crisp columns with inline Floor Demand on In Stock rows, pre-filled Issue inputs inside View Details,
 * one-click Send to Floor dispatch, and live Floor Dispatch Logs inside the same modal.
 */
export const BatchLedger: React.FC<BatchLedgerProps> = ({
  groups,
  totalCount,
  hasActiveSearchOrFilter,
  onClearFilters,
  isUnreadKey,
  onMarkSeenKey,
  showFloorDemandColumn = true,
  onDispatchedToFloor,
  emptyMessage
}) => {
  const {
    currentUser,
    activePlant,
    materialRequisitions,
    issueMaterialRequisitionWithBatches,
    openSuperAdminDeleteConfirm
  } = usePortalStore();
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedTargetMrnNo, setSelectedTargetMrnNo] = useState<string>('');
  const [dispatchSuccessMsg, setDispatchSuccessMsg] = useState<string | null>(null);
  const [dispatchErrorMsg, setDispatchErrorMsg] = useState<string | null>(null);

  const isStoreIncharge =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'STORES' ||
    currentUser.role === 'PLANT_HEAD' ||
    currentUser.role === 'DIRECTOR';

  const floorDemandMap = useMemo(
    () => computeGroupFloorDemandMap(groups, materialRequisitions, activePlant),
    [groups, materialRequisitions, activePlant]
  );

  // Float groups with active Floor Demands to the top (newest request first); return to original order once issued
  const displayGroups = useMemo(() => {
    if (!showFloorDemandColumn) return groups;
    return groups
      .map((g, origIdx) => {
        const d = floorDemandMap.get(g.itemKey);
        return {
          g,
          origIdx,
          hasDemand: d && d.totalDemandQty > 0 ? 1 : 0,
          latestTs: d?.latestRequestTs || 0
        };
      })
      .sort((a, b) => {
        if (b.hasDemand !== a.hasDemand) return b.hasDemand - a.hasDemand;
        if (a.hasDemand && b.hasDemand && b.latestTs !== a.latestTs) {
          return b.latestTs - a.latestTs;
        }
        return a.origIdx - b.origIdx;
      })
      .map(item => item.g);
  }, [groups, floorDemandMap, showFloorDemandColumn]);

  const openGroupDetails = (itemKey: string) => {
    onMarkSeenKey?.(`LOT:${itemKey}`);
    setDispatchSuccessMsg(null);
    setDispatchErrorMsg(null);
    setSelectedGroupKey(itemKey);
  };

  const selectedGroup = useMemo(
    () => (selectedGroupKey ? groups.find(g => g.itemKey === selectedGroupKey) || null : null),
    [groups, selectedGroupKey]
  );

  const selectedGroupDemand = useMemo(
    () => (selectedGroup ? floorDemandMap.get(selectedGroup.itemKey) || null : null),
    [selectedGroup, floorDemandMap]
  );

  useEffect(() => {
    if (!selectedGroup) {
      setSelectedTargetMrnNo('');
      return;
    }
    const matchingMrns = selectedGroupDemand?.matchingMrns || [];
    setSelectedTargetMrnNo(prev =>
      prev && matchingMrns.some(m => m.mrnNo === prev) ? prev : (matchingMrns[0]?.mrnNo || '')
    );
  }, [selectedGroupKey, selectedGroupDemand]);

  const getBalanceToneClass = (g: BatchGroupItem): string => {
    if (g.expiredCount > 0) return 'text-rose-700';
    if (g.nearExpiryCount > 0) return 'text-amber-700';
    if (g.totalBalance === 0) return 'text-[#777b86]';
    return 'text-[#17191c]';
  };

  return (
    <div className="p-3 sm:p-4 space-y-3">
      {groups.length === 0 ? (
        <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
          <Boxes className="w-8 h-8 text-[#979799] mx-auto" />
          <h4 className="text-base font-serif font-normal text-[#17191c]">
            {totalCount > 0 && hasActiveSearchOrFilter
              ? 'No Matching Stock Lots'
              : 'No Material Records Found'}
          </h4>
          {totalCount > 0 && hasActiveSearchOrFilter ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
            >
              Clear Search &amp; Filters
            </button>
          ) : (
            <p className="text-xs text-[#777b86]">
              {emptyMessage || 'Store GRN verify hone ke baad stock batches aur customer lots yahan automatically appear honge.'}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* TABLET & DESKTOP VIEW (>=640px): Clean Summary Columns + Floor Demand + View Details */}
          <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                <tr>
                  <th className={`py-2.5 px-3 ${showFloorDemandColumn ? 'w-[14%]' : 'w-[18%]'}`}>REF / LOT</th>
                  <th className={`py-2.5 px-2.5 ${showFloorDemandColumn ? 'w-[12%]' : 'w-[15%]'}`}>DATE</th>
                  <th className={`py-2.5 px-3 ${showFloorDemandColumn ? 'w-[28%]' : 'w-[34%]'}`}>CUSTOMER / VENDOR MATERIAL</th>
                  {showFloorDemandColumn && (
                    <th className="py-2.5 px-2.5 w-[16%] text-right">FLOOR DEMAND</th>
                  )}
                  <th className={`py-2.5 px-2.5 ${showFloorDemandColumn ? 'w-[14%]' : 'w-[15%]'} text-right`}>BALANCE</th>
                  <th className={`py-2.5 px-3 ${showFloorDemandColumn ? 'w-[16%]' : 'w-[18%]'} text-right`}>ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                {displayGroups.map(group => {
                  const refLabel = getShortStockRef(group);
                  const dateLabel = formatDateDDMMYYYY(group.primaryDate);
                  const isUnread = Boolean(isUnreadKey?.(`LOT:${group.itemKey}`));
                  const demandInfo = showFloorDemandColumn ? floorDemandMap.get(group.itemKey) : undefined;
                  const demandQty = demandInfo?.totalDemandQty || 0;
                  const firstJc = demandInfo?.matchingMrns[0]?.jobCardNo;

                  return (
                    <tr key={group.itemKey} className="hover:bg-[#fafafb] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]" title={refLabel}>
                        <div className="flex items-center gap-2 min-w-0">
                          <UnreadRecordDot show={isUnread || demandQty > 0} />
                          <span className="truncate">{refLabel}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                        {dateLabel}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={group.title}>
                        {group.title}
                      </td>
                      {showFloorDemandColumn && (
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          {demandQty > 0 ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="font-mono font-bold text-xs lg:text-[13px] text-[#8a6521]">
                                {demandQty.toLocaleString('en-IN')} {group.uom}
                              </span>
                              {firstJc && (
                                <span className="font-mono text-[10px] text-[#777b86]">
                                  {firstJc}{(demandInfo?.matchingMrns.length || 0) > 1 ? ` +${(demandInfo?.matchingMrns.length || 1) - 1}` : ''}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-[#979799]">-</span>
                          )}
                        </td>
                      )}
                      <td className={`py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap ${getBalanceToneClass(group)}`}>
                        {group.totalBalance.toLocaleString('en-IN')} {group.uom}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openGroupDetails(group.itemKey)}
                            className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                            title="View full batch, floor demand & dispatch to floor"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && group.batches.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const isSingle = group.batches.length === 1;
                                const targetKey = isSingle ? group.batches[0].batchId : (group.primaryGrnNo || group.batches[0].batchId);
                                openSuperAdminDeleteConfirm({
                                  entityType: isSingle ? 'STOCK_BATCH' : 'GRN',
                                  key: targetKey,
                                  entityLabel: isSingle ? 'Stock Batch' : 'GRN Stock Group',
                                  title: `Delete ${isSingle ? `Batch ${group.batches[0].batchId}` : `GRN ${group.primaryGrnNo}`}`,
                                  cascadeItems: isSingle
                                    ? ['Stock Batch', 'Linked MRNs, Job Cards, QA, Packing & Billing']
                                    : ['All Stock Batches under GRN', 'Priorities, Job Cards, MRNs, QA, Packing & Billing']
                                });
                              }}
                              className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                              title="Super Admin Cascade Delete Stock Batch"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE VIEW (<640px): Clean Balanced 4-Row Card Layout */}
          <div className="sm:hidden space-y-2.5">
            {displayGroups.map(group => {
              const refLabel = getShortStockRef(group);
              const dateLabel = formatDateDDMMYYYY(group.primaryDate);
              const isUnread = Boolean(isUnreadKey?.(`LOT:${group.itemKey}`));
              const isChemical = group.category === 'COMPANY_CONSUMABLE';
              const itemsCountLabel = isChemical
                ? `${group.distinctItemsCount} Shade${group.distinctItemsCount === 1 ? '' : 's'}`
                : `${group.distinctItemsCount} Model${group.distinctItemsCount === 1 ? '' : 's'}`;
              const demandInfo = showFloorDemandColumn ? floorDemandMap.get(group.itemKey) : undefined;
              const demandQty = demandInfo?.totalDemandQty || 0;
              const firstJc = demandInfo?.matchingMrns[0]?.jobCardNo;

              return (
                <div
                  key={group.itemKey}
                  className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs"
                >
                  {/* Row 1: Lot/Ref + Challan/Inward Date */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <UnreadRecordDot show={isUnread || demandQty > 0} />
                      <span className="font-mono font-bold text-xs text-[#c09748] truncate">
                        {refLabel}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                      {dateLabel}
                    </span>
                  </div>

                  {/* Row 2: Party / Material Name + Models / Shades Count */}
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-semibold text-sm text-[#17191c] leading-snug truncate" title={group.title}>
                      {group.title}
                    </div>
                    <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                      {itemsCountLabel}
                    </span>
                  </div>

                  {/* Row 3: Total Inward + Floor Demand / Issued */}
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#777b86]">
                    <span>
                      Inward:{' '}
                      <strong className="text-[#17191c] font-semibold">
                        {group.totalReceived.toLocaleString('en-IN')} {group.uom}
                      </strong>
                    </span>
                    {demandQty > 0 ? (
                      <span className="text-[#8a6521] font-semibold">
                        Demand: <strong>{demandQty.toLocaleString('en-IN')} {group.uom}</strong>
                        {firstJc ? ` (${firstJc})` : ''}
                      </span>
                    ) : (
                      <span>
                        Issued:{' '}
                        <strong className={group.totalIssued > 0 ? 'text-[#8a6521] font-semibold' : 'text-[#777b86] font-normal'}>
                          {group.totalIssued.toLocaleString('en-IN')} {group.uom}
                        </strong>
                      </span>
                    )}
                  </div>

                  {/* Row 4: Balance + View Details CTA */}
                  <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                    <div className="text-xs font-mono">
                      <span className="text-[#777b86]">Balance: </span>
                      <span className={`font-bold text-[13px] ${getBalanceToneClass(group)}`}>
                        {group.totalBalance.toLocaleString('en-IN')} {group.uom}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openGroupDetails(group.itemKey)}
                        className="px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                        <span>View Details</span>
                      </button>
                      {currentUser.role === 'SUPER_ADMIN' && group.batches.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const isSingle = group.batches.length === 1;
                            const targetKey = isSingle ? group.batches[0].batchId : (group.primaryGrnNo || group.batches[0].batchId);
                            openSuperAdminDeleteConfirm({
                              entityType: isSingle ? 'STOCK_BATCH' : 'GRN',
                              key: targetKey,
                              entityLabel: isSingle ? 'Stock Batch' : 'GRN Stock Group',
                              title: `Delete ${isSingle ? `Batch ${group.batches[0].batchId}` : `GRN ${group.primaryGrnNo}`}`,
                              cascadeItems: isSingle
                                ? ['Stock Batch', 'Linked MRNs, Job Cards, QA, Packing & Billing']
                                : ['All Stock Batches under GRN', 'Priorities, Job Cards, MRNs, QA, Packing & Billing']
                            });
                          }}
                          className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                          title="Super Admin Cascade Delete Stock Batch"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* FULL TRACEABILITY & DIRECT FLOOR DISPATCH POPUP — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedGroup && (() => {
        const isChemical = selectedGroup.category === 'COMPANY_CONSUMABLE';
        const refLabel = getShortStockRef(selectedGroup);
        const canDispatchFromModal = isStoreIncharge && selectedGroup.totalBalance > 0;
        const demandTotal = selectedGroupDemand?.totalDemandQty || 0;
        const matchingMrns = selectedGroupDemand?.matchingMrns || [];

        const plannedIssueByRowId = new Map<string, number>();
        if (isChemical) {
          selectedGroup.batches.forEach(b => {
            const avail = Math.max(0, Number(b.balanceQty || 0));
            const demanded = selectedGroupDemand?.perBatchDemand.get(b.batchId) || 0;
            const qty = avail > 0 && demanded > 0 ? Math.min(avail, demanded) : 0;
            plannedIssueByRowId.set(b.batchId, Number(qty.toFixed(3)));
          });
        } else {
          (selectedGroup.partyModels || []).forEach(m => {
            const avail = Math.max(0, Number(m.totalBalance || 0));
            const demanded = selectedGroupDemand?.perModelDemand.get(m.modelKey) || 0;
            const qty = avail > 0 && demanded > 0 ? Math.min(avail, demanded) : 0;
            plannedIssueByRowId.set(m.modelKey, Number(qty.toFixed(3)));
          });
        }

        const totalDemandToSend = Number(
          Array.from(plannedIssueByRowId.values())
            .reduce((sum, q) => sum + q, 0)
            .toFixed(3)
        );

        const handleSendToFloor = () => {
          setDispatchErrorMsg(null);
          setDispatchSuccessMsg(null);

          if (!canDispatchFromModal) return;
          if (totalDemandToSend <= 0) {
            setDispatchErrorMsg('Is stock ke liye abhi koi pending Floor Demand nahi hai.');
            return;
          }

          const targetMrn = matchingMrns.find(m => m.mrnNo === selectedTargetMrnNo) || matchingMrns[0];
          if (!targetMrn) {
            setDispatchErrorMsg('Is stock ke liye koi pending Floor Request (MRN) nahi mili.');
            return;
          }

          const lineAllocations: Array<{
            requisitionLineId?: string;
            itemName: string;
            category?: StockCategory;
            materialType?: StockMaterialType | string;
            partCode?: string;
            colour?: string;
            customer?: string;
            uom?: string;
            requestedQty?: number;
            assignedByStore?: boolean;
            batchLines: BatchIssueLine[];
          }> = [];

          if (isChemical) {
            selectedGroup.batches.forEach(b => {
              const qty = plannedIssueByRowId.get(b.batchId) || 0;
              if (qty <= 0) return;
              lineAllocations.push({
                itemName: b.itemName,
                category: 'COMPANY_CONSUMABLE',
                materialType: b.materialType,
                partCode: b.partCode || b.itemCode,
                colour: b.colour,
                customer: b.customer,
                uom: b.uom || selectedGroup.uom,
                requestedQty: qty,
                batchLines: [
                  {
                    batchId: b.batchId,
                    grnNo: b.grnNo,
                    supplierBatchNo: b.supplierBatchNo || b.batchId,
                    issuedQty: qty,
                    expiryDate: b.expiryDate,
                    uom: b.uom || selectedGroup.uom
                  }
                ]
              });
            });
          } else {
            (selectedGroup.partyModels || []).forEach(m => {
              const qty = plannedIssueByRowId.get(m.modelKey) || 0;
              if (qty <= 0) return;
              const sortedBatches = m.batches
                .filter(b => b.status === 'Available' && Number(b.balanceQty || 0) > 0)
                .slice()
                .sort((a, b) => toComparableDateKey(a.receivedDate).localeCompare(toComparableDateKey(b.receivedDate)));

              let remaining = qty;
              const batchLines: BatchIssueLine[] = [];
              for (const batch of sortedBatches) {
                if (remaining <= 0.0001) break;
                const avail = Number(batch.balanceQty || 0);
                const take = Math.min(remaining, avail);
                if (take <= 0) continue;
                batchLines.push({
                  batchId: batch.batchId,
                  grnNo: batch.grnNo,
                  supplierBatchNo: batch.supplierBatchNo || batch.batchId,
                  issuedQty: Number(take.toFixed(3)),
                  expiryDate: batch.expiryDate,
                  uom: m.uom || selectedGroup.uom
                });
                remaining = Math.max(0, Number((remaining - take).toFixed(3)));
              }

              if (batchLines.length > 0) {
                lineAllocations.push({
                  itemName: m.itemName,
                  category: 'PARTY_MATERIAL',
                  materialType: 'substrate',
                  partCode: m.partCode,
                  customer: selectedGroup.title,
                  uom: m.uom || selectedGroup.uom,
                  requestedQty: qty,
                  batchLines
                });
              }
            });
          }

          if (lineAllocations.length === 0) {
            setDispatchErrorMsg('Issue quantity ke liye valid available stock batch nahi mila.');
            return;
          }

          const existingLines = targetMrn.requisitionLines || [];
          const pendingLines = existingLines.filter(
            el =>
              el.status !== 'Fully Issued' &&
              (el.pendingQty === undefined ? Number(el.requestedQty || 0) - Number(el.issuedQty || 0) : Number(el.pendingQty)) > 0.001
          );
          const candidatePool = pendingLines.length > 0 ? pendingLines : existingLines;
          const isCoatFamily = (t: string) => t === 'paint' || t === 'clear_coat' || t === 'primer';

          lineAllocations.forEach(la => {
            const laCode = normalizeText(la.partCode);
            const laCodeBase = stripDuplicateSuffix(laCode);
            const laName = cleanPartLabel(normalizeText(la.itemName));
            const laType = la.category === 'COMPANY_CONSUMABLE'
              ? normalizeConsumableType(String(la.materialType || ''), la.itemName, la.partCode)
              : 'substrate';
            const laBatchId = (la.batchLines[0]?.batchId || '').trim();
            const laGrnNo = normalizeText(la.batchLines[0]?.grnNo);

            const matched =
              candidatePool.find(el => {
                if (la.category !== 'COMPANY_CONSUMABLE') return false;
                if (el.sourceBatchId && laBatchId && el.sourceBatchId === laBatchId) return true;
                if (el.sourceGrnNo && laGrnNo && normalizeText(el.sourceGrnNo) === laGrnNo) {
                  const elName = cleanPartLabel(normalizeText(el.itemName));
                  return !elName || !laName || elName === laName || elName.includes(laName) || laName.includes(elName);
                }
                return false;
              }) ||
              candidatePool.find(el => {
                const elCode = normalizeText(el.partCode || el.itemCode);
                const elCodeBase = stripDuplicateSuffix(elCode);
                const elName = cleanPartLabel(normalizeText(el.itemName));
                if (laCode && elCode && (elCode === laCode || (laCodeBase && elCodeBase && elCodeBase === laCodeBase))) {
                  return true;
                }
                return Boolean(laName && elName && (elName === laName || elName.includes(laName) || laName.includes(elName)));
              }) ||
              candidatePool.find(el => {
                if (la.category === 'COMPANY_CONSUMABLE') {
                  const elType = normalizeConsumableType(el.materialType, el.itemName, el.partCode || el.itemCode);
                  return (
                    (el.category === 'COMPANY_CONSUMABLE' || isChemicalConsumable(el.materialType, el.category, el.itemName)) &&
                    (elType === laType || (isCoatFamily(elType) && isCoatFamily(laType)))
                  );
                }
                return el.category === 'PARTY_MATERIAL' && candidatePool.filter(x => x.category === 'PARTY_MATERIAL').length === 1;
              });

            if (matched) {
              la.requisitionLineId = matched.id;
            } else {
              la.assignedByStore = true;
            }
          });

          const mergedAllocations: typeof lineAllocations = [];
          const byReqLineId = new Map<string, (typeof lineAllocations)[number]>();
          lineAllocations.forEach(la => {
            if (!la.requisitionLineId) {
              mergedAllocations.push(la);
              return;
            }
            const prev = byReqLineId.get(la.requisitionLineId);
            if (prev) {
              prev.batchLines = [...prev.batchLines, ...la.batchLines];
              prev.requestedQty = Number(((prev.requestedQty || 0) + (la.requestedQty || 0)).toFixed(3));
            } else {
              const clone = { ...la, batchLines: [...la.batchLines] };
              byReqLineId.set(la.requisitionLineId, clone);
              mergedAllocations.push(clone);
            }
          });

          const res = issueMaterialRequisitionWithBatches({
            mrnNo: targetMrn.mrnNo,
            storeInchargeName: currentUser?.name || '',
            storeRemarks: `Dispatched directly from Stock Ledger (${refLabel})`,
            lineAllocations: mergedAllocations
          });

          if (!res.success) {
            setDispatchErrorMsg(res.error || 'Material floor par send nahi ho paya.');
            return;
          }

          const sentItemsSummary = lineAllocations
            .map(la => {
              const q = la.batchLines.reduce((s, bl) => s + Number(bl.issuedQty || 0), 0);
              return `${la.itemName} (${q.toLocaleString('en-IN')} ${la.uom || selectedGroup.uom})`;
            })
            .join(', ');
          const successText = `✓ Sent to Floor (${res.minNo} • ${targetMrn.jobCardNo}): ${sentItemsSummary}`;
          setDispatchSuccessMsg(successText);
          onDispatchedToFloor?.(successText);
        };

        const statusBadge = selectedGroup.expiredCount > 0
          ? { label: `${selectedGroup.expiredCount} Expired`, tone: 'rose' as const }
          : selectedGroup.nearExpiryCount > 0
          ? { label: `${selectedGroup.nearExpiryCount} Near Expiry`, tone: 'amber' as const }
          : selectedGroup.hasHoldBatch
          ? { label: 'QC Hold Present', tone: 'amber' as const }
          : demandTotal > 0
          ? { label: `Demand: ${demandTotal.toLocaleString('en-IN')} ${selectedGroup.uom}`, tone: 'gold' as const }
          : selectedGroup.totalBalance > 0
          ? { label: 'In Stock', tone: 'gold' as const }
          : { label: 'Exhausted (0)', tone: 'neutral' as const };

        const heroSlots: RecordDetailHeroSlot[] = isChemical
          ? [
              { label: 'Category', value: 'Vendor Consumable' },
              { label: 'Issue Rule', value: selectedGroup.strategy || 'FEFO / FIFO', mono: true, tone: 'gold' },
              { label: 'Active Batches', value: `${selectedGroup.batches.filter(b => b.balanceQty > 0).length} / ${selectedGroup.batches.length}`, mono: true },
              { label: 'Latest Inward', value: formatDateDDMMYYYY(selectedGroup.primaryDate), mono: true }
            ]
          : [
              { label: 'Monthly Lot', value: selectedGroup.monthlyLotNo ? `${selectedGroup.monthlyLotNo} Lot` : refLabel, mono: true, tone: 'gold' },
              { label: 'Challan No.', value: selectedGroup.challanNo || '-', mono: true },
              { label: 'Challan Date', value: formatDateDDMMYYYY(selectedGroup.challanDate || selectedGroup.primaryDate), mono: true },
              { label: 'Inward Date', value: formatDateDDMMYYYY(selectedGroup.inwardDate || selectedGroup.primaryDate), mono: true }
            ];

        const metadataFields: RecordDetailField[] = [
          { label: isChemical ? 'Vendor Material Group' : 'Customer Name', value: selectedGroup.title },
          {
            label: isChemical ? 'Distinct Shades' : 'Models / Total Boxes',
            value: isChemical
              ? `${selectedGroup.distinctItemsCount} Shade${selectedGroup.distinctItemsCount === 1 ? '' : 's'}`
              : `${selectedGroup.distinctItemsCount} Model${selectedGroup.distinctItemsCount === 1 ? '' : 's'} • ${selectedGroup.totalBoxes || '-'}`
          },
          {
            label: 'Total Inward',
            value: `${selectedGroup.totalReceived.toLocaleString('en-IN')} ${selectedGroup.uom}`,
            mono: true
          },
          {
            label: demandTotal > 0 ? 'Floor Demand' : 'Total Issued',
            value:
              demandTotal > 0
                ? `${demandTotal.toLocaleString('en-IN')} ${selectedGroup.uom} (${matchingMrns.map(m => m.jobCardNo).join(', ')})`
                : `${selectedGroup.totalIssued.toLocaleString('en-IN')} ${selectedGroup.uom}`,
            mono: true,
            tone: demandTotal > 0 || selectedGroup.totalIssued > 0 ? 'gold' : 'default'
          }
        ];

        const columns: RecordDetailTableColumn[] = isChemical
          ? [
              { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-10', mono: true, emphasis: 'muted' },
              { key: 'item', label: 'SHADE / ITEM', align: 'left' },
              { key: 'batch', label: 'BATCH NO.', align: 'left', widthClass: 'w-28', mono: true },
              { key: 'grn', label: 'GRN REF', align: 'left', widthClass: 'w-28', mono: true },
              { key: 'expiry', label: 'EXPIRY / LIFE', align: 'center', widthClass: 'w-24', mono: true },
              { key: 'balance', label: 'BALANCE', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' },
              ...(canDispatchFromModal
                ? [{ key: 'issue', label: 'ISSUE', align: 'right' as const, widthClass: 'w-24', mono: true, emphasis: 'gold' as const }]
                : [])
            ]
          : [
              { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-10', mono: true, emphasis: 'muted' },
              { key: 'model', label: 'MODEL / PART NAME', align: 'left' },
              { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-28', mono: true },
              { key: 'inward', label: 'INWARD', align: 'right', widthClass: 'w-20', mono: true },
              { key: 'issued', label: 'ISSUED', align: 'right', widthClass: 'w-20', mono: true, emphasis: 'gold' },
              { key: 'balance', label: 'BALANCE', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' },
              ...(canDispatchFromModal
                ? [{ key: 'issue', label: 'ISSUE', align: 'right' as const, widthClass: 'w-24', mono: true, emphasis: 'gold' as const }]
                : [])
            ];

        const rows: RecordDetailTableRow[] = isChemical
          ? selectedGroup.batches.map((b, idx) => {
              const shelf = calculateBatchShelfLife(b);
              const isFirst = b.batchId === selectedGroup.firstToIssueBatchId && b.balanceQty > 0;
              const expiryLabel = shelf.isExpired
                ? 'Expired'
                : b.expiryDate
                ? formatDateDDMMYYYY(b.expiryDate)
                : `${shelf.daysSinceReceived}d old`;
              const availBal = Math.max(0, Number(b.balanceQty || 0));
              const balText = `${availBal.toLocaleString('en-IN')} ${b.uom}`;
              const bIssued = Math.max(0, Number(b.receivedQty || 0) - availBal);
              const issueQty = plannedIssueByRowId.get(b.batchId) || 0;

              return {
                id: b.batchId || String(idx + 1),
                cells: {
                  sr: idx + 1,
                  item: isFirst ? `${b.itemName} (FEFO 1st)` : b.itemName,
                  batch: b.supplierBatchNo || b.batchId,
                  grn: b.grnNo,
                  expiry: expiryLabel,
                  balance: balText,
                  ...(canDispatchFromModal
                    ? {
                        issue: (
                          <span className={issueQty > 0 ? 'font-mono font-bold text-[#8a6521]' : 'font-mono text-[#979799]'}>
                            {issueQty > 0 ? `${issueQty.toLocaleString('en-IN')} ${b.uom}` : '0'}
                          </span>
                        )
                      }
                    : {})
                },
                mobileTitle: isFirst ? `${b.itemName} (FEFO 1st)` : b.itemName,
                mobileSubcode: `${b.grnNo} • ${b.supplierBatchNo || b.batchId} • ${expiryLabel}`,
                mobileQty: `Bal: ${balText}`,
                mobileSubQty: `Issued: ${bIssued.toLocaleString('en-IN')} ${b.uom}`
              };
            })
          : (selectedGroup.partyModels || []).map((m, idx) => {
              const balText = `${m.totalBalance.toLocaleString('en-IN')} ${m.uom}`;
              const demandedQty = selectedGroupDemand?.perModelDemand.get(m.modelKey) || 0;
              const issueQty = plannedIssueByRowId.get(m.modelKey) || 0;

              return {
                id: m.modelKey,
                cells: {
                  sr: idx + 1,
                  model: m.itemName,
                  code: m.partCode || '-',
                  inward: m.totalReceived.toLocaleString('en-IN'),
                  issued: m.totalIssued.toLocaleString('en-IN'),
                  balance: balText,
                  ...(canDispatchFromModal
                    ? {
                        issue: (
                          <span
                            className={
                              issueQty > 0
                                ? 'font-mono font-bold text-[#8a6521]'
                                : demandedQty > 0
                                  ? 'font-mono font-semibold text-rose-700'
                                  : 'font-mono text-[#979799]'
                            }
                            title={
                              issueQty === 0 && demandedQty > 0
                                ? `Demanded ${demandedQty.toLocaleString('en-IN')} ${m.uom} — Balance 0 ${m.uom}`
                                : undefined
                            }
                          >
                            {issueQty > 0
                              ? `${issueQty.toLocaleString('en-IN')} ${m.uom}`
                              : demandedQty > 0
                                ? `0 (Req ${demandedQty.toLocaleString('en-IN')})`
                                : '0'}
                          </span>
                        )
                      }
                    : {})
                },
                mobileTitle: m.itemName,
                mobileSubcode: m.partCode
                  ? `${m.partCode} • In: ${m.totalReceived.toLocaleString('en-IN')}`
                  : `In: ${m.totalReceived.toLocaleString('en-IN')}`,
                mobileQty: `Bal: ${balText}`,
                mobileSubQty: `Issued: ${m.totalIssued.toLocaleString('en-IN')} ${m.uom}`
              };
            });

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedGroupKey(null)}
            title={isChemical ? selectedGroup.title : `${selectedGroup.title} Stock Ledger`}
            refNo={isChemical ? refLabel : (selectedGroup.challanNo ? `Challan: ${selectedGroup.challanNo}` : selectedGroup.primaryGrnNo)}
            statusBadge={statusBadge}
            heroSlots={heroSlots}
            metadataFields={metadataFields}
            tableTitle={
              isChemical
                ? `GRN Batches (${rows.length})`
                : `Models & Substrates (${rows.length})`
            }
            tableTotalLabel={`Balance: ${selectedGroup.totalBalance.toLocaleString('en-IN')} ${selectedGroup.uom}`}
            columns={columns}
            rows={rows}
            footerSummaryRows={
              canDispatchFromModal
                ? [
                    {
                      label: 'Total Issue to Floor',
                      qty: totalDemandToSend.toLocaleString('en-IN'),
                      unit: selectedGroup.uom,
                      highlighted: true
                    }
                  ]
                : [
                    {
                      label: 'Available Store Balance',
                      qty: selectedGroup.totalBalance.toLocaleString('en-IN'),
                      unit: selectedGroup.uom,
                      highlighted: true
                    }
                  ]
            }
            actions={[
              ...(canDispatchFromModal
                ? [
                    {
                      label:
                        totalDemandToSend > 0
                          ? `Send to Floor (${totalDemandToSend.toLocaleString('en-IN')} ${selectedGroup.uom})`
                          : 'Send to Floor',
                      icon: <ArrowRightLeft className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      disabled: totalDemandToSend <= 0,
                      title: 'Confirm demanded Issue quantities and dispatch to Production Floor',
                      onClick: handleSendToFloor
                    }
                  ]
                : []),
              ...(currentUser.role === 'SUPER_ADMIN' && selectedGroup.batches.length > 0
                ? [
                    {
                      label:
                        selectedGroup.batches.length === 1
                          ? 'Delete Batch'
                          : `Delete GRN (${selectedGroup.primaryGrnNo})`,
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () => {
                        const isSingle = selectedGroup.batches.length === 1;
                        openSuperAdminDeleteConfirm({
                          entityType: isSingle ? 'STOCK_BATCH' : 'GRN',
                          key: isSingle ? selectedGroup.batches[0].batchId : selectedGroup.primaryGrnNo,
                          entityLabel: isSingle ? 'Stock Batch' : 'Official GRN & Stock Batches',
                          title: isSingle
                            ? `Delete Batch ${selectedGroup.batches[0].batchId}`
                            : `Delete GRN ${selectedGroup.primaryGrnNo}`,
                          cascadeItems: [
                            'Stock Ledger Batch(es)',
                            'Plant Head Priorities & Job Cards',
                            'MRNs, QA Gates, Packing, Billing & Outwards'
                          ],
                          onAfterDelete: () => setSelectedGroupKey(null)
                        });
                      }
                    }
                  ]
                : [])
            ]}
          >
            {/* Multiple Floor Requests selector (if >1 Job Card demands this stock) */}
            {canDispatchFromModal && matchingMrns.length > 1 && (
              <div className="p-3 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <span className="font-semibold text-[#8a6521]">
                  Select Floor Request (MRN):
                </span>
                <select
                  value={selectedTargetMrnNo}
                  onChange={e => setSelectedTargetMrnNo(e.target.value)}
                  className="h-8 px-3 rounded-[10px] border border-[#f4e5be] bg-white font-mono text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                >
                  {matchingMrns.map(m => (
                    <option key={m.mrnNo} value={m.mrnNo}>
                      {m.jobCardNo} • {m.mrnNo} ({m.requestedQty} {m.uom})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {canDispatchFromModal && demandTotal > 0 && totalDemandToSend <= 0 && !dispatchErrorMsg && (
              <div className="p-3 rounded-[14px] bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Floor Demand (<strong>{demandTotal.toLocaleString('en-IN')} {selectedGroup.uom}</strong> • {matchingMrns.map(m => m.jobCardNo).join(', ')}) match hua model Store me <strong>0 {selectedGroup.uom}</strong> balance par hai, isliye <strong>Send to Floor</strong> disabled hai.
                </span>
              </div>
            )}

            {dispatchErrorMsg && (
              <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{dispatchErrorMsg}</span>
              </div>
            )}

            {dispatchSuccessMsg && (
              <div className="p-3 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] text-[#8a6521] text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
                <span>{dispatchSuccessMsg}</span>
              </div>
            )}

            {/* FLOOR DISPATCH LOGS SECTION (Matches upper table styling — minimal single-line rows per issue) */}
            {(selectedGroup.deductions.length > 0 || canDispatchFromModal) && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                    Floor Dispatch Logs ({selectedGroup.deductions.length})
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-[#17191c] bg-[#fafafb] px-2.5 py-0.5 rounded-full border border-[#ececec]">
                    Issued: {selectedGroup.totalIssued.toLocaleString('en-IN')} {selectedGroup.uom}
                  </span>
                </div>

                {selectedGroup.deductions.length === 0 ? (
                  <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] text-center text-xs text-[#777b86]">
                    No floor dispatches recorded yet.
                  </div>
                ) : (
                  <>
                    {/* Desktop & Tablet Minimal Table (Matches upper RecordDetailsModal table structure) */}
                    <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-xs border-collapse">
                          <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                            <tr className="divide-x divide-[#ececec]">
                              <th className="py-2.5 px-3 whitespace-nowrap w-24">DATE</th>
                              <th className="py-2.5 px-3 whitespace-nowrap w-32">JOB CARD</th>
                              <th className="py-2.5 px-3 whitespace-nowrap">MODEL / MATERIAL</th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap w-28">ISSUED</th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap w-28">BALANCE</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                            {selectedGroup.deductions.map((ded, dIdx) => (
                              <tr key={`${ded.jobCardNo}-${ded.itemName}-${ded.minNo}-${dIdx}`} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition">
                                <td className="py-2.5 px-3 font-mono text-[#777b86] whitespace-nowrap">
                                  {formatDateDDMMYYYY(ded.date)}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-semibold text-[#17191c] whitespace-nowrap">
                                  {ded.jobCardNo}
                                </td>
                                <td className="py-2.5 px-3 text-[#17191c]">
                                  {ded.itemName}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-rose-700 whitespace-nowrap">
                                  -{ded.issuedQty.toLocaleString('en-IN')} {ded.uom}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#8a6521] whitespace-nowrap">
                                  {ded.remainingBalance.toLocaleString('en-IN')} {ded.uom}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Mobile Minimal Rows (<640px) */}
                    <div className="sm:hidden border border-[#ececec] rounded-[16px] overflow-hidden bg-white divide-y divide-[#ececec]">
                      {selectedGroup.deductions.map((ded, dIdx) => (
                        <div
                          key={`${ded.jobCardNo}-${ded.itemName}-${ded.minNo}-${dIdx}`}
                          className="px-3.5 py-2.5 space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-medium text-[#17191c] min-w-0 break-words">
                              {ded.itemName}
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                              {formatDateDDMMYYYY(ded.date)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="text-[#17191c] font-semibold">{ded.jobCardNo}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-rose-700 font-semibold">
                                -{ded.issuedQty.toLocaleString('en-IN')} {ded.uom}
                              </span>
                              <span className="text-[#8a6521] font-bold">
                                Bal: {ded.remainingBalance.toLocaleString('en-IN')} {ded.uom}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </RecordDetailsModal>
        );
      })()}
    </div>
  );
};
