import React, { useEffect, useMemo, useState } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { PortalTab } from '../components/PortalSidebar';
import { PaintkingDatePicker } from '../components/PaintkingDatePicker';
import { QCBusinessDetailsCard } from '../components/QCBusinessDetailsCard';
import {
  ActiveFilterChips,
  DEFAULT_LIST_FILTERS,
  FilterChipOption,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  countActiveFilters,
  matchesDateRange
} from '../components/ListFilterBar';
import { RecordDetailsModal, RecordDetailBadge } from '../components/RecordDetailsModal';
import { BoothPainterFleetPanel } from '../components/BoothPainterFleetPanel';
import { FinalPartiesPanel } from '../components/FinalPartiesPanel';
import { canAccessPortalTab, getAllowedSubKeys, isStaffWorkflowMode, matchesPlant, ROLE_PRESETS } from '../utils/portalAuth';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { isChemicalConsumable } from '../utils/stockEngine';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import {
  fetchPortalStaffRosterForHr,
  getIstDateKey,
  loadHrAttendanceFromSupabase,
  loadHrEmployeesFromSupabase,
  resolveEmployeePresenceToday
} from '../services/hrSupabaseService';
import { HrStaffProfileSummary } from '../types/hrAttendanceTypes';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Layers,
  Moon,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Users,
  X,
  Zap
} from 'lucide-react';
import {
  PlantHeadPriorityAssignment,
  PlantLocation,
  ProductionPriorityLevel,
  ShiftType
} from '../types/portalTypes';

interface DashboardViewProps {
  onNavigateTab: (tab: PortalTab) => void;
}

type CockpitSubTab = 'PENDING_PRIORITY' | 'WORKING' | 'COMPLETED';
type ExecutiveCockpitSection = 'OPERATIONS' | 'BOOTH_FLEET' | 'FINAL_PARTIES';

interface DashboardStoreLotItem {
  grnNo: string;
  challanNo?: string;
  receivedDate: string;
  customer: string;
  partCode: string;
  partDesc: string;
  partCount: number;
  uom: string;
  totalInward: number;
  totalIssuedToFloor: number;
  balanceAvailable: number;
  finishedQty: number;
  oqcPassedQty: number;
  packedQty: number;
  dispatchedQty: number;
  bucket: CockpitSubTab;
  stageLabel: string;
  linkedJobCardNo?: string;
  priorityRecord?: PlantHeadPriorityAssignment;
  vehicleNo?: string;
  plant?: PlantLocation;
}

interface ToastNotificationState {
  type: 'success' | 'error';
  message: string;
}

const PRIORITY_FILTER_OPTIONS: FilterChipOption[] = [
  { value: 'P1_URGENT', label: 'P1 Urgent' },
  { value: 'P2_HIGH', label: 'P2 High' },
  { value: 'P3_NORMAL', label: 'P3 Standard' },
  { value: 'UNASSIGNED', label: 'Unassigned' }
];

const SHIFT_OPTIONS: ShiftType[] = [
  'General Day Shift (08:30 - 18:30)',
  'Day 12H',
  'Night 12H',
  'Shift A (Morning)',
  'Shift B (Evening)',
  'Shift C (Night)'
];

const PRIORITY_LABEL_MAP: Record<ProductionPriorityLevel, string> = {
  P1_URGENT: 'P1 Urgent',
  P2_HIGH: 'P2 High',
  P3_NORMAL: 'P3 Standard',
  HOLD: 'Hold'
};

