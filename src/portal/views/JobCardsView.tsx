import React, { useState, useEffect, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { JobCard, DefectCategory, MaterialRequisitionNote, RequisitionLineItem, RequisitionStatus, PlantHeadPriorityAssignment, ProductionPriorityLevel, PaintingBooth, PainterProfile, PainterAssignment, groupPainterDemandsByPainter, resolveJobCardInwardParts } from '../types/portalTypes';
import { 
  AlertTriangle, 
  Plus, 
  Printer, 
  FileText, 
  CheckCircle2, 
  Send, 
  Clock, 
  ShieldCheck, 
  Split, 
  RotateCcw, 
  Users, 
  Search, 
  CheckCircle, 
  Filter, 
  ChevronDown, 
  ChevronRight, 
  TrendingUp, 
  AlertOctagon, 
  ArrowRightLeft,
  ArrowRight, 
  PackageCheck, 
  AlertCircle, 
  ShoppingCart,
  Package,
  Eye,
  Building2,
  Settings,
  Sliders,
  Trash2,
  X,
  Check,
  Paintbrush,
  FlaskConical,
  Pipette,
  Download,
  Lock,
  Flag,
  Calendar,
  Zap,
  Edit,
  UserX,
  Star
} from 'lucide-react';
import { JobCardModal } from '../components/JobCardModal';
import { FPAModal } from '../components/FPAModal';
import { IPQCModal } from '../components/IPQCModal';
import { BoothConfigModal } from '../components/BoothConfigModal';
import { PainterConfigModal } from '../components/PainterConfigModal';
import { DailyAssignmentModal } from '../components/DailyAssignmentModal';
import { ShiftCloseModal } from '../components/ShiftCloseModal';
import { ReassignPainterModal } from '../components/ReassignPainterModal';
import { PainterDetailProfileView } from './PainterDetailProfileView';
import { downloadStandardFPAPdf, downloadStandardIPQCPdf, downloadStandardJobCardPdf, downloadStandardProductionOfferingPdf, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { BalanceReturnModal } from '../components/BalanceReturnModal';
import { getAllowedSubKeys, matchesPlant } from '../utils/portalAuth';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from '../components/ListFilterBar';
import { UnreadRecordDot, useSeenRecords } from '../components/UnreadRecordDot';
import { RecordDetailsModal, RecordDetailFooterRow, RecordDetailTableColumn, RecordDetailTableRow } from '../components/RecordDetailsModal';

export const JobCardsView: React.FC = () => {
  const {
    jobCards,
    plantHeadPriorities = [],
    createMasterJobCardFromPriority,
    updatePriorityStatus, 
    universalJobs, 
    grnList,
    stockBatches,
    qualityReleases = [],
    packingSlips = [],
    fpaRecords,
    ipqcRecords,
    updateJobCardSprayed, 
    defects, 
    activePlant,
    canSwitchPlant,
    canStartBulkProduction,
    splitJobCardToPainters,
    routeToRework,
    isPlantDayClosed,
    materialRequisitions,
    createMaterialRequisition,
    acceptMaterialRequisition,
    updateJobCardStageReceipt,
    currentUser,
    activeSubTab,
    setActiveSubTab,
    paintingBooths,
    addPaintingBooth,
    updatePaintingBooth,
    deletePaintingBooth,
    toggleBoothStatus,
    painters,
    addPainter,
    updatePainter,
    deletePainter,
    togglePainterStatus,
    getPainterActiveJobCount,
    canAssignPainter,
    assignJobCardToPainter,
    verifyAndAcceptJob,
    rejectAndRequestRework,
    getPainterPerformanceStats,
    pendingVerificationJobsCount,
    requestNextDayTarget,
    painterAssignments,
    assignmentMaterialLogs,
    createPainterAssignmentsBatch,
    reassignPainterAssignment,
    closePainterAssignment,
    getPainterConsumablesLedger,
    openSuperAdminDeleteConfirm
  } = usePortalStore();

  // 3-Tier Job Card Modals State
  const [showDailyAssignModal, setShowDailyAssignModal] = useState<boolean>(false);
  const [selectedMasterForAssign, setSelectedMasterForAssign] = useState<JobCard | null>(null);

  const [showShiftCloseModal, setShowShiftCloseModal] = useState<boolean>(false);
  const [selectedAssignmentForClose, setSelectedAssignmentForClose] = useState<any | null>(null);
  const [reassigningAssignment, setReassigningAssignment] = useState<PainterAssignment | null>(null);

  // Drawer / Drilldown State for Master Job Card Details
  const [selectedMasterDrilldown, setSelectedMasterDrilldown] = useState<JobCard | null>(null);
  const [drilldownTab, setDrilldownTab] = useState<'ASSIGNMENTS' | 'CONSUMABLES'>('ASSIGNMENTS');

  // Plant-filtered painters and booths
  const filteredPainters = useMemo(() => {
    return painters.filter(p => matchesPlant(p.plant, activePlant));
  }, [painters, activePlant]);

  const filteredBooths = useMemo(() => {
    return paintingBooths.filter(b => matchesPlant(b.plant, activePlant));
  }, [paintingBooths, activePlant]);

  // Multi-Day Shift Quota Modal State
  const [showNextQuotaModal, setShowNextQuotaModal] = useState<boolean>(false);
  const [selectedJcForQuota, setSelectedJcForQuota] = useState<JobCard | null>(null);
  const [nextQuotaInput, setNextQuotaInput] = useState<number>(2000);

  // Active filter tab: PRIORITY_QUEUE, REQUISITIONS, BOOTH_FLEET (Filtered by Sub-Access)
  type JobCardsTabKey = 'PRIORITY_QUEUE' | 'REQUISITIONS' | 'BOOTH_FLEET';
  const allowedJobTabs = useMemo(
    () => getAllowedSubKeys(currentUser, 'jobcards') as JobCardsTabKey[],
    [currentUser]
  );
  const firstAllowedJobTab: JobCardsTabKey = allowedJobTabs[0] || 'PRIORITY_QUEUE';

  const [activeTab, setActiveTab] = useState<JobCardsTabKey>(() => {
    const initialAllowed = getAllowedSubKeys(currentUser, 'jobcards') as JobCardsTabKey[];
    const fallback = initialAllowed[0] || 'PRIORITY_QUEUE';
    if ((activeSubTab === 'REQUISITIONS' || activeSubTab === 'BOOTH_FLEET') && initialAllowed.includes(activeSubTab)) {
      return activeSubTab;
    }
    if ((activeSubTab === 'PRIORITY_QUEUE' || activeSubTab === 'ALL' || activeSubTab === 'PAINTERS' || activeSubTab === 'REWORK') && initialAllowed.includes('PRIORITY_QUEUE')) {
      return 'PRIORITY_QUEUE';
    }
    return fallback;
  });

  // Quality Gates: 1. FPA (Golden Gate), 2. IPQC Line Modal States
  const [showFpaModal, setShowFpaModal] = useState<boolean>(false);
  const [selectedJcForFpa, setSelectedJcForFpa] = useState<JobCard | null>(null);
  const [showIpqcModal, setShowIpqcModal] = useState<boolean>(false);
  const [selectedJcForIpqc, setSelectedJcForIpqc] = useState<JobCard | null>(null);

  // Painter SLA Performance Details Modal State
  const [selectedPainterForSlaModal, setSelectedPainterForSlaModal] = useState<any | null>(null);

  // Synchronize with sidebar sub-item clicks & clamp to permitted sub-tabs
  useEffect(() => {
    if (
      (activeSubTab === 'PRIORITY_QUEUE' || activeSubTab === 'REQUISITIONS' || activeSubTab === 'BOOTH_FLEET') &&
      allowedJobTabs.includes(activeSubTab)
    ) {
      setActiveTab(activeSubTab);
    } else if (
      (activeSubTab === 'ALL' || activeSubTab === 'PAINTERS' || activeSubTab === 'REWORK') &&
      allowedJobTabs.includes('PRIORITY_QUEUE')
    ) {
      setActiveTab('PRIORITY_QUEUE');
    } else if (allowedJobTabs.length > 0 && !allowedJobTabs.includes(activeTab)) {
      setActiveTab(firstAllowedJobTab);
    }
  }, [activeSubTab, allowedJobTabs, firstAllowedJobTab, activeTab]);

  const handleSelectTab = (tab: JobCardsTabKey) => {
    if (!allowedJobTabs.includes(tab)) return;
    setActiveTab(tab);
    setActiveSubTab(tab);
  };
  const [fleetSubTab, setFleetSubTab] = useState<'BOOTHS' | 'PAINTERS'>('BOOTHS');
  const [prioritySubTab, setPrioritySubTab] = useState<'PENDING' | 'COMPLETED'>('PENDING');
  const [requisitionSubTab, setRequisitionSubTab] = useState<'REQUESTED' | 'FULFILLED'>('REQUESTED');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filtersByTab, setFiltersByTab] = useState<Record<JobCardsTabKey, ListFilterState>>({
    PRIORITY_QUEUE: { ...DEFAULT_LIST_FILTERS },
    REQUISITIONS: { ...DEFAULT_LIST_FILTERS },
    BOOTH_FLEET: { ...DEFAULT_LIST_FILTERS }
  });
  const handleSwitchFleetSubTab = (sub: 'BOOTHS' | 'PAINTERS') => {
    setFleetSubTab(sub);
    setFiltersByTab(prev => ({
      ...prev,
      BOOTH_FLEET: { ...DEFAULT_LIST_FILTERS }
    }));
  };
  const activeFilters = filtersByTab[activeTab];
  const activeFilterCount = countActiveFilters(activeFilters);
  const setActiveFilters = (next: ListFilterState) => {
    setFiltersByTab(prev => ({ ...prev, [activeTab]: next }));
  };
  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setActiveFilters({ ...DEFAULT_LIST_FILTERS });
  };
  const { isUnread: isJobRecordUnread, markSeen: markJobRecordSeen } = useSeenRecords('jobcards', currentUser);
  const [showPendingVerificationDesk, setShowPendingVerificationDesk] = useState<boolean>(false);
  const [selectedPriorityForView, setSelectedPriorityForView] = useState<PlantHeadPriorityAssignment | null>(null);

  // Modals state
  const [selectedJobCardForProgress, setSelectedJobCardForProgress] = useState<JobCard | null>(null);
  const [showBatchModal, setShowBatchModal] = useState<boolean>(false);
  const [addedSprayed, setAddedSprayed] = useState<number>(50);
  const [addedReject, setAddedReject] = useState<number>(2);
  const [selectedDefectCategory, setSelectedDefectCategory] = useState<string>('D02');

  // Company Consumables Batch Consumption State (Litres)
  const [paintConsumedInput, setPaintConsumedInput] = useState<number>(0.8);
  const [thinnerConsumedInput, setThinnerConsumedInput] = useState<number>(0.3);
  const [hardenerConsumedInput, setHardenerConsumedInput] = useState<number>(0.2);
  const [clearConsumedInput, setClearConsumedInput] = useState<number>(0.3);

  // 3-Painter Split Modal State
  const [showSplitModal, setShowSplitModal] = useState<boolean>(false);
  const [selectedMasterForSplit, setSelectedMasterForSplit] = useState<JobCard | null>(null);
  const [p1Painter, setP1Painter] = useState<string>('Ramesh Kumar (P1)');
  const [p2Painter, setP2Painter] = useState<string>('Suresh Verma (P2)');
  const [p3Painter, setP3Painter] = useState<string>('Mahesh Sharma (P3)');
  const [p1Qty, setP1Qty] = useState<number>(0);
  const [p2Qty, setP2Qty] = useState<number>(0);
  const [p3Qty, setP3Qty] = useState<number>(0);

  // Available Floor Painter Profiles
  const availablePainters = [
    'Ramesh Kumar (P1)',
    'Suresh Verma (P2)',
    'Mahesh Sharma (P3)',
    'Kailash Yadav (Senior Coating Tech)',
    'Raju Painter (Booth Specialist)',
    'Vikram Singh (PU Spray Tech)'
  ];

  // Rework Routing Modal State
  const [showReworkModal, setShowReworkModal] = useState<boolean>(false);
  const [selectedCardForRework, setSelectedCardForRework] = useState<JobCard | null>(null);
  const [reworkQty, setReworkQty] = useState<number>(10);
  const [reworkDefect, setReworkDefect] = useState<DefectCategory>('dust_nibs');
  const [reworkInstruction, setReworkInstruction] = useState<string>('De-nib with P1500 wet sandpaper, wipe clean with solvent, re-apply clear lacquer and bake at 65°C for 30m.');

  // Job Card Create/View Modal State
  const [showJobCardModal, setShowJobCardModal] = useState<boolean>(false);
  const [selectedJobCardForView, setSelectedJobCardForView] = useState<JobCard | null>(null);

  // Balance Return to Store Modal State
  const [showReturnModal, setShowReturnModal] = useState<boolean>(false);
  const [jobCardForReturn, setJobCardForReturn] = useState<string | undefined>(undefined);

  // Expanded master cards for sub-tree view
  const [expandedMasterIds, setExpandedMasterIds] = useState<Record<string, boolean>>({});

  // Floor Booth / Line Fleet & Painter Fleet Modals
  const [targetLineForReq, setTargetLineForReq] = useState<string>('Booth #1 (Continuous Conveyor Line)');
  const [showBoothModal, setShowBoothModal] = useState<boolean>(false);
  const [editingBooth, setEditingBooth] = useState<PaintingBooth | null>(null);
  const [selectedBoothForView, setSelectedBoothForView] = useState<PaintingBooth | null>(null);
  const [showPainterModal, setShowPainterModal] = useState<boolean>(false);
  const [editingPainter, setEditingPainter] = useState<PainterProfile | null>(null);
  const [selectedPainterForView, setSelectedPainterForView] = useState<PainterProfile | null>(null);
  const [selectedPainterForDetail, setSelectedPainterForDetail] = useState<PainterProfile | null>(null);

  // Material Requisition (MRN) Raise Modal State
  const [showRequisitionModal, setShowRequisitionModal] = useState<boolean>(false);
  const [reqAllocationMode, setReqAllocationMode] = useState<'new_batch' | 'existing_jc'>('new_batch');
  const [reqJobCardNo, setReqJobCardNo] = useState<string>('Pending Job Card Creation');
  const [reqPartCode, setReqPartCode] = useState<string>('');
  const [reqPartDesc, setReqPartDesc] = useState<string>('');
  const [reqCustomer, setReqCustomer] = useState<string>('');
  const [reqColor, setReqColor] = useState<string>('');
  const [reqWoNo, setReqWoNo] = useState<string>('');
  const [reqQty, setReqQty] = useState<number>(200);
  const [reqUom, setReqUom] = useState<string>('Pcs');
  const [reqUrgency, setReqUrgency] = useState<'Normal' | 'High (Line Stoppage Risk)' | 'Urgent Batch Run'>('Normal');
  const [reqRequestedBy, setReqRequestedBy] = useState<string>('Vikram Patel (Production Manager)');

  // MRN View Details Modal State
  const [selectedReqForView, setSelectedReqForView] = useState<MaterialRequisitionNote | null>(null);

  // MRN Inward Custody Acceptance Modal State
  const [showAcceptModal, setShowAcceptModal] = useState<boolean>(false);
  const [selectedReqForAccept, setSelectedReqForAccept] = useState<MaterialRequisitionNote | null>(null);
  const [actualReceivedCount, setActualReceivedCount] = useState<number>(0);
  const [acceptingPerson, setAcceptingPerson] = useState<string>('Vikram Patel (Line Supervisor)');
  const [discrepancyReasonChoice, setDiscrepancyReasonChoice] = useState<MaterialRequisitionNote['discrepancyReason']>('Count Shortage from Store');
  const [acceptRemarks, setAcceptRemarks] = useState<string>('Material received and counted physically on shop floor.');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Inter-Stage Handshake & Receipt Modal State (Direct floor handover between Stage 1 -> 2 -> 3)
  const [showStageReceiptModal, setShowStageReceiptModal] = useState<boolean>(false);
  const [selectedJcForStageReceipt, setSelectedJcForStageReceipt] = useState<JobCard | null>(null);
  const [targetStageKey, setTargetStageKey] = useState<'first' | 'second' | 'third'>('second');
  const [stageReceiptOperator, setStageReceiptOperator] = useState<string>('Kailash Yadav (Stage Operator)');
  const [stageExpectedCount, setStageExpectedCount] = useState<number>(0);
  const [stageVerifiedCount, setStageVerifiedCount] = useState<number>(0);
  const [stageHandshakeNotes, setStageHandshakeNotes] = useState<string>('Count verified physically before process initiation.');

  // Painter Assignment Modal State (Max-2 Guardrail)
  const [showAssignPainterModal, setShowAssignPainterModal] = useState<boolean>(false);
  const [selectedJcForAssign, setSelectedJcForAssign] = useState<JobCard | null>(null);
  const [selectedPainterToAssign, setSelectedPainterToAssign] = useState<string>('Ramesh Kumar (P1)');
  const [assignPainterError, setAssignPainterError] = useState<string | null>(null);

  // PM Floor Verification Review Modal State
  const [showVerificationModal, setShowVerificationModal] = useState<boolean>(false);
  const [selectedJcForVerification, setSelectedJcForVerification] = useState<JobCard | null>(null);
  const [verificationRemarksInput, setVerificationRemarksInput] = useState<string>('Approved and verified on shop floor.');
  const [reworkRemarksInput, setReworkRemarksInput] = useState<string>('Requires de-nibbing and clear coat respray.');

  const toggleMasterExpand = (id: string) => {
    setExpandedMasterIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenStageReceiptModal = (jc: JobCard, stage: 'first' | 'second' | 'third') => {
    setSelectedJcForStageReceipt(jc);
    setTargetStageKey(stage);
    
    // Determine expected count from prior stage output or target
    let expected = jc.targetQty;
    if (stage === 'first') {
      expected = jc.issuedRawQty || jc.targetQty;
    } else if (stage === 'second') {
      expected = jc.stageProcessFirst?.okQty || jc.goodQty || jc.targetQty;
    } else if (stage === 'third') {
      expected = jc.stageProcessSecond?.okQty || jc.stageProcessFirst?.okQty || jc.goodQty || jc.targetQty;
    }
    setStageExpectedCount(expected);
    setStageVerifiedCount(expected);
    setStageReceiptOperator(currentUser?.name || 'Floor Operator');
    setStageHandshakeNotes(`Physically verified and accepted from prior stage at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.`);
    setShowStageReceiptModal(true);
  };

  const handleStageReceiptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJcForStageReceipt) return;

    updateJobCardStageReceipt(
      selectedJcForStageReceipt.jobCardNo,
      targetStageKey,
      stageReceiptOperator,
      Number(stageVerifiedCount),
      stageHandshakeNotes
    );

    const diff = Number(stageVerifiedCount) - stageExpectedCount;
    setShowStageReceiptModal(false);
    setSelectedJcForStageReceipt(null);
    setToastMessage(
      diff === 0 
        ? `✓ Stage ${targetStageKey === 'first' ? '1 (Base Coat)' : targetStageKey === 'second' ? '2 (Dipping/UV)' : '3 (Clear Lacquer)'} receipt confirmed with exact match (${stageVerifiedCount} pcs)!`
        : `⚠️ Stage receipt recorded with count variance: ${diff > 0 ? `+${diff}` : diff} pcs flagged.`
    );
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleOpenBatchModal = (jc: JobCard) => {
    const gateCheck = canStartBulkProduction(jc.jobCardNo);
    if (!gateCheck.allowed) {
      if (!confirm(`Quality Gate 2 (FPA Golden Gate) Advisory:\n\n${gateCheck.reason}\n\nDo you want to proceed under authorized production supervisor dispensation?`)) {
        return;
      }
    }
    setSelectedJobCardForProgress(jc);
    const defSprayed = Math.min(250, Math.max(50, jc.targetQty - jc.sprayedQty));
    setAddedSprayed(defSprayed);
    setAddedReject(0);
    setPaintConsumedInput(Number(((defSprayed / 500) * 8).toFixed(1)));
    setThinnerConsumedInput(Number(((defSprayed / 500) * 3.2).toFixed(1)));
    setHardenerConsumedInput(Number(((defSprayed / 500) * 2.0).toFixed(1)));
    setClearConsumedInput(Number(((defSprayed / 200) * 1.0).toFixed(1)));
    setShowBatchModal(true);
  };

  const handleCloseBatchModal = () => {
    setShowBatchModal(false);
    setSelectedJobCardForProgress(null);
  };

  const handleProgressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobCardForProgress) return;
    updateJobCardSprayed(
      selectedJobCardForProgress.jobCardNo,
      addedSprayed,
      addedReject,
      selectedDefectCategory,
      {
        paint: Number(paintConsumedInput) || 0,
        thinner: Number(thinnerConsumedInput) || 0,
        hardener: Number(hardenerConsumedInput) || 0,
        clear: Number(clearConsumedInput) || 0
      }
    );
    handleCloseBatchModal();
  };

  const handleOpenNextQuotaModal = (jc: JobCard) => {
    setSelectedJcForQuota(jc);
    const remaining = Math.max(0, jc.targetQty - (jc.goodQty || 0));
    setNextQuotaInput(Math.min(remaining, jc.dailyTargetQty || 2000));
    setShowNextQuotaModal(true);
  };

  const handleNextQuotaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJcForQuota) return;
    const res = requestNextDayTarget({
      jobCardNo: selectedJcForQuota.jobCardNo,
      nextDayTarget: Number(nextQuotaInput),
      requestedBy: currentUser?.name || 'Production Supervisor'
    });
    if (res.success) {
      setToastMessage(`✓ Shift Quota of ${nextQuotaInput} Pcs requested from Store! Generated ${res.mrnNo}.`);
      setShowNextQuotaModal(false);
      setSelectedJcForQuota(null);
      setTimeout(() => setToastMessage(null), 5000);
    } else {
      alert(res.error || 'Failed to request quota');
    }
  };

  const handleOpenSplitModal = (masterJc: JobCard) => {
    setSelectedMasterForSplit(masterJc);
    const total = masterJc.targetQty;
    // Default equal 3-way split
    const splitEach = Math.floor(total / 3);
    const remainder = total - (splitEach * 2);
    setP1Qty(splitEach);
    setP2Qty(splitEach);
    setP3Qty(remainder);
    setShowSplitModal(true);
  };

  const handleSplitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMasterForSplit) return;
    const sum = Number(p1Qty) + Number(p2Qty) + Number(p3Qty);
    if (sum !== selectedMasterForSplit.targetQty) {
      alert(`Allocation total (${sum}) does not match Master Target Qty (${selectedMasterForSplit.targetQty}). Adjust values.`);
      return;
    }
    splitJobCardToPainters(selectedMasterForSplit.jobCardNo, [
      { painterName: p1Painter, allocatedQty: Number(p1Qty) },
      { painterName: p2Painter, allocatedQty: Number(p2Qty) },
      { painterName: p3Painter, allocatedQty: Number(p3Qty) }
    ]);
    setShowSplitModal(false);
    setSelectedMasterForSplit(null);
  };

  const handleOpenReworkModal = (card: JobCard) => {
    setSelectedCardForRework(card);
    setReworkQty(Math.max(1, card.rejectQty || 5));
    setShowReworkModal(true);
  };

  const handleReworkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCardForRework) return;
    routeToRework(selectedCardForRework.jobCardNo, reworkQty, reworkDefect, reworkInstruction);
    setShowReworkModal(false);
    setSelectedCardForRework(null);
  };

  const handleViewJobCard = (jc: JobCard) => {
    setSelectedJobCardForView(jc);
    setShowJobCardModal(true);
  };

  const handleOpenAssignPainterModal = (jc: JobCard) => {
    setSelectedJcForAssign(jc);
    setSelectedPainterToAssign(jc.assignedPainterName || 'Ramesh Kumar (P1)');
    setAssignPainterError(null);
    setShowAssignPainterModal(true);
  };

  const handleAssignPainterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJcForAssign) return;

    const result = assignJobCardToPainter(selectedJcForAssign.jobCardNo, selectedPainterToAssign);
    if (!result.success) {
      setAssignPainterError(result.message);
      return;
    }

    setShowAssignPainterModal(false);
    setSelectedJcForAssign(null);
    setToastMessage(`✓ Job Card ${selectedJcForAssign.jobCardNo} successfully assigned to ${selectedPainterToAssign}!`);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleOpenVerificationModal = (jc: JobCard) => {
    setSelectedJcForVerification(jc);
    setVerificationRemarksInput(`Physical inspection passed on shop floor. Verified by ${currentUser.name}.`);
    setReworkRemarksInput('Rejection observed: Need de-nibbing and clear coat respray.');
    setShowVerificationModal(true);
  };

  const handleDirectVerifyAccept = (jc: JobCard) => {
    verifyAndAcceptJob(jc.jobCardNo, jc.goodQty || jc.targetQty || 0, jc.rejectQty || 0, `Approved & Verified on Shop Floor by ${currentUser.name}`);
    setShowVerificationModal(false);
    setSelectedJcForVerification(null);
    setToastMessage(`✓ Job Card ${jc.jobCardNo} verified & accepted! Painter slot freed.`);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleDirectRequestRework = (jc: JobCard) => {
    rejectAndRequestRework(jc.jobCardNo, reworkRemarksInput || 'Rework required after PM inspection', 'Coating Defect');
    setShowVerificationModal(false);
    setSelectedJcForVerification(null);
    setToastMessage(`⚠️ Job Card ${jc.jobCardNo} routed back for floor rework.`);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Open Requisition (MRN) Modal - demanded for a specific Painting Line / Booth
  const handleOpenRequisitionModal = (targetJc?: JobCard, targetLine?: string) => {
    if (targetLine) {
      setTargetLineForReq(targetLine);
    }
    if (targetJc) {
      setReqAllocationMode('existing_jc');
      setReqJobCardNo(targetJc.jobCardNo);
      setReqPartCode(targetJc.partCode || 'SUBSTRATE-01');
      setReqPartDesc(targetJc.partDescription || 'Raw Molded Substrates');
      setReqCustomer(targetJc.customer);
      setReqColor(targetJc.color || 'Standard');
      setReqWoNo(targetJc.woNo || targetJc.wNo || '');
      const unissued = Math.max(50, (targetJc.targetQty || 500) - (targetJc.issuedRawQty || 0));
      setReqQty(unissued > 0 ? unissued : 200);
      setReqUom('Pcs');
    } else {
      setReqAllocationMode('new_batch');
      setReqJobCardNo('Pending Job Card Creation');
      setReqCustomer('OEM Client');
      setReqPartCode('SUB-ABS-01');
      setReqPartDesc('Raw Injection Molded ABS Components');
      setReqColor('Standard Tone');
      setReqWoNo(`WO-${Math.floor(1000 + Math.random() * 9000)}`);
      setReqQty(250);
      setReqUom('Pcs');
    }
    setReqUrgency('Normal');
    setShowRequisitionModal(true);
  };

  const handleSelectJobCardInModal = (jcNo: string) => {
    if (jcNo === 'NEW_BATCH') {
      setReqAllocationMode('new_batch');
      setReqJobCardNo('Pending Job Card Creation');
      return;
    }
    const found = jobCards.find(j => j.jobCardNo === jcNo);
    if (found) {
      setReqAllocationMode('existing_jc');
      setReqJobCardNo(found.jobCardNo);
      setReqPartCode(found.partCode || 'SUBSTRATE-01');
      setReqPartDesc(found.partDescription || 'Raw Molded Substrates');
      setReqCustomer(found.customer);
      setReqColor(found.color || 'Standard');
      setReqWoNo(found.woNo || found.wNo || '');
      const unissued = Math.max(50, (found.targetQty || 500) - (found.issuedRawQty || 0));
      setReqQty(unissued > 0 ? unissued : 200);
    }
  };

  const handleRequisitionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reqQty <= 0) return;

    createMaterialRequisition({
      plant: activePlant,
      jobCardNo: reqAllocationMode === 'existing_jc' && reqJobCardNo !== 'Pending Job Card Creation' 
        ? reqJobCardNo 
        : `Line: ${targetLineForReq} (Planned Batch)`,
      woNo: reqWoNo || 'WO-PLANNED',
      customer: reqCustomer || 'OEM Client',
      partCode: reqPartCode || 'SUBSTRATE',
      partDescription: reqPartDesc || 'Substrates',
      colorName: reqColor,
      requestedQty: Number(reqQty),
      uom: reqUom,
      requiredShift: 'General Day Shift (08:30 - 18:30)',
      requestedBy: reqRequestedBy,
      urgency: reqUrgency
    });

    setShowRequisitionModal(false);
    setToastMessage(`✓ Material Requisition sent to Store! Demanded ${reqQty} ${reqUom} for ${targetLineForReq}.`);
    setTimeout(() => setToastMessage(null), 5000);
  };

  // Open Store MRN Full Details Modal
  const handleOpenViewDetailsModal = (req: MaterialRequisitionNote) => {
    if (req.mrnNo) markJobRecordSeen(`MRN:${req.mrnNo}`);
    setSelectedReqForView(req);
  };

  // Open Store MRN Custody Verification Modal
  const handleOpenAcceptModal = (req: MaterialRequisitionNote) => {
    setSelectedReqForAccept(req);
    const expected = req.issuedQty || req.requestedQty;
    setActualReceivedCount(expected);
    setAcceptingPerson(currentUser?.name || 'Vikram Patel (Line Supervisor)');
    setDiscrepancyReasonChoice('Count Shortage from Store');
    setAcceptRemarks(`Material received and verified on floor against Store Issue Slip ${req.issuedSlipNo || 'MIN-DIRECT'}.`);
    setShowAcceptModal(true);
  };

  const handleAcceptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReqForAccept) return;

    const expected = selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty;
    const isDiscrepant = actualReceivedCount !== expected;

    acceptMaterialRequisition(
      selectedReqForAccept.mrnNo,
      Number(actualReceivedCount),
      acceptingPerson,
      isDiscrepant ? discrepancyReasonChoice : undefined,
      acceptRemarks
    );

    setShowAcceptModal(false);
    setToastMessage(`✓ Floor Custody Accepted: ${actualReceivedCount} ${selectedReqForAccept.uom} taken into WIP!`);
    setTimeout(() => setToastMessage(null), 5000);
  };

  // Production Manager 1-Click Master Job Card Open / Generation from Plant Head Priority Order
  const handleLaunchJobCardFromPriority = (priorityOrder: PlantHeadPriorityAssignment) => {
    if (priorityOrder.id) markJobRecordSeen(`PRIO:${priorityOrder.id}`);
    const existing = jobCards.find(
      j =>
        (priorityOrder.linkedJobCardNo && j.jobCardNo === priorityOrder.linkedJobCardNo) ||
        (priorityOrder.grnNo && j.sourceGrnNo === priorityOrder.grnNo)
    );
    if (existing) {
      setSelectedJobCardForView(existing);
      setShowJobCardModal(true);
      return;
    }

    const created = createMasterJobCardFromPriority(priorityOrder.id);
    if (created) {
      setSelectedJobCardForView(created);
      setShowJobCardModal(true);
      setToastMessage(`✓ Master Job Card (${created.jobCardNo}) auto-created — assign painters & daily materials inside!`);
      setTimeout(() => setToastMessage(null), 4000);
    }
  };

  // Delete confirmation handlers for Booths and Painters
  const handleDeleteBooth = (id: string, name: string) => {
    if (filteredBooths.length <= 1) {
      alert("At least one painting booth must remain configured in this plant's fleet.");
      return;
    }
    if (window.confirm(`Are you sure you want to remove "${name}" from the booth fleet?`)) {
      deletePaintingBooth(id);
      setToastMessage(`✓ Removed ${name} from booth fleet`);
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  const handleDeletePainter = (id: string, name: string) => {
    if (filteredPainters.length <= 1) {
      alert("At least one painter must remain configured in this plant's fleet.");
      return;
    }
    const targetPainter = filteredPainters.find(p => p.id === id);
    if (targetPainter) {
      const pName = targetPainter.name.toLowerCase().trim();
      const pCode = targetPainter.code?.toLowerCase().trim();
      const count = jobCards.filter(jc => {
        const assigned = (jc.assignedPainterName || (jc as any).painterName || '').toLowerCase().trim();
        const assignedId = (jc.assignedPainterId || '').toLowerCase().trim();
        return (
          assignedId === id.toLowerCase() ||
          (pCode && (assigned.includes(pCode) || assignedId === pCode)) ||
          assigned === pName ||
          assigned.includes(pName)
        );
      }).length;

      if (count > 0) {
        alert(`Cannot delete "${name}": This technician has ${count} Job Card(s) recorded in the system. In order to preserve manufacturing audit trails and quality history, deletion is blocked. You can set their status to "On Leave" instead.`);
        return;
      }
    }
    if (window.confirm(`Are you sure you want to remove painter "${name}" from the fleet?`)) {
      deletePainter(id);
      setToastMessage(`✓ Removed painter ${name} from fleet`);
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  // Live calculation of Store Stock available for Production Manager to inspect
  const storeStockList = useMemo(() => {
    return grnList
      .filter(grn => matchesPlant(grn.plant, activePlant))
      .filter(grn => (grn.iqcStatus === 'Accepted' || grn.iqcStatus === 'Passed' || (!grn.iqcStatus && grn.grnNo)) && grn.iqcStatus !== 'Pending' && grn.iqcStatus !== 'Rejected')
      .map(grn => {
        const customer = grn.supplierCustomer;
        const partCode = grn.items?.[0]?.partCode || grn.partCode || 'SUBSTRATE';
        const partDesc =
          grn.items && grn.items.length > 1
            ? `${grn.items[0]?.partDescription || 'Components'} (+${grn.items.length - 1} more)`
            : (grn.items?.[0]?.partDescription || grn.description || 'Raw Components');
        const itemsInwardSum = (grn.items || []).reduce(
          (sum, it) => sum + Number(it.actualReceivedQty || it.invoicedQty || 0),
          0
        );
        const rawGrnInward = Math.max(itemsInwardSum, Number(grn.actualReceivedQty) || Number(grn.totalQty) || 0);
        const receivedDate = grn.receivedDate || grn.date;
        const uom = (partCode.startsWith('PNT') || partCode.startsWith('CHEM') || partCode.startsWith('THN') || partCode.startsWith('HDN') || partDesc.toLowerCase().includes('drum') || partDesc.toLowerCase().includes('paint') || partDesc.toLowerCase().includes('thinner')) ? 'Litres' : 'Pcs';

        const isInternalConsumable = 
          partCode.startsWith('PNT') ||
          partCode.startsWith('CHEM') ||
          partCode.startsWith('THN') ||
          partCode.startsWith('HDN') ||
          partCode.startsWith('CLR') ||
          uom === 'Litres' ||
          partDesc.toLowerCase().includes('paint') ||
          partDesc.toLowerCase().includes('thinner') ||
          partDesc.toLowerCase().includes('solvent') ||
          partDesc.toLowerCase().includes('hardener') ||
          partDesc.toLowerCase().includes('lacquer') ||
          partDesc.toLowerCase().includes('chemical') ||
          customer.toLowerCase().includes('ppg') ||
          customer.toLowerCase().includes('berger') ||
          customer.toLowerCase().includes('asian paints') ||
          grn.remarks?.toLowerCase().includes('internal');

        // Linked Master Job Cards for reference count
        const matchingJobCards = jobCards.filter(jc => 
          (jc.sourceGrnNo && jc.sourceGrnNo === grn.grnNo) ||
          (!jc.sourceGrnNo &&
            jc.customer &&
            jc.customer.trim().toLowerCase() === customer.trim().toLowerCase() &&
            ((jc.woNo && grn.invoiceChallanNo && jc.woNo.includes(grn.invoiceChallanNo)) ||
              (jc.wNo && grn.invoiceChallanNo && jc.wNo.includes(grn.invoiceChallanNo)) ||
              (jc.partCode && jc.partCode.trim().toLowerCase() === partCode.trim().toLowerCase())))
        );
        const primaryJobCards = matchingJobCards.filter(jc => jc.jobCardType === 'master' || (!jc.jobCardType && !jc.parentJobCardId));
        const linkedJobCardNos = new Set(primaryJobCards.map(jc => jc.jobCardNo));

        // Live Store stock balance from real StockBatches / Store-issued MRNs (never Master JC targetQty)
        const grnStockBatches = stockBatches.filter(b => b.grnNo === grn.grnNo);
        let totalInward = rawGrnInward;
        let balanceAvailable = 0;
        let totalIssuedToFloor = 0;

        if (grnStockBatches.length > 0) {
          const batchReceivedSum = grnStockBatches.reduce((sum, b) => sum + Number(b.receivedQty || 0), 0);
          const batchBalanceSum = grnStockBatches.reduce((sum, b) => sum + Number(b.balanceQty || 0), 0);
          totalInward = Math.max(rawGrnInward, batchReceivedSum);
          balanceAvailable = Math.max(0, Math.min(totalInward, batchBalanceSum));
          totalIssuedToFloor = Math.max(0, totalInward - balanceAvailable);
        } else {
          const mrnIssuedQty = materialRequisitions
            .filter(
              r =>
                (r.status === 'Dispatched by Store' ||
                  r.status === 'Partially Issued' ||
                  r.status === 'Received by Production' ||
                  r.status === 'Discrepancy Flagged') &&
                ((r.sourceGrnNo && r.sourceGrnNo.split(',').map(s => s.trim()).includes(grn.grnNo)) ||
                  (!r.sourceGrnNo && linkedJobCardNos.has(r.jobCardNo)))
            )
            .reduce((sum, r) => sum + Number(r.issuedQty ?? (r.status !== 'Partially Issued' ? r.requestedQty : 0)), 0);

          totalIssuedToFloor = Math.min(totalInward, Math.max(0, mrnIssuedQty));
          balanceAvailable = Math.max(0, totalInward - totalIssuedToFloor);
        }

        return {
          grnNo: grn.grnNo,
          challanNo: grn.invoiceChallanNo,
          receivedDate,
          customer,
          partCode,
          partDesc,
          uom,
          totalInward,
          totalIssuedToFloor,
          balanceAvailable,
          jobCardsCount: primaryJobCards.length,
          vehicleNo: grn.vehicleNo,
          iqcStatus: grn.iqcStatus,
          isInternalConsumable,
          status: isInternalConsumable 
            ? 'Internal Chemical / Consumable' 
            : balanceAvailable === 0 
              ? 'Fully Issued to Floor' 
              : balanceAvailable < 100 
                ? 'Low Balance' 
                : 'Ready in Store'
        };
      });
  }, [grnList, jobCards, stockBatches, materialRequisitions, activePlant]);

  // Helper to determine if a job card has cleared FPA (Gate 1)
  const checkIsFpaApproved = (jc: JobCard): boolean => {
    if (jc.fpaStatus === 'Approved') return true;
    const match = fpaRecords.find(
      f => f.overallResult === 'Approved' && (
        f.jobCardNo.toLowerCase() === jc.jobCardNo.toLowerCase() ||
        (jc.parentJobCardId && f.jobCardNo.toLowerCase() === jc.parentJobCardId.toLowerCase()) ||
        (jc.woNo && f.woNo && f.woNo.trim().toLowerCase() === jc.woNo.trim().toLowerCase()) ||
        (jc.customer && f.customer && jc.customer.trim().toLowerCase() === f.customer.trim().toLowerCase() &&
         jc.partCode && f.partCode && jc.partCode.trim().toLowerCase() === f.partCode.trim().toLowerCase())
      )
    );
    return !!match;
  };

  // Plant-Scoped Slices (so tab counts, dropdown stats & lists stay 100% synced per selected plant)
  const plantJobCards = useMemo(
    () => jobCards.filter(jc => matchesPlant(jc.plant, activePlant)),
    [jobCards, activePlant]
  );

  const plantPriorityOrders = useMemo(
    () =>
      plantHeadPriorities.filter(p => {
        if (!matchesPlant(p.plant, activePlant)) return false;
        const linkedGrn = grnList.find(
          g =>
            (p.grnNo && g.grnNo === p.grnNo) ||
            (p.challanNo &&
              g.invoiceChallanNo === p.challanNo &&
              g.supplierCustomer?.trim().toLowerCase() === p.customer?.trim().toLowerCase())
        );
        return Boolean(
          linkedGrn &&
            (linkedGrn.iqcStatus === 'Accepted' ||
              linkedGrn.iqcStatus === 'Passed' ||
              linkedGrn.iqcStatus === 'Part Accepted')
        );
      }),
    [plantHeadPriorities, grnList, activePlant]
  );

  const plantMaterialRequisitions = useMemo(
    () => materialRequisitions.filter(r => matchesPlant(r.plant, activePlant)),
    [materialRequisitions, activePlant]
  );

  const collectParties = (names: (string | undefined)[]) =>
    Array.from(new Set(names.map(n => (n || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

  const matchesPriorityFilters = (prio: PlantHeadPriorityAssignment, f: ListFilterState, rawQ: string) => {
    if (!matchesPlant(prio.plant, activePlant)) return false;
    if (f.party !== 'ALL' && (prio.customer || '').trim() !== f.party) return false;
    if (!matchesDateRange(prio.targetDate, f.fromDate, f.toDate)) return false;
    if (f.category !== 'ALL' && prio.priorityLevel !== f.category) return false;
    if (f.status !== 'ALL' && prio.status !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      (prio.customer || '').toLowerCase().includes(q) ||
      (prio.partDescription || '').toLowerCase().includes(q) ||
      (prio.partCode || '').toLowerCase().includes(q) ||
      (prio.challanNo || '').toLowerCase().includes(q) ||
      (prio.grnNo || '').toLowerCase().includes(q) ||
      (prio.color || '').toLowerCase().includes(q) ||
      (prio.id || '').toLowerCase().includes(q) ||
      (prio.linkedJobCardNo || '').toLowerCase().includes(q)
    );
  };

  const matchesRequisitionFilters = (req: MaterialRequisitionNote, f: ListFilterState, rawQ: string) => {
    if (!matchesPlant(req.plant, activePlant)) return false;
    if (f.party !== 'ALL' && (req.customer || '').trim() !== f.party) return false;
    if (!matchesDateRange(req.date, f.fromDate, f.toDate)) return false;
    if (f.status !== 'ALL' && req.status !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      req.mrnNo.toLowerCase().includes(q) ||
      req.jobCardNo.toLowerCase().includes(q) ||
      (req.customer || '').toLowerCase().includes(q) ||
      (req.partDescription || '').toLowerCase().includes(q) ||
      (req.partCode || '').toLowerCase().includes(q) ||
      (req.issuedSlipNo || '').toLowerCase().includes(q)
    );
  };

  const matchesBoothFilters = (booth: PaintingBooth, f: ListFilterState, rawQ: string) => {
    if (!matchesPlant(booth.plant, activePlant)) return false;
    if (f.status !== 'ALL' && booth.status !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      (booth.id || '').toLowerCase().includes(q) ||
      (booth.name || '').toLowerCase().includes(q) ||
      (booth.type || '').toLowerCase().includes(q)
    );
  };

  const displayedBooths = useMemo(
    () => filteredBooths.filter(b => matchesBoothFilters(b, filtersByTab.BOOTH_FLEET, searchQuery)),
    [filteredBooths, filtersByTab.BOOTH_FLEET, searchQuery, activePlant]
  );

  const matchesPainterFilters = (p: PainterProfile, f: ListFilterState, rawQ: string) => {
    if (f.status !== 'ALL' && (p.status || 'Active') !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.code || '').toLowerCase().includes(q) ||
      (p.id || '').toLowerCase().includes(q) ||
      (p.specialization || '').toLowerCase().includes(q) ||
      (p.boothNo || '').toLowerCase().includes(q)
    );
  };

  const displayedPainters = useMemo(
    () => filteredPainters.filter(p => matchesPainterFilters(p, filtersByTab.BOOTH_FLEET, searchQuery)),
    [filteredPainters, filtersByTab.BOOTH_FLEET, searchQuery]
  );

  const getPainterLinkedJobCards = (painter: PainterProfile) => {
    const pName = painter.name.toLowerCase().trim();
    const firstName = pName.split(' ')[0];
    const pCode = painter.code?.toLowerCase().trim();
    return jobCards.filter(jc => {
      const assigned = (jc.assignedPainterName || '').toLowerCase().trim();
      const assignedId = (jc.assignedPainterId || '').toLowerCase().trim();
      return (
        assignedId === painter.id.toLowerCase() ||
        (Boolean(pCode) && (assigned.includes(pCode) || assignedId === pCode)) ||
        assigned === pName ||
        assigned.includes(pName) ||
        (Boolean(firstName) && assigned.includes(firstName))
      );
    });
  };

  const getBoothPrimaryTechLabel = (booth: PaintingBooth) => {
    const bName = (booth.name || '').toLowerCase();
    const bId = (booth.id || '').toLowerCase();
    const matched = filteredPainters.filter(p => {
      const st = (p.boothNo || p.boothNumber || '').toLowerCase();
      return Boolean(st) && (st.includes(bName) || bName.includes(st) || (Boolean(bId) && st.includes(bId)));
    });
    return matched.length > 0 ? matched.map(p => p.name).join(', ') : 'Dynamic Allocation';
  };

  const resolvePriorityMeta = (prio: PlantHeadPriorityAssignment) => {
    const prioCust = (prio.customer || '').trim().toLowerCase();
    const prioGrn = (prio.grnNo || '').trim().toLowerCase();
    const prioChallan = (prio.challanNo || '').trim().toLowerCase();
    const masterCard = jobCards.find(jc => {
      if (!matchesPlant(jc.plant, prio.plant)) return false;
      const jcCust = (jc.customer || '').trim().toLowerCase();
      const jcGrn = (jc.sourceGrnNo || '').trim().toLowerCase();
      const jcWo = (jc.woNo || jc.wNo || '').trim().toLowerCase();
      if (prioGrn && jcGrn) return jcGrn === prioGrn;
      if (prioChallan && jcWo && prioCust && jcCust) {
        return jcWo === prioChallan && jcCust === prioCust;
      }
      if (prio.linkedJobCardNo && jc.jobCardNo === prio.linkedJobCardNo) {
        return Boolean(prioCust && jcCust && jcCust === prioCust);
      }
      return false;
    });

    const totalLotQty = masterCard?.targetQty || prio.totalOrderQty || (prio.id === 'PRIO-2026-001' ? 10000 : prio.availableQty);
    const inwardPartsList = masterCard
      ? resolveJobCardInwardParts(masterCard, grnList)
      : resolveJobCardInwardParts(
          { sourceGrnNo: prio.grnNo, partCode: prio.partCode, partDescription: prio.partDescription, targetQty: totalLotQty },
          grnList
        );
    const jcAllAssignments = masterCard
      ? painterAssignments.filter(
          a => a.masterJobCardNo === masterCard.jobCardNo || a.masterJobCardId === masterCard.jobCardNo
        )
      : [];
    const activeJcAssignments = jcAllAssignments.filter(a => a.status === 'Active');
    const expiredJcAssignmentsCount = jcAllAssignments.filter(a => a.status === 'Expired').length;
    const completedOkQty = masterCard
      ? jcAllAssignments.reduce((s, a) => s + Number(a.actualCompletedQty || 0), 0) || Number(masterCard.goodQty || 0)
      : 0;

    const matchingFpa = masterCard
      ? fpaRecords.find(
          f =>
            f.overallResult === 'Approved' &&
            (f.jobCardNo.toLowerCase() === masterCard.jobCardNo.toLowerCase() ||
              (masterCard.woNo && f.woNo && f.woNo.trim().toLowerCase() === masterCard.woNo.trim().toLowerCase()))
        )
      : undefined;
    const isFpaApproved = masterCard ? (masterCard.fpaStatus === 'Approved' || matchingFpa?.overallResult === 'Approved') : false;

    const jcIpqcCount = masterCard
      ? ipqcRecords.filter(
          r =>
            (r.jobCardNo && r.jobCardNo.toLowerCase() === masterCard.jobCardNo.toLowerCase()) ||
            (masterCard.woNo && r.woNo && r.woNo.trim().toLowerCase() === masterCard.woNo.trim().toLowerCase())
        ).length
      : 0;

    return {
      masterCard,
      totalLotQty,
      inwardPartsList,
      jcAllAssignments,
      activeJcAssignments,
      expiredJcAssignmentsCount,
      assignedPaintersCount: jcAllAssignments.length,
      completedOkQty,
      isFpaApproved,
      jcIpqcCount
    };
  };

  const isPriorityOrderCompleted = (prio: PlantHeadPriorityAssignment): boolean => {
    const { masterCard, totalLotQty, completedOkQty } = resolvePriorityMeta(prio);
    if (totalLotQty <= 0) return false;

    const prioGrnNo = (prio.grnNo || masterCard?.sourceGrnNo || '').trim();
    const grnBatches = prioGrnNo
      ? stockBatches.filter(b => b.grnNo === prioGrnNo && b.category === 'PARTY_MATERIAL')
      : [];
    const storeBalance = grnBatches.reduce((sum, b) => sum + Number(b.balanceQty || 0), 0);
    if (grnBatches.length > 0 && storeBalance > 0) return false;

    const masterJcNo = masterCard?.jobCardNo;
    const openChildrenCount = masterJcNo
      ? jobCards.filter(
          jc =>
            jc.parentJobCardId === masterJcNo &&
            jc.status !== 'Completed' &&
            jc.status !== 'Closed'
        ).length
      : 0;
    if (openChildrenCount > 0) return false;

    const oqcPassed = masterJcNo
      ? qualityReleases.filter(r => r.jobCardNo === masterJcNo).reduce((s, r) => s + Number(r.passedQty || 0), 0)
      : 0;
    const packedOk = masterJcNo
      ? packingSlips.filter(s => s.jobCardNo === masterJcNo).reduce((s, x) => s + Number(x.packedOkQty ?? x.packedQty ?? 0), 0)
      : 0;
    const rejRet = Number(masterCard?.rejectQty || 0) + Number(masterCard?.returnRejectionQty || 0);
    const accountedQty = Math.max(oqcPassed, packedOk, completedOkQty) + rejRet;
    if (accountedQty < totalLotQty) return false;

    return Boolean(
      prio.status === 'Completed' ||
        masterCard?.status === 'Completed' ||
        masterCard?.status === 'Closed' ||
        oqcPassed + rejRet >= totalLotQty ||
        packedOk + rejRet >= totalLotQty
    );
  };

  const isRequisitionFulfilled = (req: MaterialRequisitionNote): boolean => {
    return req.status === 'Received by Production';
  };

  const prioritySubTabCounts = useMemo(() => {
    return plantPriorityOrders.reduce(
      (acc, prio) => {
        if (isPriorityOrderCompleted(prio)) acc.COMPLETED += 1;
        else acc.PENDING += 1;
        return acc;
      },
      { PENDING: 0, COMPLETED: 0 }
    );
  }, [plantPriorityOrders, jobCards, stockBatches, painterAssignments, qualityReleases, packingSlips, grnList]);

  const requisitionSubTabCounts = useMemo(() => {
    return plantMaterialRequisitions.reduce(
      (acc, req) => {
        if (req.status === 'Cancelled') return acc;
        if (isRequisitionFulfilled(req)) acc.FULFILLED += 1;
        else acc.REQUESTED += 1;
        return acc;
      },
      { REQUESTED: 0, FULFILLED: 0 }
    );
  }, [plantMaterialRequisitions]);

  const filteredPriorityOrders = useMemo(() => {
    return plantPriorityOrders
      .filter(prio => {
        const done = isPriorityOrderCompleted(prio);
        if (prioritySubTab === 'COMPLETED' ? !done : done) return false;
        return matchesPriorityFilters(prio, filtersByTab.PRIORITY_QUEUE, searchQuery);
      })
      .sort((a, b) => {
        const weight: Record<string, number> = { P1_URGENT: 1, P2_HIGH: 2, P3_NORMAL: 3, HOLD: 4 };
        return (weight[a.priorityLevel] || 9) - (weight[b.priorityLevel] || 9);
      });
  }, [
    plantPriorityOrders,
    prioritySubTab,
    filtersByTab.PRIORITY_QUEUE,
    searchQuery,
    activePlant,
    jobCards,
    stockBatches,
    painterAssignments,
    qualityReleases,
    packingSlips,
    grnList
  ]);

  const filteredMaterialRequisitions = useMemo(
    () =>
      plantMaterialRequisitions.filter(req => {
        if (req.status === 'Cancelled') return false;
        const done = isRequisitionFulfilled(req);
        if (requisitionSubTab === 'FULFILLED' ? !done : done) return false;
        return matchesRequisitionFilters(req, filtersByTab.REQUISITIONS, searchQuery);
      }),
    [plantMaterialRequisitions, requisitionSubTab, filtersByTab.REQUISITIONS, searchQuery, activePlant]
  );

  const getDraftMatchCount = (draft: ListFilterState): number => {
    if (activeTab === 'PRIORITY_QUEUE') {
      return plantPriorityOrders.filter(p => {
        const done = isPriorityOrderCompleted(p);
        if (prioritySubTab === 'COMPLETED' ? !done : done) return false;
        return matchesPriorityFilters(p, draft, searchQuery);
      }).length;
    }
    if (activeTab === 'REQUISITIONS') {
      return plantMaterialRequisitions.filter(r => {
        if (r.status === 'Cancelled') return false;
        const done = isRequisitionFulfilled(r);
        if (requisitionSubTab === 'FULFILLED' ? !done : done) return false;
        return matchesRequisitionFilters(r, draft, searchQuery);
      }).length;
    }
    if (fleetSubTab === 'PAINTERS') {
      return filteredPainters.filter(p => matchesPainterFilters(p, draft, searchQuery)).length;
    }
    return filteredBooths.filter(b => matchesBoothFilters(b, draft, searchQuery)).length;
  };

  const tabFilterConfig = useMemo(() => {
    if (activeTab === 'PRIORITY_QUEUE') {
      return {
        title: 'Filter Priority Orders & Job Cards',
        partyOptions: collectParties(plantHeadPriorities.filter(p => matchesPlant(p.plant, activePlant)).map(p => p.customer)),
        partyLabel: 'Customer',
        dateLabel: 'Target Date Range',
        categoryLabel: 'Priority Tier',
        categoryOptions: [
          { value: 'P1_URGENT', label: 'P1: Critical Line Shortage' },
          { value: 'P2_HIGH', label: 'P2: High Priority' },
          { value: 'P3_NORMAL', label: 'P3: Standard FIFO' },
          { value: 'HOLD', label: 'On Hold' }
        ],
        statusLabel: 'Order Status',
        statusOptions: [
          { value: 'Priority Assigned', label: 'Pending Launch' },
          { value: 'Job Card Launched', label: 'Launched' },
          { value: 'In Production', label: 'In Production' },
          { value: 'Completed', label: 'Completed' }
        ]
      };
    }
    if (activeTab === 'REQUISITIONS') {
      return {
        title: 'Filter Store Demands (MRN)',
        partyOptions: collectParties(plantMaterialRequisitions.map(r => r.customer)),
        partyLabel: 'Customer',
        dateLabel: 'Demand Date Range',
        categoryLabel: 'Type',
        categoryOptions: [],
        statusLabel: 'Store Handshake Status',
        statusOptions: [
          { value: 'Pending Store Issue', label: 'Pending Store Issue' },
          { value: 'Partially Issued', label: 'Partially Issued' },
          { value: 'Dispatched by Store', label: 'Dispatched by Store' },
          { value: 'Received by Production', label: 'Received by Production' },
          { value: 'Discrepancy Flagged', label: 'Discrepancy Flagged' }
        ]
      };
    }
    if (fleetSubTab === 'PAINTERS') {
      return {
        title: 'Filter Floor Painters & Technicians',
        partyOptions: [] as string[],
        partyLabel: 'Party',
        dateLabel: 'Date Range',
        categoryLabel: 'Type',
        categoryOptions: [],
        statusLabel: 'Painter Status',
        statusOptions: [
          { value: 'Active', label: 'Active' },
          { value: 'On Leave', label: 'On Leave' },
          { value: 'Inactive', label: 'Inactive' }
        ]
      };
    }
    return {
      title: 'Filter Booth & Line Fleet',
      partyOptions: [] as string[],
      partyLabel: 'Party',
      dateLabel: 'Date Range',
      categoryLabel: 'Type',
      categoryOptions: [],
      statusLabel: 'Booth Status',
      statusOptions: [
        { value: 'Active', label: 'Active' },
        { value: 'Under Maintenance', label: 'Under Maintenance' },
        { value: 'Changeover', label: 'Changeover' }
      ]
    };
  }, [activeTab, fleetSubTab, plantHeadPriorities, plantMaterialRequisitions, activePlant]);

  const getTabTitleSummary = () => {
    if (activeTab === 'PRIORITY_QUEUE') {
      const subTotal = prioritySubTabCounts[prioritySubTab];
      const subLabel = prioritySubTab === 'PENDING' ? 'Pending Job' : 'Completed Job';
      return filteredPriorityOrders.length === subTotal
        ? `${subTotal} ${subLabel}${subTotal === 1 ? '' : 's'}`
        : `${filteredPriorityOrders.length} of ${subTotal} ${subLabel}s`;
    }
    if (activeTab === 'REQUISITIONS') {
      const subTotal = requisitionSubTabCounts[requisitionSubTab];
      const subLabel = requisitionSubTab === 'REQUESTED' ? 'Requested Demand' : 'Fulfilled Demand';
      return filteredMaterialRequisitions.length === subTotal
        ? `${subTotal} ${subLabel}${subTotal === 1 ? '' : 's'}`
        : `${filteredMaterialRequisitions.length} of ${subTotal} ${subLabel}s`;
    }
    if (fleetSubTab === 'PAINTERS') {
      return displayedPainters.length === filteredPainters.length
        ? `${filteredPainters.length} Floor Painter${filteredPainters.length === 1 ? '' : 's'}`
        : `${displayedPainters.length} of ${filteredPainters.length} Painters`;
    }
    return displayedBooths.length === filteredBooths.length
      ? `${filteredBooths.length} Painting Booth${filteredBooths.length === 1 ? '' : 's'}`
      : `${displayedBooths.length} of ${filteredBooths.length} Booths`;
  };

  // Calculate high-signal metrics
  const totalSprayed = jobCards.reduce((acc, j) => acc + (j.jobCardType === 'painter_child' ? j.sprayedQty : 0), 0) ||
                       jobCards.reduce((acc, j) => acc + (j.jobCardType === 'master' ? j.sprayedQty : 0), 0);
  const totalRework = jobCards.filter(j => j.jobCardType === 'rework_child').reduce((acc, j) => acc + j.targetQty, 0);

  // Dedicated Full Page View: Painter Profile & Date-wise Production History (No popups)
  if (selectedPainterForDetail) {
    return (
      <div className="space-y-6">
        <PainterDetailProfileView
          painter={selectedPainterForDetail}
          onBack={() => setSelectedPainterForDetail(null)}
          onEdit={(p) => {
            setEditingPainter(p);
            setShowPainterModal(true);
          }}
          onViewJobCard={(jc) => {
            setSelectedJobCardForView(jc);
            setShowJobCardModal(true);
          }}
        />

        {/* Edit Painter Modal if triggered from profile view */}
        <PainterConfigModal
          isOpen={showPainterModal}
          onClose={() => {
            setShowPainterModal(false);
            setEditingPainter(null);
          }}
          editingPainter={editingPainter}
          availableBooths={filteredBooths}
          currentPlant={activePlant}
          onSave={(data) => {
            addPainter(data);
            setToastMessage(`✓ Added painter ${data.name} to technician fleet!`);
            setTimeout(() => setToastMessage(null), 3500);
          }}
          onUpdate={(id, updates) => {
            updatePainter(id, updates);
            setSelectedPainterForDetail(prev => prev && prev.id === id ? { ...prev, ...updates } : prev);
            setToastMessage(`✓ Updated painter ${updates.name || ''} profile`);
            setTimeout(() => setToastMessage(null), 3500);
          }}
        />

        {/* Job Card View/Edit Modal if triggered from profile ledger */}
        <JobCardModal
          isOpen={showJobCardModal}
          onClose={() => {
            setShowJobCardModal(false);
            setSelectedJobCardForView(null);
          }}
          initialData={selectedJobCardForView}
          isViewOnly={true}
        />

        {/* Floating Feedback Toast */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
            <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isPlantDayClosed && (
        <div className="px-4 py-2.5 rounded-[16px] bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span>EOD Shutdown Locked ({activePlant}) — Floor operations resume tomorrow morning.</span>
        </div>
      )}

      {/* Pending Floor Verification Compact Action Strip */}
      {pendingVerificationJobsCount > 0 && (
        <div className="rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] p-3.5 sm:p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#c09748]" />
              </div>
              <div className="min-w-0">
                <div className="font-serif text-sm sm:text-base font-normal text-[#17191c] truncate">
                  Floor Verification Pending ({pendingVerificationJobsCount})
                </div>
                <p className="text-[11px] text-[#8a6521] truncate">
                  Painter marked finished — verify physical OK/Rej count to unlock painter slot.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPendingVerificationDesk(prev => !prev)}
              className="h-8 px-3.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition active:scale-95 shrink-0"
            >
              <span>{showPendingVerificationDesk ? 'Hide Pending' : `Review (${pendingVerificationJobsCount})`}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPendingVerificationDesk ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {showPendingVerificationDesk && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {jobCards
                .filter(j => matchesPlant(j.plant, activePlant))
                .filter(
                  j =>
                    j.painterJobStatus === 'Painter Finished (Pending Review)' ||
                    j.painterJobStatus === 'Pending Verification' ||
                    j.status === 'Pending Verification'
                )
                .map(jc => (
                  <div
                    key={jc.jobCardNo}
                    className="p-3.5 rounded-[16px] bg-white border border-[#ececec] shadow-2xs flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-mono font-bold text-[#8a6521] bg-[#faf3e0] border border-[#f4e5be] px-2 py-0.5 rounded-full">
                          {jc.jobCardNo}
                        </span>
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          {jc.painterFinishedAt
                            ? new Date(jc.painterFinishedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                            : 'Floor Done'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#17191c] truncate">{jc.partDescription}</div>
                      <div className="text-[11px] text-[#777b86] flex items-center justify-between mt-1 font-mono">
                        <span>Tgt: <strong>{jc.targetQty}</strong></span>
                        <span className="text-[#8a6521]">OK: <strong>{jc.sprayedQty || jc.targetQty}</strong></span>
                        <span className="text-rose-700">Rej: <strong>{jc.rejectQty || 0}</strong></span>
                      </div>
                      <div className="text-[11px] text-[#17191c] font-semibold mt-1 flex items-center gap-1 truncate">
                        <Paintbrush className="w-3 h-3 text-[#c09748] shrink-0" />
                        <span className="truncate">{jc.assignedPainterName || jc.painterName || 'Floor Sprayer'}</span>
                      </div>
                      {jc.painterNotes && (
                        <div className="text-[10.5px] text-[#777b86] italic bg-[#fafafb] p-1.5 rounded-[10px] mt-1.5 border border-[#ececec] truncate">
                          &ldquo;{jc.painterNotes}&rdquo;
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#ececec]">
                      <button
                        type="button"
                        onClick={() => handleDirectRequestRework(jc)}
                        className="h-8 px-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer transition inline-flex items-center justify-center gap-1 active:scale-95"
                      >
                        <RotateCcw className="w-3 h-3 text-[#777b86]" />
                        <span>Rework</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDirectVerifyAccept(jc)}
                        className="h-8 px-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer transition shadow-2xs inline-flex items-center justify-center gap-1 active:scale-95"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#8a6521]" />
                        <span>Verify &amp; Accept</span>
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Canvas Tab Switcher — PaintKing Business Theme (Filtered by Sub-Access) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {allowedJobTabs.includes('PRIORITY_QUEUE') && (
        <button
          type="button"
          onClick={() => handleSelectTab('PRIORITY_QUEUE')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'PRIORITY_QUEUE'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Flag className={`w-3.5 h-3.5 ${activeTab === 'PRIORITY_QUEUE' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Master Job Cards</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'PRIORITY_QUEUE' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {prioritySubTabCounts.PENDING}
          </span>
        </button>
        )}

        {allowedJobTabs.includes('REQUISITIONS') && (
        <button
          type="button"
          onClick={() => handleSelectTab('REQUISITIONS')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'REQUISITIONS'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <ArrowRightLeft className={`w-3.5 h-3.5 ${activeTab === 'REQUISITIONS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Store Demands</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'REQUISITIONS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {requisitionSubTabCounts.REQUESTED}
          </span>
        </button>
        )}

        {allowedJobTabs.includes('BOOTH_FLEET') && (
        <button
          type="button"
          onClick={() => handleSelectTab('BOOTH_FLEET')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'BOOTH_FLEET'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Settings className={`w-3.5 h-3.5 ${activeTab === 'BOOTH_FLEET' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Booth &amp; Painter Fleet</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'BOOTH_FLEET' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {filteredBooths.length}
          </span>
        </button>
        )}
      </div>

      {/* Unified Job Cards Container: Serif Count + Search + Filters + Tab Action */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex items-center justify-between gap-2.5">
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <span className="text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
              {getTabTitleSummary()}
            </span>
          </div>

          <div className="w-full md:w-auto md:flex-1 flex items-center md:justify-end gap-1.5 sm:gap-2 min-w-0">
            <div
              className={`relative flex-1 min-w-0 ${
                activeTab === 'BOOTH_FLEET' ? 'md:max-w-[250px]' : 'md:max-w-[280px]'
              }`}
            >
              <div className="absolute inset-y-0 left-0 pl-2.5 sm:pl-3 flex items-center pointer-events-none">
                <Search className="w-3.5 h-3.5 text-[#777b86]" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'PRIORITY_QUEUE'
                    ? 'Search party, JC, part, challan, GRN...'
                    : activeTab === 'REQUISITIONS'
                      ? 'Search MRN, JC, party, material, slip...'
                      : fleetSubTab === 'PAINTERS'
                        ? 'Search painter, code, station...'
                        : 'Search booth, type, ID...'
                }
                style={{ paddingLeft: '28px' }}
                className="w-full h-8 pr-7 sm:pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748] focus:bg-white transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-2.5 sm:pr-3 flex items-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <FilterToggleButton
              isOpen={isFilterOpen}
              onToggle={() => setIsFilterOpen(prev => !prev)}
              activeCount={activeFilterCount}
            />

            {activeTab === 'BOOTH_FLEET' && (
              <button
                type="button"
                onClick={() => {
                  if (fleetSubTab === 'PAINTERS') {
                    setEditingPainter(null);
                    setShowPainterModal(true);
                  } else {
                    setEditingBooth(null);
                    setShowBoothModal(true);
                  }
                }}
                className="h-8 px-2.5 sm:px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] sm:text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                <span>{fleetSubTab === 'PAINTERS' ? 'Add Painter' : 'Add Booth'}</span>
              </button>
            )}
          </div>
        </div>

        <ActiveFilterChips
          filters={activeFilters}
          onChange={setActiveFilters}
          onOpenFilter={() => setIsFilterOpen(true)}
          categoryOptions={tabFilterConfig.categoryOptions}
          statusOptions={tabFilterConfig.statusOptions}
        />

        <ListFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filters={activeFilters}
          onApply={setActiveFilters}
          title={tabFilterConfig.title}
          partyOptions={tabFilterConfig.partyOptions}
          partyLabel={tabFilterConfig.partyLabel}
          dateLabel={tabFilterConfig.dateLabel}
          categoryLabel={tabFilterConfig.categoryLabel}
          categoryOptions={tabFilterConfig.categoryOptions}
          statusLabel={tabFilterConfig.statusLabel}
          statusOptions={tabFilterConfig.statusOptions}
          getMatchCount={getDraftMatchCount}
        />

      {/* ====================================================================== */}
      {/* TAB 1: MASTER JOB CARDS & PRIORITY ORDERS                              */}
      {/* ====================================================================== */}
      {activeTab === 'PRIORITY_QUEUE' ? (
        <div className="p-3 sm:p-4 space-y-3">
          {/* Inner Switcher: Pending vs Completed Master Job Cards */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ececec]">
            <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setPrioritySubTab('PENDING')}
                className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  prioritySubTab === 'PENDING'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <Clock className={`w-3.5 h-3.5 ${prioritySubTab === 'PENDING' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Pending</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  prioritySubTab === 'PENDING' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                }`}>
                  {prioritySubTabCounts.PENDING}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPrioritySubTab('COMPLETED')}
                className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  prioritySubTab === 'COMPLETED'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 ${prioritySubTab === 'COMPLETED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Completed</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  prioritySubTab === 'COMPLETED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                }`}>
                  {prioritySubTabCounts.COMPLETED}
                </span>
              </button>
            </div>

            <span className="text-[11px] font-mono text-[#777b86]">
              {prioritySubTab === 'PENDING'
                ? `${prioritySubTabCounts.PENDING} active • ${prioritySubTabCounts.COMPLETED} completed`
                : `${prioritySubTabCounts.COMPLETED} 100% finished lots`}
            </span>
          </div>

          {filteredPriorityOrders.length === 0 ? (
            <div className="p-8 text-center text-[#777b86] space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
              <Flag className="w-8 h-8 text-[#979799] mx-auto" />
              <p className="font-serif text-base text-[#17191c]">
                {prioritySubTab === 'PENDING' ? 'No Pending Job Cards' : 'No Completed Job Cards Yet'}
              </p>
              <p className="text-xs">
                {searchQuery.trim() || activeFilterCount > 0
                  ? 'No orders matching the current filter or search criteria.'
                  : prioritySubTab === 'PENDING'
                    ? 'All prioritized jobs are finished or awaiting new Plant Head priorities.'
                    : 'Partial runs stay in Pending until 100% of inward quantity completes.'}
              </p>
              {(searchQuery.trim() || activeFilterCount > 0) && (
                <button
                  type="button"
                  onClick={clearCurrentSearchAndFilters}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                >
                  Clear Search &amp; Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* DESKTOP VIEW (>=1024px): Clean Zero-Scroll 4 Key Details + Action */}
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[22%]">ORDER / JC NO</th>
                      <th className="py-2.5 px-2.5 w-[13%]">TARGET DATE</th>
                      <th className="py-2.5 px-3 w-[28%]">CUSTOMER</th>
                      <th className="py-2.5 px-2.5 w-[13%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[24%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredPriorityOrders.map(prio => {
                      const isP1 = prio.priorityLevel === 'P1_URGENT';
                      const isP2 = prio.priorityLevel === 'P2_HIGH';
                      const isHold = prio.priorityLevel === 'HOLD';
                      const { masterCard, totalLotQty } = resolvePriorityMeta(prio);
                      const isUnread = Boolean(prio.id) && isJobRecordUnread(`PRIO:${prio.id}`);
                      const prioTag = isP1 ? 'P1' : isP2 ? 'P2' : isHold ? 'Hold' : 'P3';
                      const prioTagClass = isP1
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : isP2
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : isHold
                            ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                            : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]';

                      return (
                        <tr key={prio.id} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New priority order" />
                              <span className="truncate">{masterCard ? masterCard.jobCardNo : prio.id}</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-bold border shrink-0 ${prioTagClass}`}>
                                {prioTag}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {formatDateDDMMYYYY(prio.targetDate)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={prio.customer}>
                            {prio.customer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                            {totalLotQty.toLocaleString('en-IN')} {prio.uom || 'Pcs'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (prio.id) markJobRecordSeen(`PRIO:${prio.id}`);
                                  setSelectedPriorityForView(prio);
                                }}
                                className="px-2.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                title="View Priority Order Details, Gates & Painter Tasks"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span className="hidden xl:inline">Details</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (prio.id) markJobRecordSeen(`PRIO:${prio.id}`);
                                  if (masterCard) {
                                    setSelectedJobCardForView(masterCard);
                                    setShowJobCardModal(true);
                                  } else {
                                    handleLaunchJobCardFromPriority(prio);
                                  }
                                }}
                                disabled={!masterCard && isPlantDayClosed}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                title={masterCard ? 'Open Master Job Card Workspace' : 'Launch Master Job Card'}
                              >
                                <span>{masterCard ? 'Open' : 'Launch'}</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (masterCard?.jobCardNo || prio.id) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: masterCard ? 'JOB_CARD' : 'PRIORITY',
                                      key: masterCard ? masterCard.jobCardNo : prio.id,
                                      entityLabel: masterCard ? 'Master Job Card' : 'Plant Priority Order',
                                      title: `Delete ${masterCard ? `Job Card ${masterCard.jobCardNo}` : `Priority ${prio.id}`}`,
                                      cascadeItems: masterCard
                                        ? ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                        : ['Plant Priority Order', 'Master Job Card & All Downstream Steps']
                                    })
                                  }
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                  title="Super Admin Cascade Delete Job / Priority"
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

              {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredPriorityOrders.map(prio => {
                  const isP1 = prio.priorityLevel === 'P1_URGENT';
                  const isP2 = prio.priorityLevel === 'P2_HIGH';
                  const isHold = prio.priorityLevel === 'HOLD';
                  const { masterCard, totalLotQty, inwardPartsList, assignedPaintersCount, completedOkQty } = resolvePriorityMeta(prio);
                  const isUnread = Boolean(prio.id) && isJobRecordUnread(`PRIO:${prio.id}`);
                  const prioTag = isP1 ? 'P1 Urgent' : isP2 ? 'P2 High' : isHold ? 'On Hold' : 'P3 FIFO';
                  const prioTagClass = isP1
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : isP2
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : isHold
                        ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                        : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]';

                  return (
                    <div key={prio.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                      {/* Row 1: JC/Order No + Priority Pill + Target Date */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} title="New priority order" />
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">
                            {masterCard ? masterCard.jobCardNo : prio.id}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-mono font-bold border shrink-0 ${prioTagClass}`}>
                            {prioTag}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(prio.targetDate)}
                        </span>
                      </div>

                      {/* Row 2: Customer / Party + GRN / Challan Ref */}
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0" title={prio.customer}>
                          {prio.customer}
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {prio.grnNo || prio.challanNo || '-'}
                        </span>
                      </div>

                      {/* Row 3: Parts & Painters Count + Total Quantity */}
                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span className="text-[#777b86] truncate">
                          {inwardPartsList.length} Part{inwardPartsList.length === 1 ? '' : 's'} • {assignedPaintersCount} Painter{assignedPaintersCount === 1 ? '' : 's'}
                        </span>
                        <span className="font-mono font-bold text-[#17191c] shrink-0">
                          {totalLotQty.toLocaleString('en-IN')} {prio.uom || 'Pcs'}
                        </span>
                      </div>

                      {/* Row 4: OK Progress / Status + Details / Open Actions */}
                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-[#8a6521] truncate">
                          OK: {completedOkQty.toLocaleString('en-IN')} {prio.uom || 'Pcs'}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (prio.id) markJobRecordSeen(`PRIO:${prio.id}`);
                              setSelectedPriorityForView(prio);
                            }}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (prio.id) markJobRecordSeen(`PRIO:${prio.id}`);
                              if (masterCard) {
                                setSelectedJobCardForView(masterCard);
                                setShowJobCardModal(true);
                              } else {
                                handleLaunchJobCardFromPriority(prio);
                              }
                            }}
                            disabled={!masterCard && isPlantDayClosed}
                            className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs disabled:opacity-50"
                          >
                            <span>{masterCard ? 'Open' : 'Launch'}</span>
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && (masterCard?.jobCardNo || prio.id) && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: masterCard ? 'JOB_CARD' : 'PRIORITY',
                                  key: masterCard ? masterCard.jobCardNo : prio.id,
                                  entityLabel: masterCard ? 'Master Job Card' : 'Plant Priority Order',
                                  title: `Delete ${masterCard ? `Job Card ${masterCard.jobCardNo}` : `Priority ${prio.id}`}`,
                                  cascadeItems: masterCard
                                    ? ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                    : ['Plant Priority Order', 'Master Job Card & All Downstream Steps']
                                })
                              }
                              className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                              title="Super Admin Cascade Delete Job / Priority"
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
        </div>
      ) : activeTab === 'REQUISITIONS' ? (
        <div className="p-3 sm:p-4 space-y-3">
          {/* Inner Switcher: Requested vs Fulfilled Store Demands */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ececec]">
            <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setRequisitionSubTab('REQUESTED')}
                className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  requisitionSubTab === 'REQUESTED'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <Clock className={`w-3.5 h-3.5 ${requisitionSubTab === 'REQUESTED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Requested</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  requisitionSubTab === 'REQUESTED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                }`}>
                  {requisitionSubTabCounts.REQUESTED}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRequisitionSubTab('FULFILLED')}
                className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  requisitionSubTab === 'FULFILLED'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <PackageCheck className={`w-3.5 h-3.5 ${requisitionSubTab === 'FULFILLED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Fulfilled</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  requisitionSubTab === 'FULFILLED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                }`}>
                  {requisitionSubTabCounts.FULFILLED}
                </span>
              </button>
            </div>

            <span className="text-[11px] font-mono text-[#777b86]">
              {requisitionSubTab === 'REQUESTED'
                ? `${requisitionSubTabCounts.REQUESTED} pending issue / receipt • ${requisitionSubTabCounts.FULFILLED} fulfilled`
                : `${requisitionSubTabCounts.FULFILLED} received by production`}
            </span>
          </div>

          {filteredMaterialRequisitions.length === 0 ? (
            <div className="p-8 text-center text-[#777b86] space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
              <ArrowRightLeft className="w-8 h-8 text-[#979799] mx-auto" />
              <p className="font-serif text-base text-[#17191c]">
                {requisitionSubTab === 'REQUESTED' ? 'No Requested Store Demands' : 'No Fulfilled Store Demands Yet'}
              </p>
              <p className="text-xs">
                {searchQuery.trim() || activeFilterCount > 0
                  ? 'No material requisitions matching the current filter or search criteria.'
                  : requisitionSubTab === 'REQUESTED'
                    ? 'All active floor material demands have been issued and received.'
                    : 'Completed Store MIN handshakes appear here once accepted by Production.'}
              </p>
              {(searchQuery.trim() || activeFilterCount > 0) && (
                <button
                  type="button"
                  onClick={clearCurrentSearchAndFilters}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                >
                  Clear Search &amp; Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* DESKTOP VIEW (>=1024px): Clean Zero-Scroll 4 Key Details + Action */}
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[20%]">MRN NO</th>
                      <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                      <th className="py-2.5 px-3 w-[28%]">CUSTOMER</th>
                      <th className="py-2.5 px-2.5 w-[13%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[26%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredMaterialRequisitions.map((req, idx) => {
                      const isDispatched = req.status === 'Dispatched by Store';
                      const isDiscrepant = req.status === 'Discrepancy Flagged';
                      const isUnread = Boolean(req.mrnNo) && isJobRecordUnread(`MRN:${req.mrnNo}`);
                      const displayQty = Number(req.issuedQty !== undefined ? req.issuedQty : req.requestedQty || 0);

                      return (
                        <tr key={req.mrnNo || idx} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New requisition" />
                              <span className="truncate">{req.mrnNo}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {formatDateDDMMYYYY(req.date)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={req.customer}>
                            {req.customer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap">
                            <span className={isDiscrepant ? 'text-rose-700' : isDispatched ? 'text-[#8a6521]' : 'text-[#17191c]'}>
                              {displayQty.toLocaleString('en-IN')} {req.uom}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {isDispatched && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (req.mrnNo) markJobRecordSeen(`MRN:${req.mrnNo}`);
                                    handleOpenAcceptModal(req);
                                  }}
                                  className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                >
                                  <PackageCheck className="w-3.5 h-3.5 text-[#8a6521]" />
                                  <span>Accept</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenViewDetailsModal(req)}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                title="View complete requisition dossier"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>{isDispatched ? 'Details' : 'View Details'}</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && req.mrnNo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'MRN',
                                      key: req.mrnNo,
                                      entityLabel: 'Material Requisition (MRN)',
                                      title: `Delete MRN ${req.mrnNo}`,
                                      cascadeItems: ['MRN Demand', 'Linked Store MIN Slip & Batch Deduction']
                                    })
                                  }
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                  title="Super Admin Cascade Delete MRN"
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

              {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredMaterialRequisitions.map((req, idx) => {
                  const isPending = req.status === 'Pending Store Issue';
                  const isDispatched = req.status === 'Dispatched by Store';
                  const isDiscrepant = req.status === 'Discrepancy Flagged';
                  const isUnread = Boolean(req.mrnNo) && isJobRecordUnread(`MRN:${req.mrnNo}`);
                  const shortStatus =
                    req.status === 'Received by Production'
                      ? 'Received'
                      : isDispatched
                        ? 'Dispatched'
                        : isDiscrepant
                          ? 'Discrepancy'
                          : isPending
                            ? 'Pending Issue'
                            : req.status;
                  const statusToneClass = isDiscrepant
                    ? 'text-rose-700'
                    : isDispatched || req.status === 'Received by Production'
                      ? 'text-[#8a6521]'
                      : 'text-[#777b86]';

                  return (
                    <div key={req.mrnNo || idx} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                      {/* Row 1: MRN No + Demand Date */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} title="New requisition" />
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">
                            {req.mrnNo}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(req.date)}
                        </span>
                      </div>

                      {/* Row 2: Customer / Party + Job Card No */}
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0" title={req.customer}>
                          {req.customer}
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {req.jobCardNo}
                        </span>
                      </div>

                      {/* Row 3: Demanded + Issued Qty / MIN Slip */}
                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span className="text-[#777b86] truncate">
                          Demanded: {Number(req.requestedQty || 0).toLocaleString('en-IN')} {req.uom}
                        </span>
                        <span className="font-mono font-bold text-[#17191c] shrink-0">
                          {req.issuedQty !== undefined
                            ? `Issued: ${Number(req.issuedQty).toLocaleString('en-IN')} ${req.uom}`
                            : (req.issuedSlipNo || 'Pending Store')}
                        </span>
                      </div>

                      {/* Row 4: Status + View Details / Accept Actions */}
                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <span className={`font-mono font-bold text-xs ${statusToneClass}`}>
                          {shortStatus}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenViewDetailsModal(req)}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>{isDispatched ? 'Details' : 'View Details'}</span>
                          </button>
                          {isDispatched && (
                            <button
                              type="button"
                              onClick={() => {
                                if (req.mrnNo) markJobRecordSeen(`MRN:${req.mrnNo}`);
                                handleOpenAcceptModal(req);
                              }}
                              className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs"
                            >
                              <PackageCheck className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Accept</span>
                            </button>
                          )}
                          {currentUser.role === 'SUPER_ADMIN' && req.mrnNo && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: 'MRN',
                                  key: req.mrnNo,
                                  entityLabel: 'Material Requisition (MRN)',
                                  title: `Delete MRN ${req.mrnNo}`,
                                  cascadeItems: ['MRN Demand', 'Linked Store MIN Slip & Batch Deduction']
                                })
                              }
                              className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                              title="Super Admin Cascade Delete MRN"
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
        </div>
      ) : (
        /* ====================================================================== */
        /* TAB 3: SPRAY BOOTH & PAINTER TECHNICIAN FLEET MANAGEMENT               */
        /* ====================================================================== */
        <div className="p-3 sm:p-4 space-y-3">
          {/* Inner Switcher: Spray Booths vs Floor Painters (Zero Vertical Scroll) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ececec]">
            <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleSwitchFleetSubTab('BOOTHS')}
                className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  fleetSubTab === 'BOOTHS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <Settings className={`w-3.5 h-3.5 ${fleetSubTab === 'BOOTHS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Spray Booths</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  fleetSubTab === 'BOOTHS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                }`}>
                  {filteredBooths.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchFleetSubTab('PAINTERS')}
                className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  fleetSubTab === 'PAINTERS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <Users className={`w-3.5 h-3.5 ${fleetSubTab === 'PAINTERS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Floor Painters</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  fleetSubTab === 'PAINTERS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                }`}>
                  {filteredPainters.length}
                </span>
              </button>
            </div>

            <span className="text-[11px] font-mono text-[#777b86]">
              {fleetSubTab === 'BOOTHS'
                ? `${filteredBooths.filter(b => b.status === 'Active').length} of ${filteredBooths.length} active lines`
                : `${filteredPainters.length} technicians • Max 2 active slots`}
            </span>
          </div>

          {fleetSubTab === 'BOOTHS' ? (
            /* SUB-VIEW 1: SPRAY BOOTHS & PAINTING LINES */
            displayedBooths.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
                <div>Koi Spray Booth current search/filter se match nahi hua.</div>
                {(searchQuery.trim() || activeFilterCount > 0) && (
                  <button
                    type="button"
                    onClick={clearCurrentSearchAndFilters}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                  >
                    Clear Search &amp; Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP VIEW (>=1024px): 4-Key Zero-Scroll List Table */}
                <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-[18%]">BOOTH ID</th>
                        <th className="py-2.5 px-3 w-[31%]">BOOTH / LINE NAME</th>
                        <th className="py-2.5 px-2.5 w-[16%]">STATUS</th>
                        <th className="py-2.5 px-2.5 w-[14%] text-right">CAP / SHIFT</th>
                        <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {displayedBooths.map(booth => {
                        const isActive = booth.status === 'Active';
                        const isMaintenance = booth.status === 'Under Maintenance';
                        const statusText = isActive ? 'Active Line' : isMaintenance ? 'Maintenance' : 'Changeover';
                        const statusClass = isActive
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          : isMaintenance
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]';

                        return (
                          <tr key={booth.id} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748] truncate">
                              {booth.id}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={`${booth.name} (${booth.type})`}>
                              {booth.name}
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${statusClass}`}>
                                {statusText}
                              </span>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                              {(booth.capacityPerShift || 1000).toLocaleString('en-IN')} Pcs
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedBoothForView(booth)}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {displayedBooths.map(booth => {
                    const isActive = booth.status === 'Active';
                    const isMaintenance = booth.status === 'Under Maintenance';
                    const statusText = isActive ? 'Active Line' : isMaintenance ? 'Maintenance' : 'Changeover';
                    const statusTone = isActive ? 'text-[#8a6521]' : isMaintenance ? 'text-amber-800' : 'text-[#777b86]';

                    return (
                      <div key={booth.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                        {/* Row 1: Booth ID + Status */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">
                            {booth.id}
                          </span>
                          <span className={`font-mono font-bold text-[11px] shrink-0 ${statusTone}`}>
                            {statusText}
                          </span>
                        </div>

                        {/* Row 2: Booth Name */}
                        <div className="font-semibold text-[13px] text-[#17191c] truncate" title={booth.name}>
                          {booth.name}
                        </div>

                        {/* Row 3: Booth Type + Shift Capacity */}
                        <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                          <span className="text-[#777b86] truncate">{booth.type}</span>
                          <span className="font-mono font-bold text-[#17191c] shrink-0">
                            {(booth.capacityPerShift || 1000).toLocaleString('en-IN')} / shift
                          </span>
                        </div>

                        {/* Row 4: Technical Specs + View Details */}
                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#777b86]">
                            {booth.airPressureBar || 4.0} Bar • {booth.curingTempC || 60}°C
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedBoothForView(booth)}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )
          ) : (
            /* SUB-VIEW 2: FLOOR PAINTERS & COATING TECHNICIANS */
            displayedPainters.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
                <div>Koi Painter current search/filter se match nahi hua.</div>
                {(searchQuery.trim() || activeFilterCount > 0) && (
                  <button
                    type="button"
                    onClick={clearCurrentSearchAndFilters}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                  >
                    Clear Search &amp; Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP VIEW (>=1024px): 4-Key Zero-Scroll List Table */}
                <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-[18%]">CODE / ID</th>
                        <th className="py-2.5 px-3 w-[29%]">PAINTER NAME</th>
                        <th className="py-2.5 px-2.5 w-[18%]">STATION / BOOTH</th>
                        <th className="py-2.5 px-2.5 w-[14%] text-right">WORKLOAD</th>
                        <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {displayedPainters.map(painter => {
                        const activeJobsCount = getPainterActiveJobCount(painter.name);
                        const isCapped = !canAssignPainter(painter.name);

                        return (
                          <tr key={painter.id} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs text-[#c09748]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="px-1.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-bold shrink-0">
                                  {painter.code}
                                </span>
                                <span className="truncate">{painter.id}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={`${painter.name} • ${painter.specialization || 'General Spray Coating'}`}>
                              {painter.name}
                            </td>
                            <td className="py-2.5 px-2.5 text-xs text-[#777b86] truncate" title={painter.boothNo || 'Dynamic'}>
                              {painter.boothNo || 'Dynamic'}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap">
                              <span className={isCapped ? 'text-amber-700' : 'text-[#8a6521]'}>
                                {activeJobsCount} / 2 Slots
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedPainterForView(painter)}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {displayedPainters.map(painter => {
                    const activeJobsCount = getPainterActiveJobCount(painter.name);
                    const isCapped = !canAssignPainter(painter.name);
                    const stats = getPainterPerformanceStats(painter.id);

                    return (
                      <div key={painter.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                        {/* Row 1: Code & ID + Status */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-mono text-[10px] font-bold shrink-0">
                              {painter.code}
                            </span>
                            <span className="font-mono font-bold text-xs text-[#c09748] truncate">
                              {painter.id}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[11px] text-[#8a6521] shrink-0">
                            {painter.status || 'Active'}
                          </span>
                        </div>

                        {/* Row 2: Painter Name + Station */}
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">
                            {painter.name}
                          </div>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0 truncate max-w-[42%]">
                            {painter.boothNo || 'Dynamic'}
                          </span>
                        </div>

                        {/* Row 3: Specialization + Workload */}
                        <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                          <span className="text-[#777b86] truncate">
                            {painter.specialization || 'General Spray Coating'}
                          </span>
                          <span className={`font-mono font-bold shrink-0 ${isCapped ? 'text-amber-700' : 'text-[#8a6521]'}`}>
                            {activeJobsCount} / 2 Slots
                          </span>
                        </div>

                        {/* Row 4: Pass Rate & Rating + View Details */}
                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#777b86]">
                            <span>Pass: <strong className="text-[#8a6521]">{stats.passRate}%</strong></span>
                            <span>•</span>
                            <Star className="w-3 h-3 text-[#c09748]" />
                            <strong className="text-[#17191c]">{stats.rating}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedPainterForView(painter)}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )
          )}
        </div>
      )}
      </div>

      {/* Modal 1: Log Shift Progress */}
      {showBatchModal && selectedJobCardForProgress && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-md w-full p-4 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[90vh] overflow-y-auto no-scrollbar">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <h3 className="text-base font-serif font-normal text-[#17191c]">
                  Log Floor Shift Batch Progress
                </h3>
                <p className="text-[11px] text-[#777b86]">
                  Job Card: <strong className="font-mono text-[#c09748]">{selectedJobCardForProgress.jobCardNo}</strong>
                </p>
              </div>
              <button 
                onClick={handleCloseBatchModal} 
                className="font-bold text-[#979799] hover:text-[#17191c] cursor-pointer text-base"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-1">
              <div className="flex justify-between">
                <span className="text-[#777b86]">Operator / Painter:</span>
                <strong className="text-[#17191c]">{selectedJobCardForProgress.assignedPainterName || selectedJobCardForProgress.painterName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777b86]">Color Shade:</span>
                <strong className="text-[#17191c]">{selectedJobCardForProgress.color}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777b86]">Today's Shift Quota:</span>
                <strong className="text-[#8a6521] font-mono">{selectedJobCardForProgress.dailyTargetQty || selectedJobCardForProgress.targetQty} pcs</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777b86]">Total PO Target Cap:</span>
                <strong className="text-[#17191c] font-mono">{selectedJobCardForProgress.targetQty} pcs</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777b86]">Currently Sprayed:</span>
                <strong className="text-[#17191c] font-mono">{selectedJobCardForProgress.sprayedQty} pcs</strong>
              </div>
            </div>

            <form onSubmit={handleProgressSubmit} className="space-y-3">
              <div>
                <label className="block text-[#777b86] font-medium mb-1">Additional Sprayed Pcs</label>
                <input
                  type="number"
                  value={addedSprayed}
                  onChange={e => setAddedSprayed(Math.max(0, Number(e.target.value)))}
                  className="w-full p-2.5 rounded-[16px] border border-[#ececec] font-serif text-lg font-normal text-[#17191c] focus:border-[#c09748] focus:outline-none"
                  min={0}
                  required
                />
              </div>

              <div>
                <label className="block text-[#777b86] font-medium mb-1">
                  <span>Permanent Scrap / Dead Loss (Pcs)</span>
                  <span className="text-[10px] text-gray-400 block font-normal">Factory rework is handled in-booth. Only record unrecoverable dead scrap.</span>
                </label>
                <input
                  type="number"
                  value={addedReject}
                  onChange={e => setAddedReject(Math.max(0, Number(e.target.value)))}
                  className="w-full p-2.5 rounded-[16px] border border-[#ececec] font-serif text-lg font-normal text-red-600 focus:border-red-400 focus:outline-none"
                  min={0}
                  required
                />
              </div>

              <div>
                <label className="block text-[#777b86] font-medium mb-1">
                  Defect Category (PK_Master Defect Library)
                </label>
                <select
                  value={selectedDefectCategory}
                  onChange={e => setSelectedDefectCategory(e.target.value)}
                  className="w-full p-2.5 rounded-[16px] border border-[#ececec] bg-white text-[#17191c] text-xs font-medium focus:border-[#c09748] focus:outline-none cursor-pointer"
                >
                  {defects.map(d => (
                    <option key={d.code} value={d.code}>
                      {d.code} - {d.name} ({d.severity})
                    </option>
                  ))}
                </select>
              </div>

              {/* Company Consumables Floor Usage Tracking */}
              <div className="p-3 bg-amber-50/50 border border-amber-200/80 rounded-[16px] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#8a6521]">
                    <Pipette className="w-3.5 h-3.5 text-[#c09748]" />
                    <span>Company Consumables Mixed & Consumed (Litres)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPaintConsumedInput(Number(((addedSprayed / 500) * 8).toFixed(1)));
                      setThinnerConsumedInput(Number(((addedSprayed / 500) * 3.2).toFixed(1)));
                      setHardenerConsumedInput(Number(((addedSprayed / 500) * 2.0).toFixed(1)));
                      setClearConsumedInput(Number(((addedSprayed / 200) * 1.0).toFixed(1)));
                    }}
                    className="text-[10px] font-semibold text-[#8a6521] hover:underline cursor-pointer"
                  >
                    Auto-Estimate ({addedSprayed} Pcs)
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">2K Basecoat (L)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={paintConsumedInput}
                      onChange={e => setPaintConsumedInput(Math.max(0, Number(e.target.value)))}
                      className="w-full p-2 rounded-[12px] border border-[#ececec] bg-white font-mono text-xs font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">PU Thinner (L)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={thinnerConsumedInput}
                      onChange={e => setThinnerConsumedInput(Math.max(0, Number(e.target.value)))}
                      className="w-full p-2 rounded-[12px] border border-[#ececec] bg-white font-mono text-xs font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">2K Hardener (L)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={hardenerConsumedInput}
                      onChange={e => setHardenerConsumedInput(Math.max(0, Number(e.target.value)))}
                      className="w-full p-2 rounded-[12px] border border-[#ececec] bg-white font-mono text-xs font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Clear Lacquer (L)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={clearConsumedInput}
                      onChange={e => setClearConsumedInput(Math.max(0, Number(e.target.value)))}
                      className="w-full p-2 rounded-[12px] border border-[#ececec] bg-white font-mono text-xs font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseBatchModal}
                  className="px-5 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer hover:bg-[#fafafb] transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-[#17191c] font-semibold shadow-xs cursor-pointer transition"
                >
                  Update Job Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Split Master Card Across 3 Dedicated Painters */}
      {showSplitModal && selectedMasterForSplit && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <h3 className="text-base font-serif font-normal text-[#17191c]">
                  Split Master Batch Across 3 Line Painters
                </h3>
                <p className="text-[11px] text-[#777b86]">
                  Master: <strong className="font-mono text-[#c09748]">{selectedMasterForSplit.jobCardNo}</strong> ({selectedMasterForSplit.targetQty} Pcs)
                </p>
              </div>
              <button 
                onClick={() => setShowSplitModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base"
              >
                ✕
              </button>
            </div>

            <p className="text-[#777b86] leading-relaxed">
              In accordance with PaintKing floor policy, every batch is split across 3 line painters for piece accountability, individual yield calculation, and rework traceability.
            </p>

            <form onSubmit={handleSplitSubmit} className="space-y-3.5">
              <div className="space-y-3 p-3.5 bg-[#fafafb] rounded-[18px] border border-[#ececec]">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#17191c] font-semibold">
                      Painter 1 Allocation (Pcs)
                    </label>
                    <select
                      value={p1Painter}
                      onChange={e => setP1Painter(e.target.value)}
                      className="text-xs p-1 rounded-[8px] border border-[#ececec] bg-white font-medium text-[#17191c]"
                    >
                      {availablePainters.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="number"
                    value={p1Qty}
                    onChange={e => setP1Qty(Number(e.target.value))}
                    min={0}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white font-mono font-bold text-sm text-[#17191c]"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#17191c] font-semibold">
                      Painter 2 Allocation (Pcs)
                    </label>
                    <select
                      value={p2Painter}
                      onChange={e => setP2Painter(e.target.value)}
                      className="text-xs p-1 rounded-[8px] border border-[#ececec] bg-white font-medium text-[#17191c]"
                    >
                      {availablePainters.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="number"
                    value={p2Qty}
                    onChange={e => setP2Qty(Number(e.target.value))}
                    min={0}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white font-mono font-bold text-sm text-[#17191c]"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#17191c] font-semibold">
                      Painter 3 Allocation (Pcs)
                    </label>
                    <select
                      value={p3Painter}
                      onChange={e => setP3Painter(e.target.value)}
                      className="text-xs p-1 rounded-[8px] border border-[#ececec] bg-white font-medium text-[#17191c]"
                    >
                      {availablePainters.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="number"
                    value={p3Qty}
                    onChange={e => setP3Qty(Number(e.target.value))}
                    min={0}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white font-mono font-bold text-sm text-[#17191c]"
                    required
                  />
                </div>
              </div>

              <div className="p-3 rounded-[12px] bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-between text-xs">
                <span className="text-[#8a6521] font-semibold">Total Split vs Target Cap:</span>
                <span className={`font-mono font-bold ${
                  (Number(p1Qty) + Number(p2Qty) + Number(p3Qty)) === selectedMasterForSplit.targetQty
                    ? 'text-emerald-800'
                    : 'text-red-700'
                }`}>
                  {Number(p1Qty) + Number(p2Qty) + Number(p3Qty)} / {selectedMasterForSplit.targetQty} Pcs
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSplitModal(false)}
                  className="px-5 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-[#17191c] font-bold shadow-xs cursor-pointer transition"
                >
                  Generate 3 Painter Job Cards
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Route Rejection to Dedicated Rework Child Card */}
      {showReworkModal && selectedCardForRework && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <h3 className="text-base font-serif font-normal text-[#17191c]">
                  Route Parts to Rework & Salvage Hub
                </h3>
                <p className="text-[11px] text-[#777b86]">
                  Source: <strong className="font-mono text-[#c09748]">{selectedCardForRework.jobCardNo}</strong>
                </p>
              </div>
              <button 
                onClick={() => setShowReworkModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base"
              >
                ✕
              </button>
            </div>

            <p className="text-[#777b86] leading-relaxed">
              At PaintKing, rejected parts are not scrapped prematurely. Flagged pieces enter a dedicated Rework Child Card for de-nibbing, touch-up sanding, re-spraying, and re-baking to salvage yield.
            </p>

            <form onSubmit={handleReworkSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Rework Quantity (Pcs)</label>
                <input
                  type="number"
                  value={reworkQty}
                  onChange={e => setReworkQty(Math.max(1, Number(e.target.value)))}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white font-mono font-bold text-sm text-[#17191c]"
                  min={1}
                  required
                />
              </div>

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Defect Classification</label>
                <select
                  value={reworkDefect}
                  onChange={e => setReworkDefect(e.target.value as DefectCategory)}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium cursor-pointer"
                >
                  <option value="dust_nibs">Dust Nibs (Surface Dust / Particles)</option>
                  <option value="paint_run">Paint Run / Sagging</option>
                  <option value="orange_peel">Orange Peel Texture</option>
                  <option value="pinholes">Pinholes / Micro-bubbles</option>
                  <option value="color_mismatch">Color Tone / Shade Mismatch</option>
                  <option value="adhesion_failure">Adhesion Flaking / Peeling</option>
                  <option value="scratches">Transit / Handling Scratches</option>
                </select>
              </div>

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Rework SOP Instructions</label>
                <textarea
                  value={reworkInstruction}
                  onChange={e => setReworkInstruction(e.target.value)}
                  rows={3}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs leading-relaxed"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowReworkModal(false)}
                  className="px-5 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-xs cursor-pointer transition"
                >
                  Create Rework Child Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Create / View Full Excel Job Card (Doc No: 001) */}
      {showJobCardModal && (
        <JobCardModal
          isOpen={showJobCardModal}
          onClose={() => {
            setShowJobCardModal(false);
            setSelectedJobCardForView(null);
          }}
          initialData={selectedJobCardForView || undefined}
        />
      )}

      {/* Modal 5: Raise Material Requisition (MRN) to Store */}
      {showRequisitionModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[90vh] overflow-y-auto no-scrollbar animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono uppercase tracking-widest font-bold">
                  PK-PRD-MRN-001 • DEMAND NOTE
                </span>
                <h3 className="text-base sm:text-lg font-serif font-normal text-[#17191c] mt-1">
                  Demand Raw Material from Stores (MRN)
                </h3>
              </div>
              <button 
                onClick={() => setShowRequisitionModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-[#777b86] leading-relaxed">
              Shop floor production ke liye raw substrate components ya paint batches demand karein. Store Manager is request ke against official MIN slip issue karega. Material physical receive hone ke baad floor par Job Card generate hoga.
            </p>

            <form onSubmit={handleRequisitionSubmit} className="space-y-3.5">
              {/* Target Line / Booth Selection */}
              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Target Painting Line / Spray Booth</label>
                <select
                  value={targetLineForReq}
                  onChange={e => setTargetLineForReq(e.target.value)}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-semibold text-[#17191c] cursor-pointer"
                >
                  {paintingBooths.map(booth => (
                    <option key={booth.id} value={booth.name}>
                      {booth.name} ({booth.type}) {booth.status !== 'Active' ? `[${booth.status}]` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Allocation Mode: New Batch vs Existing Job Card */}
              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Demand Purpose / Allocation Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReqAllocationMode('new_batch');
                      setReqJobCardNo('Pending Job Card Creation');
                    }}
                    className={`p-2.5 rounded-[12px] text-xs font-semibold border text-left cursor-pointer transition ${
                      reqAllocationMode === 'new_batch'
                        ? 'border-[#c09748] bg-[#faf7ed] text-[#8a6521]'
                        : 'border-[#ececec] bg-white text-[#777b86]'
                    }`}
                  >
                    <div className="font-bold">★ New Planned Batch</div>
                    <div className="text-[10px] text-[#777b86] font-normal mt-0.5">
                      Demand raw stock; Job Card post-receipt
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReqAllocationMode('existing_jc');
                      if (jobCards.length > 0) handleSelectJobCardInModal(jobCards[0].jobCardNo);
                    }}
                    className={`p-2.5 rounded-[12px] text-xs font-semibold border text-left cursor-pointer transition ${
                      reqAllocationMode === 'existing_jc'
                        ? 'border-[#c09748] bg-[#faf7ed] text-[#8a6521]'
                        : 'border-[#ececec] bg-white text-[#777b86]'
                    }`}
                  >
                    <div className="font-bold">Existing Job Card</div>
                    <div className="text-[10px] text-[#777b86] font-normal mt-0.5">
                      Top-up stock for running Job Card
                    </div>
                  </button>
                </div>
              </div>

              {reqAllocationMode === 'existing_jc' ? (
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Select Target Job Card</label>
                  <select
                    value={reqJobCardNo}
                    onChange={e => handleSelectJobCardInModal(e.target.value)}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium cursor-pointer"
                    required
                  >
                    {jobCards.map(j => (
                      <option key={j.jobCardNo} value={j.jobCardNo}>
                        {j.jobCardNo} • {j.customer} ({j.partCode}) - Target: {j.targetQty} Pcs
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Pick from Available Store Stock (Optional Shortcut)</label>
                  <select
                    onChange={e => {
                      if (!e.target.value) return;
                      const selected = storeStockList.find(s => s.grnNo === e.target.value);
                      if (selected) {
                        setReqCustomer(selected.customer);
                        setReqPartCode(selected.partCode);
                        setReqPartDesc(selected.partDesc);
                        setReqWoNo(selected.challanNo || 'WO-PLANNED');
                        setReqQty(selected.balanceAvailable > 0 ? Math.min(selected.balanceAvailable, 500) : 100);
                        setReqUom(selected.uom);
                      }
                    }}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-[#fafafb] text-xs font-medium cursor-pointer text-[#17191c]"
                  >
                    <option value="">-- Choose from available store inward stock --</option>
                    {storeStockList.filter(s => s.balanceAvailable > 0).map(s => (
                      <option key={s.grnNo} value={s.grnNo}>
                        {s.customer} • {s.partDesc} ({s.partCode}) — {s.balanceAvailable} {s.uom} available
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Customer</label>
                  <input
                    type="text"
                    value={reqCustomer}
                    onChange={e => setReqCustomer(e.target.value)}
                    readOnly={reqAllocationMode === 'existing_jc'}
                    className={`w-full p-2.5 rounded-[12px] border border-[#ececec] text-xs font-semibold text-[#17191c] ${
                      reqAllocationMode === 'existing_jc' ? 'bg-gray-50' : 'bg-white'
                    }`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Work Order (W.No / Challan)</label>
                  <input
                    type="text"
                    value={reqWoNo}
                    onChange={e => setReqWoNo(e.target.value)}
                    readOnly={reqAllocationMode === 'existing_jc'}
                    className={`w-full p-2.5 rounded-[12px] border border-[#ececec] font-mono text-xs text-[#17191c] ${
                      reqAllocationMode === 'existing_jc' ? 'bg-gray-50' : 'bg-white'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Part Code</label>
                  <input
                    type="text"
                    value={reqPartCode}
                    onChange={e => setReqPartCode(e.target.value)}
                    readOnly={reqAllocationMode === 'existing_jc'}
                    className={`w-full p-2.5 rounded-[12px] border border-[#ececec] font-mono font-bold text-xs text-[#8a6521] ${
                      reqAllocationMode === 'existing_jc' ? 'bg-gray-50' : 'bg-white'
                    }`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Color / Finish Shade</label>
                  <input
                    type="text"
                    value={reqColor}
                    onChange={e => setReqColor(e.target.value)}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs text-[#17191c]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Material / Component Description</label>
                <input
                  type="text"
                  value={reqPartDesc}
                  onChange={e => setReqPartDesc(e.target.value)}
                  readOnly={reqAllocationMode === 'existing_jc'}
                  className={`w-full p-2.5 rounded-[12px] border border-[#ececec] text-xs font-medium text-[#17191c] ${
                    reqAllocationMode === 'existing_jc' ? 'bg-gray-50' : 'bg-white'
                  }`}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Requested Quantity</label>
                  <input
                    type="number"
                    value={reqQty}
                    onChange={e => setReqQty(Math.max(1, Number(e.target.value)))}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white font-mono font-bold text-sm text-[#17191c]"
                    min={1}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Unit of Measure (UOM)</label>
                  <select
                    value={reqUom}
                    onChange={e => setReqUom(e.target.value)}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium cursor-pointer"
                  >
                    <option value="Pcs">Pcs (Molded Substrates)</option>
                    <option value="Litres">Litres (Basecoat/Clear)</option>
                    <option value="Kg">Kg (Raw Thermoplastic Granules)</option>
                    <option value="Drums">Drums / Barrels</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Urgency Level</label>
                  <select
                    value={reqUrgency}
                    onChange={e => setReqUrgency(e.target.value as any)}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium cursor-pointer"
                  >
                    <option value="Normal">Normal Production Run</option>
                    <option value="High (Line Stoppage Risk)">High (Line Stoppage Risk)</option>
                    <option value="Urgent Batch Run">Urgent Batch Run</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#17191c] font-semibold mb-1">Requested By (Supervisor)</label>
                  <input
                    type="text"
                    value={reqRequestedBy}
                    onChange={e => setReqRequestedBy(e.target.value)}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium text-[#17191c]"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowRequisitionModal(false)}
                  className="px-5 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#17191c] hover:bg-black text-[#c09748] font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Submit Demands to Store</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Store Material Requisition (MRN) Details Popup — Universal PK-OS Modal */}
      {selectedReqForView && (() => {
        const req = selectedReqForView;
        const isDispatched = req.status === 'Dispatched by Store';
        const isDiscrepant = req.status === 'Discrepancy Flagged';
        const isReceived = req.status === 'Received by Production';

        const statusBadge = isDiscrepant
          ? { label: req.status, tone: 'rose' as const }
          : isReceived
            ? { label: req.status, tone: 'gold' as const }
            : isDispatched
              ? { label: req.status, tone: 'neutral' as const }
              : { label: req.status, tone: 'amber' as const };

        const mergedLines: Array<{
          itemName: string;
          rawCategory: RequisitionLineItem['category'];
          partCode: string;
          requestedQty: number;
          issuedQty: number;
          uom: string;
        }> = [];
        (req.requisitionLines || []).forEach((l: RequisitionLineItem) => {
          if (l.category === 'COMPANY_CONSUMABLE') {
            const existing = mergedLines.find(
              x =>
                x.rawCategory === 'COMPANY_CONSUMABLE' &&
                x.itemName.trim().toLowerCase() === String(l.itemName || '').trim().toLowerCase() &&
                x.uom === l.uom
            );
            if (existing) {
              existing.requestedQty = Number((existing.requestedQty + Number(l.requestedQty || 0)).toFixed(2));
              existing.issuedQty = Number((existing.issuedQty + Number(l.issuedQty || 0)).toFixed(2));
              return;
            }
          }
          mergedLines.push({
            itemName: l.itemName,
            rawCategory: l.category,
            partCode: (l.partCode || l.itemCode || '').trim(),
            requestedQty: Number(l.requestedQty || 0),
            issuedQty: Number(l.issuedQty || 0),
            uom: l.uom || req.uom
          });
        });

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
          { key: 'item', label: 'MATERIAL DESCRIPTION', align: 'left' },
          { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-32', mono: true },
          { key: 'req', label: 'DEMANDED', align: 'right', widthClass: 'w-24', mono: true },
          { key: 'iss', label: 'ISSUED', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];

        const rows: RecordDetailTableRow[] =
          mergedLines.length > 0
            ? mergedLines.map((line, i) => ({
                id: String(i + 1),
                cells: {
                  sr: i + 1,
                  item: line.itemName,
                  code: line.partCode || '-',
                  req: line.requestedQty.toLocaleString('en-IN'),
                  iss: line.issuedQty.toLocaleString('en-IN'),
                  unit: line.uom
                },
                mobileTitle: line.itemName,
                mobileSubcode: line.partCode || (line.rawCategory === 'COMPANY_CONSUMABLE' ? 'Company Consumable' : 'Party Substrate'),
                mobileQty: `Req: ${line.requestedQty.toLocaleString('en-IN')} ${line.uom}`,
                mobileSubQty: `Issued: ${line.issuedQty.toLocaleString('en-IN')} ${line.uom}`
              }))
            : [
                {
                  id: '1',
                  cells: {
                    sr: 1,
                    item: req.partDescription || 'Coating Line Material',
                    code: req.partCode || '-',
                    req: Number(req.requestedQty || 0).toLocaleString('en-IN'),
                    iss: Number(req.issuedQty || 0).toLocaleString('en-IN'),
                    unit: req.uom
                  },
                  mobileTitle: req.partDescription || 'Coating Line Material',
                  mobileSubcode: req.partCode || 'Coating Line Material',
                  mobileQty: `Req: ${Number(req.requestedQty || 0).toLocaleString('en-IN')} ${req.uom}`,
                  mobileSubQty: `Issued: ${Number(req.issuedQty || 0).toLocaleString('en-IN')} ${req.uom}`
                }
              ];

        const footerSummaryRows: RecordDetailFooterRow[] = [
          {
            label: 'Total Demanded Quantity',
            qty: Number(req.requestedQty || 0).toLocaleString('en-IN'),
            unit: req.uom,
            highlighted: true
          },
          ...(req.receivedQty !== undefined
            ? [
                {
                  label: 'Physical Floor Received',
                  qty: Number(req.receivedQty).toLocaleString('en-IN'),
                  unit: req.uom
                }
              ]
            : [])
        ];

        const groupedPainters =
          req.painterDemands && req.painterDemands.length > 0
            ? groupPainterDemandsByPainter(req.painterDemands)
            : [];

        const shortPriority = req.urgency?.includes('High')
          ? 'High'
          : req.urgency?.includes('Urgent')
            ? 'Urgent'
            : 'Normal';
        const priorityTone = req.urgency?.includes('High')
          ? ('rose' as const)
          : req.urgency?.includes('Urgent')
            ? ('amber' as const)
            : ('default' as const);

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedReqForView(null)}
            title="Store Material Demand (MRN)"
            refNo={req.mrnNo}
            statusBadge={statusBadge}
            badges={[
              { label: req.woNo ? `WO: ${req.woNo}` : req.jobCardNo, tone: 'neutral' },
              { label: `${req.plant} Unit`, tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Job Card No.', value: req.jobCardNo, mono: true, tone: 'gold' },
              { label: 'Store MIN Slip', value: req.issuedSlipNo || 'Pending Issue', mono: true, tone: req.issuedSlipNo ? 'default' : 'amber' },
              { label: 'Demand Date', value: formatDateDDMMYYYY(req.date), mono: true },
              { label: 'Demand Time', value: req.time || '-', mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: req.customer },
              { label: 'Priority / Shift', value: `${shortPriority} • ${req.requiredShift || 'Day'}`, tone: priorityTone },
              { label: 'Source GRNs', value: req.sourceGrnNo || 'Direct Stock', mono: Boolean(req.sourceGrnNo) }
            ]}
            tableTitle={`Demanded Materials (${rows.length})`}
            tableTotalLabel={`${rows.length} Item${rows.length === 1 ? '' : 's'}`}
            columns={columns}
            rows={rows}
            footerSummaryRows={footerSummaryRows}
            signoffs={[
              { label: 'Raised By (Production)', value: req.requestedBy || 'Production' },
              ...(req.storeInchargeName ? [{ label: 'Issued By (Store)', value: req.storeInchargeName }] : []),
              ...(req.receivedBy ? [{ label: 'Received By (Floor)', value: req.receivedBy }] : [])
            ]}
            remarks={req.productionRemarks}
            remarksLabel="Floor Notes & Remarks"
            actions={[
              ...(isDispatched
                ? [
                    {
                      label: 'Accept Floor Custody',
                      icon: <PackageCheck className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        setSelectedReqForView(null);
                        handleOpenAcceptModal(req);
                      }
                    }
                  ]
                : []),
              ...(currentUser.role === 'SUPER_ADMIN' && req.mrnNo
                ? [
                    {
                      label: 'Delete MRN',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'MRN',
                          key: req.mrnNo,
                          entityLabel: 'Material Requisition (MRN)',
                          title: `Delete MRN ${req.mrnNo}`,
                          cascadeItems: ['MRN Demand', 'Linked Store MIN Slip & Batch Deduction'],
                          onAfterDelete: () => setSelectedReqForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            {(groupedPainters.length > 0 || isReceived || req.status === 'Pending Store Issue') && (
              <div className="space-y-3">
                {groupedPainters.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                      Painter-Wise Allocation ({groupedPainters.length} Painter{groupedPainters.length > 1 ? 's' : ''})
                    </span>
                    <div className="border border-[#ececec] rounded-[16px] divide-y divide-[#ececec] bg-[#fafafb]">
                      {groupedPainters.map(gp => (
                        <div key={gp.painterKey} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-[#17191c]">
                            <strong>{gp.painterName}</strong>
                            <span className="text-[#777b86] font-mono ml-1.5">({gp.boothLabel})</span>
                            {gp.partyBreakdownLabel && (
                              <span className="text-[#777b86] ml-2">
                                • <strong className="text-[#8a6521]">{gp.partyBreakdownLabel}</strong>
                              </span>
                            )}
                          </div>
                          {gp.companyMaterials.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {gp.companyMaterials.map((cm, cmi) => (
                                <span key={cmi} className="px-2 py-0.5 rounded-full bg-white border border-[#dcdfe4] text-[10px] font-mono text-[#17191c]">
                                  {cm.materialName}: <strong className="text-[#8a6521]">{cm.qty} {cm.uom}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isReceived && (
                  <div className="p-3 rounded-[14px] bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
                    <span>
                      Floor custody accepted by <strong>{req.receivedBy}</strong> ({req.receivedQty} {req.uom} active in Job Card WIP).
                    </span>
                  </div>
                )}

                {req.status === 'Pending Store Issue' && (
                  <div className="p-3 rounded-[14px] bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      Requisition is pending at Central Store. Storekeeper will pick and dispatch material with a MIN slip.
                    </span>
                  </div>
                )}
              </div>
            )}
          </RecordDetailsModal>
        );
      })()}

      {/* Modal 6: Floor Custody Verification & Acceptance Handshake */}
      {showAcceptModal && selectedReqForAccept && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[90vh] overflow-y-auto no-scrollbar animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono uppercase tracking-widest font-bold">
                  PK-CUSTODY-VERIFY • FLOOR INWARD
                </span>
                <h3 className="text-base sm:text-lg font-serif font-normal text-[#17191c] mt-1">
                  Floor Custody Acceptance & Handshake
                </h3>
              </div>
              <button 
                onClick={() => setShowAcceptModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-[#777b86] leading-relaxed">
              Store se aane wale material trolley ko physically count karein. Agar physical count aur Store MIN slip count me farak hai toh discrepancy record karein.
            </p>

            {/* Store Issue Metadata Card */}
            <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#777b86]">Demanded Requisition:</span>
                <strong className="font-mono text-[#c09748]">{selectedReqForAccept.mrnNo}</strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#777b86]">Store MIN Issue Slip:</span>
                <strong className="font-mono text-blue-700">{selectedReqForAccept.issuedSlipNo || 'MIN-DIRECT'}</strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#777b86]">Target Job Card:</span>
                <strong className="font-mono text-[#17191c]">{selectedReqForAccept.jobCardNo} ({selectedReqForAccept.customer})</strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#777b86]">Store Dispatched Qty:</span>
                <strong className="font-mono text-sm text-[#8a6521]">
                  {selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty} {selectedReqForAccept.uom}
                </strong>
              </div>
            </div>

            <form onSubmit={handleAcceptSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[#17191c] font-semibold mb-1">
                  Physical Count Verified on Floor ({selectedReqForAccept.uom})
                </label>
                <input
                  type="number"
                  value={actualReceivedCount}
                  onChange={e => setActualReceivedCount(Math.max(0, Number(e.target.value)))}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white font-mono font-bold text-base text-[#17191c]"
                  min={0}
                  required
                />
                {(selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty) !== actualReceivedCount && (
                  <div className="mt-1.5 p-2 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      Count Discrepancy Detected: {(selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty) - actualReceivedCount > 0
                        ? `${(selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty) - actualReceivedCount} Pieces Shortage from Store`
                        : `${actualReceivedCount - (selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty)} Pieces Excess counted`}
                    </span>
                  </div>
                )}
              </div>

              {(selectedReqForAccept.issuedQty || selectedReqForAccept.requestedQty) !== actualReceivedCount && (
                <div>
                  <label className="block text-rose-800 font-semibold mb-1">Discrepancy Reason</label>
                  <select
                    value={discrepancyReasonChoice}
                    onChange={e => setDiscrepancyReasonChoice(e.target.value as any)}
                    className="w-full p-2.5 rounded-[12px] border border-rose-300 bg-rose-50/50 text-xs font-medium cursor-pointer"
                  >
                    <option value="Count Shortage from Store">Count Shortage from Store</option>
                    <option value="Damaged in Trolley Transit">Damaged in Trolley Transit</option>
                    <option value="Wrong Shade / Drum">Wrong Shade / Drum</option>
                    <option value="Packaging Tear">Packaging Tear</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Receiving Supervisor / Custodian Name</label>
                <input
                  type="text"
                  value={acceptingPerson}
                  onChange={e => setAcceptingPerson(e.target.value)}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium text-[#17191c]"
                  required
                />
              </div>

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Custody Notes / Trolley Remarks</label>
                <textarea
                  value={acceptRemarks}
                  onChange={e => setAcceptRemarks(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs leading-relaxed"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAcceptModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs cursor-pointer transition flex items-center justify-center gap-1.5"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>Acknowledge Custody</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 8: Inter-Stage Floor Verification & Handshake */}
      {showStageReceiptModal && selectedJcForStageReceipt && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-md w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono uppercase tracking-widest font-bold">
                  STAGE HANDSHAKE & VERIFICATION
                </span>
                <h3 className="text-base font-serif font-normal text-[#17191c] mt-1">
                  {targetStageKey === 'first' ? 'Stage 1: Base Coat Inward' : targetStageKey === 'second' ? 'Stage 2: Dipping / UV Inward' : 'Stage 3: Clear Lacquer / Top Coat'}
                </h3>
              </div>
              <button 
                onClick={() => setShowStageReceiptModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#777b86]">Job Card:</span>
                <span className="font-mono font-bold text-[#c09748]">{selectedJcForStageReceipt.jobCardNo}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-[#777b86]">Part & Client:</span>
                <span className="font-semibold text-[#17191c]">{selectedJcForStageReceipt.partDescription} ({selectedJcForStageReceipt.customer})</span>
              </div>
              <div className="flex justify-between text-xs pt-1 border-t border-[#ececec]">
                <span className="text-[#777b86]">Prior Stage Expected Pieces:</span>
                <span className="font-mono font-bold text-sm text-[#17191c]">{stageExpectedCount} Pcs</span>
              </div>
            </div>

            <form onSubmit={handleStageReceiptSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[#17191c] font-semibold mb-1">
                  Physical Verified Count (Pcs)
                </label>
                <input
                  type="number"
                  value={stageVerifiedCount}
                  onChange={e => setStageVerifiedCount(Number(e.target.value))}
                  min={0}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-base font-mono font-bold text-[#17191c]"
                  required
                />
                {stageVerifiedCount !== stageExpectedCount && (
                  <div className="mt-1.5 p-2 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      Count Variance: {stageExpectedCount - stageVerifiedCount > 0 
                        ? `-${stageExpectedCount - stageVerifiedCount} Pcs Shortage from previous stage` 
                        : `+${stageVerifiedCount - stageExpectedCount} Pcs Excess`}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Receiving Operator / In-Charge</label>
                <input
                  type="text"
                  value={stageReceiptOperator}
                  onChange={e => setStageReceiptOperator(e.target.value)}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-medium text-[#17191c]"
                  required
                />
              </div>

              <div>
                <label className="block text-[#17191c] font-semibold mb-1">Floor Handshake Remarks / Condition</label>
                <textarea
                  value={stageHandshakeNotes}
                  onChange={e => setStageHandshakeNotes(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs leading-relaxed"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowStageReceiptModal(false)}
                  className="px-5 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-[#17191c] font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verify & Accept ({stageVerifiedCount} Pcs)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 7A: Painting Booth Fleet Configuration Modal */}
      <BoothConfigModal
        isOpen={showBoothModal}
        onClose={() => {
          setShowBoothModal(false);
          setEditingBooth(null);
        }}
        editingBooth={editingBooth}
        onSave={(data) => {
          addPaintingBooth(data);
          setToastMessage(`✓ Added ${data.name} to spray booth fleet!`);
          setTimeout(() => setToastMessage(null), 3500);
        }}
        onUpdate={(id, updates) => {
          updatePaintingBooth(id, updates);
          setToastMessage(`✓ Updated booth specifications`);
          setTimeout(() => setToastMessage(null), 3500);
        }}
      />

      {/* Modal 7B: Painter / Operator Fleet Configuration Modal */}
      <PainterConfigModal
        isOpen={showPainterModal}
        onClose={() => {
          setShowPainterModal(false);
          setEditingPainter(null);
        }}
        editingPainter={editingPainter}
        availableBooths={filteredBooths}
        currentPlant={activePlant}
        onSave={(data) => {
          addPainter(data);
          setToastMessage(`✓ Added painter ${data.name} to technician fleet!`);
          setTimeout(() => setToastMessage(null), 3500);
        }}
        onUpdate={(id, updates) => {
          updatePainter(id, updates);
          setToastMessage(`✓ Updated painter ${updates.name || ''} profile`);
          setTimeout(() => setToastMessage(null), 3500);
        }}
      />

      {/* ====================================================================== */}
      {/* MODAL 8: PAINTER FLOOR ASSIGNMENT WITH MAX-2 GUARDRAIL                 */}
      {/* ====================================================================== */}
      {showAssignPainterModal && selectedJcForAssign && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono uppercase tracking-widest font-bold">
                  FLOOR WORKLOAD GOVERNANCE • MAX 2 JOBS
                </span>
                <h3 className="text-base sm:text-lg font-serif font-normal text-[#17191c] mt-1">
                  Assign Job Card to Floor Painter
                </h3>
              </div>
              <button
                onClick={() => setShowAssignPainterModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base font-bold"
              >
                ✕
              </button>
            </div>

            {/* Selected Job Card details */}
            <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-1.5 font-mono">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#17191c]">{selectedJcForAssign.jobCardNo}</span>
                <span className="text-[#8a6521] font-bold">{selectedJcForAssign.targetQty} Pcs Target</span>
              </div>
              <div className="text-xs text-[#777b86] font-sans">
                {selectedJcForAssign.customer} • {selectedJcForAssign.partDescription} ({selectedJcForAssign.partCode})
              </div>
            </div>

            {assignPainterError && (
              <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{assignPainterError}</span>
              </div>
            )}

            <form onSubmit={handleAssignPainterSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#17191c] mb-1.5">
                  Select Target Floor Painter (Showing Live Workload):
                </label>
                <div className="space-y-2">
                  {filteredPainters.map(painter => {
                    const activeCount = getPainterActiveJobCount(painter.name);
                    const isAvailable = canAssignPainter(painter.name);
                    const isSelected = selectedPainterToAssign === painter.name;

                    return (
                      <div
                        key={painter.id}
                        onClick={() => {
                          if (isAvailable) {
                            setSelectedPainterToAssign(painter.name);
                            setAssignPainterError(null);
                          }
                        }}
                        className={`p-3 rounded-[16px] border transition flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-[#c09748] bg-[#faf7ed] ring-2 ring-[#c09748]/30 cursor-pointer'
                            : isAvailable
                              ? 'border-[#ececec] bg-white hover:border-[#c09748]/60 cursor-pointer'
                              : 'border-dashed border-gray-200 bg-gray-50 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="radio"
                            name="painter_selection"
                            checked={isSelected}
                            disabled={!isAvailable}
                            onChange={() => {
                              setSelectedPainterToAssign(painter.name);
                              setAssignPainterError(null);
                            }}
                            className="text-[#c09748] focus:ring-[#c09748]"
                          />
                          <div>
                            <div className="font-bold text-xs text-[#17191c]">{painter.name}</div>
                            <div className="text-[10px] text-[#777b86]">{painter.boothNumber} • {painter.specialization}</div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            activeCount === 0
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : activeCount === 1
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}>
                            {activeCount}/2 Active
                          </span>
                          <div className="text-[9px] text-[#777b86] mt-0.5">
                            {isAvailable ? 'Available for job' : '⚠️ CAP REACHED'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAssignPainterModal(false)}
                  className="px-5 py-2.5 rounded-full border border-[#ececec] bg-white text-[#777b86] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canAssignPainter(selectedPainterToAssign)}
                  className={`px-6 py-2.5 rounded-full font-bold shadow-xs transition flex items-center gap-1.5 ${
                    canAssignPainter(selectedPainterToAssign)
                      ? 'bg-[#c09748] hover:bg-[#a97e35] text-[#17191c] cursor-pointer'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  <Paintbrush className="w-4 h-4" />
                  <span>Assign to {selectedPainterToAssign ? selectedPainterToAssign.split(' ')[0] : 'Painter'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 9: PM FLOOR VERIFICATION & REWORK DESK MODAL                    */}
      {/* ====================================================================== */}
      {showVerificationModal && selectedJcForVerification && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-mono uppercase tracking-widest font-bold">
                  PM VERIFICATION GATEWAY
                </span>
                <h3 className="text-base sm:text-lg font-serif font-normal text-[#17191c] mt-1">
                  Verify & Accept Finished Job Card
                </h3>
              </div>
              <button
                onClick={() => setShowVerificationModal(false)}
                className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2">
              <div className="flex items-center justify-between font-mono">
                <span className="font-bold text-sm text-[#17191c]">{selectedJcForVerification.jobCardNo}</span>
                <span className="text-emerald-700 font-bold">Sprayed: {selectedJcForVerification.sprayedQty || selectedJcForVerification.targetQty} Pcs</span>
              </div>
              <div className="text-xs text-[#777b86]">
                {selectedJcForVerification.customer} • {selectedJcForVerification.partDescription}
              </div>
              <div className="text-xs text-[#17191c] font-semibold flex items-center gap-1.5 pt-1">
                <Paintbrush className="w-3.5 h-3.5 text-[#c09748]" />
                <span>Finished by: {selectedJcForVerification.assignedPainterName || selectedJcForVerification.painterName}</span>
              </div>
              {selectedJcForVerification.painterNotes && (
                <div className="text-[11px] text-[#777b86] italic bg-white p-2 rounded-lg border border-[#ececec]">
                  "{selectedJcForVerification.painterNotes}"
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#17191c] mb-1">PM Inspection Verification Remarks</label>
                <input
                  type="text"
                  value={verificationRemarksInput}
                  onChange={e => setVerificationRemarksInput(e.target.value)}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs text-[#17191c]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleDirectRequestRework(selectedJcForVerification)}
                  className="py-2.5 px-4 rounded-full border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs cursor-pointer transition text-center"
                >
                  🔄 Request Floor Rework
                </button>
                <button
                  type="button"
                  onClick={() => handleDirectVerifyAccept(selectedJcForVerification)}
                  className="py-2.5 px-4 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer transition shadow-xs flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>✓ Accept & Complete</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 10: PAINTER SLA & ON-TIME PERFORMANCE BREAKDOWN MODAL           */}
      {/* ====================================================================== */}
      {selectedPainterForSlaModal && (() => {
        const painter = selectedPainterForSlaModal;
        const stats = getPainterPerformanceStats(painter.name);
        const painterJobCards = jobCards.filter(
          j => (j.assignedPainterId === painter.id || j.assignedPainterName?.toLowerCase().includes(painter.name.toLowerCase().split(' ')[0]) || j.painterName?.toLowerCase().includes(painter.name.toLowerCase().split(' ')[0]))
        );

        return (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-[24px] max-w-3xl w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
              <div className="flex justify-between items-start pb-3 border-b border-[#ececec]">
                <div className="flex items-center gap-3">
                  <img
                    src={painter.avatar}
                    alt={painter.name}
                    className="w-12 h-12 rounded-full object-cover border-2 border-[#c09748]"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase">
                        {painter.code} • {painter.boothNo}
                      </span>
                      {stats.hasDelayedJobs ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-900 text-[10px] font-bold">
                          ⚠️ Profile Marked: Delayed Jobs
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-bold">
                          ⭐ 100% On-Time Record
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-serif font-normal text-[#17191c] mt-0.5">
                      {painter.name} — SLA Performance Desk
                    </h3>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedPainterForSlaModal(null)}
                  className="text-[#979799] hover:text-[#17191c] cursor-pointer text-base font-bold p-1"
                >
                  ✕
                </button>
              </div>

              {/* Performance Score Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] text-[#777b86] uppercase font-bold block">Total Assigned</span>
                  <strong className="font-mono text-base text-[#17191c]">{stats.totalAssigned} Jobs</strong>
                </div>
                <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] text-[#777b86] uppercase font-bold block">Active on Floor</span>
                  <strong className="font-mono text-base text-blue-700">{stats.activeJobs} Jobs ({stats.activeSlotsOccupied}/2 Slots)</strong>
                </div>
                <div className="p-3 rounded-[16px] bg-emerald-50/60 border border-emerald-200">
                  <span className="text-[10px] text-emerald-800 uppercase font-bold block">Time Se Kiye (On-Time)</span>
                  <strong className="font-mono text-base text-emerald-800">{stats.onTimeJobs} Jobs ✓</strong>
                </div>
                <div className={`p-3 rounded-[16px] border ${stats.delayedJobs > 0 ? 'bg-rose-50 border-rose-300' : 'bg-[#fafafb] border-[#ececec]'}`}>
                  <span className={`text-[10px] uppercase font-bold block ${stats.delayedJobs > 0 ? 'text-rose-800' : 'text-[#777b86]'}`}>
                    Time Se Nahi Hua (Delayed)
                  </span>
                  <strong className={`font-mono text-base ${stats.delayedJobs > 0 ? 'text-rose-700' : 'text-gray-400'}`}>
                    {stats.delayedJobs} Jobs ⚠️
                  </strong>
                </div>
              </div>

              {/* Individual Assigned Jobs Audit List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#17191c] uppercase tracking-wider font-mono">
                  Assigned Job Cards & SLA Audit Trail ({painterJobCards.length})
                </h4>

                {painterJobCards.length === 0 ? (
                  <div className="p-6 text-center text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec]">
                    No job cards assigned to this painter yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                    {painterJobCards.map(jc => {
                      const isClosed = jc.status === 'Completed' || jc.status === 'Verified & Accepted' || jc.status === 'Target Met';
                      const isBreached = jc.isSlaBreached || (!isClosed && jc.slaDeadline && new Date() > new Date(jc.slaDeadline));

                      return (
                        <div
                          key={jc.jobCardNo}
                          className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-md text-[11px]">
                                {jc.jobCardNo}
                              </span>
                              <span className="font-semibold text-[#17191c]">{jc.partDescription}</span>
                              <span className="text-[11px] text-[#777b86]">({jc.customer})</span>
                            </div>
                            <div className="text-[11px] text-[#777b86] flex flex-wrap items-center gap-3 font-mono">
                              <span>Target: <strong>{jc.targetQty} pcs</strong></span>
                              <span>Target SLA: <strong>{jc.slaHours || 4}h</strong></span>
                              {jc.slaDeadline && (
                                <span>Deadline: <strong>{new Date(jc.slaDeadline).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</strong></span>
                              )}
                              {jc.closedAt && (
                                <span>Closed At: <strong>{new Date(jc.closedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</strong></span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-2 self-end sm:self-auto">
                            {isClosed ? (
                              jc.isOnTimeCompleted === false || jc.isSlaBreached ? (
                                <span className="px-2.5 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[10px] flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 text-rose-600" />
                                  <span>Time Se Nahi Hua (Delayed)</span>
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[10px] flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Time Se Hua ✓</span>
                                </span>
                              )
                            ) : isBreached ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[10px] flex items-center gap-1 animate-pulse">
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                <span>⚠️ SLA Breached (Late)</span>
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-semibold text-[10px] flex items-center gap-1">
                                <Clock className="w-3 h-3 text-blue-600" />
                                <span>In Progress (On-Track)</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#ececec] flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedPainterForSlaModal(null)}
                  className="px-5 py-2 rounded-full bg-[#17191c] text-white hover:bg-black font-semibold text-xs transition cursor-pointer"
                >
                  Close SLA Desk
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ====================================================================== */}
      {/* MODAL 11: FPA (FIRST PART APPROVAL) GOLDEN SAMPLE TEST MODAL           */}
      {/* ====================================================================== */}
      <FPAModal
        isOpen={showFpaModal}
        onClose={() => {
          setShowFpaModal(false);
          setSelectedJcForFpa(null);
        }}
        jobCard={selectedJcForFpa}
      />

      {/* ====================================================================== */}
      {/* MODAL 12: 3-HOURLY IPQC (IN-PROCESS QUALITY CONTROL) AUDIT MODAL       */}
      {/* ====================================================================== */}
      <IPQCModal
        isOpen={showIpqcModal}
        onClose={() => {
          setShowIpqcModal(false);
          setSelectedJcForIpqc(null);
        }}
        jobCard={selectedJcForIpqc}
      />

      {/* ====================================================================== */}
      {/* MODAL 13: BALANCE RETURN TO STORE MODAL                                */}
      {/* ====================================================================== */}
      {showReturnModal && (
        <BalanceReturnModal
          isOpen={showReturnModal}
          onClose={() => {
            setShowReturnModal(false);
            setJobCardForReturn(undefined);
          }}
          preselectedJobCardNo={jobCardForReturn}
          onSuccess={(rtnNo) => {
            setShowReturnModal(false);
            setJobCardForReturn(undefined);
            setToastMessage(`Balance return slip ${rtnNo} generated & submitted to store.`);
            setTimeout(() => setToastMessage(null), 4000);
          }}
        />
      )}

      {/* ====================================================================== */}
      {/* MODAL 14: NEXT DAY QUOTA REQUISITION MODAL (DAILY PRODUCTION TARGET)   */}
      {/* ====================================================================== */}
      {showNextQuotaModal && selectedJcForQuota && (() => {
        const remainingToProduce = Math.max(0, selectedJcForQuota.targetQty - (selectedJcForQuota.goodQty || 0) - (selectedJcForQuota.rejectQty || 0));

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl border border-[#ececec] space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-[#f2f2f3]">
                <div>
                  <h3 className="font-serif font-normal text-xl text-[#17191c]">
                    Request Next Day Shift Quota
                  </h3>
                  <p className="text-xs text-[#777b86] mt-0.5">
                    Job Card: <strong className="font-mono text-[#c09748]">{selectedJcForQuota.jobCardNo}</strong> | {selectedJcForQuota.customer}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowNextQuotaModal(false);
                    setSelectedJcForQuota(null);
                  }}
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-[#17191c] flex items-center justify-center text-xs font-bold transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Order Context Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#fafafb] p-3 rounded-[16px] border border-[#ececec] text-center">
                <div>
                  <span className="text-[10px] text-[#777b86] uppercase block font-semibold">Total Order PO</span>
                  <strong className="font-mono text-sm text-[#17191c]">{selectedJcForQuota.targetQty} Pcs</strong>
                </div>
                <div>
                  <span className="text-[10px] text-emerald-800 uppercase block font-semibold">Completed Good</span>
                  <strong className="font-mono text-sm text-emerald-700">{selectedJcForQuota.goodQty || 0} Pcs</strong>
                </div>
                <div>
                  <span className="text-[10px] text-rose-800 uppercase block font-semibold">Dead Scrap</span>
                  <strong className="font-mono text-sm text-rose-600">{selectedJcForQuota.rejectQty || 0} Pcs</strong>
                </div>
                <div>
                  <span className="text-[10px] text-amber-800 uppercase block font-semibold">Remaining</span>
                  <strong className="font-mono text-sm text-amber-900">{remainingToProduce} Pcs</strong>
                </div>
              </div>

              <form onSubmit={handleNextQuotaSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#17191c] uppercase tracking-wider mb-1.5">
                    Tomorrow's Daily Production Target (Pieces)
                  </label>
                  <input
                    type="number"
                    value={nextQuotaInput}
                    onChange={e => setNextQuotaInput(Math.max(1, Math.min(remainingToProduce, Number(e.target.value))))}
                    className="w-full p-3 rounded-[16px] border border-[#ececec] font-mono text-xl font-bold text-[#8a6521] bg-[#faf7ed] focus:border-[#c09748] focus:outline-none"
                    min={1}
                    max={remainingToProduce}
                    required
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#777b86] mt-1.5">
                    <span>Capped at Remaining PO Balance: <strong>{remainingToProduce} Pcs</strong></span>
                    <button
                      type="button"
                      onClick={() => setNextQuotaInput(Math.min(remainingToProduce, selectedJcForQuota.dailyTargetQty || 2000))}
                      className="text-[#8a6521] font-semibold hover:underline cursor-pointer"
                    >
                      Use Standard Shift ({Math.min(remainingToProduce, selectedJcForQuota.dailyTargetQty || 2000)} Pcs)
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-blue-50/70 border border-blue-200/70 rounded-[14px] text-xs text-blue-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" />
                    <span>Automatic Material Requisition Note (MRN)</span>
                  </div>
                  <p className="text-[11px] text-blue-800 leading-relaxed">
                    Submitting this form automatically generates a high-priority MRN to the Store for <strong>{nextQuotaInput} Pcs</strong> raw substrates plus proportional chemical paints & thinners calculated for this shift only.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#ececec]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNextQuotaModal(false);
                      setSelectedJcForQuota(null);
                    }}
                    className="px-4 py-2 rounded-full border border-[#ececec] text-xs font-semibold text-[#777b86] hover:text-[#17191c] hover:bg-gray-100 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-full bg-[#17191c] hover:bg-[#2e3238] text-white text-xs font-bold transition shadow-xs flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5 text-[#c09748]" />
                    <span>Send Quota Requisition to Store</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Floating Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 3-Tier Daily Painter Assignment Modal */}
      {showDailyAssignModal && selectedMasterForAssign && (
        <DailyAssignmentModal
          isOpen={showDailyAssignModal}
          onClose={() => {
            setShowDailyAssignModal(false);
            setSelectedMasterForAssign(null);
          }}
          masterJobCard={selectedMasterForAssign}
          inwardParts={resolveJobCardInwardParts(selectedMasterForAssign, grnList)}
          existingAssignments={painterAssignments.filter(
            a => a.masterJobCardNo === selectedMasterForAssign.jobCardNo || a.masterJobCardId === selectedMasterForAssign.jobCardNo
          )}
          painters={filteredPainters}
          booths={filteredBooths}
          onAssignBatch={(batchData) => {
            const res = createPainterAssignmentsBatch(batchData, selectedMasterForAssign);
            if (res?.success) {
              const totalPcs = batchData.taskLines.reduce((s, t) => s + Number(t.dailyTargetQty || 0), 0);
              setToastMessage(
                `✓ ${batchData.taskLines.length} Task${batchData.taskLines.length > 1 ? 's' : ''} (${totalPcs.toLocaleString('en-IN')} Pcs) assigned to ${batchData.painterName} — Floor Demand (${res.mrnNo || 'MRN'}) sent to Store!`
              );
              setTimeout(() => setToastMessage(null), 4000);
            }
            return res;
          }}
        />
      )}

      {/* 3-Tier Shift Close & Reconciliation Modal */}
      {showShiftCloseModal && selectedAssignmentForClose && (
        <ShiftCloseModal
          isOpen={showShiftCloseModal}
          onClose={() => {
            setShowShiftCloseModal(false);
            setSelectedAssignmentForClose(null);
          }}
          assignment={selectedAssignmentForClose}
          onConfirmClose={(assignmentId, completionData, materialReconciliations) => {
            const res = closePainterAssignment(assignmentId, completionData, materialReconciliations);
            setToastMessage(`✓ Shift closed for ${selectedAssignmentForClose.painterName}. Master JC updated!`);
            setTimeout(() => setToastMessage(null), 3500);
            return res;
          }}
        />
      )}

      {/* Reassign / Transfer Active Painter Task Modal */}
      <ReassignPainterModal
        isOpen={Boolean(reassigningAssignment)}
        onClose={() => setReassigningAssignment(null)}
        assignment={reassigningAssignment}
        painters={filteredPainters}
        booths={filteredBooths}
        onConfirmTransfer={(params) => {
          const res = reassignPainterAssignment({
            ...params,
            transferredBy: currentUser?.name
          });
          if (res.success && res.newAssignment) {
            setToastMessage(
              `✓ Transferred ${params.transferQty.toLocaleString('en-IN')} Pcs to ${params.newPainterName} (${params.newBoothNumber}) • Audit logged!`
            );
            setTimeout(() => setToastMessage(null), 4000);
          }
          return res;
        }}
      />

      {/* Master Job Card / Priority Order View Details Modal */}
      {selectedPriorityForView && (() => {
        const prio = selectedPriorityForView;
        const {
          masterCard,
          totalLotQty,
          inwardPartsList,
          activeJcAssignments,
          expiredJcAssignmentsCount,
          assignedPaintersCount,
          completedOkQty,
          isFpaApproved,
          jcIpqcCount
        } = resolvePriorityMeta(prio);
        const isP1 = prio.priorityLevel === 'P1_URGENT';
        const isP2 = prio.priorityLevel === 'P2_HIGH';
        const isHold = prio.priorityLevel === 'HOLD';
        const unit = prio.uom || 'Pcs';

        const statusBadge = isP1
          ? { label: 'P1 Critical', tone: 'rose' as const }
          : isP2
            ? { label: 'P2 High', tone: 'amber' as const }
            : isHold
              ? { label: 'On Hold', tone: 'neutral' as const }
              : { label: 'P3 Standard', tone: 'gold' as const };

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
          { key: 'desc', label: 'PART DESCRIPTION', align: 'left' },
          { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-32', mono: true },
          { key: 'qty', label: 'TARGET QTY', align: 'right', widthClass: 'w-28', mono: true, emphasis: 'gold' }
        ];

        const rows: RecordDetailTableRow[] = inwardPartsList.map((part, idx) => ({
          id: `${part.partCode}-${idx}`,
          cells: {
            sr: idx + 1,
            desc: part.partDescription || prio.partDescription,
            code: part.partCode || '-',
            qty: `${Number(part.targetQty || 0).toLocaleString('en-IN')} ${unit}`
          },
          mobileTitle: part.partDescription || prio.partDescription,
          mobileSubcode: part.partCode || 'Substrate',
          mobileQty: `${Number(part.targetQty || 0).toLocaleString('en-IN')} ${unit}`,
          mobileSubQty: 'Target'
        }));

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPriorityForView(null)}
            title="Master Job Card & Priority"
            refNo={masterCard ? masterCard.jobCardNo : prio.id}
            statusBadge={statusBadge}
            badges={[
              { label: prio.status === 'Priority Assigned' ? 'Pending Launch' : prio.status, tone: masterCard ? 'gold' : 'amber' },
              { label: `${prio.plant} Unit`, tone: 'neutral' },
              ...(expiredJcAssignmentsCount > 0 ? [{ label: `${expiredJcAssignmentsCount} Expired`, tone: 'rose' as const }] : [])
            ]}
            heroSlots={[
              { label: 'Target Date', value: formatDateDDMMYYYY(prio.targetDate), mono: true },
              { label: 'GRN Ref', value: prio.grnNo || '-', mono: true },
              { label: 'Challan No.', value: prio.challanNo || '-', mono: true },
              { label: 'Total Quantity', value: `${totalLotQty.toLocaleString('en-IN')} ${unit}`, mono: true, tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: prio.customer },
              { label: 'Painters Assigned', value: `${assignedPaintersCount} Assigned`, mono: true },
              { label: 'OK Completed', value: `${completedOkQty.toLocaleString('en-IN')} ${unit}`, mono: true, tone: completedOkQty > 0 ? 'gold' : 'default' }
            ]}
            tableTitle={`Parts & Substrates (${rows.length})`}
            tableTotalLabel={`${rows.length} Part${rows.length === 1 ? '' : 's'}`}
            columns={columns}
            rows={rows}
            footerSummaryRows={[
              {
                label: 'Total Order Quantity',
                qty: totalLotQty.toLocaleString('en-IN'),
                unit,
                highlighted: true
              }
            ]}
            remarks={prio.plantHeadRemarks}
            remarksLabel="Plant Head Directive"
            actions={[
              {
                label: masterCard ? 'Open Job Card' : 'Launch Job Card',
                icon: masterCard ? <CheckCircle className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedPriorityForView(null);
                  if (masterCard) {
                    setSelectedJobCardForView(masterCard);
                    setShowJobCardModal(true);
                  } else {
                    handleLaunchJobCardFromPriority(prio);
                  }
                }
              },
              ...(masterCard
                ? [
                    {
                      label: 'Download PDF',
                      icon: <Download className="w-3.5 h-3.5" />,
                      variant: 'primary' as const,
                      onClick: () =>
                        downloadStandardJobCardPdf(masterCard, {
                          assignments: painterAssignments,
                          materialLogs: assignmentMaterialLogs,
                          requisitions: materialRequisitions
                        })
                    },
                    ...(currentUser.role === 'SUPER_ADMIN'
                      ? [
                          {
                            label: 'Delete Card',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            variant: 'danger' as const,
                            onClick: () =>
                              openSuperAdminDeleteConfirm({
                                entityType: 'JOB_CARD',
                                key: masterCard.jobCardNo,
                                entityLabel: 'Master Job Card',
                                title: `Delete Job Card ${masterCard.jobCardNo}`,
                                cascadeItems: [
                                  'Child Painter Cards & Assignments',
                                  'MRNs & Floor Issue Logs',
                                  'FPA, IPQC, OQC, PDI Reports',
                                  'Packing Slips, Invoices & Outwards'
                                ],
                                onAfterDelete: () => setSelectedPriorityForView(null)
                              })
                          }
                        ]
                      : [])
                  ]
                : currentUser.role === 'SUPER_ADMIN'
                  ? [
                      {
                        label: 'Delete Priority',
                        icon: <Trash2 className="w-3.5 h-3.5" />,
                        variant: 'danger' as const,
                        onClick: () =>
                          openSuperAdminDeleteConfirm({
                            entityType: 'PRIORITY',
                            key: prio.id,
                            entityLabel: 'Plant Head Priority',
                            title: `Delete Priority (${prio.customer})`,
                            cascadeItems: ['Plant Head Priority Entry'],
                            onAfterDelete: () => setSelectedPriorityForView(null)
                          })
                      }
                    ]
                  : [])
            ]}
          >
            {masterCard && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedJcForFpa(masterCard);
                      setShowFpaModal(true);
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-mono font-semibold border cursor-pointer transition ${
                      isFpaApproved
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                        : 'bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4] hover:bg-[#e5e7eb]'
                    }`}
                  >
                    Gate 1: FPA {isFpaApproved ? '(Approved)' : '(Pending)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedJcForIpqc(masterCard);
                      setShowIpqcModal(true);
                    }}
                    className="px-3 py-1 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#17191c] border border-[#ececec] text-[11px] font-mono font-semibold cursor-pointer transition"
                  >
                    Gate 2: IPQC ({jcIpqcCount})
                  </button>
                </div>

                {activeJcAssignments.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                      Active Painter Tasks ({activeJcAssignments.length})
                    </span>
                    <div className="border border-[#ececec] rounded-[16px] bg-white divide-y divide-[#ececec]">
                      {activeJcAssignments.map(asg => {
                        const remQty = Math.max(
                          0,
                          Number(asg.dailyTargetQty || 0) -
                            Number(asg.actualCompletedQty || 0) -
                            Number(asg.scrapQty || 0)
                        );
                        return (
                          <div key={asg.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-bold text-[#8a6521] text-[11px]">
                                  {asg.assignmentId || asg.id}
                                </span>
                                <strong className="text-[#17191c]">{asg.painterName}</strong>
                                <span className="text-[11px] text-[#777b86] font-mono">
                                  • {asg.boothNumber}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#777b86]">
                                {asg.partDescription || asg.partCode || 'Coating Task'} • Done:{' '}
                                <strong className="text-[#8a6521] font-mono">{asg.actualCompletedQty || 0}</strong> /{' '}
                                <strong className="text-[#17191c] font-mono">{asg.dailyTargetQty} {unit}</strong>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadStandardJobCardPdf(masterCard, {
                                    assignments: painterAssignments,
                                    materialLogs: assignmentMaterialLogs,
                                    requisitions: materialRequisitions,
                                    focusedPainterName: asg.painterName
                                  })
                                }
                                className="h-7 px-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                              >
                                <Download className="w-3 h-3" />
                                <span>PDF</span>
                              </button>
                              {remQty > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setReassigningAssignment(asg)}
                                  className="h-7 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                                >
                                  <ArrowRightLeft className="w-3 h-3 text-[#c09748]" />
                                  <span>Reassign</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </RecordDetailsModal>
        );
      })()}

      {/* Spray Booth / Painting Line Details Modal */}
      {selectedBoothForView && (() => {
        const booth = paintingBooths.find(b => b.id === selectedBoothForView.id) || selectedBoothForView;
        const isActive = booth.status === 'Active';
        const isMaintenance = booth.status === 'Under Maintenance';
        const statusBadge = isActive
          ? { label: 'Active Line', tone: 'gold' as const }
          : isMaintenance
            ? { label: 'Maintenance', tone: 'amber' as const }
            : { label: 'Changeover', tone: 'neutral' as const };

        const bNameLower = (booth.name || '').toLowerCase();
        const boothAssignments = painterAssignments.filter(a => {
          const bn = (a.boothNumber || '').toLowerCase();
          return Boolean(bn) && (bn.includes(bNameLower) || bNameLower.includes(bn) || bn.includes((booth.id || '').toLowerCase()));
        });

        const columns: RecordDetailTableColumn[] = boothAssignments.length > 0 ? [
          { key: 'asg', label: 'TASK ID', align: 'left', widthClass: 'w-28', mono: true, emphasis: 'gold' },
          { key: 'jc', label: 'JOB CARD / PAINTER', align: 'left' },
          { key: 'part', label: 'PART / COLOR', align: 'left', widthClass: 'w-40' },
          { key: 'qty', label: 'PROGRESS', align: 'right', widthClass: 'w-28', mono: true }
        ] : [];

        const rows: RecordDetailTableRow[] = boothAssignments.map(asg => ({
          id: asg.id,
          cells: {
            asg: asg.assignmentId || asg.id,
            jc: `${asg.jobCardNo} • ${asg.painterName}`,
            part: asg.partDescription || asg.partCode || asg.color || '-',
            qty: `${Number(asg.actualCompletedQty || 0).toLocaleString('en-IN')} / ${Number(asg.dailyTargetQty || 0).toLocaleString('en-IN')}`
          },
          mobileTitle: `${asg.jobCardNo} • ${asg.painterName}`,
          mobileSubcode: asg.assignmentId || asg.id,
          mobileQty: `${Number(asg.actualCompletedQty || 0).toLocaleString('en-IN')} / ${Number(asg.dailyTargetQty || 0).toLocaleString('en-IN')}`,
          mobileSubQty: asg.status || 'Active'
        }));

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedBoothForView(null)}
            title="Spray Booth & Line Specs"
            refNo={booth.id}
            statusBadge={statusBadge}
            badges={[
              { label: `${booth.plant} Unit`, tone: 'neutral' },
              { label: booth.type, tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Line Name', value: booth.name },
              { label: 'Capacity / Shift', value: `${(booth.capacityPerShift || 1000).toLocaleString('en-IN')} Pcs`, mono: true, tone: 'gold' },
              { label: 'Air Pressure', value: `${booth.airPressureBar || 4.0} Bar`, mono: true },
              { label: 'Curing Temp', value: `${booth.curingTempC || 60}°C`, mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Assigned Technician(s)', value: getBoothPrimaryTechLabel(booth), tone: 'gold' },
              { label: 'Line Type', value: booth.type },
              { label: 'Floor Tasks Linked', value: `${boothAssignments.length} Tasks`, mono: true }
            ]}
            tableTitle={boothAssignments.length > 0 ? `Floor Tasks on Booth (${boothAssignments.length})` : undefined}
            tableTotalLabel={boothAssignments.length > 0 ? `${boothAssignments.length} Task${boothAssignments.length === 1 ? '' : 's'}` : undefined}
            columns={columns}
            rows={rows}
            remarks={booth.notes}
            remarksLabel="Booth Technical Notes"
            actions={[
              ...(isActive && !isPlantDayClosed
                ? [
                    {
                      label: 'Request MRN',
                      icon: <ArrowRightLeft className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        setSelectedBoothForView(null);
                        handleOpenRequisitionModal(undefined, booth.name);
                      }
                    }
                  ]
                : []),
              {
                label: 'Toggle Status',
                icon: <Settings className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => toggleBoothStatus(booth.id)
              },
              {
                label: 'Edit Booth',
                icon: <Edit className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => {
                  setSelectedBoothForView(null);
                  setEditingBooth(booth);
                  setShowBoothModal(true);
                }
              },
              ...(paintingBooths.length > 1
                ? [
                    {
                      label: 'Delete Booth',
                      icon: <Trash2 className="w-3.5 h-3.5 text-rose-600" />,
                      variant: 'secondary' as const,
                      onClick: () => {
                        handleDeleteBooth(booth.id, booth.name);
                        setSelectedBoothForView(null);
                      }
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {/* Floor Painter & Coating Technician Details Modal */}
      {selectedPainterForView && (() => {
        const painter = painters.find(p => p.id === selectedPainterForView.id) || selectedPainterForView;
        const activeJobsCount = getPainterActiveJobCount(painter.name);
        const isCapped = !canAssignPainter(painter.name);
        const stats = getPainterPerformanceStats(painter.id);
        const painterJobCards = getPainterLinkedJobCards(painter);
        const hasExistingJobs = painterJobCards.length > 0;

        const columns: RecordDetailTableColumn[] = painterJobCards.length > 0 ? [
          { key: 'jc', label: 'JOB CARD NO', align: 'left', widthClass: 'w-36', mono: true, emphasis: 'gold' },
          { key: 'customer', label: 'CUSTOMER', align: 'left' },
          { key: 'part', label: 'PART & COLOR', align: 'left', widthClass: 'w-44' },
          { key: 'qty', label: 'QTY / STATUS', align: 'right', widthClass: 'w-32', mono: true }
        ] : [];

        const rows: RecordDetailTableRow[] = painterJobCards.map(jc => ({
          id: jc.jobCardNo,
          cells: {
            jc: jc.jobCardNo,
            customer: jc.customer,
            part: `${jc.partDescription || jc.partCode || '-'} (${jc.color || '-'})`,
            qty: `${Number(jc.goodQty || 0).toLocaleString('en-IN')} / ${Number(jc.targetQty || 0).toLocaleString('en-IN')} • ${jc.status}`
          },
          mobileTitle: `${jc.jobCardNo} • ${jc.customer}`,
          mobileSubcode: `${jc.partDescription || jc.partCode || '-'} (${jc.color || '-'})`,
          mobileQty: `${Number(jc.goodQty || 0).toLocaleString('en-IN')} / ${Number(jc.targetQty || 0).toLocaleString('en-IN')}`,
          mobileSubQty: jc.status
        }));

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPainterForView(null)}
            title="Painter & Technician Dossier"
            refNo={`${painter.code} • ${painter.id}`}
            statusBadge={{
              label: painter.status || 'Active',
              tone: painter.status && painter.status !== 'Active' ? 'amber' : 'gold'
            }}
            badges={[
              { label: `${painter.boothNo || 'Dynamic'} Station`, tone: 'neutral' },
              { label: painter.shift || 'Day Shift', tone: 'neutral' },
              { label: `${activeJobsCount}/2 Active Slots`, tone: isCapped ? 'amber' : 'gold' }
            ]}
            heroSlots={[
              { label: 'Technician Name', value: painter.name },
              { label: 'Active Workload', value: `${activeJobsCount} / 2 Slots`, mono: true, tone: isCapped ? 'amber' : 'gold' },
              { label: 'QA Pass Rate', value: `${stats.passRate}%`, mono: true, tone: 'gold' },
              { label: 'Floor Rating', value: `${stats.rating} / 5.0`, mono: true, tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Specialization', value: painter.specialization || 'General Spray Coating' },
              { label: 'Assigned Station', value: painter.boothNo || 'Dynamic' },
              { label: 'Phone / Contact', value: painter.phone || 'Not Recorded', mono: true },
              { label: 'Completed Jobs', value: `${stats.completedJobs}`, mono: true },
              { label: 'Linked Job Cards', value: `${painterJobCards.length}`, mono: true },
              { label: 'Unit / Plant', value: painter.plant || activePlant }
            ]}
            tableTitle={painterJobCards.length > 0 ? `Linked Job Cards (${painterJobCards.length})` : undefined}
            tableTotalLabel={painterJobCards.length > 0 ? `${painterJobCards.length} Card${painterJobCards.length === 1 ? '' : 's'}` : undefined}
            columns={columns}
            rows={rows}
            actions={[
              {
                label: 'Full Ledger View',
                icon: <Eye className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedPainterForView(null);
                  setSelectedPainterForDetail(painter);
                }
              },
              {
                label: 'Edit Painter',
                icon: <Edit className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => {
                  setSelectedPainterForView(null);
                  setEditingPainter(painter);
                  setShowPainterModal(true);
                }
              },
              ...(painters.length > 1
                ? [
                    {
                      label: hasExistingJobs ? `Locked (${painterJobCards.length})` : 'Delete Painter',
                      icon: hasExistingJobs ? <Lock className="w-3.5 h-3.5 text-amber-700" /> : <Trash2 className="w-3.5 h-3.5 text-rose-600" />,
                      variant: 'secondary' as const,
                      onClick: () => {
                        if (hasExistingJobs) {
                          alert(`Cannot delete "${painter.name}": This technician has ${painterJobCards.length} Job Card(s) in system records. Set their status to "On Leave" instead.`);
                          return;
                        }
                        handleDeletePainter(painter.id, painter.name);
                        setSelectedPainterForView(null);
                      }
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}
    </div>
  );
};
