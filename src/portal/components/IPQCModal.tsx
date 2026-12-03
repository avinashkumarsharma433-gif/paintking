import React, { useState, useEffect } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { JobCard, IPQCRecord, IPQCTimeSlotKey, IPQCSlotObservation } from '../types/portalTypes';
import {
  CheckCircle2,
  X,
  Download,
  ShieldCheck,
  Check,
  ArrowLeft,
  ArrowRight,
  Camera,
  FileText,
  AlertTriangle,
  AlertCircle,
  Lock
} from 'lucide-react';
import { downloadStandardIPQCPdf, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { uploadCompressedProofToCloudinary } from '../utils/imageCompression';
import { ProofPhotoUploadSlot } from './ProofPhotoUploadSlot';

interface IPQCModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobCard?: JobCard | null;
  onSuccess?: () => void;
}

export const TIME_SLOTS: { key: IPQCTimeSlotKey; label: string; shift: 'Shift A' | 'Shift B' }[] = [
  { key: 'slot_08_11', label: '8:00 - 11:00', shift: 'Shift A' },
  { key: 'slot_11_14', label: '11:00 - 14:00', shift: 'Shift A' },
  { key: 'slot_14_17', label: '14:00 - 17:00', shift: 'Shift A' },
  { key: 'slot_17_20', label: '17:00 - 20:00', shift: 'Shift A' },
  { key: 'slot_20_23', label: '20:00 - 23:00', shift: 'Shift B' },
  { key: 'slot_23_02', label: '23:00 - 2:00', shift: 'Shift B' },
  { key: 'slot_02_05', label: '2:00 - 5:00', shift: 'Shift B' },
  { key: 'slot_05_08', label: '5:00 - 8:00', shift: 'Shift B' }
];

export interface SlotTimeInfo {
  isCurrent: boolean;
  isPast: boolean;
  isFuture: boolean;
  startHourLabel: string;
  endHourLabel: string;
}

export const getSlotTimeInfo = (slotKey: IPQCTimeSlotKey, now = new Date()): SlotTimeInfo => {
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  const currentTimeDec = currentHour + currentMinute / 60;

  // Manufacturing day runs from 08:00 AM (8.0) to next day 08:00 AM (32.0)
  const slotBounds: Record<IPQCTimeSlotKey, { start: number; end: number; startLbl: string; endLbl: string }> = {
    slot_08_11: { start: 8.0, end: 11.0, startLbl: '08:00', endLbl: '11:00' },
    slot_11_14: { start: 11.0, end: 14.0, startLbl: '11:00', endLbl: '14:00' },
    slot_14_17: { start: 14.0, end: 17.0, startLbl: '14:00', endLbl: '17:00' },
    slot_17_20: { start: 17.0, end: 20.0, startLbl: '17:00', endLbl: '20:00' },
    slot_20_23: { start: 20.0, end: 23.0, startLbl: '20:00', endLbl: '23:00' },
    slot_23_02: { start: 23.0, end: 26.0, startLbl: '23:00', endLbl: '02:00' },
    slot_02_05: { start: 26.0, end: 29.0, startLbl: '02:00', endLbl: '05:00' },
    slot_05_08: { start: 29.0, end: 32.0, startLbl: '05:00', endLbl: '08:00' }
  };

  const effectiveTime = currentTimeDec < 8.0 ? currentTimeDec + 24.0 : currentTimeDec;
  const bound = slotBounds[slotKey];

  const isCurrent = effectiveTime >= bound.start && effectiveTime < bound.end;
  const isPast = effectiveTime >= bound.end;
  const isFuture = effectiveTime < bound.start;

  return {
    isCurrent,
    isPast,
    isFuture,
    startHourLabel: bound.startLbl,
    endHourLabel: bound.endLbl
  };
};

export const getDefaultActiveSlotKey = (now = new Date()): IPQCTimeSlotKey => {
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  const currentTimeDec = currentHour + currentMinute / 60;
  const effectiveTime = currentTimeDec < 8.0 ? currentTimeDec + 24.0 : currentTimeDec;

  if (effectiveTime >= 8.0 && effectiveTime < 11.0) return 'slot_08_11';
  if (effectiveTime >= 11.0 && effectiveTime < 14.0) return 'slot_11_14';
  if (effectiveTime >= 14.0 && effectiveTime < 17.0) return 'slot_14_17';
  if (effectiveTime >= 17.0 && effectiveTime < 20.0) return 'slot_17_20';
  if (effectiveTime >= 20.0 && effectiveTime < 23.0) return 'slot_20_23';
  if (effectiveTime >= 23.0 && effectiveTime < 26.0) return 'slot_23_02';
  if (effectiveTime >= 26.0 && effectiveTime < 29.0) return 'slot_02_05';
  return 'slot_05_08';
};