const getPriorityBadgeTone = (level?: ProductionPriorityLevel): RecordDetailBadge['tone'] => {
  if (level === 'P1_URGENT') return 'rose';
  if (level === 'P2_HIGH') return 'amber';
  if (level === 'P3_NORMAL') return 'blue';
  return 'neutral';
};

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigateTab }) => {
  const {
    jobCards,
    grnList = [],
    stockBatches = [],
    painterAssignments = [],
    qualityReleases = [],
    packingSlips = [],
    plantHeadPriorities = [],
    assignProductionPriority,
    paintingBooths = [],
    finalisedVendors = [],
    finalisedCustomers = [],
    currentUser,
    activePlant,
    isPlantDayClosed,
    activeSubTab,
    setActiveSubTab
  } = usePortalStore();

  const allowedCockpitSections = useMemo(
    () => getAllowedSubKeys(currentUser, 'dashboard') as ExecutiveCockpitSection[],
    [currentUser]
  );
  const firstAllowedSection: ExecutiveCockpitSection = allowedCockpitSections[0] || 'OPERATIONS';

  const resolveSectionFromSubTab = (sub: string | null): ExecutiveCockpitSection | null => {
    if (sub === 'BOOTH_FLEET') return 'BOOTH_FLEET';
    if (sub === 'FINAL_PARTIES' || sub === 'MASTER_DIRECTORY') return 'FINAL_PARTIES';
    if (sub === 'OPERATIONS' || sub === 'PENDING_PRIORITY' || sub === 'WORKING' || sub === 'COMPLETED') {
      return 'OPERATIONS';
    }
    return null;
  };

  const [cockpitSection, setCockpitSection] = useState<ExecutiveCockpitSection>(() => {
    const mapped = resolveSectionFromSubTab(activeSubTab);
    if (mapped && allowedCockpitSections.includes(mapped)) return mapped;
    return firstAllowedSection;
  });

  useEffect(() => {
    const mapped = resolveSectionFromSubTab(activeSubTab);
    if (mapped && allowedCockpitSections.includes(mapped)) {
      setCockpitSection(mapped);
    } else if (allowedCockpitSections.length > 0 && !allowedCockpitSections.includes(cockpitSection)) {
      setCockpitSection(firstAllowedSection);
    }
  }, [activeSubTab, allowedCockpitSections, firstAllowedSection, cockpitSection]);

  const handleSelectSection = (sec: ExecutiveCockpitSection) => {
    if (!allowedCockpitSections.includes(sec)) return;
    setCockpitSection(sec);
    setActiveSubTab(sec);
  };

  // Plant Head Cockpit Sub-Dashboard Tab (Pending Priority | Working | Completed)
  const [operationsBucket, setOperationsBucket] = useState<CockpitSubTab>('PENDING_PRIORITY');

  // Plant Head Store Priority Scheduling State
  const [showPriorityModal, setShowPriorityModal] = useState<boolean>(false);
  const [selectedStockForPriority, setSelectedStockForPriority] = useState<DashboardStoreLotItem | null>(null);
  const [inspectingLot, setInspectingLot] = useState<DashboardStoreLotItem | null>(null);
  const [priorityLevelInput, setPriorityLevelInput] = useState<ProductionPriorityLevel>('P1_URGENT');
  const [targetDateInput, setTargetDateInput] = useState<string>(new Date().toISOString().split('T')[0]);
  const [targetShiftInput, setTargetShiftInput] = useState<ShiftType>('General Day Shift (08:30 - 18:30)');
  const [instructionsInput, setInstructionsInput] = useState<string>('');

  // Unified Search & ListFilterBar State
  const [prioritySearch, setPrioritySearch] = useState<string>('');
  const [listFilters, setListFilters] = useState<ListFilterState>(DEFAULT_LIST_FILTERS);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState<boolean>(false);
  const [toastState, setToastState] = useState<ToastNotificationState | null>(null);
  const [absentLinkedStaff, setAbsentLinkedStaff] = useState<
    Array<{ id: string; name: string; roleLabel: string; plant: string; status: 'ABSENT' | 'ON_LEAVE' }>
  >([]);
  const [hideAttendanceGuard, setHideAttendanceGuard] = useState<boolean>(false);

  const isSupervisorRole =
    currentUser.role === 'PLANT_HEAD' ||
    currentUser.role === 'DIRECTOR' ||
    currentUser.role === 'SUPER_ADMIN';

  useEffect(() => {
    if (!isSupervisorRole) {
      setAbsentLinkedStaff([]);
      return;
    }
    let cancelled = false;
    const loadCoverage = async () => {
      const [empRes, attRes, roster] = await Promise.all([
        loadHrEmployeesFromSupabase(),
        loadHrAttendanceFromSupabase(),
        fetchPortalStaffRosterForHr(activePlant),
      ]);
      if (cancelled) return;
      const rosterMap = new Map<string, HrStaffProfileSummary>(roster.map(r => [r.id, r]));
      const todayKey = getIstDateKey();
      const missing: Array<{ id: string; name: string; roleLabel: string; plant: string; status: 'ABSENT' | 'ON_LEAVE' }> = [];

      for (const emp of empRes.employees) {
        if (!emp.portalUserId || emp.status === 'INACTIVE') continue;
        if (activePlant !== 'ALL' && !matchesPlant(emp.plant || 'Mumbai', activePlant)) continue;
        const staffAccount = rosterMap.get(emp.portalUserId);
        if (staffAccount && !staffAccount.isActive) continue;
        const presence = resolveEmployeePresenceToday(emp, attRes.records, todayKey);
        if (!presence.isPresentToday) {
          const presetLabel = staffAccount
            ? ROLE_PRESETS[staffAccount.role as keyof typeof ROLE_PRESETS]?.label || staffAccount.roleTitle
            : emp.designation || 'Staff';
          missing.push({
            id: emp.id,
            name: staffAccount?.fullName || emp.name,
            roleLabel: presetLabel,
            plant: emp.plant || 'Mumbai',
            status: presence.status === 'ON_LEAVE' ? 'ON_LEAVE' : 'ABSENT',
          });
        }
      }
      setAbsentLinkedStaff(missing);
    };
    void loadCoverage();
    return () => {
      cancelled = true;
    };
  }, [isSupervisorRole, activePlant]);

  // Lock background page scroll while Priority Assignment modal is open
  useEffect(() => {
    if (!showPriorityModal) return;
    const prevBodyOverflow = document.body.style.overflow;
    const mainEl = document.querySelector('main');
    const prevMainOverflow = mainEl ? mainEl.style.overflow : '';

    document.body.style.overflow = 'hidden';
    if (mainEl) mainEl.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      if (mainEl) mainEl.style.overflow = prevMainOverflow;
    };
  }, [showPriorityModal]);

  // Auto-dismiss toast notification
  useEffect(() => {
    if (!toastState) return;
    const timer = window.setTimeout(() => setToastState(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastState]);

  // Plant Scoped Collections (Strict Plant Isolation Guard)
  const plantJobCards = useMemo(() => {
    return jobCards.filter(j => matchesPlant(j.plant, activePlant));
  }, [jobCards, activePlant]);

  const plantGrnList = useMemo(() => {
    return grnList.filter(g => matchesPlant(g.plant, activePlant));
  }, [grnList, activePlant]);

  const plantPriorities = useMemo(() => {
    return plantHeadPriorities.filter(p => matchesPlant(p.plant, activePlant));
  }, [plantHeadPriorities, activePlant]);

  // Synchronized Store Stock Items with Priority Status (Strict: 100% GRN + IQC Cleared Party Material Only)
  const storeStockItems = useMemo<DashboardStoreLotItem[]>(() => {
    return plantGrnList
      .filter(g => {
        if (!g.grnNo) return false;
        const isIqcCleared =
          g.iqcStatus === 'Accepted' || g.iqcStatus === 'Passed' || g.iqcStatus === 'Part Accepted';
        if (!isIqcCleared) return false;

        const firstItem = g.items?.[0];
        const partDesc = firstItem?.partDescription || g.description || '';
        const custLower = (g.supplierCustomer || '').toLowerCase();
        const isCompanyConsumable =
          firstItem?.category === 'COMPANY_CONSUMABLE' ||
          isChemicalConsumable(firstItem?.materialType, firstItem?.category, partDesc) ||
          custLower.includes('asian paints') ||
          custLower.includes('ppg') ||
          custLower.includes('berger');
        return !isCompanyConsumable;
      })
      .map(grn => {
        const partCode = grn.items?.[0]?.partCode || grn.partCode || 'SUBSTRATE';
        const partDesc = grn.items?.[0]?.partDescription || grn.description || 'Raw Molded Components';
        const partCount = grn.items?.length || 1;
        const totalInward = grn.totalQty || grn.actualReceivedQty || grn.invoicedQty || 0;
        const uom = 'Pcs';
        const customer = grn.supplierCustomer;

        const linkedMasterCard = plantJobCards.find(
          jc =>
            (jc.jobCardType === 'master' || (!jc.jobCardType && !jc.parentJobCardId)) &&
            ((jc.sourceGrnNo && jc.sourceGrnNo === grn.grnNo) ||
              (!jc.sourceGrnNo &&
                jc.customer?.trim().toLowerCase() === customer.trim().toLowerCase() &&
                jc.partCode?.trim().toLowerCase() === partCode.trim().toLowerCase()))
        );

        const grnBatches = stockBatches.filter(
          b => b.grnNo === grn.grnNo && b.category === 'PARTY_MATERIAL'
        );
        const transferredToPainters = linkedMasterCard
          ? painterAssignments
              .filter(
                a =>
                  a.masterJobCardNo === linkedMasterCard.jobCardNo ||
                  a.masterJobCardId === linkedMasterCard.jobCardNo
              )
              .reduce((sum, a) => sum + Number(a.actualCompletedQty || 0), 0)
          : 0;

        const balanceAvailable =
          grnBatches.length > 0
            ? grnBatches.reduce((sum, b) => sum + Number(b.balanceQty || 0), 0)
            : Math.max(0, totalInward - transferredToPainters);
        const totalIssuedToFloor = Math.max(0, totalInward - balanceAvailable);

        const priority = plantPriorities.find(
          p =>
            (p.grnNo && p.grnNo === grn.grnNo) ||
            (!p.grnNo &&
              p.customer.toLowerCase().trim() === customer.toLowerCase().trim() &&
              p.partCode.toLowerCase().trim() === partCode.toLowerCase().trim())
        );

        const masterJcNo = priority?.linkedJobCardNo || linkedMasterCard?.jobCardNo;
        const openChildCardsCount = masterJcNo
          ? plantJobCards.filter(
              jc =>
                jc.parentJobCardId === masterJcNo &&
                jc.status !== 'Completed' &&
                jc.status !== 'Closed'
            ).length
          : 0;

        const jcOqcReleases = masterJcNo
          ? qualityReleases.filter(r => r.jobCardNo === masterJcNo)
          : [];
        const oqcPassedQty = jcOqcReleases.reduce((sum, r) => sum + Number(r.passedQty || 0), 0);

        const jcPackingSlips = masterJcNo
          ? packingSlips.filter(s => s.jobCardNo === masterJcNo)
          : [];
        const packedQty = jcPackingSlips.reduce(
          (sum, s) => sum + Number(s.packedOkQty ?? s.packedQty ?? 0),
          0
        );
        const dispatchedQty = jcPackingSlips.reduce(
          (sum, s) => sum + Number(s.dispatchedQty || 0),
          0
        );

        const jcGoodQty = Number(linkedMasterCard?.goodQty || 0);
        const jcRejRetQty =
          Number(linkedMasterCard?.rejectQty || 0) +
          Number(linkedMasterCard?.returnRejectionQty || 0);
        const finishedQty = Math.min(
          totalInward,
          Math.max(oqcPassedQty, packedQty, jcGoodQty) + jcRejRetQty
        );

        const hasPriorityOrJc = Boolean(priority || linkedMasterCard);
        const hasFullInwardFinished =
          totalInward > 0 &&
          balanceAvailable <= 0 &&
          finishedQty >= totalInward &&
          openChildCardsCount === 0;
        const isCompletionMarked =
          priority?.status === 'Completed' ||
          linkedMasterCard?.status === 'Completed' ||
          linkedMasterCard?.status === 'Closed' ||
          oqcPassedQty + jcRejRetQty >= totalInward ||
          packedQty + jcRejRetQty >= totalInward;

        const bucket: CockpitSubTab = !hasPriorityOrJc
          ? 'PENDING_PRIORITY'
          : hasFullInwardFinished && isCompletionMarked
            ? 'COMPLETED'
            : 'WORKING';

        let stageLabel = 'Awaiting Priority';
        if (bucket === 'COMPLETED') {
          stageLabel =
            dispatchedQty >= totalInward && totalInward > 0
              ? 'Fully Dispatched'
              : packedQty > 0
                ? 'Packed & Cleared'
                : 'Production Complete';
        } else if (bucket === 'WORKING') {
          if (priority?.priorityLevel === 'HOLD') {
            stageLabel = 'On Hold';
          } else if (balanceAvailable > 0 && finishedQty > 0) {
            stageLabel = 'Partial Running';
          } else if (packedQty > 0 || oqcPassedQty > 0) {
            stageLabel = 'QA / Packing';
          } else if (linkedMasterCard && (linkedMasterCard.sprayedQty > 0 || linkedMasterCard.goodQty > 0)) {
            stageLabel = 'In Production';
          } else if (linkedMasterCard) {
            stageLabel = 'Job Card Active';
          } else {
            stageLabel = 'Priority Assigned';
          }
        }

        return {
          grnNo: grn.grnNo,
          challanNo: grn.invoiceChallanNo,
          receivedDate: grn.receivedDate || grn.date,
          customer,
          partCode,
          partDesc,
          partCount,
          uom,
          totalInward,
          totalIssuedToFloor,
          balanceAvailable,
          finishedQty,
          oqcPassedQty,
          packedQty,
          dispatchedQty,
          bucket,
          stageLabel,
          linkedJobCardNo: masterJcNo,
          priorityRecord: priority,
          vehicleNo: grn.vehicleNo,
          plant: grn.plant
        };
      });
  }, [
    plantGrnList,
    plantJobCards,
    stockBatches,
    painterAssignments,
    qualityReleases,
    packingSlips,
    plantPriorities
  ]);

  const bucketCounts = useMemo(() => {
    return storeStockItems.reduce(
      (acc, item) => {
        acc[item.bucket] += 1;
        return acc;
      },
      { PENDING_PRIORITY: 0, WORKING: 0, COMPLETED: 0 }
    );
  }, [storeStockItems]);

  const partyOptions = useMemo(() => {
    return Array.from(new Set(storeStockItems.map(item => item.customer).filter(Boolean))).sort();
  }, [storeStockItems]);

  const matchesLotFilters = (item: DashboardStoreLotItem, filters: ListFilterState, search: string): boolean => {
    if (filters.party !== 'ALL' && item.customer !== filters.party) return false;
    if (!matchesDateRange(item.receivedDate, filters.fromDate, filters.toDate)) return false;

    if (filters.status === 'UNASSIGNED') {
      if (item.priorityRecord) return false;
    } else if (filters.status !== 'ALL') {
      if (item.priorityRecord?.priorityLevel !== filters.status) return false;
    }

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.customer.toLowerCase().includes(q) ||
      item.partCode.toLowerCase().includes(q) ||
      item.partDesc.toLowerCase().includes(q) ||
      item.grnNo.toLowerCase().includes(q) ||
      (item.challanNo || '').toLowerCase().includes(q) ||
      (item.linkedJobCardNo || '').toLowerCase().includes(q)
    );
  };

  const plantBoothCount = useMemo(
    () => paintingBooths.filter(b => matchesPlant(b.plant, activePlant)).length,
    [paintingBooths, activePlant]
  );

  const plantFinalPartiesCount = useMemo(() => {
    const matchVendorPlant = (p?: string) => !activePlant || activePlant === 'ALL' || !p || p === 'ALL' || matchesPlant(p, activePlant);
    return (
      finalisedVendors.filter(v => matchVendorPlant(v.plant)).length +
      finalisedCustomers.filter(c => matchVendorPlant(c.plant)).length
    );
  }, [finalisedVendors, finalisedCustomers, activePlant]);

  const filteredStoreStockItems = useMemo(() => {
    return storeStockItems.filter(
      item => item.bucket === operationsBucket && matchesLotFilters(item, listFilters, prioritySearch)
    );
  }, [storeStockItems, operationsBucket, listFilters, prioritySearch]);

  const activeFilterCount = countActiveFilters(listFilters);

  const handleOpenPriorityModal = (stockItem: DashboardStoreLotItem) => {
    setSelectedStockForPriority(stockItem);
    const existing = stockItem.priorityRecord;
    if (existing) {
      setPriorityLevelInput(existing.priorityLevel);
      setTargetDateInput(existing.targetDate || new Date().toISOString().split('T')[0]);
      setTargetShiftInput(existing.targetShift || 'General Day Shift (08:30 - 18:30)');
      setInstructionsInput(existing.plantHeadRemarks || '');
    } else {
      setPriorityLevelInput('P1_URGENT');
      setTargetDateInput(new Date().toISOString().split('T')[0]);
      setTargetShiftInput('General Day Shift (08:30 - 18:30)');
      setInstructionsInput(`Critical batch order for ${stockItem.customer}. Run as planned priority.`);
    }
    const saved = readFormDraft<{
      priorityLevelInput?: ProductionPriorityLevel;
      targetDateInput?: string;
      targetShiftInput?: ShiftType;
      instructionsInput?: string;
    }>(`priority_modal::${stockItem.grnNo}`);
    if (saved) {
      if (saved.priorityLevelInput) setPriorityLevelInput(saved.priorityLevelInput);
      if (typeof saved.targetDateInput === 'string') setTargetDateInput(saved.targetDateInput);
      if (saved.targetShiftInput) setTargetShiftInput(saved.targetShiftInput);
      if (typeof saved.instructionsInput === 'string') setInstructionsInput(saved.instructionsInput);
    }
    setShowPriorityModal(true);
  };

  useEffect(() => {
    if (!showPriorityModal || !selectedStockForPriority) return;
    writeFormDraft(`priority_modal::${selectedStockForPriority.grnNo}`, {
      priorityLevelInput,
      targetDateInput,
      targetShiftInput,
      instructionsInput,
    });
  }, [
    showPriorityModal,
    selectedStockForPriority,
    priorityLevelInput,
    targetDateInput,
    targetShiftInput,
    instructionsInput,
  ]);

  const handleSavePriority = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStockForPriority) return;

    const assignedManager =
      selectedStockForPriority.priorityRecord?.assignedToProductionManager || 'Production Floor Team';
    const resolvedPlant: PlantLocation =
      activePlant === 'ALL' ? selectedStockForPriority.plant || 'Haridwar' : activePlant;

    const res = assignProductionPriority({
      grnNo: selectedStockForPriority.grnNo,
      challanNo: selectedStockForPriority.challanNo,
      customer: selectedStockForPriority.customer,
      partCode: selectedStockForPriority.partCode,
      partDescription: selectedStockForPriority.partDesc,
      availableQty: selectedStockForPriority.balanceAvailable,
      uom: selectedStockForPriority.uom,
      priorityLevel: priorityLevelInput,
      targetDate: targetDateInput,
      targetShift: targetShiftInput,
      assignedToProductionManager: assignedManager,
      plantHeadRemarks:
        instructionsInput.trim() ||
        `Priority ${PRIORITY_LABEL_MAP[priorityLevelInput]} directive for ${selectedStockForPriority.customer} (${selectedStockForPriority.partCode}).`,
      assignedBy: `${currentUser.name} (${currentUser.roleTitle})`,
      plant: resolvedPlant
    });

    clearFormDraft(`priority_modal::${selectedStockForPriority.grnNo}`);
    setShowPriorityModal(false);
    if (!res) {
      setToastState({
        type: 'error',
        message: `Blocked: GRN ${selectedStockForPriority.grnNo} requires 100% GRN and IQC clearance verification.`
      });
      return;
    }

    setToastState({
      type: 'success',
      message: `Priority locked & Master Job Card (${res.jobCard.jobCardNo}) scheduled for ${selectedStockForPriority.customer}.`
    });
  };

  const selectedModalPlant = selectedStockForPriority
    ? activePlant === 'ALL'
      ? selectedStockForPriority.plant || 'N/A'
      : activePlant
    : 'N/A';

  return (
    <div className="space-y-4">
      {isPlantDayClosed && (
        <div className="px-4 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <Moon className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>EOD Closed ({activePlant === 'ALL' ? 'All Plants' : activePlant}) — Floor priority actions resume next shift.</span>
        </div>
      )}

      {/* Executive Cockpit Top Module Pill Bar (Hidden when Staff Top Workflow Bar handles navigation) */}
      {!isStaffWorkflowMode(currentUser) && (
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {allowedCockpitSections.includes('OPERATIONS') && (
          <button
            type="button"
            onClick={() => handleSelectSection('OPERATIONS')}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              cockpitSection === 'OPERATIONS'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
            }`}
          >
            <Layers className={`w-3.5 h-3.5 ${cockpitSection === 'OPERATIONS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Operations</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                cockpitSection === 'OPERATIONS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
              }`}
            >
              {bucketCounts.PENDING_PRIORITY + bucketCounts.WORKING}
            </span>
          </button>
        )}

        {allowedCockpitSections.includes('BOOTH_FLEET') && (
          <button
            type="button"
            onClick={() => handleSelectSection('BOOTH_FLEET')}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              cockpitSection === 'BOOTH_FLEET'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
            }`}
          >
            <Settings className={`w-3.5 h-3.5 ${cockpitSection === 'BOOTH_FLEET' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Booth &amp; Painter Fleet</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                cockpitSection === 'BOOTH_FLEET' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
              }`}
            >
              {plantBoothCount}
            </span>
          </button>
        )}

        {allowedCockpitSections.includes('FINAL_PARTIES') && (
          <button
            type="button"
            onClick={() => handleSelectSection('FINAL_PARTIES')}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              cockpitSection === 'FINAL_PARTIES'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
            }`}
          >
            <Building2 className={`w-3.5 h-3.5 ${cockpitSection === 'FINAL_PARTIES' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Final Parties</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                cockpitSection === 'FINAL_PARTIES' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
              }`}
            >
              {plantFinalPartiesCount}
            </span>
          </button>
        )}
      </div>
      )}

      {cockpitSection === 'BOOTH_FLEET' ? (
        <BoothPainterFleetPanel onNavigateTab={onNavigateTab} />
      ) : cockpitSection === 'FINAL_PARTIES' ? (
        <FinalPartiesPanel />
      ) : (
        <>
      {isSupervisorRole && absentLinkedStaff.length > 0 && !hideAttendanceGuard && (
        <div className="bg-[#faf7ed] border border-[#f4e5be] rounded-[20px] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#17191c]">
                  Smart Guard: {absentLinkedStaff.length} ERP Role Holder{absentLinkedStaff.length === 1 ? '' : 's'} Absent Today
                </span>
                <span className="text-[11px] text-[#777b86]">
                  (No Face Punch IN yet — assign backup or cover pending lots)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {absentLinkedStaff.slice(0, 6).map(item => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-rose-200 text-[11px] font-medium text-[#17191c]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    <span className="font-semibold">{item.name}</span>
                    <span className="text-[#777b86]">({item.roleLabel})</span>
                  </span>
                ))}
                {absentLinkedStaff.length > 6 && (
                  <span className="text-[11px] text-[#8a6521] font-semibold">
                    +{absentLinkedStaff.length - 6} more
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {canAccessPortalTab(currentUser, 'hr_leave') && (
              <button
                type="button"
                onClick={() => onNavigateTab('hr_leave')}
                className="px-3 py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#17191c] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <Clock className="w-3 h-3 text-[#c09748]" />
                <span>HR Attendance</span>
              </button>
            )}
            {currentUser.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() => onNavigateTab('user_management')}
                className="px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <Users className="w-3 h-3" />
                <span>Users &amp; Backup</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setHideAttendanceGuard(true)}
              title="Dismiss for now"
              className="p-1.5 rounded-full hover:bg-[#f4e5be]/50 text-[#777b86] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification (Lucide Semantic Icons, Zero Raw Emojis) */}
      {toastState && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-full shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toastState.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-white text-[#17191c] border-[#f4e5be]'
          }`}
        >
          {toastState.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#8a6521] shrink-0" />
          )}
          <span>{toastState.message}</span>
        </div>
      )}

      {/* 2. Unified Store Material Priority Container */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        {/* Toolbar: Unified Sub-Tab Segmented Capsule + Search + Filters + Production Queue CTA */}
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
          <div className="order-1 flex items-center gap-2 min-w-0 max-w-full">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#fafafb] border border-[#ececec] overflow-x-auto no-scrollbar max-w-full">
              {(
                [
                  {
                    id: 'PENDING_PRIORITY' as CockpitSubTab,
                    label: 'Pending Priority',
                    count: bucketCounts.PENDING_PRIORITY,
                    icon: Clock
                  },
                  {
                    id: 'WORKING' as CockpitSubTab,
                    label: 'Working',
                    count: bucketCounts.WORKING,
                    icon: Zap
                  },
                  {
                    id: 'COMPLETED' as CockpitSubTab,
                    label: 'Completed',
                    count: bucketCounts.COMPLETED,
                    icon: CheckCircle2
                  }
                ] as const
              ).map(tab => {
                const Icon = tab.icon;
                const isActive = operationsBucket === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOperationsBucket(tab.id)}
                    className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
                      isActive
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                        : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                        isActive ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 md:max-w-sm md:ml-auto flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="w-3.5 h-3.5 text-[#777b86]" />
              </div>
              <input
                type="text"
                value={prioritySearch}
                onChange={e => setPrioritySearch(e.target.value)}
                placeholder="Search party, GRN, part code, JC..."
                style={{ paddingLeft: '32px' }}
                className="w-full h-8 pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748] focus:bg-white transition"
              />
              {prioritySearch && (
                <button
                  type="button"
                  onClick={() => setPrioritySearch('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <FilterToggleButton
              isOpen={isFilterModalOpen}
              onToggle={() => setIsFilterModalOpen(true)}
              activeCount={activeFilterCount}
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('jobcards')}
            className="order-2 md:order-3 h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <span className="hidden sm:inline">Production Queue</span>
            <span className="sm:hidden">Queue</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#8a6521]" />
          </button>
        </div>

        <ActiveFilterChips
          filters={listFilters}
          onChange={setListFilters}
          onOpenFilter={() => setIsFilterModalOpen(true)}
          statusOptions={PRIORITY_FILTER_OPTIONS}
        />

        <div className="p-3 sm:p-4">
          {filteredStoreStockItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-xs text-[#777b86]">
                {activeFilterCount > 0 || prioritySearch.trim() !== ''
                  ? 'No Store lots match the current filter in this tab.'
                  : operationsBucket === 'PENDING_PRIORITY'
                    ? 'All IQC-cleared lots already have Production Priority set.'
                    : operationsBucket === 'WORKING'
                      ? 'No lots are currently running in Working stage.'
                      : 'No fully completed lots yet (partial lots stay in Working until 100% finish).'}
              </p>
              {(activeFilterCount > 0 || prioritySearch.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setListFilters(DEFAULT_LIST_FILTERS);
                    setPrioritySearch('');
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                >
                  Clear Search &amp; Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop 5-Column Zero-Wrap Table */}
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[24%]">GRN &amp; PRIORITY</th>
                      <th className="py-2.5 px-2.5 w-[12%]">REC. DATE</th>
                      <th className="py-2.5 px-3 w-[26%]">CUSTOMER</th>
                      <th className="py-2.5 px-2.5 w-[15%] text-right">
                        {operationsBucket === 'PENDING_PRIORITY'
                          ? 'STORE QTY'
                          : operationsBucket === 'WORKING'
                            ? 'PROGRESS / BAL'
                            : 'COMPLETED QTY'}
                      </th>
                      <th className="py-2.5 px-3 w-[23%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredStoreStockItems.map(item => {
                      const prio = item.priorityRecord;
                      const isP1 = prio?.priorityLevel === 'P1_URGENT';
                      const isP2 = prio?.priorityLevel === 'P2_HIGH';
                      const isHold = prio?.priorityLevel === 'HOLD';
                      const prioTag = !prio ? 'New' : isP1 ? 'P1' : isP2 ? 'P2' : isHold ? 'Hold' : 'P3';
                      const prioTagClass = !prio
                        ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                        : isP1
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : isP2
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : isHold
                              ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]';

                      return (
                        <tr key={item.grnNo} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{item.grnNo}</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-bold border shrink-0 ${prioTagClass}`}>
                                {prioTag}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {formatDateDDMMYYYY(item.receivedDate) || 'N/A'}
                          </td>
                          <td
                            className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate"
                            title={`${item.customer} — ${item.partCode} (${item.partDesc || 'N/A'})${
                              item.linkedJobCardNo ? ` • ${item.linkedJobCardNo}` : ''
                            }`}
                          >
                            {item.customer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                            {operationsBucket === 'WORKING' ? (
                              <div className="leading-tight">
                                <div>
                                  <span className="text-[#8a6521]">{item.finishedQty.toLocaleString('en-IN')}</span> /{' '}
                                  {item.totalInward.toLocaleString('en-IN')} {item.uom}
                                </div>
                                <div className="text-[10px] font-normal text-[#777b86]">
                                  Bal: {item.balanceAvailable.toLocaleString('en-IN')} • {item.stageLabel}
                                </div>
                              </div>
                            ) : operationsBucket === 'COMPLETED' ? (
                              <div className="leading-tight">
                                <div className="text-[#8a6521]">
                                  {item.totalInward.toLocaleString('en-IN')} / {item.totalInward.toLocaleString('en-IN')} {item.uom}
                                </div>
                                <div className="text-[10px] font-normal text-[#777b86]">{item.stageLabel}</div>
                              </div>
                            ) : (
                              <span>
                                {item.balanceAvailable.toLocaleString('en-IN')} {item.uom}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectingLot(item)}
                                title="View Store Lot & Priority Details"
                                className="px-2.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span className="hidden xl:inline">Details</span>
                              </button>
                              {operationsBucket !== 'COMPLETED' && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPriorityModal(item)}
                                  className={`px-2.5 lg:px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 border ${
                                    prio
                                      ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                                      : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                                  }`}
                                >
                                  <Flag className="w-3 h-3 text-[#c09748]" />
                                  <span>{prio ? 'Edit Priority' : 'Set Priority'}</span>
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

              {/* Mobile & Tablet Cards (<1024px) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredStoreStockItems.map(item => {
                  const prio = item.priorityRecord;
                  const isP1 = prio?.priorityLevel === 'P1_URGENT';
                  const isP2 = prio?.priorityLevel === 'P2_HIGH';
                  const isHold = prio?.priorityLevel === 'HOLD';
                  const prioTag = !prio ? 'Unassigned' : PRIORITY_LABEL_MAP[prio.priorityLevel];
                  const prioTagClass = !prio
                    ? 'bg-white text-[#777b86] border-[#ececec]'
                    : isP1
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : isP2
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : isHold
                          ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                          : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]';

                  return (
                    <div
                      key={item.grnNo}
                      className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">{item.grnNo}</span>
                          <span className={`px-2 py-0.2 rounded-full text-[9.5px] font-mono font-bold border shrink-0 ${prioTagClass}`}>
                            {prioTag}
                          </span>
                        </div>
                        <span className="font-mono text-[10.5px] text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(item.receivedDate) || 'N/A'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#17191c] truncate">{item.customer}</span>
                        <span className="font-mono font-bold text-[#17191c] shrink-0">
                          {operationsBucket === 'PENDING_PRIORITY'
                            ? `${item.balanceAvailable.toLocaleString('en-IN')} ${item.uom}`
                            : `${item.finishedQty.toLocaleString('en-IN')} / ${item.totalInward.toLocaleString('en-IN')} ${item.uom}`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ececec]">
                        <span className="text-[11px] font-mono text-[#8a6521] truncate">
                          {operationsBucket === 'PENDING_PRIORITY'
                            ? item.partCode
                            : `${item.partCode} • ${item.stageLabel}`}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setInspectingLot(item)}
                            className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 active:scale-95 transition"
                          >
                            <Eye className="w-3 h-3 text-[#c09748]" />
                            <span>Details</span>
                          </button>
                          {operationsBucket !== 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => handleOpenPriorityModal(item)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 border active:scale-95 transition ${
                                prio
                                  ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                                  : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                              }`}
                            >
                              <Flag className="w-3 h-3 text-[#c09748]" />
                              <span>{prio ? 'Edit' : 'Set'}</span>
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
      </div>

      {/* Unified ListFilterModal (Party, Received Date, Priority) */}
      <ListFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        filters={listFilters}
        onApply={next => setListFilters(next)}
        title="Filter Store Material Lots"
        partyOptions={partyOptions}
        partyLabel="Customer"
        showDateFilter
        dateLabel="GRN Received Date"
        statusLabel="Priority Queue"
        statusOptions={PRIORITY_FILTER_OPTIONS}
        getMatchCount={draft =>
          storeStockItems.filter(
            item => item.bucket === operationsBucket && matchesLotFilters(item, draft, prioritySearch)
          ).length
        }
      />

      {/* Lot Details Inspection Modal (Canonical RecordDetailsModal) */}
      {inspectingLot && (
        <RecordDetailsModal
          isOpen={Boolean(inspectingLot)}
          onClose={() => setInspectingLot(null)}
          title="Store Stock Lot & Priority Details"
          refNo={inspectingLot.grnNo}
          statusBadge={{
            label: inspectingLot.priorityRecord
              ? PRIORITY_LABEL_MAP[inspectingLot.priorityRecord.priorityLevel]
              : 'Unassigned',
            tone: getPriorityBadgeTone(inspectingLot.priorityRecord?.priorityLevel)
          }}
          subtitle={`${inspectingLot.customer} • ${inspectingLot.partCode}`}
          heroSlots={[
            { label: 'Received Date', value: formatDateDDMMYYYY(inspectingLot.receivedDate) || 'N/A', mono: true },
            { label: 'Challan No', value: inspectingLot.challanNo || 'N/A', mono: true, tone: 'gold' },
            { label: 'Vehicle No', value: inspectingLot.vehicleNo || 'N/A', mono: true },
            {
              label: 'Plant Unit',
              value: activePlant === 'ALL' ? inspectingLot.plant || 'N/A' : activePlant,
              mono: true
            }
          ]}
          metadataFields={[
            { label: 'Customer', value: inspectingLot.customer || 'N/A' },
            { label: 'Part Code', value: inspectingLot.partCode || 'N/A', mono: true, tone: 'gold' },
            { label: 'Material Description', value: inspectingLot.partDesc || 'N/A' },
            { label: 'GRN No', value: inspectingLot.grnNo, mono: true },
            {
              label: 'Total Inward',
              value: `${inspectingLot.totalInward.toLocaleString('en-IN')} ${inspectingLot.uom}`,
              mono: true
            },
            {
              label: 'Issued to Floor',
              value: `${inspectingLot.totalIssuedToFloor.toLocaleString('en-IN')} ${inspectingLot.uom}`,
              mono: true
            },
            {
              label: 'Available Balance',
              value: `${inspectingLot.balanceAvailable.toLocaleString('en-IN')} ${inspectingLot.uom}`,
              mono: true,
              tone: inspectingLot.balanceAvailable > 0 ? 'emerald' : 'default'
            },
            {
              label: 'Finished Progress',
              value: `${inspectingLot.finishedQty.toLocaleString('en-IN')} / ${inspectingLot.totalInward.toLocaleString('en-IN')} ${inspectingLot.uom}`,
              mono: true,
              tone: inspectingLot.bucket === 'COMPLETED' ? 'emerald' : 'gold'
            },
            { label: 'Current Stage', value: inspectingLot.stageLabel },
            { label: 'Linked Master Job Card', value: inspectingLot.linkedJobCardNo || 'Unlaunched', mono: true },
            ...(inspectingLot.priorityRecord
              ? [
                  {
                    label: 'Target Completion Date',
                    value: formatDateDDMMYYYY(inspectingLot.priorityRecord.targetDate) || 'N/A',
                    mono: true
                  },
                  {
                    label: 'Assigned Shift',
                    value: inspectingLot.priorityRecord.targetShift || 'N/A'
                  },
                  {
                    label: 'Assigned By',
                    value: inspectingLot.priorityRecord.assignedBy || 'N/A'
                  }
                ]
              : [])
          ]}
          remarksLabel="Plant Head Floor Directive"
          remarks={
            inspectingLot.priorityRecord?.plantHeadRemarks ||
            'No production floor directive recorded for this store lot yet.'
          }
          actions={
            inspectingLot.bucket === 'COMPLETED'
              ? []
              : [
                  {
                    label: inspectingLot.priorityRecord ? 'Edit Priority' : 'Set Priority',
                    icon: <Flag className="w-3.5 h-3.5" />,
                    variant: 'gold',
                    onClick: () => {
                      const targetLot = inspectingLot;
                      setInspectingLot(null);
                      handleOpenPriorityModal(targetLot);
                    }
                  }
                ]
          }
        />
      )}

      {/* Priority Assignment Modal (PK-OS Sticky Header + QCBusinessDetailsCard + Sticky Footer) */}
      {showPriorityModal && selectedStockForPriority && (
        <div
          className="fixed inset-0 z-50 bg-[#17191c]/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-6"
        >
          <div
            className="bg-white rounded-t-[24px] sm:rounded-[24px] w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl border border-[#ececec] animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Sticky Header */}
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[#ececec] bg-white flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] text-[10px] font-mono font-bold border border-[#f4e5be] uppercase tracking-wider">
                    Plant Head Directive
                  </span>
                  <span className="text-[11px] font-mono text-[#777b86]">
                    GRN: {selectedStockForPriority.grnNo}
                  </span>
                </div>
                <h3 className="font-serif font-normal text-lg sm:text-xl text-[#17191c] tracking-tight">
                  Assign Production Priority &amp; Floor Directive
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setShowPriorityModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] flex items-center justify-center cursor-pointer transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePriority} className="flex-1 min-h-0 flex flex-col">
              {/* Internal Scrollable Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5 text-xs">
                <QCBusinessDetailsCard
                  heroFields={[
                    {
                      label: 'Received Date',
                      value: formatDateDDMMYYYY(selectedStockForPriority.receivedDate) || 'N/A',
                      mono: true
                    },
                    {
                      label: 'Challan No',
                      value: selectedStockForPriority.challanNo || 'N/A',
                      mono: true,
                      tone: 'gold'
                    },
                    {
                      label: 'Vehicle No',
                      value: selectedStockForPriority.vehicleNo || 'N/A',
                      mono: true
                    },
                    {
                      label: 'Plant Unit',
                      value: selectedModalPlant,
                      mono: true
                    }
                  ]}
                  detailFields={[
                    { label: 'Customer', value: selectedStockForPriority.customer || 'N/A' },
                    { label: 'Part Code', value: selectedStockForPriority.partCode || 'N/A', mono: true, gold: true },
                    { label: 'Material Description', value: selectedStockForPriority.partDesc || 'N/A' },
                    { label: 'GRN No', value: selectedStockForPriority.grnNo, mono: true },
                    {
                      label: 'Total Inward',
                      value: `${selectedStockForPriority.totalInward.toLocaleString('en-IN')} ${selectedStockForPriority.uom}`,
                      mono: true
                    },
                    {
                      label: 'Issued to Floor',
                      value: `${selectedStockForPriority.totalIssuedToFloor.toLocaleString('en-IN')} ${selectedStockForPriority.uom}`,
                      mono: true
                    },
                    {
                      label: 'Available Balance',
                      value: `${selectedStockForPriority.balanceAvailable.toLocaleString('en-IN')} ${selectedStockForPriority.uom}`,
                      mono: true,
                      gold: true
                    },
                    {
                      label: 'Linked Job Card',
                      value: selectedStockForPriority.linkedJobCardNo || 'Auto-Create on Lock',
                      mono: true
                    }
                  ]}
                />

                {/* Priority Level Selector */}
                <div>
                  <label className="block text-[10px] font-bold text-[#777b86] uppercase mb-2 font-mono tracking-wider">
                    Select Production Priority Level *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPriorityLevelInput('P1_URGENT')}
                      className={`p-3 rounded-[16px] border text-left cursor-pointer transition flex flex-col justify-between ${
                        priorityLevelInput === 'P1_URGENT'
                          ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-400/25'
                          : 'bg-[#fafafb] border-[#ececec] hover:border-rose-300'
                      }`}
                    >
                      <div className="font-bold text-rose-800 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                        <span>P1 - Urgent</span>
                      </div>
                      <p className="text-[10.5px] text-rose-700 mt-1">Line stoppage risk / Immediate run</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPriorityLevelInput('P2_HIGH')}
                      className={`p-3 rounded-[16px] border text-left cursor-pointer transition flex flex-col justify-between ${
                        priorityLevelInput === 'P2_HIGH'
                          ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/25'
                          : 'bg-[#fafafb] border-[#ececec] hover:border-amber-300'
                      }`}
                    >
                      <div className="font-bold text-amber-800 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-600" />
                        <span>P2 - High</span>
                      </div>
                      <p className="text-[10.5px] text-amber-700 mt-1">Next in queue after urgent lot</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPriorityLevelInput('P3_NORMAL')}
                      className={`p-3 rounded-[16px] border text-left cursor-pointer transition flex flex-col justify-between ${
                        priorityLevelInput === 'P3_NORMAL'
                          ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-400/25'
                          : 'bg-[#fafafb] border-[#ececec] hover:border-blue-300'
                      }`}
                    >
                      <div className="font-bold text-blue-800 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-blue-600" />
                        <span>P3 - Standard</span>
                      </div>
                      <p className="text-[10.5px] text-blue-700 mt-1">Standard FIFO sequence batch</p>
                    </button>
                  </div>
                </div>

                {/* Target Completion Date & Shift */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[10px] font-bold text-[#777b86] uppercase mb-1.5 font-mono tracking-wider">
                      Target Completion Date *
                    </label>
                    <PaintkingDatePicker
                      value={targetDateInput}
                      onChange={setTargetDateInput}
                      placeholder="DD-MM-YYYY"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-[#777b86] uppercase mb-1.5 font-mono tracking-wider">
                      Target Production Shift
                    </label>
                    <select
                      value={targetShiftInput}
                      onChange={e => setTargetShiftInput(e.target.value as ShiftType)}
                      className="w-full h-9.5 px-3.5 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-medium text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white transition cursor-pointer"
                    >
                      {SHIFT_OPTIONS.map(shift => (
                        <option key={shift} value={shift}>
                          {shift}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Directive Notes */}
                <div>
                  <label className="block text-[10px] font-bold text-[#777b86] uppercase mb-1.5 font-mono tracking-wider">
                    Floor Directives for Production Team *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={instructionsInput}
                    onChange={e => setInstructionsInput(e.target.value)}
                    placeholder="e.g. Urgent OEM delivery. Confirm shade & booth before starting shift."
                    className="w-full p-3 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:border-[#c09748] focus:bg-white focus:outline-none resize-none leading-relaxed transition"
                  />
                </div>
              </div>

              {/* Sticky 1-Row Modal Footer */}
              <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-[#ececec] bg-[#fafafb] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPriorityModal(false)}
                  className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer transition active:scale-95"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition active:scale-95"
                >
                  <Send className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Lock Priority &amp; Launch Job Card</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
