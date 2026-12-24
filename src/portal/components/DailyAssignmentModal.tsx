import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Target,
  AlertCircle,
  Plus,
  FlaskConical,
  Trash2,
  Sparkles,
  Palette,
  ArrowLeft,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import { usePortalStore } from '../context/PortalStoreContext';
import { formatPainterName, matchesPlant } from '../utils/portalAuth';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { PKDropdown } from './PKDropdown';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import { TypeableDropdown, TypeableDropdownOption } from './TypeableDropdown';
import {
  JobCard,
  JobCardOrderLineItem,
  PainterProfile,
  PaintingBooth,
  AssignmentProcessStage,
  AssignmentShiftType,
  PainterAssignment,
  PainterChemicalType,
  PainterDailyMaterialAllocation,
  PainterBatchTaskLine,
  PainterBatchTeamEntry,
  ASSIGNMENT_PROCESS_STAGE_OPTIONS,
  PAINTER_CHEMICAL_TYPE_OPTIONS,
  PAINTER_CHEMICAL_UOM_OPTIONS,
  PainterChemicalUom,
  PainterChemicalCatalogMeta,
  normalizePainterUom,
  buildPainterChemicalOptions,
  buildColorShadeOptions,
  mergeLearnedOptions,
  resolveJobCardInwardParts,
  computeAssignmentBalance
} from '../types/portalTypes';

interface DailyMaterialDraftRow extends PainterDailyMaterialAllocation {
  id: string;
}

interface TaskDraftRow {
  id: string;
  partCode: string;
  partDescription: string;
  colorShade: string;
  dailyTargetQty: number;
}

interface PainterDraftRow {
  id: string;
  painterId: string;
  painterName: string;
  helperName: string;
  boothNumber: string;
  processStage: AssignmentProcessStage;
}

interface DailyAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  masterJobCard: JobCard;
  inwardParts?: JobCardOrderLineItem[];
  existingAssignments?: PainterAssignment[];
  availablePainters?: PainterProfile[];
  painters?: PainterProfile[];
  availableBooths?: PaintingBooth[];
  booths?: PaintingBooth[];
  onAssignBatch?: (batchData: {
    masterJobCardNo: string;
    assignmentDate: string;
    shift: AssignmentShiftType | string;
    painterId: string;
    painterName: string;
    helperName?: string;
    boothNumber: string;
    processStage: AssignmentProcessStage;
    painterEntries?: PainterBatchTeamEntry[];
    taskLines: PainterBatchTaskLine[];
    plannedMaterials?: PainterDailyMaterialAllocation[];
    remarks?: string;
  }) => { success: boolean; error?: string; assignments?: PainterAssignment[]; mrnNo?: string } | void;
  onAssign?: (data: {
    masterJobCardNo: string;
    assignmentDate: string;
    shift: AssignmentShiftType | string;
    painterId: string;
    painterName: string;
    helperName?: string;
    boothNumber: string;
    processStage: AssignmentProcessStage;
    partCode?: string;
    partDescription?: string;
    colorShade?: string;
    dailyTargetQty: number;
    plannedMaterials?: PainterDailyMaterialAllocation[];
    remarks?: string;
  }) => { success: boolean; error?: string } | void;
}

/**
 * Compact 2-Step Daily Painter Allocation Modal.
 * Full-screen on mobile (<640px) and centered editorial popup on tablet/desktop.
 */
