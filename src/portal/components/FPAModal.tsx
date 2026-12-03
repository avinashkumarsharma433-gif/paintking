import React, { useState, useEffect, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { JobCard, FPARecord, FPAVisualCheckRow, FPADeltaValueRow, FPAMasterLab } from '../types/portalTypes';
import { 
  CheckCircle2, 
  X, 
  Download, 
  AlertTriangle, 
  Check, 
  ChevronRight,
  ArrowLeft,
  ShieldCheck,
  Target,
  AlertCircle,
  Camera,
  Upload,
  Trash2,
  Loader2
} from 'lucide-react';
import { downloadStandardFPAPdf, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { uploadCompressedProofToCloudinary } from '../utils/imageCompression';

interface FPAModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobCard?: JobCard | null;
  onSuccess?: () => void;
}

export const FPAModal: React.FC<FPAModalProps> = ({
  isOpen,
  onClose,
  jobCard,
  onSuccess
}) => {
  const {
    createFPARecord,
    activePlant,
    currentUser,
    materialRequisitions,
    paintMixing,
    materialInwardLogs,
    stockBatches,
    assignmentMaterialLogs,
    painterAssignments
  } = usePortalStore();

  const matchingRequisitions = useMemo(() => {
    if (!jobCard) return [];
    const jcNo = jobCard.jobCardNo.toLowerCase();
    const parentNo = jobCard.parentJobCardId?.toLowerCase();
    const jcWo = (jobCard.woNo || jobCard.wNo || '').trim().toLowerCase();
    return materialRequisitions.filter(r => {
      const rJc = (r.jobCardNo || '').toLowerCase();
      const rWo = (r.woNo || '').trim().toLowerCase();
      return (
        rJc === jcNo ||
        (Boolean(parentNo) && rJc === parentNo) ||
        (Boolean(jcWo) && Boolean(rWo) && rWo === jcWo)
      );
    });
  }, [materialRequisitions, jobCard]);

  const matchingPaintMixing = useMemo(() => {
    if (!jobCard) return null;
    return paintMixing.find(p => p.woNo === jobCard.woNo || (jobCard.color && p.color === jobCard.color));
  }, [paintMixing, jobCard]);

  const linkedAssignmentLogs = useMemo(() => {
    if (!jobCard) return [];
    const jcNo = jobCard.jobCardNo.toLowerCase();
    const parentNo = jobCard.parentJobCardId?.toLowerCase();
    const fromStore = assignmentMaterialLogs.filter(l => {
      const lJc = (l.masterJobCardNo || l.masterJobCardId || '').toLowerCase();
      return lJc === jcNo || (Boolean(parentNo) && lJc === parentNo);
    });
    const fromAssignments = painterAssignments
      .filter(a => {
        const aJc = (a.masterJobCardNo || a.masterJobCardId || '').toLowerCase();
        return aJc === jcNo || (Boolean(parentNo) && aJc === parentNo);
      })
      .flatMap(a => a.materialLogs || []);
    return [...fromStore, ...fromAssignments];
  }, [assignmentMaterialLogs, painterAssignments, jobCard]);

  const isMaterialIssued = useMemo(() => {
    if (!jobCard) return false;
    const hasIssuedReq = matchingRequisitions.some(
      r =>
        Boolean(r.issuedSlipNo) ||
        Boolean(r.minNo) ||
        r.status === 'Dispatched by Store' ||
        r.status === 'Partially Issued' ||
        (r.batchLines && r.batchLines.length > 0) ||
        (r.issuedBatchLines && r.issuedBatchLines.length > 0) ||
        (r.requisitionLines && r.requisitionLines.some(rl => (rl.issuedLines?.length || 0) > 0 || (rl.issuedQty || 0) > 0))
    );
    if (hasIssuedReq || linkedAssignmentLogs.length > 0) return true;
    if (jobCard.linkedMinNo || jobCard.paintBatch) return true;
    if (jobCard.issuedMaterials && jobCard.issuedMaterials.some(m => m.batchNo || (m.batchLines && m.batchLines.length > 0))) {
      return true;
    }
    return false;
  }, [jobCard, matchingRequisitions, linkedAssignmentLogs]);

  // Dual Submission Mode ('SOFTWARE_FORM' | 'PHOTO_UPLOAD')
  const [submissionMode, setSubmissionMode] = useState<'SOFTWARE_FORM' | 'PHOTO_UPLOAD'>('SOFTWARE_FORM');
  const [manualDecision, setManualDecision] = useState<'Approved' | 'Hold'>('Approved');
  const [manualReportPhotoUrl, setManualReportPhotoUrl] = useState<string>('');
  const [tapeSamplePhotoUrl, setTapeSamplePhotoUrl] = useState<string>('');
  const [productionPiecePhotoUrl, setProductionPiecePhotoUrl] = useState<string>('');
  const [uploadingPhotoSlot, setUploadingPhotoSlot] = useState<'manual' | 'tape' | 'piece' | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Wizard Step State (1: Line & Visual 5-Samples, 2: Adhesion, Delta-E & Sign-Off)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Lock background page & <main> scroll whenever FPA modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const mainEl = document.querySelector('main');
    const prevMainOverflow = mainEl ? mainEl.style.overflowY : '';
    const prevMainOverscroll = mainEl ? mainEl.style.overscrollBehavior : '';

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    if (mainEl) {
      mainEl.style.overflowY = 'hidden';
      mainEl.style.overscrollBehavior = 'none';
    }

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      if (mainEl) {
        mainEl.style.overflowY = prevMainOverflow;
        mainEl.style.overscrollBehavior = prevMainOverscroll;
      }
    };
  }, [isOpen]);

  // Form State
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [woNo, setWoNo] = useState<string>('');
  const [jobCardNo, setJobCardNo] = useState<string>('');
  const [customer, setCustomer] = useState<string>('');
  const [partCode, setPartCode] = useState<string>('');
  const [partDescription, setPartDescription] = useState<string>('');
  const [family, setFamily] = useState<string>('');
  const [color, setColor] = useState<string>('');
  const [paintDescription, setPaintDescription] = useState<string>('');
  const [paintBatch, setPaintBatch] = useState<string>('');
  const [thinnerBatch, setThinnerBatch] = useState<string>('');
  const [hardenerBatch, setHardenerBatch] = useState<string>('');
  const [chemicalBatches, setChemicalBatches] = useState<Array<{ name: string; type: string; batchNo: string }>>([]);
  const [painter, setPainter] = useState<string>('');
  const [booth, setBooth] = useState<string>('');
  const [viscositySec, setViscositySec] = useState<number>(15);
  const [glossGU, setGlossGU] = useState<string>('');

  // 1. Visual Checks Matrix (A. Bubble, B. Dust Spot, C. Over Paint, D. Paint Missing, E. Colour, F. Overall Finishing across S1..S5)
  const [visualChecks, setVisualChecks] = useState<FPAVisualCheckRow>({
    bubble: ['Pass', 'Pass', 'Pass', 'Pass', 'Pass'],
    dustSpot: ['Pass', 'Pass', 'Pass', 'Pass', 'Pass'],
    overPaint: ['Pass', 'Pass', 'Pass', 'Pass', 'Pass'],
    paintMissing: ['Pass', 'Pass', 'Pass', 'Pass', 'Pass'],
    colour: ['Pass', 'Pass', 'Pass', 'Pass', 'Pass'],
    overallFinishing: ['Pass', 'Pass', 'Pass', 'Pass', 'Pass']
  });

  // 2. Adhesion Test & Tape Impression
  const [crossCutTest, setCrossCutTest] = useState<'Pass' | 'Fail'>('Pass');
  const [tapeTest, setTapeTest] = useState<'Pass' | 'Fail'>('Pass');
  const [adhesionPercent, setAdhesionPercent] = useState<number>(100);

  // 3. OPTIONAL SPECTROMETER DELTA-E CHECKLIST (Only enabled for parties requiring ΔE)
  const [includeDeltaE, setIncludeDeltaE] = useState<boolean>(false);
  const [masterL, setMasterL] = useState<number | string>(42.00);
  const [masterA, setMasterA] = useState<number | string>(54.00);
  const [masterB, setMasterB] = useState<number | string>(28.00);
  const [masterPlaqueRef, setMasterPlaqueRef] = useState<string>('OEM Approved Master Plaque #01');
  const [deltaToleranceLimit, setDeltaToleranceLimit] = useState<number>(0.70);

  // 3. CIELAB Spectrometer Delta Values for 5 Samples
  const [deltaSamples, setDeltaSamples] = useState<FPADeltaValueRow>({
    L: [42.15, 42.10, 42.20, 42.18, 42.12],
    a: [54.30, 54.25, 54.35, 54.28, 54.32],
    b: [28.10, 28.15, 28.08, 28.12, 28.14],
    deltaE: [0.38, 0.42, 0.35, 0.40, 0.39]
  });

  // 4. Signatures & Acceptance
  const [acceptancePainter, setAcceptancePainter] = useState<string>('Ramesh Kumar (P1)');
  const [acceptanceProductionIncharge, setAcceptanceProductionIncharge] = useState<string>('Sunil Verma (Prod. Incharge)');
  const [qcEngineer, setQcEngineer] = useState<string>(currentUser?.name || 'Amit Verma (QA Engineer)');
  const [managerQAApproval, setManagerQAApproval] = useState<boolean>(true);
  const [remarks, setRemarks] = useState<string>('');

  // Result state after creation
  const [createdFpa, setCreatedFpa] = useState<FPARecord | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Auto-fill from selected Job Card
  useEffect(() => {
    if (jobCard) {
      setJobCardNo(jobCard.jobCardNo);
      setWoNo(jobCard.woNo || jobCard.wNo || '');
      setCustomer(jobCard.customer || '');
      setPartCode(jobCard.partCode || '');
      setPartDescription(jobCard.partDescription || jobCard.partName || '');
      setFamily(jobCard.family || '');

      const jcLower = jobCard.jobCardNo.toLowerCase();
      const parentLower = jobCard.parentJobCardId?.toLowerCase();
      const linkedAssignments = painterAssignments.filter(a => {
        const aJc = (a.masterJobCardNo || a.masterJobCardId || '').toLowerCase();
        return aJc === jcLower || (Boolean(parentLower) && aJc === parentLower);
      });

      // Find actual materials issued in this specific Job Card
      const issued = jobCard.issuedMaterials || [];

      // Collect only the actual chemical items that were genuinely issued to this Job Card
      const allChems: Array<{ name: string; type: string; batchNo: string }> = [];

      issued.forEach(m => {
        if (m.materialType === 'substrate' || /substrate|molded|raw piece|bezel|panel/i.test(m.itemDescription)) {
          return;
        }
        const bNo = m.batchNo || m.batchLines?.[0]?.supplierBatchNo;
        if (bNo && !allChems.some(c => c.batchNo === bNo)) {
          allChems.push({
            name: m.itemDescription,
            type: m.materialType || 'Chemical',
            batchNo: bNo
          });
        }
      });

      const paintMat = issued.find(m => 
        m.materialType === 'paint' || 
        /paint|basecoat|topcoat|pu coat/i.test(m.itemDescription)
      );

      const thinnerMat = issued.find(m => 
        m.materialType === 'thinner' || 
        /thinner|solvent|reducer/i.test(m.itemDescription)
      );

      const hardenerMat = issued.find(m => 
        m.materialType === 'hardener' || 
        /hardener|catalyst|activator|curing/i.test(m.itemDescription)
      );

      const plantKey = jobCard.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);
      const jcItemCode = (jobCard.partCode || '').trim().toLowerCase();
      const jcWoLower = (jobCard.woNo || jobCard.wNo || '').trim().toLowerCase();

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

      const isHardenerHint = (mType?: string, text?: string) =>
        mType === 'hardener' ||
        mType === 'Hardener' ||
        /hardener|catalyst|activator|curing/i.test(text || '');

      // 1. Collect real batches & paint descriptions/colours from linked Store MIN / Requisition Lines & BatchLines
      let reqPaintBatch = '';
      let reqThinnerBatch = '';
      let reqHardenerBatch = '';
      let reqPaintDesc = '';
      const linkedGrns = new Set<string>();
      const linkedChemItemCodes = new Set<string>();
      const collectedShades = new Set<string>();

      const addShade = (raw?: string) => {
        const trimmed = (raw || '').trim();
        if (!trimmed || /multi-colour|painter-wise|standard|none|^n\/a$/i.test(trimmed)) return;
        trimmed.split(',').forEach(part => {
          const clean = part.trim();
          if (clean) collectedShades.add(clean);
        });
      };

      addShade(jobCard.color);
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
        (req.painterDemands || []).forEach(pd => {
          addShade(pd.colorShade);
          (pd.companyMaterials || []).forEach(cm => {
            addShade(cm.colour);
            if (!reqPaintDesc && isPaintHint(cm.materialType, cm.materialName) && cm.materialName) {
              reqPaintDesc = cm.materialName.trim();
            }
          });
        });

        if (req.sourceGrnNo) {
          req.sourceGrnNo.split(',').forEach(g => {
            const clean = g.trim().toLowerCase();
            if (clean) linkedGrns.add(clean);
          });
        }

        (req.requisitionLines || []).forEach(rl => {
          if (rl.category === 'PARTY_MATERIAL' || rl.materialType === 'substrate') return;
          if (rl.itemCode) linkedChemItemCodes.add(rl.itemCode.trim().toLowerCase());
          addShade(rl.colour);

          if (!reqPaintDesc && isPaintHint(rl.materialType, rl.itemName) && rl.itemName) {
            reqPaintDesc = rl.itemName.trim();
          }

          const issuedLineBatches = (rl.issuedLines || [])
            .map(il => {
              if (il.grnNo) linkedGrns.add(il.grnNo.trim().toLowerCase());
              if (il.supplierBatchNo) return il.supplierBatchNo;
              return il.batchId ? stockBatches.find(sb => sb.batchId === il.batchId)?.supplierBatchNo || '' : '';
            })
            .filter(Boolean);

          const batchVal = issuedLineBatches[0] || '';
          if (!batchVal) return;

          if (!reqPaintBatch && isPaintHint(rl.materialType, rl.itemName)) {
            reqPaintBatch = batchVal;
          } else if (!reqThinnerBatch && isThinnerHint(rl.materialType, rl.itemName)) {
            reqThinnerBatch = batchVal;
          } else if (!reqHardenerBatch && isHardenerHint(rl.materialType, rl.itemName)) {
            reqHardenerBatch = batchVal;
          }
        });

        [...(req.batchLines || []), ...(req.issuedBatchLines || [])].forEach(bl => {
          if (bl.grnNo) linkedGrns.add(bl.grnNo.trim().toLowerCase());
          const sb = bl.batchId ? stockBatches.find(s => s.batchId === bl.batchId) : undefined;
          if (sb?.colour) addShade(sb.colour);
          if (!reqPaintDesc && sb && isPaintHint(sb.materialType, sb.itemName) && sb.itemName) {
            reqPaintDesc = sb.itemName.trim();
          }

          const bVal = bl.supplierBatchNo || sb?.supplierBatchNo || '';
          if (!bVal) return;
          if (sb?.materialType === 'substrate') return;

          if (!reqPaintBatch && (sb ? isPaintHint(sb.materialType, sb.itemName) : !/thinner|solvent|reducer|hardener|catalyst/i.test(bVal))) {
            reqPaintBatch = bVal;
          } else if (!reqThinnerBatch && (sb ? isThinnerHint(sb.materialType, sb.itemName) : /thinner|solvent|reducer/i.test(bVal))) {
            reqThinnerBatch = bVal;
          } else if (!reqHardenerBatch && (sb ? isHardenerHint(sb.materialType, sb.itemName) : /hardener|catalyst/i.test(bVal))) {
            reqHardenerBatch = bVal;
          }
        });
      });

      // 2. Collect real batches & paint names from Floor Painter Material Transfer Logs linked to this Job Card
      const logPaintEntry = linkedAssignmentLogs.find(
        l => isPaintHint(l.materialType, l.materialName)
      );
      const logPaintBatch = logPaintEntry?.batchNumber || '';
      const logThinnerBatch = linkedAssignmentLogs.find(
        l => Boolean(l.batchNumber) && isThinnerHint(l.materialType, l.materialName)
      )?.batchNumber || '';
      const logHardenerBatch = linkedAssignmentLogs.find(
        l => Boolean(l.batchNumber) && isHardenerHint(l.materialType, l.materialName)
      )?.batchNumber || '';

      // 3. Collect from Stock/Inward ONLY when linked via GRN, WO/PO, JobCard PartCode, or MIN chemical ItemCode
      const linkedStockPaintObj = stockBatches.find(
        sb =>
          (!sb.plant || sb.plant === plantKey) &&
          isPaintHint(sb.materialType, sb.itemName) &&
          ((sb.grnNo && linkedGrns.has(sb.grnNo.toLowerCase())) ||
            (sb.itemCode && (linkedChemItemCodes.has(sb.itemCode.toLowerCase()) || sb.itemCode.toLowerCase() === jcItemCode)) ||
            (sb.partCode && sb.partCode.toLowerCase() === jcItemCode))
      );
      const linkedStockPaintBatch = linkedStockPaintObj?.supplierBatchNo || '';
      if (linkedStockPaintObj?.colour) addShade(linkedStockPaintObj.colour);

      const linkedStockThinnerBatch =
        stockBatches.find(
          sb =>
            (!sb.plant || sb.plant === plantKey) &&
            Boolean(sb.supplierBatchNo) &&
            isThinnerHint(sb.materialType, sb.itemName) &&
            ((sb.grnNo && linkedGrns.has(sb.grnNo.toLowerCase())) ||
              (sb.itemCode && (linkedChemItemCodes.has(sb.itemCode.toLowerCase()) || sb.itemCode.toLowerCase() === jcItemCode)) ||
              (sb.partCode && sb.partCode.toLowerCase() === jcItemCode))
        )?.supplierBatchNo || '';

      const linkedInwardItems = materialInwardLogs
        .filter(inw => {
          if (inw.plant && inw.plant !== plantKey) return false;
          const grnMatch = inw.grnNo && linkedGrns.has(inw.grnNo.toLowerCase());
          const poMatch = Boolean(jcWoLower) && Boolean(inw.poNumber) && inw.poNumber.trim().toLowerCase() === jcWoLower;
          const itemCodeMatch = (inw.items || []).some(
            it =>
              Boolean(it.itemCode) &&
              (linkedChemItemCodes.has(it.itemCode!.trim().toLowerCase()) ||
                (Boolean(jcItemCode) && it.itemCode!.trim().toLowerCase() === jcItemCode))
          );
          return grnMatch || poMatch || itemCodeMatch;
        })
        .flatMap(inw => inw.items || []);

      const inwardPaintItem = linkedInwardItems.find(it => isPaintHint(it.materialType, it.materialName));
      const inwardPaintBatch = inwardPaintItem?.batchNo || '';
      const inwardThinnerBatch =
        linkedInwardItems.find(it => Boolean(it.batchNo) && isThinnerHint(it.materialType, it.materialName))?.batchNo || '';

      if (matchingPaintMixing?.color) addShade(matchingPaintMixing.color);

      const resolvedColor =
        collectedShades.size > 0
          ? Array.from(collectedShades).join(', ')
          : jobCard.color && !/multi-colour|painter-wise/i.test(jobCard.color)
          ? jobCard.color
          : '';

      const explicitJcPaintDesc =
        jobCard.paintDescription && !/multi-colour|painter-wise/i.test(jobCard.paintDescription)
          ? jobCard.paintDescription
          : '';

      const resolvedPaintDescription =
        explicitJcPaintDesc ||
        paintMat?.itemDescription ||
        reqPaintDesc ||
        logPaintEntry?.materialName ||
        linkedStockPaintObj?.itemName ||
        inwardPaintItem?.materialName ||
        matchingPaintMixing?.paintCode ||
        '';

      setColor(resolvedColor);
      setPaintDescription(resolvedPaintDescription);

      const resolvedPaintBatch =
        jobCard.paintBatch ||
        paintMat?.batchNo ||
        paintMat?.batchLines?.[0]?.supplierBatchNo ||
        reqPaintBatch ||
        logPaintBatch ||
        matchingPaintMixing?.paintBatch ||
        linkedStockPaintBatch ||
        inwardPaintBatch ||
        '';
      const resolvedThinnerBatch =
        jobCard.thinnerBatch ||
        thinnerMat?.batchNo ||
        thinnerMat?.batchLines?.[0]?.supplierBatchNo ||
        reqThinnerBatch ||
        logThinnerBatch ||
        matchingPaintMixing?.thinnerBatch ||
        linkedStockThinnerBatch ||
        inwardThinnerBatch ||
        '';
      const resolvedHardenerBatch =
        jobCard.hardenerBatch ||
        hardenerMat?.batchNo ||
        hardenerMat?.batchLines?.[0]?.supplierBatchNo ||
        reqHardenerBatch ||
        logHardenerBatch ||
        matchingPaintMixing?.hardenerBatch ||
        '';

      if (allChems.length === 0) {
        if (resolvedPaintBatch) {
          allChems.push({ name: jobCard.paintDescription || 'Paint Basecoat', type: 'paint', batchNo: resolvedPaintBatch });
        }
        if (resolvedHardenerBatch) {
          allChems.push({ name: 'Hardener Catalyst', type: 'hardener', batchNo: resolvedHardenerBatch });
        }
        if (resolvedThinnerBatch) {
          allChems.push({ name: 'Thinner / Reducer', type: 'thinner', batchNo: resolvedThinnerBatch });
        }
      }

      setPaintBatch(resolvedPaintBatch);
      setThinnerBatch(resolvedThinnerBatch);
      setHardenerBatch(resolvedHardenerBatch);
      setChemicalBatches(allChems);
      const assignedPainter =
        jobCard.assignedPainterName ||
        jobCard.painterName ||
        Array.from(new Set(linkedAssignments.map(a => a.painterName).filter(Boolean))).join(', ') ||
        '';
      setPainter(assignedPainter);
      setAcceptancePainter(assignedPainter || 'Floor Painter');
      setBooth(
        jobCard.boothNo ||
          Array.from(new Set(linkedAssignments.map(a => a.boothNumber).filter(Boolean))).join(', ') ||
          ''
      );
      if (matchingPaintMixing?.viscosityFordCupSec) {
        setViscositySec(matchingPaintMixing.viscosityFordCupSec);
      } else {
        setViscositySec(15);
      }
      setGlossGU('');
      setDeltaToleranceLimit(0.70);
      setIncludeDeltaE(false);
      setSubmissionMode('SOFTWARE_FORM');
      setManualDecision('Approved');
      setManualReportPhotoUrl('');
      setTapeSamplePhotoUrl('');
      setProductionPiecePhotoUrl('');
      setUploadingPhotoSlot(null);
      setUploadError(null);
      setDate(new Date().toISOString().split('T')[0]);
      setRemarks('');
      setCreatedFpa(null);
      setDownloadError(null);
      setCurrentStep(1);
    }
  }, [jobCard, isOpen]);

  const handleDeltaCellChange = (param: keyof FPADeltaValueRow, sampleIndex: number, val: string) => {
    setDeltaSamples(prev => {
      const arr = [...prev[param]];
      arr[sampleIndex] = val;
      return { ...prev, [param]: arr };
    });
  };

  const setAllVisualChecks = (status: 'Pass' | 'Fail') => {
    setVisualChecks({
      bubble: [status, status, status, status, status],
      dustSpot: [status, status, status, status, status],
      overPaint: [status, status, status, status, status],
      paintMissing: [status, status, status, status, status],
      colour: [status, status, status, status, status],
      overallFinishing: [status, status, status, status, status]
    });
  };

  const toggleVisualCell = (key: keyof FPAVisualCheckRow, index: number) => {
    setVisualChecks(prev => {
      const arr = [...prev[key]];
      arr[index] = arr[index] === 'Pass' ? 'Fail' : 'Pass';
      return { ...prev, [key]: arr };
    });
  };

  // Validation & Live Metrics
  const isDeltaEPass = !includeDeltaE || deltaSamples.deltaE.every(d => d !== '' && !isNaN(Number(d)) && Number(d) <= (deltaToleranceLimit || 0.70));
  const isAdhesionPass = adhesionPercent === 100 && crossCutTest === 'Pass' && tapeTest === 'Pass';
  const visualRows = Object.values(visualChecks) as Array<Array<'Pass' | 'Fail'>>;
  const totalVisualChecksCount = visualRows.reduce((acc, row) => acc + row.length, 0);
  const passedVisualChecksCount = visualRows.reduce(
    (acc, row) => acc + row.filter(v => v === 'Pass').length,
    0
  );
  const isAllVisualPass = passedVisualChecksCount === totalVisualChecksCount;
  const hasSoftwareProofPhotos = Boolean(tapeSamplePhotoUrl) && Boolean(productionPiecePhotoUrl);
  const isEligibleForApproval =
    submissionMode === 'PHOTO_UPLOAD'
      ? manualDecision === 'Approved' && Boolean(manualReportPhotoUrl)
      : isDeltaEPass && isAdhesionPass && isAllVisualPass;

  const handlePhotoUpload = async (
    slot: 'manual' | 'tape' | 'piece',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploadingPhotoSlot(slot);
    const proofTypeLabel =
      slot === 'manual'
        ? 'manual_fpa_sheet'
        : slot === 'tape'
        ? 'tape_master_sample'
        : 'production_piece';

    try {
      const cloudinaryUrl = await uploadCompressedProofToCloudinary(file, {
        maxDimension: 2000,
        quality: 0.85,
        plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
        category: 'fpa',
        referenceNo: jobCardNo || woNo || 'fpa_lot',
        proofType: proofTypeLabel,
        customer,
        partCode,
        woNo,
        date,
        tags: ['fpa', slot]
      });
      if (slot === 'manual') setManualReportPhotoUrl(cloudinaryUrl);
      if (slot === 'tape') setTapeSamplePhotoUrl(cloudinaryUrl);
      if (slot === 'piece') setProductionPiecePhotoUrl(cloudinaryUrl);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload image to Cloudinary.');
    } finally {
      setUploadingPhotoSlot(null);
    }
  };

  const getSampleOverallStatus = (sampleIdx: number): 'Pass' | 'Fail' => {
    return visualRows.every(row => row[sampleIdx] === 'Pass') ? 'Pass' : 'Fail';
  };

  const handleDownloadPdf = async (record: FPARecord) => {
    try {
      setDownloadError(null);
      await downloadStandardFPAPdf(record);
    } catch (err: unknown) {
      console.error('Failed to download FPA PDF:', err);
      setDownloadError(err instanceof Error ? err.message : 'Error generating PDF. Please check console.');
    }
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    const liveApprovalTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    // Sync any manual Paint / Thinner batch edits back into chemicalBatches for PDF traceability
    const resolvedChemicalBatches = [...chemicalBatches];
    const upsertBatch = (type: string, name: string, batchVal: string) => {
      const trimmed = batchVal.trim();
      if (!trimmed) return;
      const existingIdx = resolvedChemicalBatches.findIndex(b => b.type.toLowerCase() === type);
      if (existingIdx >= 0) {
        resolvedChemicalBatches[existingIdx] = { ...resolvedChemicalBatches[existingIdx], batchNo: trimmed };
      } else {
        resolvedChemicalBatches.push({ name, type, batchNo: trimmed });
      }
    };
    upsertBatch('paint', paintDescription || 'Paint Basecoat', paintBatch);
    upsertBatch('thinner', 'Thinner / Reducer', thinnerBatch);

    if (submissionMode === 'PHOTO_UPLOAD') {
      if (!manualReportPhotoUrl) {
        setUploadError('Please upload the Manual FPA Sheet + Piece Photo before submitting.');
        return;
      }

      const manualFpaData: Omit<FPARecord, 'reportNo' | 'overallResult'> = {
        date,
        plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
        woNo,
        jobCardNo,
        customer,
        partCode,
        partDescription,
        family,
        color,
        paintDescription,
        paintBatch,
        thinnerBatch,
        hardenerBatch,
        chemicalBatches: resolvedChemicalBatches,
        painter,
        booth,
        startupTime: jobCard?.issueTime || jobCard?.startTime || liveApprovalTime,
        approvalTime: manualDecision === 'Approved' ? liveApprovalTime : 'Under Review / Hold',
        viscositySec: Number(viscositySec) || 15,
        glossGU: glossGU.trim() !== '' && !isNaN(Number(glossGU)) ? Number(glossGU) : undefined,
        sample1: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        sample2: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        sample3: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        sample4: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        sample5: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        adhesionPercent: manualDecision === 'Approved' ? 100 : 0,
        crossCutTest: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        tapeTest: manualDecision === 'Approved' ? 'Pass' : 'Fail',
        requiresDeltaE: false,
        submissionMode: 'PHOTO_UPLOAD',
        manualDecision,
        manualReportPhotoUrl,
        productionPiecePhotoUrl: productionPiecePhotoUrl || undefined,
        acceptancePainter,
        acceptanceProductionIncharge,
        qcEngineer,
        managerQAApproval: manualDecision === 'Approved',
        remarks:
          remarks.trim() ||
          (manualDecision === 'Approved'
            ? 'Manual physical FPA sheet & production piece proof photo uploaded and verified. Approved for bulk run.'
            : 'Manual FPA sheet uploaded with Hold status. Corrective action pending.')
      };

      const generatedRecord = createFPARecord(manualFpaData);
      setCreatedFpa(generatedRecord);
      if (onSuccess) onSuccess();
      return;
    }

    if (currentStep !== 2) {
      setCurrentStep(2);
      return;
    }

    if (!hasSoftwareProofPhotos) {
      setUploadError('Please upload both mandatory proof photos (Tape Impression + Master Sample Photo and Production Piece Photo) before releasing Software FPA.');
      return;
    }

    const masterLabData: FPAMasterLab = {
      masterL,
      masterA,
      masterB,
      masterPlaqueRef
    };

    const resolvedRemarks =
      remarks.trim() ||
      (isEligibleForApproval
        ? includeDeltaE
          ? 'Visual 5/5 OK, Cross-Cut 100% adhesion verified, Spectrometer Delta-E compliant across all 5 samples vs Master Plaque. Approved for mass production.'
          : 'Visual 5/5 OK and Cross-Cut 100% adhesion verified. Spectrometer ΔE skipped (N/A for party). Approved for mass production.'
        : 'FPA parameters flagged under tolerance/visual check. Held pending corrective adjustment.');

    const fpaData: Omit<FPARecord, 'reportNo' | 'overallResult'> = {
      date,
      plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
      woNo,
      jobCardNo,
      customer,
      partCode,
      partDescription,
      family,
      color,
      paintDescription,
      paintBatch,
      thinnerBatch,
      hardenerBatch,
      chemicalBatches: resolvedChemicalBatches,
      painter,
      booth,
      startupTime: jobCard?.issueTime || jobCard?.startTime || liveApprovalTime,
      approvalTime: isEligibleForApproval ? liveApprovalTime : 'Under Review / Hold',
      viscositySec: Number(viscositySec),
      glossGU: glossGU.trim() !== '' && !isNaN(Number(glossGU)) ? Number(glossGU) : undefined,
      visualChecks,
      sample1: getSampleOverallStatus(0),
      sample2: getSampleOverallStatus(1),
      sample3: getSampleOverallStatus(2),
      sample4: getSampleOverallStatus(3),
      sample5: getSampleOverallStatus(4),
      requiresDeltaE: includeDeltaE,
      masterLab: includeDeltaE ? masterLabData : undefined,
      masterL: includeDeltaE ? masterL : undefined,
      masterA: includeDeltaE ? masterA : undefined,
      masterB: includeDeltaE ? masterB : undefined,
      deltaSamples: includeDeltaE ? deltaSamples : undefined,
      L: includeDeltaE ? (Number(deltaSamples.L[0]) || 42.15) : undefined,
      a: includeDeltaE ? (Number(deltaSamples.a[0]) || 54.30) : undefined,
      b: includeDeltaE ? (Number(deltaSamples.b[0]) || 28.10) : undefined,
      deltaE: includeDeltaE ? (Number(deltaSamples.deltaE[0]) || 0.38) : undefined,
      deltaToleranceLimit: includeDeltaE ? (Number(deltaToleranceLimit) || 0.70) : undefined,
      adhesionPercent: Number(adhesionPercent),
      crossCutTest,
      tapeTest,
      tapeImpressionBox: true,
      submissionMode: 'SOFTWARE_FORM',
      tapeSamplePhotoUrl,
      productionPiecePhotoUrl,
      acceptancePainter,
      acceptanceProductionIncharge,
      qcEngineer,
      managerQAApproval,
      remarks: resolvedRemarks
    };

    const generatedRecord = createFPARecord(fpaData);
    setCreatedFpa(generatedRecord);

    if (onSuccess) {
      onSuccess();
    }
  };

  const renderTraceabilityDetailsCard = () => (
    <div className="space-y-2.5">
      {/* Zone 1: Prefilled Champagne Hero Strip (Date, Work Order, Painter, Booth) */}
      <div className="rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2.5">
        {[
          { label: 'Date', value: date ? formatDateDDMMYYYY(date) : 'N/A', mono: true, tone: 'gold' as const },
          { label: 'Work Order No', value: woNo || 'N/A', mono: true, tone: 'default' as const },
          { label: 'Painter Name', value: painter || 'N/A', mono: false, tone: 'default' as const },
          { label: 'Painting Booth', value: booth || 'N/A', mono: false, tone: 'gold' as const }
        ].map((slot, idx) => (
          <div
            key={slot.label}
            className={`min-w-0 space-y-0.5 ${idx > 0 ? 'sm:border-l sm:border-[#f4e5be] sm:pl-4' : ''}`}
          >
            <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
              {slot.label}
            </span>
            <div
              className={`text-xs sm:text-sm font-semibold break-words ${slot.mono ? 'font-mono font-bold' : ''} ${
                slot.tone === 'gold' ? 'text-[#8a6521]' : 'text-[#17191c]'
              }`}
            >
              {slot.value}
            </div>
          </div>
        ))}
      </div>

      {/* Zone 2: Prefilled Job, Coating & Inward Chemical Batch Grid */}
      <div className="rounded-[18px] border border-[#ececec] bg-[#fafafb] px-4 py-3.5 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3">
        {[
          { label: 'Customer', value: customer || 'N/A' },
          { label: 'Part Code', value: partCode || 'N/A', mono: true },
          { label: 'Part Description', value: partDescription || 'N/A' },
          { label: 'Family', value: family || 'N/A' },
          { label: 'Paint Description', value: paintDescription || 'N/A' },
          { label: 'Colour / Finish', value: color || 'N/A', gold: Boolean(color) },
          { label: 'Paint Batch No', value: paintBatch || 'N/A', mono: true, gold: Boolean(paintBatch) },
          { label: 'Thinner Batch No', value: thinnerBatch || 'N/A', mono: true, gold: Boolean(thinnerBatch) }
        ].map(field => (
          <div key={field.label} className="space-y-0.5 min-w-0">
            <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
              {field.label}
            </span>
            <div
              className={`text-xs font-semibold break-words ${field.mono ? 'font-mono font-bold' : ''} ${
                field.value === 'N/A' ? 'text-[#777b86]' : field.gold ? 'text-[#8a6521]' : 'text-[#17191c]'
              }`}
            >
              {field.value}
            </div>
          </div>
        ))}
      </div>

      {/* Zone 3: Typeable QA Measurement Inputs */}
      <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
            Line Parameter Verification
          </span>
          <span className="text-[11px] text-[#777b86]">
            Ford Cup No. 4 Viscosity (Std: 14–16 sec) &amp; optional 60° Gloss reading
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto sm:min-w-[290px] shrink-0">
          <div>
            <label className="block text-[10px] font-semibold text-[#777b86] uppercase tracking-wider mb-1">
              Paint Viscosity (s) <span className="text-[#c09748]">*</span>
            </label>
            <input
              type="number"
              value={viscositySec}
              onChange={e => setViscositySec(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] focus:bg-white border border-[#ececec] focus:border-[#c09748] font-mono text-xs font-bold text-[#17191c] focus:outline-none transition"
              required
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-[#777b86] uppercase tracking-wider mb-1">
              Gloss (60° GU) <span className="font-normal text-[#979799] normal-case">(Opt.)</span>
            </label>
            <input
              type="number"
              step="0.1"
              min={0}
              value={glossGU}
              onChange={e => setGlossGU(e.target.value)}
              placeholder="e.g. 90"
              className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] focus:bg-white border border-[#ececec] focus:border-[#c09748] font-mono text-xs font-bold text-[#17191c] placeholder:text-[#979799] focus:outline-none transition"
            />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden overscroll-none">
      <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden overscroll-contain font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150">

        {/* ================================================================= */}
        {/* VIEW 1: SUCCESS CONFIRMATION & OFFICIAL FPA PRINTABLE READY       */}
        {/* ================================================================= */}
        {createdFpa ? (
          <>
            <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3 bg-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                    FPA Report Generated
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                    {createdFpa.reportNo}
                  </span>
                </div>
                <p className="text-[11px] text-[#777b86] truncate mt-0.5">
                  {createdFpa.customer} • {createdFpa.jobCardNo}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-3.5 text-xs">
              <div className={`p-4 rounded-[18px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                createdFpa.overallResult === 'Approved'
                  ? 'bg-[#faf7ed] border-[#f4e5be]'
                  : 'bg-amber-50/70 border-amber-200'
              }`}>
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    createdFpa.overallResult === 'Approved'
                      ? 'bg-[#c09748] text-white'
                      : 'bg-amber-600 text-white'
                  }`}>
                    {createdFpa.overallResult === 'Approved' ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                  </div>
                  <div>
                    <strong className="text-sm font-serif font-normal text-[#17191c] block">
                      {createdFpa.overallResult === 'Approved'
                        ? 'Golden Gate Approved — Ready for Mass Run'
                        : 'FPA Saved on Hold — QC Review Required'}
                    </strong>
                    <p className="text-[11px] text-[#777b86] mt-0.5 leading-relaxed">
                      {createdFpa.submissionMode === 'PHOTO_UPLOAD'
                        ? 'Manual FPA physical sheet & piece proof photo recorded. IPQC will run in Photo Upload Mode.'
                        : createdFpa.requiresDeltaE !== false && createdFpa.deltaE !== undefined
                        ? `Master LAB (${createdFpa.masterL}, ${createdFpa.masterA}, ${createdFpa.masterB}) & 5-Sample Spectrometer Table + proof photos recorded.`
                        : 'Visual (5/5), Cross-Cut 5B Adhesion & proof photos recorded (Spectrometer ΔE N/A).'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(createdFpa)}
                  className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto active:scale-95"
                >
                  <Download className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Download FPA PDF</span>
                </button>
              </div>

              {downloadError && (
                <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{downloadError}</span>
                </div>
              )}

              <div className="p-3.5 rounded-[16px] bg-amber-50/60 border border-amber-200/80 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-[11px] text-amber-900 leading-relaxed">
                  <strong>Physical 3M Tape Note:</strong> Printed FPA PDF ke Section 2 mein <strong>[ Tape Impression ]</strong> box diya gaya hai — file archive karne se pehle peeled cross-cut test tape wahan chipkayein.
                </div>
              </div>

              <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-[11px]">
                <div>
                  <span className="text-[#777b86] block text-[10px] font-sans">Job Card</span>
                  <strong>{createdFpa.jobCardNo}</strong>
                </div>
                <div>
                  <span className="text-[#777b86] block text-[10px] font-sans">Spectro ΔE</span>
                  <strong className="text-[#8a6521]">
                    {createdFpa.requiresDeltaE !== false && createdFpa.deltaE !== undefined
                      ? `ΔE ${createdFpa.deltaE}`
                      : 'Skipped (N/A)'}
                  </strong>
                </div>
                <div>
                  <span className="text-[#777b86] block text-[10px] font-sans">Adhesion</span>
                  <strong className="text-[#8a6521]">{createdFpa.adhesionPercent}% (5B)</strong>
                </div>
                <div>
                  <span className="text-[#777b86] block text-[10px] font-sans">QA Incharge</span>
                  <strong className="font-sans truncate block">{createdFpa.qcEngineer}</strong>
                </div>
              </div>

              {(createdFpa.manualReportPhotoUrl || createdFpa.tapeSamplePhotoUrl || createdFpa.productionPiecePhotoUrl) && (
                <div className="p-3.5 rounded-[16px] bg-white border border-[#ececec] space-y-2.5">
                  <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                    Attached Proof Photos
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {createdFpa.manualReportPhotoUrl && (
                      <div className="rounded-[12px] border border-[#ececec] overflow-hidden bg-[#fafafb]">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-[#777b86] border-b border-[#ececec]">
                          Manual FPA Sheet + Piece Photo
                        </div>
                        <img
                          src={createdFpa.manualReportPhotoUrl}
                          alt="Manual FPA Sheet"
                          className="w-full h-32 object-cover"
                        />
                      </div>
                    )}
                    {createdFpa.tapeSamplePhotoUrl && (
                      <div className="rounded-[12px] border border-[#ececec] overflow-hidden bg-[#fafafb]">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-[#777b86] border-b border-[#ececec]">
                          Tape Impression + Master Sample
                        </div>
                        <img
                          src={createdFpa.tapeSamplePhotoUrl}
                          alt="Tape Impression and Master Sample"
                          className="w-full h-32 object-cover"
                        />
                      </div>
                    )}
                    {createdFpa.productionPiecePhotoUrl && (
                      <div className="rounded-[12px] border border-[#ececec] overflow-hidden bg-[#fafafb]">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-[#777b86] border-b border-[#ececec]">
                          Production Piece(s) Photo
                        </div>
                        <img
                          src={createdFpa.productionPiecePhotoUrl}
                          alt="Production Piece"
                          className="w-full h-32 object-cover"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-[#ececec] bg-white px-4 sm:px-6 py-3 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] font-semibold text-xs transition cursor-pointer active:scale-95"
              >
                Done
              </button>
            </div>
          </>
        ) : !isMaterialIssued ? (
          <>
            <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3 bg-white flex items-center justify-between gap-3">
              <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal tracking-tight">
                First Part Approval (FPA)
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold bg-rose-100 text-rose-900 border border-rose-200 uppercase">
                  Gate 1 FPA Quality Lock
                </span>
                <h4 className="text-lg font-serif text-[#17191c]">Material Issue Verification Required</h4>
                <p className="text-xs font-semibold text-rose-700 max-w-md mx-auto">
                  Is job card ko Store se Material Issue Note (MIN) aur chemical batch issue hone ke baad hi FPA run hoga.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] font-semibold text-xs cursor-pointer transition active:scale-95"
              >
                Close
              </button>
            </div>
          </>
        ) : (
          /* ================================================================= */
          /* VIEW 2: PK-OS 2-STEP WIZARD (IDENTICAL TO MASTER IQC SHELL)       */
          /* ================================================================= */
          <>
            {/* 1. COMPACT POPUP HEADER + CONNECTED 2-PILL STEPPER */}
            <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3 bg-white space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                      First Part Approval (FPA)
                    </h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0 ${
                      submissionMode === 'PHOTO_UPLOAD'
                        ? manualReportPhotoUrl && manualDecision === 'Approved'
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          : manualDecision === 'Hold'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-[#fafafb] text-[#777b86] border-[#ececec]'
                        : isEligibleForApproval
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}>
                      {submissionMode === 'PHOTO_UPLOAD'
                        ? manualReportPhotoUrl
                          ? manualDecision === 'Approved'
                            ? 'Photo Proof Ready'
                            : 'Manual Hold'
                          : 'Photo Required'
                        : isEligibleForApproval
                        ? 'Golden Gate Ready'
                        : 'Hold Flagged'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#777b86] truncate mt-0.5">
                    {customer || 'Customer'} • <span className="font-mono font-semibold text-[#17191c]">{jobCardNo || '-'}</span>
                    {woNo && <span className="hidden sm:inline"> • WO <span className="font-mono">#{woNo}</span></span>}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                  title="Close Form"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Connected 1–2 Software Stepper + Independent Unlinked Photo Upload Pill */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                  {[
                    { num: 1 as const, label: `1. Line & Visual (${passedVisualChecksCount}/${totalVisualChecksCount})` },
                    { num: 2 as const, label: '2. Adhesion, ΔE & Release' }
                  ].map((st, idx, arr) => {
                    const isActive = submissionMode === 'SOFTWARE_FORM' && currentStep === st.num;
                    const isDone = submissionMode === 'SOFTWARE_FORM' && currentStep > st.num;
                    return (
                      <React.Fragment key={st.num}>
                        <button
                          type="button"
                          onClick={() => {
                            setSubmissionMode('SOFTWARE_FORM');
                            setCurrentStep(st.num);
                            setUploadError(null);
                          }}
                          className={`flex-1 sm:flex-initial px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border shrink-0 ${
                            isActive
                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                              : isDone
                              ? 'bg-[#faf7ed] text-[#17191c] border-[#f4e5be]'
                              : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:border-[#dcdfe4]'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                            isActive
                              ? 'bg-[#c09748] text-white'
                              : isDone
                              ? 'bg-[#8a6521] text-white'
                              : 'bg-gray-200 text-[#777b86]'
                          }`}>
                            {isDone ? <Check className="w-2.5 h-2.5" /> : st.num}
                          </span>
                          <span className="truncate">{st.label}</span>
                        </button>
                        {idx < arr.length - 1 && (
                          <div className="w-3 sm:w-6 h-px bg-[#dcdfe4] shrink-0" />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Unlinked Direct Photo Upload Pill */}
                <button
                  type="button"
                  onClick={() => {
                    setSubmissionMode('PHOTO_UPLOAD');
                    setUploadError(null);
                  }}
                  className={`w-full sm:w-auto sm:ml-auto px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border shrink-0 active:scale-95 ${
                    submissionMode === 'PHOTO_UPLOAD'
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                      : 'bg-[#fafafb] text-[#17191c] border-[#dcdfe4] hover:bg-[#f2f2f3]'
                  }`}
                >
                  <Camera className={`w-3.5 h-3.5 shrink-0 ${submissionMode === 'PHOTO_UPLOAD' ? 'text-[#c09748]' : 'text-[#777b86]'}`} />
                  <span>Upload Manual Photo</span>
                </button>
              </div>
            </div>

            {/* 2. SCROLLABLE FORM BODY + STICKY FOOTER */}
            <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar px-4 sm:px-6 py-4 space-y-3.5 text-xs">
                {uploadError && (
                  <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {submissionMode === 'PHOTO_UPLOAD' ? (
                  <div className="space-y-3.5 animate-in fade-in duration-150">
                    {/* Complete Prefilled & Editable FPA Traceability Card */}
                    {renderTraceabilityDetailsCard()}

                    {/* Manual FPA Info Banner */}
                    <div className="p-3.5 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] flex items-start gap-2.5">
                      <Camera className="w-4 h-4 text-[#8a6521] shrink-0 mt-0.5" />
                      <div className="text-[11px] text-[#8a6521] leading-relaxed">
                        <strong>Manual FPA Photo Mode:</strong> Manually filled FPA report sheet aur sample/production piece ki photo upload karein. Agar yeh FPA <strong>Photo Upload Mode</strong> se approve hoti hai toh linked <strong>Gate 2 IPQC</strong> bhi automatic Photo Upload Mode mein open hoga.
                      </div>
                    </div>

                    {/* Decision Selector */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-2">
                      <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                        1. QA Inspection Decision
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['Approved', 'Hold'] as const).map(opt => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setManualDecision(opt)}
                            className={`py-2 px-3 rounded-[14px] text-xs font-semibold border cursor-pointer transition flex items-center justify-center gap-1.5 ${
                              manualDecision === opt
                                ? opt === 'Approved'
                                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748] shadow-2xs'
                                  : 'bg-rose-50 text-rose-800 border-rose-300 shadow-2xs'
                                : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:border-[#dcdfe4]'
                            }`}
                          >
                            {opt === 'Approved' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                            <span>{opt === 'Approved' ? 'Approved (Unlock Production)' : 'Hold (Correction Needed)'}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Photo Proof Uploads */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-3">
                      <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                        2. Manual Sheet &amp; Piece Photo Proofs
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Required Manual Sheet + Piece Photo */}
                        <div className={`rounded-[16px] border p-3 space-y-2 ${
                          manualReportPhotoUrl ? 'bg-[#faf7ed]/50 border-[#f4e5be]' : 'bg-[#fafafb] border-dashed border-[#c09748]/60'
                        }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#17191c]">
                              Manual FPA Sheet + Piece Photo <span className="text-rose-600">*</span>
                            </span>
                            {manualReportPhotoUrl && (
                              <button
                                type="button"
                                onClick={() => setManualReportPhotoUrl('')}
                                className="text-[10.5px] text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            )}
                          </div>
                          {manualReportPhotoUrl ? (
                            <img
                              src={manualReportPhotoUrl}
                              alt="Manual FPA Sheet Proof"
                              className="w-full h-36 object-cover rounded-[12px] border border-[#ececec]"
                            />
                          ) : (
                            <label className="flex flex-col items-center justify-center h-32 rounded-[12px] bg-white border border-[#ececec] hover:border-[#c09748] cursor-pointer transition p-3 text-center gap-1.5">
                              {uploadingPhotoSlot === 'manual' ? (
                                <>
                                  <Loader2 className="w-5 h-5 text-[#c09748] animate-spin" />
                                  <span className="text-[11px] font-semibold text-[#8a6521]">Uploading to Cloudinary...</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-5 h-5 text-[#c09748]" />
                                  <span className="text-[11px] font-semibold text-[#17191c]">Tap to Capture / Upload Photo</span>
                                  <span className="text-[10px] text-[#777b86]">Auto-compressed &amp; saved on Cloudinary</span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={e => handlePhotoUpload('manual', e)}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>

                        {/* Optional Separate Production Piece Photo */}
                        <div className={`rounded-[16px] border p-3 space-y-2 ${
                          productionPiecePhotoUrl ? 'bg-[#faf7ed]/50 border-[#f4e5be]' : 'bg-[#fafafb] border-dashed border-[#dcdfe4]'
                        }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#17191c]">
                              Separate Piece Close-up <span className="text-[#777b86] font-normal">(Optional)</span>
                            </span>
                            {productionPiecePhotoUrl && (
                              <button
                                type="button"
                                onClick={() => setProductionPiecePhotoUrl('')}
                                className="text-[10.5px] text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            )}
                          </div>
                          {productionPiecePhotoUrl ? (
                            <img
                              src={productionPiecePhotoUrl}
                              alt="Production Piece Close-up"
                              className="w-full h-36 object-cover rounded-[12px] border border-[#ececec]"
                            />
                          ) : (
                            <label className="flex flex-col items-center justify-center h-32 rounded-[12px] bg-white border border-[#ececec] hover:border-[#c09748] cursor-pointer transition p-3 text-center gap-1.5">
                              {uploadingPhotoSlot === 'piece' ? (
                                <>
                                  <Loader2 className="w-5 h-5 text-[#c09748] animate-spin" />
                                  <span className="text-[11px] font-semibold text-[#8a6521]">Uploading to Cloudinary...</span>
                                </>
                              ) : (
                                <>
                                  <Camera className="w-5 h-5 text-[#777b86]" />
                                  <span className="text-[11px] font-semibold text-[#17191c]">Optional Extra Piece Photo</span>
                                  <span className="text-[10px] text-[#777b86]">If shot separately from sheet</span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={e => handlePhotoUpload('piece', e)}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Inspector & Remarks */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-2.5">
                      <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                        3. Inspector Sign-Off &amp; Remarks
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-semibold text-[#777b86] mb-1">QA Inspector Name</label>
                          <input
                            type="text"
                            value={qcEngineer}
                            onChange={e => setQcEngineer(e.target.value)}
                            className="w-full h-9 px-3 rounded-[12px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-semibold text-[#777b86] mb-1">Remarks</label>
                          <input
                            type="text"
                            value={remarks}
                            onChange={e => setRemarks(e.target.value)}
                            placeholder="Optional verification notes or hold reason..."
                            className="w-full h-9 px-3 rounded-[12px] bg-[#fafafb] border border-[#ececec] text-xs text-[#17191c] placeholder:text-[#979799] focus:bg-white focus:border-[#c09748] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>

                {/* ========================================================= */}
                {/* STEP 1: CONTEXT + LINE PARAMS + 5-SAMPLE VISUAL MATRIX    */}
                {/* ========================================================= */}
                {currentStep === 1 && (
                  <div className="space-y-3.5 animate-in fade-in duration-150">
                    {/* Auto-Loaded & Editable Context & Batch Traceability Card */}
                    {renderTraceabilityDetailsCard()}

                    {/* Unified Editorial Visual Checklist Card (S1 - S5) */}
                    <div className="rounded-[18px] border border-[#ececec] bg-white overflow-hidden">
                      <div className="px-3.5 py-2.5 bg-white border-b border-[#f2f2f3] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5.5 h-5.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-mono font-bold text-[10.5px] flex items-center justify-center shrink-0">
                            6
                          </span>
                          <span className="text-xs font-semibold text-[#17191c] truncate">Visual Audit (S1–S5)</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                            isAllVisualPass
                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}>
                            {passedVisualChecksCount}/{totalVisualChecksCount} OK
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setAllVisualChecks('Pass')}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                            isAllVisualPass
                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              : 'bg-[#fafafb] hover:bg-[#faf3e0] text-[#17191c] hover:text-[#8a6521] border-[#dcdfe4]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>Mark All OK</span>
                        </button>
                      </div>

                      <div className="max-h-[580px] sm:max-h-[360px] overflow-y-auto overscroll-contain divide-y divide-[#f2f2f3]">
                        {[
                          { key: 'bubble' as keyof FPAVisualCheckRow, title: 'Bubble', desc: 'Solvent pop / air traps' },
                          { key: 'dustSpot' as keyof FPAVisualCheckRow, title: 'Dust Spot', desc: 'Particle nibs / contamination' },
                          { key: 'overPaint' as keyof FPAVisualCheckRow, title: 'Over Paint', desc: 'Runs, sagging & buildup' },
                          { key: 'paintMissing' as keyof FPAVisualCheckRow, title: 'Paint Missing', desc: 'Dry spray / bare edges' },
                          { key: 'colour' as keyof FPAVisualCheckRow, title: 'Colour Match', desc: 'Visual shade uniformity' },
                          { key: 'overallFinishing' as keyof FPAVisualCheckRow, title: 'Overall Finishing', desc: 'Orange peel, gloss & texture' }
                        ].map((row, rIdx) => {
                          const values = visualChecks[row.key];
                          const rowFailCount = values.filter(v => v === 'Fail').length;
                          return (
                            <div
                              key={row.key}
                              className={`px-3.5 py-2.5 transition-colors ${
                                rowFailCount > 0 ? 'bg-rose-50/35' : 'hover:bg-[#fafafb]/70'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span className="w-5 h-5 mt-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-[10px] flex items-center justify-center shrink-0">
                                    {String.fromCharCode(65 + rIdx)}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold text-[#17191c] leading-snug">{row.title}</div>
                                    <p className="text-[11px] text-[#777b86] leading-snug">{row.desc}</p>
                                  </div>
                                </div>

                                <div className="grid grid-cols-5 gap-1.5 sm:w-[270px] shrink-0 pl-7.5 sm:pl-0">
                                  {values.map((val, sampleIdx) => {
                                    const isOk = val === 'Pass';
                                    return (
                                      <button
                                        key={sampleIdx}
                                        type="button"
                                        onClick={() => toggleVisualCell(row.key, sampleIdx)}
                                        title={`S${sampleIdx + 1}: Click to toggle`}
                                        className={`h-7 rounded-full font-mono text-[10.5px] font-bold transition cursor-pointer border active:scale-95 ${
                                          isOk
                                            ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] hover:bg-[#f4e5be]/70'
                                            : 'bg-rose-100 text-rose-800 border-rose-300'
                                        }`}
                                      >
                                        S{sampleIdx + 1}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* STEP 2: ADHESION, MASTER LAB & 5-SAMPLE ΔE, SIGN-OFF      */}
                {/* ========================================================= */}
                {currentStep === 2 && (
                  <div className="space-y-3.5 animate-in fade-in duration-100">
                    {/* 2A. ASTM 5B Adhesion Test Card */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] overflow-hidden">
                      <div className="px-3.5 py-2.5 bg-[#fafafb]/80 border-b border-[#f2f2f3] flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          ASTM 5B Cross-Cut &amp; 3M Tape Adhesion
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          isAdhesionPass
                            ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                            : 'bg-rose-100 text-rose-800 border-rose-200'
                        }`}>
                          {isAdhesionPass ? '100% Intact (5B)' : 'Adhesion Failed'}
                        </span>
                      </div>

                      <div className="p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                        <div>
                          <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">Cross-Cut Grid</label>
                          <div className="grid grid-cols-2 p-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] h-8.5 items-center">
                            {(['Pass', 'Fail'] as const).map(opt => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setCrossCutTest(opt)}
                                className={`h-full rounded-full text-[11px] font-bold cursor-pointer transition ${
                                  crossCutTest === opt
                                    ? opt === 'Pass'
                                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                      : 'bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs'
                                    : 'text-[#777b86] hover:text-[#17191c]'
                                }`}
                              >
                                {opt === 'Pass' ? 'OK' : 'Flaked'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">3M Tape Pull Test</label>
                          <div className="grid grid-cols-2 p-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] h-8.5 items-center">
                            {(['Pass', 'Fail'] as const).map(opt => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setTapeTest(opt)}
                                className={`h-full rounded-full text-[11px] font-bold cursor-pointer transition ${
                                  tapeTest === opt
                                    ? opt === 'Pass'
                                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                      : 'bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs'
                                    : 'text-[#777b86] hover:text-[#17191c]'
                                }`}
                              >
                                {opt === 'Pass' ? 'Intact' : 'Peeled'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">Adhesion % (Req: 100%)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={adhesionPercent}
                            onChange={e => setAdhesionPercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                            className={`w-full h-8.5 px-3 rounded-[12px] border font-mono text-xs font-bold focus:outline-none ${
                              adhesionPercent === 100
                                ? 'bg-white border-[#dcdfe4] text-[#17191c] focus:border-[#c09748]'
                                : 'bg-rose-50/40 border-rose-300 text-rose-800'
                            }`}
                            required
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2B. Optional Master LAB & 5-Sample Spectrometer Readings */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] overflow-hidden">
                      <div className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                        includeDeltaE ? 'bg-[#faf7ed]/80 border-b border-[#f4e5be]' : 'bg-[#fafafb]'
                      }`}>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Target className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                          <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono truncate">
                            Spectrometer ΔE Check
                          </span>
                          <span className="text-[10.5px] text-[#777b86] shrink-0">(Optional)</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {includeDeltaE && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isDeltaEPass
                                ? 'bg-white text-[#8a6521] border-[#f4e5be]'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                            }`}>
                              {isDeltaEPass ? `Pass (≤ ${deltaToleranceLimit.toFixed(2)})` : `Exceeds (> ${deltaToleranceLimit.toFixed(2)})`}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setIncludeDeltaE(prev => !prev)}
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border cursor-pointer transition active:scale-95 ${
                              includeDeltaE
                                ? 'bg-white hover:bg-rose-50 text-[#777b86] hover:text-rose-700 border-[#dcdfe4]'
                                : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                            }`}
                          >
                            {includeDeltaE ? 'Skip ΔE' : '+ Add ΔE Check'}
                          </button>
                        </div>
                      </div>

                      {!includeDeltaE ? (
                        <div className="px-3.5 py-2.5 text-[11px] text-[#777b86] border-t border-[#f2f2f3]">
                          Is party ke liye Spectrometer ΔE optional rakha gaya hai — skip karne par IPQC mein bhi ΔE nahi pucha jayega.
                        </div>
                      ) : (
                      <div className="p-3.5 space-y-3">
                        {/* Master Target LAB Row */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-[#8a6521] mb-1">Master L*</label>
                            <input
                              type="number"
                              step="0.01"
                              value={masterL}
                              onChange={e => setMasterL(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-[10px] bg-[#faf7ed]/40 border border-[#f4e5be] text-xs font-mono font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#8a6521] mb-1">Master a*</label>
                            <input
                              type="number"
                              step="0.01"
                              value={masterA}
                              onChange={e => setMasterA(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-[10px] bg-[#faf7ed]/40 border border-[#f4e5be] text-xs font-mono font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#8a6521] mb-1">Master b*</label>
                            <input
                              type="number"
                              step="0.01"
                              value={masterB}
                              onChange={e => setMasterB(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-[10px] bg-[#faf7ed]/40 border border-[#f4e5be] text-xs font-mono font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#8a6521] mb-1">Max ΔE Limit</label>
                            <input
                              type="number"
                              step="0.05"
                              min={0.10}
                              max={5.00}
                              value={deltaToleranceLimit}
                              onChange={e => setDeltaToleranceLimit(Math.max(0.01, Number(e.target.value)))}
                              className="w-full h-8 px-2.5 rounded-[10px] bg-white border border-[#c09748] text-xs font-mono font-bold text-[#17191c] focus:outline-none"
                              required
                            />
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[10px] font-semibold text-[#8a6521] mb-1">Plaque Ref</label>
                            <input
                              type="text"
                              value={masterPlaqueRef}
                              onChange={e => setMasterPlaqueRef(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-[10px] bg-white border border-[#f4e5be] text-xs font-medium text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                        </div>

                        {/* Mobile (< 640px): Card Rows per Sample S1..S5 (Zero Horizontal Scroll) */}
                        <div className="sm:hidden divide-y divide-[#f2f2f3] rounded-[14px] border border-[#ececec] bg-[#fafafb]/60">
                          {[0, 1, 2, 3, 4].map(sIdx => {
                            const valNum = Number(deltaSamples.deltaE[sIdx]);
                            const isCellPass = deltaSamples.deltaE[sIdx] !== '' && !isNaN(valNum) && valNum <= deltaToleranceLimit;
                            return (
                              <div key={sIdx} className="p-2.5 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-mono font-bold text-[11px] text-[#8a6521]">Sample S{sIdx + 1}</span>
                                  <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                                    isCellPass ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' : 'bg-rose-100 text-rose-800 border-rose-300'
                                  }`}>
                                    {isCellPass ? 'OK' : 'Exceeds'}
                                  </span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {(['L', 'a', 'b', 'deltaE'] as const).map(paramKey => (
                                    <div key={paramKey}>
                                      <label className="block text-[9.5px] text-[#777b86] font-semibold mb-0.5">
                                        {paramKey === 'deltaE' ? 'ΔE' : `${paramKey}*`}
                                      </label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={deltaSamples[paramKey][sIdx]}
                                        onChange={e => handleDeltaCellChange(paramKey, sIdx, e.target.value)}
                                        className={`w-full h-7.5 px-1.5 text-center rounded-[8px] border font-mono text-[11px] font-bold focus:outline-none ${
                                          paramKey === 'deltaE'
                                            ? isCellPass
                                              ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                                              : 'bg-rose-50 border-rose-300 text-rose-900'
                                            : 'bg-white border-[#dcdfe4] text-[#17191c] focus:border-[#c09748]'
                                        }`}
                                        required
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Tablet & Desktop (>= 640px): Clean Zero-Overflow Grid */}
                        <div className="hidden sm:block rounded-[14px] border border-[#ececec] overflow-hidden">
                          <table className="w-full table-fixed text-[11px] text-left">
                            <thead className="bg-[#f2f2f3] text-[#17191c] font-bold text-[10px] border-b border-[#ececec]">
                              <tr>
                                <th className="py-2 px-3 w-[22%]">Parameter</th>
                                <th className="py-2 px-2 text-center w-[13%] text-[#8a6521] bg-[#faf3e0]/80">Master</th>
                                {['S1', 'S2', 'S3', 'S4', 'S5'].map((s, idx) => (
                                  <th key={idx} className="py-2 px-1.5 text-center w-[13%]">{s}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#f2f2f3]">
                              {([
                                { key: 'L' as const, label: 'L* (Lightness)', masterVal: masterL },
                                { key: 'a' as const, label: 'a* (Red/Green)', masterVal: masterA },
                                { key: 'b' as const, label: 'b* (Yellow/Blue)', masterVal: masterB }
                              ]).map(row => (
                                <tr key={row.key} className="hover:bg-[#fafafb]">
                                  <td className="py-1.5 px-3 font-semibold text-[#17191c]">{row.label}</td>
                                  <td className="py-1.5 px-2 text-center font-mono font-bold text-[#8a6521] bg-[#faf7ed]/50">{row.masterVal}</td>
                                  {[0, 1, 2, 3, 4].map(sIdx => (
                                    <td key={sIdx} className="py-1.5 px-1.5">
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={deltaSamples[row.key][sIdx]}
                                        onChange={e => handleDeltaCellChange(row.key, sIdx, e.target.value)}
                                        className="w-full text-center px-1 py-1 rounded-[8px] bg-[#fafafb] border border-[#dcdfe4] text-xs font-mono font-bold text-[#17191c] focus:bg-white focus:border-[#c09748] focus:outline-none"
                                        required
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                              <tr className="bg-[#faf7ed]/60">
                                <td className="py-1.5 px-3 font-bold text-[#8a6521]">ΔE Value</td>
                                <td className="py-1.5 px-2 text-center font-mono font-bold text-[#8a6521] bg-[#faf3e0]/80">≤ {deltaToleranceLimit.toFixed(2)}</td>
                                {[0, 1, 2, 3, 4].map(sIdx => {
                                  const valNum = Number(deltaSamples.deltaE[sIdx]);
                                  const isCellPass = deltaSamples.deltaE[sIdx] !== '' && !isNaN(valNum) && valNum <= deltaToleranceLimit;
                                  return (
                                    <td key={sIdx} className="py-1.5 px-1.5">
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={deltaSamples.deltaE[sIdx]}
                                        onChange={e => handleDeltaCellChange('deltaE', sIdx, e.target.value)}
                                        className={`w-full text-center px-1 py-1 rounded-[8px] border text-xs font-mono font-bold focus:outline-none ${
                                          isCellPass
                                            ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                                            : 'bg-rose-50 border-rose-300 text-rose-900'
                                        }`}
                                        required
                                      />
                                    </td>
                                  );
                                })}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                      )}
                    </div>

                    {/* 2B-2. Mandatory Proof Photos for Software FPA */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                          <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                            Mandatory Visual Proof Photos <span className="text-rose-600">*</span>
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          hasSoftwareProofPhotos
                            ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}>
                          {hasSoftwareProofPhotos ? '2/2 Uploaded' : `${(tapeSamplePhotoUrl ? 1 : 0) + (productionPiecePhotoUrl ? 1 : 0)}/2 Required`}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Mandatory Upload 1: Tape Impression + Master Sample Photo */}
                        <div className={`rounded-[14px] border p-2.5 space-y-2 ${
                          tapeSamplePhotoUrl ? 'bg-[#faf7ed]/50 border-[#f4e5be]' : 'bg-[#fafafb] border-dashed border-[#c09748]/60'
                        }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#17191c]">
                              1. Tape Impression + Master Sample <span className="text-rose-600">*</span>
                            </span>
                            {tapeSamplePhotoUrl && (
                              <button
                                type="button"
                                onClick={() => setTapeSamplePhotoUrl('')}
                                className="text-[10.5px] text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            )}
                          </div>
                          {tapeSamplePhotoUrl ? (
                            <img
                              src={tapeSamplePhotoUrl}
                              alt="Tape Impression + Master Sample"
                              className="w-full h-28 object-cover rounded-[10px] border border-[#ececec]"
                            />
                          ) : (
                            <label className="flex flex-col items-center justify-center h-24 rounded-[10px] bg-white border border-[#ececec] hover:border-[#c09748] cursor-pointer transition p-2 text-center gap-1">
                              {uploadingPhotoSlot === 'tape' ? (
                                <>
                                  <Loader2 className="w-4 h-4 text-[#c09748] animate-spin" />
                                  <span className="text-[10.5px] font-semibold text-[#8a6521]">Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-4 h-4 text-[#c09748]" />
                                  <span className="text-[11px] font-semibold text-[#17191c]">Upload Tape + Master Photo</span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={e => handlePhotoUpload('tape', e)}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>

                        {/* Mandatory Upload 2: Production Piece(s) Photo */}
                        <div className={`rounded-[14px] border p-2.5 space-y-2 ${
                          productionPiecePhotoUrl ? 'bg-[#faf7ed]/50 border-[#f4e5be]' : 'bg-[#fafafb] border-dashed border-[#c09748]/60'
                        }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#17191c]">
                              2. Production Piece(s) Photo <span className="text-rose-600">*</span>
                            </span>
                            {productionPiecePhotoUrl && (
                              <button
                                type="button"
                                onClick={() => setProductionPiecePhotoUrl('')}
                                className="text-[10.5px] text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            )}
                          </div>
                          {productionPiecePhotoUrl ? (
                            <img
                              src={productionPiecePhotoUrl}
                              alt="Production Piece(s)"
                              className="w-full h-28 object-cover rounded-[10px] border border-[#ececec]"
                            />
                          ) : (
                            <label className="flex flex-col items-center justify-center h-24 rounded-[10px] bg-white border border-[#ececec] hover:border-[#c09748] cursor-pointer transition p-2 text-center gap-1">
                              {uploadingPhotoSlot === 'piece' ? (
                                <>
                                  <Loader2 className="w-4 h-4 text-[#c09748] animate-spin" />
                                  <span className="text-[10.5px] font-semibold text-[#8a6521]">Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <Camera className="w-4 h-4 text-[#c09748]" />
                                  <span className="text-[11px] font-semibold text-[#17191c]">Upload Production Piece Photo</span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={e => handlePhotoUpload('piece', e)}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 2C. Release Remarks & Department Sign-Off */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] divide-y divide-[#f2f2f3] overflow-hidden">
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                            Line Clearance &amp; Sign-Offs
                          </span>
                          <button
                            type="button"
                            onClick={() => setManagerQAApproval(prev => !prev)}
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border cursor-pointer transition ${
                              managerQAApproval
                                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                            }`}
                          >
                            QA Head Sign: {managerQAApproval ? 'Approved' : 'Pending'}
                          </button>
                        </div>

                        <input
                          type="text"
                          value={remarks}
                          onChange={e => setRemarks(e.target.value)}
                          placeholder={
                            isEligibleForApproval
                              ? 'Optional QA remarks (default: 5/5 OK, ASTM 5B 100%, ΔE compliant)...'
                              : 'Hold reason / corrective note likhein...'
                          }
                          className="w-full h-9 px-3 rounded-[12px] border border-[#ececec] bg-[#fafafb] text-xs text-[#17191c] placeholder:text-[#979799] focus:bg-white focus:border-[#c09748] focus:outline-none transition"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#777b86] mb-1">Acceptance Painter</label>
                            <input
                              type="text"
                              value={acceptancePainter}
                              onChange={e => setAcceptancePainter(e.target.value)}
                              className="w-full h-8.5 px-2.5 rounded-[10px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#777b86] mb-1">Production Incharge</label>
                            <input
                              type="text"
                              value={acceptanceProductionIncharge}
                              onChange={e => setAcceptanceProductionIncharge(e.target.value)}
                              className="w-full h-8.5 px-2.5 rounded-[10px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#777b86] mb-1">QA Engineer</label>
                            <input
                              type="text"
                              value={qcEngineer}
                              onChange={e => setQcEngineer(e.target.value)}
                              className="w-full h-8.5 px-2.5 rounded-[10px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                              required
                            />
                          </div>
                        </div>
                      </div>

                      {!isEligibleForApproval && (
                        <div className="px-3.5 py-2.5 bg-rose-50/60 flex items-center gap-2 text-[11px] text-rose-800">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>
                            Visual, 100% Adhesion, ya ΔE limit pass na hone par yeh report <strong>Hold</strong> status mein save hogi.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                  </>
                )}
              </div>

              {/* 3. STICKY 1-ROW POPUP FOOTER */}
              <div className="shrink-0 border-t border-[#ececec] bg-white px-4 sm:px-6 py-3 flex items-center justify-between gap-2.5">
                {submissionMode === 'PHOTO_UPLOAD' ? (
                  <>
                    <button
                      key="fpa-photo-cancel-btn"
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition active:scale-95"
                    >
                      Cancel
                    </button>
                    <button
                      key="fpa-photo-submit-btn"
                      type="submit"
                      disabled={uploadingPhotoSlot !== null || !manualReportPhotoUrl}
                      className={`px-5 py-2.5 rounded-full border text-xs font-semibold shadow-2xs transition flex items-center gap-1.5 ${
                        uploadingPhotoSlot !== null || !manualReportPhotoUrl
                          ? 'bg-[#f2f2f3] text-[#979799] border-[#ececec] cursor-not-allowed'
                          : manualDecision === 'Approved'
                          ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be] cursor-pointer active:scale-95'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200 cursor-pointer active:scale-95'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>{manualDecision === 'Approved' ? 'Approve & Release FPA' : 'Submit FPA as Hold'}</span>
                    </button>
                  </>
                ) : currentStep === 1 ? (
                  <>
                    <button
                      key="fpa-cancel-btn"
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition active:scale-95"
                    >
                      Cancel
                    </button>
                    <button
                      key="fpa-next-btn"
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setCurrentStep(2);
                      }}
                      className="px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                    >
                      <span>Next: Lab &amp; Sign-Off</span>
                      <ChevronRight className="w-4 h-4 text-[#c09748]" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      key="fpa-back-btn"
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition flex items-center gap-1.5 active:scale-95"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                    <button
                      key="fpa-submit-btn"
                      type="submit"
                      disabled={uploadingPhotoSlot !== null || !hasSoftwareProofPhotos}
                      className={`px-5 py-2.5 rounded-full border text-xs font-semibold shadow-2xs transition flex items-center gap-1.5 ${
                        uploadingPhotoSlot !== null || !hasSoftwareProofPhotos
                          ? 'bg-[#f2f2f3] text-[#979799] border-[#ececec] cursor-not-allowed'
                          : isEligibleForApproval
                          ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be] cursor-pointer active:scale-95'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200 cursor-pointer active:scale-95'
                      }`}
                    >
                      <Check className={`w-4 h-4 ${!hasSoftwareProofPhotos ? 'text-[#979799]' : isEligibleForApproval ? 'text-[#c09748]' : 'text-amber-700'}`} />
                      <span>{isEligibleForApproval ? 'Approve & Release FPA' : 'Submit FPA as Hold'}</span>
                    </button>
                  </>
                )}
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
