import React from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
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
    <div className="space-y-3">
      {/* Gate 1: First Part Approval (FPA) */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] font-mono font-bold text-[11px] flex items-center justify-center border border-[#f4e5be] shrink-0">
              G1
            </span>
            <h4 className="font-serif text-sm sm:text-base text-[#17191c]">FPA (First Part)</h4>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                isFpaApproved
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
              }`}
            >
              {isFpaApproved ? 'Approved' : 'Due'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeFpaRecord ? (
              <>
                <button
                  type="button"
                  onClick={() => downloadStandardFPAPdf(activeFpaRecord, pdfTraceContext)}
                  className="h-7 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition flex items-center gap-1 cursor-pointer active:scale-95"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFpaModal}
                  className="h-7 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition flex items-center gap-1 cursor-pointer active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#777b86]" />
                  <span>Re-Test</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenFpaModal}
                className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-xs shadow-2xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Start FPA</span>
              </button>
            )}
          </div>
        </div>

        {activeFpaRecord ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded-[14px] bg-emerald-50/70 border border-emerald-200/80 text-center">
                <span className="text-[10px] text-emerald-800 uppercase font-mono font-bold block">
                  ΔE
                </span>
                <span className="font-mono font-bold text-sm sm:text-base text-emerald-900">
                  {activeFpaRecord.requiresDeltaE !== false && activeFpaRecord.deltaE !== undefined
                    ? Number(activeFpaRecord.deltaE).toFixed(2)
                    : 'N/A'}
                </span>
              </div>

              <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-center">
                <span className="text-[10px] text-[#777b86] uppercase font-mono font-bold block">
                  DFT
                </span>
                <span className="font-mono font-bold text-sm sm:text-base text-[#17191c]">
                  {activeFpaRecord.dftMicrons ?? '38'} µm
                </span>
              </div>

              <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-center">
                <span className="text-[10px] text-[#777b86] uppercase font-mono font-bold block">
                  Gloss
                </span>
                <span className="font-mono font-bold text-sm sm:text-base text-[#17191c]">
                  {activeFpaRecord.glossValue60 ?? '92'} GU
                </span>
              </div>

              <div className="p-2.5 rounded-[14px] bg-emerald-50/70 border border-emerald-200/80 text-center">
                <span className="text-[10px] text-emerald-800 uppercase font-mono font-bold block">
                  Adhesion
                </span>
                <span className="font-mono font-bold text-sm sm:text-base text-emerald-900">
                  {activeFpaRecord.crossHatchAdhesion ?? '5B'}
                </span>
              </div>
            </div>

            <div className="px-3 py-2 rounded-[12px] bg-[#fafafb] border border-[#ececec] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#777b86]">
              <span className="font-mono font-bold text-[#17191c]">{activeFpaRecord.reportNo}</span>
              <span>•</span>
              <span className="font-mono">{formatDateDDMMYYYY(activeFpaRecord.date)}</span>
              <span>•</span>
              <span className="text-[#17191c] font-medium">{activeFpaRecord.painter}</span>
              <span>•</span>
              <span className="font-mono text-[#8a6521]">{activeFpaRecord.paintBatch}</span>
              <span className="ml-auto inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>{activeFpaRecord.qcEngineer}</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-[14px] bg-[#faf7ed] border border-dashed border-[#f4e5be] text-center">
            <span className="text-xs text-[#8a6521] font-medium">
              Complete Golden Sample check before mass run.
            </span>
          </div>
        )}
      </div>

      {/* Gate 2: In-Process Quality Control (IPQC) */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] font-mono font-bold text-[11px] flex items-center justify-center border border-[#f4e5be] shrink-0">
              G2
            </span>
            <h4 className="font-serif text-sm sm:text-base text-[#17191c]">
              IPQC Audits ({activeIpqcRecords.length})
            </h4>
          </div>

          <button
            type="button"
            onClick={onOpenIpqcModal}
            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-[#c09748]" />
            <span>Add Audit</span>
          </button>
        </div>

        {activeIpqcRecords.length > 0 ? (
          <div className="space-y-1.5">
            {activeIpqcRecords.map((rec, idx) => (
              <div
                key={rec.reportNo || idx}
                className="px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                  <span className="font-mono font-bold text-[#17191c]">{rec.reportNo}</span>
                  <span className="text-[#777b86] font-mono text-[11px]">
                    • {formatDateDDMMYYYY(rec.date)}
                  </span>
                  <span className="text-[#17191c] font-medium truncate">
                    • {rec.painter}
                  </span>
                  {rec.deltaE !== undefined && (
                    <span className="text-[#8a6521] font-mono text-[11px] font-bold">
                      • ΔE {Number(rec.deltaE).toFixed(2)}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      (rec.result || 'Pass') === 'Pass'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {rec.result || 'Pass'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => downloadStandardIPQCPdf(rec, pdfTraceContext)}
                  className="h-7 px-2.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#ececec] hover:border-[#f4e5be] text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer self-start sm:self-auto shrink-0"
                >
                  <Download className="w-3 h-3" />
                  <span>PDF</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-[14px] bg-[#fafafb] border border-dashed border-[#ececec] text-center">
            <span className="text-xs text-[#777b86]">No IPQC audits logged yet.</span>
          </div>
        )}
      </div>
    </div>
  );
};
