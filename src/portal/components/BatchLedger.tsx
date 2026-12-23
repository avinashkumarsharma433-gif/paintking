import React, { useState, useMemo } from 'react';
import {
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
  formatOrdinalLot
} from '../utils/stockEngine';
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
import { ArrowRightLeft, Boxes, Eye, Trash2, User } from 'lucide-react';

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
  if (bCodes.length > 0 && rCodes.length > 0) {
    return rCodes.some(rc => bCodes.includes(rc));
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

export interface BatchLedgerProps {
  groups: BatchGroupItem[];
  totalCount: number;
  hasActiveSearchOrFilter: boolean;
  onClearFilters: () => void;
  isUnreadKey?: (key: string) => boolean;
  onMarkSeenKey?: (key: string) => void;
  onAssignToJobCard?: (group: BatchGroupItem) => void;
  emptyMessage?: string;
}

/**
 * Minimalist PK-OS Stock Ledger List & Full Traceability Popup.
 * Renders crisp 4-key columns on Tablet/Desktop, 4-key cards on Mobile, and opens RecordDetailsModal for complete batch/lot trace.
 */
export const BatchLedger: React.FC<BatchLedgerProps> = ({
  groups,
  totalCount,
  hasActiveSearchOrFilter,
  onClearFilters,
  isUnreadKey,
  onMarkSeenKey,
  onAssignToJobCard,
  emptyMessage
}) => {
  const { currentUser, openSuperAdminDeleteConfirm } = usePortalStore();
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);

  const openGroupDetails = (itemKey: string) => {
    onMarkSeenKey?.(`LOT:${itemKey}`);
    setSelectedGroupKey(itemKey);
  };

  const selectedGroup = useMemo(
    () => (selectedGroupKey ? groups.find(g => g.itemKey === selectedGroupKey) || null : null),
    [groups, selectedGroupKey]
  );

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
          {/* TABLET & DESKTOP VIEW (>=640px): Zero-Scroll 4 Key Details + View Details */}
          <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 w-[18%]">REF / LOT</th>
                  <th className="py-2.5 px-2.5 w-[15%]">DATE</th>
                  <th className="py-2.5 px-3 w-[34%]">CUSTOMER / VENDOR MATERIAL</th>
                  <th className="py-2.5 px-2.5 w-[15%] text-right">BALANCE</th>
                  <th className="py-2.5 px-3 w-[18%] text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                {groups.map(group => {
                  const refLabel = getShortStockRef(group);
                  const dateLabel = formatDateDDMMYYYY(group.primaryDate);
                  const isUnread = Boolean(isUnreadKey?.(`LOT:${group.itemKey}`));

                  return (
                    <tr key={group.itemKey} className="hover:bg-[#fafafb] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]" title={refLabel}>
                        <div className="flex items-center gap-2 min-w-0">
                          <UnreadRecordDot show={isUnread} />
                          <span className="truncate">{refLabel}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                        {dateLabel}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={group.title}>
                        {group.title}
                      </td>
                      <td className={`py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap ${getBalanceToneClass(group)}`}>
                        {group.totalBalance.toLocaleString('en-IN')} {group.uom}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {onAssignToJobCard && group.totalBalance > 0 && (
                            <button
                              type="button"
                              onClick={() => onAssignToJobCard(group)}
                              className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] lg:text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 whitespace-nowrap"
                              title="Assign & Issue this Customer / Vendor material to a Job Card"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Assign</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openGroupDetails(group.itemKey)}
                            className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                            title="View full batch, date, challan & deduction details"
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
            {groups.map(group => {
              const refLabel = getShortStockRef(group);
              const dateLabel = formatDateDDMMYYYY(group.primaryDate);
              const isUnread = Boolean(isUnreadKey?.(`LOT:${group.itemKey}`));
              const isChemical = group.category === 'COMPANY_CONSUMABLE';
              const itemsCountLabel = isChemical
                ? `${group.distinctItemsCount} Shade${group.distinctItemsCount === 1 ? '' : 's'}`
                : `${group.distinctItemsCount} Model${group.distinctItemsCount === 1 ? '' : 's'}`;

              return (
                <div
                  key={group.itemKey}
                  className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs"
                >
                  {/* Row 1: Lot/Ref + Challan/Inward Date */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <UnreadRecordDot show={isUnread} />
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

                  {/* Row 3: Total Inward + Total Issued */}
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#777b86]">
                    <span>
                      Inward:{' '}
                      <strong className="text-[#17191c] font-semibold">
                        {group.totalReceived.toLocaleString('en-IN')} {group.uom}
                      </strong>
                    </span>
                    <span>
                      Issued:{' '}
                      <strong className={group.totalIssued > 0 ? 'text-[#8a6521] font-semibold' : 'text-[#777b86] font-normal'}>
                        {group.totalIssued.toLocaleString('en-IN')} {group.uom}
                      </strong>
                    </span>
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
                      {onAssignToJobCard && group.totalBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => onAssignToJobCard(group)}
                          className="px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 shrink-0"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 text-[#8a6521]" />
                          <span>Assign</span>
                        </button>
                      )}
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

      {/* FULL TRACEABILITY POPUP — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedGroup && (() => {
        const isChemical = selectedGroup.category === 'COMPANY_CONSUMABLE';
        const refLabel = getShortStockRef(selectedGroup);

        const statusBadge = selectedGroup.expiredCount > 0
          ? { label: `${selectedGroup.expiredCount} Expired`, tone: 'rose' as const }
          : selectedGroup.nearExpiryCount > 0
          ? { label: `${selectedGroup.nearExpiryCount} Near Expiry`, tone: 'amber' as const }
          : selectedGroup.hasHoldBatch
          ? { label: 'QC Hold Present', tone: 'amber' as const }
          : selectedGroup.totalBalance > 0
          ? { label: 'In Stock', tone: 'gold' as const }
          : { label: 'Exhausted (0)', tone: 'neutral' as const };

        const heroSlots: RecordDetailHeroSlot[] = isChemical
          ? [
              { label: 'Category', value: 'Company Consumable' },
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
            label: 'Total Issued',
            value: `${selectedGroup.totalIssued.toLocaleString('en-IN')} ${selectedGroup.uom}`,
            mono: true,
            tone: selectedGroup.totalIssued > 0 ? 'gold' : 'default'
          }
        ];

        const columns: RecordDetailTableColumn[] = isChemical
          ? [
              { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
              { key: 'item', label: 'SHADE / ITEM', align: 'left' },
              { key: 'batch', label: 'BATCH NO.', align: 'left', widthClass: 'w-28', mono: true },
              { key: 'grn', label: 'GRN REF', align: 'left', widthClass: 'w-28', mono: true },
              { key: 'expiry', label: 'EXPIRY / LIFE', align: 'center', widthClass: 'w-28', mono: true },
              { key: 'balance', label: 'BALANCE', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' }
            ]
          : [
              { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
              { key: 'model', label: 'MODEL / PART NAME', align: 'left' },
              { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-28', mono: true },
              { key: 'inward', label: 'INWARD', align: 'right', widthClass: 'w-24', mono: true },
              { key: 'issued', label: 'ISSUED', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' },
              { key: 'balance', label: 'BALANCE', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' }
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
              const balText = `${Number(b.balanceQty || 0).toLocaleString('en-IN')} ${b.uom}`;
              const bIssued = Math.max(0, Number(b.receivedQty || 0) - Number(b.balanceQty || 0));
              return {
                id: b.batchId || String(idx + 1),
                cells: {
                  sr: idx + 1,
                  item: isFirst ? `${b.itemName} (FEFO 1st)` : b.itemName,
                  batch: b.supplierBatchNo || b.batchId,
                  grn: b.grnNo,
                  expiry: expiryLabel,
                  balance: balText
                },
                mobileTitle: isFirst ? `${b.itemName} (FEFO 1st)` : b.itemName,
                mobileSubcode: `${b.grnNo} • ${b.supplierBatchNo || b.batchId} • ${expiryLabel}`,
                mobileQty: `Bal: ${balText}`,
                mobileSubQty: `Issued: ${bIssued.toLocaleString('en-IN')} ${b.uom}`
              };
            })
          : (selectedGroup.partyModels || []).map((m, idx) => {
              const balText = `${m.totalBalance.toLocaleString('en-IN')} ${m.uom}`;
              return {
                id: m.modelKey,
                cells: {
                  sr: idx + 1,
                  model: m.itemName,
                  code: m.partCode || '-',
                  inward: m.totalReceived.toLocaleString('en-IN'),
                  issued: m.totalIssued.toLocaleString('en-IN'),
                  balance: balText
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
            footerSummaryRows={[
              {
                label: 'Available Store Balance',
                qty: selectedGroup.totalBalance.toLocaleString('en-IN'),
                unit: selectedGroup.uom,
                highlighted: true
              }
            ]}
            actions={[
              ...(onAssignToJobCard && selectedGroup.totalBalance > 0
                ? [
                    {
                      label: 'Assign to Job Card',
                      icon: <ArrowRightLeft className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        const targetGroup = selectedGroup;
                        setSelectedGroupKey(null);
                        onAssignToJobCard(targetGroup);
                      }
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
            {selectedGroup.deductions.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                    Floor Issue Deductions ({selectedGroup.deductions.length})
                  </span>
                  <span className="text-[10.5px] font-mono text-[#777b86]">
                    Model-Wise Running Balance Trail
                  </span>
                </div>

                {/* Desktop & Tablet Responsive 4-Column Ledger Trail */}
                <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                        <tr className="divide-x divide-[#ececec]">
                          <th className="py-2.5 px-3">JOB CARD &amp; ISSUE INFO</th>
                          <th className="py-2.5 px-3">MODEL / MATERIAL</th>
                          <th className="py-2.5 px-3 text-right w-32">ISSUED (-)</th>
                          <th className="py-2.5 px-3 text-right w-36">REMAINING BAL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {selectedGroup.deductions.map((ded, dIdx) => (
                          <tr key={`${ded.jobCardNo}-${ded.itemName}-${ded.minNo}-${dIdx}`} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition">
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] font-mono font-bold text-[10.5px] text-[#8a6521]">
                                  {ded.jobCardNo}
                                </span>
                                <span className="font-mono text-[11px] text-[#777b86]">
                                  {formatDateDDMMYYYY(ded.date)}
                                </span>
                                {ded.minNo && (
                                  <span className="font-mono text-[10.5px] text-[#777b86]">
                                    • {ded.minNo}
                                  </span>
                                )}
                              </div>
                              {ded.painterName && (
                                <div className="text-[11px] text-[#777b86] flex items-center gap-1 mt-1 truncate">
                                  <User className="w-3 h-3 text-[#c09748] shrink-0" />
                                  <span className="truncate">{ded.painterName}{ded.boothNo ? ` (${ded.boothNo})` : ''}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-xs text-[#17191c] break-words">
                                {ded.itemName}
                              </div>
                              {(ded.partCode || ded.batchRef) && (
                                <div className="text-[10.5px] font-mono text-[#777b86] mt-0.5">
                                  {ded.partCode || ded.batchRef}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                              - {ded.issuedQty.toLocaleString('en-IN')} {ded.uom}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#8a6521] whitespace-nowrap">
                              {ded.remainingBalance.toLocaleString('en-IN')} {ded.uom}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile Model-Wise Running Deduction Cards */}
                <div className="sm:hidden border border-[#ececec] rounded-[16px] overflow-hidden bg-white divide-y divide-[#ececec]">
                  {selectedGroup.deductions.map((ded, dIdx) => (
                    <div
                      key={`${ded.jobCardNo}-${ded.itemName}-${ded.minNo}-${dIdx}`}
                      className="px-3.5 py-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#17191c] break-words">
                            {ded.itemName}
                          </div>
                          {(ded.partCode || ded.batchRef) && (
                            <div className="text-[10.5px] font-mono text-[#777b86]">
                              #{dIdx + 1} • {ded.partCode || ded.batchRef}
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(ded.date)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#777b86]">
                        <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] font-mono font-bold text-[10.5px] text-[#8a6521]">
                          {ded.jobCardNo}
                        </span>
                        {ded.minNo && (
                          <span className="font-mono text-[10.5px] text-[#777b86]">
                            {ded.minNo}
                          </span>
                        )}
                        {ded.painterName && (
                          <span className="inline-flex items-center gap-1 min-w-0 truncate">
                            <User className="w-3 h-3 text-[#c09748] shrink-0" />
                            <span className="truncate">{ded.painterName}{ded.boothNo ? ` (${ded.boothNo})` : ''}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#f2f2f3] font-mono text-xs">
                        <span className="font-bold text-rose-700">
                          Issued: -{ded.issuedQty.toLocaleString('en-IN')} {ded.uom}
                        </span>
                        <span className="font-bold text-[#8a6521]">
                          Bal: {ded.remainingBalance.toLocaleString('en-IN')} {ded.uom}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </RecordDetailsModal>
        );
      })()}
    </div>
  );
};
