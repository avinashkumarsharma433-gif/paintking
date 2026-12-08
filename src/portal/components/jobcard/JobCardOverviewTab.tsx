import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Layers,
  PackageCheck,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  AlertCircle,
} from 'lucide-react';
import {
  AssignmentMaterialLog,
  FPARecord,
  IssuedMaterialItem,
  JobCardOrderLineItem,
  PainterAssignment,
} from '../../types/portalTypes';
import { formatDateDDMMYYYY } from '../../utils/pdfStandardHeader';

export interface AssignmentLiveMetrics {
  completedGood: number;
  rework: number;
  scrap: number;
  pending: number;
  efficiency: number;
}

export interface MasterOrderMetrics {
  good: number;
  rework: number;
  scrap: number;
  remaining: number;
  progressPct: number;
  reworkPct: string;
  scrapPct: string;
}

export interface DeadlineStatusBadge {
  label: string;
  badgeColor: string;
  detail: string;
}

interface JobCardOverviewTabProps {
  jobCardNo: string;
  customer: string;
  wNo: string;
  processType: string;
  selectedGrnNo: string;
  issueDate: string;
  deadlineDate: string;
  deadlineTime: string;
  targetQty: number;
  partCode: string;
  partDescription: string;
  resolvedInwardParts: JobCardOrderLineItem[];
  currentJcAssignments: PainterAssignment[];
  assignmentMaterialLogs: AssignmentMaterialLog[];
  companyMaterials: IssuedMaterialItem[];
  activeFpaRecord?: FPARecord;
  isFpaApproved: boolean;
  masterMetrics: MasterOrderMetrics;
  deadlineStatus: DeadlineStatusBadge;
  getAssignmentLiveMetrics: (asg: PainterAssignment) => AssignmentLiveMetrics;
  onOpenQualityTab: () => void;
  onOpenPaintersTab: () => void;
  onOpenPainterAssignment: (assignmentId: string) => void;
  onOpenAssignModal: () => void;
}

const getBoothShortLabel = (asg: PainterAssignment): string => {
  const raw = asg.boothNumber || (asg as { boothNo?: string }).boothNo || 'Booth #1';
  return raw.split('(')[0].trim() || raw;
};

