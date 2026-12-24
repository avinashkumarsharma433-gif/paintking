import React, { useState, useEffect, useRef } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { JobCard, FinalQualityRelease, IPQCSlotObservation } from '../types/portalTypes';
import {
  CheckCircle2,
  X,
  Download,
  ShieldCheck,
  Check,
  FileText,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { downloadStandardOqcPdf, downloadStandardProductionOfferingPdf, formatDateDDMMYYYY, resolveJobCardTraceability } from '../utils/pdfStandardHeader';
import { QCBusinessDetailsCard, buildProductionQcBusinessProps } from './QCBusinessDetailsCard';
import { DefectPhotoReasonRow } from './DefectPhotoReasonRow';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';

interface OQCModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobCard?: JobCard | null;
  onSuccess?: () => void;
}

export interface OQCVisualItem {
  id: string;
  name: string;
  spec: string;
  tech: string;
  s1: 'Pass' | 'Fail';
  s2: 'Pass' | 'Fail';
  s3: 'Pass' | 'Fail';
  s4: 'Pass' | 'Fail';
  s5: 'Pass' | 'Fail';
}

const DEFAULT_OQC_VISUAL_PARAMS: { id: string; name: string; spec: string; tech: string }[] = [
  { id: 'A', name: 'Damage', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'B', name: 'Scratch', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'C', name: 'Sink Mark', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'D', name: 'Short fill', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'E', name: 'Bubble', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'F', name: 'Pin Mark', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'G', name: 'Dust Spot', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'H', name: 'Over Paint', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'I', name: 'Paint Missing', spec: 'Not Allowed', tech: 'Visual' },
  { id: 'J', name: 'Colour', spec: 'As per Approved Sample', tech: 'Visual' },
  { id: 'K', name: 'Overall Finishing', spec: 'Perfect', tech: 'Visual' }
];

