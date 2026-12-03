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
import { matchesPlant } from '../utils/portalAuth';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { isChemicalConsumable } from '../utils/stockEngine';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Layers,
  Moon,
  Search,
  Send,
  Sun,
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
    plantHeadPriorities = [],
    assignProductionPriority,
    currentUser,
    activePlant,
    isPlantDayClosed
  } = usePortalStore();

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
          linkedJobCardNo: priority?.linkedJobCardNo || linkedMasterCard?.jobCardNo,
          priorityRecord: priority,
          vehicleNo: grn.vehicleNo,
          plant: grn.plant
        };
      });
  }, [plantGrnList, plantJobCards, stockBatches, painterAssignments, plantPriorities]);

  const partyOptions = useMemo(() => {
    return Array.from(new Set(storeStockItems.map(item => item.customer).filter(Boolean))).sort();
  }, [storeStockItems]);

  const p1Count = storeStockItems.filter(s => s.priorityRecord?.priorityLevel === 'P1_URGENT').length;
  const p2Count = storeStockItems.filter(s => s.priorityRecord?.priorityLevel === 'P2_HIGH').length;
  const p3Count = storeStockItems.filter(s => s.priorityRecord?.priorityLevel === 'P3_NORMAL').length;
  const unassignedCount = storeStockItems.filter(s => !s.priorityRecord).length;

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

  const filteredStoreStockItems = useMemo(() => {
    return storeStockItems.filter(item => matchesLotFilters(item, listFilters, prioritySearch));
  }, [storeStockItems, listFilters, prioritySearch]);

  const activeFilterCount = countActiveFilters(listFilters);

  const handleSelectPriorityPill = (status: 'ALL' | 'P1_URGENT' | 'P2_HIGH' | 'P3_NORMAL' | 'UNASSIGNED') => {
    setListFilters(prev => ({ ...prev, status }));
  };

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
    setShowPriorityModal(true);
  };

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

  const masterJobCards = plantJobCards.filter(
    j => j.jobCardType === 'master' || (!j.jobCardType && !j.parentJobCardId)
  );
  const plantActivePaintersCount = new Set(
    painterAssignments
      .filter(a => masterJobCards.some(mc => mc.jobCardNo === a.masterJobCardNo || mc.jobCardNo === a.masterJobCardId))
      .map(a => a.painterId || a.painterName)
  ).size;

  const selectedModalPlant = selectedStockForPriority
    ? activePlant === 'ALL'
      ? selectedStockForPriority.plant || 'N/A'
      : activePlant
    : 'N/A';

  return (
    <div className="space-y-6">
      {/* 1. Editorial Operations Header */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#ececec] shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#faf3e0] text-[#8a6521] text-[10px] font-mono uppercase tracking-widest font-bold border border-[#f4e5be]">
                PK-OPS-DSH-001 • {activePlant === 'ALL' ? 'ALL PLANTS' : `${activePlant.toUpperCase()} UNIT`}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                  isPlantDayClosed
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {isPlantDayClosed ? (
                  <>
                    <Moon className="w-3 h-3 text-rose-600" />
                    <span>EOD Closed</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-3 h-3 text-emerald-600" />
                    <span>Day Shift Active (08:30 – 18:30)</span>
                  </>
                )}
              </span>
              <span className="text-[11px] font-mono text-[#777b86]">
                {currentUser.name} ({currentUser.roleTitle})
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-serif font-normal tracking-tight text-[#17191c]">
              {activePlant === 'ALL' ? 'Enterprise' : activePlant} Operations Cockpit
            </h1>
            <p className="text-xs text-[#777b86]">
              Plant Head Priority Command — schedule IQC-cleared Party Material GRNs directly into Production Master Job Cards.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 bg-[#fafafb] border border-[#ececec] rounded-[18px] p-3 text-center shrink-0">
            <div className="px-2.5">
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-[#777b86]">Store Lots</div>
              <div className="text-lg font-serif text-[#17191c] mt-0.5">{storeStockItems.length}</div>
            </div>
            <div className="px-2.5 border-x border-[#ececec]">
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-[#8a6521]">Master Cards</div>
              <div className="text-lg font-serif text-[#8a6521] mt-0.5">{masterJobCards.length}</div>
            </div>
            <div className="px-2.5">
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-[#777b86]">Painters Active</div>
              <div className="text-lg font-serif text-emerald-700 mt-0.5">{plantActivePaintersCount}</div>
            </div>
          </div>
        </div>
      </div>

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

      {/* 2. Store Material Stock & Production Priority Allocator */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#ececec] shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#ececec]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-[#c09748]" />
              <span className="text-[10.5px] font-mono font-bold uppercase tracking-widest text-[#8a6521] bg-[#faf3e0] px-2.5 py-0.5 rounded-full border border-[#f4e5be]">
                Plant Head Scheduler • {currentUser.name}
              </span>
              <span className="text-[11px] font-mono text-[#777b86]">
                IQC-Cleared Party Stock → Auto Master Job Card
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-serif font-normal text-[#17191c] tracking-tight">
              Store Material Stock &amp; Production Priority Allocator
            </h2>
            <p className="text-xs text-[#777b86]">
              All IQC-cleared Party Material GRNs ready in Store. Assigning priority automatically launches a Master Job Card to the Production queue.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('jobcards')}
            className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap self-start md:self-auto shrink-0"
          >
            <span>View Production Queue</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#8a6521]" />
          </button>
        </div>

        {/* Interactive Priority KPI Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <button
            type="button"
            onClick={() => handleSelectPriorityPill('ALL')}
            className={`p-3.5 rounded-[18px] border text-left cursor-pointer transition flex flex-col justify-between ${
              listFilters.status === 'ALL'
                ? 'bg-[#faf7ed] border-[#c09748] ring-1 ring-[#c09748]/30 shadow-2xs'
                : 'bg-[#fafafb] border-[#ececec] hover:border-[#c09748]'
            }`}
          >
            <span className="text-[10px] font-bold text-[#8a6521] uppercase font-mono tracking-wider">All Party Lots</span>
            <div className="text-xl font-serif font-normal text-[#17191c] mt-1">{storeStockItems.length} Lots</div>
            <span className="text-[10.5px] text-[#777b86]">GRN &amp; IQC Cleared</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPriorityPill('P1_URGENT')}
            className={`p-3.5 rounded-[18px] border text-left cursor-pointer transition flex flex-col justify-between ${
              listFilters.status === 'P1_URGENT'
                ? 'bg-rose-50 border-rose-300 ring-1 ring-rose-300/40 shadow-2xs'
                : 'bg-white border-[#ececec] hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10px] font-bold text-rose-800 uppercase font-mono flex items-center gap-1.5">
                <AlertTriangle className="w-3 h-3 text-rose-600" />
                <span>P1 Urgent</span>
              </span>
              <span className="text-[9.5px] font-mono font-bold bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded-full">Risk</span>
            </div>
            <div className="text-xl font-serif font-normal text-rose-700 mt-1">{p1Count} Batches</div>
            <span className="text-[10.5px] text-rose-700">Immediate Shift Run</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPriorityPill('P2_HIGH')}
            className={`p-3.5 rounded-[18px] border text-left cursor-pointer transition flex flex-col justify-between ${
              listFilters.status === 'P2_HIGH'
                ? 'bg-amber-50 border-amber-300 ring-1 ring-amber-300/40 shadow-2xs'
                : 'bg-white border-[#ececec] hover:border-amber-300'
            }`}
          >
            <span className="text-[10px] font-bold text-amber-800 uppercase font-mono flex items-center gap-1.5">
              <Zap className="w-3 h-3 text-amber-600" />
              <span>P2 High</span>
            </span>
            <div className="text-xl font-serif font-normal text-amber-800 mt-1">{p2Count} Batches</div>
            <span className="text-[10.5px] text-amber-700">Next In-Line Queue</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPriorityPill('P3_NORMAL')}
            className={`p-3.5 rounded-[18px] border text-left cursor-pointer transition flex flex-col justify-between ${
              listFilters.status === 'P3_NORMAL'
                ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-300/40 shadow-2xs'
                : 'bg-white border-[#ececec] hover:border-blue-300'
            }`}
          >
            <span className="text-[10px] font-bold text-blue-800 uppercase font-mono flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-blue-600" />
              <span>P3 Standard</span>
            </span>
            <div className="text-xl font-serif font-normal text-blue-800 mt-1">{p3Count} Batches</div>
            <span className="text-[10.5px] text-blue-700">Standard FIFO Flow</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectPriorityPill('UNASSIGNED')}
            className={`p-3.5 rounded-[18px] border text-left cursor-pointer transition flex flex-col justify-between ${
              listFilters.status === 'UNASSIGNED'
                ? 'bg-[#f2f2f3] border-[#a3a6af] ring-1 ring-[#a3a6af]/40 shadow-2xs'
                : 'bg-white border-[#ececec] hover:border-[#c09748]'
            }`}
          >
            <span className="text-[10px] font-bold text-[#777b86] uppercase font-mono flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-[#777b86]" />
              <span>Unassigned</span>
            </span>
            <div className="text-xl font-serif font-normal text-[#17191c] mt-1">{unassignedCount} Lots</div>
            <span className="text-[10.5px] text-[#777b86]">Awaiting Priority</span>
          </button>
        </div>

        {/* Unified Search, Filter Trigger & Count Bar */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-1 max-w-lg">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#777b86] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={prioritySearch}
                  onChange={e => setPrioritySearch(e.target.value)}
                  placeholder="Search party, part code, GRN, challan, or JC number..."
                  className="w-full h-9 pl-9 pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus:border-[#c09748] focus:bg-white transition"
                />
                {prioritySearch && (
                  <button
                    type="button"
                    onClick={() => setPrioritySearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777b86] hover:text-[#17191c] cursor-pointer"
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

            <div className="flex items-center gap-2 text-[11px] font-mono text-[#777b86]">
              {(activeFilterCount > 0 || prioritySearch.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setListFilters(DEFAULT_LIST_FILTERS);
                    setPrioritySearch('');
                  }}
                  className="px-3 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold transition cursor-pointer inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
              <span>
                Showing <strong className="text-[#17191c]">{filteredStoreStockItems.length}</strong> of{' '}
                <strong className="text-[#17191c]">{storeStockItems.length}</strong> Store lots
              </span>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div className="rounded-[16px] overflow-hidden border border-[#ececec]">
              <ActiveFilterChips
                filters={listFilters}
                onChange={setListFilters}
                onOpenFilter={() => setIsFilterModalOpen(true)}
                statusOptions={PRIORITY_FILTER_OPTIONS}
              />
            </div>
          )}
        </div>

        {/* Desktop 5-Column Priority Queue Table (PK-OS Standard) */}
        <div className="hidden lg:block overflow-x-auto border border-[#ececec] rounded-[20px]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#fafafb] text-[#777b86] font-bold uppercase text-[10.5px] tracking-wider border-b border-[#ececec]">
                <th className="py-2.5 px-4">Party &amp; Material</th>
                <th className="py-2.5 px-3 whitespace-nowrap">GRN &amp; Challan</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Store Stock</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Priority &amp; Master Card</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ececec] text-[#17191c]">
              {filteredStoreStockItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-[#777b86]">
                    No IQC-cleared Party Material lots match the current filter.
                  </td>
                </tr>
              ) : (
                filteredStoreStockItems.map(item => {
                  const prio = item.priorityRecord;
                  const isP1 = prio?.priorityLevel === 'P1_URGENT';
                  const isP2 = prio?.priorityLevel === 'P2_HIGH';
                  const isP3 = prio?.priorityLevel === 'P3_NORMAL';
                  const isLaunched = Boolean(item.linkedJobCardNo);

                  return (
                    <tr key={item.grnNo} className={`hover:bg-[#fafafb] transition ${isP1 ? 'bg-rose-50/15' : ''}`}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[13px] text-[#17191c] flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                          <span>{item.customer}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] text-[#777b86]">
                          <span className="font-mono font-bold text-[#8a6521]">{item.partCode}</span>
                          <span>•</span>
                          <span className="truncate max-w-[230px]" title={item.partDesc}>
                            {item.partDesc || 'N/A'}
                          </span>
                          {item.partCount > 1 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold">
                              +{item.partCount - 1} more
                            </span>
                          )}
                          <span>•</span>
                          <span className="font-mono">Rec: {formatDateDDMMYYYY(item.receivedDate) || 'N/A'}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#17191c] text-xs">{item.grnNo}</div>
                        <div className="text-[11px] text-[#777b86] font-mono mt-0.5">
                          Challan: {item.challanNo || 'N/A'}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`font-mono font-bold text-xs px-2.5 py-0.5 rounded-full inline-block border ${
                            item.balanceAvailable > 0
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                          }`}
                        >
                          {item.balanceAvailable.toLocaleString('en-IN')} {item.uom}
                        </span>
                        <div className="text-[10.5px] text-[#777b86] font-mono mt-0.5">
                          Inward: {item.totalInward.toLocaleString('en-IN')} {item.uom}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {prio ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${
                                  isP1
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : isP2
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : isP3
                                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                                        : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                                }`}
                              >
                                {isP1 ? (
                                  <AlertTriangle className="w-3 h-3" />
                                ) : isP2 ? (
                                  <Zap className="w-3 h-3" />
                                ) : (
                                  <Layers className="w-3 h-3" />
                                )}
                                <span>{PRIORITY_LABEL_MAP[prio.priorityLevel]}</span>
                              </span>
                              {isLaunched && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-mono font-bold">
                                  {item.linkedJobCardNo}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#777b86] flex items-center gap-1.5" title={prio.plantHeadRemarks}>
                              <Calendar className="w-3 h-3 text-[#c09748] shrink-0" />
                              <span className="font-mono text-[#17191c] font-semibold shrink-0">
                                {formatDateDDMMYYYY(prio.targetDate) || 'N/A'}
                              </span>
                              {prio.plantHeadRemarks && (
                                <span className="truncate max-w-[190px] text-[#777b86]">• {prio.plantHeadRemarks}</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono text-[#777b86] bg-[#fafafb] border border-dashed border-[#dcdfe4]">
                            <Clock className="w-3 h-3" />
                            <span>Unscheduled</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectingLot(item)}
                            title="Inspect Store Lot Details"
                            className="px-2.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#777b86]" />
                            <span>Inspect</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenPriorityModal(item)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-2xs cursor-pointer transition inline-flex items-center gap-1.5 active:scale-95 border ${
                              prio
                                ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                                : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                            }`}
                          >
                            <Flag className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>{prio ? 'Edit Priority' : 'Set Priority'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Cards (<1024px) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
          {filteredStoreStockItems.length === 0 ? (
            <div className="md:col-span-2 p-8 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[18px] border border-[#ececec]">
              No IQC-cleared Party Material lots match the current filter.
            </div>
          ) : (
            filteredStoreStockItems.map(item => {
              const prio = item.priorityRecord;
              const isP1 = prio?.priorityLevel === 'P1_URGENT';
              const isP2 = prio?.priorityLevel === 'P2_HIGH';
              return (
                <div
                  key={item.grnNo}
                  className={`p-3.5 rounded-[18px] border bg-[#fafafb] space-y-2.5 shadow-2xs ${
                    isP1 ? 'border-rose-200' : 'border-[#ececec]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#ececec]">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#17191c] truncate">{item.customer}</div>
                      <div className="font-mono text-[10.5px] text-[#8a6521]">
                        {item.partCode} • {item.grnNo}
                      </div>
                    </div>
                    {prio ? (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono border shrink-0 ${
                          isP1
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : isP2
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {PRIORITY_LABEL_MAP[prio.priorityLevel]}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono text-[#777b86] bg-white border border-[#ececec] shrink-0">
                        Unassigned
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-[#777b86]">
                    <span className="truncate">{item.partDesc || 'N/A'}</span>
                    <span className="font-mono font-bold text-[#17191c] shrink-0">
                      {item.balanceAvailable.toLocaleString('en-IN')} / {item.totalInward.toLocaleString('en-IN')} {item.uom}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[11px] font-mono text-[#777b86] truncate">
                      {item.linkedJobCardNo ? (
                        <span className="font-bold text-emerald-700">
                          {item.linkedJobCardNo} • {formatDateDDMMYYYY(prio?.targetDate) || 'N/A'}
                        </span>
                      ) : (
                        <span>Challan: {item.challanNo || 'N/A'}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingLot(item)}
                        className="px-2.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 active:scale-95 transition"
                      >
                        <Eye className="w-3 h-3 text-[#777b86]" />
                        <span>Inspect</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenPriorityModal(item)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 border active:scale-95 transition ${
                          prio
                            ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                            : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                        }`}
                      >
                        <Flag className="w-3 h-3 text-[#c09748]" />
                        <span>{prio ? 'Edit' : 'Set'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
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
        partyLabel="Party / Customer"
        showDateFilter
        dateLabel="GRN Received Date"
        statusLabel="Priority Queue"
        statusOptions={PRIORITY_FILTER_OPTIONS}
        getMatchCount={draft => storeStockItems.filter(item => matchesLotFilters(item, draft, prioritySearch)).length}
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
          actions={[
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
          ]}
        />
      )}

      {/* Priority Assignment Modal (PK-OS Sticky Header + QCBusinessDetailsCard + Sticky Footer) */}
      {showPriorityModal && selectedStockForPriority && (
        <div
          className="fixed inset-0 z-50 bg-[#17191c]/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-6"
          onClick={() => setShowPriorityModal(false)}
        >
          <div
            className="bg-white rounded-t-[24px] sm:rounded-[24px] w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl border border-[#ececec] animate-in fade-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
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
    </div>
  );
};