export const DailyAssignmentModal: React.FC<DailyAssignmentModalProps> = ({
  isOpen,
  onClose,
  masterJobCard,
  inwardParts,
  existingAssignments,
  availablePainters,
  painters,
  availableBooths,
  booths,
  onAssignBatch,
  onAssign
}) => {
  const {
    stockBatches,
    finalisedVendors,
    jobCards,
    painterAssignments: allStoreAssignments,
    learnedColors,
    learnColorShades,
    learnedPainters,
    learnPainters,
    learnedHelpers,
    learnHelpers,
    learnedBooths,
    learnBooths,
    learnedProcesses,
    learnProcesses,
    activePlant,
    painters: allStorePainters,
    paintingBooths: allStoreBooths
  } = usePortalStore();

  const targetPlant = masterJobCard?.plant || activePlant;

  const isOtherPlantLabel = (text?: string): boolean => {
    if (!text || !targetPlant || targetPlant === 'ALL') return false;
    const lower = text.toLowerCase();
    const activeNorm = targetPlant.trim().toLowerCase();
    const allUnits = ['haridwar', 'vasai', 'vapi', 'mumbai'];
    return allUnits.some(unit => unit !== activeNorm && new RegExp(`\\b${unit}\\b`, 'i').test(lower));
  };

  const jcPlantMap = useMemo(() => {
    const map = new Map<string, string>();
    jobCards.forEach(jc => {
      if (jc.jobCardNo && jc.plant) map.set(jc.jobCardNo, jc.plant);
    });
    return map;
  }, [jobCards]);

  const plantScopedAssignments = useMemo(
    () =>
      allStoreAssignments.filter(a => {
        const jcPlant = jcPlantMap.get(a.masterJobCardNo || a.masterJobCardId || '');
        if (jcPlant) return matchesPlant(jcPlant, targetPlant);
        return !targetPlant || targetPlant === 'ALL';
      }),
    [allStoreAssignments, jcPlantMap, targetPlant]
  );

  const chemicalCatalogOptions = useMemo(
    () =>
      buildPainterChemicalOptions(finalisedVendors || [], stockBatches || [], p =>
        matchesPlant(p, targetPlant)
      ),
    [finalisedVendors, stockBatches, targetPlant]
  );

  const safePainters = useMemo(() => {
    const passed = (availablePainters || painters || []).filter(p => matchesPlant(p.plant, targetPlant));
    if (passed.length > 0) return passed;
    return allStorePainters.filter(p => matchesPlant(p.plant, targetPlant));
  }, [availablePainters, painters, allStorePainters, targetPlant]);

  const safeBooths = useMemo(() => {
    const passed = (availableBooths || booths || []).filter(b => matchesPlant(b.plant, targetPlant));
    if (passed.length > 0) return passed;
    return allStoreBooths.filter(b => matchesPlant(b.plant, targetPlant));
  }, [availableBooths, booths, allStoreBooths, targetPlant]);

  const availableCompanyBatches = useMemo(
    () =>
      stockBatches
        .filter(
          b =>
            b.category === 'COMPANY_CONSUMABLE' &&
            b.materialType !== 'substrate' &&
            b.status === 'Available' &&
            Number(b.balanceQty) > 0 &&
            matchesPlant(b.plant, masterJobCard?.plant || activePlant)
        )
        .slice()
        .sort((a, b) => {
          const da = a.receivedDate || '9999-12-31';
          const db = b.receivedDate || '9999-12-31';
          if (da !== db) return da.localeCompare(db);
          return (a.grnNo || '').localeCompare(b.grnNo || '');
        }),
    [stockBatches, masterJobCard, activePlant]
  );

  const partsList = useMemo<JobCardOrderLineItem[]>(() => {
    if (inwardParts && inwardParts.length > 0) return inwardParts;
    return resolveJobCardInwardParts(masterJobCard);
  }, [inwardParts, masterJobCard]);

  const masterBalance = useMemo(
    () => computeAssignmentBalance(masterJobCard, existingAssignments || [], partsList),
    [masterJobCard, existingAssignments, partsList]
  );

  const partBalancesMap = useMemo(() => {
    const map = new Map<string, number>();
    partsList.forEach(p => {
      const bal = computeAssignmentBalance(masterJobCard, existingAssignments || [], partsList, p.partCode);
      map.set(p.partCode.trim().toLowerCase(), bal.balancePending);
    });
    return map;
  }, [masterJobCard, existingAssignments, partsList]);

  const todayDateStr = new Date().toISOString().slice(0, 10);
  const defaultShift: AssignmentShiftType = 'General Day Shift (08:30 - 18:30)';
  const defaultProcessStage: AssignmentProcessStage = 'Full Coating System';
  const defaultCardColor =
    masterJobCard?.color && masterJobCard.color !== 'Multi-Colour / Painter-Wise'
      ? masterJobCard.color
      : '';

  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [painterRows, setPainterRows] = useState<PainterDraftRow[]>([]);
  const [taskRows, setTaskRows] = useState<TaskDraftRow[]>([]);
  const [plannedMaterials, setPlannedMaterials] = useState<DailyMaterialDraftRow[]>([]);
  const [remarks, setRemarks] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const assignDraftKey = `daily_assign::${masterJobCard.jobCardNo}`;
  const hydratedDraftKeyRef = useRef<string | null>(null);

  const helperOptions = useMemo(
    () =>
      mergeLearnedOptions(
        learnedHelpers.filter(h => !isOtherPlantLabel(h)),
        plantScopedAssignments.map(a => a.helperName),
        safePainters.map(p => formatPainterName(p.name))
      ),
    [learnedHelpers, plantScopedAssignments, safePainters, targetPlant]
  );

  const painterRichOptions = useMemo<TypeableDropdownOption<{ painterId: string; boothNo?: string }>[]>(() => {
    const seen = new Set<string>();
    const list: TypeableDropdownOption<{ painterId: string; boothNo?: string }>[] = [];
    const otherPlantPainterNames = new Set(
      allStorePainters
        .filter(p => !matchesPlant(p.plant, targetPlant))
        .map(p => formatPainterName(p.name).toLowerCase())
    );
    const pushRegistered = (p: PainterProfile) => {
      const displayName = formatPainterName(p.name);
      const key = displayName.toLowerCase();
      if (!displayName || key === '-' || seen.has(key)) return;
      seen.add(key);
      list.push({
        id: p.id,
        value: displayName,
        label: displayName,
        sublabel: p.boothNo?.split('(')[0]?.trim() || 'Floor Line',
        meta: { painterId: p.id, boothNo: p.boothNo }
      });
    };
    const pushLearned = (raw?: string) => {
      const displayName = formatPainterName(raw, '');
      const key = displayName.toLowerCase();
      if (!displayName || seen.has(key) || isOtherPlantLabel(displayName)) return;
      if (otherPlantPainterNames.has(key) && !safePainters.some(p => formatPainterName(p.name).toLowerCase() === key)) {
        return;
      }
      seen.add(key);
      list.push({
        value: displayName,
        label: displayName,
        sublabel: 'Saved Painter',
        meta: { painterId: `custom_${key.replace(/[^a-z0-9]+/g, '_')}` }
      });
    };

    safePainters.forEach(pushRegistered);
    learnedPainters.forEach(pushLearned);
    plantScopedAssignments.forEach(a => pushLearned(a.painterName));
    return list;
  }, [safePainters, learnedPainters, plantScopedAssignments, allStorePainters, targetPlant]);

  const boothRichOptions = useMemo<TypeableDropdownOption[]>(() => {
    const seen = new Set<string>();
    const list: TypeableDropdownOption[] = [];
    const otherPlantBoothNames = new Set(
      allStoreBooths
        .filter(b => !matchesPlant(b.plant, targetPlant))
        .map(b => b.name.trim().toLowerCase())
    );
    const pushBooth = (name?: string, sublabel?: string, isFleet?: boolean) => {
      const clean = (name || '').trim();
      const key = clean.toLowerCase();
      if (!clean || key === '-' || seen.has(key)) return;
      if (!isFleet && (isOtherPlantLabel(clean) || (otherPlantBoothNames.has(key) && !safeBooths.some(b => b.name.trim().toLowerCase() === key)))) {
        return;
      }
      seen.add(key);
      list.push({ value: clean, label: clean, sublabel });
    };
    safeBooths.forEach(b => pushBooth(b.name, b.type, true));
    learnedBooths.forEach(b => pushBooth(b, 'Saved Booth'));
    plantScopedAssignments.forEach(a => pushBooth(a.boothNumber, 'Recent Booth'));
    if (list.length === 0) {
      const plantTag = targetPlant && targetPlant !== 'ALL' ? `${targetPlant} Coating Line` : 'Conveyor Line';
      pushBooth(`Booth #1 (${plantTag})`, 'Floor Line', true);
    }
    return list;
  }, [safeBooths, learnedBooths, plantScopedAssignments, allStoreBooths, targetPlant]);

  const processOptions = useMemo(
    () =>
      mergeLearnedOptions(
        learnedProcesses,
        ASSIGNMENT_PROCESS_STAGE_OPTIONS.map(o => o.value),
        allStoreAssignments.map(a => a.processStage)
      ),
    [learnedProcesses, allStoreAssignments]
  );

  const colorShadeOptions = useMemo(
    () =>
      buildColorShadeOptions([
        defaultCardColor,
        masterJobCard?.color,
        ...(existingAssignments || []).map(a => a.colorShade),
        ...learnedColors,
        ...allStoreAssignments.map(a => a.colorShade),
        ...jobCards.map(j => j.color)
      ]),
    [defaultCardColor, masterJobCard?.color, existingAssignments, learnedColors, allStoreAssignments, jobCards]
  );

  useEffect(() => {
    if (isOpen) {
      const savedDraft = readFormDraft<{
        currentStep: 1 | 2;
        painterRows: PainterDraftRow[];
        taskRows: TaskDraftRow[];
        plannedMaterials: DailyMaterialDraftRow[];
        remarks: string;
      }>(assignDraftKey);

      if (savedDraft && (savedDraft.painterRows?.length > 0 || savedDraft.taskRows?.length > 0)) {
        setCurrentStep(savedDraft.currentStep === 2 ? 2 : 1);
        if (Array.isArray(savedDraft.painterRows) && savedDraft.painterRows.length > 0) {
          setPainterRows(savedDraft.painterRows);
        }
        if (Array.isArray(savedDraft.taskRows) && savedDraft.taskRows.length > 0) {
          setTaskRows(savedDraft.taskRows);
        }
        if (Array.isArray(savedDraft.plannedMaterials)) {
          setPlannedMaterials(savedDraft.plannedMaterials);
        }
        setRemarks(savedDraft.remarks || '');
        setErrorMsg(null);
        hydratedDraftKeyRef.current = assignDraftKey;
        return;
      }

      setCurrentStep(1);
      const initialPainter = safePainters[0];
      const initialBooth =
        initialPainter?.boothNo && safeBooths.some(b => b.name === initialPainter.boothNo)
          ? initialPainter.boothNo
          : (safeBooths[0]?.name || 'Booth #1 (Continuous Conveyor Line)');
      setPainterRows([
        {
          id: `prow_${Date.now()}`,
          painterId: initialPainter?.id || 'floor_painter',
          painterName: initialPainter ? formatPainterName(initialPainter.name) : (painterRichOptions[0]?.value || ''),
          helperName: '',
          boothNumber: initialBooth,
          processStage: defaultProcessStage
        }
      ]);
      const firstPartWithBal =
        partsList.find(p => (partBalancesMap.get(p.partCode.trim().toLowerCase()) || 0) > 0) ||
        partsList[0];
      const initialBal = firstPartWithBal
        ? (partsList.length > 1
            ? (partBalancesMap.get(firstPartWithBal.partCode.trim().toLowerCase()) || 0)
            : masterBalance.masterBalancePending)
        : masterBalance.masterBalancePending;

      setTaskRows([
        {
          id: `trow_${Date.now()}`,
          partCode: firstPartWithBal?.partCode || masterJobCard?.partCode || 'PART-01',
          partDescription: firstPartWithBal?.partDescription || masterJobCard?.partDescription || 'Raw Substrate',
          colorShade: defaultCardColor,
          dailyTargetQty: Math.min(initialBal, 2000)
        }
      ]);
      setPlannedMaterials([]);
      setRemarks('');
      setErrorMsg(null);
      hydratedDraftKeyRef.current = assignDraftKey;
    } else {
      hydratedDraftKeyRef.current = null;
      setErrorMsg(null);
    }
  }, [isOpen, assignDraftKey]);

  useEffect(() => {
    if (!isOpen || hydratedDraftKeyRef.current !== assignDraftKey) return;
    writeFormDraft(assignDraftKey, {
      currentStep,
      painterRows,
      taskRows,
      plannedMaterials,
      remarks
    });
  }, [isOpen, assignDraftKey, currentStep, painterRows, taskRows, plannedMaterials, remarks]);

  if (!isOpen) return null;

  const primaryPainterRow: PainterDraftRow = painterRows[0] || {
    id: 'prow_default',
    painterId: safePainters[0]?.id || 'floor_painter',
    painterName: safePainters[0]?.name || 'Floor Painter',
    helperName: '',
    boothNumber: safeBooths[0]?.name || 'Booth #1 (Continuous Conveyor Line)',
    processStage: defaultProcessStage
  };

  const getPartKey = (partCode: string) => partCode.trim().toLowerCase();

  const getPartOrderPending = (partCode: string): number => {
    if (partsList.length <= 1) return masterBalance.masterBalancePending;
    return partBalancesMap.get(getPartKey(partCode)) ?? masterBalance.masterBalancePending;
  };

  const getAllocatedInRowsForPart = (partCode: string, excludeRowId?: string): number => {
    const targetKey = getPartKey(partCode);
    return taskRows.reduce((sum, r) => {
      if (r.id === excludeRowId) return sum;
      return getPartKey(r.partCode) === targetKey ? sum + Number(r.dailyTargetQty || 0) : sum;
    }, 0);
  };

  const getTotalAllocatedInRows = (excludeRowId?: string): number => {
    return taskRows.reduce((sum, r) => (r.id === excludeRowId ? sum : sum + Number(r.dailyTargetQty || 0)), 0);
  };

  // Waterfall available balance BEFORE rowIndex (subtracts only prior rows 0 .. rowIndex - 1)
  const getRemainingBeforeRowIndex = (partCode: string, rowIndex: number): number => {
    const partPending = getPartOrderPending(partCode);
    const targetKey = getPartKey(partCode);
    let priorPartAllocated = 0;
    let priorMasterAllocated = 0;
    for (let i = 0; i < rowIndex; i += 1) {
      const r = taskRows[i];
      if (!r) continue;
      const q = Number(r.dailyTargetQty || 0);
      priorMasterAllocated += q;
      if (getPartKey(r.partCode) === targetKey) {
        priorPartAllocated += q;
      }
    }
    const masterRemainingBefore = Math.max(0, masterBalance.masterBalancePending - priorMasterAllocated);
    return Math.max(0, Math.min(partPending - priorPartAllocated, masterRemainingBefore));
  };

  const clampRowsWaterfall = (rows: TaskDraftRow[]): TaskDraftRow[] => {
    const usedByPart = new Map<string, number>();
    let usedMaster = 0;
    return rows.map(r => {
      const key = getPartKey(r.partCode);
      const avail = Math.max(
        0,
        Math.min(
          getPartOrderPending(r.partCode) - (usedByPart.get(key) || 0),
          masterBalance.masterBalancePending - usedMaster
        )
      );
      const clampedQty = r.dailyTargetQty === 0 ? 0 : Math.min(Math.max(0, r.dailyTargetQty), avail);
      usedByPart.set(key, (usedByPart.get(key) || 0) + clampedQty);
      usedMaster += clampedQty;
      return clampedQty === r.dailyTargetQty ? r : { ...r, dailyTargetQty: clampedQty };
    });
  };

  const getRemainingForPartInModal = (partCode: string, excludeRowId?: string): number => {
    const partPending = getPartOrderPending(partCode);
    const otherPartAllocated = getAllocatedInRowsForPart(partCode, excludeRowId);
    const otherTotalAllocated = getTotalAllocatedInRows(excludeRowId);
    const masterRemaining = Math.max(0, masterBalance.masterBalancePending - otherTotalAllocated);
    return Math.max(0, Math.min(partPending - otherPartAllocated, masterRemaining));
  };

  const totalBatchQty = getTotalAllocatedInRows();
  const remainingMasterAfterBatch = Math.max(0, masterBalance.masterBalancePending - totalBatchQty);
  const addableParts = partsList.filter(p => getRemainingForPartInModal(p.partCode) > 0);
  const hasAddableModel = remainingMasterAfterBatch > 0 && addableParts.length > 0;
  const distinctEnteredColors: string[] = Array.from(
    new Set<string>(taskRows.map(r => r.colorShade.trim()).filter(Boolean))
  );

  const getModelOptionsForRow = (rowIdx: number) =>
    partsList.map(p => {
      const rem = getRemainingBeforeRowIndex(p.partCode, rowIdx);
      return {
        value: p.partCode,
        label: p.partDescription,
        sublabel: p.partCode,
        badge: `${rem.toLocaleString('en-IN')} Bal`,
        disabled: rem <= 0
      };
    });

  const handlePainterRowPainterInput = (rowId: string, typedName: string) => {
    const norm = typedName.trim().toLowerCase();
    const matched = safePainters.find(
      p => formatPainterName(p.name).toLowerCase() === norm || p.name.trim().toLowerCase() === norm
    );
    const resolvedId = matched
      ? matched.id
      : norm
        ? `custom_${norm.replace(/[^a-z0-9]+/g, '_')}`
        : 'floor_painter';
    setPainterRows(prev =>
      prev.map(r => {
        if (r.id !== rowId) return r;
        const nextBooth =
          matched?.boothNo && safeBooths.some(b => b.name === matched.boothNo)
            ? matched.boothNo
            : r.boothNumber;
        return {
          ...r,
          painterId: resolvedId,
          painterName: typedName,
          boothNumber: nextBooth
        };
      })
    );
  };

  const handlePainterRowSelectOption = (
    rowId: string,
    opt: TypeableDropdownOption<{ painterId: string; boothNo?: string }>
  ) => {
    const metaBooth = opt.meta?.boothNo;
    setPainterRows(prev =>
      prev.map(r => {
        if (r.id !== rowId) return r;
        const matchedBooth =
          metaBooth && safeBooths.some(b => b.name === metaBooth)
            ? metaBooth
            : r.boothNumber;
        return {
          ...r,
          painterId: opt.meta?.painterId || r.painterId,
          painterName: opt.value,
          boothNumber: matchedBooth
        };
      })
    );
  };

  const handlePainterRowFieldChange = <K extends keyof PainterDraftRow>(
    rowId: string,
    field: K,
    val: PainterDraftRow[K]
  ) => {
    setPainterRows(prev => prev.map(r => (r.id === rowId ? { ...r, [field]: val } : r)));
  };

  const handleAddPainterRow = () => {
    const usedNames = new Set(painterRows.map(r => r.painterName.trim().toLowerCase()));
    const nextPainter = safePainters.find(p => !usedNames.has(formatPainterName(p.name).toLowerCase())) || safePainters[0];
    const nextBooth =
      nextPainter?.boothNo && safeBooths.some(b => b.name === nextPainter.boothNo)
        ? nextPainter.boothNo
        : (safeBooths[painterRows.length % Math.max(1, safeBooths.length)]?.name ||
            primaryPainterRow.boothNumber ||
            'Booth #1 (Continuous Conveyor Line)');
    setPainterRows(prev => [
      ...prev,
      {
        id: `prow_${Date.now()}_${prev.length}`,
        painterId: nextPainter?.id || 'floor_painter',
        painterName: nextPainter ? formatPainterName(nextPainter.name) : '',
        helperName: '',
        boothNumber: nextBooth,
        processStage: defaultProcessStage
      }
    ]);
  };

  const handleAddModelRow = (partOverride?: JobCardOrderLineItem) => {
    const candidate =
      partOverride && getRemainingForPartInModal(partOverride.partCode) > 0
        ? partOverride
        : addableParts[0];

    if (!candidate) return;

    const partCode = candidate.partCode;
    const partDescription = candidate.partDescription || masterJobCard?.partDescription || 'Raw Substrate';
    const avail = getRemainingForPartInModal(partCode);
    if (avail <= 0) return;
    const reuseColor = distinctEnteredColors.length === 1 ? distinctEnteredColors[0] : defaultCardColor;

    setTaskRows(prev => [
      ...prev,
      {
        id: `trow_${Date.now()}_${prev.length}`,
        partCode,
        partDescription,
        colorShade: reuseColor,
        dailyTargetQty: Math.min(avail, 2000)
      }
    ]);
  };

  const handleSelectAllAvailableModels = () => {
    const newRows: TaskDraftRow[] = [];
    const runningByPart = new Map<string, number>();
    let runningTotal = 0;

    taskRows.forEach(r => {
      const k = getPartKey(r.partCode);
      runningByPart.set(k, (runningByPart.get(k) || 0) + Number(r.dailyTargetQty || 0));
      runningTotal += Number(r.dailyTargetQty || 0);
    });

    const reuseColor = distinctEnteredColors[0] || defaultCardColor;

    partsList.forEach((part, idx) => {
      const k = getPartKey(part.partCode);
      const partPending = getPartOrderPending(part.partCode);
      const alreadyForPart = runningByPart.get(k) || 0;
      const masterAvail = Math.max(0, masterBalance.masterBalancePending - runningTotal);
      const avail = Math.max(0, Math.min(partPending - alreadyForPart, masterAvail));

      if (avail > 0) {
        runningByPart.set(k, alreadyForPart + avail);
        runningTotal += avail;
        newRows.push({
          id: `trow_all_${Date.now()}_${idx}`,
          partCode: part.partCode,
          partDescription: part.partDescription,
          colorShade: reuseColor,
          dailyTargetQty: avail
        });
      }
    });

    if (newRows.length > 0) {
      setTaskRows(prev => {
        const cleanedPrev = prev.filter(r => Number(r.dailyTargetQty) > 0 || r.colorShade.trim());
        return [...cleanedPrev, ...newRows];
      });
    }
  };

  const handleApplyColorToEmptyRows = (colorVal: string) => {
    if (!colorVal.trim()) return;
    setTaskRows(prev =>
      prev.map(r => (!r.colorShade.trim() ? { ...r, colorShade: colorVal.trim() } : r))
    );
  };

  const handleModelRowPartChange = (rowId: string, pickedPartCode: string) => {
    const picked = partsList.find(p => p.partCode === pickedPartCode);
    if (!picked) return;
    setTaskRows(prev => {
      const idx = prev.findIndex(r => r.id === rowId);
      let priorPart = 0;
      let priorMaster = 0;
      const targetKey = getPartKey(picked.partCode);
      for (let i = 0; i < idx; i += 1) {
        const q = Number(prev[i]?.dailyTargetQty || 0);
        priorMaster += q;
        if (getPartKey(prev[i].partCode) === targetKey) priorPart += q;
      }
      const nextMax = Math.max(
        0,
        Math.min(
          getPartOrderPending(picked.partCode) - priorPart,
          masterBalance.masterBalancePending - priorMaster
        )
      );
      if (nextMax <= 0) return prev;
      const updated = prev.map(r =>
        r.id === rowId
          ? {
              ...r,
              partCode: picked.partCode,
              partDescription: picked.partDescription,
              dailyTargetQty: r.dailyTargetQty > 0 ? Math.min(r.dailyTargetQty, nextMax) : nextMax
            }
          : r
      );
      return clampRowsWaterfall(updated);
    });
  };

  const handleModelRowQtyChange = (rowId: string, rawVal: string, maxForRow: number) => {
    const digitsOnly = rawVal.replace(/\D/g, '');
    if (digitsOnly === '') {
      setTaskRows(prev => prev.map(r => (r.id === rowId ? { ...r, dailyTargetQty: 0 } : r)));
      return;
    }
    const parsed = Math.max(0, Math.floor(Number(digitsOnly) || 0));
    setTaskRows(prev =>
      clampRowsWaterfall(
        prev.map(r => (r.id === rowId ? { ...r, dailyTargetQty: Math.min(maxForRow, parsed) } : r))
      )
    );
  };

  const handleModelRowColorChange = (rowId: string, colorVal: string) => {
    setTaskRows(prev => prev.map(r => (r.id === rowId ? { ...r, colorShade: colorVal } : r)));
  };

  const resolveDefaultProcessForChemType = (
    mType: PainterDailyMaterialAllocation['materialType']
  ): AssignmentProcessStage => {
    const activeProcs = painterRows.map(r => r.processStage.trim()).filter(Boolean);
    const findActive = (needle: string) =>
      activeProcs.find(p => p.toLowerCase().includes(needle));
    if (mType === 'PRIMER') return findActive('primer') || 'Primer';
    if (mType === 'LEQUER') return findActive('topcoat') || findActive('clear') || 'Topcoat / Clear Coat';
    if (mType === 'PAINT') return findActive('basecoat') || activeProcs[0] || defaultProcessStage;
    return activeProcs[0] || defaultProcessStage;
  };

  const handleAddDailyMaterial = (preset?: {
    materialName: string;
    materialType: PainterDailyMaterialAllocation['materialType'];
    qty: number;
    uom: PainterChemicalUom;
    stockBatchId?: string;
    sourceGrnNo?: string;
    batchNumber?: string;
    isDirectFloorAssign?: boolean;
    colour?: string;
    processStage?: AssignmentProcessStage;
  }) => {
    const baseQty = Math.max(1, totalBatchQty || 100);
    const scaledPaint = Math.max(0.5, Number((baseQty * 0.015).toFixed(2)));
    const hasGrn = Boolean(preset?.stockBatchId || preset?.sourceGrnNo);
    const matType = preset?.materialType ?? 'PAINT';
    setPlannedMaterials(prev => [
      ...prev,
      {
        id: `dmat_${Date.now()}_${prev.length}`,
        materialName: preset?.materialName ?? '',
        materialType: matType,
        qty: preset?.qty ?? scaledPaint,
        uom: preset?.uom ?? 'Litres',
        stockBatchId: preset?.stockBatchId,
        sourceGrnNo: preset?.sourceGrnNo,
        batchNumber: preset?.batchNumber,
        isDirectFloorAssign: preset?.isDirectFloorAssign ?? !hasGrn,
        colour: preset?.colour ?? (distinctEnteredColors.length === 1 ? distinctEnteredColors[0] : undefined),
        processStage: preset?.processStage ?? resolveDefaultProcessForChemType(matType)
      }
    ]);
  };

  const handleAutoEstimateMaterials = () => {
    const qtyByColor = new Map<string, { label: string; qty: number }>();
    let totalPcs = 0;

    taskRows.forEach(r => {
      const q = Number(r.dailyTargetQty || 0);
      if (q <= 0) return;
      totalPcs += q;
      const cLabel = r.colorShade.trim();
      const cKey = cLabel.toLowerCase();
      if (cLabel) {
        const prev = qtyByColor.get(cKey);
        if (prev) prev.qty += q;
        else qtyByColor.set(cKey, { label: cLabel, qty: q });
      }
    });

    const effectiveTotal = Math.max(1, totalPcs || masterBalance.masterBalancePending || 100);
    const estimatedRows: DailyMaterialDraftRow[] = [];
    let totalPaintLtr = 0;

    if (qtyByColor.size > 0) {
      Array.from(qtyByColor.values()).forEach((entry, idx) => {
        const paintLtr = Math.max(0.25, Number((entry.qty * 0.012).toFixed(2)));
        totalPaintLtr += paintLtr;
        estimatedRows.push({
          id: `dmat_p_${Date.now()}_${idx}`,
          materialName: `Basecoat 2K PU Paint (${entry.label})`,
          materialType: 'PAINT',
          qty: paintLtr,
          uom: 'Litres',
          isDirectFloorAssign: true,
          colour: entry.label,
          processStage: resolveDefaultProcessForChemType('PAINT')
        });
      });
    } else {
      const paintLtr = Math.max(0.5, Number((effectiveTotal * 0.012).toFixed(2)));
      totalPaintLtr = paintLtr;
      estimatedRows.push({
        id: `dmat_p_${Date.now()}`,
        materialName: 'Basecoat 2K PU Paint',
        materialType: 'PAINT',
        qty: paintLtr,
        uom: 'Litres',
        isDirectFloorAssign: true,
        processStage: resolveDefaultProcessForChemType('PAINT')
      });
    }

    const hardenerLtr = Math.max(0.25, Number((totalPaintLtr * 0.25).toFixed(2)));
    const thinnerLtr = Math.max(0.25, Number((totalPaintLtr * 0.35).toFixed(2)));

    estimatedRows.push(
      {
        id: `dmat_h_${Date.now()}`,
        materialName: '2K PU Hardener',
        materialType: 'HARDNER',
        qty: hardenerLtr,
        uom: 'Litres',
        isDirectFloorAssign: true,
        processStage: resolveDefaultProcessForChemType('HARDNER')
      },
      {
        id: `dmat_t_${Date.now()}`,
        materialName: 'PU Thinner 400 Solvent',
        materialType: 'THINNER',
        qty: thinnerLtr,
        uom: 'Litres',
        isDirectFloorAssign: true,
        processStage: resolveDefaultProcessForChemType('THINNER')
      }
    );

    setPlannedMaterials(estimatedRows);
  };

  const validateStep1 = (): boolean => {
    setErrorMsg(null);
    if (masterBalance.masterBalancePending <= 0) {
      setErrorMsg('Is Master Job Card me koi pending balance nahi bacha hai.');
      return false;
    }
    if (painterRows.length === 0 || painterRows.some(r => !r.painterName.trim())) {
      setErrorMsg('Kam se kam ek active Floor Painter select karein.');
      return false;
    }
    if (painterRows.some(r => !r.boothNumber.trim())) {
      setErrorMsg('Har painter row ke liye Spray Booth / Line select karein.');
      return false;
    }
    if (painterRows.some(r => !r.processStage)) {
      setErrorMsg('Har painter row ke liye Process stage select karein.');
      return false;
    }
    const activeRows = taskRows.filter(r => Number(r.dailyTargetQty) > 0);
    if (activeRows.length === 0) {
      setErrorMsg('Kam se kam ek Model aur Daily Target Qty (> 0) add karein.');
      return false;
    }
    if (activeRows.some(r => !r.colorShade.trim())) {
      setErrorMsg('Har model / split row ke saamne Colour / Shade zaroor fill karein.');
      return false;
    }
    if (totalBatchQty > masterBalance.masterBalancePending) {
      setErrorMsg(
        `Total Assigned Qty (${totalBatchQty} pcs) Master Balance Pending (${masterBalance.masterBalancePending} pcs) se zyada hai.`
      );
      return false;
    }
    if (partsList.length > 1) {
      const sumByPart = new Map<string, { desc: string; sum: number }>();
      activeRows.forEach(r => {
        const k = getPartKey(r.partCode);
        const prev = sumByPart.get(k);
        if (prev) prev.sum += Number(r.dailyTargetQty);
        else sumByPart.set(k, { desc: r.partDescription, sum: Number(r.dailyTargetQty) });
      });

      for (const [k, info] of sumByPart.entries()) {
        const avail = getPartOrderPending(k);
        if (info.sum > avail) {
          setErrorMsg(
            `${info.desc} ke sabhi splits ka total (${info.sum} pcs) uske pending balance (${avail} pcs) se zyada hai.`
          );
          return false;
        }
      }
    }
    return true;
  };

  const goToStep = (step: 1 | 2) => {
    if (step === 1) {
      setErrorMsg(null);
      setCurrentStep(1);
      return;
    }
    if (validateStep1()) {
      setCurrentStep(2);
    }
  };

  const handleConfirmAssign = () => {
    if (currentStep !== 2) {
      goToStep(2);
      return;
    }
    if (!validateStep1()) return;

    const activeRows = taskRows.filter(r => Number(r.dailyTargetQty) > 0);
    const validMaterials: PainterDailyMaterialAllocation[] = plannedMaterials
      .filter(m => m.materialName.trim() && Number(m.qty) > 0)
      .map(({ id: _id, ...rest }) => ({
        ...rest,
        materialName: rest.materialName.trim(),
        qty: Number(rest.qty)
      }));

    const taskLines: PainterBatchTaskLine[] = activeRows.map(r => ({
      partCode: r.partCode,
      partDescription: r.partDescription,
      colorShade: r.colorShade.trim(),
      dailyTargetQty: Number(r.dailyTargetQty)
    }));

    learnColorShades(taskLines.map(t => t.colorShade));

    const painterEntries: PainterBatchTeamEntry[] = painterRows.map(r => ({
      painterId: r.painterId,
      painterName: r.painterName.trim(),
      helperName: r.helperName.trim() || undefined,
      boothNumber: r.boothNumber.trim(),
      processStage: r.processStage.trim()
    }));

    learnPainters(painterEntries.map(e => e.painterName));
    learnHelpers(painterEntries.map(e => e.helperName));
    learnBooths(painterEntries.map(e => e.boothNumber));
    learnProcesses([
      ...painterEntries.map(e => e.processStage),
      ...validMaterials.map(m => m.processStage)
    ]);

    if (onAssignBatch) {
      const res = onAssignBatch({
        masterJobCardNo: masterJobCard.jobCardNo,
        assignmentDate: todayDateStr,
        shift: defaultShift,
        painterId: primaryPainterRow.painterId,
        painterName: primaryPainterRow.painterName,
        helperName: primaryPainterRow.helperName.trim() || undefined,
        boothNumber: primaryPainterRow.boothNumber,
        processStage: primaryPainterRow.processStage,
        painterEntries,
        taskLines,
        plannedMaterials: validMaterials,
        remarks: remarks.trim() || undefined
      });
      if (!res || res.success) {
        clearFormDraft(assignDraftKey);
        onClose();
      } else {
        setErrorMsg(res.error || 'Failed to create painter task assignments.');
      }
      return;
    }

    if (onAssign) {
      const primary = taskLines[0];
      const res = onAssign({
        masterJobCardNo: masterJobCard.jobCardNo,
        assignmentDate: todayDateStr,
        shift: defaultShift,
        painterId: primaryPainterRow.painterId,
        painterName: primaryPainterRow.painterName,
        helperName: primaryPainterRow.helperName.trim() || undefined,
        boothNumber: primaryPainterRow.boothNumber,
        processStage: primaryPainterRow.processStage,
        partCode: primary.partCode,
        partDescription: primary.partDescription,
        colorShade: primary.colorShade,
        dailyTargetQty: primary.dailyTargetQty,
        plannedMaterials: validMaterials,
        remarks: remarks.trim() || undefined
      });
      if (!res || res.success) {
        clearFormDraft(assignDraftKey);
        onClose();
      } else {
        setErrorMsg(res.error || 'Failed to create daily assignment.');
      }
    }
  };

  const activeTaskRows = taskRows.filter(r => Number(r.dailyTargetQty) > 0);
  const allocatedPercent =
    masterBalance.totalOrder > 0
      ? Math.min(100, Math.round(((masterBalance.completedOk + totalBatchQty) / masterBalance.totalOrder) * 100))
      : 0;
  const boothShortLabel = primaryPainterRow.boothNumber.split('(')[0]?.trim() || primaryPainterRow.boothNumber;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden overscroll-none"
    >
      <div
        className="bg-white w-full h-full sm:h-auto sm:max-h-[90dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden overscroll-contain text-xs font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150"
      >
        {/* 1. Compact Editorial Popup Header + Connected 2-Step Stepper */}
        <header className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 py-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c09748] shrink-0" />
                <span className="text-[11px] font-mono font-bold text-[#8a6521] tracking-wide truncate">
                  {masterJobCard.jobCardNo} • {formatDateDDMMYYYY(todayDateStr)} • Pending {masterBalance.masterBalancePending.toLocaleString('en-IN')} Pcs
                </span>
              </div>
              <h3 className="text-lg sm:text-[22px] font-serif text-[#17191c] font-normal tracking-tight leading-tight truncate">
                Assign Painter Target
              </h3>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0 active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            {[
              { step: 1 as const, label: '1. Painter & Models' },
              { step: 2 as const, label: '2. Chemicals (Optional)' }
            ].map((item, idx) => {
              const isActive = currentStep === item.step;
              const isDone = currentStep > item.step;
              return (
                <React.Fragment key={item.step}>
                  {idx > 0 && (
                    <div
                      className={`h-[1.5px] w-4 sm:w-6 rounded-full shrink-0 ${
                        isDone || isActive ? 'bg-[#c09748]' : 'bg-[#ececec]'
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => goToStep(item.step)}
                    className={`px-3.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition flex items-center gap-1.5 shrink-0 border ${
                      isActive
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] font-bold shadow-2xs'
                        : isDone
                          ? 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
                          : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4] hover:bg-white'
                    }`}
                  >
                    {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748] shrink-0" />}
                    <span>{item.label}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </header>

        {/* 2. Form Body + Sticky Footer */}
        <form
          onSubmit={e => {
            e.preventDefault();
            if (currentStep === 1) goToStep(2);
          }}
          className="flex-1 min-h-0 flex flex-col"
        >
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4">
            <div data-pk-dropdown-scope className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] text-[#17191c] text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#c09748] shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* ============================================================ */}
            {/* STEP 1: PAINTERS TEAM TABLE & MODEL / COLOUR ALLOCATION      */}
            {/* ============================================================ */}
            {currentStep === 1 && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Painters, Helper, Booth & Process Table */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                      Painters &amp; Process ({painterRows.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddPainterRow}
                      className="py-1 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[10.5px] font-semibold cursor-pointer flex items-center gap-1 transition shadow-2xs active:scale-95 leading-none"
                    >
                      <Plus className="w-3 h-3 text-[#c09748]" />
                      <span>Add Painter</span>
                    </button>
                  </div>

                  {/* Desktop Table (>=640px) matching Models & Colour Splits Table Format */}
                  <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                    <table className="w-full table-fixed text-left text-xs border-collapse">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] uppercase tracking-wider">
                        <tr className="divide-x divide-[#ececec]">
                          <th className="py-2.5 px-2 w-[5%] text-center">SR</th>
                          <th className="py-2.5 px-3 w-[24%]">PAINTER *</th>
                          <th className="py-2.5 px-3 w-[22%]">HELPER</th>
                          <th className="py-2.5 px-3 w-[24%]">BOOTH NO. *</th>
                          <th className="py-2.5 px-3 w-[18%]">PROCESS *</th>
                          <th className="py-2.5 px-2 w-[7%] text-center">DEL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {painterRows.map((pRow, idx) => (
                          <tr key={pRow.id} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition-colors align-middle">
                            <td className="py-2 px-2 text-center font-mono text-[11px] text-[#777b86]">
                              {idx + 1}
                            </td>
                            <td className="p-0 min-w-0">
                              <TypeableDropdown<{ painterId: string; boothNo?: string }>
                                inlineCell
                                expandToScope
                                required
                                value={pRow.painterName}
                                richOptions={painterRichOptions}
                                selectedOptionId={pRow.painterId}
                                onChange={val => handlePainterRowPainterInput(pRow.id, val)}
                                onSelectOption={opt => handlePainterRowSelectOption(pRow.id, opt)}
                                headerLabel="Painters (Saved & Fleet)"
                                emptyText="Type new painter name & save"
                                placeholder="Type or select painter..."
                              />
                            </td>
                            <td className="p-0 min-w-0">
                              <TypeableDropdown
                                inlineCell
                                expandToScope
                                value={pRow.helperName}
                                options={helperOptions}
                                onChange={val => handlePainterRowFieldChange(pRow.id, 'helperName', val)}
                                headerLabel="Helpers (Saved & Floor Staff)"
                                emptyText="Type new helper name & save"
                                placeholder="Type or select helper..."
                              />
                            </td>
                            <td className="p-0 min-w-0">
                              <TypeableDropdown
                                inlineCell
                                expandToScope
                                required
                                value={pRow.boothNumber}
                                richOptions={boothRichOptions}
                                onChange={val => handlePainterRowFieldChange(pRow.id, 'boothNumber', val)}
                                onSelectOption={opt => handlePainterRowFieldChange(pRow.id, 'boothNumber', opt.value)}
                                headerLabel="Spray Booths / Lines (Saved & Fleet)"
                                emptyText="Type new booth / line & save"
                                placeholder="Type or select booth..."
                              />
                            </td>
                            <td className="p-0 min-w-0">
                              <TypeableDropdown
                                inlineCell
                                expandToScope
                                required
                                value={pRow.processStage}
                                options={processOptions}
                                onChange={val =>
                                  handlePainterRowFieldChange(pRow.id, 'processStage', val as AssignmentProcessStage)
                                }
                                headerLabel="Coating Processes (Saved & Standard)"
                                emptyText="Type new process & save"
                                placeholder="Type or select process..."
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <div className="flex items-center justify-center">
                                {painterRows.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() => setPainterRows(prev => prev.filter(r => r.id !== pRow.id))}
                                    title="Remove painter"
                                    className="p-1.5 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[#a3a6af] select-none">-</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards (<640px) matching Models Mobile Cards */}
                  <div className="sm:hidden space-y-2 p-0.5">
                    {painterRows.map((pRow, idx) => (
                      <div
                        key={pRow.id}
                        className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#17191c]">Painter #{idx + 1}</span>
                          {painterRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setPainterRows(prev => prev.filter(r => r.id !== pRow.id))}
                              title="Remove painter"
                              className="p-1 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-semibold text-[#777b86] block">Painter *</label>
                            <TypeableDropdown<{ painterId: string; boothNo?: string }>
                              required
                              value={pRow.painterName}
                              richOptions={painterRichOptions}
                              selectedOptionId={pRow.painterId}
                              onChange={val => handlePainterRowPainterInput(pRow.id, val)}
                              onSelectOption={opt => handlePainterRowSelectOption(pRow.id, opt)}
                              headerLabel="Painters (Saved & Fleet)"
                              emptyText="Type new painter name & save"
                              placeholder="Type or select painter..."
                              inputClassName="h-9 rounded-[10px] font-medium"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-semibold text-[#777b86] block">Helper</label>
                            <TypeableDropdown
                              value={pRow.helperName}
                              options={helperOptions}
                              onChange={val => handlePainterRowFieldChange(pRow.id, 'helperName', val)}
                              headerLabel="Helpers (Saved & Floor Staff)"
                              emptyText="Type new helper name & save"
                              placeholder="Type or select helper..."
                              inputClassName="h-9 rounded-[10px] font-medium"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-semibold text-[#777b86] block">Booth No. *</label>
                            <TypeableDropdown
                              required
                              value={pRow.boothNumber}
                              richOptions={boothRichOptions}
                              onChange={val => handlePainterRowFieldChange(pRow.id, 'boothNumber', val)}
                              onSelectOption={opt => handlePainterRowFieldChange(pRow.id, 'boothNumber', opt.value)}
                              headerLabel="Spray Booths / Lines (Saved & Fleet)"
                              emptyText="Type new booth / line & save"
                              placeholder="Type or select booth..."
                              inputClassName="h-9 rounded-[10px] font-medium"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-semibold text-[#777b86] block">Process *</label>
                            <TypeableDropdown
                              required
                              value={pRow.processStage}
                              options={processOptions}
                              onChange={val =>
                                handlePainterRowFieldChange(pRow.id, 'processStage', val as AssignmentProcessStage)
                              }
                              headerLabel="Coating Processes (Saved & Standard)"
                              emptyText="Type new process & save"
                              placeholder="Type or select process..."
                              inputClassName="h-9 rounded-[10px] font-medium"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Models & Colour Splits */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                      Models &amp; Colour Splits ({taskRows.length})
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {partsList.length > 1 && addableParts.length > 0 && remainingMasterAfterBatch > 0 && (
                        <button
                          type="button"
                          onClick={handleSelectAllAvailableModels}
                          className="py-1 px-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[10.5px] font-bold cursor-pointer flex items-center gap-1 transition shadow-2xs active:scale-95 leading-none"
                        >
                          <Sparkles className="w-3 h-3 text-[#c09748]" />
                          <span>+ Select All Pending ({addableParts.length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAddModelRow()}
                        disabled={!hasAddableModel}
                        className="py-1 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] disabled:opacity-45 disabled:cursor-not-allowed text-[#17191c] border border-[#dcdfe4] text-[10.5px] font-semibold cursor-pointer flex items-center gap-1 transition shadow-2xs active:scale-95 leading-none"
                      >
                        <Plus className="w-3 h-3 text-[#c09748]" />
                        <span>Add Model</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Colour Fill Helper */}
                  {taskRows.length > 1 && distinctEnteredColors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#777b86] flex items-center gap-1">
                        <Palette className="w-3 h-3 text-[#c09748]" />
                        <span>Fill empty colours:</span>
                      </span>
                      {distinctEnteredColors.map(clr => (
                        <button
                          key={clr}
                          type="button"
                          onClick={() => handleApplyColorToEmptyRows(clr)}
                          className="px-2.5 py-0.5 rounded-full bg-[#faf7ed] hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold cursor-pointer transition"
                        >
                          {clr}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Desktop Table (>=640px) */}
                  <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                    <table className="w-full table-fixed text-left text-xs border-collapse">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] uppercase tracking-wider">
                        <tr className="divide-x divide-[#ececec]">
                          <th className="py-2.5 px-2 w-[5%] text-center">SR</th>
                          <th className="py-2.5 px-3 w-[46%]">MODEL / SUBSTRATE</th>
                          <th className="py-2.5 px-2.5 w-[11%] text-right">BAL</th>
                          <th className="py-2.5 px-2.5 w-[13%] text-right">QTY (PCS) *</th>
                          <th className="py-2.5 px-3 w-[18%]">COLOUR *</th>
                          <th className="py-2.5 px-2 w-[7%] text-center">DEL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {taskRows.map((row, idx) => {
                          const maxForRow = getRemainingBeforeRowIndex(row.partCode, idx);
                          return (
                            <tr key={row.id} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition-colors align-middle">
                              <td className="py-2 px-2 text-center font-mono text-[11px] text-[#777b86]">
                                {idx + 1}
                              </td>
                              <td className="p-0 min-w-0">
                                {partsList.length > 1 ? (
                                  <PKDropdown
                                    inlineCell
                                    expandToScope
                                    value={row.partCode}
                                    onChange={val => handleModelRowPartChange(row.id, val)}
                                    options={getModelOptionsForRow(idx)}
                                  />
                                ) : (
                                  <div className="px-3 py-2 min-w-0">
                                    <div className="text-xs font-semibold text-[#17191c] leading-snug break-words">
                                      {row.partDescription}
                                    </div>
                                    <div className="font-mono text-[10px] text-[#777b86] truncate">{row.partCode}</div>
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono font-semibold text-xs text-[#8a6521] whitespace-nowrap">
                                {maxForRow.toLocaleString('en-IN')}
                              </td>
                              <td className="p-0">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  required
                                  value={row.dailyTargetQty === 0 ? '' : String(row.dailyTargetQty)}
                                  onChange={e => handleModelRowQtyChange(row.id, e.target.value, maxForRow)}
                                  className="w-full h-10 px-2.5 bg-transparent border-0 rounded-none text-right text-xs font-mono font-bold text-[#17191c] focus:bg-[#faf7ed]/60 focus:ring-1 focus:ring-inset focus:ring-[#c09748] focus:outline-none focus-visible:outline-none"
                                />
                              </td>
                              <td className="p-0">
                                <TypeableDropdown
                                  inlineCell
                                  required
                                  value={row.colorShade}
                                  options={colorShadeOptions}
                                  onChange={val => handleModelRowColorChange(row.id, val)}
                                  headerLabel="Common Colour Shades"
                                  emptyText="Type custom shade & continue"
                                  placeholder="Select colour..."
                                />
                              </td>
                              <td className="py-1.5 px-1">
                                <div className="flex items-center justify-center">
                                  {taskRows.length > 1 ? (
                                    <button
                                      type="button"
                                      onClick={() => setTaskRows(prev => prev.filter(r => r.id !== row.id))}
                                      title="Delete row"
                                      className="p-1.5 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-[#a3a6af] select-none">-</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-[#fafafb] border-t border-[#ececec] text-xs font-bold text-[#17191c]">
                        <tr className="divide-x divide-[#ececec]">
                          <td colSpan={3} className="py-2 px-3 text-[11px] uppercase tracking-wider text-[#777b86]">
                            Total Allocated ({taskRows.length} Row{taskRows.length === 1 ? '' : 's'})
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-[#8a6521] whitespace-nowrap">
                            {totalBatchQty.toLocaleString('en-IN')}
                          </td>
                          <td colSpan={2} className="py-2 px-3 text-right font-mono text-[11px] text-[#777b86]">
                            {distinctEnteredColors.length} Shade{distinctEnteredColors.length === 1 ? '' : 's'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Mobile Cards (<640px) */}
                  <div className="sm:hidden space-y-2 p-0.5">
                    {taskRows.map((row, idx) => {
                      const maxForRow = getRemainingBeforeRowIndex(row.partCode, idx);
                      return (
                        <div
                          key={row.id}
                          className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#17191c]">Model #{idx + 1}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10.5px] font-semibold text-[#8a6521]">
                                Bal: {maxForRow.toLocaleString('en-IN')} Pcs
                              </span>
                              {taskRows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setTaskRows(prev => prev.filter(r => r.id !== row.id))}
                                  title="Delete row"
                                  className="p-1 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          {partsList.length > 1 ? (
                            <PKDropdown
                              expandToScope
                              value={row.partCode}
                              onChange={val => handleModelRowPartChange(row.id, val)}
                              options={getModelOptionsForRow(idx)}
                              triggerClassName="bg-white rounded-[12px]"
                            />
                          ) : (
                            <div className="w-full px-3 py-2 rounded-[12px] border border-[#ececec] bg-white text-xs font-semibold text-[#17191c] flex items-center justify-between gap-2">
                              <span className="truncate">{row.partDescription}</span>
                              <span className="font-mono text-[10.5px] text-[#777b86] shrink-0">{row.partCode}</span>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[10.5px] font-semibold text-[#777b86] block">Qty (Pcs) *</label>
                              <input
                                type="text"
                                inputMode="numeric"
                                required
                                value={row.dailyTargetQty === 0 ? '' : String(row.dailyTargetQty)}
                                onChange={e => handleModelRowQtyChange(row.id, e.target.value, maxForRow)}
                                className="w-full h-9 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-white text-xs font-mono font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10.5px] font-semibold text-[#777b86] block">Colour *</label>
                              <TypeableDropdown
                                required
                                value={row.colorShade}
                                options={colorShadeOptions}
                                onChange={val => handleModelRowColorChange(row.id, val)}
                                headerLabel="Common Colour Shades"
                                emptyText="Type custom shade & continue"
                                placeholder="Select colour..."
                                inputClassName="h-9 rounded-[10px] font-medium"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div className="rounded-[12px] border border-[#ececec] bg-[#fafafb] px-3 py-2 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#777b86]">
                        Selected: <strong className="text-[#17191c]">{totalBatchQty.toLocaleString('en-IN')} Pcs</strong>
                      </span>
                      <span className="text-[#8a6521] font-bold">
                        Rem: {remainingMasterAfterBatch.toLocaleString('en-IN')} Pcs
                      </span>
                    </div>
                  </div>

                  {/* Slim Allocation Progress Bar */}
                  <div className="h-1.5 w-full rounded-full bg-[#ececec] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#c09748] transition-all duration-300"
                      style={{ width: `${allocatedPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* STEP 2: STORE CHEMICALS & OPTIONAL REMARKS                   */}
            {/* ============================================================ */}
            {currentStep === 2 && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Compact Step 1 Summary Strip */}
                <div className="rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#17191c] min-w-0">
                    <strong className="font-semibold">
                      {painterRows.length > 1
                        ? `${painterRows.length} Painters (${painterRows.map(r => formatPainterName(r.painterName)).join(', ')})`
                        : formatPainterName(primaryPainterRow.painterName)}
                    </strong>
                    <span className="text-[#777b86]">
                      {painterRows.length === 1 && primaryPainterRow.helperName.trim()
                        ? ` (Helper: ${primaryPainterRow.helperName.trim()})`
                        : ''}
                      {' • '}
                      {painterRows.length > 1
                        ? Array.from(new Set(painterRows.map(r => r.boothNumber.split('(')[0]?.trim() || r.boothNumber))).join(', ')
                        : `${boothShortLabel} • ${primaryPainterRow.processStage}`}
                      {' • '}
                    </span>
                    <span className="font-mono font-bold text-[#8a6521]">
                      {activeTaskRows.length} Model{activeTaskRows.length === 1 ? '' : 's'} ({totalBatchQty.toLocaleString('en-IN')} Pcs)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="text-[11px] font-bold text-[#8a6521] hover:underline cursor-pointer shrink-0"
                  >
                    Edit Allocation
                  </button>
                </div>

                {/* Chemicals Header & Controls */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <FlaskConical className="w-4 h-4 text-[#c09748]" />
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                        Store Chemicals / Floor Demand ({plannedMaterials.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoEstimateMaterials}
                        className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer flex items-center gap-1 transition shadow-2xs active:scale-95"
                      >
                        <Sparkles className="w-3 h-3 text-[#c09748]" />
                        <span>Auto-Estimate ({totalBatchQty} Pcs)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddDailyMaterial()}
                        className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer flex items-center gap-1 transition shadow-2xs active:scale-95"
                      >
                        <Plus className="w-3 h-3 text-[#c09748]" />
                        <span>Add Item</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Chemical Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      {
                        label: '+ PAINT',
                        materialName: distinctEnteredColors[0] ? `2K PU Paint (${distinctEnteredColors[0]})` : '2K PU Paint',
                        materialType: 'PAINT' as PainterChemicalType,
                        qty: Math.max(0.5, Number(((totalBatchQty || 100) * 0.012).toFixed(2))),
                        uom: 'Litres' as const,
                        colour: distinctEnteredColors[0]
                      },
                      {
                        label: '+ THINNER',
                        materialName: 'PU Thinner 400',
                        materialType: 'THINNER' as PainterChemicalType,
                        qty: Math.max(0.25, Number(((totalBatchQty || 100) * 0.004).toFixed(2))),
                        uom: 'Litres' as const
                      },
                      {
                        label: '+ HARDNER',
                        materialName: '2K PU Hardner',
                        materialType: 'HARDNER' as PainterChemicalType,
                        qty: Math.max(0.25, Number(((totalBatchQty || 100) * 0.003).toFixed(2))),
                        uom: 'Litres' as const
                      },
                      {
                        label: '+ PRIMER',
                        materialName: 'PU Primer',
                        materialType: 'PRIMER' as PainterChemicalType,
                        qty: Math.max(0.5, Number(((totalBatchQty || 100) * 0.01).toFixed(2))),
                        uom: 'Litres' as const
                      },
                      {
                        label: '+ LEQUER',
                        materialName: '2K Clear Lacquer',
                        materialType: 'LEQUER' as PainterChemicalType,
                        qty: Math.max(0.5, Number(((totalBatchQty || 100) * 0.01).toFixed(2))),
                        uom: 'Litres' as const
                      },
                      {
                        label: '+ CUBIC FILM ROLE',
                        materialName: 'Hydrographic Cubic Film Roll',
                        materialType: 'CUBIC FILM ROLE' as PainterChemicalType,
                        qty: 1,
                        uom: 'Meter' as const
                      }
                    ].map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleAddDailyMaterial(preset)}
                        className="px-2.5 py-1 rounded-full bg-[#fafafb] hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold cursor-pointer transition"
                      >
                        {preset.label}
                      </button>
                    ))}
                    {availableCompanyBatches.slice(0, 4).map(batch => (
                      <button
                        key={batch.batchId}
                        type="button"
                        onClick={() =>
                          handleAddDailyMaterial({
                            materialName: batch.itemName,
                            materialType:
                              batch.materialType === 'hardener'
                                ? 'HARDNER'
                                : batch.materialType === 'thinner'
                                  ? 'THINNER'
                                  : batch.materialType === 'primer'
                                    ? 'PRIMER'
                                    : batch.materialType === 'clear_coat'
                                      ? 'LEQUER'
                                      : batch.materialType === 'cubic_film_roll'
                                        ? 'CUBIC FILM ROLE'
                                        : 'PAINT',
                            qty: Math.min(batch.balanceQty, Math.max(0.5, Number(((totalBatchQty || 100) * 0.01).toFixed(2)))),
                            uom: normalizePainterUom(batch.uom),
                            stockBatchId: batch.batchId,
                            sourceGrnNo: batch.grnNo,
                            batchNumber: batch.supplierBatchNo,
                            isDirectFloorAssign: false
                          })
                        }
                        className="px-2.5 py-1 rounded-full bg-[#faf7ed] hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-mono font-semibold cursor-pointer transition"
                        title={`FIFO Lot • ${batch.grnNo} • Avail: ${batch.balanceQty} ${batch.uom} (${batch.supplierBatchNo})`}
                      >
                        + {batch.itemName} ({batch.grnNo} • {batch.balanceQty} {batch.uom})
                      </button>
                    ))}
                  </div>

                  {/* Chemical Rows — Table Format Matching Step 1 */}
                  {(() => {
                    const chemProcessOptions = mergeLearnedOptions(
                      painterRows.map(r => r.processStage),
                      processOptions
                    );
                    const totalChemQty = Number(
                      plannedMaterials.reduce((s, m) => s + Number(m.qty || 0), 0).toFixed(2)
                    );

                    return (
                      <>
                        {/* Desktop Table (>=640px) */}
                        <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                          <table className="w-full table-fixed text-left text-xs border-collapse">
                            <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] uppercase tracking-wider">
                              <tr className="divide-x divide-[#ececec]">
                                <th className="py-2.5 px-2 w-[5%] text-center">SR</th>
                                <th className="py-2.5 px-2.5 w-[13%]">TYPE</th>
                                <th className="py-2.5 px-3 w-[34%]">CHEMICAL / PAINT NAME *</th>
                                <th className="py-2.5 px-3 w-[19%]">PROCESS *</th>
                                <th className="py-2.5 px-2.5 w-[11%] text-right">QTY *</th>
                                <th className="py-2.5 px-2.5 w-[11%]">UNIT</th>
                                <th className="py-2.5 px-2 w-[7%] text-center">DEL</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                              {plannedMaterials.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="py-5 px-4 text-center text-xs text-[#777b86]">
                                    Click <strong>+ Add Item</strong>, <strong>Auto-Estimate</strong>, or a preset chip above to add chemicals for a process.
                                  </td>
                                </tr>
                              ) : (
                                plannedMaterials.map((mat, idx) => {
                                  const linkedBatch = mat.stockBatchId
                                    ? availableCompanyBatches.find(b => b.batchId === mat.stockBatchId)
                                    : undefined;
                                  const isGrn = !mat.isDirectFloorAssign && Boolean(mat.stockBatchId || mat.sourceGrnNo);
                                  const exceedsLot = Boolean(linkedBatch && Number(mat.qty) > Number(linkedBatch.balanceQty));

                                  return (
                                    <tr key={mat.id} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition-colors align-middle">
                                      <td className="py-2 px-2 text-center font-mono text-[11px] text-[#777b86]">
                                        {idx + 1}
                                      </td>
                                      <td className="p-0 min-w-0">
                                        <PKDropdown
                                          inlineCell
                                          expandToScope
                                          value={mat.materialType}
                                          onChange={val => {
                                            const nextType = val as PainterDailyMaterialAllocation['materialType'];
                                            setPlannedMaterials(prev =>
                                              prev.map((r, rIdx) =>
                                                rIdx === idx
                                                  ? {
                                                      ...r,
                                                      materialType: nextType,
                                                      uom:
                                                        nextType === 'CUBIC FILM ROLE' && !r.stockBatchId
                                                          ? 'Meter'
                                                          : r.uom
                                                    }
                                                  : r
                                              )
                                            );
                                          }}
                                          options={PAINTER_CHEMICAL_TYPE_OPTIONS}
                                        />
                                      </td>
                                      <td className="p-0 min-w-0">
                                        <TypeableDropdown<PainterChemicalCatalogMeta>
                                          inlineCell
                                          required
                                          expandToScope
                                          value={mat.materialName}
                                          headerLabel="In-Stock GRN Lots (FIFO) & Vendor Materials"
                                          selectedOptionId={
                                            mat.stockBatchId
                                              ? `grn__${mat.stockBatchId}`
                                              : mat.materialName.trim()
                                                ? `dir__${mat.materialName.trim().toLowerCase()}`
                                                : undefined
                                          }
                                          richOptions={chemicalCatalogOptions}
                                          onChange={val =>
                                            setPlannedMaterials(prev =>
                                              prev.map((r, rIdx) =>
                                                rIdx === idx
                                                  ? {
                                                      ...r,
                                                      materialName: val,
                                                      stockBatchId: undefined,
                                                      sourceGrnNo: undefined,
                                                      batchNumber: undefined,
                                                      isDirectFloorAssign: true
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                          onSelectOption={opt => {
                                            const meta = opt.meta;
                                            if (!meta) return;
                                            const isGrnPick = meta.kind === 'GRN_FIFO' && Boolean(meta.batchId);
                                            setPlannedMaterials(prev =>
                                              prev.map((r, rIdx) =>
                                                rIdx === idx
                                                  ? {
                                                      ...r,
                                                      materialName: opt.value,
                                                      uom: meta.uom,
                                                      stockBatchId: isGrnPick ? meta.batchId : undefined,
                                                      sourceGrnNo: isGrnPick ? meta.grnNo : undefined,
                                                      batchNumber: isGrnPick ? meta.supplierBatchNo : undefined,
                                                      isDirectFloorAssign: !isGrnPick
                                                    }
                                                  : r
                                              )
                                            );
                                          }}
                                          placeholder="Pick GRN (FIFO) or type Direct..."
                                        />
                                        {mat.materialName.trim() && (
                                          <div className="px-2.5 pb-1.5 flex flex-wrap items-center gap-1">
                                            {isGrn ? (
                                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-[#faf7ed] border border-[#f4e5be] text-[9.5px] font-mono font-semibold text-[#8a6521]">
                                                {mat.sourceGrnNo || 'GRN'} • Store Req
                                              </span>
                                            ) : (
                                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] text-[9.5px] font-medium text-[#777b86]">
                                                Direct Assign
                                              </span>
                                            )}
                                            {exceedsLot && linkedBatch && (
                                              <span className="text-[9.5px] font-mono text-[#8a6521]">
                                                Bal: {linkedBatch.balanceQty} {linkedBatch.uom}
                                              </span>
                                            )}
                                          </div>
                                        )}
                                        {distinctEnteredColors.length > 1 &&
                                          (mat.materialType === 'PAINT' ||
                                            mat.materialType === 'PRIMER' ||
                                            mat.materialType === 'LEQUER' ||
                                            mat.materialType === 'Base Paint' ||
                                            mat.materialType === 'Topcoat') && (
                                            <div className="px-2 pb-1.5">
                                              <PKDropdown
                                                compact
                                                value={mat.colour || ''}
                                                onChange={val =>
                                                  setPlannedMaterials(prev =>
                                                    prev.map((r, rIdx) => (rIdx === idx ? { ...r, colour: val || undefined } : r))
                                                  )
                                                }
                                                options={[
                                                  { value: '', label: 'Shared across all colours' },
                                                  ...distinctEnteredColors.map(c => ({ value: c, label: `Colour: ${c}` }))
                                                ]}
                                                triggerClassName="bg-[#faf7ed] border-[#f4e5be] rounded-[8px]"
                                              />
                                            </div>
                                          )}
                                      </td>
                                      <td className="p-0 min-w-0">
                                        <TypeableDropdown
                                          inlineCell
                                          expandToScope
                                          required
                                          value={mat.processStage || ''}
                                          options={chemProcessOptions}
                                          onChange={val =>
                                            setPlannedMaterials(prev =>
                                              prev.map((r, rIdx) =>
                                                rIdx === idx
                                                  ? { ...r, processStage: val as AssignmentProcessStage }
                                                  : r
                                              )
                                            )
                                          }
                                          headerLabel="For Process Stage"
                                          emptyText="Type process stage & save"
                                          placeholder="Select process..."
                                        />
                                      </td>
                                      <td className="p-0">
                                        <input
                                          type="number"
                                          required
                                          min="0.1"
                                          step="0.1"
                                          value={mat.qty === 0 ? '' : mat.qty}
                                          onChange={e =>
                                            setPlannedMaterials(prev =>
                                              prev.map((r, rIdx) =>
                                                rIdx === idx ? { ...r, qty: Math.max(0, Number(e.target.value)) } : r
                                              )
                                            )
                                          }
                                          className="w-full h-10 px-2.5 bg-transparent border-0 rounded-none text-right text-xs font-mono font-bold text-[#17191c] focus:bg-[#faf7ed]/60 focus:ring-1 focus:ring-inset focus:ring-[#c09748] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                      </td>
                                      <td className="p-0 min-w-0">
                                        <PKDropdown
                                          inlineCell
                                          expandToScope
                                          value={mat.uom}
                                          onChange={val =>
                                            setPlannedMaterials(prev =>
                                              prev.map((r, rIdx) =>
                                                rIdx === idx ? { ...r, uom: val as PainterChemicalUom } : r
                                              )
                                            )
                                          }
                                          options={PAINTER_CHEMICAL_UOM_OPTIONS}
                                        />
                                      </td>
                                      <td className="py-1.5 px-1">
                                        <div className="flex items-center justify-center">
                                          <button
                                            type="button"
                                            onClick={() => setPlannedMaterials(prev => prev.filter((_, rIdx) => rIdx !== idx))}
                                            className="p-1.5 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
                                            title="Remove Chemical"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                            {plannedMaterials.length > 0 && (
                              <tfoot className="bg-[#fafafb] border-t border-[#ececec] text-xs font-bold text-[#17191c]">
                                <tr className="divide-x divide-[#ececec]">
                                  <td colSpan={4} className="py-2 px-3 text-[11px] uppercase tracking-wider text-[#777b86]">
                                    Total Store Chemicals ({plannedMaterials.length} Item{plannedMaterials.length === 1 ? '' : 's'})
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono text-[#8a6521] whitespace-nowrap">
                                    {totalChemQty.toLocaleString('en-IN')}
                                  </td>
                                  <td colSpan={2} className="py-2 px-3 text-right font-mono text-[11px] text-[#777b86]">
                                    Ltr / Kg / Pcs / Mtr
                                  </td>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>

                        {/* Mobile Cards (<640px) */}
                        <div className="sm:hidden space-y-2 p-0.5">
                          {plannedMaterials.length === 0 ? (
                            <div className="p-4 rounded-[16px] bg-[#fafafb] border border-dashed border-[#dcdfe4] text-center text-xs text-[#777b86]">
                              Optional: Tap <strong>Auto-Estimate</strong> or <strong>+ Add Item</strong> to add chemicals for a process.
                            </div>
                          ) : (
                            plannedMaterials.map((mat, idx) => (
                              <div
                                key={mat.id}
                                className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-[#17191c]">Chemical #{idx + 1}</span>
                                  <button
                                    type="button"
                                    onClick={() => setPlannedMaterials(prev => prev.filter((_, rIdx) => rIdx !== idx))}
                                    title="Remove Chemical"
                                    className="p-1 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[10.5px] font-semibold text-[#777b86] block">Chemical / Paint Name *</label>
                                  <TypeableDropdown<PainterChemicalCatalogMeta>
                                    value={mat.materialName}
                                    required
                                    expandToScope
                                    headerLabel="In-Stock GRN Lots (FIFO) & Vendor Materials"
                                    selectedOptionId={
                                      mat.stockBatchId
                                        ? `grn__${mat.stockBatchId}`
                                        : mat.materialName.trim()
                                          ? `dir__${mat.materialName.trim().toLowerCase()}`
                                          : undefined
                                    }
                                    richOptions={chemicalCatalogOptions}
                                    onChange={val =>
                                      setPlannedMaterials(prev =>
                                        prev.map((r, rIdx) =>
                                          rIdx === idx
                                            ? {
                                                ...r,
                                                materialName: val,
                                                stockBatchId: undefined,
                                                sourceGrnNo: undefined,
                                                batchNumber: undefined,
                                                isDirectFloorAssign: true
                                              }
                                            : r
                                        )
                                      )
                                    }
                                    onSelectOption={opt => {
                                      const meta = opt.meta;
                                      if (!meta) return;
                                      const isGrnPick = meta.kind === 'GRN_FIFO' && Boolean(meta.batchId);
                                      setPlannedMaterials(prev =>
                                        prev.map((r, rIdx) =>
                                          rIdx === idx
                                            ? {
                                                ...r,
                                                materialName: opt.value,
                                                uom: meta.uom,
                                                stockBatchId: isGrnPick ? meta.batchId : undefined,
                                                sourceGrnNo: isGrnPick ? meta.grnNo : undefined,
                                                batchNumber: isGrnPick ? meta.supplierBatchNo : undefined,
                                                isDirectFloorAssign: !isGrnPick
                                              }
                                            : r
                                        )
                                      );
                                    }}
                                    placeholder="Pick GRN (FIFO) or type Direct..."
                                    inputClassName="h-9 rounded-[10px] font-medium"
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div className="space-y-1">
                                    <label className="text-[10.5px] font-semibold text-[#777b86] block">Type</label>
                                    <PKDropdown
                                      value={mat.materialType}
                                      onChange={val => {
                                        const nextType = val as PainterDailyMaterialAllocation['materialType'];
                                        setPlannedMaterials(prev =>
                                          prev.map((r, rIdx) =>
                                            rIdx === idx
                                              ? {
                                                  ...r,
                                                  materialType: nextType,
                                                  uom:
                                                    nextType === 'CUBIC FILM ROLE' && !r.stockBatchId
                                                      ? 'Meter'
                                                      : r.uom
                                                }
                                              : r
                                          )
                                        );
                                      }}
                                      options={PAINTER_CHEMICAL_TYPE_OPTIONS}
                                      triggerClassName="bg-white rounded-[10px]"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10.5px] font-semibold text-[#777b86] block">For Process *</label>
                                    <TypeableDropdown
                                      required
                                      value={mat.processStage || ''}
                                      options={chemProcessOptions}
                                      onChange={val =>
                                        setPlannedMaterials(prev =>
                                          prev.map((r, rIdx) =>
                                            rIdx === idx
                                              ? { ...r, processStage: val as AssignmentProcessStage }
                                              : r
                                          )
                                        )
                                      }
                                      headerLabel="For Process Stage"
                                      emptyText="Type process stage & save"
                                      placeholder="Process..."
                                      inputClassName="h-9 rounded-[10px] font-medium"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10.5px] font-semibold text-[#777b86] block">Qty *</label>
                                    <input
                                      type="number"
                                      required
                                      min="0.1"
                                      step="0.1"
                                      value={mat.qty === 0 ? '' : mat.qty}
                                      onChange={e =>
                                        setPlannedMaterials(prev =>
                                          prev.map((r, rIdx) =>
                                            rIdx === idx ? { ...r, qty: Math.max(0, Number(e.target.value)) } : r
                                          )
                                        )
                                      }
                                      className="w-full h-9 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-white text-xs font-mono font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10.5px] font-semibold text-[#777b86] block">Unit</label>
                                    <PKDropdown
                                      value={mat.uom}
                                      onChange={val =>
                                        setPlannedMaterials(prev =>
                                          prev.map((r, rIdx) =>
                                            rIdx === idx ? { ...r, uom: val as PainterChemicalUom } : r
                                          )
                                        )
                                      }
                                      options={PAINTER_CHEMICAL_UOM_OPTIONS}
                                      triggerClassName="bg-white rounded-[10px]"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Optional Remarks Input */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#777b86] block">
                    Floor Instructions / Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    placeholder="e.g. Maintain 25 microns DFT, double coat on edges"
                    className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none shadow-2xs"
                  />
                </div>
              </div>
            )}
            </div>
          </div>

          {/* 3. Sticky Pill Footer */}
          <footer className="shrink-0 bg-[#fafafb] border-t border-[#ececec] px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
            {currentStep === 1 ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer shadow-2xs active:scale-95"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer shadow-2xs inline-flex items-center gap-1.5 active:scale-95"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            {currentStep === 1 ? (
              <button
                key="btn-next-chemicals"
                type="button"
                onClick={() => goToStep(2)}
                disabled={masterBalance.masterBalancePending <= 0}
                className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer shadow-2xs inline-flex items-center gap-1.5 active:scale-95"
              >
                <span>Next: Chemicals</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                key="btn-confirm-assign"
                type="button"
                onClick={handleConfirmAssign}
                disabled={
                  masterBalance.masterBalancePending <= 0 ||
                  totalBatchQty <= 0 ||
                  totalBatchQty > masterBalance.masterBalancePending
                }
                className="px-5 py-2 rounded-full bg-[#c09748] hover:bg-[#a97e35] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shadow-2xs inline-flex items-center gap-1.5 active:scale-95"
              >
                <Target className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Assign {activeTaskRows.length} Task{activeTaskRows.length !== 1 ? 's' : ''} ({totalBatchQty.toLocaleString('en-IN')} Pcs)
                </span>
              </button>
            )}
          </footer>
        </form>
      </div>
    </div>
  );
};