export const OQCModal: React.FC<OQCModalProps> = ({
  isOpen,
  onClose,
  jobCard,
  onSuccess
}) => {
  const {
    addOQCRelease,
    activePlant,
    currentUser,
    fpaRecords,
    ipqcRecords,
    painterAssignments,
    materialRequisitions,
    assignmentMaterialLogs,
    stockBatches,
    materialInwardLogs,
    paintMixing
  } = usePortalStore();

  // Multi-step: Step 1 (Visual Checks & Delta-E) | Step 2 (Sampling Counts & Dual Sign-off)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Header & Job Meta
  const [reportNo, setReportNo] = useState<string>(() => `PK-OQC-2026-${Math.floor(1000 + Math.random() * 9000)}`);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [customer, setCustomer] = useState<string>('');
  const [woNo, setWoNo] = useState<string>('');
  const [partCode, setPartCode] = useState<string>('');
  const [partDescription, setPartDescription] = useState<string>('');
  const [model, setModel] = useState<string>('');
  const [color, setColor] = useState<string>('');
  const [paintDescription, setPaintDescription] = useState<string>('');
  const [paintBatch, setPaintBatch] = useState<string>('');
  const [thinnerBatch, setThinnerBatch] = useState<string>('');
  const [painter, setPainter] = useState<string>('');
  const [booth, setBooth] = useState<string>('');
  const [offeredQty, setOfferedQty] = useState<number>(0);
  const [sampledQty, setSampledQty] = useState<number>(0);
  const [rejectedQty, setRejectedQty] = useState<number>(0);
  const [lotAcceptance, setLotAcceptance] = useState<'Accepted' | 'Rejected' | 'Hold'>('Accepted');
  const [includeDeltaReport, setIncludeDeltaReport] = useState<boolean>(false);
  const [deltaOrigin, setDeltaOrigin] = useState<'Manual' | 'IPQC' | 'None'>('None');
  const [activeVisualSample, setActiveVisualSample] = useState<'s1' | 's2' | 's3' | 's4' | 's5'>('s1');
  const [activeSpectroSample, setActiveSpectroSample] = useState<'s1' | 's2' | 's3' | 's4' | 's5'>('s1');

  // Spectrometer Values (Master benchmarks + 5 Samples S1 to S5)
  const [masterL, setMasterL] = useState<number | string>('');
  const [masterA, setMasterA] = useState<number | string>('');
  const [masterB, setMasterB] = useState<number | string>('');

  // 5 Samples for Delta Value Test (empty unless populated from IPQC or typed manually)
  const [sampleSpectro, setSampleSpectro] = useState<{
    s1: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s2: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s3: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s4: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s5: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
  }>({
    s1: { L: '', a: '', b: '', deltaE: '' },
    s2: { L: '', a: '', b: '', deltaE: '' },
    s3: { L: '', a: '', b: '', deltaE: '' },
    s4: { L: '', a: '', b: '', deltaE: '' },
    s5: { L: '', a: '', b: '', deltaE: '' }
  });

  // Sign-off
  const [preparedBy, setPreparedBy] = useState<string>(currentUser?.name || '');
  const [approvedBy, setApprovedBy] = useState<string>(currentUser?.name || '');
  const [acceptanceProductionIncharge, setAcceptanceProductionIncharge] = useState<string>(currentUser?.name || '');

  // 11 Visual Parameters (S1 to S5)
  const [visualItems, setVisualItems] = useState<OQCVisualItem[]>(() =>
    DEFAULT_OQC_VISUAL_PARAMS.map(p => ({
      ...p,
      s1: 'Pass',
      s2: 'Pass',
      s3: 'Pass',
      s4: 'Pass',
      s5: 'Pass'
    }))
  );

  const [createdRelease, setCreatedRelease] = useState<FinalQualityRelease | null>(null);
  const [oqcDefectPhotos, setOqcDefectPhotos] = useState<Record<string, { reason?: string; photoUrl?: string }>>({});
  const [uploadingDefectKeys, setUploadingDefectKeys] = useState<Record<string, boolean>>({});
  const isAnyDefectUploading = Object.values(uploadingDefectKeys).some(Boolean);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const oqcDraftKey = `oqc_modal::${jobCard?.jobCardNo || 'default'}`;
  const hydratedDraftKeyRef = useRef<string | null>(null);

  useEffect(() => {
    scrollBodyRef.current?.scrollTo({ top: 0 });
  }, [currentStep]);

  // Lock background scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const mainEl = document.querySelector('main');
    const prevMainOverflow = mainEl ? mainEl.style.overflow : '';

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (mainEl) mainEl.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      if (mainEl) mainEl.style.overflow = prevMainOverflow;
    };
  }, [isOpen]);

  // Populate from active jobCard, FPA & IPQC on open (preserving any unsaved draft)
  useEffect(() => {
    if (!isOpen) {
      hydratedDraftKeyRef.current = null;
      return;
    }
    setReportNo(`PK-OQC-2026-${Math.floor(1000 + Math.random() * 9000)}`);
    setDate(new Date().toISOString().split('T')[0]);
    setUploadingDefectKeys({});
    setCreatedRelease(null);

    if (jobCard) {
      if (jobCard.customer) setCustomer(jobCard.customer);
      if (jobCard.woNo) setWoNo(jobCard.woNo);
      if (jobCard.partCode) setPartCode(jobCard.partCode);
      if (jobCard.partDescription) setPartDescription(jobCard.partDescription);
      if (jobCard.model) setModel(jobCard.model);
      if (jobCard.color) setColor(jobCard.color);
    }

    const jcNo = jobCard?.jobCardNo;
    const matchFpa = fpaRecords.find(
      f => (jcNo && f.jobCardNo === jcNo) || (jobCard?.woNo && f.woNo === jobCard.woNo)
    );
    const matchIpqc = ipqcRecords.find(
      ip => (jcNo && ip.jobCardNo === jcNo) || (jobCard?.woNo && ip.woNo === jobCard.woNo)
    );

    const liveTrace = resolveJobCardTraceability(jobCard || undefined, {
      painterAssignments,
      materialRequisitions,
      assignmentMaterialLogs,
      stockBatches,
      materialInwardLogs,
      paintMixing,
      activePlant
    });

    setModel(jobCard?.family || jobCard?.model || matchFpa?.family || matchIpqc?.family || '');
    setColor(liveTrace.color || matchIpqc?.color || matchFpa?.color || (jobCard?.color && !/multi-colour|painter-wise/i.test(jobCard.color) ? jobCard.color : ''));
    setPaintDescription(liveTrace.paintDescription || matchIpqc?.paintDescription || matchFpa?.paintDescription || '');
    setPaintBatch(liveTrace.paintBatch || matchIpqc?.paintBatchNumber || matchIpqc?.paintBatch || matchFpa?.paintBatch || '');
    setThinnerBatch(liveTrace.thinnerBatch || matchIpqc?.thinnerBatchNumber || matchIpqc?.thinnerBatch || matchFpa?.thinnerBatch || '');
    setPainter(liveTrace.painter || matchIpqc?.painter || matchFpa?.painter || '');
    setBooth(liveTrace.booth || matchIpqc?.paintingBooth || matchIpqc?.booth || matchFpa?.booth || '');

    const saved = readFormDraft<{
      currentStep: 1 | 2;
      offeredQty: number;
      sampledQty: number;
      rejectedQty: number;
      lotAcceptance: 'Accepted' | 'Rejected' | 'Hold';
      includeDeltaReport: boolean;
      deltaOrigin: 'Manual' | 'IPQC' | 'None';
      masterL: number | string;
      masterA: number | string;
      masterB: number | string;
      sampleSpectro: typeof sampleSpectro;
      visualItems: OQCVisualItem[];
      oqcDefectPhotos: Record<string, { reason?: string; photoUrl?: string }>;
      preparedBy: string;
      approvedBy: string;
      acceptanceProductionIncharge: string;
    }>(oqcDraftKey);

    if (saved) {
      setCurrentStep(saved.currentStep === 2 ? 2 : 1);
      setOfferedQty(saved.offeredQty);
      setSampledQty(saved.sampledQty);
      setRejectedQty(saved.rejectedQty);
      setLotAcceptance(saved.lotAcceptance || 'Accepted');
      setIncludeDeltaReport(Boolean(saved.includeDeltaReport));
      setDeltaOrigin(saved.deltaOrigin || 'None');
      setMasterL(saved.masterL);
      setMasterA(saved.masterA);
      setMasterB(saved.masterB);
      if (saved.sampleSpectro) setSampleSpectro(saved.sampleSpectro);
      if (Array.isArray(saved.visualItems) && saved.visualItems.length > 0) setVisualItems(saved.visualItems);
      setOqcDefectPhotos(saved.oqcDefectPhotos || {});
      setPreparedBy(saved.preparedBy || currentUser?.name || '');
      setApprovedBy(saved.approvedBy || currentUser?.name || '');
      setAcceptanceProductionIncharge(saved.acceptanceProductionIncharge || currentUser?.name || '');
      hydratedDraftKeyRef.current = oqcDraftKey;
      return;
    }

    setCurrentStep(1);
    setActiveVisualSample('s1');
    setOqcDefectPhotos({});
    setActiveSpectroSample('s1');
    setRejectedQty(0);
    setLotAcceptance('Accepted');

    if (jobCard) {
      const offer = jobCard.goodQty || jobCard.sprayedQty || jobCard.targetQty || 1000;
      setOfferedQty(offer);
      setSampledQty(Math.max(5, Math.ceil(offer * 0.1)));
    }

    const mL = matchIpqc?.masterL ?? matchFpa?.masterLab?.masterL ?? matchFpa?.masterL ?? '';
    const mA = matchIpqc?.masterA ?? matchFpa?.masterLab?.masterA ?? matchFpa?.masterA ?? '';
    const mB = matchIpqc?.masterB ?? matchFpa?.masterLab?.masterB ?? matchFpa?.masterB ?? '';
    setMasterL(mL);
    setMasterA(mA);
    setMasterB(mB);

    if (matchIpqc) {
      const rawSlots = Object.values(matchIpqc.timeSlots || {}) as Array<IPQCSlotObservation | undefined>;
      const slots = rawSlots.filter((s): s is IPQCSlotObservation => Boolean(s && s.deltaE !== '' && s.deltaE !== undefined && Number(s.deltaE) > 0));
      if (slots.length > 0 || Number(matchIpqc.deltaE || 0) > 0) {
        setIncludeDeltaReport(true);
        setDeltaOrigin('IPQC');
        const getSlot = (idx: number) => {
          const s = slots[idx] || slots[0];
          return {
            L: s?.L ?? matchIpqc.L ?? mL,
            a: s?.a ?? matchIpqc.a ?? mA,
            b: s?.b ?? matchIpqc.b ?? mB,
            deltaE: s?.deltaE ?? matchIpqc.deltaE ?? ''
          };
        };
        setSampleSpectro({
          s1: getSlot(0),
          s2: getSlot(1),
          s3: getSlot(2),
          s4: getSlot(3),
          s5: getSlot(4)
        });
      } else {
        setIncludeDeltaReport(false);
        setDeltaOrigin('None');
      }
    } else {
      setIncludeDeltaReport(false);
      setDeltaOrigin('None');
    }
    hydratedDraftKeyRef.current = oqcDraftKey;
  }, [jobCard, ipqcRecords, fpaRecords, isOpen, oqcDraftKey]);

  useEffect(() => {
    if (!isOpen || createdRelease || hydratedDraftKeyRef.current !== oqcDraftKey) return;
    writeFormDraft(oqcDraftKey, {
      currentStep,
      offeredQty,
      sampledQty,
      rejectedQty,
      lotAcceptance,
      includeDeltaReport,
      deltaOrigin,
      masterL,
      masterA,
      masterB,
      sampleSpectro,
      visualItems,
      oqcDefectPhotos,
      preparedBy,
      approvedBy,
      acceptanceProductionIncharge
    });
  }, [
    isOpen, createdRelease, oqcDraftKey, currentStep, offeredQty, sampledQty,
    rejectedQty, lotAcceptance, includeDeltaReport, deltaOrigin, masterL, masterA,
    masterB, sampleSpectro, visualItems, oqcDefectPhotos, preparedBy, approvedBy,
    acceptanceProductionIncharge
  ]);

  if (!isOpen) return null;

  // Toggle single sample OK / NOT OK
  const toggleSampleStatus = (id: string, sampleKey: 's1' | 's2' | 's3' | 's4' | 's5') => {
    setVisualItems(prev => prev.map(item => {
      if (item.id === id) {
        return {
          ...item,
          [sampleKey]: item[sampleKey] === 'Pass' ? 'Fail' : 'Pass'
        };
      }
      return item;
    }));
  };

  // Quick mark all samples as OK
  const markAllVisualOk = () => {
    setVisualItems(prev => prev.map(item => ({
      ...item,
      s1: 'Pass',
      s2: 'Pass',
      s3: 'Pass',
      s4: 'Pass',
      s5: 'Pass'
    })));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep !== 2) {
      setCurrentStep(2);
      return;
    }

    const now = new Date();
    const exactAuditTime = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
    const generatedTimestamp = `${formatDateDDMMYYYY(date)}, ${exactAuditTime}`;

    const passed = Math.max(0, offeredQty - rejectedQty);
    const avgDelta = includeDeltaReport ? Number(sampleSpectro.s1.deltaE || 0) : 0;
    const visualChecklistMap: Record<string, 'Pass' | 'Fail'> = {};
    visualItems.forEach(item => {
      const anyFail = item.s1 === 'Fail' || item.s2 === 'Fail' || item.s3 === 'Fail' || item.s4 === 'Fail' || item.s5 === 'Fail';
      visualChecklistMap[item.name] = anyFail ? 'Fail' : 'Pass';
    });

    const newRelease: FinalQualityRelease = {
      releaseId: reportNo,
      reportNo,
      jobCardNo: jobCard?.jobCardNo,
      date,
      plant: activePlant,
      woNo,
      customer,
      partCode,
      partDescription,
      model,
      color,
      offeredQty,
      sampledQty,
      passedQty: passed,
      rejectedQty,
      lotAcceptance,
      oqcStatus: lotAcceptance,
      visualChecklist: visualChecklistMap,
      oqcDefectPhotos: Object.keys(oqcDefectPhotos).length > 0 ? oqcDefectPhotos : undefined,
      deltaSource: includeDeltaReport ? (deltaOrigin === 'IPQC' ? 'IPQC' : 'Manual') : 'None',
      // Visual Checklist
      sample1: visualItems.every(i => i.s1 === 'Pass') ? 'Pass' : 'Fail',
      sample2: visualItems.every(i => i.s2 === 'Pass') ? 'Pass' : 'Fail',
      sample3: visualItems.every(i => i.s3 === 'Pass') ? 'Pass' : 'Fail',
      sample4: visualItems.every(i => i.s4 === 'Pass') ? 'Pass' : 'Fail',
      sample5: visualItems.every(i => i.s5 === 'Pass') ? 'Pass' : 'Fail',
      // Delta-E / Spectrometer 5 Samples (Strictly Optional)
      masterL: includeDeltaReport ? masterL : undefined,
      masterA: includeDeltaReport ? masterA : undefined,
      masterB: includeDeltaReport ? masterB : undefined,
      L: includeDeltaReport ? Number(sampleSpectro.s1.L) : undefined,
      a: includeDeltaReport ? Number(sampleSpectro.s1.a) : undefined,
      b: includeDeltaReport ? Number(sampleSpectro.s1.b) : undefined,
      deltaE: avgDelta,
      sampleSpectro: includeDeltaReport ? sampleSpectro : undefined,
      // Signatures
      productionInchargeSign: acceptanceProductionIncharge,
      qualityEngineerSign: preparedBy,
      managerQASign: approvedBy,
      inspector: preparedBy,
      plantHeadSign: approvedBy,
      generatedTimestamp,
      createdAt: now.toISOString(),
      // Legacy compatibility
      physicalInspection: visualItems.every(i => i.s1 === 'Pass' && i.s2 === 'Pass') ? 'Pass' : 'Fail',
      conductivity: 'N/A',
      adhesion: 'Pass',
      packingBoxCondition: 'Pass',
      traceabilityBatchNo: 'Pass',
      quantityMatch: 'Pass',
      pdiStatus: 'Awaiting PDI'
    };

    addOQCRelease(newRelease);
    clearFormDraft(oqcDraftKey);
    setCreatedRelease(newRelease);

    if (onSuccess) {
      onSuccess();
    }
  };

  const totalVisualFailCount = visualItems.reduce(
    (acc, item) => acc + (['s1', 's2', 's3', 's4', 's5'] as const).filter(k => item[k] === 'Fail').length,
    0
  );
  const passedQtyPreview = Math.max(0, offeredQty - rejectedQty);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-none">
      <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] shadow-2xl border-0 sm:border sm:border-[#ececec] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 relative text-xs">

        {/* VIEW 1: SUCCESS CONFIRMATION & PDF READY */}
        {createdRelease ? (
          <>
            <div className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 pt-4 pb-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                  OQC RELEASED
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                  {createdRelease.releaseId}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#f4f4f6] hover:bg-[#ececee] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5">
              <div className="p-5 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] flex flex-col gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#c09748] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-serif font-normal text-lg text-[#17191c]">
                      Outgoing Quality Certificate Ready
                    </h3>
                    <p className="text-xs text-[#777b86] mt-0.5">
                      {createdRelease.customer} • Part <strong className="text-[#17191c]">{createdRelease.partCode}</strong> • Offer Qty <strong className="text-[#17191c]">{createdRelease.offeredQty} Pcs</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={() => downloadStandardProductionOfferingPdf(createdRelease)}
                    className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                    title="Download Official Production Offering Slip (Doc: PK-PRD-OFF-01)"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#777b86]" />
                    <span>Offering Slip (PK-PRD-OFF-01)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadStandardOqcPdf(createdRelease)}
                    className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                  >
                    <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                    <span>Download OQC PDF</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="shrink-0 bg-[#fafafb] border-t border-[#ececec] px-4 sm:px-6 py-3 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] font-semibold text-xs transition cursor-pointer shadow-2xs active:scale-95"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          /* VIEW 2: FORM (STICKY [X] ONLY + SCROLLABLE HEADER & SCROLL-END FOOTER) */
          <form onSubmit={handleSubmit} className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Sticky Floating Close Button Only */}
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] shadow-xs flex items-center justify-center cursor-pointer transition active:scale-95"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Full-Height Scrollable Form Body */}
            <div
              ref={scrollBodyRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4"
            >
              {/* Non-Sticky Title & Connected 2-Pill Stepper */}
              <div className="pb-3 border-b border-[#ececec] space-y-2.5 pr-10">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                    Outgoing Quality Control (OQC)
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
                    {reportNo}
                  </span>
                </div>

                {/* Connected 2-Pill Stepper */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                  {[
                    { num: 1 as const, label: 'Visual & ΔE' },
                    { num: 2 as const, label: 'Lot & Sign-Off' }
                  ].map(s => {
                    const isActive = currentStep === s.num;
                    return (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => setCurrentStep(s.num)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2 ${
                          isActive
                            ? 'bg-white text-[#17191c] border border-[#ececec] shadow-2xs'
                            : 'text-[#777b86] hover:text-[#17191c]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                              : 'bg-[#f2f2f3] text-[#777b86]'
                          }`}
                        >
                          {s.num}
                        </span>
                        <span className="truncate">{s.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 1: VISUAL INSPECTION CHECKPOINTS & SPECTROMETER */}
              {currentStep === 1 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <QCBusinessDetailsCard
                    {...buildProductionQcBusinessProps({
                      date,
                      woNo,
                      painter,
                      booth,
                      customer,
                      partCode,
                      partDescription,
                      family: model,
                      paintDescription,
                      color,
                      paintBatch,
                      thinnerBatch
                    })}
                  />

                  {/* Card 1: Unified 11-Point Visual Checklist with S1–S5 Sample Switcher */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] overflow-hidden">
                    <div className="px-4 py-3 bg-[#fafafb] border-b border-[#ececec] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                            Visual Test Checklist (11 Points)
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              totalVisualFailCount === 0
                                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {totalVisualFailCount === 0 ? 'All S1–S5 OK' : `${totalVisualFailCount} Fail Flagged`}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={markAllVisualOk}
                          className="px-2.5 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold transition inline-flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <Check className="w-3 h-3 text-[#c09748]" />
                          <span>All S1–S5 OK</span>
                        </button>
                      </div>

                      {/* 1-Tap Sample Switcher S1 to S5 */}
                      <div className="grid grid-cols-5 gap-1.5 p-1 rounded-full bg-white border border-[#ececec]">
                        {(['s1', 's2', 's3', 's4', 's5'] as const).map((sKey, idx) => {
                          const isSelected = activeVisualSample === sKey;
                          const sampleHasFail = visualItems.some(item => item[sKey] === 'Fail');
                          return (
                            <button
                              key={sKey}
                              type="button"
                              onClick={() => setActiveVisualSample(sKey)}
                              className={`py-1 rounded-full text-[11px] font-mono font-bold transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                                isSelected
                                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                  : sampleHasFail
                                  ? 'text-rose-700 hover:bg-rose-50'
                                  : 'text-[#777b86] hover:text-[#17191c]'
                              }`}
                            >
                              <span>S{idx + 1}</span>
                              {sampleHasFail && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="max-h-[400px] sm:max-h-[320px] overflow-y-auto overscroll-auto divide-y divide-[#f2f2f3]">
                      {visualItems.map(param => {
                        const isOk = param[activeVisualSample] === 'Pass';
                        const failedSamples = (['s1', 's2', 's3', 's4', 's5'] as const)
                          .map((k, i) => (param[k] === 'Fail' ? `S${i + 1}` : null))
                          .filter(Boolean);

                        return (
                          <div
                            key={param.id}
                            className={`px-4 py-2.5 transition space-y-2 ${!isOk || failedSamples.length > 0 ? 'bg-rose-50/35' : 'hover:bg-[#fafafb]/60'}`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-5 h-5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                  {param.id}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-xs text-[#17191c]">{param.name}</span>
                                    {failedSamples.length > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[9px] font-mono font-semibold">
                                        Fail: {failedSamples.join(', ')}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-[#777b86] truncate">
                                    {param.tech} • {param.spec}
                                  </div>
                                </div>
                              </div>

                              <div className="inline-flex items-center p-0.5 rounded-full bg-[#f2f2f3] border border-[#e2e4e9] shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!isOk) toggleSampleStatus(param.id, activeVisualSample);
                                  }}
                                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                    isOk
                                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                      : 'text-[#777b86] hover:text-[#17191c]'
                                  }`}
                                >
                                  OK
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isOk) toggleSampleStatus(param.id, activeVisualSample);
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                    !isOk
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs'
                                      : 'text-[#777b86] hover:text-rose-700'
                                  }`}
                                >
                                  NOT OK
                                </button>
                              </div>
                            </div>

                            {(!isOk || failedSamples.length > 0) && (
                              <div className="sm:pl-7.5">
                                <DefectPhotoReasonRow
                                  compact
                                  reason={oqcDefectPhotos[param.name]?.reason || ''}
                                  onReasonChange={val =>
                                    setOqcDefectPhotos(prev => ({
                                      ...prev,
                                      [param.name]: { ...prev[param.name], reason: val }
                                    }))
                                  }
                                  reasonPlaceholder={`${param.name} NOT OK reason likhein...`}
                                  photoUrl={oqcDefectPhotos[param.name]?.photoUrl}
                                  altText={`${param.name} OQC defect proof`}
                                  uploadOptions={{
                                    plant: activePlant,
                                    category: 'oqc',
                                    referenceNo: reportNo,
                                    proofType: `visual_${param.id}`,
                                    customer,
                                    partCode,
                                    woNo,
                                    date,
                                    tags: ['oqc', 'defect']
                                  }}
                                  onPhotoUploaded={url =>
                                    setOqcDefectPhotos(prev => ({
                                      ...prev,
                                      [param.name]: { ...prev[param.name], photoUrl: url }
                                    }))
                                  }
                                  onPhotoRemoved={() =>
                                    setOqcDefectPhotos(prev => ({
                                      ...prev,
                                      [param.name]: { ...prev[param.name], photoUrl: undefined }
                                    }))
                                  }
                                  onUploadingChange={uploading =>
                                    setUploadingDefectKeys(prev => ({ ...prev, [param.name]: uploading }))
                                  }
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card 2: Optional Spectrometer Delta-E */}
                  {!includeDeltaReport ? (
                    <div className="px-4 py-3 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-[#777b86]">
                        Spectrometer Colorimetry (ΔE): <strong className="text-[#17191c]">Optional / Omitted</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeDeltaReport(true);
                          if (deltaOrigin === 'None') setDeltaOrigin('Manual');
                        }}
                        className="px-3 py-1 rounded-full bg-white hover:bg-[#faf3e0] text-[#17191c] hover:text-[#8a6521] border border-[#dcdfe4] hover:border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer"
                      >
                        + Add ΔE Check
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-[18px] bg-[#faf7ed]/60 border border-[#f4e5be] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]/70">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                            Spectrometer ΔE (Tolerance ≤ 0.70)
                          </span>
                          <span className="text-[10px] font-mono text-[#8a6521] bg-white px-2 py-0.5 rounded-full border border-[#f4e5be]">
                            {deltaOrigin === 'IPQC' ? 'From IPQC' : 'Manual'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIncludeDeltaReport(false)}
                          className="px-2.5 py-1 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-[10px] font-semibold transition cursor-pointer"
                        >
                          Skip ΔE
                        </button>
                      </div>

                      {/* Master Lab Benchmark */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Master L</label>
                          <input
                            type="number"
                            step="0.01"
                            value={masterL}
                            placeholder="42.00"
                            onChange={e => setMasterL(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Master a</label>
                          <input
                            type="number"
                            step="0.01"
                            value={masterA}
                            placeholder="54.00"
                            onChange={e => setMasterA(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Master b</label>
                          <input
                            type="number"
                            step="0.01"
                            value={masterB}
                            placeholder="28.00"
                            onChange={e => setMasterB(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>
                      </div>

                      {/* Sample Selector S1 to S5 */}
                      <div className="grid grid-cols-5 gap-1.5 p-1 rounded-full bg-white border border-[#f4e5be]">
                        {(['s1', 's2', 's3', 's4', 's5'] as const).map((sKey, idx) => {
                          const isSelected = activeSpectroSample === sKey;
                          const dVal = sampleSpectro[sKey].deltaE;
                          const overLimit = dVal !== '' && Number(dVal) > 0.70;
                          return (
                            <button
                              key={sKey}
                              type="button"
                              onClick={() => setActiveSpectroSample(sKey)}
                              className={`py-1 rounded-full text-[11px] font-mono font-bold transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                                isSelected
                                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                  : overLimit
                                  ? 'text-rose-700 hover:bg-rose-50'
                                  : 'text-[#777b86] hover:text-[#17191c]'
                              }`}
                            >
                              <span>S{idx + 1}</span>
                              {overLimit && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* Active Sample L / a / b / ΔE Inputs */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] space-y-1">
                          <span className="text-[10px] font-semibold text-[#17191c] block">L</span>
                          <input
                            type="number"
                            step="0.01"
                            value={sampleSpectro[activeSpectroSample].L}
                            placeholder={String(masterL || '42.15')}
                            onChange={e => {
                              const val = e.target.value;
                              setSampleSpectro(prev => ({
                                ...prev,
                                [activeSpectroSample]: { ...prev[activeSpectroSample], L: val }
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-[#fafafb] focus:bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>

                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] space-y-1">
                          <span className="text-[10px] font-semibold text-[#17191c] block">a</span>
                          <input
                            type="number"
                            step="0.01"
                            value={sampleSpectro[activeSpectroSample].a}
                            placeholder={String(masterA || '54.28')}
                            onChange={e => {
                              const val = e.target.value;
                              setSampleSpectro(prev => ({
                                ...prev,
                                [activeSpectroSample]: { ...prev[activeSpectroSample], a: val }
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-[#fafafb] focus:bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>

                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] space-y-1">
                          <span className="text-[10px] font-semibold text-[#17191c] block">b</span>
                          <input
                            type="number"
                            step="0.01"
                            value={sampleSpectro[activeSpectroSample].b}
                            placeholder={String(masterB || '28.12')}
                            onChange={e => {
                              const val = e.target.value;
                              setSampleSpectro(prev => ({
                                ...prev,
                                [activeSpectroSample]: { ...prev[activeSpectroSample], b: val }
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-[#fafafb] focus:bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>

                        <div className="p-2.5 rounded-[12px] bg-white border border-[#f4e5be] space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-[#8a6521]">ΔE</span>
                            <span className="text-[#8a6521] font-mono">≤ 0.70</span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            value={sampleSpectro[activeSpectroSample].deltaE}
                            placeholder="0.38"
                            onChange={e => {
                              const val = e.target.value;
                              setSampleSpectro(prev => ({
                                ...prev,
                                [activeSpectroSample]: { ...prev[activeSpectroSample], deltaE: val }
                              }));
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-[10px] border bg-[#fafafb] focus:bg-white font-mono font-bold text-xs outline-none ${
                              sampleSpectro[activeSpectroSample].deltaE !== '' &&
                              Number(sampleSpectro[activeSpectroSample].deltaE) > 0.70
                                ? 'border-rose-300 text-rose-700'
                                : 'border-[#f4e5be] text-[#8a6521] focus:border-[#c09748]'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: QUANTITIES, LOT ACCEPTANCE & SIGNATURES */}
              {currentStep === 2 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Card 1: Sampling Quantities & Disposition */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#f2f2f3]">
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                        Lot Sampling &amp; Disposition
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-semibold">
                        Passed: {passedQtyPreview} Pcs • Handover to Store
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Offered Qty *
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={offeredQty}
                          onChange={e => {
                            const nextOffer = Math.max(0, Number(e.target.value) || 0);
                            setOfferedQty(nextOffer);
                            if (rejectedQty > nextOffer) setRejectedQty(nextOffer);
                          }}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] font-mono font-bold text-xs outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Sample Checked Qty *
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={sampledQty}
                          onChange={e => setSampledQty(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] font-mono font-bold text-xs text-[#8a6521] outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Rejected Qty
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={offeredQty}
                          value={rejectedQty}
                          onChange={e =>
                            setRejectedQty(Math.max(0, Math.min(offeredQty, Number(e.target.value) || 0)))
                          }
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] font-mono font-bold text-xs text-rose-700 outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1.5">
                        Lot Acceptance Decision *
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                        {(
                          [
                            { val: 'Accepted', label: 'Accepted (Store)' },
                            { val: 'Hold', label: 'Hold' },
                            { val: 'Rejected', label: 'Rejected' }
                          ] as const
                        ).map(opt => {
                          const isSelected = lotAcceptance === opt.val;
                          return (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => setLotAcceptance(opt.val)}
                              className={`py-1.5 px-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                                isSelected
                                  ? opt.val === 'Accepted'
                                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs'
                                  : 'text-[#777b86] hover:text-[#17191c]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {(rejectedQty > 0 || lotAcceptance !== 'Accepted') && (
                      <DefectPhotoReasonRow
                        reason={oqcDefectPhotos.lot_rejection?.reason || ''}
                        onReasonChange={val =>
                          setOqcDefectPhotos(prev => ({
                            ...prev,
                            lot_rejection: { ...prev.lot_rejection, reason: val }
                          }))
                        }
                        reasonPlaceholder="Lot Rejection / Hold reason likhein..."
                        photoUrl={oqcDefectPhotos.lot_rejection?.photoUrl}
                        altText="OQC Lot Rejection Proof"
                        uploadOptions={{
                          plant: activePlant,
                          category: 'oqc',
                          referenceNo: reportNo,
                          proofType: 'lot_rejection',
                          customer,
                          partCode,
                          woNo,
                          date,
                          tags: ['oqc', 'rejection']
                        }}
                        onPhotoUploaded={url =>
                          setOqcDefectPhotos(prev => ({
                            ...prev,
                            lot_rejection: { ...prev.lot_rejection, photoUrl: url }
                          }))
                        }
                        onPhotoRemoved={() =>
                          setOqcDefectPhotos(prev => ({
                            ...prev,
                            lot_rejection: { ...prev.lot_rejection, photoUrl: undefined }
                          }))
                        }
                        onUploadingChange={uploading =>
                          setUploadingDefectKeys(prev => ({ ...prev, lot_rejection: uploading }))
                        }
                      />
                    )}
                  </div>

                  {/* Card 2: Department Authorization Sign-Off */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-4 space-y-3.5">
                    <div className="flex items-center gap-1.5 pb-2.5 border-b border-[#f2f2f3]">
                      <ShieldCheck className="w-4 h-4 text-[#c09748]" />
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                        Authorization &amp; Sign-Off
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Prepared By (Quality Engineer) *
                        </label>
                        <input
                          type="text"
                          value={preparedBy}
                          onChange={e => setPreparedBy(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] text-xs font-semibold text-[#17191c] outline-none"
                          placeholder="Quality Engineer name"
                          required
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Production Incharge (Handover) *
                        </label>
                        <input
                          type="text"
                          value={acceptanceProductionIncharge}
                          onChange={e => setAcceptanceProductionIncharge(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] text-xs font-semibold text-[#17191c] outline-none"
                          placeholder="Production Incharge name"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                        Approved By (QA Manager / Head) *
                      </label>
                      <input
                        type="text"
                        value={approvedBy}
                        onChange={e => setApprovedBy(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] text-xs font-semibold text-[#17191c] outline-none"
                        placeholder="QA Manager / Head name"
                        required
                      />
                    </div>
                  </div>
                </div>
              )}
              {/* Inline Bottom Action Row (Visible once scrolled to end of section) */}
              <div className="pt-3 border-t border-[#ececec] flex items-center justify-between gap-2">
                <div>
                  {currentStep === 2 ? (
                    <button
                      key="oqc-back-btn"
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back: Visual</span>
                    </button>
                  ) : (
                    <button
                      key="oqc-cancel-btn"
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div>
                  {currentStep === 1 ? (
                    <button
                      key="oqc-next-btn"
                      type="button"
                      disabled={isAnyDefectUploading}
                      onClick={() => setCurrentStep(2)}
                      className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] disabled:opacity-50 text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                    >
                      <span>{isAnyDefectUploading ? 'Uploading Photo...' : 'Next: Lot & Sign-Off'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      key="oqc-submit-btn"
                      type="submit"
                      disabled={isAnyDefectUploading}
                      className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                      <span>{isAnyDefectUploading ? 'Uploading Photo...' : 'Generate OQC Report'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
