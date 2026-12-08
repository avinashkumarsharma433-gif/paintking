import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Layers,
  PackageCheck,
  Plus,
  RotateCcw,
  ShieldCheck,
  Users,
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
  wNo,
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
  getAssignmentLiveMetrics,
  onOpenQualityTab,
  onOpenPainterAssignment,
  onOpenAssignModal,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [detailsView, setDetailsView] = useState<'MATERIALS' | 'SHIFTS'>('MATERIALS');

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
  const materialCount =
    aggregatedMaterials.length > 0 ? aggregatedMaterials.length : companyMaterials.length;

  return (
    <div className="space-y-3">
      {/* 1. 4-KPI Summary + Progress & FPA Quick Link (ERP compact scale) */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bg-[#fafafb] p-2.5 rounded-[14px] border border-[#ececec]">
            <span className="text-[10px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
              <Layers className="w-3 h-3 text-[#c09748]" />
              <span>Target</span>
            </span>
            <div className="font-mono text-sm sm:text-base font-bold text-[#17191c] mt-0.5">
              {targetQty.toLocaleString('en-IN')}{' '}
              <span className="text-[10px] font-normal text-[#777b86]">Pcs</span>
            </div>
          </div>

          <div className="bg-[#faf7ed] p-2.5 rounded-[14px] border border-[#f4e5be]">
            <span className="text-[10px] font-mono uppercase text-[#8a6521] font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-[#c09748]" />
              <span>OK</span>
            </span>
            <div className="font-mono text-sm sm:text-base font-bold text-[#8a6521] mt-0.5">
              {masterMetrics.good.toLocaleString('en-IN')}{' '}
              <span className="text-[10px] font-normal text-[#777b86]">
                ({masterMetrics.progressPct}%)
              </span>
            </div>
          </div>

          <div className="bg-amber-50/70 p-2.5 rounded-[14px] border border-amber-200">
            <span className="text-[10px] font-mono uppercase text-amber-800 font-bold flex items-center gap-1">
              <RotateCcw className="w-3 h-3 text-amber-600" />
              <span>Rework</span>
            </span>
            <div className="font-mono text-sm sm:text-base font-bold text-amber-900 mt-0.5">
              {masterMetrics.rework.toLocaleString('en-IN')}{' '}
              <span className="text-[10px] font-normal text-amber-700">
                ({masterMetrics.reworkPct}%)
              </span>
            </div>
          </div>

          <div className="bg-rose-50/70 p-2.5 rounded-[14px] border border-rose-200">
            <span className="text-[10px] font-mono uppercase text-rose-800 font-bold flex items-center gap-1">
              <AlertCircle className="w-3 h-3 text-rose-600" />
              <span>Scrap</span>
            </span>
            <div className="font-mono text-sm sm:text-base font-bold text-rose-900 mt-0.5">
              {masterMetrics.scrap.toLocaleString('en-IN')}{' '}
              <span className="text-[10px] font-normal text-rose-700">
                ({masterMetrics.scrapPct}%)
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#777b86]">
              Balance:{' '}
              <strong className="text-[#17191c]">
                {masterMetrics.remaining.toLocaleString('en-IN')} Pcs
              </strong>
              {' • '}
              Due {formatDateDDMMYYYY(deadlineDate)} {deadlineTime}
            </span>
            <button
              type="button"
              onClick={onOpenQualityTab}
              className={`h-6 px-2.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer transition active:scale-95 ${
                isFpaApproved
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-[#faf7ed] hover:bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              <span>
                {isFpaApproved
                  ? `FPA OK (${activeFpaRecord?.reportNo || 'Pass'})`
                  : 'FPA Due →'}
              </span>
            </button>
          </div>
          <div className="h-1.5 w-full bg-[#f2f2f3] rounded-full overflow-hidden flex border border-[#ececec]">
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

      {/* 2. Two-Column Core: Parts | Painters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Left: Parts */}
        <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
            <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Parts ({resolvedInwardParts.length || 1})</span>
            </span>
            <span className="text-[10.5px] font-mono text-[#777b86]">
              WO: {wNo || '-'} • {formatDateDDMMYYYY(issueDate)}
            </span>
          </div>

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

        {/* Right: Painters */}
        <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
            <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Painters ({currentJcAssignments.length})</span>
            </span>
            <button
              type="button"
              onClick={onOpenAssignModal}
              className="h-7 px-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer flex items-center gap-1 active:scale-95"
            >
              <Plus className="w-3 h-3" />
              <span>Assign</span>
            </button>
          </div>

          {currentJcAssignments.length > 0 ? (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
              {currentJcAssignments.map(asg => {
                const metrics = getAssignmentLiveMetrics(asg);
                return (
                  <button
                    key={asg.id}
                    type="button"
                    onClick={() => onOpenPainterAssignment(asg.id)}
                    className="w-full text-left p-2.5 sm:p-3 rounded-[16px] bg-[#fafafb] hover:bg-[#faf7ed] border border-[#ececec] hover:border-[#f4e5be] transition flex items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#17191c] truncate">
                        {asg.painterName}{' '}
                        <span className="font-mono font-normal text-[10.5px] text-[#777b86]">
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
                        {metrics.completedGood}/{asg.dailyTargetQty}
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
            <div className="p-5 rounded-[18px] bg-[#fafafb] border border-dashed border-[#ececec] text-center space-y-2">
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

      {/* 3. Single Compact Collapsible Drawer: Materials & Shifts */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDetails(prev => !prev)}
          className="w-full px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#fafafb] transition cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#17191c]">
            <PackageCheck className="w-3.5 h-3.5 text-[#c09748]" />
            <span>Materials &amp; Shift Log</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {materialCount} Chem • {sortedShifts.length} Shifts
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#777b86] transition-transform ${showDetails ? 'rotate-180' : ''}`}
          />
        </button>

        {showDetails && (
          <div className="px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-[#f2f2f3] space-y-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDetailsView('MATERIALS')}
                className={`h-7 px-3 rounded-full text-xs font-semibold border cursor-pointer transition ${
                  detailsView === 'MATERIALS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                    : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                }`}
              >
                Chemicals ({materialCount})
              </button>
              <button
                type="button"
                onClick={() => setDetailsView('SHIFTS')}
                className={`h-7 px-3 rounded-full text-xs font-semibold border cursor-pointer transition ${
                  detailsView === 'SHIFTS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                    : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                }`}
              >
                Shifts ({sortedShifts.length})
              </button>
            </div>

            {detailsView === 'MATERIALS' ? (
              aggregatedMaterials.length > 0 ? (
                <>
                  <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#f2f2f3] text-[#17191c] font-mono border-b border-[#ececec]">
                          <th className="py-2 px-3 font-bold">Material</th>
                          <th className="py-2 px-3 font-bold text-right text-[#8a6521]">Issued</th>
                          <th className="py-2 px-3 font-bold">Batch</th>
                          <th className="py-2 px-3 font-bold">Painters</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec]">
                        {aggregatedMaterials.map((mat, idx) => (
                          <tr key={`${mat.materialName}-${idx}`} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                            <td className="py-2 px-3 font-semibold text-[#17191c]">{mat.materialName}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-[#8a6521]">
                              {mat.issued.toFixed(2)} {mat.uom}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-[#777b86]">
                              {Array.from(mat.batches).join(', ') || '-'}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-[#777b86]">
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
                        className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 text-xs space-y-1"
                      >
                        <div className="flex justify-between gap-2 font-bold text-[#17191c]">
                          <span>{mat.materialName}</span>
                          <span className="font-mono text-[#8a6521]">{mat.issued.toFixed(2)} {mat.uom}</span>
                        </div>
                        <div className="text-[11px] font-mono text-[#777b86]">
                          Batch: {Array.from(mat.batches).join(', ') || '-'} • {Array.from(mat.painters).join(', ') || '-'}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : companyMaterials.length > 0 ? (
                <div className="space-y-1.5">
                  {companyMaterials.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[#17191c] truncate">{item.itemDescription}</span>
                      <span className="font-mono font-bold text-[#8a6521] shrink-0">
                        {item.qty} {item.uom}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 text-center text-xs text-[#777b86]">No chemicals issued yet.</div>
              )
            ) : sortedShifts.length === 0 ? (
              <div className="p-3 text-center text-xs text-[#777b86]">No shifts logged yet.</div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f2f2f3] text-[#17191c] font-mono border-b border-[#ececec]">
                        <th className="py-2 px-3 font-bold">Date</th>
                        <th className="py-2 px-3 font-bold">Painter &amp; Part</th>
                        <th className="py-2 px-3 font-bold text-right">Quota / OK / Scrap</th>
                        <th className="py-2 px-3 font-bold text-center">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec]">
                      {sortedShifts.map((asg, idx) => {
                        const m = getAssignmentLiveMetrics(asg);
                        return (
                          <tr key={asg.id || idx} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                            <td className="py-2 px-3 font-mono font-bold text-[#17191c] whitespace-nowrap">
                              {formatDateDDMMYYYY(asg.assignmentDate)}
                              {asg.assignmentDate === todayIso && (
                                <span className="ml-1.5 px-1.5 rounded-full text-[9.5px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans">
                                  Today
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <span className="font-semibold text-[#17191c]">{asg.painterName}</span>
                              <span className="text-[#777b86] text-[11px] ml-1.5">• {getBoothShortLabel(asg)}</span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              <span className="font-bold">{asg.dailyTargetQty}</span> /{' '}
                              <span className="text-emerald-700 font-bold">{m.completedGood}</span> /{' '}
                              <span className="text-rose-700 font-bold">{m.scrap}</span>
                            </td>
                            <td className="py-2 px-3 text-center font-mono font-bold text-[#8a6521]">
                              {m.efficiency}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="md:hidden space-y-2">
                  {sortedShifts.map((asg, idx) => {
                    const m = getAssignmentLiveMetrics(asg);
                    return (
                      <div
                        key={asg.id || idx}
                        className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-bold">
                          <span>{asg.painterName}</span>
                          <span className="font-mono text-[#8a6521]">{m.efficiency}%</span>
                        </div>
                        <div className="flex justify-between text-[11px] font-mono text-[#777b86]">
                          <span>{formatDateDDMMYYYY(asg.assignmentDate)}</span>
                          <span>{m.completedGood}/{asg.dailyTargetQty} OK • {m.scrap} Sc</span>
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
