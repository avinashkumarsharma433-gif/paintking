import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Download,
  Eye,
  FlaskConical,
  History,
  Layers,
  Lock,
  Paintbrush,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  AssignmentMaterialLog,
  CoatingProcessStage,
  computeAssignmentBalance,
  groupPainterDemandsByPainter,
  JobCard,
  JobCardOrderLineItem,
  JobCardProductionProgressLog,
  MaterialRequisitionNote,
  PainterAssignment,
  PainterDailyMaterialAllocation,
  UserProfile,
} from '../../types/portalTypes';
import { formatDateDDMMYYYY } from '../../utils/pdfStandardHeader';
import { PKDropdown, PKDropdownOption } from '../PKDropdown';
import { AssignmentLiveMetrics } from './JobCardOverviewTab';

export interface PainterGroupSummary {
  painterKey: string;
  displayName: string;
  assignments: PainterAssignment[];
  hasActive: boolean;
}

export interface ReworkAnomalyResult {
  isFlagged: boolean;
  reasons: string[];
  addOnMrnCount: number;
  overConsumedPct: number;
}

interface StageConfigItem {
  key: CoatingProcessStage;
  num: number;
  shortLabel: string;
}

interface JobCardPaintersTabProps {
  jobCardNo: string;
  currentUser: UserProfile;
  currentJcForModals: JobCard;
  resolvedInwardParts: JobCardOrderLineItem[];
  currentJcAssignments: PainterAssignment[];
  painterAssignments: PainterAssignment[];
  assignmentMaterialLogs: AssignmentMaterialLog[];
  materialRequisitions: MaterialRequisitionNote[];
  liveProgressLogs: JobCardProductionProgressLog[];
  uniquePainterGroups: PainterGroupSummary[];
  selectedPainterGroup: PainterGroupSummary | null;
  activeTab2Assignment: PainterAssignment | null;
  selectedAssignmentId: string;
  onSelectAssignmentId: (id: string) => void;
  onOpenAssignModal: () => void;
  onDownloadPainterPdf: (painterName: string) => void;
  onReassignAssignment: (asg: PainterAssignment) => void;
  getAssignmentLiveMetrics: (asg: PainterAssignment) => AssignmentLiveMetrics;
  getAssignmentReworkAnomaly: (asg: PainterAssignment) => ReworkAnomalyResult;
  getAssignmentStageSums: (
    asg: PainterAssignment,
    stage: CoatingProcessStage
  ) => { good: number; rework: number; scrap: number };
  processStages: StageConfigItem[];

  // EOD Output Drawer Props
  showOutputLogger: boolean;
  onToggleOutputLogger: (open: boolean) => void;
  onSelectTopcoatStage: () => void;
  currentStageMaxAllowed: number;
  appliedCoats: { primer: boolean; basecoat: boolean; topcoat: boolean };
  onToggleAppliedCoat: (layer: 'primer' | 'basecoat' | 'topcoat') => void;
  logPiecesSprayed: number;
  logGoodPieces: number;
  logReworkPieces: number;
  logRejectPieces: number;
  onSprayedChange: (val: number) => void;
  onGoodChange: (val: number) => void;
  onReworkChange: (val: number) => void;
  onRejectChange: (val: number) => void;
  onMarkAllRemainingOk: () => void;
  logDefectReason: string;
  onDefectReasonChange: (val: string) => void;
  logReworkAction: string;
  onReworkActionChange: (val: string) => void;
  defectOptions: string[];
  reworkActionOptions: string[];
  logTimeInput: string;
  onLogTimeChange: (val: string) => void;
  logRemarksInput: string;
  onLogRemarksChange: (val: string) => void;
  onSaveOutputBatch: (e: React.FormEvent) => void;

  // Add Target Drawer Props
  showAddTargetDrawer: boolean;
  onToggleAddTargetDrawer: (open: boolean) => void;
  addTargetExtraQty: number;
  onAddTargetExtraQtyChange: (qty: number) => void;
  addTargetExtraChems: PainterDailyMaterialAllocation[];
  onSetAddTargetExtraChems: React.Dispatch<React.SetStateAction<PainterDailyMaterialAllocation[]>>;
  addTargetError: string | null;
  onClearAddTargetError: () => void;
  onConfirmAddTarget: (extraQty: number, extraChems: PainterDailyMaterialAllocation[]) => void;

  // Anytime Company Chemical Drawer Props
  showIssueChemDrawer: boolean;
  onToggleIssueChemDrawer: (open: boolean) => void;
  chemName: string;
  onChemNameChange: (val: string) => void;
  chemType: 'Base Paint' | 'Topcoat' | 'Hardener' | 'Thinner' | 'Cleaning Solvent';
  onChemTypeChange: (
    val: 'Base Paint' | 'Topcoat' | 'Hardener' | 'Thinner' | 'Cleaning Solvent'
  ) => void;
  chemQty: number;
  onChemQtyChange: (val: number) => void;
  chemUom: 'Litres' | 'Kg' | 'Pcs';
  onChemUomChange: (val: 'Litres' | 'Kg' | 'Pcs') => void;
  onSubmitCompanyChemDemand: () => void;
}

const CHEM_TYPE_OPTIONS: PKDropdownOption[] = [
  { value: 'Base Paint', label: 'Base Paint' },
  { value: 'Topcoat', label: 'Topcoat' },
  { value: 'Hardener', label: 'Hardener' },
  { value: 'Thinner', label: 'Thinner' },
  { value: 'Cleaning Solvent', label: 'Cleaning Solvent' },
];

