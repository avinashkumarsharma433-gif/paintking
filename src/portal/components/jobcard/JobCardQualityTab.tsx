import React from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AssignmentMaterialLog,
  FPARecord,
  IPQCRecord,
  JobCard,
  MaterialInwardRecord,
  MaterialRequisitionNote,
  PaintMixingRecord,
  PainterAssignment,
  PlantLocation,
  StockBatch,
} from '../../types/portalTypes';
import {
  downloadStandardFPAPdf,
  downloadStandardIPQCPdf,
  formatDateDDMMYYYY,
} from '../../utils/pdfStandardHeader';

interface JobCardQualityTabProps {
  jobCardNo: string;
  partCode: string;
  activeFpaRecord?: FPARecord;
  isFpaApproved: boolean;
  activeIpqcRecords: IPQCRecord[];
  onOpenFpaModal: () => void;
  onOpenIpqcModal: () => void;
  jobCards: JobCard[];
  painterAssignments: PainterAssignment[];
  materialRequisitions: MaterialRequisitionNote[];
  assignmentMaterialLogs: AssignmentMaterialLog[];
  stockBatches: StockBatch[];
  materialInwardLogs: MaterialInwardRecord[];
  paintMixing: PaintMixingRecord[];
  activePlant: PlantLocation;
}

