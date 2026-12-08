import React, { useState, useEffect, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { 
  JobCard, 
  IssuedMaterialItem, 
  JobCardProductionProgressLog,
  DefectCategory,
  CoatingProcessStage,
  PainterAssignment,
  PainterDailyMaterialAllocation,
  AssignmentProcessStage,
  JobCardOrderLineItem,
  resolveJobCardInwardParts
} from '../types/portalTypes';
import { 
  Trash2, 
  Save, 
  Printer, 
  Layers, 
  CheckCircle2, 
  Clock, 
  History, 
  TrendingUp, 
  AlertCircle,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Calendar,
  X,
  FileText,
  Download,
  Edit3,
  RotateCcw,
  ShieldCheck,
  Users
} from 'lucide-react';
import { ComboboxOption } from './CustomCombobox';
import { matchesPlant } from '../utils/portalAuth';
import { 
  downloadStandardJobCardPdf,
  downloadStandardProductionOfferingPdf
} from '../utils/pdfStandardHeader';
import { BalanceReturnModal } from './BalanceReturnModal';
import { ReassignPainterModal } from './ReassignPainterModal';
import { FPAModal } from './FPAModal';
import { IPQCModal } from './IPQCModal';
import { DailyAssignmentModal } from './DailyAssignmentModal';
import { JobCardOverviewTab } from './jobcard/JobCardOverviewTab';
import { JobCardPaintersTab } from './jobcard/JobCardPaintersTab';
import { JobCardQualityTab } from './jobcard/JobCardQualityTab';

interface JobCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: JobCard;
}

const DEFECT_LABELS: Record<DefectCategory, string> = {
  dust_nibs: 'Dust Nibs / Air Lint (D01)',
  paint_run: 'Paint Run / Sagging (D02)',
  orange_peel: 'Orange Peel / Texture (D03)',
  scratch: 'Scratch / Handling Scuff (D04)',
  undercoat_show: 'Undercoat Show / Low Film (D05)',
  shade_deviation: 'Shade / Color Mismatch (D06)',
  pinhole: 'Pinholes / Solvent Pop (D07)',
  none: 'No Specific Defect / Floor Scrap'
};

const DEFECT_PRESET_OPTIONS = [
  'Dust Nibs / Air Lint (D01)',
  'Paint Run / Sagging (D02)',
  'Orange Peel / Texture (D03)',
  'Scratch / Handling Scuff (D04)',
  'Undercoat Show / Low Film (D05)',
  'Shade / Color Mismatch (D06)',
  'Pinholes / Solvent Pop (D07)',
  'Edge Dry Spray / Thin Coat',
  'Water Spots / Rinse Marks',
  'Moulding Flash / Parting Line Burr',
  'Contamination / Substrate Spot'
];

const ISO_REWORK_ACTIONS = [
  '2000-Grit Wet Sanding + Re-Clear Coat',
  'De-nibbing & Machine Compound Buffing',
  'Spot Feather Sanding & Local Shade Touch-Up',
  'Chemical Strip & Complete Surface Re-Spray',
  'Oven Re-bake & Cure Cycle (65°C / 45m)',
  'Direct Machine Polish (Minor Surface Scuff)'
];

interface StageConfig {
  key: CoatingProcessStage;
  num: number;
  label: string;
  shortLabel: string;
  description: string;
  badge: string;
}

const getStagesForProcess = (processType?: string): StageConfig[] => {
  const p = (processType || '').toLowerCase();
  if (p.includes('hydrographic')) {
    return [
      {
        key: 'stage_1_primer',
        num: 1,
        label: 'Stage 1: Basecoat Ground Tone & Prep',
        shortLabel: 'Base Ground',
        description: 'Base color adhesion undercoat',
        badge: 'Ground Coat'
      },
      {
        key: 'stage_2_basecoat',
        num: 2,
        label: 'Stage 2: 3D PVA Immersion Dipping & Rinse',
        shortLabel: '3D Dipping',
        description: 'Water film transfer pattern & warm rinse',
        badge: 'Hydro Dipped'
      },
      {
        key: 'stage_3_topcoat',
        num: 3,
        label: 'Stage 3: 2K Clear Topcoat & Oven Bake',
        shortLabel: 'Clear & QC',
        description: 'Protective gloss lacquer & oven curing',
        badge: 'Clear Topcoat'
      }
    ];
  }
  if (p.includes('digital') || p.includes('uv')) {
    return [
      {
        key: 'stage_1_primer',
        num: 1,
        label: 'Stage 1: Antistatic Primer Wipe & Prep',
        shortLabel: 'Primer Wipe',
        description: 'Solvent wipe and adhesion promoter',
        badge: 'Pre-Treated'
      },
      {
        key: 'stage_2_basecoat',
        num: 2,
        label: 'Stage 2: 1440 DPI Direct UV Print Pass',
        shortLabel: 'UV Print',
        description: 'Flatbed piezoelectric multi-pass print',
        badge: 'UV Printed'
      },
      {
        key: 'stage_3_topcoat',
        num: 3,
        label: 'Stage 3: UV Hardened Clear Topcoat & QC',
        shortLabel: 'UV Clear',
        description: 'Instant LED UV clear curing & final QC',
        badge: 'Final Inspected'
      }
    ];
  }
  if (p.includes('mould') || p.includes('mold') || p.includes('injection')) {
    return [
      {
        key: 'stage_1_primer',
        num: 1,
        label: 'Stage 1: Injection Moulding Machine Cycle',
        shortLabel: 'Moulding',
        description: 'Tool clamping, polymer melt shot & chill',
        badge: 'Moulded'
      },
      {
        key: 'stage_2_basecoat',
        num: 2,
        label: 'Stage 2: Degating, Deflashing & Trimming',
        shortLabel: 'Deflash',
        description: 'Runner trimming, sink mark & flash inspection',
        badge: 'Deflashed'
      },
      {
        key: 'stage_3_topcoat',
        num: 3,
        label: 'Stage 3: Annealing & Dimensional Final QC',
        shortLabel: 'QC & Pack',
        description: 'Stress relief bake and micrometer clearance',
        badge: 'Approved Pcs'
      }
    ];
  }
  // Default: Liquid PU Spray Painting
  return [
    {
      key: 'stage_1_primer',
      num: 1,
      label: 'Stage 1: Pre-Treatment & Primer Undercoat',
      shortLabel: 'Primer Undercoat',
      description: 'Surface degrease, flame treat & adhesion primer',
      badge: 'Primer Coat'
    },
    {
      key: 'stage_2_basecoat',
      num: 2,
      label: 'Stage 2: Basecoat Colour Application',
      shortLabel: 'Basecoat Colour',
      description: 'Shade coat application & flash-off',
      badge: 'Colour Coat'
    },
    {
      key: 'stage_3_topcoat',
      num: 3,
      label: 'Stage 3: 2K PU Clear Lacquer & Oven Cure',
      shortLabel: 'Clear Topcoat',
      description: 'High-gloss/matt clear protection & 65°C bake',
      badge: 'Clear & QC'
    }
  ];
};

const STEP_TITLES = [
  '1. Master Order Details (Tier 1)',
  '2. Substrate & Overall SLA (Tier 1)',
  '3. Painter & Daily Material Allocation (Tier 2)',
  '4. Store Floor Demand Preview & Launch (Tier 3)'
];

