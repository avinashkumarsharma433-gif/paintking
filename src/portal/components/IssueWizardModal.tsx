import React, { useState, useEffect, useMemo, useRef } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { formatPainterName, matchesPlant } from '../utils/portalAuth';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import { 
  MaterialRequisitionNote, 
  RequisitionLineItem, 
  StockCategory, 
  FifoOverrideReasonCode, 
  BatchIssueLine,
  StockBatch,
  groupPainterDemandsByPainter
} from '../types/portalTypes';
import { 
  suggestBatches, 
  detectFifoOverrides, 
  validateIssue,
  isChemicalConsumable,
  calculateBatchShelfLife
} from '../utils/stockEngine';
import {
  X,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Clock,
  ShieldAlert,
  CheckSquare,
  ArrowRight,
  Warehouse,
  Flame,
  Boxes,
  Lock,
  Plus,
  Trash2
} from 'lucide-react';
import type { BatchGroupItem } from './BatchLedger';

interface IssueWizardModalProps {
  isOpen: boolean;
  mrn: MaterialRequisitionNote | null;
  preselectedGroup?: BatchGroupItem | null;
  onClose: () => void;
  onSuccess: (minNo: string) => void;
}

interface EditableLineState {
  requisitionLineId: string;
  itemName: string;
  category: StockCategory;
  materialType?: string;
  partCode?: string;
  colour?: string;
  customer?: string;
  requestedQty: number;
  uom: string;
  assignedByStore?: boolean;
  isDirectUnbatched?: boolean;
  batchLines: Array<{
    batchId: string;
    supplierBatchNo: string;
    grnNo: string;
    issuedQty: number;
    expiryDate?: string;
    availableBalance: number;
  }>;
  isOverride: boolean;
  warningMessage?: string;
}

const FIFO_OVERRIDE_REASONS: FifoOverrideReasonCode[] = [
  'Older batch on QC Hold',
  'Older batch quantity insufficient',
  'Older batch container damaged or opened',
  'Customer specific batch requirement',
  'Other'
];