export const JobCardQualityTab: React.FC<JobCardQualityTabProps> = ({
  jobCardNo,
  partCode,
  activeFpaRecord,
  isFpaApproved,
  activeIpqcRecords,
  onOpenFpaModal,
  onOpenIpqcModal,
  jobCards,
  painterAssignments,
  materialRequisitions,
  assignmentMaterialLogs,
  stockBatches,
  materialInwardLogs,
  paintMixing,
  activePlant,
}) => {
  const pdfTraceContext = {
    jobCards,
    painterAssignments,
    materialRequisitions,
    assignmentMaterialLogs,
    stockBatches,
    materialInwardLogs,
    paintMixing,
    activePlant,
  };

  return (
    <div className="space-y-4">
      {/* Compact QA Status Strip */}
      <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#8a6521]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-serif text-base sm:text-lg text-[#17191c] leading-tight">
              Quality Gates (FPA • IPQC)
            </h3>
            <p className="text-[11px] font-mono text-[#777b86] truncate">
              {jobCardNo} • {partCode}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold flex items-center gap-1.5 border ${
              isFpaApproved
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
            }`}
          >
            {isFpaApproved ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#c09748]" />
            )}
            <span>FPA: {isFpaApproved ? 'Approved' : 'Due'}</span>
          </span>

          <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold flex items-center gap-1.5 border bg-[#fafafb] text-[#17191c] border-[#ececec]">
            <Clock className="w-3.5 h-3.5 text-[#c09748]" />
            <span>IPQC: {activeIpqcRecords.length} Audits</span>
          </span>
        </div>
      </div>

      {/* Gate 1: First Part Approval (FPA) */}
      <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#f2f2f3]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[#faf3e0] text-[#8a6521] font-mono font-bold text-xs flex items-center justify-center border border-[#f4e5be] shrink-0">
              G1
            </span>
            <h4 className="font-serif text-base sm:text-lg text-[#17191c]">
              First Part Approval (FPA)
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeFpaRecord ? (
              <>
                <button
                  type="button"
                  onClick={() => downloadStandardFPAPdf(activeFpaRecord, pdfTraceContext)}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>FPA PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFpaModal}
                  className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#777b86]" />
                  <span>Re-Test</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenFpaModal}
                className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-xs shadow-2xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Start FPA</span>
              </button>
            )}
          </div>
        </div>

        {activeFpaRecord ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3.5 rounded-[18px] bg-emerald-50/70 border border-emerald-200/80 text-center space-y-0.5">
                <span className="text-[10px] text-emerald-800 uppercase font-mono font-bold block">
                  Spectro ΔE
                </span>
                <span className="font-mono font-bold text-xl text-emerald-900 block">
                  {activeFpaRecord.requiresDeltaE !== false && activeFpaRecord.deltaE !== undefined
                    ? Number(activeFpaRecord.deltaE).toFixed(2)
                    : 'N/A'}
                </span>
              </div>

              <div className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] text-center space-y-0.5">
                <span className="text-[10px] text-[#777b86] uppercase font-mono font-bold block">
                  DFT (µm)
                </span>
                <span className="font-mono font-bold text-xl text-[#17191c] block">
                  {activeFpaRecord.dftMicrons ?? '38'}
                </span>
              </div>

              <div className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] text-center space-y-0.5">
                <span className="text-[10px] text-[#777b86] uppercase font-mono font-bold block">
                  60° Gloss
                </span>
                <span className="font-mono font-bold text-xl text-[#17191c] block">
                  {activeFpaRecord.glossValue60 ?? '92'} GU
                </span>
              </div>

              <div className="p-3.5 rounded-[18px] bg-emerald-50/70 border border-emerald-200/80 text-center space-y-0.5">
                <span className="text-[10px] text-emerald-800 uppercase font-mono font-bold block">
                  Adhesion
                </span>
                <span className="font-mono font-bold text-xl text-emerald-900 block">
                  {activeFpaRecord.crossHatchAdhesion ?? '5B'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-[#777b86] font-mono uppercase block">Report</span>
                <span className="font-mono font-bold text-[#17191c]">{activeFpaRecord.reportNo}</span>
                <div className="text-[10.5px] text-[#777b86] font-mono">
                  {formatDateDDMMYYYY(activeFpaRecord.date)}
                </div>
              </div>
              <div>
                <span className="text-[10px] text-[#777b86] font-mono uppercase block">Painter &amp; Booth</span>
                <span className="font-semibold text-[#17191c] truncate block">
                  {activeFpaRecord.painter}
                </span>
                <div className="text-[10.5px] text-[#777b86] font-mono">{activeFpaRecord.booth}</div>
              </div>
              <div>
                <span className="text-[10px] text-[#777b86] font-mono uppercase block">Paint Batch</span>
                <span className="font-mono font-bold text-[#8a6521]">{activeFpaRecord.paintBatch}</span>
                <div className="text-[10.5px] text-[#777b86]">{activeFpaRecord.color}</div>
              </div>
              <div>
                <span className="text-[10px] text-[#777b86] font-mono uppercase block">Verified By</span>
                <span className="font-semibold text-emerald-800 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{activeFpaRecord.qcEngineer}</span>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-[18px] bg-[#faf7ed] border border-dashed border-[#f4e5be] text-center space-y-2.5">
            <p className="text-xs font-semibold text-[#17191c]">
              FPA Golden Part approval is pending before mass run.
            </p>
            <button
              type="button"
              onClick={onOpenFpaModal}
              className="px-4 py-2 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-xs shadow-2xs transition inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Start FPA</span>
            </button>
          </div>
        )}
      </div>

      {/* Gate 2: In-Process Quality Control (IPQC) */}
      <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#f2f2f3]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[#faf3e0] text-[#8a6521] font-mono font-bold text-xs flex items-center justify-center border border-[#f4e5be] shrink-0">
              G2
            </span>
            <h4 className="font-serif text-base sm:text-lg text-[#17191c]">
              In-Process Audits (IPQC)
            </h4>
          </div>

          <button
            type="button"
            onClick={onOpenIpqcModal}
            className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-[#c09748]" />
            <span>Add Audit</span>
          </button>
        </div>

        {activeIpqcRecords.length > 0 ? (
          <div className="space-y-2.5">
            {activeIpqcRecords.map((rec, idx) => (
              <div
                key={rec.reportNo || idx}
                className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-bold text-[#17191c]">{rec.reportNo}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[#777b86] border border-[#ececec] font-mono text-[10px]">
                      {formatDateDDMMYYYY(rec.date)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be] font-mono text-[10px] font-bold">
                      {rec.shift || 'Shift A'} • {rec.booth || 'Booth #1'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        (rec.result || 'Pass') === 'Pass'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {rec.result || 'Pass'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#777b86] truncate">
                    Painter: <strong className="text-[#17191c]">{rec.painter}</strong> • QA:{' '}
                    <strong className="text-[#17191c]">
                      {rec.inspector || rec.verifiedBy || 'QC Inspector'}
                    </strong>
                    {rec.deltaE !== undefined && (
                      <span>
                        {' '}
                        • ΔE <strong className="text-[#8a6521] font-mono">{Number(rec.deltaE).toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => downloadStandardIPQCPdf(rec, pdfTraceContext)}
                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#ececec] hover:border-[#f4e5be] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>IPQC PDF</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 rounded-[18px] bg-[#fafafb] border border-dashed border-[#ececec] text-center space-y-2.5">
            <p className="text-xs font-semibold text-[#17191c]">No IPQC audits logged yet.</p>
            <button
              type="button"
              onClick={onOpenIpqcModal}
              className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Add First Audit</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