export const JobCardModal: React.FC<JobCardModalProps> = ({ isOpen, onClose, initialData }) => {
  const { 
    getNextUniqueJobCardNo,
    addJobCard, 
    updateJobCard,
    addJobCardProgressLog,
    activePlant, 
    currentUser, 
    grnList, 
    jobCards, 
    painters, 
    paintingBooths,
    getPainterActiveJobCount,
    balanceReturnSlips,
    fpaRecords,
    ipqcRecords,
    painterAssignments,
    assignmentMaterialLogs,
    materialRequisitions,
    stockBatches,
    materialInwardLogs,
    paintMixing,
    openSuperAdminDeleteConfirm,
    createPainterAssignment,
    createPainterAssignmentsBatch,
    reassignPainterAssignment,
    requestAssignmentChemicals,
    addTargetToPainterAssignment,
    recordAssignmentStageOutput
  } = usePortalStore();

  const [viewMode, setViewMode] = useState<'PORTAL' | 'PRINT'>('PORTAL');
  const [showReturnModal, setShowReturnModal] = useState<boolean>(false);

  // Metadata
  const isExistingCard = Boolean(initialData?.jobCardNo && jobCards.some(j => j.jobCardNo === initialData.jobCardNo));
  const docNo = initialData?.docNo || 'Doc No: 001';
  const revNo = initialData?.revNo || 'Rev.No: 01';
  const revDate = initialData?.revDate || new Date().toISOString().split('T')[0];

  // Current Step in the Single-Point Wizard (1, 2, 3, or 4)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // =========================================================================
  // POINT 1: Party & Work Order Details
  // =========================================================================
  const [jobCardNo, setJobCardNo] = useState<string>(initialData?.jobCardNo || getNextUniqueJobCardNo());
  const [selectedGrnNo, setSelectedGrnNo] = useState<string>(initialData?.sourceGrnNo || (initialData as any)?.grnNo || '');
  const [customer, setCustomer] = useState<string>(initialData?.customer || '');
  const [wNo, setWNo] = useState<string>(initialData?.wNo || initialData?.woNo || '');
  const [processType, setProcessType] = useState<string>(
    initialData?.processType || 'Liquid PU Spray Painting'
  );
  // System auto-registers current issue date and time in the background
  const [issueDate] = useState<string>(initialData?.issueDate || new Date().toISOString().split('T')[0]);
  const [issueTime] = useState<string>(
    initialData?.issueTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  // =========================================================================
  // POINT 2: Substrate, Pieces & Colour
  // =========================================================================
  const [partCode, setPartCode] = useState<string>(initialData?.partCode || '');
  const [partDescription, setPartDescription] = useState<string>(
    initialData?.partDescription || ''
  );
  const [orderLineItems, setOrderLineItems] = useState<JobCardOrderLineItem[]>(() =>
    resolveJobCardInwardParts(initialData, grnList)
  );
  const [targetQty, setTargetQty] = useState<number>(initialData?.targetQty || 100);
  const [dailyTargetQty, setDailyTargetQty] = useState<number>(() => {
    if (initialData?.dailyTargetQty) return initialData.dailyTargetQty;
    const t = initialData?.targetQty || 100;
    return t > 1000 ? Math.min(2000, t) : t;
  });
  const [batchColor, setBatchColor] = useState<string>(initialData?.color || '');

  // =========================================================================
  // POINT 3: Painter, Booth & Strict Deadline
  // =========================================================================
  const [painterName, setPainterName] = useState<string>(
    initialData?.assignedPainterName || initialData?.painterName || painters[0]?.name || 'Ramesh Kumar (P1)'
  );
  const [assignedPainterId, setAssignedPainterId] = useState<string>(
    initialData?.assignedPainterId || painters[0]?.id || 'PAINTER-01'
  );
  const [dept, setDept] = useState<string>(initialData?.dept || 'Booth #1 (Continuous Conveyor Line)');
  
  // Strict Deadline Date & Time
  const defaultDeadlineDate = () => {
    if (initialData?.deadlineDate) return initialData.deadlineDate;
    if (initialData?.slaDeadline) return initialData.slaDeadline.split('T')[0];
    const d = new Date();
    d.setHours(d.getHours() + 4);
    return d.toISOString().split('T')[0];
  };

  const defaultDeadlineTime = () => {
    if (initialData?.deadlineTime) return initialData.deadlineTime;
    if (initialData?.slaDeadline) {
      const d = new Date(initialData.slaDeadline);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    const d = new Date();
    d.setHours(d.getHours() + 4);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const [deadlineDate, setDeadlineDate] = useState<string>(defaultDeadlineDate);
  const [deadlineTime, setDeadlineTime] = useState<string>(defaultDeadlineTime);
  const [slaHours, setSlaHours] = useState<number>(initialData?.slaHours || 4);

  // Tier-2 Shift Painter Line Allocations (Multi-Painter Daily Quotas + Daily Company Materials)
  const [initialPainterAllocs, setInitialPainterAllocs] = useState<Array<{
    id: string;
    painterId: string;
    painterName: string;
    boothNumber: string;
    processStage: AssignmentProcessStage;
    partCode?: string;
    partDescription?: string;
    colorShade?: string;
    dailyTargetQty: number;
    plannedMaterials: PainterDailyMaterialAllocation[];
  }>>([]);

  const handleAddPainterAlloc = () => {
    const nextIdx = initialPainterAllocs.length + 1;
    const fallbackPainter = painters[nextIdx - 1] || painters[0] || { id: `P-${nextIdx}`, name: `Painter ${nextIdx}` };
    const fallbackBooth = paintingBooths[nextIdx - 1] || paintingBooths[0] || { name: `Booth #${nextIdx}` };
    const totalAllocated = initialPainterAllocs.reduce((sum, a) => sum + (Number(a.dailyTargetQty) || 0), 0);
    const remaining = Math.max(0, targetQty - totalAllocated);
    const defaultQuota = remaining > 0 ? Math.min(remaining, 1000) : Math.min(targetQty || 100, 500);
    const defaultPart = orderLineItems[0] || (partCode || partDescription ? { partCode, partDescription } : undefined);
    const estPaintLtr = Math.max(0.5, Number((defaultQuota * 0.012).toFixed(2)));
    setInitialPainterAllocs(prev => [
      ...prev,
      {
        id: `alloc-${Date.now()}-${nextIdx}`,
        painterId: fallbackPainter.id,
        painterName: fallbackPainter.name,
        boothNumber: fallbackBooth.name,
        processStage: 'Full Coating System',
        partCode: defaultPart?.partCode || '',
        partDescription: defaultPart?.partDescription || '',
        colorShade: batchColor || '',
        dailyTargetQty: defaultQuota,
        plannedMaterials: [
          {
            materialName: batchColor ? `Basecoat 2K PU Paint (${batchColor})` : 'Basecoat 2K PU Paint',
            materialType: 'Base Paint',
            qty: estPaintLtr,
            uom: 'Litres',
            colour: batchColor || undefined
          }
        ]
      }
    ]);
  };

  const handleRemovePainterAlloc = (id: string) => {
    setInitialPainterAllocs(prev => prev.filter(a => a.id !== id));
  };

  const handleAddAllocMaterial = (allocId: string, preset?: PainterDailyMaterialAllocation) => {
    setInitialPainterAllocs(prev =>
      prev.map(a => {
        if (a.id !== allocId) return a;
        const estPaint = Math.max(0.5, Number(((a.dailyTargetQty || 100) * 0.012).toFixed(2)));
        return {
          ...a,
          plannedMaterials: [
            ...a.plannedMaterials,
            preset || {
              materialName: '',
              materialType: 'Base Paint',
              qty: estPaint,
              uom: 'Litres',
              colour: a.colorShade || batchColor || undefined
            }
          ]
        };
      })
    );
  };

  const handleAutoScaleAllocMaterials = (allocId: string) => {
    setInitialPainterAllocs(prev =>
      prev.map(a => {
        if (a.id !== allocId) return a;
        const q = Math.max(1, Number(a.dailyTargetQty) || 100);
        const paintLtr = Math.max(0.5, Number((q * 0.012).toFixed(2)));
        const hardenerLtr = Math.max(0.25, Number((paintLtr * 0.25).toFixed(2)));
        const thinnerLtr = Math.max(0.25, Number((paintLtr * 0.35).toFixed(2)));
        const shade = a.colorShade || batchColor || '';
        return {
          ...a,
          plannedMaterials: [
            {
              materialName: shade ? `Basecoat 2K PU Paint (${shade})` : 'Basecoat 2K PU Paint',
              materialType: 'Base Paint',
              qty: paintLtr,
              uom: 'Litres',
              colour: shade || undefined
            },
            {
              materialName: '2K PU Hardener',
              materialType: 'Hardener',
              qty: hardenerLtr,
              uom: 'Litres'
            },
            {
              materialName: 'PU Thinner 400 Solvent',
              materialType: 'Thinner',
              qty: thinnerLtr,
              uom: 'Litres'
            }
          ]
        };
      })
    );
  };

  const handleUpdateAllocMaterial = (
    allocId: string,
    matIdx: number,
    updates: Partial<PainterDailyMaterialAllocation>
  ) => {
    setInitialPainterAllocs(prev =>
      prev.map(a => {
        if (a.id !== allocId) return a;
        return {
          ...a,
          plannedMaterials: a.plannedMaterials.map((m, i) => (i === matIdx ? { ...m, ...updates } : m))
        };
      })
    );
  };

  const handleRemoveAllocMaterial = (allocId: string, matIdx: number) => {
    setInitialPainterAllocs(prev =>
      prev.map(a => {
        if (a.id !== allocId) return a;
        return {
          ...a,
          plannedMaterials: a.plannedMaterials.filter((_, i) => i !== matIdx)
        };
      })
    );
  };

  const handleUpdatePainterAlloc = (id: string, fieldOrUpdates: string | Record<string, any>, value?: any) => {
    setInitialPainterAllocs(prev => prev.map(a => {
      if (a.id !== id) return a;
      if (typeof fieldOrUpdates === 'object') {
        return { ...a, ...fieldOrUpdates };
      }
      if (fieldOrUpdates === 'painterName') {
        const matched = painters.find(p => p.name === value);
        return { ...a, painterName: value, painterId: matched?.id || `PAINTER-${Date.now()}` };
      }
      return { ...a, [fieldOrUpdates]: value };
    }));
  };

  const totalAllocatedShift = useMemo(() => {
    return initialPainterAllocs.reduce((sum, a) => sum + (Number(a.dailyTargetQty) || 0), 0);
  }, [initialPainterAllocs]);

  // =========================================================================
  // POINT 4: Company Issued Materials Table (Paints & Thinners)
  // =========================================================================
  // Helper to extract strictly company consumables (excluding party raw substrates)
  const sanitizeCompanyMaterials = (items?: IssuedMaterialItem[], targetSubstrateDesc?: string) => {
    if (!items || items.length === 0) return [];
    const partDescLower = (targetSubstrateDesc || '').toLowerCase().trim();
    return items.filter(item => {
      const uomLower = (item.uom || '').toLowerCase().trim();
      const descLower = (item.itemDescription || '').toLowerCase().trim();
      const isParty = 
        item.category === 'PARTY_MATERIAL' || 
        item.materialType === 'substrate' || 
        uomLower === 'pcs' || 
        uomLower === 'pieces' || 
        uomLower === 'nos' ||
        (partDescLower && descLower.includes(partDescLower)) ||
        (descLower.includes('substrate') && !descLower.includes('paint') && !descLower.includes('primer')) ||
        (descLower.includes('bezel') && !descLower.includes('paint') && !descLower.includes('primer'));
      return !isParty;
    });
  };

  const [issuedMaterials, setIssuedMaterials] = useState<IssuedMaterialItem[]>(() => {
    const rawList = initialData?.issuedMaterials;
    const sanitized = sanitizeCompanyMaterials(rawList, initialData?.partDescription);
    return sanitized;
  });

  // =========================================================================
  // LIVE PROCESS TRACKER & INCREMENTAL BATCH OUTPUT LOGGING
  // =========================================================================
  const [currentGoodQty, setCurrentGoodQty] = useState<number>(initialData?.goodQty || 0);
  const [currentReworkQty, setCurrentReworkQty] = useState<number>(initialData?.reworkQty || initialData?.reworkRecoveredQty || 0);
  const [currentRejectQty, setCurrentRejectQty] = useState<number>(initialData?.rejectQty || 0);
  const [liveProgressLogs, setLiveProgressLogs] = useState<JobCardProductionProgressLog[]>(initialData?.progressLogs || []);

  const [selectedStage, setSelectedStage] = useState<CoatingProcessStage>('stage_3_topcoat');
  const [appliedCoats, setAppliedCoats] = useState<{ primer: boolean; basecoat: boolean; topcoat: boolean }>({
    primer: true,
    basecoat: true,
    topcoat: true
  });
  const [showOutputLogger, setShowOutputLogger] = useState<boolean>(false);
  const [logPiecesSprayed, setLogPiecesSprayed] = useState<number>(100);
  const [logGoodPieces, setLogGoodPieces] = useState<number>(95);
  const [logReworkPieces, setLogReworkPieces] = useState<number>(3);
  const [logRejectPieces, setLogRejectPieces] = useState<number>(2);
  const [logDefectCategory, setLogDefectCategory] = useState<DefectCategory>('dust_nibs');
  const [logDefectReason, setLogDefectReason] = useState<string>('Dust Nibs / Air Lint (D01)');
  const [logReworkAction, setLogReworkAction] = useState<string>('2000-Grit Wet Sanding + Re-Clear Coat');
  const [logTimeInput, setLogTimeInput] = useState<string>(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const [logRemarksInput, setLogRemarksInput] = useState<string>('');

  // Step 2 Color dropdown state
  const [showColorDropdown, setShowColorDropdown] = useState<boolean>(false);

  // Dedicated Audit Trail Popup Modal state
  const [showAuditLogsModal, setShowAuditLogsModal] = useState<boolean>(false);

  // Dedicated Tab state for Existing Job Card ('EXECUTION' | 'PAINTER_ASSIGNMENTS' | 'QUALITY')
  const [existingCardTab, setExistingCardTab] = useState<'EXECUTION' | 'PAINTER_ASSIGNMENTS' | 'QUALITY'>('EXECUTION');

  // Selected Painter Filter inside Merged Tab 2 ('' before init -> auto-selects first painter; 'ALL' -> All Painters)
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');

  // Inline Chemical Issue & Usage Update states inside Merged Tab 2
  const [showIssueChemDrawer, setShowIssueChemDrawer] = useState<boolean>(false);
  const [chemName, setChemName] = useState<string>('Basecoat 2K PU Paint');
  const [chemType, setChemType] = useState<'Base Paint' | 'Topcoat' | 'Hardener' | 'Thinner' | 'Cleaning Solvent'>('Base Paint');
  const [chemBatch, setChemBatch] = useState<string>('');
  const [chemQty, setChemQty] = useState<number>(10);
  const [chemUom, setChemUom] = useState<'Litres' | 'Kg' | 'Pcs'>('Litres');

  // Party Material Add-On Target Drawer (strictly unlocked when daily target is finished)
  const [showAddTargetDrawer, setShowAddTargetDrawer] = useState<boolean>(false);
  const [addTargetExtraQty, setAddTargetExtraQty] = useState<number>(500);
  const [addTargetExtraChems, setAddTargetExtraChems] = useState<PainterDailyMaterialAllocation[]>([]);
  const [addTargetError, setAddTargetError] = useState<string | null>(null);

  // 3-Tier Daily Assignment Modal inside JobCardModal
  const [showDailyAssignModal, setShowDailyAssignModal] = useState<boolean>(false);
  const [reassigningAssignment, setReassigningAssignment] = useState<PainterAssignment | null>(null);

  // Quality Gates Modals State
  const [showFpaModal, setShowFpaModal] = useState<boolean>(false);
  const [showIpqcModal, setShowIpqcModal] = useState<boolean>(false);

  // Quality Records & Live Status for Current Job Card
  const activeFpaRecord = useMemo(() => {
    return fpaRecords.find(r => r.jobCardNo === jobCardNo);
  }, [fpaRecords, jobCardNo]);
  const isFpaApproved = activeFpaRecord?.overallResult === 'Approved';

  const activeIpqcRecords = useMemo(() => {
    return ipqcRecords.filter(r => r.jobCardNo === jobCardNo || (r.woNo && (r.woNo === wNo || r.workOrderNo === wNo)));
  }, [ipqcRecords, jobCardNo, wNo]);

  const currentJcForModals: JobCard = useMemo(() => {
    const liveJc = jobCards.find(j => j.jobCardNo === jobCardNo);
    if (liveJc) {
      return {
        ...liveJc,
        goodQty: Math.max(liveJc.goodQty || 0, currentGoodQty || 0)
      };
    }
    return initialData || ({
      id: jobCardNo,
      jobCardNo,
      docNo,
      revNo,
      revDate,
      customer,
      wNo,
      woNo: wNo,
      sourceGrnNo: selectedGrnNo,
      partName: partDescription,
      partDescription,
      partCode,
      rawPartCode: partCode,
      substrateMaterial: (initialData as any)?.substrateMaterial || 'ABS (Acrylonitrile Butadiene Styrene)',
      processType,
      color: batchColor,
      targetQty,
      goodQty: currentGoodQty,
      reworkQty: currentReworkQty,
      rejectQty: currentRejectQty,
      stage: currentStep,
      status: (initialData?.status || 'Open') as any,
      date: issueDate,
      issueDate,
      issueTime,
      deliveryDate: defaultDeadlineDate(),
      assignedPainterName: painterName,
      painterName,
      boothNo: dept.split('(')[0]?.trim() || 'Booth #1',
      orderLineItems: orderLineItems.length > 0 ? orderLineItems : undefined,
      plant: activePlant
    } as unknown as JobCard);
  }, [initialData, jobCards, jobCardNo, docNo, revNo, revDate, customer, wNo, selectedGrnNo, partDescription, partCode, orderLineItems, processType, batchColor, targetQty, currentGoodQty, currentReworkQty, currentRejectQty, currentStep, issueDate, issueTime, painterName, dept, activePlant]);

  const resolvedInwardParts = useMemo<JobCardOrderLineItem[]>(() => {
    const fromCard = resolveJobCardInwardParts(currentJcForModals, grnList);
    if (!isExistingCard && orderLineItems.length > 0) {
      return orderLineItems;
    }
    if (fromCard.length > 1) return fromCard;
    if (orderLineItems.length > 1) return orderLineItems;
    return fromCard;
  }, [currentJcForModals, grnList, isExistingCard, orderLineItems]);

  // =========================================================================
  // DAILY PRODUCTION TRACKING & CONSUMABLES USAGE STATE
  // =========================================================================
  const [selectedMatForUsage, setSelectedMatForUsage] = useState<IssuedMaterialItem | null>(null);
  const [usageConsumedInput, setUsageConsumedInput] = useState<number>(0);
  const [usageRemarkInput, setUsageRemarkInput] = useState<string>('');
  const [showUsageModal, setShowUsageModal] = useState<boolean>(false);
  const [isEditingDailyQuota, setIsEditingDailyQuota] = useState<boolean>(false);
  const [editDailyQuotaInput, setEditDailyQuotaInput] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Distinct Painter list associated with this Job Card
  const currentJcAssignments = useMemo(() => {
    return painterAssignments.filter(a => a.masterJobCardNo === jobCardNo || (a as any).masterJobCardId === jobCardNo);
  }, [painterAssignments, jobCardNo]);

  useEffect(() => {
    if (currentJcAssignments.length > 0 && !selectedAssignmentId) {
      setSelectedAssignmentId(currentJcAssignments[0].id);
    }
  }, [currentJcAssignments, selectedAssignmentId]);

  const activeTab2Assignment = useMemo(() => {
    if (selectedAssignmentId === 'ALL' || !selectedAssignmentId) return null;
    return currentJcAssignments.find(a => a.id === selectedAssignmentId || a.assignmentId === selectedAssignmentId) || null;
  }, [currentJcAssignments, selectedAssignmentId]);

  const uniquePainterGroups = useMemo(() => {
    const map = new Map<string, {
      painterKey: string;
      displayName: string;
      assignments: PainterAssignment[];
      hasActive: boolean;
    }>();

    currentJcAssignments.forEach(asg => {
      const displayName = (asg.painterName || 'Painter').split('(')[0].trim() || 'Painter';
      const painterKey = (asg.painterId && asg.painterId !== 'unknown'
        ? asg.painterId
        : displayName
      ).trim().toLowerCase();

      if (!map.has(painterKey)) {
        map.set(painterKey, {
          painterKey,
          displayName,
          assignments: [],
          hasActive: false
        });
      }
      const grp = map.get(painterKey)!;
      grp.assignments.push(asg);
      if (!asg.status.startsWith('Closed')) {
        grp.hasActive = true;
      }
    });

    return Array.from(map.values());
  }, [currentJcAssignments]);

  const selectedPainterGroup = useMemo(() => {
    if (!activeTab2Assignment) return null;
    return (
      uniquePainterGroups.find(grp =>
        grp.assignments.some(a => a.id === activeTab2Assignment.id || a.assignmentId === activeTab2Assignment.id)
      ) || null
    );
  }, [uniquePainterGroups, activeTab2Assignment]);

  const jcPainters = useMemo(() => {
    const set = new Set<string>();
    if (painterName && painterName.trim()) set.add(painterName.trim());
    currentJcAssignments.forEach(a => { if (a.painterName) set.add(a.painterName.trim()); });
    liveProgressLogs.forEach(l => { if (l.painterName) set.add(l.painterName.trim()); });
    return Array.from(set).filter(Boolean);
  }, [painterName, currentJcAssignments, liveProgressLogs]);

  // Previously used shades from system history + standard factory tones
  const historicalColors = useMemo(() => {
    const set = new Set<string>();
    const defaults = [
      'Piano High Gloss Black',
      'Monza Red Gloss',
      'Pearl Arctic White',
      'Satin Silver Metallic',
      'Matt Charcoal Grey',
      'Carbon Fiber 3D Dipping',
      'Deep Royal Navy Blue',
      'Champagne Gold Satin',
      'Gloss Alpine White',
      'Phantom Metallic Black'
    ];
    defaults.forEach(c => set.add(c));
    if (jobCards && jobCards.length > 0) {
      jobCards.forEach(j => {
        if (j.color && j.color.trim()) set.add(j.color.trim());
      });
    }
    return Array.from(set);
  }, [jobCards]);

  const filteredColors = useMemo(() => {
    if (!batchColor.trim()) return historicalColors;
    const q = batchColor.toLowerCase().trim();
    return historicalColors.filter(c => c.toLowerCase().includes(q));
  }, [batchColor, historicalColors]);

  // Dynamic Booth Options mapped strictly from Central Booth Fleet (filtered by plant)
  const boothOptions = useMemo<ComboboxOption[]>(() => {
    const targetPlant = activePlant !== 'ALL' ? activePlant : (initialData?.plant || 'Haridwar');
    const availableBooths = paintingBooths.filter(b => matchesPlant(b.plant, targetPlant));
    const list: ComboboxOption[] = availableBooths.map(b => {
      const isMaintenance = b.status === 'Under Maintenance';
      const isChangeover = b.status === 'Changeover';
      return {
        value: b.name,
        label: b.name,
        sublabel: `${b.type} • Cap: ${b.capacityPerShift?.toLocaleString('en-IN') || 1000} pcs/shift`,
        badge: isMaintenance ? '⚠️ Maintenance' : isChangeover ? '🔄 Changeover' : 'Active Line',
        badgeColor: isMaintenance 
          ? 'bg-amber-50 text-amber-800 border border-amber-200' 
          : isChangeover 
          ? 'bg-blue-50 text-blue-800 border border-blue-200' 
          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
      };
    });

    if (dept && !list.some(b => b.value === dept)) {
      list.unshift({
        value: dept,
        label: dept,
        sublabel: 'Assigned Shop Line',
        badge: 'Assigned Line',
        badgeColor: 'bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]'
      });
    }

    return list;
  }, [paintingBooths, dept, activePlant, initialData]);

  // Dynamic Painter Options mapped strictly from Central Painters Fleet (filtered by plant)
  const painterOptions = useMemo<ComboboxOption[]>(() => {
    const targetPlant = activePlant !== 'ALL' ? activePlant : (initialData?.plant || 'Haridwar');
    const availablePainters = painters.filter(p => matchesPlant(p.plant, targetPlant));
    const list: ComboboxOption[] = availablePainters.map(p => {
      const count = getPainterActiveJobCount ? getPainterActiveJobCount(p.name) : 0;
      const isCap = count >= 2;
      return {
        value: p.name,
        label: p.name,
        sublabel: `${p.boothNo || 'Dynamic Allocation'} • ${p.specialization || 'Coating Specialist'}`,
        badge: isCap 
          ? '⚠️ 2/2 Jobs Capped' 
          : `${count}/2 Active Jobs`,
        badgeColor: isCap 
          ? 'bg-rose-50 text-rose-700 border border-rose-200' 
          : count === 1 
          ? 'bg-amber-50 text-amber-700 border border-amber-200' 
          : 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        isCapped: isCap
      };
    });

    if (painterName && !list.some(p => p.value === painterName)) {
      list.unshift({
        value: painterName,
        label: painterName,
        sublabel: 'Assigned Floor Operator',
        badge: 'Assigned Operator',
        badgeColor: 'bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]'
      });
    }

    return list;
  }, [painters, getPainterActiveJobCount, painterName, activePlant, initialData]);

  // Available Store GRN lots (Customer accepted lots)
  const availableGrnLots = useMemo(() => {
    return grnList.filter(g => {
      const isAccepted = (g.iqcStatus === 'Accepted' || g.iqcStatus === 'Passed' || (!g.iqcStatus && g.grnNo)) && g.iqcStatus !== 'Pending' && g.iqcStatus !== 'Rejected';
      if (!isAccepted) return false;
      const isChemical = g.partCode?.startsWith('PNT') || g.partCode?.startsWith('CHEM') || g.description?.toLowerCase().includes('paint') || g.description?.toLowerCase().includes('thinner');
      return !isChemical;
    });
  }, [grnList]);

  // Selected GRN details with intelligent multi-priority lookup
  const selectedGrn = useMemo(() => {
    // 1. Explicitly selected GRN
    if (selectedGrnNo) {
      const match = grnList.find(g => g.grnNo === selectedGrnNo);
      if (match) return match;
    }
    // 2. Pre-filled source GRN from initialData
    if (initialData?.sourceGrnNo) {
      const match = grnList.find(g => g.grnNo === initialData.sourceGrnNo);
      if (match) return match;
    }
    // 3. Match by Delivery Challan No / Work Order No
    const challan = (wNo || initialData?.woNo || initialData?.wNo || '').trim().toLowerCase();
    if (challan) {
      const match = grnList.find(g => g.invoiceChallanNo && g.invoiceChallanNo.trim().toLowerCase() === challan);
      if (match) return match;
    }
    // 4. Match by Part Code & Customer Name
    const targetCustomer = (customer || initialData?.customer || '').trim().toLowerCase();
    const targetPart = (partCode || initialData?.partCode || '').trim().toLowerCase();
    if (targetCustomer && targetPart) {
      const match = availableGrnLots.find(g => 
        g.supplierCustomer?.trim().toLowerCase() === targetCustomer &&
        (g.partCode?.trim().toLowerCase() === targetPart || g.items?.some(it => it.partCode?.trim().toLowerCase() === targetPart))
      );
      if (match) return match;
    }
    // 5. Match by Part Code alone
    if (targetPart) {
      const match = availableGrnLots.find(g => 
        g.partCode?.trim().toLowerCase() === targetPart || g.items?.some(it => it.partCode?.trim().toLowerCase() === targetPart)
      );
      if (match) return match;
    }
    // 6. Match by Customer alone
    if (targetCustomer) {
      const match = availableGrnLots.find(g => g.supplierCustomer?.trim().toLowerCase() === targetCustomer);
      if (match) return match;
    }
    // 7. If no explicit selection or exact match, return null to allow clean manual input
    return null;
  }, [selectedGrnNo, initialData, grnList, availableGrnLots, wNo, customer, partCode]);

  // Sync selectedGrnNo state when selectedGrn is resolved
  useEffect(() => {
    if (selectedGrn?.grnNo && (!selectedGrnNo || selectedGrnNo !== selectedGrn.grnNo)) {
      if (!initialData?.jobCardNo) {
        setSelectedGrnNo(selectedGrn.grnNo);
      }
    } else if (!selectedGrn && !initialData?.sourceGrnNo) {
      setSelectedGrnNo('');
    }
  }, [selectedGrn, selectedGrnNo, initialData]);

  // Available balance in selected GRN lot
  const availableStoreBalance = useMemo(() => {
    if (!selectedGrn) {
      return initialData?.targetQty || 0;
    }
    const totalInward = Number(selectedGrn.actualReceivedQty) || Number(selectedGrn.invoicedQty) || Number(selectedGrn.totalQty) || 0;
    
    // Only deduct master / primary job cards to avoid double-counting child splits
    const inOtherCards = jobCards
      .filter(jc => {
        const isMaster = jc.jobCardType === 'master' || (!jc.jobCardType && !jc.parentJobCardId);
        if (!isMaster) return false;
        if (jc.jobCardNo === (initialData?.jobCardNo || jobCardNo)) return false;
        
        const matchesGrn = jc.sourceGrnNo && jc.sourceGrnNo === selectedGrn.grnNo;
        const matchesChallan = selectedGrn.invoiceChallanNo && (
          (jc.woNo && jc.woNo.trim().toLowerCase() === selectedGrn.invoiceChallanNo.trim().toLowerCase()) ||
          (jc.wNo && jc.wNo.trim().toLowerCase() === selectedGrn.invoiceChallanNo.trim().toLowerCase())
        );
        return matchesGrn || matchesChallan;
      })
      .reduce((sum, jc) => sum + (Number(jc.targetQty) || 0), 0);

    const balance = Math.max(0, totalInward - inOtherCards);
    
    // Safety check: if balance evaluates to 0 but this is a priority order or initialData with positive targetQty,
    // and the selected GRN customer does not match the card customer, use initialData.targetQty
    if (balance === 0 && initialData?.targetQty && !isExistingCard) {
      const cardCust = (customer || initialData.customer || '').trim().toLowerCase();
      const grnCust = (selectedGrn.supplierCustomer || '').trim().toLowerCase();
      if (cardCust && grnCust && !grnCust.includes(cardCust) && !cardCust.includes(grnCust)) {
        return initialData.targetQty;
      }
    }
    
    return balance;
  }, [selectedGrn, jobCards, initialData, jobCardNo, isExistingCard, customer]);

  // Additional Material Issue on Existing Job Card
  const [showAddMaterialDrawer, setShowAddMaterialDrawer] = useState<boolean>(false);
  const [newMatDesc, setNewMatDesc] = useState<string>('');
  const [newMatQty, setNewMatQty] = useState<number>(1);
  const [newMatUom, setNewMatUom] = useState<string>('Litres');
  const [newMatColour, setNewMatColour] = useState<string>('Clear');
  const [newMatRemark, setNewMatRemark] = useState<string>('');

  const handleAddAdditionalMaterial = () => {
    if (!newMatDesc.trim() || newMatQty <= 0) {
      alert('Please enter a valid material description and quantity.');
      return;
    }

    const newItem: IssuedMaterialItem = {
      id: `mat_${Date.now()}`,
      itemDescription: newMatDesc.trim(),
      qty: newMatQty,
      uom: newMatUom,
      category: 'COMPANY_CONSUMABLE',
      materialType: 'consumable',
      consumedQty: 0,
      floorBalanceQty: newMatQty,
      colour: newMatColour.trim() || 'Clear',
      remark: newMatRemark.trim() || 'Additional floor issue to painter'
    };

    const updatedMaterials = [...issuedMaterials, newItem];
    setIssuedMaterials(updatedMaterials);

    const now = new Date();
    const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    const matLogEntry: JobCardProductionProgressLog = {
      id: `LOG-MAT-${Date.now()}`,
      timestamp: now.toISOString(),
      dateLabel: dateFormatted,
      timeLabel: timeFormatted,
      actionType: 'MATERIAL_ISSUED',
      actionTitle: `Additional Chemical / Material Issued: ${newMatDesc.trim()}`,
      exactChanges: [
        `Issued Material: ${newMatDesc.trim()}`,
        `Quantity Issued: +${newMatQty} ${newMatUom}`,
        `Shade / Grade: ${newMatColour.trim() || 'Clear'}`,
        `Assigned Painter: ${painterName} (${dept.split('(')[0]?.trim() || 'Booth #1'})`,
        `Floor Purpose: ${newMatRemark.trim() || 'Shop floor replenishment'}`,
        `Total Materials on Job: ${updatedMaterials.length} Items`
      ],
      piecesCompleted: 0,
      cumulativeGoodQty: currentGoodQty,
      painterName: painterName,
      boothNo: dept.split('(')[0]?.trim() || 'Booth #1',
      recordedBy: currentUser.name || 'Vikram Patel',
      remarks: newMatRemark.trim() || undefined
    };

    const updatedLogs = [matLogEntry, ...liveProgressLogs];
    setLiveProgressLogs(updatedLogs);

    if (isExistingCard && initialData) {
      const updatedCard: JobCard = {
        ...initialData,
        issuedMaterials: updatedMaterials,
        progressLogs: updatedLogs
      };
      updateJobCard(updatedCard);
    }

    setNewMatDesc('');
    setNewMatQty(1);
    setNewMatRemark('');
    setShowAddMaterialDrawer(false);
  };

  const handleDownloadPdf = (painterOverride?: string, singleAsg?: PainterAssignment) => {
    const jcAsgs = painterAssignments.filter(
      a => a.masterJobCardNo === jobCardNo || a.masterJobCardId === jobCardNo
    );
    const liveOk = jcAsgs.reduce((s, a) => s + Number(a.actualCompletedQty || 0), 0);
    const liveRw = jcAsgs.reduce((s, a) => s + Number(a.rejectReworkQty || a.stageReworkQty || 0), 0);
    const liveRej = jcAsgs.reduce((s, a) => s + Number(a.scrapQty || 0), 0);
    const effOk = Math.max(currentGoodQty, liveOk);
    const effRw = Math.max(currentReworkQty, liveRw);
    const effRej = Math.max(currentRejectQty, liveRej);

    const currentCard: JobCard = {
      ...(initialData || {}),
      docNo,
      revNo,
      revDate,
      jobCardNo,
      woNo: wNo,
      wNo: wNo,
      sourceGrnNo: selectedGrn?.grnNo || selectedGrnNo,
      customer,
      partCode,
      partDescription,
      color: batchColor.trim() || 'Multi-Colour / Painter-Wise',
      targetQty,
      dailyTargetQty,
      dailyIssuedQty: dailyTargetQty,
      sprayedQty: effOk + effRw + effRej,
      goodQty: effOk,
      reworkQty: effRw,
      rejectQty: effRej,
      remainingQty: Math.max(0, targetQty - effOk - effRej),
      status: (effOk >= targetQty && targetQty > 0) ? 'Target Met' : (effOk > 0 ? 'In Process' : 'Open'),
      painterName,
      assignedPainterName: painterName,
      assignedPainterId,
      dept,
      processType,
      issueDate,
      issueTime,
      deadlineDate,
      deadlineTime,
      issuedMaterials,
      progressLogs: liveProgressLogs,
      plant: initialData?.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant),
      prodSupervisor: currentUser.name || 'Vikram Patel'
    };

    const resolvedFocusPainter =
      typeof painterOverride === 'string'
        ? painterOverride
        : selectedAssignmentId !== 'ALL' && activeTab2Assignment
          ? activeTab2Assignment.painterName
          : undefined;

    downloadStandardJobCardPdf(currentCard, {
      assignments: jcAsgs,
      materialLogs: assignmentMaterialLogs,
      requisitions: materialRequisitions,
      focusedPainterName: resolvedFocusPainter,
      focusedAssignment: singleAsg
    });
  };

  // Sync initialData when modal opens
  useEffect(() => {
    if (initialData && isOpen) {
      if (initialData.jobCardNo) setJobCardNo(initialData.jobCardNo);
      if (initialData.customer) setCustomer(initialData.customer);
      if (initialData.partCode) setPartCode(initialData.partCode);
      if (initialData.partDescription) setPartDescription(initialData.partDescription);
      setOrderLineItems(resolveJobCardInwardParts(initialData, grnList));
      if (initialData.targetQty) {
        setTargetQty(initialData.targetQty);
        setDailyTargetQty(initialData.dailyTargetQty || (initialData.targetQty > 1000 ? Math.min(2000, initialData.targetQty) : initialData.targetQty));
      }
      if (initialData.dailyTargetQty) setDailyTargetQty(initialData.dailyTargetQty);
      if (initialData.color) setBatchColor(initialData.color);
      if (initialData.woNo) setWNo(initialData.woNo);
      if (initialData.wNo) setWNo(initialData.wNo);
      if (initialData.sourceGrnNo) {
        setSelectedGrnNo(initialData.sourceGrnNo);
      } else if (initialData.woNo || initialData.wNo) {
        const challan = (initialData.woNo || initialData.wNo || '').trim().toLowerCase();
        const matchingGrn = grnList.find(g => g.invoiceChallanNo && g.invoiceChallanNo.trim().toLowerCase() === challan);
        if (matchingGrn) {
          setSelectedGrnNo(matchingGrn.grnNo);
        }
      }
      if (initialData.assignedPainterName) setPainterName(initialData.assignedPainterName);
      if (initialData.dept) setDept(initialData.dept);
      if (initialData.goodQty !== undefined) setCurrentGoodQty(initialData.goodQty);
      if (initialData.reworkQty !== undefined) setCurrentReworkQty(initialData.reworkQty);
      else if (initialData.reworkRecoveredQty !== undefined) setCurrentReworkQty(initialData.reworkRecoveredQty);
      if (initialData.rejectQty !== undefined) setCurrentRejectQty(initialData.rejectQty);
      const storeJc = jobCards.find(j => j.jobCardNo === initialData.jobCardNo);
      if (storeJc?.progressLogs) setLiveProgressLogs(storeJc.progressLogs);
      else if (initialData.progressLogs) setLiveProgressLogs(initialData.progressLogs);
      if (initialData.issuedMaterials && initialData.issuedMaterials.length > 0) {
        const sanitized = sanitizeCompanyMaterials(initialData.issuedMaterials, initialData.partDescription);
        if (sanitized.length > 0) {
          setIssuedMaterials(sanitized);
        }
      }
      if (initialData.deadlineDate) setDeadlineDate(initialData.deadlineDate);
      if (initialData.deadlineTime) setDeadlineTime(initialData.deadlineTime);
      if (!jobCards.some(j => j.jobCardNo === initialData.jobCardNo)) {
        setInitialPainterAllocs([]);
      }
    } else if (isOpen && !initialData) {
      setJobCardNo(getNextUniqueJobCardNo());
      setInitialPainterAllocs([]);
    }
  }, [initialData, isOpen, grnList]);

  // Helper to get stage totals for the currently selected Tab 2 painter assignment
  const getAssignmentStageSums = (asg: PainterAssignment, stageKey: CoatingProcessStage) => {
    const matchingLogs = liveProgressLogs.filter(
      l =>
        l.processStage === stageKey &&
        (l.assignmentId === asg.id ||
          l.assignmentId === asg.assignmentId ||
          (!l.assignmentId &&
            currentJcAssignments[0]?.id === asg.id &&
            l.painterName &&
            l.painterName.trim().toLowerCase() === asg.painterName.trim().toLowerCase()))
    );
    return {
      good: matchingLogs.reduce((s, l) => s + (l.goodPieces || l.piecesCompleted || 0), 0),
      rework: matchingLogs.reduce((s, l) => s + (l.reworkPieces || 0), 0),
      scrap: matchingLogs.reduce((s, l) => s + (l.scrapPieces || 0), 0)
    };
  };

  // Keep liveProgressLogs synced whenever Job Card store updates (e.g. Packing Rework bounce-back)
  useEffect(() => {
    if (!isOpen || !jobCardNo) return;
    const storeJc = jobCards.find(j => j.jobCardNo === jobCardNo);
    if (storeJc?.progressLogs) {
      setLiveProgressLogs(storeJc.progressLogs);
    }
  }, [jobCards, jobCardNo, isOpen]);

  // Live metrics for a painter assignment:
  // Combines EOD/stage logs + Packing Check bounce-back rework/rejection stored on asg
  const getAssignmentLiveMetrics = (asg: PainterAssignment) => {
    const s1 = getAssignmentStageSums(asg, 'stage_1_primer');
    const s2 = getAssignmentStageSums(asg, 'stage_2_basecoat');
    const s3 = getAssignmentStageSums(asg, 'stage_3_topcoat');
    const totalLogRework = s1.rework + s2.rework + s3.rework;
    const totalLogScrap = s1.scrap + s2.scrap + s3.scrap;
    const hasStageLogs =
      s1.good + s2.good + s3.good + totalLogRework + totalLogScrap > 0;

    // Include Rework/Scrap bounced back from Packing Check & Pack gate
    const packingReturnedRework = Math.max(0, (asg.rejectReworkQty || 0) - totalLogRework);
    const packingReturnedScrap = Math.max(0, (asg.scrapQty || 0) - totalLogScrap);

    const completedGood = hasStageLogs
      ? Math.max(0, s3.good - packingReturnedRework - packingReturnedScrap)
      : (asg.actualCompletedQty || 0);
    const rework = hasStageLogs
      ? totalLogRework + packingReturnedRework
      : (asg.rejectReworkQty || 0);
    const scrap = hasStageLogs
      ? totalLogScrap + packingReturnedScrap
      : (asg.scrapQty || 0);
    const pending = Math.max(0, (asg.dailyTargetQty || 0) - completedGood - scrap);
    const efficiency = (asg.dailyTargetQty || 0) > 0
      ? Math.min(100, Math.round((completedGood / asg.dailyTargetQty) * 100))
      : 0;

    return { completedGood, rework, scrap, pending, efficiency };
  };

  // Hidden Rework & Chemical Over-Consumption Audit Cross-Check (ISO 9001 Integrity)
  const getAssignmentReworkAnomaly = (asg: PainterAssignment) => {
    const metrics = getAssignmentLiveMetrics(asg);
    const addOnMrns = materialRequisitions.filter(
      r =>
        r.jobCardNo === jobCardNo &&
        (r.painterDemands || []).some(pd => pd.assignmentId === asg.id) &&
        (Boolean(r.productionRemarks?.includes('Add-On')) || Boolean(r.partDescription?.includes('Extra Chemical Add-On')))
    );
    const chemLogs = assignmentMaterialLogs.filter(
      l =>
        l.assignmentId === asg.assignmentId ||
        l.assignmentId === asg.id ||
        ((l.masterJobCardNo === jobCardNo || (l as any).masterJobCardId === jobCardNo) &&
          l.painterName === asg.painterName)
    );
    const hasHighWastage = chemLogs.some(l => l.highWastageFlag);
    const totalConsumedChem = chemLogs.reduce((s, l) => s + Number(l.netConsumedQty || l.issuedQty || 0), 0);
    const totalPlannedChem = (asg.plannedMaterials || []).reduce((s, m) => s + (Number(m.qty) || 0), 0);
    const loggedPieces = metrics.completedGood + metrics.scrap;
    const normPerPc =
      chemLogs.find(l => Number(l.standardNormPerPiece || 0) > 0)?.standardNormPerPiece ||
      (asg.dailyTargetQty > 0 && totalPlannedChem > 0 ? totalPlannedChem / asg.dailyTargetQty : 0.015);
    const actualPerPc = loggedPieces > 0 && totalConsumedChem > 0 ? totalConsumedChem / loggedPieces : 0;
    const overConsumedPct =
      normPerPc > 0 && actualPerPc > normPerPc * 1.15 ? Math.round(((actualPerPc / normPerPc) - 1) * 100) : 0;

    const reasons: string[] = [];
    if (addOnMrns.length > 0) {
      reasons.push(`${addOnMrns.length} Extra Add-On Chemical MRN(s)`);
    }
    if (overConsumedPct >= 15) {
      reasons.push(`+${overConsumedPct}% chemical used vs standard norm`);
    }
    if (hasHighWastage && reasons.length === 0) {
      reasons.push('High chemical wastage flagged on shift reconciliation');
    }

    const isFlagged =
      metrics.rework === 0 &&
      reasons.length > 0 &&
      (loggedPieces > 0 || addOnMrns.length > 0);

    return {
      isFlagged,
      reasons,
      addOnMrnCount: addOnMrns.length,
      overConsumedPct
    };
  };

  // Live Master Order totals aggregated directly from all painter shift assignments
  const liveStoreJc = useMemo(() => jobCards.find(j => j.jobCardNo === jobCardNo), [jobCards, jobCardNo]);
  const masterMetrics = useMemo(() => {
    if (currentJcAssignments.length > 0) {
      const agg = currentJcAssignments.reduce(
        (acc, asg) => {
          const m = getAssignmentLiveMetrics(asg);
          return {
            good: acc.good + m.completedGood,
            rework: acc.rework + m.rework,
            scrap: acc.scrap + m.scrap
          };
        },
        { good: 0, rework: 0, scrap: 0 }
      );
      const remaining = Math.max(0, targetQty - agg.good - agg.scrap);
      const totalProcessed = agg.good + agg.rework + agg.scrap;
      return {
        good: agg.good,
        rework: agg.rework,
        scrap: agg.scrap,
        remaining,
        progressPct: targetQty > 0 ? Math.min(100, Math.round((agg.good / targetQty) * 100)) : 0,
        reworkPct: totalProcessed > 0 ? ((agg.rework / totalProcessed) * 100).toFixed(1) : '0.0',
        scrapPct: totalProcessed > 0 ? ((agg.scrap / totalProcessed) * 100).toFixed(1) : '0.0'
      };
    }
    const good = Math.max(currentGoodQty, liveStoreJc?.goodQty || 0);
    const rework = Math.max(currentReworkQty, liveStoreJc?.reworkQty || 0);
    const scrap = Math.max(currentRejectQty, liveStoreJc?.rejectQty || 0);
    const remaining = Math.max(0, targetQty - good - scrap);
    const totalProcessed = good + rework + scrap;
    return {
      good,
      rework,
      scrap,
      remaining,
      progressPct: targetQty > 0 ? Math.min(100, Math.round((good / targetQty) * 100)) : 0,
      reworkPct: totalProcessed > 0 ? ((rework / totalProcessed) * 100).toFixed(1) : '0.0',
      scrapPct: totalProcessed > 0 ? ((scrap / totalProcessed) * 100).toFixed(1) : '0.0'
    };
  }, [currentJcAssignments, liveProgressLogs, targetQty, currentGoodQty, currentReworkQty, currentRejectQty, liveStoreJc]);

  // Remaining pieces calculation (used for legacy/PDF views too)
  const remainingQty = masterMetrics.remaining;
  const progressPercent = masterMetrics.progressPct;
  const totalAchievedPercent = masterMetrics.progressPct;
  const reworkPercent = masterMetrics.reworkPct;
  const scrapPercent = masterMetrics.scrapPct;
  const defectPercent = (masterMetrics.good + masterMetrics.rework + masterMetrics.scrap) > 0
    ? (((masterMetrics.rework + masterMetrics.scrap) / (masterMetrics.good + masterMetrics.rework + masterMetrics.scrap)) * 100).toFixed(1)
    : '0.0';

  // Multi-Stage Coating Process Configuration & Dynamic Counters
  const processStages = useMemo(() => getStagesForProcess(processType), [processType]);

  const stageCounts = useMemo(() => {
    const stage1Logs = liveProgressLogs.filter(l => l.processStage === 'stage_1_primer');
    const stage2Logs = liveProgressLogs.filter(l => l.processStage === 'stage_2_basecoat');
    const stage3Logs = liveProgressLogs.filter(l => l.processStage === 'stage_3_topcoat' || !l.processStage);

    // Stage 1: Primer / Ground Coat / Surface Prep
    const s1Sprayed = stage1Logs.reduce((sum, l) => sum + (l.piecesCompleted || 0), 0) || (initialData?.primerCompletedQty || 0);
    const s1Good = stage1Logs.length > 0
      ? stage1Logs.reduce((sum, l) => sum + (l.goodPieces ?? Math.max(0, (l.piecesCompleted || 0) - (l.reworkPieces || 0) - (l.scrapPieces || 0))), 0)
      : Math.max(0, (initialData?.primerCompletedQty || 0) - (initialData?.primerRejectQty || 0));
    const s1Scrap = stage1Logs.reduce((sum, l) => sum + (l.scrapPieces || 0), 0) || (initialData?.primerRejectQty || 0);
    const s1ReworkLogged = stage1Logs.reduce((sum, l) => sum + (l.reworkPieces || 0), 0);
    const s1Pending = Math.max(0, targetQty - s1Good - s1Scrap);
    const s1ActiveRework = Math.min(s1Pending, s1ReworkLogged);
    const s1Rejects = s1Scrap + s1ActiveRework;

    // Stage 2: Basecoat Colour / 3D Pattern / Print Pass
    const s1GoodCap = s1Good;
    const s2Sprayed = stage2Logs.reduce((sum, l) => sum + (l.piecesCompleted || 0), 0) || (initialData?.basecoatCompletedQty || 0);
    const s2Good = stage2Logs.length > 0
      ? stage2Logs.reduce((sum, l) => sum + (l.goodPieces ?? Math.max(0, (l.piecesCompleted || 0) - (l.reworkPieces || 0) - (l.scrapPieces || 0))), 0)
      : Math.max(0, (initialData?.basecoatCompletedQty || 0) - (initialData?.basecoatRejectQty || 0));
    const s2Scrap = stage2Logs.reduce((sum, l) => sum + (l.scrapPieces || 0), 0) || (initialData?.basecoatRejectQty || 0);
    const s2ReworkLogged = stage2Logs.reduce((sum, l) => sum + (l.reworkPieces || 0), 0);
    const s2Pending = Math.max(0, s1GoodCap - s2Good - s2Scrap);
    const s2ActiveRework = Math.min(s2Pending, s2ReworkLogged);
    const s2Rejects = s2Scrap + s2ActiveRework;

    // Stage 3: Topcoat Clear / Final Dimensional Inspection
    const s2GoodCap = s2Good;
    const s3Sprayed = stage3Logs.reduce((sum, l) => sum + (l.piecesCompleted || 0), 0) || (initialData?.topcoatCompletedQty || (initialData?.goodQty || 0) + (initialData?.rejectQty || 0));
    const s3Good = stage3Logs.length > 0 
      ? stage3Logs.reduce((sum, l) => sum + (l.goodPieces ?? Math.max(0, (l.piecesCompleted || 0) - (l.reworkPieces || 0) - (l.scrapPieces || 0))), 0)
      : (initialData?.goodQty ?? currentGoodQty);
    const s3Scrap = stage3Logs.reduce((sum, l) => sum + (l.scrapPieces || 0), 0) || (initialData?.topcoatRejectQty || currentRejectQty);
    const s3ReworkLogged = stage3Logs.reduce((sum, l) => sum + (l.reworkPieces || 0), 0);
    const s3Pending = Math.max(0, s2GoodCap - s3Good - s3Scrap);
    const s3ActiveRework = Math.min(s3Pending, s3ReworkLogged || (initialData?.reworkQty || currentReworkQty));
    const s3Rejects = s3Scrap + s3ActiveRework;

    return {
      stage1: { completed: s1Sprayed, good: s1Good, rework: s1ActiveRework, totalRework: s1ReworkLogged, scrap: s1Scrap, rejects: s1Rejects, pending: s1Pending },
      stage2: { completed: s2Sprayed, good: s2Good, rework: s2ActiveRework, totalRework: s2ReworkLogged, scrap: s2Scrap, rejects: s2Rejects, pending: s2Pending },
      stage3: { completed: s3Sprayed, good: s3Good, rework: s3ActiveRework, totalRework: s3ReworkLogged, scrap: s3Scrap, rejects: s3Rejects, pending: s3Pending }
    };
  }, [liveProgressLogs, initialData, targetQty, currentGoodQty, currentRejectQty, currentReworkQty]);

  // Strict sequential stage cap for an assignment:
  // - Stage 1 receives raw quota (dailyTargetQty - s1Good - s1Scrap)
  // - Stage 2 receives ONLY Stage 1 OK pieces (unless Stage 1 has 0 logs on a pure-Basecoat shift)
  // - Stage 3 receives ONLY Stage 2 OK pieces (unless Stages 1 & 2 have 0 logs on a pure-Topcoat shift)
  const getAssignmentStageMaxAllowed = (asg: PainterAssignment, stageKey: CoatingProcessStage): number => {
    const s1 = getAssignmentStageSums(asg, 'stage_1_primer');
    const s2 = getAssignmentStageSums(asg, 'stage_2_basecoat');
    const s3 = getAssignmentStageSums(asg, 'stage_3_topcoat');
    const s1HasLogs = s1.good + s1.rework + s1.scrap > 0;
    const s2HasLogs = s2.good + s2.rework + s2.scrap > 0;

    if (stageKey === 'stage_1_primer') {
      return Math.max(0, asg.dailyTargetQty - s1.good - s1.scrap);
    }
    if (stageKey === 'stage_2_basecoat') {
      if (s1HasLogs) {
        return Math.max(0, s1.good - s2.good - s2.scrap);
      }
      return asg.processStage === 'Basecoat' ? Math.max(0, asg.dailyTargetQty - s2.good - s2.scrap) : 0;
    }
    if (s2HasLogs) {
      return Math.max(0, s2.good - s3.good - s3.scrap);
    }
    // EOD Single-Entry Flow: allow logging remaining pending balance (including any Packing-returned Rework!)
    const live = getAssignmentLiveMetrics(asg);
    return Math.max(0, asg.dailyTargetQty - live.completedGood - live.scrap);
  };

  // EOD Single-Entry & Backward-Compatible Stage Cap:
  const currentStageMaxAllowed = useMemo(() => {
    if (activeTab2Assignment) {
      return getAssignmentStageMaxAllowed(activeTab2Assignment, selectedStage);
    }
    if (selectedStage === 'stage_1_primer') {
      return Math.max(0, targetQty - stageCounts.stage1.good - stageCounts.stage1.scrap);
    }
    if (selectedStage === 'stage_2_basecoat') {
      return Math.max(0, stageCounts.stage1.good - stageCounts.stage2.good - stageCounts.stage2.scrap);
    }
    if (stageCounts.stage2.good > 0) {
      return Math.max(0, stageCounts.stage2.good - stageCounts.stage3.good - stageCounts.stage3.scrap);
    }
    return Math.max(0, targetQty - stageCounts.stage3.good - stageCounts.stage3.scrap);
  }, [selectedStage, targetQty, stageCounts, activeTab2Assignment, liveProgressLogs]);

  // Stage-by-Stage Rejection Rates & Overall Job Rejection Rate
  const stage1RejRate = stageCounts.stage1.completed > 0 
    ? ((stageCounts.stage1.rejects / stageCounts.stage1.completed) * 100).toFixed(1) 
    : '0.0';
  const stage2RejRate = stageCounts.stage2.completed > 0 
    ? ((stageCounts.stage2.rejects / stageCounts.stage2.completed) * 100).toFixed(1) 
    : '0.0';
  const stage3RejRate = stageCounts.stage3.completed > 0 
    ? ((stageCounts.stage3.rejects / stageCounts.stage3.completed) * 100).toFixed(1) 
    : '0.0';

  const totalRejectionsAllStages = stageCounts.stage1.rejects + stageCounts.stage2.rejects + stageCounts.stage3.rejects;
  const overallJobRejRate = targetQty > 0 
    ? ((totalRejectionsAllStages / targetQty) * 100).toFixed(1) 
    : '0.0';

  const activeStageConfig = useMemo(() => {
    return processStages.find(s => s.key === selectedStage) || processStages[2] || processStages[0];
  }, [processStages, selectedStage]);

  const handleSelectStage = (stageKey: CoatingProcessStage) => {
    setSelectedStage(stageKey);
    let maxForStage = 0;
    if (activeTab2Assignment) {
      maxForStage = getAssignmentStageMaxAllowed(activeTab2Assignment, stageKey);
    } else if (stageKey === 'stage_1_primer') {
      maxForStage = Math.max(0, targetQty - stageCounts.stage1.good - stageCounts.stage1.scrap);
    } else if (stageKey === 'stage_2_basecoat') {
      maxForStage = Math.max(0, stageCounts.stage1.good - stageCounts.stage2.good - stageCounts.stage2.scrap);
    } else if (stageCounts.stage2.good > 0) {
      maxForStage = Math.max(0, stageCounts.stage2.good - stageCounts.stage3.good - stageCounts.stage3.scrap);
    } else {
      maxForStage = Math.max(0, targetQty - stageCounts.stage3.good - stageCounts.stage3.scrap);
    }
    // For EOD Final Output, pre-fill the complete remaining shift balance so supervisor/QA saves in 1 click
    const defaultSprayed = stageKey === 'stage_3_topcoat' ? Math.max(0, maxForStage) : Math.min(100, Math.max(0, maxForStage));
    setLogPiecesSprayed(defaultSprayed);
    setLogGoodPieces(defaultSprayed);
    setLogReworkPieces(0);
    setLogRejectPieces(0);
  };

  // Strict Deadline Date & Time Calculator
  const deadlineTimestamp = useMemo(() => {
    try {
      let year = new Date().getFullYear();
      let month = new Date().getMonth() + 1;
      let day = new Date().getDate();

      if (deadlineDate && deadlineDate.includes('-')) {
        const parts = deadlineDate.split('-').map(Number);
        if (parts[0] > 1000) {
          // YYYY-MM-DD
          year = parts[0];
          month = parts[1];
          day = parts[2];
        } else if (parts[2] > 1000) {
          // DD-MM-YYYY
          day = parts[0];
          month = parts[1];
          year = parts[2];
        }
      }
      
      const d = new Date(year, (month || 1) - 1, day || 1);
      if (deadlineTime) {
        const parts = deadlineTime.replace(/[^\d:]/g, '').split(':');
        if (parts.length >= 2) {
          let h = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10);
          if (deadlineTime.toLowerCase().includes('pm') && h < 12) h += 12;
          if (deadlineTime.toLowerCase().includes('am') && h === 12) h = 0;
          d.setHours(h, m, 0, 0);
        }
      }
      return d;
    } catch {
      return new Date(Date.now() + 4 * 3600000);
    }
  }, [deadlineDate, deadlineTime]);

  const deadlineStatus = useMemo(() => {
    const now = new Date();
    const diffMs = deadlineTimestamp.getTime() - now.getTime();
    const isCompleted = remainingQty === 0;

    if (isCompleted) {
      return {
        label: 'Target Completed',
        badgeColor: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]',
        detail: 'Sabhi pieces successfully spray & verify ho chuke hain'
      };
    }

    if (diffMs < 0) {
      const overdueMins = Math.abs(Math.round(diffMs / 60000));
      const hours = Math.floor(overdueMins / 60);
      const mins = overdueMins % 60;
      return {
        label: '⚠️ Deadline Breached / Delayed',
        badgeColor: 'bg-rose-50 text-rose-800 border-rose-200 animate-pulse',
        detail: `Overdue by ${hours > 0 ? `${hours}h ` : ''}${mins}m`
      };
    }

    const remainingMins = Math.round(diffMs / 60000);
    const hours = Math.floor(remainingMins / 60);
    const mins = remainingMins % 60;

    if (hours < 2) {
      return {
        label: '⚡ Urgent - Shift Ending Soon',
        badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
        detail: `${hours > 0 ? `${hours}h ` : ''}${mins}m remaining to finish`
      };
    }

    return {
      label: 'On Schedule',
      badgeColor: 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]',
      detail: `${hours}h ${mins}m left to finish target`
    };
  }, [deadlineTimestamp, remainingQty]);

  const handleApplyPresetDeadline = (presetHours: number) => {
    setSlaHours(presetHours);
    const target = new Date(Date.now() + presetHours * 3600000);
    setDeadlineDate(target.toISOString().split('T')[0]);
    setDeadlineTime(target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  // Only Company Consumables (Paints, Thinners, Hardeners, Clear Lacquers) — never fabricate fake items
  const companyMaterials = useMemo(() => {
    return sanitizeCompanyMaterials(issuedMaterials, initialData?.partDescription || partDescription);
  }, [issuedMaterials, initialData, partDescription]);

  // Handle Update Material Usage on Floor
  const handleOpenUpdateUsage = (mat: IssuedMaterialItem) => {
    setSelectedMatForUsage(mat);
    setUsageConsumedInput(mat.consumedQty !== undefined ? mat.consumedQty : 0);
    setUsageRemarkInput(mat.remark || '');
    setShowUsageModal(true);
  };

  const handleSaveDailyQuota = () => {
    const val = Math.max(1, Math.min(targetQty, Number(editDailyQuotaInput) || 1));
    setDailyTargetQty(val);
    setIsEditingDailyQuota(false);

    if (initialData?.jobCardNo) {
      updateJobCard({
        ...initialData,
        dailyTargetQty: val,
        dailyIssuedQty: val
      });
    }

    setToastMessage(`✓ Daily production quota updated to ${val.toLocaleString('en-IN')} Pcs/Day`);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSaveMaterialUsage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMatForUsage) return;
    const newConsumed = Math.max(0, Number(usageConsumedInput));
    const exists = issuedMaterials.some(m => m.id === selectedMatForUsage.id || m.itemDescription === selectedMatForUsage.itemDescription);
    let updated: IssuedMaterialItem[];
    if (exists) {
      updated = issuedMaterials.map(m => {
        if (m.id === selectedMatForUsage.id || m.itemDescription === selectedMatForUsage.itemDescription) {
          return {
            ...m,
            consumedQty: newConsumed,
            floorBalanceQty: Math.max(0, Number((m.qty - newConsumed).toFixed(2))),
            remark: usageRemarkInput || m.remark
          };
        }
        return m;
      });
    } else {
      updated = [
        ...issuedMaterials,
        {
          ...selectedMatForUsage,
          consumedQty: newConsumed,
          floorBalanceQty: Math.max(0, Number((selectedMatForUsage.qty - newConsumed).toFixed(2))),
          remark: usageRemarkInput || selectedMatForUsage.remark
        }
      ];
    }

    setIssuedMaterials(updated);

    if (initialData?.jobCardNo) {
      updateJobCard({
        ...initialData,
        issuedMaterials: updated
      });
    }

    setToastMessage(`✓ Material usage updated: ${selectedMatForUsage.itemDescription} (${newConsumed} ${selectedMatForUsage.uom} used on floor)`);
    setTimeout(() => setToastMessage(null), 4000);
    setShowUsageModal(false);
    setSelectedMatForUsage(null);
  };

  const handleRecalculateMaterials = (newTarget: number) => {
    const estPaintLitres = Math.max(1, Math.ceil((newTarget / 500) * 8));
    setIssuedMaterials([
      {
        id: '1',
        itemDescription: `${batchColor} 2K PU Basecoat Paint (PPG)`,
        qty: estPaintLitres,
        colour: batchColor,
        uom: 'Litres',
        remark: 'Mix ratio 4:1:1'
      },
      {
        id: '2',
        itemDescription: 'PU Thinner 400 Solvent',
        qty: Math.max(1, Math.ceil(estPaintLitres * 0.4)),
        colour: 'Clear',
        uom: 'Litres',
        remark: 'Viscosity control solvent'
      },
      {
        id: '3',
        itemDescription: '2K Scratch-Resistant Hardener',
        qty: Math.max(1, Math.ceil(estPaintLitres * 0.25)),
        colour: 'Clear',
        uom: 'Litres',
        remark: 'Reaction curing agent'
      },
      {
        id: '4',
        itemDescription: '2K Clear Lacquer Topcoat',
        qty: Math.max(1, Math.ceil(newTarget / 200)),
        colour: 'Clear Gloss',
        uom: 'Litres',
        remark: 'Final protective gloss'
      }
    ]);
  };

      {/* Incremental Batch Output Logging (Stage-Aware) */}
  const handleSprayedPiecesChange = (val: number) => {
    if (isNaN(val)) val = 0;
    const sprayed = Math.min(currentStageMaxAllowed, Math.max(0, val));
    setLogPiecesSprayed(sprayed);
    const nonGood = logReworkPieces + logRejectPieces;
    setLogGoodPieces(Math.max(0, sprayed - nonGood));
  };

  const handleGoodPiecesChange = (val: number) => {
    if (isNaN(val)) val = 0;
    const maxAllowed = logPiecesSprayed;
    const good = Math.min(maxAllowed, Math.max(0, val));
    setLogGoodPieces(good);
    const remainingDefects = Math.max(0, logPiecesSprayed - good);
    setLogReworkPieces(remainingDefects);
    setLogRejectPieces(0);
  };

  const handleReworkPiecesChange = (val: number) => {
    if (isNaN(val)) val = 0;
    const rw = Math.max(0, val);
    const maxRw = Math.max(0, logPiecesSprayed - logRejectPieces);
    const finalRw = Math.min(maxRw, rw);
    setLogReworkPieces(finalRw);
    setLogGoodPieces(Math.max(0, logPiecesSprayed - finalRw - logRejectPieces));
  };

  const handleRejectPiecesChange = (val: number) => {
    if (isNaN(val)) val = 0;
    const rej = Math.max(0, val);
    const maxRej = Math.max(0, logPiecesSprayed - logReworkPieces);
    const finalRej = Math.min(maxRej, rej);
    setLogRejectPieces(finalRej);
    setLogGoodPieces(Math.max(0, logPiecesSprayed - logReworkPieces - finalRej));
  };

  const handleSaveOutputBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.role === 'OPERATOR') return;
    if (logPiecesSprayed <= 0 || logPiecesSprayed > currentStageMaxAllowed) return;

    const now = new Date();
    const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeFormatted = logTimeInput || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    const isFinalStage = selectedStage === 'stage_3_topcoat';
    const coatTags = [
      appliedCoats.primer ? 'Primer' : null,
      appliedCoats.basecoat ? 'Basecoat' : null,
      appliedCoats.topcoat ? 'Topcoat' : null
    ].filter(Boolean) as string[];
    const coatSummary = coatTags.length > 0 ? `${coatTags.length}-Coat (${coatTags.join(' + ')})` : activeStageConfig.shortLabel;
    const newGoodTotal = isFinalStage ? (currentGoodQty + logGoodPieces) : currentGoodQty;
    const newRejectTotal = currentRejectQty + logRejectPieces;
    const newReworkTotal = isFinalStage
      ? Math.max(0, currentReworkQty + logReworkPieces - (logGoodPieces > 0 && currentReworkQty > 0 ? Math.min(currentReworkQty, logGoodPieces) : 0))
      : currentReworkQty;

    const matchedCategory = (Object.keys(DEFECT_LABELS) as DefectCategory[]).find(
      cat => DEFECT_LABELS[cat].toLowerCase() === logDefectReason.trim().toLowerCase()
    ) || (logDefectReason.toLowerCase().includes('run') ? 'paint_run'
      : logDefectReason.toLowerCase().includes('peel') ? 'orange_peel'
      : logDefectReason.toLowerCase().includes('scratch') ? 'scratch'
      : logDefectReason.toLowerCase().includes('undercoat') ? 'undercoat_show'
      : logDefectReason.toLowerCase().includes('shade') || logDefectReason.toLowerCase().includes('color') ? 'shade_deviation'
      : logDefectReason.toLowerCase().includes('pinhole') ? 'pinhole'
      : 'dust_nibs');

    const targetAssignment = activeTab2Assignment;
    const resolvedPainterName = targetAssignment ? targetAssignment.painterName : painterName;
    const resolvedBoothNo = targetAssignment
      ? (targetAssignment.boothNumber || (targetAssignment as any).boothNo || 'Booth #1')
      : (dept.split('(')[0]?.trim() || 'Booth #1');
    const qaVerifierLabel = `${currentUser.name || 'QA / Supervisor'} (${currentUser.roleTitle || currentUser.role || 'QA'})`;

    const newLogEntry: JobCardProductionProgressLog = {
      id: `LOG-${Date.now()}`,
      timestamp: now.toISOString(),
      timeLabel: timeFormatted,
      dateLabel: dateFormatted,
      actionType: 'BATCH_OUTPUT',
      actionTitle: isFinalStage
        ? `EOD Final Output [${coatSummary}]: ${logPiecesSprayed} Pcs (${logGoodPieces} OK, ${logReworkPieces} Rework, ${logRejectPieces} Scrap)`
        : `${activeStageConfig.shortLabel}: Batch of ${logPiecesSprayed} Pcs Processed`,
      piecesCompleted: logPiecesSprayed,
      goodPieces: logGoodPieces,
      cumulativeGoodQty: newGoodTotal,
      reworkPieces: logReworkPieces,
      scrapPieces: logRejectPieces,
      defectCategory: (logReworkPieces > 0 || logRejectPieces > 0) ? matchedCategory : 'none',
      defectReason: (logReworkPieces > 0 || logRejectPieces > 0) ? logDefectReason.trim() : undefined,
      reworkAction: logReworkPieces > 0 ? logReworkAction.trim() : undefined,
      qaVerified: true,
      qaVerifiedBy: qaVerifierLabel,
      processStage: selectedStage,
      stageName: isFinalStage ? coatSummary : activeStageConfig.label,
      assignmentId: targetAssignment?.id,
      painterName: resolvedPainterName,
      boothNo: resolvedBoothNo,
      recordedBy: currentUser.name || 'Vikram Patel',
      remarks: logRemarksInput.trim() || undefined
    };

    setLiveProgressLogs(prev => [newLogEntry, ...prev]);
    if (isFinalStage) {
      setCurrentGoodQty(newGoodTotal);
    }
    setCurrentReworkQty(newReworkTotal);
    setCurrentRejectQty(newRejectTotal);

    if (initialData?.jobCardNo) {
      addJobCardProgressLog(initialData.jobCardNo, {
        timeLabel: newLogEntry.timeLabel,
        dateLabel: newLogEntry.dateLabel,
        actionType: 'BATCH_OUTPUT',
        actionTitle: newLogEntry.actionTitle,
        exactChanges: newLogEntry.exactChanges,
        piecesCompleted: logPiecesSprayed,
        goodPieces: logGoodPieces,
        cumulativeGoodQty: newGoodTotal,
        reworkPieces: logReworkPieces,
        scrapPieces: logRejectPieces,
        defectCategory: newLogEntry.defectCategory,
        defectReason: newLogEntry.defectReason,
        reworkAction: newLogEntry.reworkAction,
        qaVerified: true,
        qaVerifiedBy: newLogEntry.qaVerifiedBy,
        processStage: selectedStage,
        stageName: activeStageConfig.label,
        assignmentId: targetAssignment?.id,
        painterName: newLogEntry.painterName,
        boothNo: newLogEntry.boothNo,
        recordedBy: newLogEntry.recordedBy,
        remarks: newLogEntry.remarks
      });
    }

    if (targetAssignment) {
      recordAssignmentStageOutput(
        targetAssignment.id,
        selectedStage,
        logGoodPieces,
        logReworkPieces,
        logRejectPieces
      );
    }

    setShowOutputLogger(false);
    setLogRemarksInput('');
    const nextMax = targetAssignment
      ? Math.max(0, currentStageMaxAllowed - logGoodPieces - logRejectPieces)
      : isFinalStage
        ? Math.max(0, targetQty - newGoodTotal - newRejectTotal)
        : Math.max(0, currentStageMaxAllowed - logGoodPieces);
    const defaultNext = Math.min(100, Math.max(1, nextMax));
    setLogPiecesSprayed(defaultNext);
    setLogGoodPieces(defaultNext);
    setLogReworkPieces(0);
    setLogRejectPieces(0);
  };

  // Step Validation & Navigation
  const validateCurrentStep = (step: number): boolean => {
    if (step === 1) {
      if (!customer.trim()) {
        alert('Please specify the Customer name.');
        return false;
      }
      if (!wNo.trim()) {
        alert('Please specify the Challan / Work Order Ref.');
        return false;
      }
      // Strict check: if no GRN exists in store inventory, alert the user
      if (availableGrnLots.length === 0 && !selectedGrn && !isExistingCard) {
        const proceedStandalone = window.confirm(
          '⚠️ Notice: Store Inward (GRN) me koi physical inward recorded nahi hai. Kya aap bina Store GRN ke Direct Job Card create karna chahte hain?'
        );
        if (!proceedStandalone) return false;
      }
      return true;
    }
    if (step === 2) {
      if (targetQty <= 0) {
        alert('Please allocate at least 1 piece for this job card.');
        return false;
      }
      if (availableStoreBalance > 0 && targetQty > availableStoreBalance) {
        alert(`Allocated quantity (${targetQty}) cannot exceed available Store Inward balance (${availableStoreBalance} Pcs).`);
        return false;
      }
      return true;
    }
    if (step === 3) {
      if (totalAllocatedShift > targetQty) {
        alert(`Total shift allocated quota (${totalAllocatedShift.toLocaleString('en-IN')} Pcs) cannot exceed Master PO Target (${targetQty.toLocaleString('en-IN')} Pcs).`);
        return false;
      }
      for (const alloc of initialPainterAllocs) {
        if (!alloc.painterName.trim()) {
          alert('Please select a painter name for all allocation rows.');
          return false;
        }
        if (alloc.dailyTargetQty <= 0) {
          alert('Daily Customer Material quota must be greater than zero for all allocated painters.');
          return false;
        }
        const validDailyChems = (alloc.plannedMaterials || []).filter(m => m.materialName.trim() && Number(m.qty) > 0);
        if (validDailyChems.length === 0) {
          alert(`Please specify at least one Daily Vendor Material (Paint / Thinner / Hardener) for ${alloc.painterName}.`);
          return false;
        }
      }
      return true;
    }
    return true;
  };

  const handleNextStep = () => {
    if (validateCurrentStep(currentStep)) {
      setCurrentStep(prev => Math.min(4, prev + 1));
    }
  };

  const handlePrevStep = () => {
    setCurrentStep(prev => Math.max(1, prev - 1));
  };

  // Final Launch Handler
  const handleLaunchJobCard = () => {
    if (!validateCurrentStep(1) || !validateCurrentStep(2) || !validateCurrentStep(3)) return;

    let logsToSave = [...liveProgressLogs];
    const now = new Date();
    const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    if (!isExistingCard) {
      const creationLog: JobCardProductionProgressLog = {
        id: `LOG-CREATE-${Date.now()}`,
        timestamp: now.toISOString(),
        dateLabel: dateFormatted,
        timeLabel: timeFormatted,
        actionType: 'JOB_CREATED',
        actionTitle: `Job Card Initialized & Released to Shop Floor (${jobCardNo})`,
        exactChanges: [
          `Job Card Number: ${jobCardNo}`,
          `Customer: ${customer}`,
          `Work Order / Challan: ${wNo}`,
          `Part Specification: ${partCode} - ${partDescription}`,
          `Target Pieces Allocated: ${targetQty.toLocaleString('en-IN')} Pieces`,
          `Target Finish Shade: ${batchColor}`,
          `Assigned Floor Painter: ${painterName} (${dept.split('(')[0]?.trim() || 'Booth #1'})`,
          `Finish Deadline: ${deadlineDate} • ${deadlineTime}`,
          `Initial Company Issued Materials: ${issuedMaterials.length} Items`,
          `Production Plant: ${activePlant}`
        ],
        piecesCompleted: 0,
        cumulativeGoodQty: 0,
        painterName: painterName,
        boothNo: dept.split('(')[0]?.trim() || 'Booth #1',
        recordedBy: currentUser.name || 'Vikram Patel',
        remarks: 'New Job Card initialized and released for shop floor coating'
      };
      logsToSave = [creationLog, ...logsToSave];
    } else if (initialData) {
      const detailChanges: string[] = [];
      if (initialData.assignedPainterName && initialData.assignedPainterName !== painterName) {
        detailChanges.push(`Reassigned Painter: From "${initialData.assignedPainterName}" to "${painterName}"`);
      }
      if (initialData.deadlineDate && (initialData.deadlineDate !== deadlineDate || initialData.deadlineTime !== deadlineTime)) {
        detailChanges.push(`Updated Deadline: To "${deadlineDate} • ${deadlineTime}"`);
      }
      if (initialData.color && initialData.color !== batchColor) {
        detailChanges.push(`Updated Target Shade: From "${initialData.color}" to "${batchColor}"`);
      }
      if (detailChanges.length > 0) {
        const editLog: JobCardProductionProgressLog = {
          id: `LOG-EDIT-${Date.now()}`,
          timestamp: now.toISOString(),
          dateLabel: dateFormatted,
          timeLabel: timeFormatted,
          actionType: 'DETAILS_UPDATED',
          actionTitle: `Job Card Master Specifications Modified`,
          exactChanges: detailChanges,
          piecesCompleted: 0,
          cumulativeGoodQty: currentGoodQty,
          painterName: painterName,
          boothNo: dept.split('(')[0]?.trim() || 'Booth #1',
          recordedBy: currentUser.name || 'Vikram Patel',
          remarks: 'Master specifications updated by supervisor'
        };
        logsToSave = [editLog, ...logsToSave];
      }
    }

    // Enforce 1 GRN = 1 Master Job Card
    const resolvedGrnNo = selectedGrn?.grnNo || selectedGrnNo;
    if (!isExistingCard && resolvedGrnNo) {
      const existingMaster = jobCards.find(jc => jc.sourceGrnNo === resolvedGrnNo);
      if (existingMaster) {
        alert(`Master Job Card (${existingMaster.jobCardNo}) already exists for GRN ${resolvedGrnNo}. Open it to add painter assignments.`);
        return;
      }
    }

    const totalAllocatedShift = initialPainterAllocs.reduce((s, a) => s + (Number(a.dailyTargetQty) || 0), 0);
    const primaryPainter = initialPainterAllocs[0];

    const cleanedOrderItems = orderLineItems
      .filter(it => it.partCode.trim() || it.partDescription.trim())
      .map(it => ({
        partCode: it.partCode.trim() || partCode.trim() || 'PART',
        partDescription: it.partDescription.trim() || it.partCode.trim() || partDescription.trim() || 'Substrate Material',
        targetQty: Number(it.targetQty || 0)
      }));
    const resolvedOrderItems: JobCardOrderLineItem[] =
      cleanedOrderItems.length > 0
        ? cleanedOrderItems
        : (partCode || partDescription
            ? [{ partCode: partCode.trim() || 'PART', partDescription: partDescription.trim() || 'Substrate Material', targetQty }]
            : []);

    const resolvedJobCardNo = isExistingCard
      ? jobCardNo
      : (jobCards.some(j => j.jobCardNo === jobCardNo) ? getNextUniqueJobCardNo() : jobCardNo);

    const finalCard: JobCard = {
      ...(initialData || {}),
      docNo,
      revNo,
      revDate,
      jobCardNo: resolvedJobCardNo,
      woNo: wNo,
      wNo: wNo,
      sourceGrnNo: selectedGrn?.grnNo || selectedGrnNo,
      customer,
      partCode: resolvedOrderItems[0]?.partCode || partCode,
      partDescription: resolvedOrderItems[0]?.partDescription || partDescription,
      orderLineItems: resolvedOrderItems.length > 0 ? resolvedOrderItems : undefined,
      color: batchColor.trim() || 'Multi-Colour / Painter-Wise',
      targetQty,
      dailyTargetQty: totalAllocatedShift > 0 ? totalAllocatedShift : dailyTargetQty,
      dailyIssuedQty: totalAllocatedShift > 0 ? totalAllocatedShift : dailyTargetQty,
      sprayedQty: currentGoodQty + currentReworkQty + currentRejectQty,
      goodQty: currentGoodQty,
      reworkQty: currentReworkQty,
      rejectQty: currentRejectQty,
      remainingQty: Math.max(0, targetQty - currentGoodQty - currentReworkQty - currentRejectQty),
      status: (currentGoodQty + currentReworkQty >= targetQty && targetQty > 0) ? 'Target Met' : (currentGoodQty > 0 ? 'In Process' : 'Open'),
      
      painterName: (primaryPainter && primaryPainter.dailyTargetQty > 0) ? primaryPainter.painterName : '',
      assignedPainterName: (primaryPainter && primaryPainter.dailyTargetQty > 0) ? primaryPainter.painterName : '',
      assignedPainterId: (primaryPainter && primaryPainter.dailyTargetQty > 0) ? primaryPainter.painterId : '',
      dept: primaryPainter?.boothNumber || dept,
      boothNo: (primaryPainter?.boothNumber || dept).split('(')[0]?.trim(),
      
      issueDate,
      issueTime,
      slaHours,
      slaDeadline: deadlineTimestamp.toISOString(),
      deadlineDate,
      deadlineTime,
      isSlaBreached: new Date() > deadlineTimestamp && (targetQty - currentGoodQty) > 0,
      
      issuedMaterials: [],
      progressLogs: logsToSave,
      primerCompletedQty: stageCounts.stage1.completed,
      primerRejectQty: stageCounts.stage1.rejects,
      basecoatCompletedQty: stageCounts.stage2.completed,
      basecoatRejectQty: stageCounts.stage2.rejects,
      topcoatCompletedQty: stageCounts.stage3.completed,
      topcoatRejectQty: stageCounts.stage3.rejects,
      
      storeIncharge: initialData?.storeIncharge || 'Manoj Tiwari',
      prodSupervisor: currentUser.name || 'Vikram Patel',
      approvedBy: initialData?.approvedBy || 'Satish Sharma (Plant Head)'
    };

    if (isExistingCard) {
      updateJobCard(finalCard);
    } else {
      const savedCard = addJobCard(finalCard);

      // Register Tier-2 Painter Assignments (which auto-generate exact consolidated Floor Demand MRNs for Store transfer)
      initialPainterAllocs.forEach(alloc => {
        if (alloc.dailyTargetQty > 0 && alloc.painterName.trim()) {
          createPainterAssignment(
            {
              masterJobCardNo: savedCard.jobCardNo,
              assignmentDate: issueDate,
              shift: 'General Day Shift (08:30 - 18:30)',
              painterId: alloc.painterId,
              painterName: alloc.painterName,
              boothNumber: alloc.boothNumber,
              processStage: alloc.processStage,
              partCode: alloc.partCode || resolvedOrderItems[0]?.partCode || savedCard.partCode,
              partDescription: alloc.partDescription || resolvedOrderItems[0]?.partDescription || savedCard.partDescription,
              colorShade: alloc.colorShade?.trim() || batchColor.trim() || undefined,
              dailyTargetQty: alloc.dailyTargetQty,
              plannedMaterials: (alloc.plannedMaterials || []).filter(m => m.materialName.trim() && Number(m.qty) > 0),
              remarks: 'Shift allocation at Job Card launch'
            },
            savedCard
          );
        }
      });
    }

    onClose();
  };

  if (!isOpen || !isExistingCard) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#fafafb] overflow-y-auto w-screen h-screen min-h-screen flex flex-col font-sans antialiased text-[#17191c]">
      
      {/* ========================================================================= */}
      {/* COMPACT RESPONSIVE HEADER                                                 */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#ececec] px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 shadow-2xs print:hidden">
        <div className="max-w-[1440px] mx-auto w-full flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 sm:px-3.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] transition cursor-pointer active:scale-95 flex items-center gap-1.5 text-xs font-semibold shrink-0"
              title="Back to Job Cards"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase shrink-0">
                  {jobCardNo}
                </span>
                <span className="text-[11px] font-mono text-[#777b86] truncate hidden sm:inline">
                  {docNo} • {activePlant}
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-serif text-[#17191c] font-normal leading-tight truncate mt-0.5">
                {customer}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(currentGoodQty > 0 || (currentJcForModals.goodQty || 0) > 0) && (
              <button
                type="button"
                onClick={() => downloadStandardProductionOfferingPdf(currentJcForModals)}
                className="h-9 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                title="Offering Slip (PK-PRD-OFF-01)"
              >
                <FileText className="w-3.5 h-3.5 text-[#8a6521]" />
                <span className="hidden lg:inline">Offering Slip</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleDownloadPdf()}
              className="h-9 px-3 sm:px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Download Job Card PDF Slip"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PDF Slip</span>
            </button>

            <div className="flex items-center p-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[11px] sm:text-xs">
              <button
                type="button"
                onClick={() => setViewMode('PORTAL')}
                className={`px-2.5 sm:px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  viewMode === 'PORTAL' ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]' : 'text-[#777b86]'
                }`}
              >
                Tracker
              </button>
              <button
                type="button"
                onClick={() => setViewMode('PRINT')}
                className={`px-2.5 sm:px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  viewMode === 'PRINT' ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]' : 'text-[#777b86]'
                }`}
              >
                Print
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:flex h-9 w-9 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] items-center justify-center cursor-pointer transition active:scale-95"
              title="Print Job Slip"
            >
              <Printer className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* MAIN CONTENT CANVAS                                                       */}
      {/* ========================================================================= */}
      <main className="flex-1 max-w-[1440px] mx-auto w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
        {/* ========================================================================= */}
        {/* VIEW MODE 1: REDESIGNED 3-TAB JOB CARD TRACKER                            */}
        {/* ========================================================================= */}
        {viewMode === 'PORTAL' && isExistingCard && (
          <div className="space-y-4 sm:space-y-5">
            {/* Compact Master Hero */}
            <div className="bg-white rounded-[24px] p-4 sm:p-6 border border-[#ececec] shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                      {jobCardNo}
                    </span>
                    <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#fafafb] text-[#17191c] border border-[#ececec]">
                      GRN: {selectedGrn?.grnNo || selectedGrnNo || 'Stock'}
                    </span>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#fafafb] text-[#777b86] border border-[#ececec]">
                      {activePlant}
                    </span>
                    <span className={`text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full border ${deadlineStatus.badgeColor}`}>
                      {deadlineStatus.label}
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl lg:text-3xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                    {customer}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#777b86]">
                    <span>
                      Part: <strong className="font-mono text-[#17191c]">{partCode}</strong>
                      {partDescription ? ` (${partDescription})` : ''}
                    </span>
                    <span>•</span>
                    <span>
                      Process: <strong className="text-[#17191c]">{processType}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Target: <strong className="font-mono text-[#17191c]">{targetQty.toLocaleString('en-IN')} Pcs</strong>
                    </span>
                  </div>
                </div>

                {currentUser.role === 'SUPER_ADMIN' && (
                  <button
                    type="button"
                    onClick={() =>
                      openSuperAdminDeleteConfirm({
                        entityType: 'JOB_CARD',
                        key: jobCardNo,
                        entityLabel: 'Master Job Card',
                        title: `Delete Job Card ${jobCardNo}`,
                        cascadeItems: [
                          'Child Painter Cards & Assignments',
                          'MRNs & Floor Issue Logs',
                          'FPA, IPQC, OQC, PDI Reports',
                          'Packing Slips, Invoices & Outwards'
                        ],
                        onAfterDelete: onClose
                      })
                    }
                    className="h-9 px-3.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start active:scale-95 shrink-0"
                    title="Delete Job Card"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            {/* Single-Row Responsive 3-Tab Switcher */}
            <div className="overflow-x-auto pb-1 -mx-1 px-1">
              <div className="inline-flex sm:flex items-center gap-2 min-w-max border-b border-[#ececec] pb-2.5 w-full">
                <button
                  type="button"
                  onClick={() => setExistingCardTab('EXECUTION')}
                  className={`h-10 px-4 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    existingCardTab === 'EXECUTION'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs ring-1 ring-[#c09748]/20'
                      : 'bg-white text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Overview</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExistingCardTab('PAINTER_ASSIGNMENTS')}
                  className={`h-10 px-4 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    existingCardTab === 'PAINTER_ASSIGNMENTS'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs ring-1 ring-[#c09748]/20'
                      : 'bg-white text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Painters &amp; Materials ({currentJcAssignments.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExistingCardTab('QUALITY')}
                  className={`h-10 px-4 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    existingCardTab === 'QUALITY'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs ring-1 ring-[#c09748]/20'
                      : 'bg-white text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>QA Gates</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                      isFpaApproved
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                    }`}
                  >
                    {isFpaApproved ? 'FPA OK' : 'FPA Due'}
                  </span>
                </button>
              </div>
            </div>

            {/* Tab Views */}
            {existingCardTab === 'EXECUTION' ? (
              <JobCardOverviewTab
                jobCardNo={jobCardNo}
                customer={customer}
                wNo={wNo}
                processType={processType}
                selectedGrnNo={selectedGrn?.grnNo || selectedGrnNo}
                issueDate={issueDate}
                deadlineDate={deadlineDate}
                deadlineTime={deadlineTime}
                targetQty={targetQty}
                partCode={partCode}
                partDescription={partDescription}
                resolvedInwardParts={resolvedInwardParts}
                currentJcAssignments={currentJcAssignments}
                assignmentMaterialLogs={assignmentMaterialLogs}
                companyMaterials={companyMaterials}
                activeFpaRecord={activeFpaRecord}
                isFpaApproved={isFpaApproved}
                masterMetrics={masterMetrics}
                deadlineStatus={deadlineStatus}
                getAssignmentLiveMetrics={getAssignmentLiveMetrics}
                onOpenQualityTab={() => setExistingCardTab('QUALITY')}
                onOpenPaintersTab={() => setExistingCardTab('PAINTER_ASSIGNMENTS')}
                onOpenPainterAssignment={(assignmentId) => {
                  setSelectedAssignmentId(assignmentId);
                  setExistingCardTab('PAINTER_ASSIGNMENTS');
                }}
                onOpenAssignModal={() => setShowDailyAssignModal(true)}
              />
            ) : existingCardTab === 'QUALITY' ? (
              <JobCardQualityTab
                jobCardNo={jobCardNo}
                partCode={partCode}
                activeFpaRecord={activeFpaRecord}
                isFpaApproved={isFpaApproved}
                activeIpqcRecords={activeIpqcRecords}
                onOpenFpaModal={() => setShowFpaModal(true)}
                onOpenIpqcModal={() => setShowIpqcModal(true)}
                jobCards={jobCards}
                painterAssignments={painterAssignments}
                materialRequisitions={materialRequisitions}
                assignmentMaterialLogs={assignmentMaterialLogs}
                stockBatches={stockBatches}
                materialInwardLogs={materialInwardLogs}
                paintMixing={paintMixing}
                activePlant={activePlant}
              />
            ) : (
              <JobCardPaintersTab
                jobCardNo={jobCardNo}
                currentUser={currentUser}
                currentJcForModals={currentJcForModals}
                resolvedInwardParts={resolvedInwardParts}
                currentJcAssignments={currentJcAssignments}
                painterAssignments={painterAssignments}
                assignmentMaterialLogs={assignmentMaterialLogs}
                materialRequisitions={materialRequisitions}
                liveProgressLogs={liveProgressLogs}
                uniquePainterGroups={uniquePainterGroups}
                selectedPainterGroup={selectedPainterGroup}
                activeTab2Assignment={activeTab2Assignment}
                selectedAssignmentId={selectedAssignmentId}
                onSelectAssignmentId={setSelectedAssignmentId}
                onOpenAssignModal={() => setShowDailyAssignModal(true)}
                onDownloadPainterPdf={(pName) => handleDownloadPdf(pName)}
                onReassignAssignment={(asg) => setReassigningAssignment(asg)}
                getAssignmentLiveMetrics={getAssignmentLiveMetrics}
                getAssignmentReworkAnomaly={getAssignmentReworkAnomaly}
                getAssignmentStageSums={getAssignmentStageSums}
                processStages={processStages}
                showOutputLogger={showOutputLogger}
                onToggleOutputLogger={setShowOutputLogger}
                onSelectTopcoatStage={() => handleSelectStage('stage_3_topcoat')}
                currentStageMaxAllowed={currentStageMaxAllowed}
                appliedCoats={appliedCoats}
                onToggleAppliedCoat={(layer) =>
                  setAppliedCoats(prev => ({ ...prev, [layer]: !prev[layer] }))
                }
                logPiecesSprayed={logPiecesSprayed}
                logGoodPieces={logGoodPieces}
                logReworkPieces={logReworkPieces}
                logRejectPieces={logRejectPieces}
                onSprayedChange={handleSprayedPiecesChange}
                onGoodChange={handleGoodPiecesChange}
                onReworkChange={handleReworkPiecesChange}
                onRejectChange={handleRejectPiecesChange}
                onMarkAllRemainingOk={() => {
                  setLogPiecesSprayed(currentStageMaxAllowed);
                  setLogGoodPieces(currentStageMaxAllowed);
                  setLogReworkPieces(0);
                  setLogRejectPieces(0);
                }}
                logDefectReason={logDefectReason}
                onDefectReasonChange={setLogDefectReason}
                logReworkAction={logReworkAction}
                onReworkActionChange={setLogReworkAction}
                defectOptions={DEFECT_PRESET_OPTIONS}
                reworkActionOptions={ISO_REWORK_ACTIONS}
                logTimeInput={logTimeInput}
                onLogTimeChange={setLogTimeInput}
                logRemarksInput={logRemarksInput}
                onLogRemarksChange={setLogRemarksInput}
                onSaveOutputBatch={handleSaveOutputBatch}
                showAddTargetDrawer={showAddTargetDrawer}
                onToggleAddTargetDrawer={setShowAddTargetDrawer}
                addTargetExtraQty={addTargetExtraQty}
                onAddTargetExtraQtyChange={setAddTargetExtraQty}
                addTargetExtraChems={addTargetExtraChems}
                onSetAddTargetExtraChems={setAddTargetExtraChems}
                addTargetError={addTargetError}
                onClearAddTargetError={() => setAddTargetError(null)}
                onConfirmAddTarget={(extraQty, extraChems) => {
                  if (!activeTab2Assignment) return;
                  const res = addTargetToPainterAssignment(
                    activeTab2Assignment.id,
                    extraQty,
                    extraChems,
                    currentJcForModals
                  );
                  if (!res.success) {
                    setAddTargetError(res.error || 'Could not add target.');
                    return;
                  }
                  setShowAddTargetDrawer(false);
                  setAddTargetExtraChems([]);
                  setToastMessage(
                    `✓ Added +${extraQty.toLocaleString('en-IN')} Pcs to ${activeTab2Assignment.painterName} (${res.mrnNo})`
                  );
                  setTimeout(() => setToastMessage(null), 4500);
                }}
                showIssueChemDrawer={showIssueChemDrawer}
                onToggleIssueChemDrawer={setShowIssueChemDrawer}
                chemName={chemName}
                onChemNameChange={setChemName}
                chemType={chemType}
                onChemTypeChange={setChemType}
                chemQty={chemQty}
                onChemQtyChange={setChemQty}
                chemUom={chemUom}
                onChemUomChange={setChemUom}
                onSubmitCompanyChemDemand={() => {
                  if (!activeTab2Assignment) return;
                  if (!chemName.trim() || chemQty <= 0) {
                    setToastMessage('⚠️ Material Name and Qty (> 0) required.');
                    setTimeout(() => setToastMessage(null), 4000);
                    return;
                  }
                  const res = requestAssignmentChemicals(
                    activeTab2Assignment.id,
                    [
                      {
                        materialName: chemName.trim(),
                        materialType: chemType,
                        batchNumber: chemBatch.trim() || undefined,
                        qty: chemQty,
                        uom: chemUom,
                        colour: activeTab2Assignment.colorShade || undefined
                      }
                    ],
                    currentJcForModals
                  );
                  if (!res.success) {
                    setToastMessage(`⚠️ ${res.error || 'Could not create Store Demand.'}`);
                    setTimeout(() => setToastMessage(null), 4500);
                    return;
                  }
                  setShowIssueChemDrawer(false);
                  setChemBatch('');
                  setToastMessage(`✓ Floor Demand (${res.mrnNo}) sent to Store for ${chemName.trim()}!`);
                  setTimeout(() => setToastMessage(null), 4000);
                }}
              />
            )}

            {/* Compact Responsive Action Footer */}
            <div className="bg-white rounded-[24px] p-3.5 sm:p-4 border border-[#ececec] shadow-xs flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setShowAuditLogsModal(true)}
                className="h-9 px-3.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <History className="w-3.5 h-3.5 text-[#8a6521]" />
                <span>Audit Trail ({liveProgressLogs.length})</span>
              </button>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowReturnModal(true)}
                  className="h-9 px-3.5 rounded-full bg-[#faf7ed] hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-2xs"
                  title="Generate final Return to Store slip when Job Card is completed"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Return Leftover to Store</span>
                </button>
                {(currentGoodQty > 0 || (currentJcForModals.goodQty || 0) > 0) && (
                  <button
                    type="button"
                    onClick={() => downloadStandardProductionOfferingPdf(currentJcForModals)}
                    className="h-9 px-3.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#777b86]" />
                    <span>Offering Slip</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadPdf()}
                  className="h-9 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Download PDF Slip</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer transition active:scale-95"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW MODE 2: PRINT SHEET FORMAT (OFFICIAL FORMAT C.01 / DOC NO: 001)      */}
        {/* ========================================================================= */}
        {viewMode === 'PRINT' && (
          <div className="space-y-4 border border-[#17191c] p-6 bg-white text-[#17191c] text-xs font-sans rounded-[16px] shadow-sm">
            <div className="border-b-2 border-[#17191c] pb-3 text-center">
              <div className="text-xl font-bold font-serif tracking-tight uppercase">PAINTKING SURFACE SOLUTIONS</div>
              <div className="text-xs font-semibold tracking-wider">JOB CARD CUBIC PAINT FRAME (DOC NO: 001)</div>
              <div className="text-[10px] text-gray-500 font-mono mt-0.5">{docNo} • {revNo} • Plant: {activePlant}</div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-b border-[#ececec] pb-3 text-xs">
              <div className="space-y-1">
                <div><strong>Customer:</strong> {customer}</div>
                <div><strong>Part Code:</strong> {partCode}</div>
                <div><strong>Description:</strong> {partDescription}</div>
                <div><strong>Job Card No:</strong> {jobCardNo}</div>
                <div><strong>Total Target Given:</strong> <span className="font-mono font-bold text-sm">{targetQty} Pcs</span></div>
              </div>
              <div className="space-y-1">
                <div><strong>W.No / Challan:</strong> {wNo}</div>
                <div><strong>Finish / Colour:</strong> {batchColor}</div>
                <div><strong>Assigned Painter:</strong> {painterName}</div>
                <div><strong>Department / Booth:</strong> {dept.split('(')[0]}</div>
                <div><strong>Target Deadline:</strong> {deadlineDate} • {deadlineTime}</div>
              </div>
            </div>

            <div className="p-3 bg-gray-50 border border-gray-300 rounded text-xs grid grid-cols-5 gap-2 text-center">
              <div>
                <div className="text-[10px] text-gray-500 uppercase">Total Given</div>
                <div className="font-bold text-sm">{targetQty} Pcs</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8a6521] uppercase">Good Passed</div>
                <div className="font-bold text-sm text-[#8a6521]">{currentGoodQty} Pcs</div>
              </div>
              <div>
                <div className="text-[10px] text-amber-800 uppercase">Rework Recovered</div>
                <div className="font-bold text-sm text-amber-800">{currentReworkQty} Pcs</div>
              </div>
              <div>
                <div className="text-[10px] text-rose-800 uppercase">Dead Scrap</div>
                <div className="font-bold text-sm text-rose-800">{currentRejectQty} Pcs</div>
              </div>
              <div>
                <div className="text-[10px] text-gray-700 uppercase">Remaining Balance</div>
                <div className="font-bold text-sm text-gray-700">{remainingQty} Pcs</div>
              </div>
            </div>

            <div>
              <div className="font-bold uppercase text-[11px] mb-1">Company Issued Materials & Chemicals:</div>
              <table className="w-full text-left border-collapse border border-[#ececec] text-xs">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="p-2 border border-[#ececec]">#</th>
                    <th className="p-2 border border-[#ececec]">Description</th>
                    <th className="p-2 border border-[#ececec]">Qty</th>
                    <th className="p-2 border border-[#ececec]">Colour</th>
                    <th className="p-2 border border-[#ececec]">Remarks / Ratio</th>
                  </tr>
                </thead>
                <tbody>
                  {companyMaterials.map((m, i) => (
                    <tr key={i}>
                      <td className="p-2 border border-[#ececec]">{i + 1}</td>
                      <td className="p-2 border border-[#ececec] font-medium">{m.itemDescription}</td>
                      <td className="p-2 border border-[#ececec] font-mono">{m.qty} {m.uom}</td>
                      <td className="p-2 border border-[#ececec]">{m.colour}</td>
                      <td className="p-2 border border-[#ececec]">{m.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="font-bold uppercase text-[11px] mb-1">3-Stage Coating Process Execution & Sign-off:</div>
              <table className="w-full text-left border-collapse border border-[#ececec] text-xs">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="p-2 border border-[#ececec] w-8 text-center">#</th>
                    <th className="p-2 border border-[#ececec]">Stage Description</th>
                    <th className="p-2 border border-[#ececec]">Operator Sign</th>
                    <th className="p-2 border border-[#ececec] text-center">OK Pieces</th>
                    <th className="p-2 border border-[#ececec] text-center">Rework (RW)</th>
                    <th className="p-2 border border-[#ececec] text-center">Dead Scrap</th>
                    <th className="p-2 border border-[#ececec]">QC Sign</th>
                  </tr>
                </thead>
                <tbody>
                  {processStages.map((st, i) => {
                    const counts = st.key === 'stage_1_primer' ? stageCounts.stage1 : st.key === 'stage_2_basecoat' ? stageCounts.stage2 : stageCounts.stage3;
                    return (
                      <tr key={st.key}>
                        <td className="p-2 border border-[#ececec] text-center font-bold">{i + 1}</td>
                        <td className="p-2 border border-[#ececec] font-medium">
                          {st.label}
                          <div className="text-[10px] text-gray-500">{st.description}</div>
                        </td>
                        <td className="p-2 border border-[#ececec] text-gray-400">[   ] Signed</td>
                        <td className="p-2 border border-[#ececec] text-center font-mono font-bold text-[#8a6521]">
                          {counts.good > 0 ? `${counts.good} Pcs` : '____ Pcs'}
                        </td>
                        <td className="p-2 border border-[#ececec] text-center font-mono text-amber-800">
                          {counts.rework > 0 ? `${counts.rework} Pcs` : '____ Pcs'}
                        </td>
                        <td className="p-2 border border-[#ececec] text-center font-mono text-rose-700">
                          {counts.scrap > 0 ? `${counts.scrap} Pcs` : '____ Pcs'}
                        </td>
                        <td className="p-2 border border-[#ececec] text-gray-400">[   ] Verified</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-8 grid grid-cols-3 gap-6 text-center text-[11px]">
              <div className="border-t border-[#17191c] pt-1">
                <strong>Prepared By (Supervisor)</strong>
                <div className="text-[10px] text-gray-500">{currentUser.name || 'Vikram Patel'}</div>
              </div>
              <div className="border-t border-[#17191c] pt-1">
                <strong>Received By (Painter)</strong>
                <div className="text-[10px] text-gray-500">{painterName}</div>
              </div>
              <div className="border-t border-[#17191c] pt-1">
                <strong>Approved By (Plant Head)</strong>
                <div className="text-[10px] text-gray-500">Satish Sharma</div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* ========================================================================= */}
      {/* ACTIVITY & AUDIT TRAIL POPUP MODAL DIALOG                                  */}
      {/* ========================================================================= */}
      {showAuditLogsModal && (
        <div 
          className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
          onClick={() => setShowAuditLogsModal(false)}
        >
          <div 
            className="bg-white w-full max-w-4xl max-h-[88vh] rounded-[24px] border border-[#ececec] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#ececec] flex items-center justify-between bg-[#fafafb]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
                  <History className="w-5 h-5 text-[#8a6521]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold text-[#c09748] uppercase tracking-wider font-mono">
                      Audit Trail & Floor Execution History
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#8a6521] bg-[#faf3e0] px-2.5 py-0.5 rounded-full border border-[#f4e5be]">
                      {liveProgressLogs.length} Events Logged
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-serif text-[#17191c] font-normal mt-0.5">
                    Production Activity Log • {jobCardNo}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAuditLogsModal(false)}
                className="w-8 h-8 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body - Scrollable Cards */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-3 max-h-[calc(88vh-130px)] bg-[#fafafb]/50">
              {liveProgressLogs.length === 0 ? (
                <div className="p-8 rounded-[20px] bg-white border border-[#ececec] text-center text-xs text-[#777b86] space-y-2">
                  <History className="w-8 h-8 text-[#dcdfe4] mx-auto" />
                  <p className="font-semibold text-[#17191c]">No activity logged yet.</p>
                  <p>Any floor batch output or material issue will be recorded here with timestamp, actor & metrics.</p>
                </div>
              ) : (
                liveProgressLogs.map((log) => {
                  const stageCfg = processStages.find(s => s.key === log.processStage) || (
                    log.processStage === 'stage_1_primer' ? processStages[0] :
                    log.processStage === 'stage_2_basecoat' ? processStages[1] :
                    processStages[2]
                  );

                  const isMaterial = log.actionType === 'MATERIAL_ISSUED';
                  const isJobCreate = log.actionType === 'JOB_CREATED';
                  const isDetailsEdit = log.actionType === 'DETAILS_UPDATED';
                  const isBatch = log.actionType === 'BATCH_OUTPUT' || (!isMaterial && !isJobCreate && !isDetailsEdit && (log.piecesCompleted > 0 || log.goodPieces !== undefined));

                  // Batch metrics
                  const sprayed = log.piecesCompleted || 0;
                  const passed = log.goodPieces !== undefined ? log.goodPieces : Math.max(0, sprayed - (log.reworkPieces || 0));
                  const rejects = log.reworkPieces || 0;
                  const batchRejRate = sprayed > 0 ? ((rejects / sprayed) * 100).toFixed(1) : '0.0';
                  const defectLabel = (log.defectCategory && log.defectCategory !== 'none')
                    ? DEFECT_LABELS[log.defectCategory]
                    : (log.defectReason || (rejects > 0 ? 'Defect Recorded' : 'Zero Defect'));

                  return (
                    <div 
                      key={log.id} 
                      className="p-4 rounded-[18px] bg-white border border-[#ececec] hover:border-[#c09748]/50 transition space-y-2.5 text-xs shadow-2xs"
                    >
                      {/* Top Metadata Header: Date, Time, Action Badge & Actor */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Date & Time Badge */}
                          <span className="px-2.5 py-1 rounded-full bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be] font-mono text-[11px] font-bold flex items-center gap-1.5 shadow-2xs">
                            <Calendar className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>{log.dateLabel || 'Today'}</span>
                            <span className="opacity-40">•</span>
                            <Clock className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>{log.timeLabel}</span>
                          </span>

                          {/* Action Type Badge */}
                          {isMaterial ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-mono font-bold uppercase flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-amber-600" />
                              <span>Material Issue</span>
                            </span>
                          ) : isJobCreate ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-bold uppercase flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Job Card Created</span>
                            </span>
                          ) : isDetailsEdit ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-mono font-bold uppercase flex items-center gap-1">
                              <Edit3 className="w-3 h-3 text-blue-600" />
                              <span>Master Update</span>
                            </span>
                          ) : (
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border uppercase flex items-center gap-1 ${
                              log.processStage === 'stage_1_primer'
                                ? 'bg-slate-100 text-slate-800 border-slate-300'
                                : log.processStage === 'stage_2_basecoat'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                            }`}>
                              <TrendingUp className="w-3 h-3 text-[#c09748]" />
                              <span>{log.stageName || stageCfg?.shortLabel || 'Batch Output'}</span>
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] font-mono text-[#777b86]">
                          Logged By: <strong className="text-[#17191c] font-sans">{log.recordedBy || 'Supervisor'}</strong> • Booth: <strong className="text-[#17191c] font-sans">{log.boothNo || 'Booth #1'}</strong>
                        </div>
                      </div>

                      {/* Title of the event */}
                      <div className="font-semibold text-xs text-[#17191c] flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#c09748]" />
                        <span>{log.actionTitle || (isBatch ? `${stageCfg?.shortLabel || 'Batch'}: ${sprayed} Pieces Coated` : 'Job Card Update')}</span>
                      </div>

                      {/* If Batch: Clean 4-Metric Grid */}
                      {isBatch ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                            {/* Total Sprayed */}
                            <div className="p-2.5 rounded-[12px] bg-[#fafafb] border border-[#ececec]">
                              <div className="text-[9.5px] uppercase text-[#777b86] font-bold">1. Total Sprayed</div>
                              <div className="text-sm font-bold text-[#17191c] mt-0.5">{sprayed} Pcs</div>
                              <div className="text-[9.5px] text-[#777b86] mt-0.5">Floor Input</div>
                            </div>

                            {/* Good Passed */}
                            <div className="p-2.5 rounded-[12px] bg-emerald-50/70 border border-emerald-200">
                              <div className="text-[9.5px] uppercase text-emerald-800 font-bold">2. Passed OK</div>
                              <div className="text-sm font-bold text-emerald-700 mt-0.5">+{passed} Pcs</div>
                              <div className="text-[9.5px] text-emerald-800 mt-0.5">Quality Verified</div>
                            </div>

                            {/* Rework Recovered */}
                            <div className={`p-2.5 rounded-[12px] border ${(log.reworkPieces || 0) > 0 ? 'bg-amber-50/80 border-amber-200' : 'bg-[#fafafb] border-[#ececec]'}`}>
                              <div className={`text-[9.5px] uppercase font-bold ${(log.reworkPieces || 0) > 0 ? 'text-amber-800' : 'text-[#777b86]'}`}>3. Rework (RW)</div>
                              <div className={`text-sm font-bold mt-0.5 ${(log.reworkPieces || 0) > 0 ? 'text-amber-800' : 'text-[#777b86]'}`}>{log.reworkPieces || 0} Pcs</div>
                              <div className={`text-[9.5px] mt-0.5 ${(log.reworkPieces || 0) > 0 ? 'text-amber-800 font-medium' : 'text-[#777b86]'}`}>
                                {(log.reworkPieces || 0) > 0 ? 'Touch-up / Re-spray' : 'No Rework'}
                              </div>
                            </div>

                            {/* Dead Scrap */}
                            <div className={`p-2.5 rounded-[12px] border ${(log.scrapPieces || 0) > 0 ? 'bg-rose-50/80 border-rose-200' : 'bg-[#fafafb] border-[#ececec]'}`}>
                              <div className={`text-[9.5px] uppercase font-bold ${(log.scrapPieces || 0) > 0 ? 'text-rose-800' : 'text-[#777b86]'}`}>4. Dead Scrap</div>
                              <div className={`text-sm font-bold mt-0.5 ${(log.scrapPieces || 0) > 0 ? 'text-rose-700' : 'text-[#777b86]'}`}>{log.scrapPieces || 0} Pcs</div>
                              <div className={`text-[9.5px] mt-0.5 ${(log.scrapPieces || 0) > 0 ? 'text-rose-700 font-medium' : 'text-[#777b86]'}`}>
                                {(log.scrapPieces || 0) > 0 ? 'Challan Deduction' : 'Zero Scrap (100% OK)'}
                              </div>
                            </div>
                          </div>

                          {/* Dedicated ISO 9001 (Cl 8.7) Quality & Disposition Record Card */}
                          {((log.reworkPieces || 0) > 0 || (log.scrapPieces || 0) > 0 || log.defectReason || log.reworkAction) && (
                            <div className="p-3 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] space-y-2">
                              <div className="flex items-center justify-between flex-wrap gap-2 pb-1.5 border-b border-[#f4e5be]/70 text-[10.5px] font-mono">
                                <span className="font-bold text-[#8a6521] uppercase flex items-center gap-1.5">
                                  <AlertCircle className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>ISO 9001:2015 (Cl 8.7) Defect & Corrective Disposition</span>
                                </span>
                                {log.qaVerified && (
                                  <span className="font-bold text-emerald-800 bg-white/90 px-2.5 py-0.5 rounded-full border border-emerald-200 text-[10px]">
                                    ✓ QA Verified: {log.qaVerifiedBy || 'Quality Inspector'}
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                <div className="p-2.5 rounded-[10px] bg-white border border-[#ececec]">
                                  <span className="text-[9.5px] uppercase font-mono font-bold text-[#777b86] block">
                                    Defect Reason / Type:
                                  </span>
                                  <span className="font-semibold text-[#17191c] text-xs block mt-1 break-words">
                                    {log.defectReason || (log.defectCategory && log.defectCategory !== 'none' ? DEFECT_LABELS[log.defectCategory] : 'Shop Floor Defect Recorded')}
                                  </span>
                                </div>

                                <div className="p-2.5 rounded-[10px] bg-white border border-amber-200">
                                  <span className="text-[9.5px] uppercase font-mono font-bold text-amber-800 block">
                                    ISO Corrective Action Taken:
                                  </span>
                                  <span className="font-semibold text-amber-900 text-xs block mt-1 break-words">
                                    {log.reworkAction || 'Touch-up Wet Sanding & Re-spray'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Sequential Pipeline Flow Note */}
                          <div className="p-2 px-3 rounded-[10px] bg-[#fafafb] border border-[#ececec] text-[11px] font-mono flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 text-[#17191c]">
                              {log.processStage === 'stage_1_primer' ? (
                                <>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                                  <span>Pipeline Handover: <strong>{passed} Good OK pieces</strong> are now available as input for <strong>Stage 2 (Basecoat)</strong>.</span>
                                </>
                              ) : log.processStage === 'stage_2_basecoat' ? (
                                <>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                                  <span>Pipeline Handover: <strong>{passed} Good OK pieces</strong> are now available as input for <strong>Stage 3 (Clear Topcoat & Final QC)</strong>.</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Final Inspection Complete: <strong>{passed} pieces</strong> passed QA and ready for packing/dispatch.</span>
                                </>
                              )}
                            </div>
                            {log.cumulativeGoodQty !== undefined && log.cumulativeGoodQty > 0 && (
                              <span className="text-[#8a6521] font-bold shrink-0">
                                Cumulative Job Good: {log.cumulativeGoodQty} Pcs
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* Non-Batch Events */
                        <div className="space-y-1.5">
                          {log.exactChanges && log.exactChanges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {log.exactChanges.map((change, cIdx) => (
                                <span 
                                  key={cIdx} 
                                  className="px-2.5 py-1 rounded-[10px] bg-[#fafafb] border border-[#dcdfe4] text-[11px] font-mono text-[#17191c] shadow-2xs"
                                >
                                  {change}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Remarks if any */}
                      {log.remarks && (
                        <div className="text-[11px] text-[#777b86] italic bg-[#faf7ed]/60 px-3 py-1.5 rounded-[12px] border border-[#f4e5be] flex items-center gap-1.5">
                          <span className="not-italic font-semibold text-[#8a6521]">Supervisor Note:</span>
                          <span className="text-[#17191c] not-italic">{log.remarks}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-4 border-t border-[#ececec] bg-white flex items-center justify-between">
              <div className="text-[11px] font-mono text-[#777b86]">
                Job Card: <strong className="text-[#17191c]">{jobCardNo}</strong> • Target: <strong className="text-[#17191c]">{targetQty} Pcs</strong> • Plant: <strong className="text-[#8a6521]">{activePlant}</strong>
              </div>
              <button
                type="button"
                onClick={() => setShowAuditLogsModal(false)}
                className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer active:scale-95 transition"
              >
                Close Log View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Material Usage Modal */}
      {showUsageModal && selectedMatForUsage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-[#ececec] space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-[#f2f2f3]">
              <div>
                <h3 className="font-serif font-normal text-lg text-[#17191c]">
                  Update Material Usage on Floor
                </h3>
                <p className="text-xs text-[#777b86] mt-0.5 font-mono">
                  Job Card: <strong className="text-[#c09748]">{jobCardNo}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowUsageModal(false);
                  setSelectedMatForUsage(null);
                }}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-[#17191c] flex items-center justify-center text-xs font-bold transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-2 text-xs">
              <div className="font-semibold text-sm text-[#17191c]">
                {selectedMatForUsage.itemDescription}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1 border-t border-[#ececec]">
                <div>
                  <span className="text-[#777b86] block">Store Issued Qty:</span>
                  <strong className="text-[#17191c] text-xs">{selectedMatForUsage.qty} {selectedMatForUsage.uom}</strong>
                </div>
                <div>
                  <span className="text-[#777b86] block">Floor Balance (Remaining):</span>
                  <strong className="text-emerald-800 text-xs">
                    {Math.max(0, Number((selectedMatForUsage.qty - Number(usageConsumedInput || 0)).toFixed(2)))} {selectedMatForUsage.uom}
                  </strong>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveMaterialUsage} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#17191c] uppercase font-mono mb-1">
                  Actual Quantity Consumed / Mixed ({selectedMatForUsage.uom}) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max={selectedMatForUsage.qty * 1.5}
                  value={usageConsumedInput}
                  onChange={e => setUsageConsumedInput(Number(e.target.value))}
                  className="w-full p-2.5 rounded-[14px] border border-[#dcdfe4] bg-[#faf7ed] font-mono font-bold text-base text-[#8a6521] focus:border-[#c09748] focus:outline-none"
                  required
                />
                <span className="text-[10px] text-[#777b86] block mt-1">
                  Remaining unopened stock will be auto-calculated as Floor Balance.
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#17191c] uppercase font-mono mb-1">
                  Floor Usage Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={usageRemarkInput}
                  onChange={e => setUsageRemarkInput(e.target.value)}
                  placeholder="e.g. Mixed in booth #1 for shift batch run"
                  className="w-full p-2.5 rounded-[14px] border border-[#dcdfe4] bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f2f2f3]">
                <button
                  type="button"
                  onClick={() => {
                    setShowUsageModal(false);
                    setSelectedMatForUsage(null);
                  }}
                  className="px-4 py-2 rounded-full border border-[#ececec] text-xs font-semibold text-[#777b86] hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#17191c] hover:bg-[#2e3238] text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Save className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Save Material Usage</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Production Balance Return Modal */}
      {showReturnModal && (
        <BalanceReturnModal
          isOpen={showReturnModal}
          onClose={() => setShowReturnModal(false)}
          preselectedJobCardNo={jobCardNo}
          onSuccess={() => {
            setShowReturnModal(false);
          }}
        />
      )}

      {/* Quality Control Gate 1: First Part Approval (FPA Golden Sample) Modal */}
      {showFpaModal && (
        <FPAModal
          isOpen={showFpaModal}
          onClose={() => setShowFpaModal(false)}
          jobCard={currentJcForModals}
          onSuccess={() => setShowFpaModal(false)}
        />
      )}

      {/* Quality Control Gate 3: In-Process Quality Control (IPQC Line Audits) Modal */}
      {showIpqcModal && (
        <IPQCModal
          isOpen={showIpqcModal}
          onClose={() => setShowIpqcModal(false)}
          jobCard={currentJcForModals}
          onSuccess={() => setShowIpqcModal(false)}
        />
      )}

      {/* 3-Tier Daily Painter Assignment Modal */}
      {showDailyAssignModal && (
        <DailyAssignmentModal
          isOpen={showDailyAssignModal}
          onClose={() => setShowDailyAssignModal(false)}
          masterJobCard={currentJcForModals}
          inwardParts={resolvedInwardParts}
          existingAssignments={currentJcAssignments}
          painters={painters.filter(p => matchesPlant(p.plant, activePlant))}
          booths={paintingBooths.filter(b => matchesPlant(b.plant, activePlant))}
          onAssignBatch={(batchData) => {
            const res = createPainterAssignmentsBatch(batchData, currentJcForModals);
            if (res?.success) {
              const totalPcs = batchData.taskLines.reduce((s, t) => s + Number(t.dailyTargetQty || 0), 0);
              setToastMessage(
                `✓ ${batchData.taskLines.length} Task${batchData.taskLines.length > 1 ? 's' : ''} (${totalPcs.toLocaleString('en-IN')} Pcs) assigned to ${batchData.painterName} — Floor Demand (${res.mrnNo || 'MRN'}) sent to Store!`
              );
              setTimeout(() => setToastMessage(null), 4000);
            }
            return res;
          }}
          onAssign={(assignmentData) => {
            const res = createPainterAssignment(assignmentData, currentJcForModals);
            if (res?.success) {
              setToastMessage(`✓ Daily Customer & Vendor materials assigned to ${assignmentData.painterName} — Floor Demand (${res.assignment?.storeDemandMrnNo || 'MRN'}) sent to Store!`);
              setTimeout(() => setToastMessage(null), 4000);
            }
            return res;
          }}
        />
      )}
      {/* Reassign / Transfer Active Painter Task Modal */}
      <ReassignPainterModal
        isOpen={Boolean(reassigningAssignment)}
        onClose={() => setReassigningAssignment(null)}
        assignment={reassigningAssignment}
        painters={painters.filter(p => matchesPlant(p.plant, activePlant))}
        booths={paintingBooths.filter(b => matchesPlant(b.plant, activePlant))}
        onConfirmTransfer={(params) => {
          const res = reassignPainterAssignment({
            ...params,
            transferredBy: currentUser?.name
          });
          if (res.success && res.newAssignment) {
            setSelectedAssignmentId(res.newAssignment.id);
            setToastMessage(
              `✓ Transferred ${params.transferQty.toLocaleString('en-IN')} Pcs to ${params.newPainterName} (${params.newBoothNumber}) • Audit logged!`
            );
            setTimeout(() => setToastMessage(null), 4000);
          }
          return res;
        }}
      />
    </div>
  );
};