export const IssueWizardModal: React.FC<IssueWizardModalProps> = ({
  isOpen,
  mrn,
  preselectedGroup,
  onClose,
  onSuccess
}) => {
  const { 
    stockBatches, 
    jobCards,
    activePlant, 
    currentUser, 
    issueMaterialRequisitionWithBatches 
  } = usePortalStore();

  const linkedJobCard = useMemo(() => {
    if (!mrn?.jobCardNo) return null;
    return jobCards.find(j => j.jobCardNo === mrn.jobCardNo) || null;
  }, [jobCards, mrn]);

  const [lines, setLines] = useState<EditableLineState[]>([]);
  const [storeInchargeName, setStoreInchargeName] = useState<string>(currentUser?.name || '');
  const [storeRemarks, setStoreRemarks] = useState<string>('');
  const [overrideReasonCode, setOverrideReasonCode] = useState<FifoOverrideReasonCode>('Older batch quantity insufficient');
  const [overrideRemark, setOverrideRemark] = useState<string>('');
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [showStoreAssignBox, setShowStoreAssignBox] = useState<boolean>(false);
  const [assignOwnershipFilter, setAssignOwnershipFilter] = useState<'ALL' | 'COMPANY_CONSUMABLE' | 'PARTY_MATERIAL'>('ALL');
  const [selectedExtraBatchId, setSelectedExtraBatchId] = useState<string>('');
  const [extraAssignQty, setExtraAssignQty] = useState<number>(1);
  const issueDraftKey = mrn ? `issue_wizard::${mrn.mrnNo}` : '';
  const hydratedDraftKeyRef = useRef<string | null>(null);

  // Role validation: only Store Incharge / Plant Head / Director can issue
  const isAuthorizedToIssue = useMemo(() => {
    const role = currentUser?.role;
    return role === 'SUPER_ADMIN' || role === 'STORES' || role === 'PLANT_HEAD' || role === 'DIRECTOR';
  }, [currentUser]);

  // Available batches matching plant
  const plantBatches = useMemo(() => {
    return stockBatches.filter(b => matchesPlant(b.plant, activePlant));
  }, [stockBatches, activePlant]);

  // Initialize lines from MRN (restoring any saved unsaved edits)
  useEffect(() => {
    if (!isOpen || !mrn || !issueDraftKey) {
      hydratedDraftKeyRef.current = null;
      setSubmissionError(null);
      return;
    }

    const saved = readFormDraft<{
      lines: EditableLineState[];
      storeRemarks: string;
      overrideReasonCode: FifoOverrideReasonCode;
      overrideRemark: string;
    }>(issueDraftKey);
    if (saved && Array.isArray(saved.lines) && saved.lines.length > 0) {
      setLines(saved.lines);
      setStoreInchargeName(currentUser?.name || '');
      setStoreRemarks(saved.storeRemarks || '');
      setOverrideReasonCode(saved.overrideReasonCode || 'Older batch quantity insufficient');
      setOverrideRemark(saved.overrideRemark || '');
      setSubmissionError(null);
      hydratedDraftKeyRef.current = issueDraftKey;
      return;
    }

    setStoreInchargeName(currentUser?.name || '');
    setStoreRemarks('');
    setSubmissionError(null);

    // Build demand lines: use requisitionLines if present, else fallback to single MRN item
    const demandItems: Array<{
      id: string;
      itemName: string;
      category: StockCategory;
      materialType?: string;
      partCode?: string;
      colour?: string;
      customer?: string;
      requestedQty: number;
      uom: string;
    }> = [];

    const isResumingPartial = mrn.status === 'Partially Issued';

    if (mrn.requisitionLines && mrn.requisitionLines.length > 0) {
      mrn.requisitionLines.forEach(rl => {
        const lineRemaining = isResumingPartial
          ? (rl.pendingQty !== undefined
              ? Number(rl.pendingQty)
              : Math.max(0, Number(rl.requestedQty || 0) - Number(rl.issuedQty || 0)))
          : Number(rl.requestedQty || 0);
        if (isResumingPartial && lineRemaining <= 0.001) return;

        if (rl.category === 'COMPANY_CONSUMABLE') {
          const existingChem = demandItems.find(
            d =>
              d.category === 'COMPANY_CONSUMABLE' &&
              d.itemName.trim().toLowerCase() === rl.itemName.trim().toLowerCase() &&
              d.uom === rl.uom
          );
          if (existingChem) {
            existingChem.requestedQty = Number((existingChem.requestedQty + lineRemaining).toFixed(2));
            return;
          }
        }

        demandItems.push({
          id: rl.id,
          itemName: rl.itemName,
          category: rl.category,
          materialType: rl.materialType,
          partCode: rl.partCode || mrn.partCode,
          colour: rl.category === 'COMPANY_CONSUMABLE' ? rl.colour : (rl.colour || mrn.colorName),
          customer: rl.customer || mrn.customer,
          requestedQty: lineRemaining,
          uom: rl.uom
        });
      });
    } else {
      // Legacy single-item MRN
      const isChem = isChemicalConsumable(undefined, undefined, mrn.partDescription);
      const legacyRemaining = isResumingPartial
        ? (mrn.pendingQty !== undefined
            ? Number(mrn.pendingQty)
            : Math.max(0, Number(mrn.requestedQty || 0) - Number(mrn.issuedQty || 0)))
        : Number(mrn.requestedQty || 0);

      demandItems.push({
        id: 'line_legacy_1',
        itemName: mrn.partDescription,
        category: isChem ? 'COMPANY_CONSUMABLE' : 'PARTY_MATERIAL',
        materialType: isChem ? 'paint' : 'substrate',
        partCode: mrn.partCode,
        colour: mrn.colorName,
        customer: mrn.customer,
        requestedQty: Math.max(0, legacyRemaining),
        uom: mrn.uom
      });
    }

    const resolvedGrnNo = (linkedJobCard?.sourceGrnNo || mrn.sourceGrnNo || '').split(',')[0].trim();
    const resolvedPlant =
      mrn.plant && String(mrn.plant) !== 'ALL'
        ? mrn.plant
        : String(activePlant) === 'ALL'
          ? undefined
          : activePlant;

    // Maintain a running working copy of Store batches across lines so multi-model MRNs never double-claim the same lot
    const workingBatches = plantBatches.map(b => ({ ...b }));
    const deductFromWorkingBatch = (batchId: string, qty: number) => {
      const target = workingBatches.find(wb => wb.batchId === batchId);
      if (!target || qty <= 0) return;
      target.balanceQty = Math.max(0, Number(target.balanceQty || 0) - qty);
      if (target.balanceQty <= 0) {
        target.status = 'Exhausted';
      }
    };

    // Run suggestBatches for each line strictly isolated by StockCategory (Party vs Company)
    const initialLines: EditableLineState[] = demandItems.map(item => {
      const categoryScopedBatches = workingBatches.filter(b => b.category === item.category);
      const suggestion = suggestBatches(
        {
          itemName: item.itemName,
          category: item.category,
          materialType: item.materialType,
          customer: item.customer,
          partCode: item.partCode,
          colour: item.colour,
          sourceGrnNo: resolvedGrnNo || undefined,
          requestedQty: item.requestedQty,
          plant: resolvedPlant
        },
        categoryScopedBatches
      );

      const mappedBatchLines: EditableLineState['batchLines'] = suggestion.suggestedLines.map(sl => {
        const matchingBatch = categoryScopedBatches.find(b => b.batchId === sl.batchId);
        const availBeforeLine = matchingBatch ? Number(matchingBatch.balanceQty || 0) : sl.issuedQty;
        deductFromWorkingBatch(sl.batchId, Number(sl.issuedQty || 0));
        return {
          batchId: sl.batchId,
          supplierBatchNo: sl.supplierBatchNo,
          grnNo: sl.grnNo || resolvedGrnNo,
          issuedQty: sl.issuedQty,
          expiryDate: sl.expiryDate,
          availableBalance: availBeforeLine
        };
      });

      let isDirectUnbatched = false;
      if (mappedBatchLines.length === 0) {
        if (item.category === 'PARTY_MATERIAL') {
          const reqCustLower = (item.customer || mrn.customer || '').trim().toLowerCase();
          const reqNameLower = (item.itemName || '').trim().toLowerCase();

          // All batches belonging to this GRN or Customer (including exhausted ones, to distinguish 0 stock vs unbatched job)
          const allCustomerOrGrnBatches = plantBatches.filter(b => {
            if (b.category !== 'PARTY_MATERIAL') return false;
            if (resolvedGrnNo && b.grnNo === resolvedGrnNo) return true;
            if (reqCustLower && b.customer) {
              const bCust = b.customer.trim().toLowerCase();
              return bCust.includes(reqCustLower) || reqCustLower.includes(bCust);
            }
            return false;
          });

          const availablePartyCandidates = categoryScopedBatches
            .filter(b => {
              if (b.status !== 'Available' || Number(b.balanceQty) <= 0) return false;
              if (resolvedGrnNo && b.grnNo === resolvedGrnNo) return true;
              if (reqCustLower && b.customer) {
                const bCust = b.customer.trim().toLowerCase();
                return bCust.includes(reqCustLower) || reqCustLower.includes(bCust);
              }
              return false;
            })
            .sort((a, b) => {
              const aName = (a.itemName || '').trim().toLowerCase();
              const bName = (b.itemName || '').trim().toLowerCase();
              const aExact = reqNameLower && (aName === reqNameLower || aName.includes(reqNameLower) || reqNameLower.includes(aName)) ? 0 : 1;
              const bExact = reqNameLower && (bName === reqNameLower || bName.includes(reqNameLower) || reqNameLower.includes(bName)) ? 0 : 1;
              if (aExact !== bExact) return aExact - bExact;
              const aGrn = resolvedGrnNo && a.grnNo === resolvedGrnNo ? 0 : 1;
              const bGrn = resolvedGrnNo && b.grnNo === resolvedGrnNo ? 0 : 1;
              return aGrn - bGrn;
            });

          if (availablePartyCandidates.length > 0) {
            let remainingToFill = item.requestedQty;
            for (const candidate of availablePartyCandidates) {
              if (remainingToFill <= 0) break;
              const availNow = Number(candidate.balanceQty || 0);
              if (availNow <= 0) continue;
              const takeQty = Math.min(remainingToFill, availNow);
              mappedBatchLines.push({
                batchId: candidate.batchId,
                supplierBatchNo: candidate.supplierBatchNo,
                grnNo: candidate.grnNo || resolvedGrnNo,
                issuedQty: takeQty,
                expiryDate: candidate.expiryDate,
                availableBalance: availNow
              });
              deductFromWorkingBatch(candidate.batchId, takeQty);
              remainingToFill = Math.max(0, remainingToFill - takeQty);
            }
          } else if (allCustomerOrGrnBatches.length > 0) {
            // Customer/GRN batches exist in Store, but balance is genuinely 0
            const refBatch =
              allCustomerOrGrnBatches.find(
                b => reqNameLower && (b.itemName || '').trim().toLowerCase() === reqNameLower
              ) || allCustomerOrGrnBatches[0];
            mappedBatchLines.push({
              batchId: refBatch.batchId,
              supplierBatchNo: refBatch.supplierBatchNo,
              grnNo: refBatch.grnNo || resolvedGrnNo,
              issuedQty: 0,
              expiryDate: refBatch.expiryDate,
              availableBalance: 0
            });
          } else {
            // Standalone direct floor job with no Store GRN batch created
            isDirectUnbatched = true;
            mappedBatchLines.push({
              batchId: `direct_${item.id}`,
              supplierBatchNo: linkedJobCard?.batchLotNo || mrn.partCode || 'LOT-INW',
              grnNo: resolvedGrnNo || 'Direct Floor Stock',
              issuedQty: item.requestedQty,
              availableBalance: item.requestedQty
            });
          }
        } else {
          // Company Consumable with no matching chemical Store batch yet -> allow clean Direct Store Floor Transfer
          isDirectUnbatched = true;
          mappedBatchLines.push({
            batchId: `direct_chem_${item.id}`,
            supplierBatchNo: `CHEM-${mrn.mrnNo.slice(-3)}`,
            grnNo: 'Direct Chemical Store Transfer',
            issuedQty: item.requestedQty,
            availableBalance: item.requestedQty
          });
        }
      }

      return {
        requisitionLineId: item.id,
        itemName: item.itemName,
        category: item.category,
        materialType: item.materialType,
        partCode: item.partCode,
        colour: item.colour,
        customer: item.customer,
        requestedQty: item.requestedQty,
        uom: item.uom,
        isDirectUnbatched,
        batchLines: mappedBatchLines,
        isOverride: false
      };
    });

    // If opened from Stock Ledger -> In Stock ("Assign"), pre-attach active batches from preselectedGroup if not already present
    if (preselectedGroup && preselectedGroup.batches.length > 0) {
      const existingBatchIds = new Set(initialLines.flatMap(l => l.batchLines.map(bl => bl.batchId)));
      const candidateBatches = preselectedGroup.batches.filter(
        b => b.status === 'Available' && Number(b.balanceQty || 0) > 0 && !existingBatchIds.has(b.batchId)
      );
      candidateBatches.slice(0, 5).forEach((batch, cIdx) => {
        const avail = Number(batch.balanceQty || 0);
        initialLines.push({
          requisitionLineId: `rl_pre_${batch.batchId}_${cIdx}`,
          itemName: batch.itemName,
          category: batch.category,
          materialType: batch.materialType,
          partCode: batch.partCode || batch.itemCode,
          colour: batch.colour || mrn.colorName,
          customer: batch.customer || mrn.customer,
          requestedQty: avail,
          uom: batch.uom || (batch.category === 'COMPANY_CONSUMABLE' ? 'Litres' : 'Pcs'),
          assignedByStore: true,
          isDirectUnbatched: false,
          batchLines: [
            {
              batchId: batch.batchId,
              supplierBatchNo: batch.supplierBatchNo || batch.batchId,
              grnNo: batch.grnNo,
              issuedQty: batch.category === 'PARTY_MATERIAL' ? Math.min(avail, Number(mrn.requestedQty || avail)) : Math.min(avail, 5),
              expiryDate: batch.expiryDate,
              availableBalance: avail
            }
          ],
          isOverride: false
        });
      });
    }

    setLines(initialLines);
    setShowStoreAssignBox(false);
    setAssignOwnershipFilter(preselectedGroup?.category === 'PARTY_MATERIAL' ? 'PARTY_MATERIAL' : 'ALL');
    setSelectedExtraBatchId('');
    setExtraAssignQty(1);
    hydratedDraftKeyRef.current = issueDraftKey;
  }, [isOpen, mrn, preselectedGroup, plantBatches, activePlant, currentUser]);

  useEffect(() => {
    if (!isOpen || !issueDraftKey || hydratedDraftKeyRef.current !== issueDraftKey) return;
    writeFormDraft(issueDraftKey, {
      lines,
      storeRemarks,
      overrideReasonCode,
      overrideRemark
    });
  }, [isOpen, issueDraftKey, lines, storeRemarks, overrideReasonCode, overrideRemark]);

  // Available Stock Batches (Customer + Vendor) for Store Incharge to assign directly inside this request
  const assignableBatches = useMemo(() => {
    const usedBatchIds = new Set(lines.flatMap(l => l.batchLines.map(bl => bl.batchId)));
    return plantBatches
      .filter(b => b.status === 'Available' && Number(b.balanceQty || 0) > 0 && !usedBatchIds.has(b.batchId))
      .filter(b => (assignOwnershipFilter === 'ALL' ? true : b.category === assignOwnershipFilter))
      .sort((a, b) => {
        // Put Vendor chemicals first when ALL, and prioritize matching customer for PARTY_MATERIAL
        const aCustMatch = mrn?.customer && a.customer?.toLowerCase().includes(mrn.customer.toLowerCase()) ? 0 : 1;
        const bCustMatch = mrn?.customer && b.customer?.toLowerCase().includes(mrn.customer.toLowerCase()) ? 0 : 1;
        if (a.category === 'PARTY_MATERIAL' && b.category === 'PARTY_MATERIAL' && aCustMatch !== bCustMatch) {
          return aCustMatch - bCustMatch;
        }
        return (a.receivedDate || '').localeCompare(b.receivedDate || '');
      });
  }, [plantBatches, lines, assignOwnershipFilter, mrn]);

  const handleAddStoreAssignedBatch = () => {
    const batch = plantBatches.find(b => b.batchId === selectedExtraBatchId);
    if (!batch) return;
    const avail = Number(batch.balanceQty || 0);
    const qtyToIssue = Math.max(0.01, Math.min(avail, Number(extraAssignQty || 0)));
    if (qtyToIssue <= 0 || avail <= 0) return;

    const newLine: EditableLineState = {
      requisitionLineId: `rl_store_${Date.now()}_${batch.batchId}`,
      itemName: batch.itemName,
      category: batch.category,
      materialType: batch.materialType,
      partCode: batch.partCode || batch.itemCode,
      colour: batch.colour || mrn?.colorName,
      customer: batch.customer || mrn?.customer,
      requestedQty: qtyToIssue,
      uom: batch.uom || (batch.category === 'COMPANY_CONSUMABLE' ? 'Litres' : 'Pcs'),
      assignedByStore: true,
      isDirectUnbatched: false,
      batchLines: [
        {
          batchId: batch.batchId,
          supplierBatchNo: batch.supplierBatchNo || batch.batchId,
          grnNo: batch.grnNo,
          issuedQty: qtyToIssue,
          expiryDate: batch.expiryDate,
          availableBalance: avail
        }
      ],
      isOverride: false
    };

    const evalRes = reEvaluateOverride(newLine);
    newLine.isOverride = evalRes.isOverride;
    newLine.warningMessage = evalRes.warning;

    setLines(prev => [...prev, newLine]);
    setSelectedExtraBatchId('');
    setExtraAssignQty(1);
    setShowStoreAssignBox(false);
  };

  const handleRemoveStoreAssignedLine = (lineIdx: number) => {
    setLines(prev => prev.filter((_, idx) => idx !== lineIdx));
  };

  // Check FIFO/FEFO deviation across all lines
  const hasAnyFifoOverride = useMemo(() => {
    return lines.some(l => l.isOverride);
  }, [lines]);

  // Helper to re-evaluate FIFO override on a line
  const reEvaluateOverride = (lineState: EditableLineState): { isOverride: boolean; warning?: string } => {
    const formattedChosen: BatchIssueLine[] = lineState.batchLines.map(bl => ({
      batchId: bl.batchId,
      grnNo: bl.grnNo,
      supplierBatchNo: bl.supplierBatchNo,
      issuedQty: bl.issuedQty,
      expiryDate: bl.expiryDate,
      uom: lineState.uom
    }));

    const check = detectFifoOverrides(
      formattedChosen,
      {
        itemName: lineState.itemName,
        category: lineState.category,
        materialType: lineState.materialType,
        customer: lineState.customer,
        partCode: lineState.partCode,
        colour: lineState.colour,
        requestedQty: lineState.requestedQty,
        plant: activePlant
      },
      plantBatches
    );

    return {
      isOverride: check.isOverride,
      warning: check.warningMessage
    };
  };

  // Handler: Change quantity for a batch line
  const handleUpdateBatchQty = (lineIndex: number, batchIndex: number, newQty: number) => {
    setLines(prev => {
      const next = [...prev];
      const targetLine = { ...next[lineIndex] };
      const targetBatches = [...targetLine.batchLines];

      const current = targetBatches[batchIndex];
      targetBatches[batchIndex] = {
        ...current,
        issuedQty: Math.max(0, newQty)
      };

      targetLine.batchLines = targetBatches;
      const evalResult = reEvaluateOverride(targetLine);
      targetLine.isOverride = evalResult.isOverride;
      targetLine.warningMessage = evalResult.warning;

      next[lineIndex] = targetLine;
      return next;
    });
  };

  // Confirm and Execute Issue
  const handleConfirmIssue = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmissionError(null);

    if (!mrn) return;

    if (!isAuthorizedToIssue) {
      setSubmissionError('Access Denied: Only Store Incharge or Plant Head can issue materials.');
      return;
    }

    // Prepare line allocations (including Customer & Vendor ownership metadata for Store-assigned items)
    const lineAllocations = lines.map(l => ({
      requisitionLineId: l.requisitionLineId,
      itemName: l.itemName,
      category: l.category,
      materialType: l.materialType,
      partCode: l.partCode,
      colour: l.colour,
      customer: l.customer,
      uom: l.uom,
      requestedQty: l.requestedQty,
      assignedByStore: l.assignedByStore,
      isDirectUnbatched: l.isDirectUnbatched,
      batchLines: l.batchLines.map(bl => ({
        batchId: bl.batchId,
        grnNo: bl.grnNo,
        supplierBatchNo: bl.supplierBatchNo,
        issuedQty: bl.issuedQty,
        expiryDate: bl.expiryDate,
        uom: l.uom
      }))
    }));

    // If override, validate reason
    if (hasAnyFifoOverride) {
      if (!overrideReasonCode) {
        setSubmissionError('FIFO Override Reason is mandatory when bypassing older/earlier-expiry batches.');
        return;
      }
      if (overrideReasonCode === 'Other' && !overrideRemark.trim()) {
        setSubmissionError('Supervisor remark is mandatory when selecting "Other" override reason.');
        return;
      }
    }

    const result = issueMaterialRequisitionWithBatches({
      mrnNo: mrn.mrnNo,
      storeInchargeName,
      storeRemarks: storeRemarks.trim() || undefined,
      lineAllocations,
      fifoStatus: hasAnyFifoOverride ? 'FIFO Override' : 'FIFO OK',
      overrideReasonCode: hasAnyFifoOverride ? overrideReasonCode : undefined,
      overrideRemark: hasAnyFifoOverride ? (overrideRemark.trim() || overrideReasonCode) : undefined
    });

    if (!result.success) {
      setSubmissionError(result.error || 'Failed to issue material.');
      return;
    }

    clearFormDraft(issueDraftKey);
    onSuccess(result.minNo);
  };

  if (!isOpen || !mrn) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-[24px] max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 max-h-[94vh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-150 relative">
        
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#ececec] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center text-[#8a6521] shrink-0">
              <Layers className="w-5 h-5 text-[#c09748]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#8a6521] px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be]">
                  {mrn.mrnNo}
                </span>
                <h3 className="font-serif font-normal text-lg sm:text-xl text-[#17191c]">
                  Store Material Issue Wizard (FIFO / FEFO)
                </h3>
              </div>
              <p className="text-xs text-[#777b86] mt-0.5">
                Target Job Card: <strong className="text-[#17191c] font-mono">{mrn.jobCardNo}</strong> | Customer: <strong>{mrn.customer}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unauthorized Role Warning */}
        {!isAuthorizedToIssue && (
          <div className="p-3 rounded-[16px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              <strong>Read-Only Mode:</strong> Logged in as <strong>{currentUser?.name} ({currentUser?.role})</strong>. Only <strong>Store Incharge</strong> or <strong>Plant Head</strong> can confirm material issuance.
            </span>
          </div>
        )}

        {/* Global Error Banner */}
        {submissionError && (
          <div className="p-3 rounded-[16px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 animate-in fade-in">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="font-medium leading-relaxed">{submissionError}</div>
          </div>
        )}

        <form onSubmit={handleConfirmIssue} className="space-y-4">
          {/* Painter-Wise Demand Breakdown Summary inside Wizard (Consolidated by Unique Painter Name) */}
          {mrn.painterDemands && mrn.painterDemands.length > 0 && (() => {
            const groupedPainters = groupPainterDemandsByPainter(mrn.painterDemands);
            return (
              <div className="p-3.5 rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] space-y-2">
                <div className="text-[10.5px] font-mono font-bold text-[#8a6521] uppercase tracking-wider flex items-center justify-between">
                  <span>Assigned Painters &amp; Production Floor Breakdown ({groupedPainters.length} Painter{groupedPainters.length > 1 ? 's' : ''})</span>
                  <span className="text-[#17191c]">Transferring to Floor</span>
                </div>
                <div className="space-y-1.5">
                  {groupedPainters.map(gp => (
                    <div key={gp.painterKey} className="p-2.5 rounded-[12px] bg-white border border-[#f4e5be] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <strong className="text-[#17191c]">{formatPainterName(gp.painterName)}</strong>
                        <span className="text-[#777b86] font-mono ml-1.5">({gp.boothLabel})</span>
                        {gp.partyBreakdownLabel && (
                          <span className="text-[#777b86] ml-2">
                            • Party: <strong className="text-[#8a6521]">{gp.partyBreakdownLabel}</strong>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {gp.companyMaterials.map((cm, cmi) => (
                          <span key={cmi} className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[10.5px] font-mono text-[#17191c]">
                            {cm.materialName}: <strong className="text-[#8a6521]">{cm.qty} {cm.uom}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* ========================================================================= */}
          {/* DEMAND LINES GROUP (PARTY SUBSTRATES & COMPANY CONSUMABLES)               */}
          {/* ========================================================================= */}
          <div className="space-y-3">
            {lines.map((line, lineIdx) => {
              const isChem = isChemicalConsumable(line.materialType, line.category, line.itemName);
              const totalAllocatedForLine = line.batchLines.reduce((sum, b) => sum + Number(b.issuedQty || 0), 0);
              const pendingQty = Math.max(0, line.requestedQty - totalAllocatedForLine);

              return (
                <div 
                  key={line.requisitionLineId || lineIdx}
                  className="p-4 rounded-[20px] bg-[#fafafb] border border-[#ececec] space-y-3 shadow-2xs"
                >
                  {/* Line Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#ececec]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${
                        isChem
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          : 'bg-white text-[#777b86] border-[#ececec]'
                      }`}>
                        {isChem ? 'Vendor • Chemical (FEFO)' : 'Customer • Substrate (FIFO)'}
                      </span>
                      {line.assignedByStore && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4]">
                          Store Assigned
                        </span>
                      )}
                      <h4 className="text-xs sm:text-sm font-semibold text-[#17191c] truncate">
                        {line.itemName}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono shrink-0">
                      <span className="text-[#777b86]">Demanded:</span>
                      <strong className="text-[#17191c] font-bold">{line.requestedQty} {line.uom}</strong>
                      <span>•</span>
                      <span className={pendingQty === 0 ? 'text-emerald-700 font-bold' : 'text-amber-800 font-bold'}>
                        {totalAllocatedForLine} Allocated
                      </span>
                      {line.assignedByStore && (
                        <button
                          type="button"
                          onClick={() => handleRemoveStoreAssignedLine(lineIdx)}
                          className="p-1 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition"
                          title="Remove Store-assigned item"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline FIFO Override Warning Card */}
                  {line.isOverride && (
                    <div className="p-3 rounded-[16px] bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 animate-in fade-in">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-[11px] leading-relaxed">
                        {line.warningMessage || 'FEFO/FIFO Deviation Detected: An older or earlier-expiring available batch was bypassed. A mandatory reason code must be documented.'}
                      </div>
                    </div>
                  )}

                  {/* Linked GRN Allocation & Material Issue Statement (No Dropdown - Tied to Job Card GRN) */}
                  <div className="space-y-2.5">
                    <div className="text-[10px] font-mono font-bold text-[#777b86] uppercase tracking-wider flex items-center justify-between">
                      <span>Linked Store Batch / GRN Allocation</span>
                      <span className="text-[#8a6521] font-semibold">
                        {line.isDirectUnbatched ? 'Direct Floor Transfer (Unbatched Consumable)' : 'Pre-Allocated From Store Batch / GRN'}
                      </span>
                    </div>

                    {line.batchLines.map((batchLine, batchIdx) => {
                      const balanceAfter = Math.max(0, batchLine.availableBalance - batchLine.issuedQty);
                      const matchingBatch = plantBatches.find(b => b.batchId === batchLine.batchId);
                      const shelf = matchingBatch ? calculateBatchShelfLife(matchingBatch) : null;
                      const grnDisplay = batchLine.grnNo || linkedJobCard?.sourceGrnNo || mrn?.sourceGrnNo || matchingBatch?.grnNo || 'PK-GRN-2026';
                      const lotDisplay = batchLine.supplierBatchNo || matchingBatch?.supplierBatchNo || linkedJobCard?.batchLotNo || 'LOT-INW';
                      const totalReceivedInGrn = matchingBatch?.receivedQty || (batchLine.availableBalance >= line.requestedQty ? batchLine.availableBalance : line.requestedQty);

                      return (
                        <div
                          key={batchLine.batchId || batchIdx}
                          className="p-3.5 rounded-[18px] bg-white border border-[#ececec] shadow-2xs space-y-3"
                        >
                          {/* GRN & Batch Identity Meta Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-mono font-bold text-xs flex items-center gap-1.5 shadow-2xs">
                                <Warehouse className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>GRN: {grnDisplay}</span>
                              </span>
                              <span className="px-2.5 py-1 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] font-mono font-bold text-xs">
                                Lot / Batch: {lotDisplay}
                              </span>
                              {matchingBatch?.storageBay && (
                                <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[#777b86] font-mono text-[11px] flex items-center gap-1">
                                  <Layers className="w-3 h-3 text-[#777b86]" />
                                  <span>{matchingBatch.storageBay}</span>
                                </span>
                              )}
                            </div>

                            {/* Expiry / Age indicator */}
                            <div className="text-[11px] font-mono text-[#777b86]">
                              {shelf ? (
                                <span className={shelf.isExpired ? 'text-rose-700 font-bold' : shelf.isNearExpiry ? 'text-amber-800 font-bold' : 'text-[#777b86]'}>
                                  {batchLine.expiryDate ? `Exp: ${batchLine.expiryDate} (${shelf.daysLeft}d left)` : `${shelf.daysSinceReceived}d in store`}
                                </span>
                              ) : (
                                <span>Verified Lot</span>
                              )}
                            </div>
                          </div>

                          {/* 4-Box Metric Flow: Received in GRN -> Available in Store -> Issue Now Input -> Balance After */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                            {/* 1. Received in this GRN */}
                            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                              <div className="text-[9.5px] font-mono uppercase text-[#777b86] tracking-wider">
                                Received In GRN
                              </div>
                              <div className="text-sm font-mono font-bold text-[#17191c] mt-0.5">
                                {totalReceivedInGrn} <span className="text-xs font-normal text-[#777b86]">{line.uom}</span>
                              </div>
                              <div className="text-[10px] text-[#777b86] mt-0.5">Total Inward Lot</div>
                            </div>

                            {/* 2. Available in Store */}
                            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                              <div className="text-[9.5px] font-mono uppercase text-[#777b86] tracking-wider">
                                Available in Store
                              </div>
                              <div className="text-sm font-mono font-bold text-emerald-800 mt-0.5">
                                {batchLine.availableBalance} <span className="text-xs font-normal text-[#777b86]">{line.uom}</span>
                              </div>
                              <div className="text-[10px] text-emerald-700 mt-0.5">Current Stock</div>
                            </div>

                            {/* 3. Issue Qty Now (Editable input) */}
                            <div className="p-2.5 rounded-[14px] bg-white border-2 border-[#c09748]/60 shadow-2xs">
                              <label className="block text-[9.5px] font-mono uppercase font-bold text-[#8a6521] tracking-wider">
                                Issue Qty Now *
                              </label>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <input
                                  type="number"
                                  min="0"
                                  max={batchLine.availableBalance}
                                  step="any"
                                  value={batchLine.issuedQty}
                                  onChange={e => handleUpdateBatchQty(lineIdx, batchIdx, Number(e.target.value))}
                                  className="w-full h-7 px-2 rounded-[8px] border border-[#dcdfe4] font-mono font-bold text-sm text-[#17191c] bg-white focus:outline-none focus:border-[#c09748]"
                                />
                                <span className="text-xs font-mono font-semibold text-[#17191c] shrink-0">{line.uom}</span>
                              </div>
                              <div className="text-[10px] text-[#777b86] mt-0.5">
                                {line.requestedQty === batchLine.issuedQty ? 'Full Demanded Qty' : `${batchLine.issuedQty} of ${line.requestedQty} Demanded`}
                              </div>
                            </div>

                            {/* 4. Balance After Issue */}
                            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                              <div className="text-[9.5px] font-mono uppercase text-[#777b86] tracking-wider">
                                Balance After Issue
                              </div>
                              <div className="text-sm font-mono font-bold text-[#17191c] mt-0.5">
                                {balanceAfter} <span className="text-xs font-normal text-[#777b86]">{line.uom}</span>
                              </div>
                              <div className="text-[10px] text-[#777b86] mt-0.5">
                                {balanceAfter === 0 ? 'Lot Exhausted' : 'Retained in Store'}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ========================================================================= */}
          {/* STORE INCHARGE: ASSIGN ADDITIONAL CUSTOMER / VENDOR MATERIAL FROM LEDGER  */}
          {/* ========================================================================= */}
          {isAuthorizedToIssue && (
            <div className="p-3.5 rounded-[18px] bg-[#fafafb] border border-dashed border-[#dcdfe4] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#17191c] flex items-center gap-1.5">
                  <Boxes className="w-4 h-4 text-[#c09748]" />
                  <span>Assign Additional Material from Stock Ledger (Customer &amp; Vendor)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStoreAssignBox(prev => !prev)}
                  className="px-3 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1 transition active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showStoreAssignBox ? 'Hide Picker' : 'Add Customer / Vendor Stock'}</span>
                </button>
              </div>

              {showStoreAssignBox && (
                <div className="pt-2 border-t border-[#ececec] space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: 'ALL', label: 'All Stock' },
                        { key: 'COMPANY_CONSUMABLE', label: 'Vendor Chemicals (Paint / Thinner / Hardener)' },
                        { key: 'PARTY_MATERIAL', label: 'Customer Substrates' }
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setAssignOwnershipFilter(opt.key);
                          setSelectedExtraBatchId('');
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                          assignOwnershipFilter === opt.key
                            ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] font-bold'
                            : 'bg-white text-[#777b86] border-[#ececec] hover:text-[#17191c]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {assignableBatches.length === 0 ? (
                    <div className="text-xs text-[#777b86] py-1">
                      Is filter ke liye koi aur available stock batch bacha nahi hai.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-7 space-y-1">
                        <label className="block text-[10.5px] font-semibold text-[#777b86] uppercase font-mono">
                          Select Stock Batch (Customer / Vendor)
                        </label>
                        <select
                          value={selectedExtraBatchId}
                          onChange={e => {
                            const id = e.target.value;
                            setSelectedExtraBatchId(id);
                            const picked = assignableBatches.find(b => b.batchId === id);
                            if (picked) {
                              setExtraAssignQty(
                                picked.category === 'PARTY_MATERIAL'
                                  ? Math.min(Number(picked.balanceQty || 1), Number(mrn.requestedQty || picked.balanceQty || 1))
                                  : Math.min(Number(picked.balanceQty || 1), 5)
                              );
                            }
                          }}
                          className="w-full h-9 px-3 rounded-[12px] border border-[#dcdfe4] bg-white text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        >
                          <option value="">-- Choose Customer or Vendor Batch --</option>
                          {assignableBatches.map(b => (
                            <option key={b.batchId} value={b.batchId}>
                              [{b.category === 'COMPANY_CONSUMABLE' ? 'Vendor' : 'Customer'}] {b.itemName} • {b.supplierBatchNo || b.grnNo} ({b.customer || 'Internal'}) — Bal: {b.balanceQty} {b.uom}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="block text-[10.5px] font-semibold text-[#777b86] uppercase font-mono">
                          Assign Qty
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={extraAssignQty}
                          onChange={e => setExtraAssignQty(Number(e.target.value))}
                          className="w-full h-9 px-3 rounded-[12px] border border-[#dcdfe4] bg-white text-xs font-mono font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          disabled={!selectedExtraBatchId || extraAssignQty <= 0}
                          onClick={handleAddStoreAssignedBatch}
                          className="w-full h-9 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] disabled:opacity-50 text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer transition active:scale-95"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* MANDATORY FIFO OVERRIDE REASON (IF ANY DEVIATION DETECTED)                */}
          {/* ========================================================================= */}
          {hasAnyFifoOverride && (
            <div className="p-4 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-xs font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                <ShieldAlert className="w-4 h-4 text-[#c09748]" />
                <span>Document FIFO / FEFO Deviation Reason (Mandatory Compliance)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="block text-[10.5px] font-semibold text-[#777b86] uppercase font-mono">
                    Deviation Reason Code *
                  </label>
                  <select
                    value={overrideReasonCode}
                    onChange={e => setOverrideReasonCode(e.target.value as FifoOverrideReasonCode)}
                    className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] text-xs font-semibold text-[#17191c] bg-white focus:outline-none focus:border-[#c09748]"
                    required
                  >
                    {FIFO_OVERRIDE_REASONS.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10.5px] font-semibold text-[#777b86] uppercase font-mono">
                    Supervisor Authorization Remark {overrideReasonCode === 'Other' && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type="text"
                    value={overrideRemark}
                    onChange={e => setOverrideRemark(e.target.value)}
                    placeholder="e.g. Approved by Plant Head due to specific gloss run requirement."
                    className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] text-xs text-[#17191c] bg-white focus:outline-none focus:border-[#c09748]"
                    required={overrideReasonCode === 'Other'}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Store Incharge Sign-off & Storage Remarks */}
          <div className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="block text-[10.5px] font-semibold text-[#777b86] uppercase font-mono">
                Store Incharge Custody Sign-off
              </label>
              <input
                type="text"
                value={storeInchargeName}
                onChange={e => setStoreInchargeName(e.target.value)}
                className="w-full h-9 px-3 rounded-[12px] border border-[#dcdfe4] text-xs font-semibold text-[#17191c] bg-white focus:outline-none focus:border-[#c09748]"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[10.5px] font-semibold text-[#777b86] uppercase font-mono">
                Dispatch / Staging Notes (Optional)
              </label>
              <input
                type="text"
                value={storeRemarks}
                onChange={e => setStoreRemarks(e.target.value)}
                placeholder="e.g. Delivered to Booth #1 staging rack via trolley #2."
                className="w-full h-9 px-3 rounded-[12px] border border-[#dcdfe4] text-xs text-[#17191c] bg-white focus:outline-none focus:border-[#c09748]"
              />
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-[#ececec]">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] text-xs font-semibold cursor-pointer transition active:scale-95"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!isAuthorizedToIssue}
              className={`px-6 py-2.5 rounded-full font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer active:scale-95 border ${
                isAuthorizedToIssue
                  ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                  : 'bg-gray-200 text-gray-400 border-gray-200 cursor-not-allowed'
              }`}
            >
              <CheckSquare className="w-4 h-4 text-[#8a6521]" />
              <span>Confirm Transfer to Floor &amp; Generate MIN Slip</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
