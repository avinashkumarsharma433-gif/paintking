import React, { useState, useEffect } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { FinalQualityRelease } from '../types/portalTypes';
import {
  CheckCircle2,
  X,
  Download,
  ShieldCheck,
  Check,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { downloadStandardPdiPdf, formatDateDDMMYYYY, resolveJobCardTraceability } from '../utils/pdfStandardHeader';
import { QCBusinessDetailsCard, buildProductionQcBusinessProps } from './QCBusinessDetailsCard';

interface PDIModalProps {
  isOpen: boolean;
  onClose: () => void;
  release?: FinalQualityRelease | null;
  onSuccess?: () => void;
}

export const PDIModal: React.FC<PDIModalProps> = ({
  isOpen,
  onClose,
  release,
  onSuccess
}) => {
  const {
    submitPdiClearance,
    currentUser,
    fpaRecords,
    ipqcRecords,
    billingInvoices,
    jobCards,
    painterAssignments,
    materialRequisitions,
    assignmentMaterialLogs,
    stockBatches,
    materialInwardLogs,
    paintMixing,
    activePlant
  } = usePortalStore();

  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Auto-fill Header & Job Meta (Read-only for identification)
  const [pdiReportNo, setPdiReportNo] = useState<string>(() => `PK-PDI-2026-${Math.floor(1000 + Math.random() * 9000)}`);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [customer, setCustomer] = useState<string>('');
  const [woNo, setWoNo] = useState<string>('');
  const [partCode, setPartCode] = useState<string>('');
  const [partDescription, setPartDescription] = useState<string>('');
  const [family, setFamily] = useState<string>('');
  const [color, setColor] = useState<string>('');
  const [paintBatchNumber, setPaintBatchNumber] = useState<string>('');
  const [thinnerBatchNumber, setThinnerBatchNumber] = useState<string>('');
  const [paintDescription, setPaintDescription] = useState<string>('');
  const [painter, setPainter] = useState<string>('');
  const [booth, setBooth] = useState<string>('');
  const [paintViscosity, setPaintViscosity] = useState<string>('');
  const [lotSize, setLotSize] = useState<number>(0);
  const [boxQty, setBoxQty] = useState<number>(0);
  const [invoiceNumber, setInvoiceNumber] = useState<string>('');

  // Asthetical Values (1 to 5)
  const [boxBinCondition, setBoxBinCondition] = useState<'Pass' | 'Fail'>('Pass');
  const [polybagCondition, setPolybagCondition] = useState<'Pass' | 'Fail'>('Pass');
  const [identificationSlip, setIdentificationSlip] = useState<'Pass' | 'Fail'>('Pass');
  const [shortExcess, setShortExcess] = useState<'Perfect' | 'Discrepancy'>('Perfect');
  const [paintingDefects, setPaintingDefects] = useState<'Pass' | 'Fail'>('Pass');

  // Adhesion Test
  const [crossCutTapeTest, setCrossCutTapeTest] = useState<'OK' | 'NOT OK'>('OK');

  // Delta Values (Spectrometer — Optional unless recorded upstream)
  const [includeDeltaE, setIncludeDeltaE] = useState<boolean>(false);
  const [masterL, setMasterL] = useState<number | string>('');
  const [masterA, setMasterA] = useState<number | string>('');
  const [masterB, setMasterB] = useState<number | string>('');
  const [L, setL] = useState<number | string>('');
  const [a, setA] = useState<number | string>('');
  const [b, setB] = useState<number | string>('');
  const [deltaE, setDeltaE] = useState<number | string>('');

  // Lot Acceptance & Sampling
  const [checkedSamplePdi, setCheckedSamplePdi] = useState<number>(50);
  const [rejectedNos, setRejectedNos] = useState<number>(0);
  const [defectDetails, setDefectDetails] = useState<string>('Nil / All visual & adhesion checks pass');
  const [lotAcceptance, setLotAcceptance] = useState<'Accepted' | 'Rejected' | 'Hold'>('Accepted');

  // Sign-off
  const [qualityEngineerSign, setQualityEngineerSign] = useState<string>(currentUser?.name || 'Manoj Tiwari (Quality Engineer)');
  const [managerQASign, setManagerQASign] = useState<string>('Rajesh Nair (Head QA & Compliance)');

  const [createdPdiRelease, setCreatedPdiRelease] = useState<FinalQualityRelease | null>(null);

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

  // Auto populate on release prop or initial open
  useEffect(() => {
    if (!isOpen) return;
    setCurrentStep(1);
    setPdiReportNo(`PK-PDI-2026-${Math.floor(1000 + Math.random() * 9000)}`);
    setDate(new Date().toISOString().split('T')[0]);
    setBoxBinCondition('Pass');
    setPolybagCondition('Pass');
    setIdentificationSlip('Pass');
    setShortExcess('Perfect');
    setPaintingDefects('Pass');
    setCrossCutTapeTest('OK');
    setRejectedNos(0);
    setLotAcceptance('Accepted');
    setCreatedPdiRelease(null);

    if (release) {
      if (release.customer) setCustomer(release.customer);
      if (release.woNo) setWoNo(release.woNo);
      if (release.partCode) setPartCode(release.partCode);
      if (release.partDescription) setPartDescription(release.partDescription);
      if (release.model) setFamily(release.model);

      // Auto-fetch linked Tax Invoice if already generated
      const matchingInv = billingInvoices.find(inv => inv.woNo === release.woNo || inv.invoiceNo === release.invoiceNumber);
      if (matchingInv) {
        setInvoiceNumber(matchingInv.invoiceNo);
      } else if (release.invoiceNumber) {
        setInvoiceNumber(release.invoiceNumber);
      } else {
        setInvoiceNumber('Awaiting Invoice');
      }

      const totalPcs = release.passedQty || release.offeredQty || 0;
      setLotSize(totalPcs);
      const bQty = release.totalBoxes || Math.ceil(totalPcs / 50);
      setBoxQty(bQty);
      setCheckedSamplePdi(Math.max(5, Math.ceil(totalPcs * 0.05)));

      const matchIpqc = ipqcRecords.find(
        ip => (release.jobCardNo && ip.jobCardNo === release.jobCardNo) || ip.woNo === release.woNo || ip.partCode === release.partCode
      );
      const matchFpa = fpaRecords.find(
        f => (release.jobCardNo && f.jobCardNo === release.jobCardNo) || f.woNo === release.woNo || f.partCode === release.partCode
      );

      const upstreamHasDelta = Boolean(
        (release.deltaSource === 'IPQC' || release.deltaSource === 'Manual' || (release.deltaE !== undefined && Number(release.deltaE) > 0)) ||
        matchIpqc?.requiresDeltaE ||
        (matchIpqc?.deltaE !== undefined && Number(matchIpqc.deltaE) > 0) ||
        matchFpa?.requiresDeltaE
      );
      setIncludeDeltaE(upstreamHasDelta);

      setMasterL(
        (release.masterL && release.masterL !== '-' ? release.masterL : '') ||
        matchIpqc?.masterL ||
        matchFpa?.masterLab?.masterL ||
        matchFpa?.masterL ||
        ''
      );
      setMasterA(
        (release.masterA && release.masterA !== '-' ? release.masterA : '') ||
        matchIpqc?.masterA ||
        matchFpa?.masterLab?.masterA ||
        matchFpa?.masterA ||
        ''
      );
      setMasterB(
        (release.masterB && release.masterB !== '-' ? release.masterB : '') ||
        matchIpqc?.masterB ||
        matchFpa?.masterLab?.masterB ||
        matchFpa?.masterB ||
        ''
      );
      setL(release.L ?? matchIpqc?.L ?? '');
      setA(release.a ?? matchIpqc?.a ?? '');
      setB(release.b ?? matchIpqc?.b ?? '');
      setDeltaE(
        (release.deltaE !== undefined && Number(release.deltaE) > 0 ? release.deltaE : '') ||
        (matchIpqc?.deltaE !== undefined && Number(matchIpqc.deltaE) > 0 ? matchIpqc.deltaE : '') ||
        ''
      );

      const matchJc = jobCards.find(
        j => (release.jobCardNo && j.jobCardNo === release.jobCardNo) || (release.woNo && j.woNo === release.woNo)
      );
      const liveTrace = resolveJobCardTraceability(matchJc, {
        painterAssignments,
        materialRequisitions,
        assignmentMaterialLogs,
        stockBatches,
        materialInwardLogs,
        paintMixing,
        activePlant
      });

      setFamily(release.family || release.model || matchJc?.family || matchIpqc?.family || matchFpa?.family || '');
      setColor(
        liveTrace.color ||
          (release.color && !/multi-colour|painter-wise/i.test(release.color) ? release.color : '') ||
          matchIpqc?.color ||
          matchFpa?.color ||
          ''
      );
      setPaintBatchNumber(
        liveTrace.paintBatch ||
          matchIpqc?.paintBatchNumber ||
          matchIpqc?.paintBatch ||
          matchFpa?.paintBatch ||
          ''
      );
      setThinnerBatchNumber(
        liveTrace.thinnerBatch ||
          matchIpqc?.thinnerBatchNumber ||
          matchIpqc?.thinnerBatch ||
          matchFpa?.thinnerBatch ||
          ''
      );
      setPaintDescription(
        liveTrace.paintDescription ||
          matchIpqc?.paintDescription ||
          matchFpa?.paintDescription ||
          ''
      );
      setPainter(liveTrace.painter || matchIpqc?.painter || matchFpa?.painter || '');
      setBooth(liveTrace.booth || matchIpqc?.paintingBooth || matchIpqc?.booth || matchFpa?.booth || '');
      if (matchIpqc?.paintViscosity || matchIpqc?.viscositySec) {
        setPaintViscosity(`${matchIpqc.paintViscosity || matchIpqc.viscositySec}s (Ford-4)`);
      } else if (matchFpa?.viscositySec) {
        setPaintViscosity(`${matchFpa.viscositySec}s (Ford-4)`);
      } else {
        setPaintViscosity('');
      }
    }
  }, [release, fpaRecords, ipqcRecords, billingInvoices, isOpen]);

  if (!isOpen) return null;

  const markAllPdiPass = () => {
    setBoxBinCondition('Pass');
    setPolybagCondition('Pass');
    setIdentificationSlip('Pass');
    setShortExcess('Perfect');
    setPaintingDefects('Pass');
    setCrossCutTapeTest('OK');
    setLotAcceptance('Accepted');
    setRejectedNos(0);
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

    const pdiPayload: Partial<FinalQualityRelease> = {
      pdiReportNo,
      pdiDate: date,
      pdiInspector: qualityEngineerSign,
      pdiStatus: lotAcceptance === 'Accepted' ? 'Cleared for Invoicing' : 'Hold',
      plantHeadSign: managerQASign,
      generatedTimestamp,
      // Excel Specific Fields
      paintBatchNumber,
      paintDescription,
      paintViscosity,
      lotSize,
      boxQty,
      invoiceNumber,
      boxBinCondition,
      polybagCondition,
      identificationSlip,
      shortExcess,
      paintingDefects,
      crossCutTapeTest,
      pdiMasterL: includeDeltaE ? masterL : undefined,
      pdiMasterA: includeDeltaE ? masterA : undefined,
      pdiMasterB: includeDeltaE ? masterB : undefined,
      pdiL: includeDeltaE ? L : undefined,
      pdiA: includeDeltaE ? a : undefined,
      pdiB: includeDeltaE ? b : undefined,
      pdiDeltaE: includeDeltaE ? deltaE : undefined,
      pdiCheckedSample: checkedSamplePdi,
      pdiRejectedNos: rejectedNos,
      pdiDefectDetails: defectDetails,
      pdiLotAcceptance: lotAcceptance,
      pdiQualityEngineerSign: qualityEngineerSign,
      pdiManagerQASign: managerQASign,
      // Backward compatibility
      packingBoxCondition: boxBinCondition === 'Pass' ? 'Pass' : 'Fail',
      traceabilityBatchNo: identificationSlip === 'Pass' ? 'Pass' : 'Fail',
      quantityMatch: shortExcess === 'Perfect' ? 'Pass' : 'Fail'
    };

    const targetReleaseId = release?.releaseId || pdiReportNo;
    submitPdiClearance(targetReleaseId, pdiPayload);

    const baseRelease: FinalQualityRelease = release ?? {
      releaseId: targetReleaseId,
      reportNo: targetReleaseId,
      date,
      plant: '',
      woNo,
      customer,
      partCode,
      partDescription,
      color: '',
      offeredQty: lotSize,
      sampledQty: checkedSamplePdi,
      passedQty: Math.max(0, lotSize - rejectedNos),
      rejectedQty: rejectedNos,
      lotAcceptance,
      oqcStatus: lotAcceptance,
      inspector: qualityEngineerSign,
      generatedTimestamp,
      createdAt: now.toISOString()
    };

    const mergedRelease: FinalQualityRelease = {
      ...baseRelease,
      ...pdiPayload,
      releaseId: targetReleaseId,
      customer,
      woNo,
      partCode,
      partDescription,
      color: release?.color || baseRelease.color,
      offeredQty: lotSize,
      passedQty: Math.max(0, lotSize - rejectedNos),
      rejectedQty: rejectedNos,
      date
    };

    setCreatedPdiRelease(mergedRelease);

    if (onSuccess) {
      onSuccess();
    }
  };

  const aestheticChecks = [
    {
      num: 1,
      title: 'Box / Bin Condition',
      spec: 'Free from dust, dirt, oil & damage',
      isOk: boxBinCondition === 'Pass',
      onPass: () => setBoxBinCondition('Pass'),
      onFail: () => setBoxBinCondition('Fail'),
      okLabel: 'Pass',
      failLabel: 'Fail'
    },
    {
      num: 2,
      title: 'Polybag Condition',
      spec: 'Free from dust, dirt, oil & tear',
      isOk: polybagCondition === 'Pass',
      onPass: () => setPolybagCondition('Pass'),
      onFail: () => setPolybagCondition('Fail'),
      okLabel: 'Pass',
      failLabel: 'Fail'
    },
    {
      num: 3,
      title: 'Identification Slip',
      spec: 'Matches Store material slip & batch',
      isOk: identificationSlip === 'Pass',
      onPass: () => setIdentificationSlip('Pass'),
      onFail: () => setIdentificationSlip('Fail'),
      okLabel: 'Pass',
      failLabel: 'Fail'
    },
    {
      num: 4,
      title: 'Short / Excess Count',
      spec: 'Physical count matches dispatch slip',
      isOk: shortExcess === 'Perfect',
      onPass: () => setShortExcess('Perfect'),
      onFail: () => setShortExcess('Discrepancy'),
      okLabel: 'Perfect',
      failLabel: 'Mismatch'
    },
    {
      num: 5,
      title: 'Painting Finish Defects',
      spec: 'Zero bubble, dust, over-paint or missing',
      isOk: paintingDefects === 'Pass',
      onPass: () => setPaintingDefects('Pass'),
      onFail: () => setPaintingDefects('Fail'),
      okLabel: 'Pass',
      failLabel: 'Fail'
    }
  ];
  const aestheticFailCount = aestheticChecks.filter(c => !c.isOk).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-none">
      <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] shadow-2xl border-0 sm:border sm:border-[#ececec] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 relative text-xs">

        {/* VIEW 1: SUCCESS CONFIRMATION & PDF READY */}
        {createdPdiRelease ? (
          <>
            <div className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 pt-4 pb-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                  PDI CLEARED
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                  {createdPdiRelease.pdiReportNo || createdPdiRelease.releaseId}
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
              <div className="p-5 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#c09748] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-serif font-normal text-lg text-[#17191c]">
                      Pre-Dispatch Clearance Certificate Ready
                    </h3>
                    <p className="text-xs text-[#777b86] mt-0.5">
                      {createdPdiRelease.customer} • Part <strong className="text-[#17191c]">{createdPdiRelease.partCode}</strong> • Cleared <strong className="text-[#17191c]">{createdPdiRelease.passedQty} Pcs</strong>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => downloadStandardPdiPdf(createdPdiRelease)}
                  className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Download PDI PDF</span>
                </button>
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
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Sticky Editorial Modal Header & Connected 2-Pill Stepper */}
            <div className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 pt-4 pb-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                    <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                      GATE 4 • PK-QA-PDI-001
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                      {woNo || release?.releaseId || pdiReportNo}
                    </span>
                    {partCode && (
                      <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#777b86] text-[10px] font-mono">
                        {partCode}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                    Pre-Dispatch Inspection (PDI)
                  </h2>
                  <p className="text-[11px] text-[#777b86] truncate mt-0.5">
                    {customer || 'Dispatch Consignment'} • Inv: {invoiceNumber} • {lotSize.toLocaleString('en-IN')} Pcs ({boxQty} Boxes)
                  </p>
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

              {/* Connected 2-Pill Stepper */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                {[
                  { num: 1 as const, label: 'Checks & ΔE' },
                  { num: 2 as const, label: 'Sample & Sign-Off' }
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

            {/* Dedicated Internal Scroll Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
              {/* STEP 1: AESTHETIC & PACKAGING, TAPE ADHESION & OPTIONAL DELTA */}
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
                      family,
                      paintDescription,
                      color,
                      paintBatch: paintBatchNumber,
                      thinnerBatch: thinnerBatchNumber
                    })}
                  />

                  {/* Card 1: Aesthetic & Packaging Checklist */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#fafafb] border-b border-[#f2f2f3] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          Aesthetic &amp; Packaging Checks
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            aestheticFailCount === 0
                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {aestheticFailCount === 0 ? '5/5 OK' : `${aestheticFailCount} Flagged`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={markAllPdiPass}
                        className="px-2.5 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold transition inline-flex items-center gap-1 cursor-pointer active:scale-95"
                      >
                        <Check className="w-3 h-3 text-[#c09748]" />
                        <span>All Checks OK</span>
                      </button>
                    </div>

                    <div className="max-h-[400px] sm:max-h-[300px] overflow-y-auto overscroll-auto divide-y divide-[#f2f2f3]">
                      {aestheticChecks.map(item => (
                        <div
                          key={item.num}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#fafafb]/60 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-bold flex items-center justify-center shrink-0">
                              {item.num}
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-[#17191c] truncate">{item.title}</div>
                              <div className="text-[10px] text-[#777b86] truncate">{item.spec}</div>
                            </div>
                          </div>

                          <div className="inline-flex items-center p-0.5 rounded-full bg-[#f2f2f3] border border-[#e2e4e9] shrink-0">
                            <button
                              type="button"
                              onClick={item.onPass}
                              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                item.isOk
                                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                  : 'text-[#777b86] hover:text-[#17191c]'
                              }`}
                            >
                              {item.okLabel}
                            </button>
                            <button
                              type="button"
                              onClick={item.onFail}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                !item.isOk
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs'
                                  : 'text-[#777b86] hover:text-rose-700'
                              }`}
                            >
                              {item.failLabel}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card 2: ASTM D3359 Cross-Cut Tape Adhesion */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-[#17191c]">ASTM D3359 Cross-Cut 3M Tape Adhesion</div>
                      <div className="text-[10px] text-[#777b86]">Physical 3M 600 tape pull • zero coating flaking</div>
                    </div>

                    <div className="inline-flex items-center p-0.5 rounded-full bg-[#f2f2f3] border border-[#e2e4e9] shrink-0">
                      <button
                        type="button"
                        onClick={() => setCrossCutTapeTest('OK')}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                          crossCutTapeTest === 'OK'
                            ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                            : 'text-[#777b86] hover:text-[#17191c]'
                        }`}
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() => setCrossCutTapeTest('NOT OK')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                          crossCutTapeTest === 'NOT OK'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs'
                            : 'text-[#777b86] hover:text-rose-700'
                        }`}
                      >
                        NOT OK
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Optional Spectrometer Delta-E */}
                  {!includeDeltaE ? (
                    <div className="px-4 py-3 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-[#777b86]">
                        Spectrometer Colorimetry (ΔE): <strong className="text-[#17191c]">Optional / Omitted</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIncludeDeltaE(true)}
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
                        </div>
                        <button
                          type="button"
                          onClick={() => setIncludeDeltaE(false)}
                          className="px-2.5 py-1 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-[10px] font-semibold transition cursor-pointer"
                        >
                          Skip ΔE
                        </button>
                      </div>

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

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="text-[10px] font-semibold text-[#17191c] block mb-0.5">Sample L</label>
                          <input
                            type="number"
                            step="0.01"
                            value={L}
                            placeholder="42.16"
                            onChange={e => setL(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#17191c] block mb-0.5">Sample a</label>
                          <input
                            type="number"
                            step="0.01"
                            value={a}
                            placeholder="54.29"
                            onChange={e => setA(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#17191c] block mb-0.5">Sample b</label>
                          <input
                            type="number"
                            step="0.01"
                            value={b}
                            placeholder="28.14"
                            onChange={e => setB(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-[#8a6521] block mb-0.5">ΔE *</label>
                          <input
                            type="number"
                            step="0.01"
                            value={deltaE}
                            placeholder="0.38"
                            onChange={e => setDeltaE(e.target.value)}
                            className={`w-full px-2.5 py-1.5 rounded-[10px] border bg-white font-mono font-bold text-xs outline-none ${
                              deltaE !== '' && Number(deltaE) > 0.70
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

              {/* STEP 2: SAMPLING, REJECTIONS & SIGNATURES */}
              {currentStep === 2 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#f2f2f3]">
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                        Lot Sampling &amp; Dispatch Acceptance
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-semibold">
                        Lot: {lotSize.toLocaleString('en-IN')} Pcs • {boxQty} Boxes
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Checked Sample Qty *
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={checkedSamplePdi}
                          onChange={e => setCheckedSamplePdi(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] font-mono font-bold text-xs text-[#8a6521] outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Rejected Nos
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={lotSize}
                          value={rejectedNos}
                          onChange={e => setRejectedNos(Math.max(0, Math.min(lotSize, Number(e.target.value) || 0)))}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] font-mono font-bold text-xs text-rose-700 outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                        Inspection Remarks / Defect Details
                      </label>
                      <textarea
                        rows={2}
                        value={defectDetails}
                        onChange={e => setDefectDetails(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] text-xs font-medium text-[#17191c] leading-relaxed outline-none resize-none"
                        placeholder="Nil / All visual & adhesion checks pass"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1.5">
                        Dispatch Acceptance Decision *
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                        {(
                          [
                            { val: 'Accepted', label: 'Accepted (Dispatch)' },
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
                  </div>

                  {/* Dual Authorization Card */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-4 space-y-3.5">
                    <div className="flex items-center gap-1.5 pb-2.5 border-b border-[#f2f2f3]">
                      <ShieldCheck className="w-4 h-4 text-[#c09748]" />
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                        Authorization &amp; Dual Sign-Off
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Prepared By (Quality Engineer) *
                        </label>
                        <input
                          type="text"
                          value={qualityEngineerSign}
                          onChange={e => setQualityEngineerSign(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] text-xs font-semibold text-[#17191c] outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase font-bold tracking-wider text-[#777b86] block mb-1">
                          Approved By (Manager QA) *
                        </label>
                        <input
                          type="text"
                          value={managerQASign}
                          onChange={e => setManagerQASign(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] text-xs font-semibold text-[#17191c] outline-none"
                          required
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky 1-Row Modal Footer */}
            <div className="shrink-0 bg-[#fafafb] border-t border-[#ececec] px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
              <div>
                {currentStep === 2 ? (
                  <button
                    key="pdi-back-btn"
                    type="button"
                    onClick={() => setCurrentStep(1)}
                    className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back: Checks</span>
                  </button>
                ) : (
                  <button
                    key="pdi-cancel-btn"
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
                    key="pdi-next-btn"
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                  >
                    <span>Next: Sample &amp; Sign-Off</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    key="pdi-submit-btn"
                    type="submit"
                    className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                    <span>Grant PDI Clearance</span>
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