export const IPQCModal: React.FC<IPQCModalProps> = ({
  isOpen,
  onClose,
  jobCard,
  onSuccess
}) => {
  const {
    addIPQCRecord,
    activePlant,
    currentUser,
    materialRequisitions,
    paintMixing,
    fpaRecords,
    stockBatches,
    materialInwardLogs,
    painterAssignments,
    assignmentMaterialLogs
  } = usePortalStore();

  // Multi-step Wizard Navigation: Exactly 2 Parts
  // Part 1: Inspection Observation Matrix (Kya kya check ho rha hai)
  // Part 2: Personnel Sign-Off & Verification (Kisne check kiya - Shift A, Shift B, Verified By)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Header & Job identification
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [docNo, setDocNo] = useState<string>('PK-QA-IPQ-001');
  const [issueDate, setIssueDate] = useState<string>('01.01.2021');
  const [revNo, setRevNo] = useState<string>('00');
  const [revDate, setRevDate] = useState<string>('00');

  const [partDescription, setPartDescription] = useState<string>('');
  const [partCode, setPartCode] = useState<string>('');
  const [customer, setCustomer] = useState<string>('');
  const [woNo, setWoNo] = useState<string>('');
  const [color, setColor] = useState<string>('');

  // Paint Mix Details
  const [paintDescription, setPaintDescription] = useState<string>('');
  const [paintBatchNumber, setPaintBatchNumber] = useState<string>('');
  const [thinnerBatchNumber, setThinnerBatchNumber] = useState<string>('');
  const [paintViscosity, setPaintViscosity] = useState<string | number>(15);
  const [paintingBooth, setPaintingBooth] = useState<string>('');
  const [painter, setPainter] = useState<string>('');

  // Supervisors
  const [supervisorShiftA, setSupervisorShiftA] = useState<string>('');

  // Active shift slot reference (auto-initialized for record metadata without UI locks)
  const [activeSlotKey, setActiveSlotKey] = useState<IPQCTimeSlotKey>(() => getDefaultActiveSlotKey());

  const createEmptyTimeSlots = (prefillSlotKey?: IPQCTimeSlotKey): Record<IPQCTimeSlotKey, IPQCSlotObservation> => {
    const blank: IPQCSlotObservation = {
      bubble: '',
      dustSpot: '',
      overPaint: '',
      paintMissing: '',
      L: '',
      a: '',
      b: '',
      deltaE: '',
      overallFinishing: '',
      adhesionTest: ''
    };
    const slots: Record<IPQCTimeSlotKey, IPQCSlotObservation> = {
      slot_08_11: { ...blank },
      slot_11_14: { ...blank },
      slot_14_17: { ...blank },
      slot_17_20: { ...blank },
      slot_20_23: { ...blank },
      slot_23_02: { ...blank },
      slot_02_05: { ...blank },
      slot_05_08: { ...blank }
    };
    if (prefillSlotKey) {
      slots[prefillSlotKey] = {
        bubble: 'OK',
        dustSpot: 'OK',
        overPaint: 'OK',
        paintMissing: 'OK',
        L: '',
        a: '',
        b: '',
        deltaE: '',
        overallFinishing: 'Perfect',
        adhesionTest: '100% (Pass)'
      };
    }
    return slots;
  };

  // 8 Time-Slot Observations
  const [timeSlots, setTimeSlots] = useState<Record<IPQCTimeSlotKey, IPQCSlotObservation>>(() =>
    createEmptyTimeSlots(getDefaultActiveSlotKey())
  );
  // Comments & Signatures
  const [commentOfQualityEngineer, setCommentOfQualityEngineer] = useState<string>('');
  const [inspectedByShiftA, setInspectedByShiftA] = useState<string>(currentUser?.name || '');
  const [verifiedBy, setVerifiedBy] = useState<string>('');

  // Result state after creation
  const [createdIpqc, setCreatedIpqc] = useState<IPQCRecord | null>(null);

  // Photo Upload Mode State (auto-activated strictly when linked FPA used PHOTO_UPLOAD)
  const [ipqcPhotoUrl, setIpqcPhotoUrl] = useState<string>('');
  const [manualIpqcResult, setManualIpqcResult] = useState<'Pass' | 'Hold'>('Pass');
  const [manualSlotLabel, setManualSlotLabel] = useState<string>('');
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Determine linked FPA across Job Card, WO, or Customer + Part lot family
  const activeFpa = React.useMemo(() => {
    const jcNo = jobCard?.jobCardNo?.trim().toLowerCase();
    const wNum = (woNo || jobCard?.woNo || jobCard?.wNo || '').trim().toLowerCase();
    const cust = (customer || jobCard?.customer || '').trim().toLowerCase();
    const part = (partCode || jobCard?.partCode || '').trim().toLowerCase();

    return (
      (jcNo ? fpaRecords.find(f => f.jobCardNo?.trim().toLowerCase() === jcNo) : undefined) ||
      (wNum
        ? fpaRecords.find(
            f =>
              f.woNo?.trim().toLowerCase() === wNum ||
              (f as { workOrderNo?: string }).workOrderNo?.trim().toLowerCase() === wNum
          )
        : undefined) ||
      (cust && part
        ? fpaRecords.find(
            f =>
              f.customer?.trim().toLowerCase() === cust &&
              f.partCode?.trim().toLowerCase() === part
          )
        : undefined)
    );
  }, [fpaRecords, jobCard, woNo, customer, partCode]);

  const enforcedSubmissionMode: 'SOFTWARE_FORM' | 'PHOTO_UPLOAD' =
    activeFpa?.submissionMode === 'PHOTO_UPLOAD' ? 'PHOTO_UPLOAD' : 'SOFTWARE_FORM';

  const requiresDeltaE = Boolean(
    enforcedSubmissionMode === 'SOFTWARE_FORM' &&
      activeFpa &&
      (activeFpa.requiresDeltaE === true ||
        (activeFpa.requiresDeltaE !== false &&
          (activeFpa.deltaE !== undefined || Boolean(activeFpa.deltaSamples?.deltaE?.length))))
  );
  const masterLTarget = activeFpa?.masterLab?.masterL ?? activeFpa?.masterL ?? 42.00;
  const masterATarget = activeFpa?.masterLab?.masterA ?? activeFpa?.masterA ?? 54.00;
  const masterBTarget = activeFpa?.masterLab?.masterB ?? activeFpa?.masterB ?? 28.00;
  const masterPlaqueRef = activeFpa?.masterLab?.masterPlaqueRef || 'OEM Approved Plaque #01';
  const deltaTolerance = activeFpa?.deltaToleranceLimit ?? 0.70;

  useEffect(() => {
    const defaultSlotKey = getDefaultActiveSlotKey();
    setActiveSlotKey(defaultSlotKey);
    setTimeSlots(createEmptyTimeSlots(defaultSlotKey));

    if (jobCard) {
      setWoNo(jobCard.woNo || jobCard.wNo || '');
      setPartCode(jobCard.partCode || '');
      setPartDescription(jobCard.partDescription || '');
      setCustomer(jobCard.customer || '');

      const isGenericColour = (v?: string) => !v || /multi-colour|painter-wise/i.test(v);
      const isPaintHint = (mType?: string, text?: string) =>
        mType === 'paint' ||
        mType === 'primer' ||
        mType === 'Base Paint' ||
        mType === 'Topcoat' ||
        /paint|basecoat|topcoat|pu|primer|clear|lacquer/i.test(text || '');
      const isThinnerHint = (mType?: string, text?: string) =>
        mType === 'thinner' ||
        mType === 'Thinner' ||
        mType === 'Cleaning Solvent' ||
        /thinner|solvent|reducer/i.test(text || '');

      const jcLower = jobCard.jobCardNo.toLowerCase();
      const parentLower = jobCard.parentJobCardId?.toLowerCase();
      const jcWoLower = (jobCard.woNo || jobCard.wNo || '').trim().toLowerCase();
      const jcItemCode = (jobCard.partCode || '').trim().toLowerCase();
      const plantKey = jobCard.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);

      const matchingRequisitions = materialRequisitions.filter(r => {
        const rJc = (r.jobCardNo || '').toLowerCase();
        const rWo = (r.woNo || '').trim().toLowerCase();
        return rJc === jcLower || (Boolean(parentLower) && rJc === parentLower) || (Boolean(jcWoLower) && rWo === jcWoLower);
      });
      const linkedAssignments = painterAssignments.filter(a => {
        const aJc = (a.masterJobCardNo || a.masterJobCardId || '').toLowerCase();
        return aJc === jcLower || (Boolean(parentLower) && aJc === parentLower);
      });
      const linkedLogs = [
        ...assignmentMaterialLogs.filter(l => {
          const lJc = (l.masterJobCardNo || l.masterJobCardId || '').toLowerCase();
          return lJc === jcLower || (Boolean(parentLower) && lJc === parentLower);
        }),
        ...linkedAssignments.flatMap(a => a.materialLogs || [])
      ];
      const matchingPmx = paintMixing.find(p => p.woNo === jobCard.woNo || (!isGenericColour(jobCard.color) && p.color === jobCard.color));

      let reqPaintBatch = '';
      let reqThinnerBatch = '';
      let reqPaintDesc = '';
      const linkedGrns = new Set<string>();
      const linkedChemItemCodes = new Set<string>();
      const collectedShades = new Set<string>();

      const addShade = (raw?: string) => {
        const t = (raw || '').trim();
        if (!t || /multi-colour|painter-wise|standard|none|^n\/a$/i.test(t)) return;
        t.split(',').forEach(part => {
          const clean = part.trim();
          if (clean) collectedShades.add(clean);
        });
      };

      addShade(jobCard.color);
      addShade(activeFpa?.color);
      linkedAssignments.forEach(a => {
        addShade(a.colorShade);
        (a.plannedMaterials || []).forEach(pm => {
          addShade(pm.colour);
          if (!reqPaintDesc && isPaintHint(pm.materialType, pm.materialName) && pm.materialName) {
            reqPaintDesc = pm.materialName.trim();
          }
        });
      });

      matchingRequisitions.forEach(req => {
        addShade(req.colorName);
        if (req.sourceGrnNo) {
          req.sourceGrnNo.split(',').forEach(g => {
            if (g.trim()) linkedGrns.add(g.trim().toLowerCase());
          });
        }
        (req.requisitionLines || []).forEach(rl => {
          if (rl.category === 'PARTY_MATERIAL' || rl.materialType === 'substrate') return;
          if (rl.itemCode) linkedChemItemCodes.add(rl.itemCode.trim().toLowerCase());
          addShade(rl.colour);
          if (!reqPaintDesc && isPaintHint(rl.materialType, rl.itemName) && rl.itemName) {
            reqPaintDesc = rl.itemName.trim();
          }
          const bVal = (rl.issuedLines || [])
            .map(il => {
              if (il.grnNo) linkedGrns.add(il.grnNo.trim().toLowerCase());
              return il.supplierBatchNo || (il.batchId ? stockBatches.find(sb => sb.batchId === il.batchId)?.supplierBatchNo || '' : '');
            })
            .find(Boolean) || '';
          if (!bVal) return;
          if (!reqPaintBatch && isPaintHint(rl.materialType, rl.itemName)) reqPaintBatch = bVal;
          else if (!reqThinnerBatch && isThinnerHint(rl.materialType, rl.itemName)) reqThinnerBatch = bVal;
        });
        [...(req.batchLines || []), ...(req.issuedBatchLines || [])].forEach(bl => {
          if (bl.grnNo) linkedGrns.add(bl.grnNo.trim().toLowerCase());
          const sb = bl.batchId ? stockBatches.find(s => s.batchId === bl.batchId) : undefined;
          if (sb?.colour) addShade(sb.colour);
          if (!reqPaintDesc && sb && isPaintHint(sb.materialType, sb.itemName) && sb.itemName) reqPaintDesc = sb.itemName.trim();
          const bVal = bl.supplierBatchNo || sb?.supplierBatchNo || '';
          if (!bVal || sb?.materialType === 'substrate') return;
          if (!reqPaintBatch && (sb ? isPaintHint(sb.materialType, sb.itemName) : !/thinner|solvent|reducer|hardener|catalyst/i.test(bVal))) {
            reqPaintBatch = bVal;
          } else if (!reqThinnerBatch && (sb ? isThinnerHint(sb.materialType, sb.itemName) : /thinner|solvent|reducer/i.test(bVal))) {
            reqThinnerBatch = bVal;
          }
        });
      });

      const paintMat = jobCard.issuedMaterials?.find(m => isPaintHint(m.materialType, m.itemDescription));
      const thinnerMat = jobCard.issuedMaterials?.find(m => isThinnerHint(m.materialType, m.itemDescription));
      const logPaint = linkedLogs.find(l => isPaintHint(l.materialType, l.materialName));
      const logThinner = linkedLogs.find(l => Boolean(l.batchNumber) && isThinnerHint(l.materialType, l.materialName));

      const linkedStockPaint = stockBatches.find(
        sb =>
          (!sb.plant || sb.plant === plantKey) &&
          isPaintHint(sb.materialType, sb.itemName) &&
          ((sb.grnNo && linkedGrns.has(sb.grnNo.toLowerCase())) ||
            (sb.itemCode && (linkedChemItemCodes.has(sb.itemCode.toLowerCase()) || sb.itemCode.toLowerCase() === jcItemCode)) ||
            (sb.partCode && sb.partCode.toLowerCase() === jcItemCode))
      );
      const linkedStockThinner = stockBatches.find(
        sb =>
          (!sb.plant || sb.plant === plantKey) &&
          Boolean(sb.supplierBatchNo) &&
          isThinnerHint(sb.materialType, sb.itemName) &&
          ((sb.grnNo && linkedGrns.has(sb.grnNo.toLowerCase())) ||
            (sb.itemCode && (linkedChemItemCodes.has(sb.itemCode.toLowerCase()) || sb.itemCode.toLowerCase() === jcItemCode)) ||
            (sb.partCode && sb.partCode.toLowerCase() === jcItemCode))
      );
      const linkedInwardItems = materialInwardLogs
        .filter(inw => {
          if (inw.plant && inw.plant !== plantKey) return false;
          const grnMatch = inw.grnNo && linkedGrns.has(inw.grnNo.toLowerCase());
          const poMatch = Boolean(jcWoLower) && Boolean(inw.poNumber) && inw.poNumber.trim().toLowerCase() === jcWoLower;
          const itemMatch = (inw.items || []).some(
            it => Boolean(it.itemCode) && (linkedChemItemCodes.has(it.itemCode!.trim().toLowerCase()) || (Boolean(jcItemCode) && it.itemCode!.trim().toLowerCase() === jcItemCode))
          );
          return grnMatch || poMatch || itemMatch;
        })
        .flatMap(inw => inw.items || []);
      const inwardPaint = linkedInwardItems.find(it => isPaintHint(it.materialType, it.materialName));
      const inwardThinner = linkedInwardItems.find(it => Boolean(it.batchNo) && isThinnerHint(it.materialType, it.materialName));

      if (matchingPmx?.color) addShade(matchingPmx.color);

      const resolvedColor =
        collectedShades.size > 0
          ? Array.from(collectedShades).join(', ')
          : !isGenericColour(jobCard.color)
          ? jobCard.color || ''
          : '';
      const resolvedPaintDesc =
        (!isGenericColour(activeFpa?.paintDescription) ? activeFpa?.paintDescription : '') ||
        (!isGenericColour(jobCard.paintDescription) ? jobCard.paintDescription : '') ||
        paintMat?.itemDescription ||
        reqPaintDesc ||
        logPaint?.materialName ||
        linkedStockPaint?.itemName ||
        inwardPaint?.materialName ||
        matchingPmx?.paintCode ||
        '';
      const resolvedPaintBatch =
        jobCard.paintBatch ||
        activeFpa?.paintBatch ||
        paintMat?.batchNo ||
        paintMat?.batchLines?.[0]?.supplierBatchNo ||
        reqPaintBatch ||
        logPaint?.batchNumber ||
        matchingPmx?.batchNo ||
        matchingPmx?.paintBatch ||
        linkedStockPaint?.supplierBatchNo ||
        inwardPaint?.batchNo ||
        '';
      const resolvedThinnerBatch =
        jobCard.thinnerBatch ||
        activeFpa?.thinnerBatch ||
        thinnerMat?.batchNo ||
        thinnerMat?.batchLines?.[0]?.supplierBatchNo ||
        reqThinnerBatch ||
        logThinner?.batchNumber ||
        matchingPmx?.thinnerBatch ||
        linkedStockThinner?.supplierBatchNo ||
        inwardThinner?.batchNo ||
        '';

      setColor(resolvedColor);
      setPaintDescription(resolvedPaintDesc);
      setPaintBatchNumber(resolvedPaintBatch);
      setThinnerBatchNumber(resolvedThinnerBatch);
      setPainter(jobCard.assignedPainterName || jobCard.painterName || activeFpa?.painter || '');
      setPaintingBooth(jobCard.boothNo || activeFpa?.booth || '');
      setSupervisorShiftA(activeFpa?.acceptanceProductionIncharge || '');
      setInspectedByShiftA(currentUser?.name || '');
      setVerifiedBy('');
      setCommentOfQualityEngineer('');
      setIpqcPhotoUrl('');
      setManualIpqcResult('Pass');
      setManualSlotLabel('');
      setUploadError(null);
      setCurrentStep(1);
      setCreatedIpqc(null);
    }
  }, [jobCard, isOpen]);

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

  if (!isOpen) return null;

  const handleUpdateSlotField = (slotKey: IPQCTimeSlotKey, field: keyof IPQCSlotObservation, value: string | number) => {
    setTimeSlots(prev => ({
      ...prev,
      [slotKey]: {
        ...prev[slotKey],
        [field]: value
      }
    }));
  };

  const handlePhotoUpload = async (file: File) => {
    setUploadError(null);
    setIsCompressingPhoto(true);
    try {
      const activeSlotLabel = manualSlotLabel.trim() || TIME_SLOTS.find(s => s.key === activeSlotKey)?.label || activeSlotKey;
      const cloudinaryUrl = await uploadCompressedProofToCloudinary(file, {
        maxDimension: 2000,
        quality: 0.85,
        plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
        category: 'ipqc',
        referenceNo: jobCard?.jobCardNo || woNo || 'ipqc_lot',
        proofType: `ipqc_slot_${activeSlotLabel}`,
        customer,
        partCode,
        woNo,
        date,
        tags: ['ipqc', activeSlotKey]
      });
      setIpqcPhotoUrl(cloudinaryUrl);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload image to Cloudinary.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    const reportNo = `PK-IPQ-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const exactAuditTime = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
    const generatedTimestamp = `${formatDateDDMMYYYY(date)}, ${exactAuditTime}`;

    if (enforcedSubmissionMode === 'PHOTO_UPLOAD') {
      if (!ipqcPhotoUrl) {
        setUploadError('Please upload the manual IPQC sheet / piece proof photo before saving.');
        return;
      }

      const defaultSlotMeta = TIME_SLOTS.find(s => s.key === activeSlotKey);
      const resolvedSlotText = manualSlotLabel.trim() || defaultSlotMeta?.label || exactAuditTime;
      const resolvedRemarks =
        commentOfQualityEngineer.trim() ||
        (manualIpqcResult === 'Pass'
          ? 'Manual IPQC sheet & hourly production piece photo uploaded and verified.'
          : 'Manual IPQC inspection placed on Hold. Corrective action required.');

      const manualRecord: IPQCRecord = {
        reportNo,
        date,
        plant: activePlant,
        docNo,
        issueDate,
        revNo,
        revDate,
        partDescription,
        partCode,
        customer,
        workOrderNo: woNo,
        woNo,
        jobCardNo: jobCard?.jobCardNo,
        color,
        paintDescription,
        paintBatchNumber,
        paintBatch: paintBatchNumber,
        thinnerBatchNumber,
        thinnerBatch: thinnerBatchNumber,
        paintViscosity,
        viscositySec: Number(paintViscosity) || 15,
        paintingBooth,
        booth: paintingBooth,
        painter,
        supervisorShiftA,
        supervisorShiftB: '',
        loggedSlotKey: activeSlotKey,
        requiresDeltaE: false,
        submissionMode: 'PHOTO_UPLOAD',
        ipqcPhotoUrl,
        commentOfQualityEngineer: resolvedRemarks,
        remarks: resolvedRemarks,
        inspectedByShiftA,
        inspectedByShiftB: '',
        verifiedBy,
        shift: defaultSlotMeta?.shift === 'Shift B' ? 'Night' : 'Day 12H',
        checkTime: resolvedSlotText,
        exactAuditTime,
        bubble: manualIpqcResult === 'Pass' ? 'Pass' : 'Fail',
        dustSpot: manualIpqcResult === 'Pass' ? 'Pass' : 'Fail',
        overPaint: manualIpqcResult === 'Pass' ? 'Pass' : 'Fail',
        paintMissing: manualIpqcResult === 'Pass' ? 'Pass' : 'Fail',
        overallFinishing: manualIpqcResult === 'Pass' ? 'Pass' : 'Fail',
        adhesionTest: manualIpqcResult === 'Pass' ? 'Pass' : 'Fail',
        result: manualIpqcResult,
        inspector: inspectedByShiftA,
        generatedTimestamp,
        createdAt: now.toISOString()
      };

      addIPQCRecord(manualRecord);
      setCreatedIpqc(manualRecord);
      if (onSuccess) onSuccess();
      return;
    }

    if (currentStep !== 2) {
      setCurrentStep(2);
      return;
    }

    const rawActiveSlot = timeSlots[activeSlotKey] || {
      bubble: 'OK',
      dustSpot: 'OK',
      overPaint: 'OK',
      paintMissing: 'OK',
      L: '',
      a: '',
      b: '',
      deltaE: '',
      overallFinishing: 'Perfect',
      adhesionTest: '100% (Pass)'
    };
    const currentActiveSlot: IPQCSlotObservation = {
      ...rawActiveSlot,
      bubble: rawActiveSlot.bubble || 'OK',
      dustSpot: rawActiveSlot.dustSpot || 'OK',
      overPaint: rawActiveSlot.overPaint || 'OK',
      paintMissing: rawActiveSlot.paintMissing || 'OK',
      overallFinishing: rawActiveSlot.overallFinishing || 'Perfect',
      adhesionTest: rawActiveSlot.adhesionTest || '100% (Pass)'
    };
    const normalizedTimeSlots: Record<IPQCTimeSlotKey, IPQCSlotObservation> = {
      ...timeSlots,
      [activeSlotKey]: currentActiveSlot
    };

    const isCheckOk = (val?: string) =>
      val === 'OK' ||
      val === 'Pass' ||
      val === 'Perfect' ||
      (typeof val === 'string' && val.includes('Pass'));

    const visualAndAdhesionOk = [
      'bubble',
      'dustSpot',
      'overPaint',
      'paintMissing',
      'overallFinishing',
      'adhesionTest'
    ].every(k => isCheckOk((currentActiveSlot as Record<string, string>)[k]));

    const deltaOk =
      !requiresDeltaE ||
      currentActiveSlot?.deltaE === undefined ||
      currentActiveSlot?.deltaE === '' ||
      Number(currentActiveSlot.deltaE) <= deltaTolerance;

    const slotMeta = TIME_SLOTS.find(s => s.key === activeSlotKey);

    const newRecord: IPQCRecord = {
      reportNo,
      date,
      plant: activePlant,
      docNo,
      issueDate,
      revNo,
      revDate,
      partDescription,
      partCode,
      customer,
      workOrderNo: woNo,
      woNo,
      jobCardNo: jobCard?.jobCardNo,
      color,
      paintDescription,
      paintBatchNumber,
      paintBatch: paintBatchNumber,
      thinnerBatchNumber,
      thinnerBatch: thinnerBatchNumber,
      paintViscosity,
      viscositySec: Number(paintViscosity) || 15,
      paintingBooth,
      booth: paintingBooth,
      painter,
      supervisorShiftA,
      supervisorShiftB: '',
      timeSlots: normalizedTimeSlots,
      loggedSlotKey: activeSlotKey,
      submissionMode: 'SOFTWARE_FORM',
      commentOfQualityEngineer,
      remarks: commentOfQualityEngineer,
      inspectedByShiftA,
      inspectedByShiftB: '',
      verifiedBy,
      // Master Colorimetry Benchmark (Only included if enabled in FPA)
      requiresDeltaE,
      masterL: requiresDeltaE ? masterLTarget : undefined,
      masterA: requiresDeltaE ? masterATarget : undefined,
      masterB: requiresDeltaE ? masterBTarget : undefined,
      masterPlaqueRef: requiresDeltaE ? masterPlaqueRef : undefined,
      // Backward compatibility summary values
      shift: slotMeta?.shift === 'Shift B' ? 'Night' : 'Day 12H',
      checkTime: slotMeta?.label || exactAuditTime,
      exactAuditTime,
      bubble: isCheckOk(currentActiveSlot.bubble) ? 'Pass' : 'Fail',
      dustSpot: isCheckOk(currentActiveSlot.dustSpot) ? 'Pass' : 'Fail',
      overPaint: isCheckOk(currentActiveSlot.overPaint) ? 'Pass' : 'Fail',
      paintMissing: isCheckOk(currentActiveSlot.paintMissing) ? 'Pass' : 'Fail',
      L: requiresDeltaE && currentActiveSlot?.L !== undefined && currentActiveSlot?.L !== '' ? Number(currentActiveSlot.L) : undefined,
      a: requiresDeltaE && currentActiveSlot?.a !== undefined && currentActiveSlot?.a !== '' ? Number(currentActiveSlot.a) : undefined,
      b: requiresDeltaE && currentActiveSlot?.b !== undefined && currentActiveSlot?.b !== '' ? Number(currentActiveSlot.b) : undefined,
      deltaE: requiresDeltaE && currentActiveSlot?.deltaE !== undefined && currentActiveSlot?.deltaE !== '' ? Number(currentActiveSlot.deltaE) : undefined,
      overallFinishing: isCheckOk(currentActiveSlot.overallFinishing) ? 'Pass' : 'Fail',
      adhesionTest: isCheckOk(currentActiveSlot.adhesionTest) ? 'Pass' : 'Fail',
      result: deltaOk && visualAndAdhesionOk ? 'Pass' : 'Fail',
      inspector: inspectedByShiftA,
      generatedTimestamp,
      createdAt: now.toISOString()
    };

    addIPQCRecord(newRecord);
    setCreatedIpqc(newRecord);

    if (onSuccess) {
      onSuccess();
    }
  };

  const currentSlotData = timeSlots[activeSlotKey] || {};

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-none">
      <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] shadow-2xl border-0 sm:border sm:border-[#ececec] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 relative text-xs">

        {createdIpqc ? (
          <>
            <div className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 pt-4 pb-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                  IPQC RECORDED
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                  {createdIpqc.reportNo}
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

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 space-y-4">
              <div className="p-5 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#c09748] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-serif font-normal text-lg text-[#17191c]">
                        In-Process Inspection Report Ready
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold">
                        {createdIpqc.submissionMode === 'PHOTO_UPLOAD' ? 'Photo Mode' : 'Software Mode'}
                      </span>
                    </div>
                    <p className="text-xs text-[#777b86] mt-0.5">
                      {createdIpqc.customer} • Part <strong className="text-[#17191c]">{createdIpqc.partCode}</strong> • WO <strong className="text-[#17191c]">{createdIpqc.woNo}</strong>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => downloadStandardIPQCPdf(createdIpqc)}
                  className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Download IPQC PDF</span>
                </button>
              </div>

              {createdIpqc.ipqcPhotoUrl && (
                <div className="p-4 rounded-[18px] bg-white border border-[#ececec] space-y-2">
                  <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                    Attached IPQC Proof Photo
                  </span>
                  <img
                    src={createdIpqc.ipqcPhotoUrl}
                    alt="Uploaded IPQC Proof"
                    className="w-full max-h-56 object-contain rounded-[12px] border border-[#ececec] bg-[#fafafb]"
                  />
                </div>
              )}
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
                      GATE 2 • {docNo}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                      {woNo || jobCard?.jobCardNo}
                    </span>
                    {partCode && (
                      <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#777b86] text-[10px] font-mono">
                        {partCode}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border inline-flex items-center gap-1 ${
                      enforcedSubmissionMode === 'PHOTO_UPLOAD'
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                        : 'bg-[#fafafb] text-[#17191c] border-[#dcdfe4]'
                    }`}>
                      <Lock className="w-2.5 h-2.5 text-[#c09748]" />
                      {enforcedSubmissionMode === 'PHOTO_UPLOAD' ? 'Photo Mode (From FPA)' : 'Software Mode Enforced'}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                    In-Process Quality Control (IPQC)
                  </h2>
                  <p className="text-[11px] text-[#777b86] truncate mt-0.5">
                    {customer || 'Production Batch'} • {color || 'Standard Finish'} • {activePlant}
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

              {/* Connected 2-Pill Stepper (Software IPQC Mode Only) */}
              {enforcedSubmissionMode === 'SOFTWARE_FORM' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                {[
                  { num: 1 as const, label: 'Quality Checklist' },
                  { num: 2 as const, label: 'QA Sign-Off' }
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
              )}
            </div>

            {/* Dedicated Internal Scroll Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
              {uploadError && (
                <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {enforcedSubmissionMode === 'PHOTO_UPLOAD' ? (
                <div className="space-y-3.5 animate-in fade-in duration-150">
                  {/* Auto Mode Link Banner */}
                  <div className="p-3.5 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] flex items-start gap-2.5">
                    <Camera className="w-4 h-4 text-[#8a6521] shrink-0 mt-0.5" />
                    <div className="text-[11px] text-[#8a6521] leading-relaxed">
                      <strong>Photo Upload Mode Active:</strong> Linked FPA (<strong>{activeFpa?.reportNo}</strong>) manual sheet/photo se create hua tha (no software Master LAB). Manual IPQC sheet aur piece ki photo upload karein — Spectrometer ΔE Gate 4 OQC mein automatically <strong>N/A</strong> rahega.
                    </div>
                  </div>

                  {/* Time / Slot & Decision */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                        1. Time Window &amp; Result
                      </span>
                      <span className="text-[10.5px] text-[#777b86] font-mono">
                        Booth: <strong className="text-[#17191c]">{paintingBooth || '-'}</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {TIME_SLOTS.map(slot => (
                        <button
                          key={slot.key}
                          type="button"
                          onClick={() => {
                            setActiveSlotKey(slot.key);
                            setManualSlotLabel(slot.label);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-mono font-semibold border cursor-pointer transition ${
                            activeSlotKey === slot.key
                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:border-[#dcdfe4]'
                          }`}
                        >
                          {slot.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                          Slot / Check Time Label
                        </label>
                        <input
                          type="text"
                          value={manualSlotLabel || TIME_SLOTS.find(s => s.key === activeSlotKey)?.label || ''}
                          onChange={e => setManualSlotLabel(e.target.value)}
                          placeholder="e.g. 11:00 - 14:00 (Lot #1)"
                          className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] border border-[#ececec] text-xs font-mono font-semibold text-[#17191c] focus:bg-white focus:border-[#c09748] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                          IPQC Decision
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['Pass', 'Hold'] as const).map(res => (
                            <button
                              key={res}
                              type="button"
                              onClick={() => setManualIpqcResult(res)}
                              className={`h-9 rounded-[12px] text-xs font-semibold border cursor-pointer transition flex items-center justify-center gap-1 ${
                                manualIpqcResult === res
                                  ? res === 'Pass'
                                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748]'
                                    : 'bg-rose-50 text-rose-800 border-rose-300'
                                  : 'bg-[#fafafb] text-[#777b86] border-[#ececec]'
                              }`}
                            >
                              {res === 'Pass' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                              <span>{res}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Manual IPQC Photo Upload */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-2">
                    <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                      2. Manual IPQC Proof
                    </span>
                    <ProofPhotoUploadSlot
                      label="Manual IPQC Sheet / Piece Photo"
                      required
                      photoUrl={ipqcPhotoUrl}
                      isUploading={isCompressingPhoto}
                      uploadingText="Compressing & uploading to Cloudinary..."
                      previewAlt="Manual IPQC Sheet and Piece Photo"
                      previewHeightClass="max-h-52"
                      dashedAccent="gold"
                      hintText="Gallery/Files se select karein ya Camera se photo click karein (~2000px crisp JPEG)"
                      onFileSelected={handlePhotoUpload}
                      onRemove={() => setIpqcPhotoUrl('')}
                    />
                  </div>

                  {/* Inspector, Supervisor & Remarks */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-2.5">
                    <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                      3. QA Inspector &amp; Remarks
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                          Inspected By (QA) *
                        </label>
                        <input
                          type="text"
                          value={inspectedByShiftA}
                          onChange={e => setInspectedByShiftA(e.target.value)}
                          className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] border border-[#ececec] text-xs font-semibold text-[#17191c] focus:bg-white focus:border-[#c09748] outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                          Floor Supervisor
                        </label>
                        <input
                          type="text"
                          value={supervisorShiftA}
                          onChange={e => setSupervisorShiftA(e.target.value)}
                          className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] border border-[#ececec] text-xs font-semibold text-[#17191c] focus:bg-white focus:border-[#c09748] outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                        Remarks
                      </label>
                      <input
                        type="text"
                        value={commentOfQualityEngineer}
                        onChange={e => setCommentOfQualityEngineer(e.target.value)}
                        placeholder="IPQC observation or hold note..."
                        className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] border border-[#ececec] text-xs text-[#17191c] focus:bg-white focus:border-[#c09748] outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
              {currentStep === 1 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Section A: Unified Visual & Adhesion Checklist Card */}
                  <div className="rounded-[18px] bg-white border border-[#ececec] overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#fafafb] border-b border-[#f2f2f3] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                        Visual &amp; Physical Checks
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          handleUpdateSlotField(activeSlotKey, 'bubble', 'Pass');
                          handleUpdateSlotField(activeSlotKey, 'dustSpot', 'Pass');
                          handleUpdateSlotField(activeSlotKey, 'overPaint', 'Pass');
                          handleUpdateSlotField(activeSlotKey, 'paintMissing', 'Pass');
                          handleUpdateSlotField(activeSlotKey, 'overallFinishing', 'Pass');
                          handleUpdateSlotField(activeSlotKey, 'adhesionTest', 'Pass');
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold transition inline-flex items-center gap-1 cursor-pointer active:scale-95"
                      >
                        <Check className="w-3 h-3 text-[#c09748]" />
                        <span>All 6 Checks OK</span>
                      </button>
                    </div>

                    <div className="max-h-[400px] sm:max-h-[320px] overflow-y-auto overscroll-auto divide-y divide-[#f2f2f3]">
                      {(
                        [
                          { field: 'bubble', num: 1, title: 'Bubble', method: 'Visual Surface Inspection' },
                          { field: 'dustSpot', num: 2, title: 'Dust Spot', method: 'Visual Cleanliness Check' },
                          { field: 'overPaint', num: 3, title: 'Over Paint', method: 'Edge & Masking Check' },
                          { field: 'paintMissing', num: 4, title: 'Paint Missing', method: 'Coverage Inspection' },
                          { field: 'overallFinishing', num: 5, title: 'Overall Finishing', method: 'Gloss & Atomization' },
                          { field: 'adhesionTest', num: 6, title: 'Adhesion Test', method: 'Cross-Hatch & Tape Peel' }
                        ] as const
                      ).map(item => {
                        const rawVal = currentSlotData[item.field];
                        const isOk =
                          !rawVal ||
                          rawVal === 'Pass' ||
                          rawVal === 'OK' ||
                          rawVal === 'Perfect' ||
                          (typeof rawVal === 'string' && rawVal.includes('Pass'));

                        return (
                          <div
                            key={item.field}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#fafafb]/60 transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-bold flex items-center justify-center shrink-0">
                                {item.num}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-xs text-[#17191c] truncate">{item.title}</div>
                                <div className="text-[10px] text-[#777b86] truncate">{item.method}</div>
                              </div>
                            </div>

                            <div className="inline-flex items-center p-0.5 rounded-full bg-[#f2f2f3] border border-[#e2e4e9] shrink-0">
                              <button
                                type="button"
                                onClick={() => handleUpdateSlotField(activeSlotKey, item.field, 'Pass')}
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
                                onClick={() => handleUpdateSlotField(activeSlotKey, item.field, 'Fail')}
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
                        );
                      })}
                    </div>
                  </div>

                  {/* Section B: Spectrophotometer Color Feed (Conditional on FPA ΔE) */}
                  {requiresDeltaE ? (
                    <div className="p-3.5 rounded-[18px] bg-[#faf7ed]/60 border border-[#f4e5be] space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[10px] font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                          Spectrometer Color Delta (L / a / b / ΔE)
                        </span>
                        <span className="text-[10px] font-mono text-[#8a6521] bg-white px-2.5 py-0.5 rounded-full border border-[#f4e5be]">
                          Tolerance: ΔE ≤ {deltaTolerance.toFixed(2)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-[#17191c]">L</span>
                            <span className="text-[#979799] font-mono">Target {masterLTarget}</span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            value={currentSlotData.L ?? ''}
                            placeholder={String(masterLTarget)}
                            onChange={e => handleUpdateSlotField(activeSlotKey, 'L', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-[#fafafb] focus:bg-white text-xs font-mono font-bold text-[#17191c] outline-none focus:border-[#c09748]"
                          />
                        </div>

                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-[#17191c]">a</span>
                            <span className="text-[#979799] font-mono">Target {masterATarget}</span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            value={currentSlotData.a ?? ''}
                            placeholder={String(masterATarget)}
                            onChange={e => handleUpdateSlotField(activeSlotKey, 'a', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-[#fafafb] focus:bg-white text-xs font-mono font-bold text-[#17191c] outline-none focus:border-[#c09748]"
                          />
                        </div>

                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-[#17191c]">b</span>
                            <span className="text-[#979799] font-mono">Target {masterBTarget}</span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            value={currentSlotData.b ?? ''}
                            placeholder={String(masterBTarget)}
                            onChange={e => handleUpdateSlotField(activeSlotKey, 'b', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-[#fafafb] focus:bg-white text-xs font-mono font-bold text-[#17191c] outline-none focus:border-[#c09748]"
                          />
                        </div>

                        <div className="p-2.5 rounded-[12px] bg-white border border-[#f4e5be] space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-[#8a6521]">ΔE</span>
                            <span className="text-[#8a6521] font-mono">≤ {deltaTolerance.toFixed(2)}</span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            value={currentSlotData.deltaE ?? ''}
                            placeholder="0.38"
                            onChange={e => handleUpdateSlotField(activeSlotKey, 'deltaE', e.target.value)}
                            className={`w-full px-2.5 py-1.5 rounded-[10px] border bg-[#fafafb] focus:bg-white text-xs font-mono font-bold outline-none ${
                              currentSlotData.deltaE !== undefined && currentSlotData.deltaE !== '' && Number(currentSlotData.deltaE) > deltaTolerance
                                ? 'border-rose-300 text-rose-700'
                                : 'border-[#f4e5be] text-[#8a6521] focus:border-[#c09748]'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="px-4 py-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2 text-[11px] text-[#777b86]">
                      <span>
                        Spectrometer Colorimetry (ΔE): <strong className="text-[#17191c]">Not Applicable</strong>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#dcdfe4] text-[10px] font-mono">
                        Skipped in FPA
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* PART 2: PERSONNEL SIGN-OFF & VERIFICATION */}
              {currentStep === 2 && (
                <div className="rounded-[18px] bg-white border border-[#ececec] p-4 space-y-3.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#f2f2f3]">
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#c09748]" />
                      <span>QA Remarks &amp; Sign-Off</span>
                    </span>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                      Quality Engineer Remarks *
                    </label>
                    <textarea
                      rows={2}
                      value={commentOfQualityEngineer}
                      onChange={e => setCommentOfQualityEngineer(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs text-[#17191c] font-medium leading-relaxed outline-none focus:bg-white focus:border-[#c09748] resize-none"
                      placeholder="e.g. Visual and physical checks pass all parameters. Surface finish clean."
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                        Inspected By (QA Inspector) *
                      </label>
                      <input
                        type="text"
                        value={inspectedByShiftA}
                        onChange={e => setInspectedByShiftA(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs font-semibold text-[#17191c] outline-none focus:bg-white focus:border-[#c09748]"
                        placeholder="QA Inspector name"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                        Floor Supervisor *
                      </label>
                      <input
                        type="text"
                        value={supervisorShiftA}
                        onChange={e => setSupervisorShiftA(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs font-semibold text-[#17191c] outline-none focus:bg-white focus:border-[#c09748]"
                        placeholder="Floor supervisor name"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#777b86] mb-1">
                      Verified By (Quality / Plant Head) *
                    </label>
                    <input
                      type="text"
                      value={verifiedBy}
                      onChange={e => setVerifiedBy(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs font-semibold text-[#17191c] outline-none focus:bg-white focus:border-[#c09748]"
                      placeholder="Quality / Plant Head name"
                      required
                    />
                  </div>
                </div>
              )}
                </>
              )}
            </div>

            {/* Sticky 1-Row Modal Footer */}
            <div className="shrink-0 bg-[#fafafb] border-t border-[#ececec] px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
              {enforcedSubmissionMode === 'PHOTO_UPLOAD' ? (
                <>
                  <button
                    key="ipqc-photo-cancel-btn"
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    key="ipqc-photo-submit-btn"
                    type="submit"
                    disabled={isCompressingPhoto || !ipqcPhotoUrl}
                    className={`px-5 py-2 rounded-full font-semibold text-xs border shadow-2xs transition inline-flex items-center gap-1.5 ${
                      isCompressingPhoto || !ipqcPhotoUrl
                        ? 'bg-[#f2f2f3] text-[#979799] border-[#ececec] cursor-not-allowed'
                        : manualIpqcResult === 'Pass'
                        ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be] cursor-pointer active:scale-95'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200 cursor-pointer active:scale-95'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{manualIpqcResult === 'Pass' ? 'Save Photo IPQC (Pass)' : 'Save Photo IPQC (Hold)'}</span>
                  </button>
                </>
              ) : (
                <>
                  <div>
                    {currentStep === 2 ? (
                      <button
                        key="ipqc-back-btn"
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back: Checklist</span>
                      </button>
                    ) : (
                      <button
                        key="ipqc-cancel-btn"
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
                        key="ipqc-next-btn"
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                      >
                        <span>Next: QA Sign-Off</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        key="ipqc-submit-btn"
                        type="submit"
                        className="px-5 py-2 rounded-full font-semibold text-xs border shadow-2xs transition inline-flex items-center gap-1.5 bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be] cursor-pointer active:scale-95"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Save IPQC Report</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