export const JobCardOverviewTab: React.FC<JobCardOverviewTabProps> = ({
  jobCardNo,
  customer,
  wNo,
  processType,
  selectedGrnNo,
  issueDate,
  deadlineDate,
  deadlineTime,
  targetQty,
  partCode,
  partDescription,
  resolvedInwardParts,
  currentJcAssignments,
  assignmentMaterialLogs,
  companyMaterials,
  activeFpaRecord,
  isFpaApproved,
  masterMetrics,
  deadlineStatus,
  getAssignmentLiveMetrics,
  onOpenQualityTab,
  onOpenPaintersTab,
  onOpenPainterAssignment,
  onOpenAssignModal,
}) => {
  const [showMaterialsSection, setShowMaterialsSection] = useState(true);
  const [showShiftsSection, setShowShiftsSection] = useState(true);

  const aggregatedMaterials = useMemo(() => {
    if (currentJcAssignments.length === 0) return [];
    const validIds = new Set(currentJcAssignments.map(a => a.id));
    const jcLogs = assignmentMaterialLogs.filter(
      l =>
        (l.masterJobCardNo === jobCardNo ||
          (l as { masterJobCardId?: string }).masterJobCardId === jobCardNo) &&
        Boolean(l.assignmentId && validIds.has(l.assignmentId))
    );

    const map = new Map<
      string,
      {
        materialName: string;
        materialType: string;
        uom: string;
        issued: number;
        painters: Set<string>;
        batches: Set<string>;
      }
    >();

    jcLogs.forEach(log => {
      const key = `${log.materialName}__${log.materialType}__${log.uom}`;
      const existing = map.get(key) || {
        materialName: log.materialName,
        materialType: log.materialType,
        uom: log.uom,
        issued: 0,
        painters: new Set<string>(),
        batches: new Set<string>(),
      };
      existing.issued += Number(log.issuedQty || 0);
      if (log.painterName) existing.painters.add(log.painterName.split('(')[0].trim());
      if (log.batchNumber) existing.batches.add(log.batchNumber);
      map.set(key, existing);
    });

    return Array.from(map.values());
  }, [currentJcAssignments, assignmentMaterialLogs, jobCardNo]);

  const sortedShifts = useMemo(
    () =>
      [...currentJcAssignments].sort((a, b) =>
        (b.assignmentDate || '').localeCompare(a.assignmentDate || '')
      ),
    [currentJcAssignments]
  );

  const todayIso = new Date().toISOString().split('T')[0];

  return (
    <div className="space-y-4">
      {/* 1. Slim Quality Gate Banner */}
      <div
        className={`px-4 py-3 rounded-[20px] border shadow-2xs flex flex-wrap items-center justify-between gap-2.5 ${
          isFpaApproved
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-[#faf7ed] border-[#f4e5be]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isFpaApproved ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#c09748] shrink-0" />
          )}
          <div className="text-xs flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-bold text-[#17191c]">
              {isFpaApproved
                ? `FPA Approved (${activeFpaRecord?.reportNo || 'Golden Part'})`
                : 'FPA (Gate 1) Pending'}
            </span>
            {isFpaApproved && activeFpaRecord && (
              <span className="text-[#777b86] font-mono text-[11px]">
                {activeFpaRecord.requiresDeltaE !== false && activeFpaRecord.deltaE !== undefined
                  ? `ΔE ${activeFpaRecord.deltaE} • `
                  : ''}
                Adhesion {activeFpaRecord.crossHatchAdhesion ?? '5B'}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenQualityTab}
          className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95 shrink-0"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#c09748]" />
          <span>QA Gates</span>
        </button>
      </div>

      {/* 2. Compact KPI Tiles + Progress Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-2xs space-y-3.5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="bg-[#fafafb] p-3 rounded-[16px] border border-[#ececec]">
            <span className="text-[10px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
              <Layers className="w-3 h-3 text-[#c09748]" />
              <span>Order</span>
            </span>
            <div className="font-mono text-lg sm:text-xl font-bold text-[#17191c] mt-0.5">
              {targetQty.toLocaleString('en-IN')}{' '}
              <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
            </div>
          </div>

          <div className="bg-[#faf7ed] p-3 rounded-[16px] border border-[#f4e5be]">
            <span className="text-[10px] font-mono uppercase text-[#8a6521] font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-[#c09748]" />
              <span>OK</span>
            </span>
            <div className="font-mono text-lg sm:text-xl font-bold text-[#8a6521] mt-0.5">
              {masterMetrics.good.toLocaleString('en-IN')}{' '}
              <span className="text-[11px] font-normal text-[#777b86]">
                ({masterMetrics.progressPct}%)
              </span>
            </div>
          </div>

          <div className="bg-amber-50/70 p-3 rounded-[16px] border border-amber-200">
            <span className="text-[10px] font-mono uppercase text-amber-800 font-bold flex items-center gap-1">
              <RotateCcw className="w-3 h-3 text-amber-600" />
              <span>Rework</span>
            </span>
            <div className="font-mono text-lg sm:text-xl font-bold text-amber-900 mt-0.5">
              {masterMetrics.rework.toLocaleString('en-IN')}{' '}
              <span className="text-[11px] font-normal text-amber-700">
                ({masterMetrics.reworkPct}%)
              </span>
            </div>
          </div>

          <div className="bg-rose-50/70 p-3 rounded-[16px] border border-rose-200">
            <span className="text-[10px] font-mono uppercase text-rose-800 font-bold flex items-center gap-1">
              <AlertCircle className="w-3 h-3 text-rose-600" />
              <span>Scrap</span>
            </span>
            <div className="font-mono text-lg sm:text-xl font-bold text-rose-900 mt-0.5">
              {masterMetrics.scrap.toLocaleString('en-IN')}{' '}
              <span className="text-[11px] font-normal text-rose-700">
                ({masterMetrics.scrapPct}%)
              </span>
            </div>
          </div>

          <div className="bg-[#fafafb] p-3 rounded-[16px] border border-[#ececec] col-span-2 sm:col-span-1">
            <span className="text-[10px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
              <Clock className="w-3 h-3 text-[#979799]" />
              <span>Balance</span>
            </span>
            <div className="font-mono text-lg sm:text-xl font-bold text-[#17191c] mt-0.5">
              {masterMetrics.remaining.toLocaleString('en-IN')}{' '}
              <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#777b86]">
              Progress: <strong className="text-[#8a6521]">{masterMetrics.progressPct}%</strong>
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${deadlineStatus.badgeColor}`}>
              Due {formatDateDDMMYYYY(deadlineDate)} • {deadlineTime}
            </span>
          </div>
          <div className="h-2 w-full bg-[#f2f2f3] rounded-full overflow-hidden flex border border-[#ececec]">
            <div
              className="bg-[#c09748] h-full transition-all duration-300"
              style={{
                width: `${Math.min(100, targetQty > 0 ? (masterMetrics.good / targetQty) * 100 : 0)}%`,
              }}
            />
            <div
              className="bg-amber-400 h-full transition-all duration-300"
              style={{
                width: `${Math.min(100, targetQty > 0 ? (masterMetrics.rework / targetQty) * 100 : 0)}%`,
              }}
            />
            <div
              className="bg-rose-500 h-full transition-all duration-300"
              style={{
                width: `${Math.min(100, targetQty > 0 ? (masterMetrics.scrap / targetQty) * 100 : 0)}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* 3. Two-Column Core Cards: Order & Parts | Assigned Painters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Order & Parts */}
        <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#f2f2f3]">
            <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Order &amp; Parts</span>
            </span>
            {resolvedInwardParts.length > 1 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                {resolvedInwardParts.length} Parts
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
              <span className="text-[10px] font-mono text-[#777b86] uppercase block">Customer</span>
              <span className="font-bold text-[#17191c] truncate block mt-0.5" title={customer}>
                {customer}
              </span>
            </div>
            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
              <span className="text-[10px] font-mono text-[#777b86] uppercase block">Challan / WO</span>
              <span className="font-mono font-bold text-[#17191c] truncate block mt-0.5">{wNo || '-'}</span>
            </div>
            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
              <span className="text-[10px] font-mono text-[#777b86] uppercase block">Process</span>
              <span className="font-semibold text-[#17191c] truncate block mt-0.5" title={processType}>
                {processType}
              </span>
            </div>
            <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
              <span className="text-[10px] font-mono text-[#777b86] uppercase block">GRN • Issued</span>
              <span className="font-mono font-semibold text-[#8a6521] truncate block mt-0.5">
                {selectedGrnNo || 'Verified'} • {formatDateDDMMYYYY(issueDate)}
              </span>
            </div>
          </div>

          {/* Parts List */}
          <div className="space-y-1.5">
            {resolvedInwardParts.length > 0 ? (
              resolvedInwardParts.map((part, idx) => {
                const pStats = currentJcAssignments
                  .filter(a => {
                    const aCode = (a.partCode || '').trim().toLowerCase();
                    const aDesc = (a.partDescription || '').trim().toLowerCase();
                    return (
                      aCode === part.partCode.trim().toLowerCase() ||
                      aDesc === part.partDescription.trim().toLowerCase()
                    );
                  })
                  .reduce(
                    (acc, a) => {
                      const m = getAssignmentLiveMetrics(a);
                      acc.good += m.completedGood;
                      acc.scrap += m.scrap;
                      return acc;
                    },
                    { good: 0, scrap: 0 }
                  );
                const pBal = Math.max(0, part.targetQty - pStats.good - pStats.scrap);

                return (
                  <div
                    key={`${part.partCode}-${idx}`}
                    className="px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#17191c] truncate">{part.partDescription}</div>
                      <div className="text-[10px] font-mono text-[#777b86] truncate">{part.partCode}</div>
                    </div>
                    <div className="text-right shrink-0 font-mono text-[11px]">
                      <span className="font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                        {part.targetQty.toLocaleString('en-IN')} Pcs
                      </span>
                      {resolvedInwardParts.length > 1 && (
                        <div className="text-[10px] text-[#777b86] mt-0.5">
                          {pStats.good} OK • {pBal} Bal
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs">
                <div className="font-semibold text-[#17191c]">{partDescription}</div>
                <div className="text-[10px] font-mono text-[#777b86]">{partCode}</div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Assigned Painters */}
        <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-2xs space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#f2f2f3]">
              <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#c09748]" />
                <span>Painters ({currentJcAssignments.length})</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenAssignModal}
                  className="px-2.5 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer flex items-center gap-1 active:scale-95"
                >
                  <Plus className="w-3 h-3" />
                  <span>Assign</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPaintersTab}
                  className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition cursor-pointer active:scale-95"
                >
                  Open Tab 2 →
                </button>
              </div>
            </div>

            {currentJcAssignments.length > 0 ? (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                {currentJcAssignments.map(asg => {
                  const metrics = getAssignmentLiveMetrics(asg);
                  return (
                    <button
                      key={asg.id}
                      type="button"
                      onClick={() => onOpenPainterAssignment(asg.id)}
                      className="w-full text-left p-3 rounded-[16px] bg-[#fafafb] hover:bg-[#faf7ed] border border-[#ececec] hover:border-[#f4e5be] transition flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#17191c] truncate">
                            {asg.painterName}
                          </span>
                          <span className="text-[10px] font-mono text-[#777b86]">
                            • {getBoothShortLabel(asg)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#777b86] truncate">
                          {asg.partDescription || asg.partCode || 'Substrate'}
                          {asg.colorShade ? ` • ${asg.colorShade}` : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-[11px] text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be] inline-block">
                          {metrics.completedGood}/{asg.dailyTargetQty} Pcs
                        </span>
                        <span
                          className={`block text-[10px] font-mono mt-0.5 ${
                            asg.status.includes('Met')
                              ? 'text-emerald-700 font-bold'
                              : asg.status === 'Expired'
                                ? 'text-rose-700 font-bold'
                                : 'text-[#777b86]'
                          }`}
                        >
                          {asg.status}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-[18px] bg-[#fafafb] border border-dashed border-[#ececec] text-center space-y-2">
                <div className="text-xs font-semibold text-[#17191c]">No painters assigned yet</div>
                <button
                  type="button"
                  onClick={onOpenAssignModal}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Assign Painter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Materials Used (Collapsible • Responsive Table + Mobile Cards) */}
      <div className="bg-white rounded-[24px] border border-[#ececec] shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMaterialsSection(prev => !prev)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#fafafb] transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-[#c09748]" />
            <h3 className="font-serif text-base sm:text-lg text-[#17191c]">Materials Used</h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {aggregatedMaterials.length > 0 ? aggregatedMaterials.length : companyMaterials.length}
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#777b86] transition-transform ${showMaterialsSection ? 'rotate-180' : ''}`}
          />
        </button>

        {showMaterialsSection && (
          <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-[#f2f2f3]">
            {aggregatedMaterials.length > 0 ? (
              <>
                <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f2f2f3] text-[#17191c] font-mono border-b border-[#ececec]">
                        <th className="py-2.5 px-3.5 font-bold">Material</th>
                        <th className="py-2.5 px-3 font-bold text-right text-[#8a6521]">Issued</th>
                        <th className="py-2.5 px-3 font-bold">Batches</th>
                        <th className="py-2.5 px-3.5 font-bold">Painters</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec]">
                      {aggregatedMaterials.map((mat, idx) => (
                        <tr key={`${mat.materialName}-${idx}`} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-[#17191c]">{mat.materialName}</div>
                            <span className="text-[10px] font-mono text-[#777b86]">{mat.materialType}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#8a6521] whitespace-nowrap">
                            {mat.issued.toFixed(2)} {mat.uom}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[#17191c]">
                            {Array.from(mat.batches).join(', ') || '-'}
                          </td>
                          <td className="py-2.5 px-3.5 text-[11px] text-[#777b86]">
                            {Array.from(mat.painters).join(', ') || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-2">
                  {aggregatedMaterials.map((mat, idx) => (
                    <div
                      key={`${mat.materialName}-${idx}`}
                      className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-[#17191c]">{mat.materialName}</span>
                        <span className="font-mono font-bold text-[#8a6521] shrink-0">
                          {mat.issued.toFixed(2)} {mat.uom}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#777b86] font-mono">
                        <span>{mat.materialType}</span>
                        <span>Batch: {Array.from(mat.batches).join(', ') || '-'}</span>
                      </div>
                      <div className="text-[11px] text-[#777b86]">
                        Painters: {Array.from(mat.painters).join(', ') || '-'}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : currentJcAssignments.length > 0 && companyMaterials.length > 0 ? (
              <>
                <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f2f2f3] text-[#17191c] font-mono border-b border-[#ececec]">
                        <th className="py-2.5 px-3.5 font-bold">Material</th>
                        <th className="py-2.5 px-3 font-bold text-right text-[#8a6521]">Qty</th>
                        <th className="py-2.5 px-3.5 font-bold">Shade / Batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec]">
                      {companyMaterials.map((item, idx) => (
                        <tr key={item.id || idx} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                          <td className="py-2.5 px-3.5 font-semibold text-[#17191c]">{item.itemDescription}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#8a6521]">
                            {item.qty} {item.uom}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-[11px] text-[#777b86]">
                            {item.colour || item.batchNo || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-2">
                  {companyMaterials.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#17191c] truncate">{item.itemDescription}</div>
                        <div className="text-[11px] font-mono text-[#777b86]">
                          {item.colour || item.batchNo || '-'}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#8a6521] shrink-0">
                        {item.qty} {item.uom}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="p-4 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                No chemicals issued yet. Assign a painter in Tab 2 to raise Store demands.
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. Shift History (Collapsible • Responsive Table + Mobile Cards) */}
      <div className="bg-white rounded-[24px] border border-[#ececec] shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowShiftsSection(prev => !prev)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#fafafb] transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#c09748]" />
            <h3 className="font-serif text-base sm:text-lg text-[#17191c]">Shift History</h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {sortedShifts.length}
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#777b86] transition-transform ${showShiftsSection ? 'rotate-180' : ''}`}
          />
        </button>

        {showShiftsSection && (
          <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-[#f2f2f3]">
            {sortedShifts.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                No shifts logged yet.
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f2f2f3] text-[#17191c] font-mono border-b border-[#ececec]">
                        <th className="py-2.5 px-3.5 font-bold">Date</th>
                        <th className="py-2.5 px-3.5 font-bold">Painter &amp; Part</th>
                        <th className="py-2.5 px-3 font-bold">Booth</th>
                        <th className="py-2.5 px-3 font-bold text-right">Quota / OK / Scrap</th>
                        <th className="py-2.5 px-3.5 font-bold text-center">Achieved</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec]">
                      {sortedShifts.map((asg, idx) => {
                        const metrics = getAssignmentLiveMetrics(asg);
                        return (
                          <tr key={asg.id || idx} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                            <td className="py-2.5 px-3.5 font-mono font-bold text-[#17191c] whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{formatDateDDMMYYYY(asg.assignmentDate)}</span>
                                {asg.assignmentDate === todayIso && (
                                  <span className="px-1.5 py-0.2 rounded-full text-[9.5px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans">
                                    Today
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5">
                              <div className="font-semibold text-[#17191c]">{asg.painterName}</div>
                              <div className="text-[10.5px] text-[#777b86]">
                                {asg.partDescription || asg.partCode || '-'}
                                {asg.colorShade ? ` • ${asg.colorShade}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#777b86] whitespace-nowrap">
                              {getBoothShortLabel(asg)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                              <span className="font-bold text-[#17191c]">{asg.dailyTargetQty}</span>
                              <span className="text-[#979799] mx-1">/</span>
                              <span className="font-bold text-emerald-700">{metrics.completedGood}</span>
                              <span className="text-[#979799] mx-1">/</span>
                              <span className="font-bold text-rose-700">{metrics.scrap}</span>
                            </td>
                            <td className="py-2.5 px-3.5 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                                  metrics.efficiency >= 100
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : metrics.efficiency > 0
                                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                      : 'bg-[#f2f2f3] text-[#777b86] border-[#ececec]'
                                }`}
                              >
                                {metrics.efficiency}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-2">
                  {sortedShifts.map((asg, idx) => {
                    const metrics = getAssignmentLiveMetrics(asg);
                    return (
                      <div
                        key={asg.id || idx}
                        className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#17191c]">
                            {formatDateDDMMYYYY(asg.assignmentDate)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                            {metrics.efficiency}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#17191c] truncate">{asg.painterName}</span>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                            {getBoothShortLabel(asg)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#777b86] pt-1 border-t border-[#ececec]">
                          <span>Quota: {asg.dailyTargetQty}</span>
                          <span className="text-emerald-700 font-bold">OK: {metrics.completedGood}</span>
                          <span className="text-rose-700 font-bold">Scrap: {metrics.scrap}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