const UOM_OPTIONS: PKDropdownOption[] = [
  { value: 'Litres', label: 'Litres' },
  { value: 'Kg', label: 'Kg' },
  { value: 'Pcs', label: 'Pcs' },
];

const getBoothShortLabel = (asg: PainterAssignment): string => {
  const raw = asg.boothNumber || (asg as { boothNo?: string }).boothNo || 'Booth #1';
  return raw.split('(')[0].trim() || raw;
};

export const JobCardPaintersTab: React.FC<JobCardPaintersTabProps> = ({
  jobCardNo,
  currentUser,
  currentJcForModals,
  resolvedInwardParts,
  currentJcAssignments,
  painterAssignments,
  assignmentMaterialLogs,
  materialRequisitions,
  liveProgressLogs,
  uniquePainterGroups,
  selectedPainterGroup,
  activeTab2Assignment,
  selectedAssignmentId,
  onSelectAssignmentId,
  onOpenAssignModal,
  onDownloadPainterPdf,
  onReassignAssignment,
  getAssignmentLiveMetrics,
  getAssignmentReworkAnomaly,
  getAssignmentStageSums,
  processStages,
  showOutputLogger,
  onToggleOutputLogger,
  onSelectTopcoatStage,
  currentStageMaxAllowed,
  appliedCoats,
  onToggleAppliedCoat,
  logPiecesSprayed,
  logGoodPieces,
  logReworkPieces,
  logRejectPieces,
  onSprayedChange,
  onGoodChange,
  onReworkChange,
  onRejectChange,
  onMarkAllRemainingOk,
  logDefectReason,
  onDefectReasonChange,
  logReworkAction,
  onReworkActionChange,
  defectOptions,
  reworkActionOptions,
  logTimeInput,
  onLogTimeChange,
  logRemarksInput,
  onLogRemarksChange,
  onSaveOutputBatch,
  showAddTargetDrawer,
  onToggleAddTargetDrawer,
  addTargetExtraQty,
  onAddTargetExtraQtyChange,
  addTargetExtraChems,
  onSetAddTargetExtraChems,
  addTargetError,
  onClearAddTargetError,
  onConfirmAddTarget,
  showIssueChemDrawer,
  onToggleIssueChemDrawer,
  chemName,
  onChemNameChange,
  chemType,
  onChemTypeChange,
  chemQty,
  onChemQtyChange,
  chemUom,
  onChemUomChange,
  onSubmitCompanyChemDemand,
}) => {
  const defectDropdownOptions = useMemo<PKDropdownOption[]>(
    () => defectOptions.map(opt => ({ value: opt, label: opt })),
    [defectOptions]
  );

  const reworkDropdownOptions = useMemo<PKDropdownOption[]>(
    () => reworkActionOptions.map(act => ({ value: act, label: act })),
    [reworkActionOptions]
  );

  const closeAllDrawers = () => {
    onToggleOutputLogger(false);
    onToggleIssueChemDrawer(false);
    onToggleAddTargetDrawer(false);
  };

  return (
    <div className="space-y-4">
      {/* 1. Painter Selector Strip + Assign Button */}
      <div className="p-4 sm:p-5 bg-white rounded-[24px] border border-[#ececec] shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#c09748]" />
            <h3 className="font-serif text-base sm:text-lg text-[#17191c]">
              Painter Shifts ({uniquePainterGroups.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenAssignModal}
            className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Assign Painter</span>
          </button>
        </div>

        {currentJcAssignments.length > 0 && (
          <div className="space-y-2.5 pt-2.5 border-t border-[#f2f2f3]">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  onSelectAssignmentId('ALL');
                  closeAllDrawers();
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  selectedAssignmentId === 'ALL'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs font-bold'
                    : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4]'
                }`}
              >
                <span>All ({uniquePainterGroups.length})</span>
              </button>

              {uniquePainterGroups.map(grp => {
                const isSelected = selectedPainterGroup?.painterKey === grp.painterKey;
                return (
                  <button
                    key={grp.painterKey}
                    type="button"
                    onClick={() => {
                      const targetAsg =
                        isSelected && activeTab2Assignment ? activeTab2Assignment : grp.assignments[0];
                      onSelectAssignmentId(targetAsg.id);
                      closeAllDrawers();
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                      isSelected
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                        : 'bg-white hover:bg-[#fafafb] text-[#17191c] border border-[#ececec]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        grp.hasActive ? 'bg-[#c09748]' : 'bg-emerald-500'
                      }`}
                    />
                    <span>{grp.displayName}</span>
                    {grp.assignments.length > 1 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[#f2f2f3] text-[#777b86]">
                        {grp.assignments.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedPainterGroup && selectedPainterGroup.assignments.length > 1 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[#f2f2f3]">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#8a6521] shrink-0">
                  Task ({selectedPainterGroup.assignments.length}):
                </span>
                <div className="flex-1 max-w-xl">
                  <PKDropdown
                    value={activeTab2Assignment?.id || selectedPainterGroup.assignments[0]?.id || ''}
                    onChange={val => {
                      onSelectAssignmentId(val);
                      closeAllDrawers();
                    }}
                    options={selectedPainterGroup.assignments.map(asg => ({
                      value: asg.id,
                      label: `${asg.partDescription || asg.partCode || 'Substrate'} (${asg.colorShade || 'Standard'})`,
                      sublabel: `${asg.assignmentId || asg.id} • ${formatDateDDMMYYYY(asg.assignmentDate)} • ${asg.status}`,
                      badge: `${Number(asg.dailyTargetQty || 0).toLocaleString('en-IN')} Pcs`,
                    }))}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Empty State / Selected Painter Workspace / All Painters Combined */}
      {currentJcAssignments.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#777b86] bg-white rounded-[24px] border border-dashed border-[#ececec] space-y-2.5">
          <Users className="w-8 h-8 text-[#c09748] mx-auto" />
          <p className="font-serif text-base text-[#17191c]">No painters assigned yet</p>
          <button
            type="button"
            onClick={onOpenAssignModal}
            className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Assign Painter</span>
          </button>
        </div>
      ) : activeTab2Assignment ? (
        (() => {
          const metrics = getAssignmentLiveMetrics(activeTab2Assignment);
          const partBalInfo = computeAssignmentBalance(
            currentJcForModals,
            currentJcAssignments,
            resolvedInwardParts,
            activeTab2Assignment.partCode || activeTab2Assignment.partDescription
          );
          const remainingPartOrderBal = partBalInfo.balancePending;
          const isDailyFinished = metrics.pending <= 0;
          const canAddPartyTarget = isDailyFinished && remainingPartOrderBal > 0;
          const anomaly = getAssignmentReworkAnomaly(activeTab2Assignment);
          const isOperatorBlocked = currentUser.role === 'OPERATOR';

          const s1Legacy = getAssignmentStageSums(activeTab2Assignment, 'stage_1_primer');
          const s2Legacy = getAssignmentStageSums(activeTab2Assignment, 'stage_2_basecoat');
          const hasLegacyInStageLogs =
            s1Legacy.good + s1Legacy.rework + s1Legacy.scrap + s2Legacy.good + s2Legacy.rework + s2Legacy.scrap > 0;

          const activePainterKey = activeTab2Assignment.painterName.trim().toLowerCase();
          const samePainterAsgIds = new Set<string>();
          painterAssignments.forEach(a => {
            if (
              (a.masterJobCardNo === jobCardNo ||
                (a as { masterJobCardId?: string }).masterJobCardId === jobCardNo) &&
              a.painterName.trim().toLowerCase() === activePainterKey
            ) {
              samePainterAsgIds.add(a.id);
              if (a.assignmentId) samePainterAsgIds.add(a.assignmentId);
            }
          });
          samePainterAsgIds.add(activeTab2Assignment.id);
          if (activeTab2Assignment.assignmentId) samePainterAsgIds.add(activeTab2Assignment.assignmentId);

          const rawPainterChemLogs = assignmentMaterialLogs.filter(
            l =>
              samePainterAsgIds.has(l.assignmentId) ||
              ((l.masterJobCardNo === jobCardNo ||
                (l as { masterJobCardId?: string }).masterJobCardId === jobCardNo) &&
                l.painterName.trim().toLowerCase() === activePainterKey)
          );

          const consolidatedLogMap = new Map<string, AssignmentMaterialLog>();
          rawPainterChemLogs.forEach(log => {
            const slipRef = (log.minNo || log.mrnNo || '').trim().toLowerCase();
            const key = `${log.materialName.trim().toLowerCase()}__${(log.uom || 'Litres').toLowerCase()}__${slipRef}`;
            const existing = consolidatedLogMap.get(key);
            if (existing) {
              existing.issuedQty = Number((Number(existing.issuedQty || 0) + Number(log.issuedQty || 0)).toFixed(2));
              existing.netConsumedQty = Number(
                (Number(existing.netConsumedQty || 0) + Number(log.netConsumedQty || 0)).toFixed(2)
              );
            } else {
              consolidatedLogMap.set(key, {
                ...log,
                issuedQty: Number(Number(log.issuedQty || 0).toFixed(2)),
                netConsumedQty: Number(Number(log.netConsumedQty || 0).toFixed(2)),
              });
            }
          });
          const painterChemLogs = Array.from(consolidatedLogMap.values());

          const painterMrns = materialRequisitions.filter(
            r =>
              r.jobCardNo === jobCardNo &&
              ((r.painterDemands || []).some(
                pd =>
                  pd.painterName.trim().toLowerCase() === activePainterKey ||
                  samePainterAsgIds.has(pd.assignmentId)
              ) ||
                r.mrnNo === activeTab2Assignment.storeDemandMrnNo)
          );

          const painterActivityLogs = liveProgressLogs.filter(
            l =>
              l.assignmentId === activeTab2Assignment.id ||
              l.assignmentId === activeTab2Assignment.assignmentId ||
              (!l.assignmentId &&
                l.painterName &&
                l.painterName.trim().toLowerCase() === activePainterKey)
          );

          const canReassign =
            activeTab2Assignment.status === 'Active' &&
            Math.max(
              0,
              Number(activeTab2Assignment.dailyTargetQty || 0) -
                Number(activeTab2Assignment.actualCompletedQty || 0) -
                Number(activeTab2Assignment.scrapQty || 0)
            ) > 0;

          return (
            <div className="space-y-4">
              {/* Painter Summary + Actions Card */}
              <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#ececec] shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#f2f2f3]">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center text-[#8a6521] shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                          {activeTab2Assignment.assignmentId}
                        </span>
                        <span className="text-[11px] font-mono text-[#777b86]">
                          {formatDateDDMMYYYY(activeTab2Assignment.assignmentDate)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            activeTab2Assignment.status.startsWith('Closed')
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : activeTab2Assignment.status === 'Expired'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
                          }`}
                        >
                          {activeTab2Assignment.status}
                        </span>
                      </div>
                      <h4 className="font-serif text-lg text-[#17191c] leading-tight">
                        {activeTab2Assignment.painterName} • {getBoothShortLabel(activeTab2Assignment)}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#777b86]">
                        {(activeTab2Assignment.partDescription || activeTab2Assignment.partCode) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f2f2f3] text-[#17191c] font-medium">
                            <Layers className="w-3 h-3 text-[#c09748]" />
                            {activeTab2Assignment.partDescription || activeTab2Assignment.partCode}
                          </span>
                        )}
                        {activeTab2Assignment.colorShade && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be] font-semibold">
                            <Paintbrush className="w-3 h-3" />
                            {activeTab2Assignment.colorShade}
                          </span>
                        )}
                        {activeTab2Assignment.storeTransferStatus === 'Transferred to Floor' ||
                        activeTab2Assignment.storeMinNo ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[10px] font-bold">
                            MIN: {activeTab2Assignment.storeMinNo || 'Issued'}
                          </span>
                        ) : activeTab2Assignment.storeDemandMrnNo ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-mono text-[10px] font-bold">
                            {activeTab2Assignment.storeDemandMrnNo} (Pending)
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDownloadPainterPdf(activeTab2Assignment.painterName)}
                      className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Painter PDF</span>
                    </button>
                    {canReassign && (
                      <button
                        type="button"
                        onClick={() => onReassignAssignment(activeTab2Assignment)}
                        className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#c09748]" />
                        <span>Reassign</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 5 Compact KPI Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="bg-[#fafafb] p-3 rounded-[16px] border border-[#ececec]">
                    <span className="text-[10px] font-mono uppercase text-[#777b86] font-bold block">Target</span>
                    <span className="font-mono font-bold text-lg text-[#17191c]">
                      {activeTab2Assignment.dailyTargetQty.toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
                    </span>
                  </div>
                  <div className="bg-emerald-50/80 p-3 rounded-[16px] border border-emerald-200">
                    <span className="text-[10px] font-mono uppercase text-emerald-800 font-bold block">OK</span>
                    <span className="font-mono font-bold text-lg text-emerald-700">
                      {metrics.completedGood.toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-normal">({metrics.efficiency}%)</span>
                    </span>
                  </div>
                  <div className="bg-amber-50/80 p-3 rounded-[16px] border border-amber-200">
                    <span className="text-[10px] font-mono uppercase text-amber-800 font-bold block">Rework</span>
                    <span className="font-mono font-bold text-lg text-amber-900">
                      {metrics.rework.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="bg-rose-50/80 p-3 rounded-[16px] border border-rose-200">
                    <span className="text-[10px] font-mono uppercase text-rose-800 font-bold block">Scrap</span>
                    <span className="font-mono font-bold text-lg text-rose-700">
                      {metrics.scrap.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="bg-[#faf7ed] p-3 rounded-[16px] border border-[#f4e5be] col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-mono uppercase text-[#8a6521] font-bold block">Balance</span>
                    <span className="font-mono font-bold text-lg text-[#17191c]">
                      {metrics.pending.toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
                    </span>
                  </div>
                </div>

                {/* Audit Anomaly Alert (Only when flagged) */}
                {anomaly.isFlagged && (
                  <div className="px-3.5 py-2.5 rounded-[16px] bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      <strong>Rework Audit:</strong> {anomaly.reasons.join(' • ')} (0 Rework logged)
                    </span>
                  </div>
                )}

                {/* Action Pills Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!showOutputLogger) {
                        onSelectTopcoatStage();
                        onToggleOutputLogger(true);
                        onToggleIssueChemDrawer(false);
                        onToggleAddTargetDrawer(false);
                      } else {
                        onToggleOutputLogger(false);
                      }
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                      showOutputLogger
                        ? 'bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
                        : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                    }`}
                  >
                    {showOutputLogger ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{showOutputLogger ? 'Close EOD' : 'Log EOD Output'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !showIssueChemDrawer;
                      onToggleIssueChemDrawer(next);
                      if (next) {
                        onToggleOutputLogger(false);
                        onToggleAddTargetDrawer(false);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                  >
                    {showIssueChemDrawer ? (
                      <X className="w-3.5 h-3.5" />
                    ) : (
                      <FlaskConical className="w-3.5 h-3.5 text-[#c09748]" />
                    )}
                    <span>{showIssueChemDrawer ? 'Close Chemical' : 'Add Chemical'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canAddPartyTarget}
                    title={
                      !isDailyFinished
                        ? `Finish ${metrics.pending} remaining Pcs first`
                        : remainingPartOrderBal <= 0
                          ? 'No remaining order balance'
                          : 'Assign extra Customer Material target'
                    }
                    onClick={() => {
                      onClearAddTargetError();
                      onAddTargetExtraQtyChange(Math.min(remainingPartOrderBal, 500));
                      onSetAddTargetExtraChems([]);
                      const next = !showAddTargetDrawer;
                      onToggleAddTargetDrawer(next);
                      if (next) {
                        onToggleOutputLogger(false);
                        onToggleIssueChemDrawer(false);
                      }
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 ${
                      canAddPartyTarget
                        ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be] cursor-pointer active:scale-95'
                        : 'bg-[#f2f2f3] text-[#979799] border-[#ececec] cursor-not-allowed'
                    }`}
                  >
                    {canAddPartyTarget ? <Plus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{showAddTargetDrawer ? 'Close Target' : 'Add Target'}</span>
                  </button>

                  {!canAddPartyTarget && (
                    <span className="text-[11px] font-mono text-[#777b86]">
                      {!isDailyFinished
                        ? `${metrics.pending} Pcs left to unlock +Target`
                        : 'Order balance 0'}
                    </span>
                  )}
                </div>

                {/* Legacy In-Process Chips (Only if historical stage 1/2 logs exist) */}
                {hasLegacyInStageLogs && (
                  <div className="pt-2 border-t border-[#f2f2f3] flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono">
                    {processStages.map(st => {
                      const sums = getAssignmentStageSums(activeTab2Assignment, st.key);
                      return (
                        <span
                          key={st.key}
                          className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c]"
                        >
                          S{st.num} {st.shortLabel}: <strong className="text-emerald-700">{sums.good}</strong> /{' '}
                          <strong className="text-amber-800">{sums.rework}</strong> /{' '}
                          <strong className="text-rose-700">{sums.scrap}</strong>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Inline EOD Output Form */}
                {showOutputLogger && (
                  <form
                    onSubmit={onSaveOutputBatch}
                    className="p-4 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]">
                      <div className="text-xs font-bold text-[#17191c]">
                        EOD Output • Balance: {currentStageMaxAllowed.toLocaleString('en-IN')} Pcs
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border flex items-center gap-1 ${
                            isOperatorBlocked
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-white text-[#17191c] border-[#f4e5be]'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3 text-[#c09748]" />
                          <span>{currentUser.name}</span>
                        </span>
                        {currentStageMaxAllowed > 0 && !isOperatorBlocked && (
                          <button
                            type="button"
                            onClick={onMarkAllRemainingOk}
                            className="px-3 py-1 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>All {currentStageMaxAllowed} OK</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isOperatorBlocked && (
                      <div className="p-2.5 rounded-[14px] bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-900">
                        <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Supervisor / QA login required to verify EOD output.</span>
                      </div>
                    )}

                    {/* Coat System Toggles */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-[14px] border border-[#f4e5be]">
                      <span className="text-[11px] font-mono font-bold text-[#8a6521] uppercase">
                        Coats Applied
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: 'primer', label: 'Primer' },
                            { key: 'basecoat', label: 'Basecoat' },
                            { key: 'topcoat', label: 'Topcoat' },
                          ] as const
                        ).map(layer => {
                          const checked = appliedCoats[layer.key];
                          return (
                            <button
                              key={layer.key}
                              type="button"
                              onClick={() => onToggleAppliedCoat(layer.key)}
                              className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                                checked
                                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748]'
                                  : 'bg-[#fafafb] text-[#777b86] border-[#ececec]'
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                  checked
                                    ? 'bg-[#c09748] border-[#c09748] text-white'
                                    : 'bg-white border-[#dcdfe4]'
                                }`}
                              >
                                {checked && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span>{layer.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-[10px] font-mono font-bold text-[#17191c] block mb-1">
                          Total *
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, currentStageMaxAllowed)}
                          value={logPiecesSprayed}
                          onChange={e => onSprayedChange(Number(e.target.value))}
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-sm font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                          required
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono font-bold text-emerald-800 block mb-1">
                          Direct OK
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={logPiecesSprayed}
                          value={logGoodPieces}
                          onChange={e => onGoodChange(Number(e.target.value))}
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-emerald-300 font-mono text-sm font-bold text-emerald-800 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono font-bold text-amber-800 block mb-1">
                          Rework
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={logPiecesSprayed}
                          value={logReworkPieces}
                          onChange={e => onReworkChange(Number(e.target.value))}
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-amber-300 font-mono text-sm font-bold text-amber-900 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono font-bold text-rose-800 block mb-1">
                          Scrap
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={logPiecesSprayed}
                          value={logRejectPieces}
                          onChange={e => onRejectChange(Number(e.target.value))}
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-rose-300 font-mono text-sm font-bold text-rose-800 focus:outline-none focus:border-rose-500"
                        />
                      </div>
                    </div>

                    {(logReworkPieces > 0 || logRejectPieces > 0) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[10px] font-mono font-bold text-rose-900 block mb-1">
                            Defect Reason
                          </label>
                          <PKDropdown
                            value={logDefectReason}
                            onChange={onDefectReasonChange}
                            options={defectDropdownOptions}
                          />
                        </div>
                        {logReworkPieces > 0 && (
                          <div>
                            <label className="text-[10px] font-mono font-bold text-amber-900 block mb-1">
                              Rework Action
                            </label>
                            <PKDropdown
                              value={logReworkAction}
                              onChange={onReworkActionChange}
                              options={reworkDropdownOptions}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[10px] font-mono font-bold text-[#777b86] block mb-1">
                          Log Time
                        </label>
                        <input
                          type="text"
                          value={logTimeInput}
                          onChange={e => onLogTimeChange(e.target.value)}
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-mono font-bold text-[#777b86] block mb-1">
                          Remarks (Optional)
                        </label>
                        <input
                          type="text"
                          value={logRemarksInput}
                          onChange={e => onLogRemarksChange(e.target.value)}
                          placeholder="Shade / gloss note..."
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onToggleOutputLogger(false)}
                        className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isOperatorBlocked || logPiecesSprayed <= 0 || currentStageMaxAllowed <= 0}
                        className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save EOD ({logPiecesSprayed} Pcs)</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline Add Company Chemical Form */}
                {showIssueChemDrawer && (
                  <div className="p-4 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold uppercase text-[#8a6521]">
                        Request Store Chemical
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Basecoat PU Paint', type: 'Base Paint' as const },
                          { label: 'PU Thinner 400 Solvent', type: 'Thinner' as const },
                          { label: '2K PU Hardener', type: 'Hardener' as const },
                          { label: '2K Clear Lacquer', type: 'Topcoat' as const },
                        ].map(preset => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              onChemNameChange(preset.label);
                              onChemTypeChange(preset.type);
                            }}
                            className="px-2.5 py-0.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-5">
                        <label className="text-[10px] font-mono font-bold text-[#17191c] block mb-1">
                          Material *
                        </label>
                        <input
                          type="text"
                          value={chemName}
                          onChange={e => onChemNameChange(e.target.value)}
                          placeholder="Material name"
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] text-xs font-medium text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="text-[10px] font-mono font-bold text-[#17191c] block mb-1">
                          Type
                        </label>
                        <PKDropdown
                          value={chemType}
                          onChange={v =>
                            onChemTypeChange(
                              v as 'Base Paint' | 'Topcoat' | 'Hardener' | 'Thinner' | 'Cleaning Solvent'
                            )
                          }
                          options={CHEM_TYPE_OPTIONS}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-mono font-bold text-[#17191c] block mb-1">
                          Qty *
                        </label>
                        <input
                          type="number"
                          min={0.1}
                          step="0.1"
                          value={chemQty}
                          onChange={e => onChemQtyChange(Number(e.target.value))}
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-xs font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-mono font-bold text-[#17191c] block mb-1">
                          UOM
                        </label>
                        <PKDropdown
                          value={chemUom}
                          onChange={v => onChemUomChange(v as 'Litres' | 'Kg' | 'Pcs')}
                          options={UOM_OPTIONS}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleIssueChemDrawer(false)}
                        className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={onSubmitCompanyChemDemand}
                        className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Send Demand</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Add Target Drawer */}
                {showAddTargetDrawer && canAddPartyTarget && (
                  <div className="p-4 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]">
                      <span className="text-[11px] font-mono font-bold uppercase text-[#8a6521]">
                        Add Extra Target ({activeTab2Assignment.painterName})
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#f4e5be] font-mono text-[10.5px] font-bold text-[#8a6521]">
                        Max: {remainingPartOrderBal.toLocaleString('en-IN')} Pcs
                      </span>
                    </div>

                    {addTargetError && (
                      <div className="p-2.5 rounded-[12px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                        {addTargetError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div>
                        <label className="text-[10px] font-mono font-bold text-[#17191c] block mb-1">
                          Extra Qty (Pcs) *
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={remainingPartOrderBal}
                          value={addTargetExtraQty}
                          onChange={e =>
                            onAddTargetExtraQtyChange(
                              Math.max(
                                0,
                                Math.min(remainingPartOrderBal, Math.floor(Number(e.target.value) || 0))
                              )
                            )
                          }
                          className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] font-mono font-bold text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const q = Math.max(1, addTargetExtraQty || 100);
                            const paintL = Math.max(0.5, Number((q * 0.012).toFixed(2)));
                            onSetAddTargetExtraChems([
                              {
                                materialName: activeTab2Assignment.colorShade
                                  ? `Basecoat 2K PU Paint (${activeTab2Assignment.colorShade})`
                                  : 'Basecoat 2K PU Paint',
                                materialType: 'Base Paint',
                                qty: paintL,
                                uom: 'Litres',
                              },
                              {
                                materialName: 'PU Thinner 400 Solvent',
                                materialType: 'Thinner',
                                qty: Math.max(0.25, Number((paintL * 0.35).toFixed(2))),
                                uom: 'Litres',
                              },
                            ]);
                          }}
                          className="px-3 py-2 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer"
                        >
                          + Auto Paint/Thinner
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSetAddTargetExtraChems(prev => [
                              ...prev,
                              { materialName: '', materialType: 'Base Paint', qty: 1, uom: 'Litres' },
                            ])
                          }
                          className="px-3 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer"
                        >
                          + Add Row
                        </button>
                      </div>
                    </div>

                    {addTargetExtraChems.length > 0 && (
                      <div className="space-y-1.5 p-1">
                        {addTargetExtraChems.map((cm, cIdx) => (
                          <div
                            key={cIdx}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-[14px] border border-[#ececec]"
                          >
                            <div className="sm:col-span-3">
                              <PKDropdown
                                compact
                                value={cm.materialType}
                                onChange={val =>
                                  onSetAddTargetExtraChems(prev =>
                                    prev.map((r, i) =>
                                      i === cIdx
                                        ? {
                                            ...r,
                                            materialType:
                                              val as PainterDailyMaterialAllocation['materialType'],
                                          }
                                        : r
                                    )
                                  )
                                }
                                options={CHEM_TYPE_OPTIONS}
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <input
                                type="text"
                                value={cm.materialName}
                                onChange={e =>
                                  onSetAddTargetExtraChems(prev =>
                                    prev.map((r, i) =>
                                      i === cIdx ? { ...r, materialName: e.target.value } : r
                                    )
                                  )
                                }
                                placeholder="Chemical Name"
                                className="w-full h-8 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-semibold"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                type="number"
                                min={0.1}
                                step="0.1"
                                value={cm.qty}
                                onChange={e =>
                                  onSetAddTargetExtraChems(prev =>
                                    prev.map((r, i) =>
                                      i === cIdx
                                        ? { ...r, qty: Math.max(0, Number(e.target.value)) }
                                        : r
                                    )
                                  )
                                }
                                className="w-full h-8 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-mono font-bold"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <PKDropdown
                                compact
                                value={cm.uom}
                                onChange={val =>
                                  onSetAddTargetExtraChems(prev =>
                                    prev.map((r, i) =>
                                      i === cIdx ? { ...r, uom: val as 'Litres' | 'Kg' | 'Pcs' } : r
                                    )
                                  )
                                }
                                options={UOM_OPTIONS}
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  onSetAddTargetExtraChems(prev => prev.filter((_, i) => i !== cIdx))
                                }
                                className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleAddTargetDrawer(false)}
                        className="px-4 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirmAddTarget(addTargetExtraQty, addTargetExtraChems)}
                        className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Confirm &amp; Send MRN</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Chemicals & Store MRNs Card */}
              <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#ececec] shadow-2xs space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#8a6521]">
                    Chemicals &amp; Store Slips
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold">
                    {painterChemLogs.length} Issued
                  </span>
                </div>

                {painterMrns.length > 0 && (
                  <div className="space-y-1.5">
                    {painterMrns.map(pmrn => {
                      const matching = (pmrn.painterDemands || []).filter(
                        pd =>
                          pd.painterName.trim().toLowerCase() === activePainterKey ||
                          samePainterAsgIds.has(pd.assignmentId)
                      );
                      const grouped = groupPainterDemandsByPainter(matching)[0];
                      const isTransferred = pmrn.status !== 'Pending Store Issue';
                      return (
                        <div
                          key={pmrn.mrnNo}
                          className="p-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-white text-[#8a6521] border border-[#f4e5be] font-mono font-bold">
                              {pmrn.mrnNo}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono font-bold border ${
                                isTransferred
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-900 border-amber-200'
                              }`}
                            >
                              {isTransferred ? pmrn.issuedSlipNo || pmrn.minNo : 'Pending Store'}
                            </span>
                          </div>
                          {grouped && grouped.companyMaterials.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {grouped.companyMaterials.map((cm, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] font-mono text-[10px] text-[#17191c]"
                                >
                                  {cm.materialName}: <strong className="text-[#8a6521]">{cm.qty} {cm.uom}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {painterChemLogs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                    Waiting for Store MIN transfer.
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                      <table className="w-full text-left text-xs bg-white border-collapse">
                        <thead className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold border-b border-[#ececec]">
                          <tr>
                            <th className="p-3">Material &amp; Batch</th>
                            <th className="p-3">MIN / MRN</th>
                            <th className="p-3 text-right text-[#8a6521]">Issued</th>
                            <th className="p-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ececec]">
                          {painterChemLogs.map(log => (
                            <tr key={log.id} className="hover:bg-[#fafafb]">
                              <td className="p-3">
                                <div className="font-semibold text-[#17191c]">{log.materialName}</div>
                                <span className="text-[10px] font-mono text-[#777b86]">
                                  {log.materialType} • {log.batchNumber || 'N/A'}
                                </span>
                              </td>
                              <td className="p-3 font-mono text-[11px] text-[#17191c]">
                                {log.minNo || log.mrnNo || '-'}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-[#8a6521]">
                                {log.issuedQty} {log.uom}
                              </td>
                              <td className="p-3 text-right">
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-bold">
                                  Issued
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="md:hidden space-y-2">
                      {painterChemLogs.map(log => (
                        <div
                          key={log.id}
                          className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-[#17191c]">{log.materialName}</span>
                            <span className="font-mono font-bold text-[#8a6521] shrink-0">
                              {log.issuedQty} {log.uom}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#777b86]">
                            <span>{log.minNo || log.mrnNo || '-'}</span>
                            <span>{log.batchNumber || 'N/A'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Activity Logs Card */}
              <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#ececec] shadow-2xs space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#8a6521] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#c09748]" />
                    <span>Activity Logs</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                    {painterActivityLogs.length}
                  </span>
                </div>

                {painterActivityLogs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                    No EOD logs yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {painterActivityLogs.map(log => (
                      <div
                        key={log.id}
                        className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[10.5px] font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                              {log.dateLabel} • {log.timeLabel}
                            </span>
                            {log.stageName && (
                              <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10px] font-semibold text-[#17191c]">
                                {log.stageName}
                              </span>
                            )}
                            <span className="font-semibold text-[#17191c] truncate">{log.actionTitle}</span>
                          </div>
                          {(log.defectReason || log.reworkAction || log.remarks) && (
                            <p className="text-[11px] text-[#777b86] truncate">
                              {[log.defectReason, log.reworkAction, log.remarks].filter(Boolean).join(' • ')}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                            +{log.goodPieces ?? log.piecesCompleted ?? 0} OK
                          </span>
                          {(log.reworkPieces || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                              +{log.reworkPieces} RW
                            </span>
                          )}
                          {(log.scrapPieces || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                              +{log.scrapPieces} Scrap
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()
      ) : (
        /* ALL PAINTERS COMBINED VIEW */
        <div className="space-y-4">
          <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#ececec] shadow-2xs space-y-3">
            <h4 className="font-serif text-base text-[#17191c]">
              All Assignments ({currentJcAssignments.length})
            </h4>

            <div className="space-y-2.5">
              {currentJcAssignments.map(asg => {
                const metrics = getAssignmentLiveMetrics(asg);
                const anomaly = getAssignmentReworkAnomaly(asg);
                const canReassign =
                  asg.status === 'Active' &&
                  Math.max(
                    0,
                    Number(asg.dailyTargetQty || 0) -
                      Number(asg.actualCompletedQty || 0) -
                      Number(asg.scrapQty || 0)
                  ) > 0;

                return (
                  <div
                    key={asg.id}
                    className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-[#c09748]">{asg.assignmentId}</span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] font-mono text-[10.5px]">
                          {formatDateDDMMYYYY(asg.assignmentDate)}
                        </span>
                        <span className="font-bold text-[#17191c]">
                          {asg.painterName} ({getBoothShortLabel(asg)})
                        </span>
                        {(asg.partDescription || asg.partCode) && (
                          <span className="px-2 py-0.5 rounded-full bg-[#f2f2f3] text-[#17191c] text-[10.5px]">
                            {asg.partDescription || asg.partCode}
                          </span>
                        )}
                        {asg.colorShade && (
                          <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-[10.5px]">
                            {asg.colorShade}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] text-[#777b86] flex-wrap">
                        <span>
                          Target: <strong className="text-[#17191c]">{asg.dailyTargetQty}</strong>
                        </span>
                        <span>
                          OK: <strong className="text-emerald-700">{metrics.completedGood}</strong>
                        </span>
                        {metrics.rework > 0 && (
                          <span>
                            RW: <strong className="text-amber-800">{metrics.rework}</strong>
                          </span>
                        )}
                        {metrics.scrap > 0 && (
                          <span>
                            Scrap: <strong className="text-rose-700">{metrics.scrap}</strong>
                          </span>
                        )}
                        <span className="text-[#8a6521] font-bold">{metrics.efficiency}%</span>
                        {anomaly.isFlagged && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            Audit: Extra Paint
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {canReassign && (
                        <button
                          type="button"
                          onClick={() => onReassignAssignment(asg)}
                          className="px-3 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] font-semibold text-xs cursor-pointer flex items-center gap-1"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>Reassign</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectAssignmentId(asg.id)}
                        className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-xs cursor-pointer flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Open</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Combined Chemical Ledger */}
          <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#ececec] shadow-2xs space-y-3">
            <h4 className="font-serif text-base text-[#17191c]">All Chemicals Issued</h4>
            {(() => {
              const validAsgIds = new Set(currentJcAssignments.map(a => a.id));
              const validJcMatLogs = assignmentMaterialLogs.filter(
                l =>
                  (l.masterJobCardNo === jobCardNo ||
                    (l as { masterJobCardId?: string }).masterJobCardId === jobCardNo) &&
                  Boolean(l.assignmentId && validAsgIds.has(l.assignmentId))
              );

              if (validJcMatLogs.length === 0) {
                return (
                  <div className="p-4 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                    No chemicals issued yet.
                  </div>
                );
              }

              return (
                <>
                  <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                    <table className="w-full text-left text-xs bg-white border-collapse">
                      <thead className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold border-b border-[#ececec]">
                        <tr>
                          <th className="p-3">Date</th>
                          <th className="p-3">Painter</th>
                          <th className="p-3">Material &amp; Batch</th>
                          <th className="p-3">MIN / MRN</th>
                          <th className="p-3 text-right text-[#8a6521]">Issued</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec]">
                        {validJcMatLogs.map(log => (
                          <tr key={log.id} className="hover:bg-[#fafafb]">
                            <td className="p-3 font-mono text-[11px] text-[#777b86]">{log.logDate}</td>
                            <td className="p-3 font-semibold text-[#17191c]">{log.painterName}</td>
                            <td className="p-3">
                              <div className="font-semibold text-[#17191c]">{log.materialName}</div>
                              <span className="text-[10px] font-mono text-[#777b86]">
                                {log.materialType} • {log.batchNumber || 'N/A'}
                              </span>
                            </td>
                            <td className="p-3 font-mono text-[11px] text-[#17191c]">
                              {log.minNo || log.mrnNo || '-'}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-[#8a6521]">
                              {log.issuedQty} {log.uom}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden space-y-2">
                    {validJcMatLogs.map(log => (
                      <div
                        key={log.id}
                        className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-[#17191c]">{log.materialName}</span>
                          <span className="font-mono font-bold text-[#8a6521] shrink-0">
                            {log.issuedQty} {log.uom}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#777b86]">
                          <span>{log.painterName}</span>
                          <span className="font-mono">{log.logDate}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
