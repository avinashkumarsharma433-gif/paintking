import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePortalStore } from '../context/PortalStoreContext';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import { 
  JobCard, 
  IssuedMaterialItem, 
  JobCardProductionProgressLog,
  DefectCategory,
  CoatingProcessStage,
  DailyMaterialConsumptionSnapshot,
  JobCardDailyTargetRecord,
  PainterAssignment,
  PainterDailyMaterialAllocation,
  AssignmentProcessStage,
  JobCardOrderLineItem,
  AssignmentMaterialLog,
  PAINTER_CHEMICAL_TYPE_OPTIONS,
  PAINTER_CHEMICAL_UOM_OPTIONS,
  PainterChemicalType,
  PainterChemicalUom,
  PainterChemicalCatalogMeta,
  buildPainterChemicalOptions,
  resolveJobCardInwardParts,
  aggregatePhysicalAssignmentMetrics,
  computeAssignmentBalance,
  evaluateAssignmentFloorCustodyGate,
  evaluateAssignmentProcessSequenceGate,
  getProcessStageOrderRank,
  isMrnAcceptedByProduction,
  getLocalIsoDate
} from '../types/portalTypes';
import { 
  Plus, 
  Trash2, 
  Save, 
  Layers, 
  CheckCircle2, 
  Clock, 
  History, 
  TrendingUp, 
  AlertCircle,
  Paintbrush,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Calendar,
  X,
  FileText,
  Download,
  ChevronDown,
  Lock,
  Unlock,
  Edit3,
  Tag,
  RotateCcw,
  AlertTriangle,
  Users,
  User,
  Rocket,
  FlaskConical,
  ArrowRightLeft,
  Search
} from 'lucide-react';
import { PaintkingDatePicker } from './PaintkingDatePicker';
import { PaintkingDateTimePicker } from './PaintkingDateTimePicker';
import { CustomCombobox, ComboboxOption } from './CustomCombobox';
import { TypeableDropdown } from './TypeableDropdown';
import { formatHelperName, formatPainterName, matchesPlant } from '../utils/portalAuth';
import { downloadStandardJobCardPdf, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { ReassignPainterModal } from './ReassignPainterModal';
import { DailyAssignmentModal } from './DailyAssignmentModal';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from './ListFilterBar';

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
    finalisedVendors,
    stockBatches,
    currentUser, 
    grnList, 
    jobCards, 
    painters, 
    paintingBooths,
    getPainterActiveJobCount,
    painterAssignments,
    assignmentMaterialLogs,
    materialRequisitions,
    createPainterAssignment,
    createPainterAssignmentsBatch,
    reassignPainterAssignment,
    requestAssignmentChemicals,
    addTargetToPainterAssignment,
    recordAssignmentStageOutput,
    openSuperAdminDeleteConfirm
  } = usePortalStore();

  const [viewMode, setViewMode] = useState<'PORTAL' | 'PRINT'>('PORTAL');

  // Metadata
  const isExistingCard = Boolean(initialData?.jobCardNo && jobCards.some(j => j.jobCardNo === initialData.jobCardNo));
  const docNo = initialData?.docNo || 'Doc No: 001';
  const revNo = initialData?.revNo || 'Rev.No: 01';
  const revDate = initialData?.revDate || getLocalIsoDate();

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
  const [issueDate] = useState<string>(initialData?.issueDate || getLocalIsoDate());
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
            materialType: 'PAINT',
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
              materialType: 'PAINT',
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
              materialType: 'PAINT',
              qty: paintLtr,
              uom: 'Litres',
              colour: shade || undefined
            },
            {
              materialName: '2K PU Hardener',
              materialType: 'HARDNER',
              qty: hardenerLtr,
              uom: 'Litres'
            },
            {
              materialName: 'PU Thinner 400 Solvent',
              materialType: 'THINNER',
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

  const [shiftLedgerTab, setShiftLedgerTab] = useState<'ACTIVE' | 'EXPIRED'>('ACTIVE');
  const [shiftSearchQuery, setShiftSearchQuery] = useState<string>('');
  const [isShiftFilterOpen, setIsShiftFilterOpen] = useState<boolean>(false);
  const [shiftFilters, setShiftFilters] = useState<ListFilterState>({ ...DEFAULT_LIST_FILTERS });

  // Selected Painter Shift opened in the Painter Details & Quantity Execution Popup Modal
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');

  // Inline Chemical Issue & Usage Update states inside Merged Tab 2
  const [showIssueChemDrawer, setShowIssueChemDrawer] = useState<boolean>(false);
  const [chemTargetAssignmentId, setChemTargetAssignmentId] = useState<string>('');
  const [chemName, setChemName] = useState<string>('');
  const [chemType, setChemType] = useState<PainterChemicalType>('PAINT');
  const [chemBatch, setChemBatch] = useState<string>('');
  const [chemSelectedGrn, setChemSelectedGrn] = useState<{
    batchId: string;
    grnNo: string;
    supplierBatchNo?: string;
    balanceQty?: number;
  } | null>(null);
  const [chemQty, setChemQty] = useState<number>(10);
  const [chemUom, setChemUom] = useState<PainterChemicalUom>('Litres');

  // Party Material Add-On Target Drawer (strictly unlocked when daily target is finished)
  const [showAddTargetDrawer, setShowAddTargetDrawer] = useState<boolean>(false);
  const [addTargetExtraQty, setAddTargetExtraQty] = useState<number>(500);
  const [addTargetExtraChems, setAddTargetExtraChems] = useState<PainterDailyMaterialAllocation[]>([]);
  const [addTargetError, setAddTargetError] = useState<string | null>(null);

  // 3-Tier Daily Assignment Modal inside JobCardModal
  const [showDailyAssignModal, setShowDailyAssignModal] = useState<boolean>(false);
  const [reassigningAssignment, setReassigningAssignment] = useState<PainterAssignment | null>(null);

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

  const chemicalCatalogOptions = useMemo(
    () =>
      buildPainterChemicalOptions(finalisedVendors || [], stockBatches || [], p =>
        matchesPlant(p, currentJcForModals.plant || activePlant)
      ),
    [finalisedVendors, stockBatches, currentJcForModals, activePlant]
  );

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
  const [selectedProductionDate, setSelectedProductionDate] = useState<string>('ALL');
  const [selectedPainterFilter, setSelectedPainterFilter] = useState<string>('ALL');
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

  const sortedJcAssignments = useMemo(
    () =>
      [...currentJcAssignments].sort((a, b) =>
        (b.assignmentDate || '').localeCompare(a.assignmentDate || '')
      ),
    [currentJcAssignments]
  );

  const activeJcShifts = useMemo(
    () => sortedJcAssignments.filter(a => a.status !== 'Expired'),
    [sortedJcAssignments]
  );

  const expiredJcShifts = useMemo(
    () => sortedJcAssignments.filter(a => a.status === 'Expired'),
    [sortedJcAssignments]
  );

  const shiftPainterFilterOptions = useMemo(
    () => Array.from(new Set(currentJcAssignments.map(a => a.painterName).filter(Boolean))).sort(),
    [currentJcAssignments]
  );

  const shiftPartFilterOptions = useMemo(
    () =>
      Array.from(
        new Set(
          currentJcAssignments
            .map(a => (a.partDescription || a.partCode || '').trim())
            .filter(Boolean)
        )
      )
        .sort()
        .map(v => ({ value: v, label: v })),
    [currentJcAssignments]
  );

  const matchesShiftQueryAndFilters = (
    asg: PainterAssignment,
    searchQuery: string,
    f: ListFilterState
  ) => {
    if (f.party !== 'ALL' && asg.painterName !== f.party) return false;
    if (!matchesDateRange(asg.assignmentDate, f.fromDate, f.toDate)) return false;
    const partLabel = (asg.partDescription || asg.partCode || '').trim();
    if (f.category !== 'ALL' && partLabel !== f.category) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hay = [
        asg.painterName,
        asg.partDescription,
        asg.partCode,
        asg.colorShade,
        asg.boothNumber,
        asg.assignmentDate
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const activeTab2Assignment = useMemo(() => {
    if (!selectedAssignmentId) return null;
    return currentJcAssignments.find(a => a.id === selectedAssignmentId || a.assignmentId === selectedAssignmentId) || null;
  }, [currentJcAssignments, selectedAssignmentId]);

  const openPainterDetailsModal = (assignmentId: string) => {
    setSelectedAssignmentId(assignmentId);
    setChemTargetAssignmentId(assignmentId);
    clearFormDraft(outputDraftKey);
    setShowOutputLogger(false);
    setShowIssueChemDrawer(false);
    setShowAddTargetDrawer(false);
  };

  const closePainterDetailsModal = () => {
    setSelectedAssignmentId('');
    setChemTargetAssignmentId('');
    clearFormDraft(outputDraftKey);
    setShowOutputLogger(false);
    setShowIssueChemDrawer(false);
    setShowAddTargetDrawer(false);
  };

  useEffect(() => {
    if (!activeTab2Assignment || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [activeTab2Assignment]);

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
        label: formatPainterName(p.name),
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
        label: formatPainterName(painterName),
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
      recordedBy: currentUser.name || '',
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
    const liveOk = aggregatePhysicalAssignmentMetrics(jcAsgs).completedOk;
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
      prodSupervisor: currentUser.name || ''
    };

    const resolvedFocusPainter =
      typeof painterOverride === 'string'
        ? painterOverride
        : activeTab2Assignment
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

  const hydratedWizardDraftKeyRef = useRef<string | null>(null);
  const wizardDraftKey = `jobcard_wizard::${initialData?.jobCardNo || 'new'}`;

  // Sync initialData when modal opens
  useEffect(() => {
    if (!isOpen) {
      hydratedWizardDraftKeyRef.current = null;
      return;
    }

    const baseKey = initialData?.jobCardNo || 'new';
    const fullDraftKey = `jobcard_wizard::${baseKey}`;
    if (hydratedWizardDraftKeyRef.current === fullDraftKey) return;

    if (initialData) {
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
    } else {
      setJobCardNo(getNextUniqueJobCardNo());
      setInitialPainterAllocs([]);
    }

    const savedWizard = readFormDraft<{
      currentStep?: number;
      selectedGrnNo?: string;
      customer?: string;
      wNo?: string;
      processType?: string;
      partCode?: string;
      partDescription?: string;
      orderLineItems?: JobCardOrderLineItem[];
      targetQty?: number;
      dailyTargetQty?: number;
      batchColor?: string;
      painterName?: string;
      assignedPainterId?: string;
      dept?: string;
      deadlineDate?: string;
      deadlineTime?: string;
      slaHours?: number;
      initialPainterAllocs?: typeof initialPainterAllocs;
    }>(fullDraftKey);
    if (savedWizard && !isExistingCard) {
      if (typeof savedWizard.currentStep === 'number') setCurrentStep(savedWizard.currentStep);
      if (typeof savedWizard.selectedGrnNo === 'string') setSelectedGrnNo(savedWizard.selectedGrnNo);
      if (typeof savedWizard.customer === 'string') setCustomer(savedWizard.customer);
      if (typeof savedWizard.wNo === 'string') setWNo(savedWizard.wNo);
      if (typeof savedWizard.processType === 'string') setProcessType(savedWizard.processType);
      if (typeof savedWizard.partCode === 'string') setPartCode(savedWizard.partCode);
      if (typeof savedWizard.partDescription === 'string') setPartDescription(savedWizard.partDescription);
      if (Array.isArray(savedWizard.orderLineItems)) setOrderLineItems(savedWizard.orderLineItems);
      if (typeof savedWizard.targetQty === 'number') setTargetQty(savedWizard.targetQty);
      if (typeof savedWizard.dailyTargetQty === 'number') setDailyTargetQty(savedWizard.dailyTargetQty);
      if (typeof savedWizard.batchColor === 'string') setBatchColor(savedWizard.batchColor);
      if (typeof savedWizard.painterName === 'string') setPainterName(savedWizard.painterName);
      if (typeof savedWizard.assignedPainterId === 'string') setAssignedPainterId(savedWizard.assignedPainterId);
      if (typeof savedWizard.dept === 'string') setDept(savedWizard.dept);
      if (typeof savedWizard.deadlineDate === 'string') setDeadlineDate(savedWizard.deadlineDate);
      if (typeof savedWizard.deadlineTime === 'string') setDeadlineTime(savedWizard.deadlineTime);
      if (typeof savedWizard.slaHours === 'number') setSlaHours(savedWizard.slaHours);
      if (Array.isArray(savedWizard.initialPainterAllocs)) setInitialPainterAllocs(savedWizard.initialPainterAllocs);
    }

    hydratedWizardDraftKeyRef.current = fullDraftKey;
  }, [initialData, isOpen, grnList]);

  useEffect(() => {
    if (!isOpen || isExistingCard || hydratedWizardDraftKeyRef.current !== wizardDraftKey) return;
    writeFormDraft(wizardDraftKey, {
      currentStep,
      selectedGrnNo,
      customer,
      wNo,
      processType,
      partCode,
      partDescription,
      orderLineItems,
      targetQty,
      dailyTargetQty,
      batchColor,
      painterName,
      assignedPainterId,
      dept,
      deadlineDate,
      deadlineTime,
      slaHours,
      initialPainterAllocs,
    });
  }, [
    isOpen,
    isExistingCard,
    wizardDraftKey,
    currentStep,
    selectedGrnNo,
    customer,
    wNo,
    processType,
    partCode,
    partDescription,
    orderLineItems,
    targetQty,
    dailyTargetQty,
    batchColor,
    painterName,
    assignedPainterId,
    dept,
    deadlineDate,
    deadlineTime,
    slaHours,
    initialPainterAllocs,
  ]);

  // Sub-drawer draft persistence inside Tab 2 Painter Details Modal
  const outputDraftKey = `jobcard_output::${jobCardNo || 'jc'}::${selectedAssignmentId || 'default'}`;
  const hydratedOutputDraftRef = useRef<string | null>(null);
  useEffect(() => {
    if (!showOutputLogger) {
      hydratedOutputDraftRef.current = null;
      return;
    }
    if (hydratedOutputDraftRef.current === outputDraftKey) return;
    const saved = readFormDraft<{
      selectedStage?: CoatingProcessStage;
      logPiecesSprayed?: number;
      logGoodPieces?: number;
      logReworkPieces?: number;
      logRejectPieces?: number;
      logDefectCategory?: DefectCategory;
      logDefectReason?: string;
      logReworkAction?: string;
      logTimeInput?: string;
      logRemarksInput?: string;
    }>(outputDraftKey);
    if (saved) {
      if (saved.selectedStage) setSelectedStage(saved.selectedStage);
      if (typeof saved.logPiecesSprayed === 'number') setLogPiecesSprayed(saved.logPiecesSprayed);
      if (typeof saved.logGoodPieces === 'number') setLogGoodPieces(saved.logGoodPieces);
      if (typeof saved.logReworkPieces === 'number') setLogReworkPieces(saved.logReworkPieces);
      if (typeof saved.logRejectPieces === 'number') setLogRejectPieces(saved.logRejectPieces);
      if (saved.logDefectCategory) setLogDefectCategory(saved.logDefectCategory);
      if (typeof saved.logDefectReason === 'string') setLogDefectReason(saved.logDefectReason);
      if (typeof saved.logReworkAction === 'string') setLogReworkAction(saved.logReworkAction);
      if (typeof saved.logTimeInput === 'string') setLogTimeInput(saved.logTimeInput);
      if (typeof saved.logRemarksInput === 'string') setLogRemarksInput(saved.logRemarksInput);
    }
    hydratedOutputDraftRef.current = outputDraftKey;
  }, [showOutputLogger, outputDraftKey]);

  useEffect(() => {
    if (!showOutputLogger || hydratedOutputDraftRef.current !== outputDraftKey) return;
    writeFormDraft(outputDraftKey, {
      selectedStage,
      logPiecesSprayed,
      logGoodPieces,
      logReworkPieces,
      logRejectPieces,
      logDefectCategory,
      logDefectReason,
      logReworkAction,
      logTimeInput,
      logRemarksInput,
    });
  }, [
    showOutputLogger,
    outputDraftKey,
    selectedStage,
    logPiecesSprayed,
    logGoodPieces,
    logReworkPieces,
    logRejectPieces,
    logDefectCategory,
    logDefectReason,
    logReworkAction,
    logTimeInput,
    logRemarksInput,
  ]);

  const chemDrawerDraftKey = `jobcard_chem::${jobCardNo || 'jc'}::${selectedAssignmentId || 'default'}`;
  const hydratedChemDraftRef = useRef<string | null>(null);
  useEffect(() => {
    if (!showIssueChemDrawer) {
      hydratedChemDraftRef.current = null;
      return;
    }
    if (hydratedChemDraftRef.current === chemDrawerDraftKey) return;
    const saved = readFormDraft<{
      chemName?: string;
      chemType?: PainterChemicalType;
      chemBatch?: string;
      chemSelectedGrn?: typeof chemSelectedGrn;
      chemQty?: number;
      chemUom?: PainterChemicalUom;
    }>(chemDrawerDraftKey);
    if (saved) {
      if (typeof saved.chemName === 'string') setChemName(saved.chemName);
      if (saved.chemType) setChemType(saved.chemType);
      if (typeof saved.chemBatch === 'string') setChemBatch(saved.chemBatch);
      if (saved.chemSelectedGrn !== undefined) setChemSelectedGrn(saved.chemSelectedGrn);
      if (typeof saved.chemQty === 'number') setChemQty(saved.chemQty);
      if (saved.chemUom) setChemUom(saved.chemUom);
    }
    hydratedChemDraftRef.current = chemDrawerDraftKey;
  }, [showIssueChemDrawer, chemDrawerDraftKey]);

  useEffect(() => {
    if (!showIssueChemDrawer || hydratedChemDraftRef.current !== chemDrawerDraftKey) return;
    writeFormDraft(chemDrawerDraftKey, {
      chemName,
      chemType,
      chemBatch,
      chemSelectedGrn,
      chemQty,
      chemUom,
    });
  }, [showIssueChemDrawer, chemDrawerDraftKey, chemName, chemType, chemBatch, chemSelectedGrn, chemQty, chemUom]);

  const addTargetDraftKey = `jobcard_target::${jobCardNo || 'jc'}::${selectedAssignmentId || 'default'}`;
  const hydratedAddTargetRef = useRef<string | null>(null);
  useEffect(() => {
    if (!showAddTargetDrawer) {
      hydratedAddTargetRef.current = null;
      return;
    }
    if (hydratedAddTargetRef.current === addTargetDraftKey) return;
    const saved = readFormDraft<{
      addTargetExtraQty?: number;
      addTargetExtraChems?: PainterDailyMaterialAllocation[];
    }>(addTargetDraftKey);
    if (saved) {
      if (typeof saved.addTargetExtraQty === 'number') setAddTargetExtraQty(saved.addTargetExtraQty);
      if (Array.isArray(saved.addTargetExtraChems)) setAddTargetExtraChems(saved.addTargetExtraChems);
    }
    hydratedAddTargetRef.current = addTargetDraftKey;
  }, [showAddTargetDrawer, addTargetDraftKey]);

  useEffect(() => {
    if (!showAddTargetDrawer || hydratedAddTargetRef.current !== addTargetDraftKey) return;
    writeFormDraft(addTargetDraftKey, {
      addTargetExtraQty,
      addTargetExtraChems,
    });
  }, [showAddTargetDrawer, addTargetDraftKey, addTargetExtraQty, addTargetExtraChems]);

  useEffect(() => {
    if (!showUsageModal || !selectedMatForUsage) return;
    writeFormDraft(`jobcard_usage::${jobCardNo || 'jc'}::${selectedMatForUsage.id || selectedMatForUsage.itemDescription}`, {
      usageConsumedInput,
      usageRemarkInput,
    });
  }, [showUsageModal, selectedMatForUsage, jobCardNo, usageConsumedInput, usageRemarkInput]);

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

  const getShiftBatchGroupKey = (a: PainterAssignment) => {
    const isExp = a.status === 'Expired';
    const batchId = (a.allocationBatchId || '').trim();
    if (batchId) return `batch__${batchId}__${isExp ? 'EXP' : 'ACT'}`;
    const pKey = (a.painterName || '').trim().toLowerCase();
    const dKey = (a.assignmentDate || '').trim();
    const procKey = (a.processStage || '').trim().toLowerCase();
    return `${pKey}__${dKey}__${procKey}`;
  };

  const summarizeShiftBatch = (items: PainterAssignment[]) => {
    const uniquePainters: string[] = [];
    const seenPainters = new Set<string>();
    const uniqueProcesses: string[] = [];
    const seenProcs = new Set<string>();
    const uniqueHelpers: string[] = [];
    const seenHelpers = new Set<string>();
    const uniqueBooths: string[] = [];
    const seenBooths = new Set<string>();

    items.forEach(a => {
      const pName = formatPainterName(a.painterName);
      if (pName && !seenPainters.has(pName.toLowerCase())) {
        seenPainters.add(pName.toLowerCase());
        uniquePainters.push(pName);
      }
      const proc = (a.processStage || '').trim();
      if (proc && !seenProcs.has(proc.toLowerCase())) {
        seenProcs.add(proc.toLowerCase());
        uniqueProcesses.push(proc);
      }
      const hName = a.helperName ? formatHelperName(a.helperName) : '';
      if (hName && !seenHelpers.has(hName.toLowerCase())) {
        seenHelpers.add(hName.toLowerCase());
        uniqueHelpers.push(hName);
      }
      const booth = (a.boothNumber || (a as { boothNo?: string }).boothNo || '').split('(')[0].trim();
      if (booth && !seenBooths.has(booth.toLowerCase())) {
        seenBooths.add(booth.toLowerCase());
        uniqueBooths.push(booth);
      }
    });

    const getModelGroupKey = (a: PainterAssignment) =>
      `${(a.partCode || a.partDescription || 'substrate').trim().toLowerCase()}__${(a.colorShade || 'Standard').trim().toLowerCase()}`;

    const modelMap = new Map<
      string,
      {
        key: string;
        partTitle: string;
        rawCode: string;
        hasValidCode: boolean;
        shadeLabel: string;
        items: { item: PainterAssignment; m: ReturnType<typeof getAssignmentLiveMetrics> }[];
      }
    >();

    items.forEach(item => {
      const key = getModelGroupKey(item);
      const m = getAssignmentLiveMetrics(item);
      const existing = modelMap.get(key);
      if (existing) {
        existing.items.push({ item, m });
      } else {
        const partTitle = item.partDescription || item.partCode || 'Substrate Component';
        const rawCode = (item.partCode || '').trim();
        const hasValidCode = rawCode !== '' && rawCode.toUpperCase() !== 'N/A' && rawCode !== partTitle;
        const shadeLabel = (item.colorShade || '').trim() || 'Standard';
        modelMap.set(key, {
          key,
          partTitle,
          rawCode,
          hasValidCode,
          shadeLabel,
          items: [{ item, m }]
        });
      }
    });

    const modelGroups = Array.from(modelMap.values()).map(mg => {
      mg.items.sort(
        (a, b) =>
          getProcessStageOrderRank(a.item.processStage) -
          getProcessStageOrderRank(b.item.processStage)
      );
      const byProc = new Map<string, { target: number; good: number; rework: number; scrap: number; pending: number }>();
      mg.items.forEach(({ item, m }) => {
        const procKey = (item.processStage || 'default').trim().toLowerCase() || 'default';
        const prev = byProc.get(procKey) || { target: 0, good: 0, rework: 0, scrap: 0, pending: 0 };
        prev.target += Number(item.dailyTargetQty || 0);
        prev.good += m.completedGood;
        prev.rework += m.rework;
        prev.scrap += m.scrap;
        prev.pending += m.pending;
        byProc.set(procKey, prev);
      });

      const procList = Array.from(byProc.values());
      const modelTarget = procList.reduce((mx, p) => Math.max(mx, p.target), 0);
      const modelCompletedGood =
        procList.length <= 1
          ? procList[0]?.good || 0
          : Math.min(...procList.map(p => p.good));
      const modelRework = procList.reduce((s, p) => s + p.rework, 0);
      const modelScrap = procList.reduce((s, p) => s + p.scrap, 0);
      const modelPending = procList.reduce((mx, p) => Math.max(mx, p.pending), 0);

      return {
        ...mg,
        modelTarget,
        modelCompletedGood,
        modelRework,
        modelScrap,
        modelPending
      };
    });

    const painterProcMap = new Map<
      string,
      {
        key: string;
        painterLabel: string;
        processStage: string;
        target: number;
        completedGood: number;
        pending: number;
        primaryAssignment: PainterAssignment;
      }
    >();
    items.forEach(item => {
      const pLabel = formatPainterName(item.painterName);
      const proc = (item.processStage || 'Assigned Process').trim();
      const k = `${pLabel.toLowerCase()}__${proc.toLowerCase()}`;
      const m = getAssignmentLiveMetrics(item);
      const prev = painterProcMap.get(k);
      if (prev) {
        prev.target += Number(item.dailyTargetQty || 0);
        prev.completedGood += m.completedGood;
        prev.pending += m.pending;
      } else {
        painterProcMap.set(k, {
          key: k,
          painterLabel: pLabel,
          processStage: proc,
          target: Number(item.dailyTargetQty || 0),
          completedGood: m.completedGood,
          pending: m.pending,
          primaryAssignment: item
        });
      }
    });

    const totalTarget = modelGroups.reduce((s, mg) => s + mg.modelTarget, 0);
    const totalCompletedGood = modelGroups.reduce((s, mg) => s + mg.modelCompletedGood, 0);
    const totalRework = modelGroups.reduce((s, mg) => s + mg.modelRework, 0);
    const totalScrap = modelGroups.reduce((s, mg) => s + mg.modelScrap, 0);
    const totalPending = modelGroups.reduce((s, mg) => s + mg.modelPending, 0);
    const uniqueShadesCount = new Set(
      items.map(i => (i.colorShade || '').trim()).filter(Boolean)
    ).size;

    return {
      uniquePainters,
      uniqueProcesses: uniqueProcesses.slice().sort(
        (a, b) => getProcessStageOrderRank(a) - getProcessStageOrderRank(b)
      ),
      uniqueHelpers,
      uniqueBooths,
      modelGroups,
      painterProcessSummaries: Array.from(painterProcMap.values()).sort(
        (a, b) =>
          getProcessStageOrderRank(a.processStage) - getProcessStageOrderRank(b.processStage)
      ),
      totalTarget,
      totalCompletedGood,
      totalRework,
      totalScrap,
      totalPending,
      uniqueShadesCount,
      getModelGroupKey
    };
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
          const pKey = (asg.processStage || 'default').trim().toLowerCase() || 'default';
          acc.goodByProc.set(pKey, Number(acc.goodByProc.get(pKey) || 0) + m.completedGood);
          acc.reworkByProc.set(pKey, Number(acc.reworkByProc.get(pKey) || 0) + m.rework);
          acc.scrapByProc.set(pKey, Number(acc.scrapByProc.get(pKey) || 0) + m.scrap);
          return acc;
        },
        {
          goodByProc: new Map<string, number>(),
          reworkByProc: new Map<string, number>(),
          scrapByProc: new Map<string, number>()
        }
      );
      const maxVal = (m: Map<string, number>) => (m.size > 0 ? Math.max(...Array.from(m.values())) : 0);
      const aggGood = maxVal(agg.goodByProc);
      const aggRework = maxVal(agg.reworkByProc);
      const aggScrap = maxVal(agg.scrapByProc);
      const remaining = Math.max(0, targetQty - aggGood - aggScrap);
      const totalProcessed = aggGood + aggRework + aggScrap;
      return {
        good: aggGood,
        rework: aggRework,
        scrap: aggScrap,
        remaining,
        progressPct: targetQty > 0 ? Math.min(100, Math.round((aggGood / targetQty) * 100)) : 0,
        reworkPct: totalProcessed > 0 ? ((aggRework / totalProcessed) * 100).toFixed(1) : '0.0',
        scrapPct: totalProcessed > 0 ? ((aggScrap / totalProcessed) * 100).toFixed(1) : '0.0'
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
  const totalAchievedPercent = masterMetrics.progressPct;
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
    // EOD Single-Entry Flow: allow logging remaining pending balance capped by upstream coating process
    const live = getAssignmentLiveMetrics(asg);
    const ownMax = Math.max(0, asg.dailyTargetQty - live.completedGood - live.scrap);
    const seqScope = currentJcAssignments.length > 0 ? currentJcAssignments : painterAssignments;
    const seqGate = evaluateAssignmentProcessSequenceGate(asg, seqScope, getAssignmentLiveMetrics);
    return Math.min(ownMax, seqGate.unlockedRemaining);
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

  const handleSelectStage = (stageKey: CoatingProcessStage, assignmentOverride?: PainterAssignment | null) => {
    setSelectedStage(stageKey);
    const targetAsg = assignmentOverride !== undefined ? assignmentOverride : activeTab2Assignment;
    let maxForStage = 0;
    if (targetAsg) {
      maxForStage = getAssignmentStageMaxAllowed(targetAsg, stageKey);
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

  const handleApplyPresetDeadline = (presetHours: number) => {
    setSlaHours(presetHours);
    const target = new Date(Date.now() + presetHours * 3600000);
    setDeadlineDate(target.toISOString().split('T')[0]);
    setDeadlineTime(target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  // Helpers to normalize and match date strings reliably across ISO YYYY-MM-DD and DD-MM-YYYY
  const normalizeToIsoDate = (dStr?: string): string => {
    if (!dStr) return '';
    const trimmed = dStr.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parts = trimmed.split('-');
    if (parts.length === 3 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
    return trimmed;
  };

  const doesLogMatchDate = (log: JobCardProductionProgressLog, targetDate: string): boolean => {
    if (!targetDate || targetDate === 'ALL') return true;
    const isoTarget = normalizeToIsoDate(targetDate);
    if (log.timestamp && normalizeToIsoDate(log.timestamp.slice(0, 10)) === isoTarget) return true;
    if (log.dateLabel && normalizeToIsoDate(log.dateLabel) === isoTarget) return true;
    return false;
  };

  // Extract all distinct working dates for this Job Card (for Date Filter)
  const productionDates = useMemo(() => {
    const dates = new Set<string>();
    if (initialData?.issueDate) dates.add(normalizeToIsoDate(initialData.issueDate));
    if (initialData?.createdAt) dates.add(normalizeToIsoDate(initialData.createdAt.split('T')[0]));
    if (liveProgressLogs && liveProgressLogs.length > 0) {
      liveProgressLogs.forEach(l => {
        if (l.dateLabel) dates.add(normalizeToIsoDate(l.dateLabel));
        else if (l.timestamp) dates.add(normalizeToIsoDate(l.timestamp.split('T')[0]));
      });
    }
    if (initialData?.dailyProductionHistory && initialData.dailyProductionHistory.length > 0) {
      initialData.dailyProductionHistory.forEach(d => {
        if (d.date) dates.add(normalizeToIsoDate(d.date));
      });
    }
    const todayStr = new Date().toISOString().split('T')[0];
    dates.add(todayStr);
    return Array.from(dates).filter(Boolean).sort().reverse();
  }, [initialData, liveProgressLogs]);

  // Selected Date Breakdown Summary
  const selectedDateSummary = useMemo(() => {
    if (selectedProductionDate === 'ALL') return null;
    const isoSelected = normalizeToIsoDate(selectedProductionDate);
    const dateLogs = liveProgressLogs.filter(l => doesLogMatchDate(l, isoSelected));
    const dayHistory = initialData?.dailyProductionHistory?.find(d => normalizeToIsoDate(d.date) === isoSelected);
    const dayCompleted = dateLogs.reduce((s, l) => s + (l.piecesCompleted || 0), 0) || dayHistory?.goodPieces || 0;
    const dayRejects = dateLogs.reduce((s, l) => s + (l.reworkPieces || 0) + (l.scrapPieces || 0), 0) || dayHistory?.scrapPieces || 0;
    const dayTarget = dayHistory?.dailyTarget || dailyTargetQty || (targetQty <= 1000 ? targetQty : 1000);
    const dayReturned = dayHistory?.returnedPieces || 0;

    return {
      date: isoSelected,
      target: dayTarget,
      completed: dayCompleted,
      rejects: dayRejects,
      returned: dayReturned,
      achievement: dayTarget > 0 ? Math.min(100, Math.round((dayCompleted / dayTarget) * 100)) : 0
    };
  }, [selectedProductionDate, liveProgressLogs, initialData, dailyTargetQty, targetQty]);

  // Only Company Consumables (Paints, Thinners, Hardeners, Clear Lacquers) — never fabricate fake items
  const companyMaterials = useMemo(() => {
    return sanitizeCompanyMaterials(issuedMaterials, initialData?.partDescription || partDescription);
  }, [issuedMaterials, initialData, partDescription]);

  // Handle Update Material Usage on Floor
  const handleOpenUpdateUsage = (mat: IssuedMaterialItem) => {
    setSelectedMatForUsage(mat);
    const saved = readFormDraft<{ usageConsumedInput?: number; usageRemarkInput?: string }>(
      `jobcard_usage::${jobCardNo || 'jc'}::${mat.id || mat.itemDescription}`
    );
    setUsageConsumedInput(saved?.usageConsumedInput !== undefined ? saved.usageConsumedInput : (mat.consumedQty !== undefined ? mat.consumedQty : 0));
    setUsageRemarkInput(typeof saved?.usageRemarkInput === 'string' ? saved.usageRemarkInput : (mat.remark || ''));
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
    clearFormDraft(`jobcard_usage::${jobCardNo || 'jc'}::${selectedMatForUsage.id || selectedMatForUsage.itemDescription}`);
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

    const targetAssignment = activeTab2Assignment;
    if (targetAssignment) {
      if (targetAssignment.status === 'Expired') {
        setToastMessage('Expired job/shift par EOD output update nahi ho sakta.');
        setTimeout(() => setToastMessage(null), 5000);
        return;
      }
      const custodyGate = evaluateAssignmentFloorCustodyGate(targetAssignment, materialRequisitions);
      if (!custodyGate.allowed) {
        setToastMessage(
          custodyGate.reason ||
            'Material must be dispatched by Store and accepted by Production before updating EOD output.'
        );
        setTimeout(() => setToastMessage(null), 5000);
        return;
      }

      const stageSaveResult = recordAssignmentStageOutput(
        targetAssignment.id,
        selectedStage,
        logGoodPieces,
        logReworkPieces,
        logRejectPieces
      );
      if (!stageSaveResult.success) {
        setToastMessage(
          stageSaveResult.error ||
            'Material must be dispatched by Store and accepted by Production before updating EOD output.'
        );
        setTimeout(() => setToastMessage(null), 5000);
        return;
      }
    }

    const now = new Date();
    const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeFormatted = logTimeInput || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    const isFinalStage = selectedStage === 'stage_3_topcoat';
    const coatSummary = targetAssignment?.processStage || activeStageConfig.shortLabel;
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
      recordedBy: currentUser.name || '',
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

    clearFormDraft(outputDraftKey);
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
        recordedBy: currentUser.name || '',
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
          recordedBy: currentUser.name || '',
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
      
      storeIncharge: initialData?.storeIncharge || currentUser.name || '',
      prodSupervisor: currentUser.name || '',
      approvedBy: initialData?.approvedBy || currentUser.name || ''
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

    clearFormDraft(wizardDraftKey);
    onClose();
  };

  // =========================================================================
  // RENDER DEDICATED DAILY PRODUCTION & CHEMICAL CONSUMPTION LEDGER
  // =========================================================================
  const renderDailyLedgerContent = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    const activeDateStr = selectedProductionDate === 'ALL' ? null : normalizeToIsoDate(selectedProductionDate);
    const dateLogs = liveProgressLogs
      .filter(l => doesLogMatchDate(l, selectedProductionDate))
      .filter(l => selectedPainterFilter === 'ALL' || (l.painterName && l.painterName.trim().toLowerCase() === selectedPainterFilter.trim().toLowerCase()));

    // Filtered painter assignments & logs for selected painter
    const activePainterAssignment = currentJcAssignments.find(a => 
      selectedPainterFilter !== 'ALL' && a.painterName.trim().toLowerCase() === selectedPainterFilter.trim().toLowerCase()
    );

    // Dynamic metrics based on selected painter & date
    const painterTargetPcs = selectedPainterFilter !== 'ALL' 
      ? (activePainterAssignment?.dailyTargetQty || dailyTargetQty)
      : (selectedDateSummary ? selectedDateSummary.target : targetQty);

    const painterGoodPcs = selectedPainterFilter !== 'ALL'
      ? dateLogs.reduce((s, l) => s + (l.goodPieces || l.piecesCompleted || 0), 0)
      : (selectedDateSummary ? selectedDateSummary.completed : currentGoodQty);

    const painterRejectPcs = selectedPainterFilter !== 'ALL'
      ? dateLogs.reduce((s, l) => s + (l.reworkPieces || 0) + (l.scrapPieces || 0), 0)
      : (selectedDateSummary ? selectedDateSummary.rejects : currentRejectQty);

    const painterScrapPcs = selectedPainterFilter !== 'ALL'
      ? dateLogs.reduce((s, l) => s + (l.scrapPieces || 0), 0)
      : currentRejectQty;

    const painterReworkPcs = selectedPainterFilter !== 'ALL'
      ? dateLogs.reduce((s, l) => s + (l.reworkPieces || 0), 0)
      : currentReworkQty;

    const painterRemainingPcs = Math.max(0, painterTargetPcs - painterGoodPcs - painterScrapPcs);
    const painterAchievedPct = painterTargetPcs > 0 ? Math.min(100, Math.round((painterGoodPcs / painterTargetPcs) * 100)) : 0;
    const painterScrapPct = painterTargetPcs > 0 ? ((painterScrapPcs / painterTargetPcs) * 100).toFixed(1) : '0.0';

    return (
      <div className="space-y-5">
        {/* Top Control Bar: Shift Identity */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#faf7ed] via-white to-white rounded-[22px] border border-[#f4e5be] shadow-2xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center text-[#8a6521] shrink-0">
              <Calendar className="w-5 h-5 text-[#8a6521]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521] font-mono">
                  Daily Shift Production & Chemicals Ledger
                </span>
                <span className="px-2 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                  {productionDates.length} Working {productionDates.length === 1 ? 'Date' : 'Dates'} Recorded
                </span>
                {selectedPainterFilter !== 'ALL' && (
                  <span className="px-2 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    Filtered by Painter: {selectedPainterFilter}
                  </span>
                )}
              </div>
              <h3 className="font-serif font-normal text-base sm:text-lg text-[#17191c] mt-0.5">
                {activeDateStr ? `Working Date Log: ${activeDateStr}` : 'Cumulative Production & Chemical Consumption Overview'}
              </h3>
            </div>
          </div>
        </div>

        {/* Filters Bar: Date Selector & Painter Selector */}
        <div className="p-4 bg-white rounded-[22px] border border-[#ececec] flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          {/* Left: Date Picker & Quick Date Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#777b86]">
              Working Date:
            </span>
            <div className="w-44">
              <PaintkingDatePicker
                value={selectedProductionDate === 'ALL' ? '' : selectedProductionDate}
                onChange={(dateVal) => setSelectedProductionDate(dateVal || 'ALL')}
                placeholder="Pick Date 📅"
                highlightedDates={productionDates}
                className="bg-[#fafafb] border-[#dcdfe4] shadow-2xs text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setSelectedProductionDate('ALL')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs ${
                selectedProductionDate === 'ALL'
                  ? 'bg-[#17191c] text-white'
                  : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
              }`}
            >
              All Dates
            </button>
            {productionDates.slice(0, 3).map(date => {
              const isSelected = activeDateStr === date;
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelectedProductionDate(date)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs ${
                    isSelected
                      ? 'bg-[#8a6521] text-white'
                      : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-emerald-500'}`} />
                  <span>{date}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Painter Filter Selector */}
          <div className="flex items-center gap-2 flex-wrap pt-2 md:pt-0 border-t md:border-t-0 border-[#ececec]">
            <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#8a6521] flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#c09748]" />
              <span>Filter Painter:</span>
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedPainterFilter('ALL')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs ${
                  selectedPainterFilter === 'ALL'
                    ? 'bg-[#8a6521] text-white'
                    : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                }`}
              >
                All Painters ({jcPainters.length})
              </button>
              {jcPainters.map(p => {
                const isSelected = selectedPainterFilter === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSelectedPainterFilter(p)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs ${
                      isSelected
                        ? 'bg-[#17191c] text-white shadow-xs'
                        : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                    }`}
                  >
                    <span>{formatPainterName(p)}</span>
                    {activePainterAssignment && activePainterAssignment.painterName === p && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4 Quantitative Output Milestone Cards (Filtered by Date and Painter) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-[20px] border border-[#ececec] shadow-xs text-center space-y-1">
            <span className="text-[10px] text-[#777b86] uppercase font-mono font-bold block">
              {selectedPainterFilter !== 'ALL' ? `${selectedPainterFilter.split(' ')[0]}'s Target` : 'Allocated Target'}
            </span>
            <span className="font-mono font-bold text-xl text-[#17191c] block">
              {painterTargetPcs.toLocaleString('en-IN')} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
            </span>
            <span className="text-[10.5px] text-[#777b86] block font-mono">
              {selectedPainterFilter !== 'ALL' ? 'Painter Target Quota' : (selectedDateSummary ? 'Shift Quota' : 'Total Base Target')}
            </span>
          </div>

          <div className="bg-emerald-50/80 p-4 rounded-[20px] border border-emerald-200 shadow-xs text-center space-y-1">
            <span className="text-[10px] text-emerald-800 uppercase font-mono font-bold block">Finished Good Output</span>
            <span className="font-mono font-bold text-xl text-emerald-700 block">
              {painterGoodPcs.toLocaleString('en-IN')} <span className="text-xs font-normal text-emerald-800">Pcs</span>
            </span>
            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {painterAchievedPct}% Achieved
            </span>
          </div>

          <div className="bg-rose-50/80 p-4 rounded-[20px] border border-rose-200 shadow-xs text-center space-y-1">
            <span className="text-[10px] text-rose-800 uppercase font-mono font-bold block">Defects & Rejection</span>
            <span className="font-mono font-bold text-xl text-rose-700 block">
              {painterRejectPcs.toLocaleString('en-IN')} <span className="text-xs font-normal text-rose-800">Pcs</span>
            </span>
            <span className="text-[10.5px] text-rose-800 block font-mono">{painterScrapPct}% Defect Rate</span>
          </div>

          <div className="bg-amber-50/80 p-4 rounded-[20px] border border-amber-200 shadow-xs text-center space-y-1">
            <span className="text-[10px] text-amber-800 uppercase font-mono font-bold block">Remaining Floor WIP</span>
            <span className="font-mono font-bold text-xl text-amber-900 block">
              {painterRemainingPcs.toLocaleString('en-IN')} <span className="text-xs font-normal text-amber-800">Pcs</span>
            </span>
            <span className="text-[10.5px] text-amber-800 block font-mono">To Be Finished</span>
          </div>
        </div>

        {/* Company Materials / Chemicals Consumed Section */}
        <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#c09748]" />
                <h4 className="font-serif font-normal text-base sm:text-lg text-[#17191c]">
                  Company Chemicals & Consumables Consumed
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                  {activeDateStr ? `Date: ${activeDateStr}` : 'Cumulative (All Dates)'}
                </span>
              </div>
              <p className="text-xs text-[#777b86] mt-0.5">
                Exact paints, thinners, and hardeners consumed by painter {selectedPainterFilter !== 'ALL' ? formatPainterName(selectedPainterFilter) : formatPainterName(painterName, 'Operator')} on the floor.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {companyMaterials.map((m, idx) => {
              let consumedVal = 0;
              if (activeDateStr) {
                const dayRecord = initialData?.dailyProductionHistory?.find(d => normalizeToIsoDate(d.date) === activeDateStr);
                const dayMat = dayRecord?.materialsConsumed?.find(mc => mc.materialId === m.id || mc.itemDescription === m.itemDescription);
                if (dayMat) {
                  consumedVal = dayMat.consumedQty;
                } else if (selectedDateSummary && selectedDateSummary.completed > 0) {
                  const ratio = targetQty > 0 ? (selectedDateSummary.completed / targetQty) : 0.5;
                  consumedVal = Number(((m.qty * ratio) || (m.materialType === 'paint' ? 4 : 1.5)).toFixed(2));
                }
              } else {
                consumedVal = m.consumedQty || 0;
              }

              const totalIssued = m.qty || 0;
              const floorBal = m.floorBalanceQty !== undefined ? m.floorBalanceQty : Math.max(0, Number((totalIssued - (m.consumedQty || 0)).toFixed(2)));
              const pctUsed = totalIssued > 0 ? Math.min(100, Math.round(((m.consumedQty || 0) / totalIssued) * 100)) : 0;

              return (
                <div key={m.id || idx} className="p-4 rounded-[18px] bg-[#fafafb] border border-[#ececec] space-y-3 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-xs sm:text-sm text-[#17191c]">{m.itemDescription}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                          {m.materialType?.toUpperCase() || 'CHEMICAL'}
                        </span>
                        <span className="text-[10px] text-[#777b86] font-mono">{m.colour || 'Clear / Spec'}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[9.5px] text-[#777b86] uppercase font-mono block">
                        {activeDateStr ? 'Date Consumed' : 'Total Consumed'}
                      </span>
                      <span className="font-mono font-bold text-base text-[#8a6521]">
                        {consumedVal} {m.uom}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#ececec] flex items-center justify-between text-xs text-[#777b86]">
                    <span>Store Issued: <strong className="font-mono text-[#17191c] font-bold">{totalIssued} {m.uom}</strong></span>
                    <span>Floor Balance: <strong className="font-mono text-emerald-800 font-bold">{floorBal} {m.uom}</strong></span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-mono text-[#777b86]">
                      <span>Cumulative Usage</span>
                      <span>{pctUsed}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-gray-200 overflow-hidden">
                      <div 
                        className="h-full bg-[#c09748] rounded-full transition-all"
                        style={{ width: `${pctUsed}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Date-wise Shift Batches Logged */}
        <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#ececec]">
            <div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#c09748]" />
                <h4 className="font-serif font-normal text-base sm:text-lg text-[#17191c]">
                  Shop Floor Time-Slot Batches Logged
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                  {dateLogs.length} {dateLogs.length === 1 ? 'Batch' : 'Batches'}
                </span>
              </div>
              <p className="text-xs text-[#777b86] mt-0.5">
                Individual coating runs, ISO defect entries & corrective actions recorded for this date.
              </p>
            </div>
          </div>

          {dateLogs.length === 0 ? (
            <div className="p-6 rounded-[18px] bg-[#fafafb] border border-[#ececec] text-center text-xs text-[#777b86] space-y-1">
              <History className="w-6 h-6 text-[#dcdfe4] mx-auto mb-1" />
              <p className="font-semibold text-[#17191c]">No individual time-slot batches logged for this date.</p>
              <p>Shift output was logged as cumulative pieces or recorded in shift summary.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {dateLogs.map((log, idx) => (
                <div key={log.id || idx} className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[#17191c]">
                        {log.timeLabel || (log.timestamp ? new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Shift Log')}
                      </span>
                      <span className="px-2 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                        {log.stageName || (log.processStage === 'stage_1_primer' ? 'Stage 1 Primer' : log.processStage === 'stage_2_basecoat' ? 'Stage 2 Basecoat' : 'Stage 3 Topcoat')}
                      </span>
                      <span className="text-[#777b86] font-mono">By {formatPainterName(log.painterName || painterName, 'Painter')}</span>
                    </div>
                    {log.defectReason && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="text-rose-800 font-semibold">Defect: {log.defectReason}</span>
                        {log.reworkAction && (
                          <span className="text-[#8a6521]">➔ ISO Action: {log.reworkAction}</span>
                        )}
                      </div>
                    )}
                    {log.remarks && (
                      <div className="text-[11px] text-[#777b86] italic">Note: {log.remarks}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                    <span className="px-2.5 py-1 rounded-full font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
                      +{log.goodPieces || log.piecesCompleted || 0} Good
                    </span>
                    {(log.reworkPieces || 0) > 0 && (
                      <span className="px-2.5 py-1 rounded-full font-mono font-bold bg-amber-50 text-amber-900 border border-amber-200 text-xs">
                        +{log.reworkPieces} Rework
                      </span>
                    )}
                    {(log.scrapPieces || 0) > 0 && (
                      <span className="px-2.5 py-1 rounded-full font-mono font-bold bg-rose-50 text-rose-800 border border-rose-200 text-xs">
                        +{log.scrapPieces} Scrap
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Master Working Dates History Ledger Table */}
        <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#ececec]">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#c09748]" />
                <h4 className="font-serif font-normal text-base sm:text-lg text-[#17191c]">
                  All Working Dates Ledger for {jobCardNo}
                </h4>
              </div>
              <p className="text-xs text-[#777b86] mt-0.5">
                Summary record of all working shifts, target achievement, and chemical consumption on each date.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#ececec] rounded-[18px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f2f2f3] text-[#17191c] font-mono border-b border-[#ececec]">
                  <th className="py-2.5 px-3 font-bold">Working Date</th>
                  <th className="py-2.5 px-3 font-bold text-center">Daily Quota</th>
                  <th className="py-2.5 px-3 font-bold text-center text-emerald-800">Good Finished</th>
                  <th className="py-2.5 px-3 font-bold text-center text-rose-800">Scrap / Defect</th>
                  <th className="py-2.5 px-3 font-bold text-center">Achievement</th>
                  <th className="py-2.5 px-4 font-bold">Paints Consumed (Est)</th>
                  <th className="py-2.5 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec]">
                {productionDates.map((date, idx) => {
                  const dayLogs = liveProgressLogs.filter(l => doesLogMatchDate(l, date));
                  const dayHist = initialData?.dailyProductionHistory?.find(d => normalizeToIsoDate(d.date) === date);
                  const dayGood = dayLogs.reduce((s, l) => s + (l.piecesCompleted || 0), 0) || dayHist?.goodPieces || 0;
                  const dayScrap = dayLogs.reduce((s, l) => s + (l.scrapPieces || 0) + (l.reworkPieces || 0), 0) || dayHist?.scrapPieces || 0;
                  const dayQuota = dayHist?.dailyTarget || dailyTargetQty || (targetQty <= 1000 ? targetQty : 1000);
                  const achPct = dayQuota > 0 ? Math.min(100, Math.round((dayGood / dayQuota) * 100)) : 0;
                  const isCurActive = activeDateStr === date;

                  return (
                    <tr key={date} className={`transition ${isCurActive ? 'bg-[#faf7ed]' : idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}`}>
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-[#17191c] flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${isCurActive ? 'bg-[#c09748]' : 'bg-emerald-500'}`} />
                          <span>{date}</span>
                          {date === todayStr && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-emerald-100 text-emerald-800 font-sans font-semibold">
                              Today
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-semibold text-[#17191c]">
                        {dayQuota.toLocaleString('en-IN')} Pcs
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-emerald-700">
                        {dayGood.toLocaleString('en-IN')} Pcs
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-rose-700">
                        {dayScrap} Pcs
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          achPct >= 80 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : achPct > 0 ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' : 'bg-gray-100 text-[#777b86] border-gray-200'
                        }`}>
                          {achPct}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#777b86] font-mono text-[11px]">
                        {dayGood > 0 ? `~${Number(((dayGood / (targetQty || 250)) * 8).toFixed(1))}L Basecoat • ~${Number(((dayGood / (targetQty || 250)) * 3).toFixed(1))}L Thinner` : '0L'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedProductionDate(date)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer shadow-2xs ${
                            isCurActive
                              ? 'bg-[#8a6521] text-white'
                              : 'bg-white hover:bg-[#f2f2f3] text-[#8a6521] border border-[#f4e5be]'
                          }`}
                        >
                          {isCurActive ? 'Viewing' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  if (!isOpen || !isExistingCard) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#fafafb] overflow-y-auto w-screen h-screen min-h-screen flex flex-col font-sans antialiased text-[#17191c]">

      {/* ========================================================================= */}
      {/* MAIN CONTENT CANVAS                                                       */}
      {/* ========================================================================= */}
      <main className="flex-1 max-w-[1520px] mx-auto w-full px-4 sm:px-8 lg:px-10 py-6 space-y-6">
        {/* ========================================================================= */}
        {/* VIEW MODE 1: ORGANIZED READ-ONLY VIEW (FOR EXISTING / CREATED JOB CARDS) */}
        {/* ========================================================================= */}
        {viewMode === 'PORTAL' && isExistingCard && (
          <div className="space-y-5">

                {/* SECTION 1: EXECUTION SUMMARY */}
                <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#f2f2f3]">
                    <h2 className="font-serif font-normal text-lg sm:text-xl text-[#17191c]">
                      Order Summary
                    </h2>

                    <div className="px-3 py-1 rounded-full border border-[#f4e5be] bg-[#faf3e0] text-[#8a6521] text-[11px] font-mono font-bold flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>Deadline: {formatDateDDMMYYYY(deadlineDate) || deadlineDate || '-'}</span>
                    </div>
                  </div>

                  {/* Clean 5 KPI Tiles */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-1">
                      <span className="text-[11px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-[#c09748]" />
                        Target
                      </span>
                      <div className="font-mono text-xl font-bold text-[#17191c]">
                        {targetQty.toLocaleString('en-IN')} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
                      </div>
                    </div>

                    <div className="bg-[#faf7ed] p-3.5 rounded-[18px] border border-[#f4e5be] space-y-1">
                      <span className="text-[11px] font-mono uppercase text-[#8a6521] font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                        Completed
                      </span>
                      <div className="font-mono text-xl font-bold text-[#8a6521]">
                        {masterMetrics.good.toLocaleString('en-IN')} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
                      </div>
                    </div>

                    <div className="bg-amber-50/70 p-3.5 rounded-[18px] border border-amber-200 space-y-1">
                      <span className="text-[11px] font-mono uppercase text-amber-800 font-bold flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                        Rework
                      </span>
                      <div className="font-mono text-xl font-bold text-amber-900">
                        {masterMetrics.rework.toLocaleString('en-IN')} <span className="text-xs font-normal text-amber-700">Pcs</span>
                      </div>
                    </div>

                    <div className="bg-rose-50/70 p-3.5 rounded-[18px] border border-rose-200 space-y-1">
                      <span className="text-[11px] font-mono uppercase text-rose-800 font-bold flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                        Scrap
                      </span>
                      <div className="font-mono text-xl font-bold text-rose-900">
                        {masterMetrics.scrap.toLocaleString('en-IN')} <span className="text-xs font-normal text-rose-700">Pcs</span>
                      </div>
                    </div>

                    <div className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-1 col-span-2 sm:col-span-1">
                      <span className="text-[11px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#979799]" />
                        Remaining
                      </span>
                      <div className="font-mono text-xl font-bold text-[#17191c]">
                        {remainingQty.toLocaleString('en-IN')} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Progress Bar */}
                  <div className="flex items-center gap-3 pt-0.5">
                    <div className="h-2 flex-1 bg-[#f2f2f3] rounded-full overflow-hidden flex border border-[#ececec]">
                      <div
                        className="bg-[#c09748] h-full transition-all duration-300"
                        style={{ width: `${Math.min(100, targetQty > 0 ? (masterMetrics.good / targetQty) * 100 : 0)}%` }}
                        title={`Completed: ${masterMetrics.good}`}
                      />
                      <div
                        className="bg-amber-400 h-full transition-all duration-300"
                        style={{ width: `${Math.min(100, targetQty > 0 ? (masterMetrics.rework / targetQty) * 100 : 0)}%` }}
                        title={`Rework: ${masterMetrics.rework}`}
                      />
                      <div
                        className="bg-rose-500 h-full transition-all duration-300"
                        style={{ width: `${Math.min(100, targetQty > 0 ? (masterMetrics.scrap / targetQty) * 100 : 0)}%` }}
                        title={`Scrap: ${masterMetrics.scrap}`}
                      />
                    </div>
                    <span className="font-mono text-xs font-bold text-[#17191c] shrink-0">
                      {totalAchievedPercent}%
                    </span>
                  </div>
                </div>

                {/* SECTION 3: PAINTER SHIFTS (ACTIVE & EXPIRED TABS + STANDARD SEARCH & FILTERS) */}
                {(() => {
                  const groupShiftsByPainterDate = (list: PainterAssignment[]) => {
                    const map = new Map<
                      string,
                      { key: string; primary: PainterAssignment; items: PainterAssignment[] }
                    >();
                    list.forEach(a => {
                      const key = getShiftBatchGroupKey(a);
                      const existing = map.get(key);
                      if (existing) {
                        existing.items.push(a);
                      } else {
                        map.set(key, { key, primary: a, items: [a] });
                      }
                    });
                    return Array.from(map.values());
                  };

                  const activeShiftGroups = groupShiftsByPainterDate(activeJcShifts);
                  const expiredShiftGroups = groupShiftsByPainterDate(expiredJcShifts);
                  const tabBaseGroups =
                    shiftLedgerTab === 'ACTIVE' ? activeShiftGroups : expiredShiftGroups;
                  const displayedGroups = tabBaseGroups.filter(g =>
                    g.items.some(a => matchesShiftQueryAndFilters(a, shiftSearchQuery, shiftFilters))
                  );
                  const shiftFilterCount = countActiveFilters(shiftFilters);
                  const hasSearchOrFilter = shiftSearchQuery.trim().length > 0 || shiftFilterCount > 0;

                  return (
                    <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#f2f2f3]">
                        <div className="inline-flex items-center p-0.5 rounded-full bg-[#fafafb] border border-[#ececec] gap-0.5 self-start sm:self-auto shrink-0">
                          <button
                            type="button"
                            onClick={() => setShiftLedgerTab('ACTIVE')}
                            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                              shiftLedgerTab === 'ACTIVE'
                                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                                : 'border-transparent text-[#777b86] hover:text-[#17191c]'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Active</span>
                            <span className="px-1.5 rounded-full text-[11px] leading-4 font-mono bg-white/90 text-[#17191c] border border-[#ececec]">
                              {activeShiftGroups.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShiftLedgerTab('EXPIRED')}
                            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                              shiftLedgerTab === 'EXPIRED'
                                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                                : 'border-transparent text-[#777b86] hover:text-[#17191c]'
                            }`}
                          >
                            <span>Expired</span>
                            <span className="px-1.5 rounded-full text-[11px] leading-4 font-mono bg-white/90 text-[#777b86] border border-[#ececec]">
                              {expiredShiftGroups.length}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto sm:justify-end">
                          <div className="relative flex-1 sm:w-60 sm:flex-none">
                            <Search className="w-3.5 h-3.5 text-[#777b86] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={shiftSearchQuery}
                              onChange={e => setShiftSearchQuery(e.target.value)}
                              placeholder="Search painter, part, shade..."
                              style={{ paddingLeft: '28px' }}
                              className="w-full h-8 pr-7 sm:pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748] focus:bg-white transition"
                            />
                            {shiftSearchQuery && (
                              <button
                                type="button"
                                onClick={() => setShiftSearchQuery('')}
                                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <FilterToggleButton
                            isOpen={isShiftFilterOpen}
                            onToggle={() => setIsShiftFilterOpen(prev => !prev)}
                            activeCount={shiftFilterCount}
                          />

                          <button
                            type="button"
                            onClick={() => setShowDailyAssignModal(true)}
                            className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                            <span>Assign Painter</span>
                          </button>
                        </div>
                      </div>

                      <ActiveFilterChips
                        filters={shiftFilters}
                        onChange={setShiftFilters}
                        onOpenFilter={() => setIsShiftFilterOpen(true)}
                        categoryOptions={shiftPartFilterOptions}
                      />

                      <ListFilterModal
                        isOpen={isShiftFilterOpen}
                        onClose={() => setIsShiftFilterOpen(false)}
                        filters={shiftFilters}
                        onApply={setShiftFilters}
                        title="Filter Painter Shifts"
                        partyLabel="Painter"
                        partyOptions={shiftPainterFilterOptions}
                        dateLabel="Shift Date Range"
                        categoryLabel="Part / Substrate"
                        categoryOptions={shiftPartFilterOptions}
                        categoryAsDropdown
                        getMatchCount={draft =>
                          tabBaseGroups.filter(g =>
                            g.items.some(a => matchesShiftQueryAndFilters(a, shiftSearchQuery, draft))
                          ).length
                        }
                      />

                      {displayedGroups.length === 0 ? (
                        <div className="p-4 rounded-[18px] bg-[#fafafb] border border-dashed border-[#dcdfe4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#777b86]">
                          <span>
                            {hasSearchOrFilter
                              ? 'No painter shifts match your search or selected filters.'
                              : shiftLedgerTab === 'ACTIVE'
                                ? 'No active painter shifts right now.'
                                : 'No expired painter shifts for this job card.'}
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            {hasSearchOrFilter && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShiftSearchQuery('');
                                  setShiftFilters({ ...DEFAULT_LIST_FILTERS });
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer transition"
                              >
                                Reset Filters
                              </button>
                            )}
                            {!hasSearchOrFilter && shiftLedgerTab === 'ACTIVE' && expiredShiftGroups.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setShiftLedgerTab('EXPIRED')}
                                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                              >
                                View Expired ({expiredShiftGroups.length})
                              </button>
                            )}
                            {!hasSearchOrFilter && shiftLedgerTab === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => setShowDailyAssignModal(true)}
                                className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                                <span>Assign Painter</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Desktop Table (Clean Summary Columns, Single-Line Clickable Rows) */}
                          <div className="hidden md:block border border-[#ececec] rounded-[18px] overflow-hidden bg-white shadow-2xs">
                            <table className="w-full table-fixed text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                                  <th className="py-2.5 px-4 w-[13%] whitespace-nowrap">Date</th>
                                  <th className="py-2.5 px-4 w-[21%]">Painter</th>
                                  <th className="py-2.5 px-3 w-[19%] whitespace-nowrap">Process</th>
                                  <th className={`py-2.5 px-4 ${currentUser.role === 'SUPER_ADMIN' ? 'w-[25%]' : 'w-[31%]'}`}>Part / Model</th>
                                  <th className="py-2.5 px-3 w-[15%] text-right whitespace-nowrap">Done / Target</th>
                                  {currentUser.role === 'SUPER_ADMIN' && (
                                    <th className="py-2.5 px-3 w-[7%] text-right whitespace-nowrap">Action</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ececec]">
                                {displayedGroups.map((grp, idx) => {
                                  const asg = grp.primary;
                                  const batchSummary = summarizeShiftBatch(grp.items);
                                  const quota = batchSummary.totalTarget;
                                  const good = batchSummary.totalCompletedGood;
                                  const painterLabel = batchSummary.uniquePainters.join(', ') || formatPainterName(asg.painterName);
                                  const uniqueShadesCount = batchSummary.uniqueShadesCount;
                                  const modelLabel =
                                    batchSummary.modelGroups.length <= 1
                                      ? batchSummary.modelGroups[0]?.partTitle || asg.partDescription || asg.partCode || '-'
                                      : `${batchSummary.modelGroups.length} Materials (${uniqueShadesCount || 1} Shade${uniqueShadesCount === 1 ? '' : 's'})`;
                                  const modelTooltip = batchSummary.modelGroups
                                    .map(mg => `${mg.partTitle} (${mg.shadeLabel})`)
                                    .join('\n');

                                  const triggerDeleteShift = (e: React.MouseEvent) => {
                                    e.stopPropagation();
                                    const groupIds = grp.items.map(i => i.id || i.assignmentId).filter(Boolean);
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'PAINTER_ASSIGNMENT',
                                      key: groupIds.join(','),
                                      entityLabel: 'Painter Shift Job',
                                      title: `Delete ${painterLabel}'s Shift (${formatDateDDMMYYYY(asg.assignmentDate) || asg.assignmentDate})`,
                                      cascadeItems: [
                                        `${grp.items.length} Painter Task${grp.items.length > 1 ? 's' : ''}`,
                                        'EOD Activity Logs & Chemical Consumption Logs',
                                        'Pending Store Floor Demands & Packing Slips'
                                      ],
                                      onAfterDelete: () => {
                                        const deletedSet = new Set(groupIds);
                                        setLiveProgressLogs(prev =>
                                          prev.filter(l => !(l.assignmentId && deletedSet.has(l.assignmentId)))
                                        );
                                        setToastMessage(`Deleted ${painterLabel}'s painter job.`);
                                        setTimeout(() => setToastMessage(null), 3500);
                                      }
                                    });
                                  };

                                  return (
                                    <tr
                                      key={grp.key || idx}
                                      onClick={() => openPainterDetailsModal(asg.id)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          openPainterDetailsModal(asg.id);
                                        }
                                      }}
                                      tabIndex={0}
                                      title="Click row to open Painter Details"
                                      className={`${idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'} hover:bg-[#faf7ed]/70 cursor-pointer transition align-middle group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#c09748]`}
                                    >
                                      <td className="py-3 px-4 font-mono font-semibold text-[#17191c] whitespace-nowrap">
                                        {formatDateDDMMYYYY(asg.assignmentDate) || asg.assignmentDate}
                                      </td>

                                      <td className="py-3 px-4 font-semibold text-[#17191c] break-words leading-snug" title={painterLabel}>
                                        {painterLabel}
                                      </td>

                                      <td className="py-3 px-3">
                                        <div className="flex flex-wrap items-center gap-1">
                                          {batchSummary.uniqueProcesses.length > 0 ? (
                                            batchSummary.uniqueProcesses.map(proc => (
                                              <span
                                                key={proc}
                                                className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10.5px] font-semibold whitespace-nowrap"
                                              >
                                                {proc}
                                              </span>
                                            ))
                                          ) : (
                                            <span className="text-[#777b86]">-</span>
                                          )}
                                        </div>
                                      </td>

                                      <td className="py-3 px-4 text-[#17191c] truncate" title={modelTooltip}>
                                        {modelLabel}
                                      </td>

                                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                                        <strong className={good > 0 ? 'text-[#8a6521]' : 'text-[#979799]'}>
                                          {good.toLocaleString('en-IN')}
                                        </strong>{' '}
                                        <span className="text-[#777b86]">/ {quota.toLocaleString('en-IN')} Pcs</span>
                                      </td>

                                      {currentUser.role === 'SUPER_ADMIN' && (
                                        <td className="py-3 px-3 text-right whitespace-nowrap">
                                          <button
                                            type="button"
                                            onClick={triggerDeleteShift}
                                            className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center justify-center cursor-pointer transition active:scale-95"
                                            title="Super Admin Delete Painter Job"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile Cards (<768px) */}
                          <div className="md:hidden space-y-2">
                            {displayedGroups.map((grp, idx) => {
                              const asg = grp.primary;
                              const batchSummary = summarizeShiftBatch(grp.items);
                              const quota = batchSummary.totalTarget;
                              const good = batchSummary.totalCompletedGood;
                              const painterLabel = batchSummary.uniquePainters.join(', ') || formatPainterName(asg.painterName);
                              const uniqueShadesCount = batchSummary.uniqueShadesCount;
                              const modelLabel =
                                batchSummary.modelGroups.length <= 1
                                  ? batchSummary.modelGroups[0]?.partTitle || asg.partDescription || asg.partCode || '-'
                                  : `${batchSummary.modelGroups.length} Materials (${uniqueShadesCount || 1} Shade${uniqueShadesCount === 1 ? '' : 's'})`;
                              return (
                                <div
                                  key={grp.key || idx}
                                  onClick={() => openPainterDetailsModal(asg.id)}
                                  className="bg-[#fafafb] hover:bg-[#faf7ed]/70 rounded-[18px] border border-[#ececec] p-3.5 space-y-1.5 text-xs cursor-pointer transition active:scale-[0.99]"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                                      <span className="font-bold text-[#17191c] mr-1">{painterLabel}</span>
                                      {batchSummary.uniqueProcesses.map(proc => (
                                        <span
                                          key={proc}
                                          className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold shrink-0"
                                        >
                                          {proc}
                                        </span>
                                      ))}
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-[#777b86] shrink-0">
                                      {formatDateDDMMYYYY(asg.assignmentDate) || asg.assignmentDate}
                                    </span>
                                  </div>

                                  <div className="text-[11px] text-[#777b86] truncate" title={modelLabel}>
                                    {modelLabel}
                                  </div>

                                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#ececec] font-mono text-[11px]">
                                    <span>
                                      <strong className={good > 0 ? 'text-[#8a6521]' : 'text-[#979799]'}>
                                        {good.toLocaleString('en-IN')}
                                      </strong>{' '}
                                      <span className="text-[#777b86]">/ {quota.toLocaleString('en-IN')} Pcs</span>
                                    </span>
                                    {currentUser.role === 'SUPER_ADMIN' && (
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const groupIds = grp.items.map(i => i.id || i.assignmentId).filter(Boolean);
                                            openSuperAdminDeleteConfirm({
                                              entityType: 'PAINTER_ASSIGNMENT',
                                              key: groupIds.join(','),
                                              entityLabel: 'Painter Shift Job',
                                              title: `Delete ${painterLabel}'s Shift (${formatDateDDMMYYYY(asg.assignmentDate) || asg.assignmentDate})`,
                                              cascadeItems: [
                                                `${grp.items.length} Painter Task${grp.items.length > 1 ? 's' : ''}`,
                                                'EOD Activity Logs & Chemical Consumption Logs',
                                                'Pending Store Floor Demands & Packing Slips'
                                              ],
                                              onAfterDelete: () => {
                                                const deletedSet = new Set(groupIds);
                                                setLiveProgressLogs(prev =>
                                                  prev.filter(l => !(l.assignmentId && deletedSet.has(l.assignmentId)))
                                                );
                                                setToastMessage(`Deleted ${painterLabel}'s painter job.`);
                                                setTimeout(() => setToastMessage(null), 3500);
                                              }
                                            });
                                          }}
                                          className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center justify-center cursor-pointer transition active:scale-95"
                                          title="Super Admin Delete Painter Job"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

            {/* PAINTER DETAILS & QUANTITY EXECUTION POPUP MODAL (Desktop centered popup, Mobile full-screen) */}
            {activeTab2Assignment && typeof document !== 'undefined' && createPortal(
              (() => {
                const activeGroupKey = getShiftBatchGroupKey(activeTab2Assignment);
                const shiftGroupAssignments = (() => {
                  const matched = currentJcAssignments.filter(
                    a => getShiftBatchGroupKey(a) === activeGroupKey
                  );
                  return matched.length > 0 ? matched : [activeTab2Assignment];
                })();
                const batchSummary = summarizeShiftBatch(shiftGroupAssignments);
                const groupTarget = batchSummary.totalTarget;
                const groupCompletedGood = batchSummary.totalCompletedGood;
                const groupRework = batchSummary.totalRework;
                const groupScrap = batchSummary.totalScrap;
                const groupPending = batchSummary.totalPending;
                const uniqueShadesCount = batchSummary.uniqueShadesCount;
                const shiftGroupIdSet = new Set<string>();
                const shiftGroupById = new Map<string, PainterAssignment>();
                shiftGroupAssignments.forEach(a => {
                  if (a.id) {
                    shiftGroupIdSet.add(a.id);
                    shiftGroupById.set(a.id, a);
                  }
                  if (a.assignmentId) {
                    shiftGroupIdSet.add(a.assignmentId);
                    shiftGroupById.set(a.assignmentId, a);
                  }
                });

                const metrics = getAssignmentLiveMetrics(activeTab2Assignment);
                const partBalInfo = computeAssignmentBalance(
                  currentJcForModals,
                  currentJcAssignments,
                  resolvedInwardParts,
                  activeTab2Assignment.partCode || activeTab2Assignment.partDescription
                );
                const remainingPartOrderBal = partBalInfo.balancePending;
                const isShiftExpired = activeTab2Assignment.status === 'Expired';
                const isDailyFinished = metrics.pending <= 0;
                const canAddPartyTarget = !isShiftExpired && isDailyFinished && remainingPartOrderBal > 0;
                const s1Legacy = getAssignmentStageSums(activeTab2Assignment, 'stage_1_primer');
                const s2Legacy = getAssignmentStageSums(activeTab2Assignment, 'stage_2_basecoat');
                const hasLegacyInStageLogs =
                  s1Legacy.good + s1Legacy.rework + s1Legacy.scrap +
                  s2Legacy.good + s2Legacy.rework + s2Legacy.scrap > 0;
                const anomaly = getAssignmentReworkAnomaly(activeTab2Assignment);
                const isOperatorBlocked = currentUser.role === 'OPERATOR';
                const floorCustodyGate = evaluateAssignmentFloorCustodyGate(
                  activeTab2Assignment,
                  materialRequisitions
                );
                const seqScope = currentJcAssignments.length > 0 ? currentJcAssignments : painterAssignments;
                const processSequenceGate = evaluateAssignmentProcessSequenceGate(
                  activeTab2Assignment,
                  seqScope,
                  getAssignmentLiveMetrics
                );
                const isEodLocked =
                  isShiftExpired || !floorCustodyGate.allowed || !processSequenceGate.allowed;
                const eodLockReason = isShiftExpired
                  ? 'This painter shift has Expired — EOD output cannot be updated on expired jobs.'
                  : !floorCustodyGate.allowed
                    ? floorCustodyGate.reason
                    : processSequenceGate.reason;

                const pctComplete = groupTarget > 0
                  ? Math.min(100, Math.round((groupCompletedGood / groupTarget) * 100))
                  : 0;
                const remForReassign = Math.max(
                  0,
                  Number(activeTab2Assignment.dailyTargetQty || 0) -
                    Number(activeTab2Assignment.actualCompletedQty || 0) -
                    Number(activeTab2Assignment.scrapQty || 0)
                );
                const boothShortLabel =
                  batchSummary.uniqueBooths.join(', ') ||
                  (activeTab2Assignment.boothNumber || (activeTab2Assignment as any).boothNo || 'Booth #1')
                    .split('(')[0]
                    .trim();
                const shiftDateLabel =
                  formatDateDDMMYYYY(activeTab2Assignment.assignmentDate) ||
                  activeTab2Assignment.assignmentDate;
                const headerPaintersLabel =
                  batchSummary.uniquePainters.join(', ') ||
                  formatPainterName(activeTab2Assignment.painterName);
                const headerProcessesLabel =
                  batchSummary.uniqueProcesses.join(' • ') ||
                  activeTab2Assignment.processStage ||
                  'Assigned Process';
                const headerHelpersLabel = batchSummary.uniqueHelpers.join(', ');
                const activeEodModelKey = batchSummary.getModelGroupKey(activeTab2Assignment);
                const activeEodModelGroup = batchSummary.modelGroups.find(mg => mg.key === activeEodModelKey);
                const activeEodModelAssignments = activeEodModelGroup?.items || [{ item: activeTab2Assignment, m: metrics }];

                return (
              <div
                className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden overscroll-none"
              >
                <div
                  className="bg-white w-full h-full sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden overscroll-contain font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150"
                >
                  {/* 1. Standard Editorial Modal Header */}
                  <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3.5 bg-white">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#c09748] shrink-0" />
                          <span className="text-[11px] font-mono font-bold text-[#8a6521] tracking-wide truncate">
                            {jobCardNo} • {shiftDateLabel} • {boothShortLabel} • {headerProcessesLabel}
                            {headerHelpersLabel ? ` • Helper: ${headerHelpersLabel}` : ''}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-[22px] font-serif text-[#17191c] font-normal tracking-tight leading-tight truncate">
                          {headerPaintersLabel}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-mono font-bold border bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]">
                          {pctComplete}% Done
                        </span>
                        <button
                          type="button"
                          onClick={closePainterDetailsModal}
                          className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0 active:scale-95"
                          aria-label="Close"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 2. Scrollable Popup Body */}
                  <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-5 bg-white">
                    {/* QUANTITY & EOD OUTPUT SECTION */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                          Production Quantity &amp; EOD
                        </span>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {canAddPartyTarget && (
                            <button
                              type="button"
                              onClick={() => {
                                setAddTargetError(null);
                                setAddTargetExtraQty(Math.min(remainingPartOrderBal, 500));
                                setAddTargetExtraChems([]);
                                setShowAddTargetDrawer(prev => !prev);
                              }}
                              className="h-8 px-3.5 rounded-full bg-white hover:bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                            >
                              {showAddTargetDrawer ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-[#c09748]" />}
                              <span>{showAddTargetDrawer ? 'Close Add Target' : 'Add Target'}</span>
                            </button>
                          )}

                          {activeTab2Assignment.status === 'Active' && remForReassign > 0 && (
                            <button
                              type="button"
                              onClick={() => setReassigningAssignment(activeTab2Assignment)}
                              className="h-8 px-3.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95 shadow-2xs"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5 text-[#c09748]" />
                              <span>Reassign</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Unified Flat Segmented KPI Strip (Zero Nested Boxes) */}
                      <div className="rounded-[18px] border border-[#ececec] bg-white overflow-hidden">
                        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#ececec]">
                          <div className="px-4 py-3">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#777b86] block">Target</span>
                            <div className="font-mono text-lg sm:text-xl font-bold text-[#17191c] mt-0.5">
                              {groupTarget.toLocaleString('en-IN')} <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
                            </div>
                          </div>

                          <div className="px-4 py-3 bg-[#faf7ed]/60">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8a6521] block">Completed</span>
                            <div className="font-mono text-lg sm:text-xl font-bold text-[#8a6521] mt-0.5">
                              {groupCompletedGood.toLocaleString('en-IN')} <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
                            </div>
                          </div>

                          <div className="px-4 py-3">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-800 block">Rework</span>
                            <div className="font-mono text-lg sm:text-xl font-bold text-amber-900 mt-0.5">
                              {groupRework.toLocaleString('en-IN')} <span className="text-[11px] font-normal text-amber-700">Pcs</span>
                            </div>
                          </div>

                          <div className="px-4 py-3">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#777b86] block">Scrap</span>
                            <div className="font-mono text-lg sm:text-xl font-bold text-[#17191c] mt-0.5">
                              {groupScrap.toLocaleString('en-IN')} <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
                            </div>
                          </div>

                          <div className="px-4 py-3 col-span-2 sm:col-span-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#777b86] block">Pending</span>
                            <div className="font-mono text-lg sm:text-xl font-bold text-[#17191c] mt-0.5">
                              {groupPending.toLocaleString('en-IN')} <span className="text-[11px] font-normal text-[#777b86]">Pcs</span>
                            </div>
                          </div>
                        </div>

                        <div className="h-1.5 w-full bg-[#f2f2f3] border-t border-[#ececec]">
                          <div
                            className="h-full bg-[#c09748] transition-all duration-300"
                            style={{ width: `${pctComplete}%` }}
                          />
                        </div>
                      </div>

                      {batchSummary.painterProcessSummaries.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {batchSummary.painterProcessSummaries.map(pp => {
                            const isSelectedProc =
                              formatPainterName(activeTab2Assignment.painterName).toLowerCase() === pp.painterLabel.toLowerCase() &&
                              (activeTab2Assignment.processStage || 'Assigned Process').trim().toLowerCase() === pp.processStage.toLowerCase();
                            const ppSeqGate = evaluateAssignmentProcessSequenceGate(
                              pp.primaryAssignment,
                              seqScope,
                              getAssignmentLiveMetrics
                            );
                            const isPpSeqLocked = pp.pending > 0 && !ppSeqGate.allowed;
                            return (
                              <button
                                key={pp.key}
                                type="button"
                                onClick={() => {
                                  setSelectedAssignmentId(pp.primaryAssignment.id);
                                  setChemTargetAssignmentId(pp.primaryAssignment.id);
                                  if (showOutputLogger) {
                                    handleSelectStage('stage_3_topcoat', pp.primaryAssignment);
                                  }
                                }}
                                title={isPpSeqLocked ? ppSeqGate.reason : undefined}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] transition cursor-pointer ${
                                  isSelectedProc
                                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748] font-bold shadow-2xs'
                                    : isPpSeqLocked
                                      ? 'bg-[#fafafb] text-[#777b86] border-[#ececec] opacity-80'
                                      : 'bg-[#fafafb] hover:bg-[#faf7ed] text-[#17191c] border-[#ececec] font-medium'
                                }`}
                              >
                                {isPpSeqLocked && <Lock className="w-3 h-3 text-[#777b86]" />}
                                <span>{pp.processStage}</span>
                                <span className="text-[#777b86]">•</span>
                                <span className="font-semibold">{pp.painterLabel}</span>
                                <span className="font-mono text-[10.5px] text-[#8a6521]">
                                  {pp.completedGood.toLocaleString('en-IN')}/{pp.target.toLocaleString('en-IN')}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {isEodLocked && eodLockReason && !showOutputLogger && (
                        <div className="px-3.5 py-2 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] text-xs text-[#8a6521] flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                          <span>{eodLockReason}</span>
                        </div>
                      )}
                    </div>

                    {anomaly.isFlagged && (
                      <div className="p-3.5 rounded-[18px] bg-amber-50/90 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <div className="font-bold text-amber-900">
                            Audit Alert: Possible Unreported Rework ({anomaly.reasons.join(' • ')})
                          </div>
                          <p className="text-[11px] text-amber-800">
                            Extra paint/chemical consumption detect hui hai jabki reported <strong>Rework = 0 Pcs</strong> hai. QA / Supervisor verify karein ki rework pieces ko Direct OK me hide toh nahi kiya gaya.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Preserve Historical 3-Stage Chips Only When Legacy Stage 1/2 Logs Exist */}
                    {hasLegacyInStageLogs && (
                      <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="font-bold text-[#777b86] uppercase text-[11px]">Legacy Stages:</span>
                        {processStages.map(st => {
                          const sums = getAssignmentStageSums(activeTab2Assignment, st.key);
                          return (
                            <span key={st.key} className="px-2.5 py-1 rounded-full bg-white border border-[#ececec] text-[#17191c]">
                              S{st.num} ({st.shortLabel}): <strong className="text-[#8a6521]">{sums.good} OK</strong> / <strong className="text-[#17191c]">{sums.rework} RW</strong> / <strong className="text-[#777b86]">{sums.scrap} Sc</strong>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Inline Customer Material Add-On Target Drawer */}
                    {showAddTargetDrawer && canAddPartyTarget && (
                      <div className="p-4 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-3 animate-in fade-in duration-150">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]">
                          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#8a6521]">
                            Add-On Target ({formatPainterName(activeTab2Assignment.painterName)})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#f4e5be] font-mono text-[11px] font-bold text-[#8a6521]">
                            Max Balance: {remainingPartOrderBal.toLocaleString('en-IN')} Pcs
                          </span>
                        </div>

                        {addTargetError && (
                          <div className="p-2.5 rounded-[12px] bg-[#f2f2f3] border border-[#dcdfe4] text-[#17191c] text-xs font-semibold">
                            {addTargetError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[11px] font-mono font-bold text-[#17191c] block">
                              Extra Qty (Pcs) *
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={remainingPartOrderBal}
                              value={addTargetExtraQty}
                              onChange={e =>
                                setAddTargetExtraQty(
                                  Math.max(0, Math.min(remainingPartOrderBal, Math.floor(Number(e.target.value) || 0)))
                                )
                              }
                              className="w-full h-10 px-3 rounded-[14px] bg-white border border-[#dcdfe4] font-mono font-bold text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>

                          <div className="space-y-1 flex flex-col justify-end">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const q = Math.max(1, addTargetExtraQty || 100);
                                  const paintL = Math.max(0.5, Number((q * 0.012).toFixed(2)));
                                  setAddTargetExtraChems([
                                    {
                                      materialName: activeTab2Assignment.colorShade
                                        ? `2K PU Paint (${activeTab2Assignment.colorShade})`
                                        : '2K PU Paint',
                                      materialType: 'PAINT',
                                      qty: paintL,
                                      uom: 'Litres',
                                      isDirectFloorAssign: true
                                    },
                                    {
                                      materialName: 'PU Thinner 400 Solvent',
                                      materialType: 'THINNER',
                                      qty: Math.max(0.25, Number((paintL * 0.35).toFixed(2))),
                                      uom: 'Litres',
                                      isDirectFloorAssign: true
                                    }
                                  ]);
                                }}
                                className="px-3 py-2 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer transition"
                              >
                                + Auto-Add Paint/Thinner ({addTargetExtraQty} Pcs)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAddTargetExtraChems(prev => [
                                    ...prev,
                                    {
                                      materialName: '',
                                      materialType: 'PAINT',
                                      qty: 1,
                                      uom: 'Litres',
                                      isDirectFloorAssign: true
                                    }
                                  ])
                                }
                                className="px-3 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer transition"
                              >
                                + Add Chemical Row
                              </button>
                            </div>
                          </div>
                        </div>

                        {addTargetExtraChems.length > 0 && (
                          <div data-pk-dropdown-scope className="space-y-1.5 p-1">
                            {addTargetExtraChems.map((cm, cIdx) => (
                              <div key={cIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-[12px] border border-[#ececec]">
                                <div className="sm:col-span-3">
                                  <select
                                    value={cm.materialType}
                                    onChange={e =>
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) =>
                                          i === cIdx
                                            ? { ...r, materialType: e.target.value as PainterChemicalType }
                                            : r
                                        )
                                      )
                                    }
                                    className="w-full h-8.5 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-[11px] font-semibold"
                                  >
                                    {PAINTER_CHEMICAL_TYPE_OPTIONS.map(opt => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="sm:col-span-4 space-y-1">
                                  <TypeableDropdown<PainterChemicalCatalogMeta>
                                    value={cm.materialName}
                                    expandToScope
                                    headerLabel="In-Stock GRN Lots (FIFO) & Vendor Materials"
                                    selectedOptionId={
                                      cm.stockBatchId
                                        ? `grn__${cm.stockBatchId}`
                                        : cm.materialName.trim()
                                          ? `dir__${cm.materialName.trim().toLowerCase()}`
                                          : undefined
                                    }
                                    richOptions={chemicalCatalogOptions}
                                    onChange={val =>
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) =>
                                          i === cIdx
                                            ? {
                                                ...r,
                                                materialName: val,
                                                stockBatchId: undefined,
                                                sourceGrnNo: undefined,
                                                batchNumber: undefined,
                                                isDirectFloorAssign: true
                                              }
                                            : r
                                        )
                                      )
                                    }
                                    onSelectOption={opt => {
                                      const meta = opt.meta;
                                      if (!meta) return;
                                      const isGrn = meta.kind === 'GRN_FIFO' && Boolean(meta.batchId);
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) =>
                                          i === cIdx
                                            ? {
                                                ...r,
                                                materialName: opt.value,
                                                uom: meta.uom,
                                                stockBatchId: isGrn ? meta.batchId : undefined,
                                                sourceGrnNo: isGrn ? meta.grnNo : undefined,
                                                batchNumber: isGrn ? meta.supplierBatchNo : undefined,
                                                isDirectFloorAssign: !isGrn
                                              }
                                            : r
                                        )
                                      );
                                    }}
                                    placeholder="Pick GRN (FIFO) or type Direct..."
                                    inputClassName="h-8.5 bg-[#fafafb] rounded-[10px]"
                                  />
                                  {cm.materialName.trim() && (
                                    <div className="text-[10px]">
                                      {!cm.isDirectFloorAssign && (cm.stockBatchId || cm.sourceGrnNo) ? (
                                        <span className="inline-flex px-1.5 py-0.5 rounded-full bg-[#faf7ed] border border-[#f4e5be] font-mono text-[#8a6521]">
                                          {cm.sourceGrnNo || 'GRN'} • Store Req
                                        </span>
                                      ) : (
                                        <span className="inline-flex px-1.5 py-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] text-[#777b86]">
                                          Direct Assign • No Store Req
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="sm:col-span-2">
                                  <input
                                    type="number"
                                    min={0.1}
                                    step="0.1"
                                    value={cm.qty}
                                    onChange={e =>
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) => (i === cIdx ? { ...r, qty: Math.max(0, Number(e.target.value)) } : r))
                                      )
                                    }
                                    className="w-full h-8.5 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-mono font-bold"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <select
                                    value={cm.uom}
                                    onChange={e =>
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) =>
                                          i === cIdx ? { ...r, uom: e.target.value as PainterChemicalUom } : r
                                        )
                                      )
                                    }
                                    className="w-full h-8.5 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-mono"
                                  >
                                    {PAINTER_CHEMICAL_UOM_OPTIONS.map(u => (
                                      <option key={u.value} value={u.value}>{u.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setAddTargetExtraChems(prev => prev.filter((_, i) => i !== cIdx))}
                                    className="w-7 h-7 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#777b86] flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowAddTargetDrawer(false)}
                            className="px-4 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = addTargetToPainterAssignment(
                                activeTab2Assignment.id,
                                addTargetExtraQty,
                                addTargetExtraChems,
                                currentJcForModals
                              );
                              if (!res.success) {
                                setAddTargetError(res.error || 'Could not add Party Material target.');
                                return;
                              }
                              clearFormDraft(addTargetDraftKey);
                              setShowAddTargetDrawer(false);
                              setAddTargetExtraChems([]);
                              setToastMessage(
                                `✓ Added +${addTargetExtraQty.toLocaleString('en-IN')} Pcs Party target to ${formatPainterName(activeTab2Assignment.painterName)}! Floor Demand (${res.mrnNo}) raised to Store.`
                              );
                              setTimeout(() => setToastMessage(null), 4500);
                            }}
                            className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                            <span>Confirm Target &amp; Send Store Demand</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ASSIGNED MATERIALS, COLOURS & TARGETS TABLE */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                          Assigned Materials &amp; Targets ({batchSummary.modelGroups.length})
                        </span>
                        <span className="text-[11px] font-mono text-[#777b86]">
                          {uniqueShadesCount || 1} Shade{uniqueShadesCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      {/* Desktop Table (Horizontal Scroll Enabled for Spacious Columns) */}
                      <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[760px] text-left text-xs border-collapse">
                            <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                              <tr className="divide-x divide-[#ececec]">
                                <th className="py-2.5 px-3 text-center w-12 whitespace-nowrap">#</th>
                                <th className="py-2.5 px-4 min-w-[230px] whitespace-nowrap">MATERIAL / PART</th>
                                <th className="py-2.5 px-3.5 min-w-[125px] whitespace-nowrap">COLOUR SHADE</th>
                                <th className="py-2.5 px-3.5 text-right min-w-[105px] whitespace-nowrap">TARGET</th>
                                <th className="py-2.5 px-3.5 text-right min-w-[125px] whitespace-nowrap">OK / RW / SCRAP</th>
                                <th className="py-2.5 px-3.5 text-right min-w-[105px] whitespace-nowrap">PENDING</th>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <th className="py-2.5 px-3 text-right w-16 whitespace-nowrap">ACTION</th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                              {batchSummary.modelGroups.map((mg, idx) => {
                                const firstEligibleItem =
                                  mg.items.find(({ item, m }) => {
                                    const gate = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                                    const seq = evaluateAssignmentProcessSequenceGate(item, seqScope, getAssignmentLiveMetrics);
                                    return item.status !== 'Expired' && gate.allowed && seq.allowed && m.pending > 0 && seq.unlockedRemaining > 0;
                                  })?.item ||
                                  mg.items.find(({ item, m }) => {
                                    const gate = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                                    return item.status !== 'Expired' && gate.allowed && m.pending > 0;
                                  })?.item ||
                                  mg.items.find(({ item, m }) => item.status !== 'Expired' && m.pending > 0)?.item ||
                                  mg.items[0].item;
                                const anyNotExpired = mg.items.some(({ item }) => item.status !== 'Expired');
                                const anyPending = mg.items.some(({ m }) => m.pending > 0);
                                const firstBlockedGate = mg.items
                                  .map(({ item }) => evaluateAssignmentFloorCustodyGate(item, materialRequisitions))
                                  .find(g => !g.allowed);
                                const firstBlockedSeq = mg.items
                                  .map(({ item }) => evaluateAssignmentProcessSequenceGate(item, seqScope, getAssignmentLiveMetrics))
                                  .find(s => !s.allowed);
                                const anyAllowed = mg.items.some(({ item, m }) => {
                                  const g = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                                  const s = evaluateAssignmentProcessSequenceGate(item, seqScope, getAssignmentLiveMetrics);
                                  return item.status !== 'Expired' && g.allowed && s.allowed && m.pending > 0 && s.unlockedRemaining > 0;
                                });
                                const isRowUpdating = showOutputLogger && activeEodModelKey === mg.key;
                                const canOpenRowEod = anyNotExpired && anyPending && anyAllowed;
                                const handleRowClick = () => {
                                  if (!canOpenRowEod) {
                                    if (!anyNotExpired) {
                                      setToastMessage('Expired job/shift par EOD output update nahi ho sakta.');
                                      setTimeout(() => setToastMessage(null), 4000);
                                    } else if (firstBlockedGate?.reason) {
                                      setToastMessage(firstBlockedGate.reason);
                                      setTimeout(() => setToastMessage(null), 4500);
                                    } else if (firstBlockedSeq?.reason) {
                                      setToastMessage(firstBlockedSeq.reason);
                                      setTimeout(() => setToastMessage(null), 4500);
                                    }
                                    return;
                                  }
                                  if (isRowUpdating) {
                                    clearFormDraft(outputDraftKey);
                                    setShowOutputLogger(false);
                                  } else {
                                    setSelectedAssignmentId(firstEligibleItem.id);
                                    handleSelectStage('stage_3_topcoat', firstEligibleItem);
                                    setShowOutputLogger(true);
                                  }
                                };
                                return (
                                  <tr
                                    key={mg.key || idx}
                                    onClick={handleRowClick}
                                    title={canOpenRowEod ? 'Click row to update EOD output below' : undefined}
                                    className={`divide-x divide-[#ececec] transition align-middle ${
                                      isRowUpdating
                                        ? 'bg-[#faf7ed]/80'
                                        : idx % 2 === 1
                                        ? 'bg-[#fafafb]'
                                        : 'bg-white'
                                    } ${canOpenRowEod ? 'hover:bg-[#faf7ed]/60 cursor-pointer' : ''}`}
                                  >
                                    <td className="py-3 px-3 text-center font-mono text-[#777b86] font-semibold">
                                      {idx + 1}
                                    </td>
                                    <td className="py-3 px-4 min-w-[230px]">
                                      <div className="font-semibold text-[#17191c] leading-snug">
                                        {mg.partTitle}
                                      </div>
                                      {mg.hasValidCode && (
                                        <div className="text-[10.5px] font-mono text-[#777b86] mt-0.5">
                                          {mg.rawCode}
                                        </div>
                                      )}
                                      {mg.items.length > 1 && (
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {mg.items.map(({ item, m }) => (
                                            <span
                                              key={item.id}
                                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[10px] text-[#777b86]"
                                            >
                                              <span className="font-semibold text-[#17191c]">
                                                {item.processStage || 'Process'}
                                              </span>
                                              <span>({formatPainterName(item.painterName)}):</span>
                                              <span className="font-mono text-[#8a6521] font-semibold">
                                                {m.completedGood.toLocaleString('en-IN')} OK
                                              </span>
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-3 px-3.5 whitespace-nowrap">
                                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10.5px] font-semibold">
                                        {mg.shadeLabel}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3.5 text-right font-mono font-bold text-[#17191c] whitespace-nowrap">
                                      {mg.modelTarget.toLocaleString('en-IN')} Pcs
                                    </td>
                                    <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap">
                                      <span className={mg.modelCompletedGood > 0 ? 'font-bold text-[#8a6521]' : 'text-[#979799]'}>
                                        {mg.modelCompletedGood.toLocaleString('en-IN')} OK
                                      </span>
                                      {mg.modelRework > 0 && (
                                        <span className="text-[#777b86] ml-1">• {mg.modelRework} RW</span>
                                      )}
                                      {mg.modelScrap > 0 && (
                                        <span className="text-[#777b86] ml-1">• {mg.modelScrap} Sc</span>
                                      )}
                                    </td>
                                    <td className="py-3 px-3.5 text-right font-mono font-semibold whitespace-nowrap">
                                      <span className={mg.modelPending > 0 ? 'text-[#17191c]' : 'text-[#777b86]'}>
                                        {mg.modelPending.toLocaleString('en-IN')} Pcs
                                      </span>
                                    </td>
                                    {currentUser.role === 'SUPER_ADMIN' && (
                                      <td className="py-3 px-3 text-right whitespace-nowrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const delIds = mg.items.map(x => x.item.id || x.item.assignmentId).filter(Boolean);
                                            openSuperAdminDeleteConfirm({
                                              entityType: 'PAINTER_ASSIGNMENT',
                                              key: delIds.join(','),
                                              entityLabel: 'Painter Task',
                                              title: `Delete ${mg.partTitle} (${mg.shadeLabel})`,
                                              cascadeItems: [
                                                `${delIds.length} Task Row${delIds.length > 1 ? 's' : ''}`,
                                                'Associated EOD Logs & Material Consumption',
                                                'Pending Store Demand (if exclusive)'
                                              ],
                                              onAfterDelete: () => {
                                                const delSet = new Set(delIds);
                                                setLiveProgressLogs(prev =>
                                                  prev.filter(l => !(l.assignmentId && delSet.has(l.assignmentId)))
                                                );
                                                if (shiftGroupAssignments.length <= delIds.length) {
                                                  closePainterDetailsModal();
                                                } else if (delSet.has(activeTab2Assignment.id)) {
                                                  const fallback = shiftGroupAssignments.find(a => !delSet.has(a.id));
                                                  if (fallback) setSelectedAssignmentId(fallback.id);
                                                }
                                              }
                                            });
                                          }}
                                          className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                                          title="Super Admin Delete Model Tasks"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                            <tfoot className="bg-[#f2f2f3] border-t border-[#dcdfe4] text-xs font-bold text-[#17191c]">
                              <tr className="divide-x divide-[#dcdfe4]">
                                <td colSpan={3} className="py-2.5 px-4 text-right uppercase tracking-wider text-[10.5px] text-[#777b86] whitespace-nowrap">
                                  Total ({batchSummary.modelGroups.length} Material{batchSummary.modelGroups.length === 1 ? '' : 's'})
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono whitespace-nowrap">
                                  {groupTarget.toLocaleString('en-IN')} Pcs
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono whitespace-nowrap">
                                  <span className="text-[#8a6521]">{groupCompletedGood.toLocaleString('en-IN')} OK</span>
                                  {groupRework > 0 && <span className="text-[#777b86] ml-1">• {groupRework} RW</span>}
                                  {groupScrap > 0 && <span className="text-[#777b86] ml-1">• {groupScrap} Sc</span>}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono text-[#8a6521] whitespace-nowrap">
                                  {groupPending.toLocaleString('en-IN')} Pcs
                                </td>
                                {currentUser.role === 'SUPER_ADMIN' && <td />}
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>

                      {/* Mobile Cards (<640px) */}
                      <div className="sm:hidden space-y-2">
                        {batchSummary.modelGroups.map((mg, idx) => {
                          const firstEligibleItem =
                            mg.items.find(({ item, m }) => {
                              const gate = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                              const seq = evaluateAssignmentProcessSequenceGate(item, seqScope, getAssignmentLiveMetrics);
                              return item.status !== 'Expired' && gate.allowed && seq.allowed && m.pending > 0 && seq.unlockedRemaining > 0;
                            })?.item ||
                            mg.items.find(({ item, m }) => {
                              const gate = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                              return item.status !== 'Expired' && gate.allowed && m.pending > 0;
                            })?.item ||
                            mg.items.find(({ item, m }) => item.status !== 'Expired' && m.pending > 0)?.item ||
                            mg.items[0].item;
                          const anyNotExpired = mg.items.some(({ item }) => item.status !== 'Expired');
                          const anyPending = mg.items.some(({ m }) => m.pending > 0);
                          const firstBlockedGate = mg.items
                            .map(({ item }) => evaluateAssignmentFloorCustodyGate(item, materialRequisitions))
                            .find(g => !g.allowed);
                          const firstBlockedSeq = mg.items
                            .map(({ item }) => evaluateAssignmentProcessSequenceGate(item, seqScope, getAssignmentLiveMetrics))
                            .find(s => !s.allowed);
                          const anyAllowed = mg.items.some(({ item, m }) => {
                            const g = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                            const s = evaluateAssignmentProcessSequenceGate(item, seqScope, getAssignmentLiveMetrics);
                            return item.status !== 'Expired' && g.allowed && s.allowed && m.pending > 0 && s.unlockedRemaining > 0;
                          });
                          const isRowUpdating = showOutputLogger && activeEodModelKey === mg.key;
                          const canOpenRowEod = anyNotExpired && anyPending && anyAllowed;
                          return (
                            <div
                              key={mg.key || idx}
                              onClick={() => {
                                if (!canOpenRowEod) {
                                  if (!anyNotExpired) {
                                    setToastMessage('Expired job/shift par EOD output update nahi ho sakta.');
                                    setTimeout(() => setToastMessage(null), 4000);
                                  } else if (firstBlockedGate?.reason) {
                                    setToastMessage(firstBlockedGate.reason);
                                    setTimeout(() => setToastMessage(null), 4500);
                                  } else if (firstBlockedSeq?.reason) {
                                    setToastMessage(firstBlockedSeq.reason);
                                    setTimeout(() => setToastMessage(null), 4500);
                                  }
                                  return;
                                }
                                if (isRowUpdating) {
                                  clearFormDraft(outputDraftKey);
                                  setShowOutputLogger(false);
                                } else {
                                  setSelectedAssignmentId(firstEligibleItem.id);
                                  handleSelectStage('stage_3_topcoat', firstEligibleItem);
                                  setShowOutputLogger(true);
                                }
                              }}
                              className={`bg-[#fafafb] rounded-[16px] border p-3 space-y-1.5 text-xs transition ${
                                isRowUpdating ? 'border-[#c09748] bg-[#faf7ed]/70' : 'border-[#ececec]'
                              } ${canOpenRowEod ? 'cursor-pointer active:scale-[0.99]' : ''}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#17191c] break-words leading-snug">
                                    {idx + 1}. {mg.partTitle}
                                  </div>
                                  {mg.hasValidCode && (
                                    <div className="text-[10.5px] font-mono text-[#777b86]">{mg.rawCode}</div>
                                  )}
                                </div>
                                <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold shrink-0">
                                  {mg.shadeLabel}
                                </span>
                              </div>
                              {mg.items.length > 1 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {mg.items.map(({ item, m }) => (
                                    <span
                                      key={item.id}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-[#ececec] text-[10px] text-[#777b86]"
                                    >
                                      <span className="font-semibold text-[#17191c]">
                                        {item.processStage || 'Process'}
                                      </span>
                                      <span>({formatPainterName(item.painterName)}):</span>
                                      <span className="font-mono text-[#8a6521] font-semibold">
                                        {m.completedGood.toLocaleString('en-IN')} OK
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#ececec] font-mono text-[11px]">
                                <div className="flex items-center gap-2.5">
                                  <span className="text-[#777b86]">
                                    Tgt: <strong className="text-[#17191c]">{mg.modelTarget.toLocaleString('en-IN')}</strong>
                                  </span>
                                  <span className="text-[#8a6521] font-bold">
                                    {mg.modelCompletedGood.toLocaleString('en-IN')} OK
                                  </span>
                                  <span className="font-bold text-[#17191c]">
                                    Bal: {mg.modelPending.toLocaleString('en-IN')}
                                  </span>
                                </div>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const delIds = mg.items.map(x => x.item.id || x.item.assignmentId).filter(Boolean);
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'PAINTER_ASSIGNMENT',
                                        key: delIds.join(','),
                                        entityLabel: 'Painter Task',
                                        title: `Delete ${mg.partTitle} (${mg.shadeLabel})`,
                                        cascadeItems: [
                                          `${delIds.length} Task Row${delIds.length > 1 ? 's' : ''}`,
                                          'Associated EOD Logs & Material Consumption',
                                          'Pending Store Demand (if exclusive)'
                                        ],
                                        onAfterDelete: () => {
                                          const delSet = new Set(delIds);
                                          setLiveProgressLogs(prev =>
                                            prev.filter(l => !(l.assignmentId && delSet.has(l.assignmentId)))
                                          );
                                          if (shiftGroupAssignments.length <= delIds.length) {
                                            closePainterDetailsModal();
                                          } else if (delSet.has(activeTab2Assignment.id)) {
                                            const fallback = shiftGroupAssignments.find(a => !delSet.has(a.id));
                                            if (fallback) setSelectedAssignmentId(fallback.id);
                                          }
                                        }
                                      });
                                    }}
                                    className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center justify-center cursor-pointer shrink-0"
                                    title="Super Admin Delete Model Tasks"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        <div className="rounded-[14px] bg-[#f2f2f3] border border-[#dcdfe4] px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono font-bold">
                          <span className="text-[#17191c]">TOTAL: {groupTarget.toLocaleString('en-IN')} Pcs</span>
                          <span className="text-[#8a6521]">Bal: {groupPending.toLocaleString('en-IN')} Pcs</span>
                        </div>
                      </div>

                      {/* Inline EOD Final Output Form (Expands below table on row click) */}
                      {showOutputLogger && (
                        <form
                          onSubmit={handleSaveOutputBatch}
                          className="p-5 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-4 animate-in fade-in duration-150"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#f4e5be]">
                            <div className="min-w-0">
                              <h4 className="font-serif text-base text-[#17191c] truncate">
                                EOD Output • {activeTab2Assignment.partDescription || activeTab2Assignment.partCode || 'Model'}
                              </h4>
                              <span className="text-[11px] font-mono text-[#8a6521]">
                                {activeTab2Assignment.colorShade || 'Standard'} • {activeTab2Assignment.processStage || 'Assigned Process'} ({formatPainterName(activeTab2Assignment.painterName)}) •{' '}
                                {processSequenceGate.prevStageName
                                  ? `Unlocked ${currentStageMaxAllowed.toLocaleString('en-IN')} Pcs from ${processSequenceGate.prevStageName} (Bal ${metrics.pending.toLocaleString('en-IN')})`
                                  : `Pending ${currentStageMaxAllowed.toLocaleString('en-IN')} Pcs`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              {!isEodLocked && currentStageMaxAllowed > 0 && !isOperatorBlocked && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLogPiecesSprayed(currentStageMaxAllowed);
                                    setLogGoodPieces(currentStageMaxAllowed);
                                    setLogReworkPieces(0);
                                    setLogRejectPieces(0);
                                  }}
                                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#c09748]/50 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs active:scale-95"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>Mark All Remaining OK ({currentStageMaxAllowed} Pcs)</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {activeEodModelAssignments.length > 1 && (
                            <div className="space-y-1.5">
                              <label className="text-[10.5px] font-mono font-bold text-[#17191c] uppercase tracking-wider block">
                                Select Process / Painter to Update *
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {activeEodModelAssignments.map(({ item, m }) => {
                                  const isSelectedProc = item.id === activeTab2Assignment.id;
                                  const procGate = evaluateAssignmentFloorCustodyGate(item, materialRequisitions);
                                  const itemSeqGate = evaluateAssignmentProcessSequenceGate(
                                    item,
                                    seqScope,
                                    getAssignmentLiveMetrics
                                  );
                                  const isItemLocked =
                                    item.status === 'Expired' || !procGate.allowed || !itemSeqGate.allowed;
                                  const statusHint =
                                    item.status === 'Expired'
                                      ? 'Expired'
                                      : !procGate.allowed
                                        ? 'Store Locked'
                                        : !itemSeqGate.allowed
                                          ? `Locked (${itemSeqGate.prevStageName || 'Prev'})`
                                          : m.pending <= 0
                                            ? 'Done'
                                            : itemSeqGate.prevStageName
                                              ? `${itemSeqGate.unlockedRemaining.toLocaleString('en-IN')} Ready`
                                              : `${m.pending.toLocaleString('en-IN')} Bal`;
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedAssignmentId(item.id);
                                        setChemTargetAssignmentId(item.id);
                                        handleSelectStage('stage_3_topcoat', item);
                                      }}
                                      title={!itemSeqGate.allowed ? itemSeqGate.reason : undefined}
                                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition cursor-pointer ${
                                        isSelectedProc
                                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748] font-bold shadow-2xs'
                                          : isItemLocked
                                            ? 'bg-[#fafafb] text-[#777b86] border-[#dcdfe4] opacity-75'
                                            : 'bg-white hover:bg-[#fafafb] text-[#17191c] border-[#dcdfe4] font-semibold'
                                      }`}
                                    >
                                      {isItemLocked && <Lock className="w-3 h-3 text-[#777b86] shrink-0" />}
                                      <span>{item.processStage || 'Process'}</span>
                                      <span className="text-[#777b86]">—</span>
                                      <span>{formatPainterName(item.painterName)}</span>
                                      <span className="font-mono text-[10.5px] text-[#777b86]">
                                        ({statusHint})
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {isEodLocked && eodLockReason && (
                            <div className="p-3 rounded-[14px] bg-white border border-[#f4e5be] flex items-center gap-2 text-xs text-[#8a6521]">
                              <Lock className="w-4 h-4 text-[#c09748] shrink-0" />
                              <span>{eodLockReason}</span>
                            </div>
                          )}

                          {isOperatorBlocked && (
                            <div className="p-3 rounded-[14px] bg-[#fafafb] border border-[#dcdfe4] flex items-center gap-2 text-xs text-[#17191c]">
                              <Lock className="w-4 h-4 text-[#777b86] shrink-0" />
                              <span>
                                <strong>Maker–Checker Lock:</strong> Supervisor or QA login required to verify EOD Final OK output.
                              </span>
                            </div>
                          )}

                          {anomaly.isFlagged && logReworkPieces === 0 && (
                            <div className="p-3 rounded-[14px] bg-amber-50 border border-amber-300 flex items-start gap-2 text-xs text-amber-950">
                              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                              <span>
                                <strong>Audit Warning:</strong> Extra paint/chemical consumption detected ({anomaly.reasons.join(', ')}) with <strong>Rework = 0</strong>. Verify counts before saving.
                              </span>
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-[#17191c] block">
                                Total Finished (EOD) *
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, currentStageMaxAllowed)}
                                value={logPiecesSprayed}
                                onChange={e => handleSprayedPiecesChange(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-sm font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                required
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-[#8a6521] block">
                                Direct OK (Passed)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={logPiecesSprayed}
                                value={logGoodPieces}
                                onChange={e => handleGoodPiecesChange(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#f4e5be] font-mono text-sm font-bold text-[#8a6521] focus:outline-none focus:border-[#c09748]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-amber-800 block">
                                Rework (Re-Spray/Touch-Up)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={logPiecesSprayed}
                                value={logReworkPieces}
                                onChange={e => handleReworkPiecesChange(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-[14px] bg-white border border-amber-300 font-mono text-sm font-bold text-amber-900 focus:outline-none focus:border-amber-500"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-[#777b86] block">
                                Dead Scrap (Rejected)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={logPiecesSprayed}
                                value={logRejectPieces}
                                onChange={e => handleRejectPiecesChange(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-sm font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                              />
                            </div>
                          </div>

                          {(logReworkPieces > 0 || logRejectPieces > 0) && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                              <div className="space-y-1">
                                <label className="text-[10.5px] font-mono font-bold text-[#17191c] block">
                                  Defect Reason (ISO QA Code)
                                </label>
                                <select
                                  value={logDefectReason}
                                  onChange={e => setLogDefectReason(e.target.value)}
                                  className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs font-medium text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                >
                                  {DEFECT_PRESET_OPTIONS.map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                </select>
                              </div>

                              {logReworkPieces > 0 && (
                                <div className="space-y-1">
                                  <label className="text-[10.5px] font-mono font-bold text-amber-900 block">
                                    ISO 8.7 Corrective / Rework Action
                                  </label>
                                  <select
                                    value={logReworkAction}
                                    onChange={e => setLogReworkAction(e.target.value)}
                                    className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs font-medium text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                  >
                                    {ISO_REWORK_ACTIONS.map(act => (
                                      <option key={act} value={act}>{act}</option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                            <div className="space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-[#777b86] block">
                                EOD Log Time
                              </label>
                              <input
                                type="text"
                                value={logTimeInput}
                                onChange={e => setLogTimeInput(e.target.value)}
                                placeholder="e.g. 06:30 PM"
                                className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                              />
                            </div>

                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-[#777b86] block">
                                QA / Supervisor Remarks (Optional)
                              </label>
                              <input
                                type="text"
                                value={logRemarksInput}
                                onChange={e => setLogRemarksInput(e.target.value)}
                                placeholder="e.g. Final gloss & shade matched against master sample..."
                                className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                clearFormDraft(outputDraftKey);
                                setShowOutputLogger(false);
                              }}
                              className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={isEodLocked || isOperatorBlocked || logPiecesSprayed <= 0 || currentStageMaxAllowed <= 0}
                              className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                            >
                              <Save className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Save EOD Output ({logPiecesSprayed} Pcs)</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {activeTab2Assignment.supervisorNotes && (
                      <div className="px-3.5 py-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs text-[#777b86]">
                        <span className="font-semibold text-[#17191c]">Supervisor Note: </span>
                        {activeTab2Assignment.supervisorNotes}
                      </div>
                    )}

              {/* Section: Materials & Chemicals */}
              {(() => {
                const groupAssignmentIds = new Set<string>(shiftGroupIdSet);
                groupAssignmentIds.add(activeTab2Assignment.id);
                if (activeTab2Assignment.assignmentId) groupAssignmentIds.add(activeTab2Assignment.assignmentId);

                const groupPainterKeys = new Set(
                  shiftGroupAssignments.map(a => a.painterName.trim().toLowerCase()).filter(Boolean)
                );

                const rawPainterChemLogs = assignmentMaterialLogs.filter(
                  l =>
                    groupAssignmentIds.has(l.assignmentId) ||
                    (!l.assignmentId &&
                      (l.masterJobCardNo === jobCardNo || l.masterJobCardId === jobCardNo) &&
                      groupPainterKeys.has(l.painterName.trim().toLowerCase()))
                );

                // Consolidate split model logs into one row per painter + process + chemical + slip
                const consolidatedLogMap = new Map<
                  string,
                  { log: AssignmentMaterialLog; painterName: string; processStage: string }
                >();
                rawPainterChemLogs.forEach(log => {
                  const matchedAsg =
                    shiftGroupById.get(log.assignmentId) ||
                    shiftGroupAssignments.find(
                      a =>
                        a.painterName.trim().toLowerCase() === log.painterName.trim().toLowerCase() &&
                        (!log.processStage ||
                          (a.processStage || '').trim().toLowerCase() === log.processStage.trim().toLowerCase())
                    ) ||
                    activeTab2Assignment;
                  const resolvedPainter = formatPainterName(matchedAsg?.painterName || log.painterName);
                  const resolvedProcess = (log.processStage || matchedAsg?.processStage || '-').trim();
                  const slipRef = (log.minNo || log.mrnNo || '').trim().toLowerCase();
                  const key = `${resolvedPainter.toLowerCase()}__${resolvedProcess.toLowerCase()}__${log.materialName.trim().toLowerCase()}__${(log.uom || 'Litres').toLowerCase()}__${slipRef}`;
                  const existing = consolidatedLogMap.get(key);
                  if (existing) {
                    existing.log.issuedQty = Number(
                      (Number(existing.log.issuedQty || 0) + Number(log.issuedQty || 0)).toFixed(2)
                    );
                    existing.log.netConsumedQty = Number(
                      (Number(existing.log.netConsumedQty || 0) + Number(log.netConsumedQty || 0)).toFixed(2)
                    );
                  } else {
                    consolidatedLogMap.set(key, {
                      log: {
                        ...log,
                        issuedQty: Number(Number(log.issuedQty || 0).toFixed(2)),
                        netConsumedQty: Number(Number(log.netConsumedQty || 0).toFixed(2))
                      },
                      painterName: resolvedPainter,
                      processStage: resolvedProcess
                    });
                  }
                });
                const painterChemLogs = Array.from(consolidatedLogMap.values());

                const painterMrns = materialRequisitions.filter(
                  r =>
                    r.jobCardNo === jobCardNo &&
                    (r.painterDemands || []).some(pd => groupAssignmentIds.has(pd.assignmentId))
                );

                type UnifiedChemRow = {
                  id: string;
                  materialName: string;
                  materialType: string;
                  painterName: string;
                  processStage: string;
                  batchNumber: string;
                  mrnNo: string;
                  minNo: string;
                  qty: number;
                  uom: string;
                  dateLabel: string;
                  storeIncharge: string;
                  receivedBy: string;
                  netConsumedQty: number;
                  goodReturnedQty: number;
                  custodyStatus: 'accepted' | 'dispatched' | 'pending' | 'direct';
                };

                const unifiedChemRows: UnifiedChemRow[] = [];
                const transferredMrnKeys = new Set<string>();

                painterChemLogs.forEach(({ log, painterName, processStage }) => {
                  const linkedMrn = materialRequisitions.find(
                    r =>
                      (log.mrnNo && r.mrnNo === log.mrnNo) ||
                      (log.minNo && (r.issuedSlipNo === log.minNo || r.minNo === log.minNo))
                  );
                  const resolvedMrnNo = (log.mrnNo || linkedMrn?.mrnNo || '').trim();
                  if (resolvedMrnNo) {
                    transferredMrnKeys.add(
                      `${resolvedMrnNo.toLowerCase()}__${log.materialName.trim().toLowerCase()}__${processStage.toLowerCase()}`
                    );
                    transferredMrnKeys.add(
                      `${resolvedMrnNo.toLowerCase()}__${log.materialName.trim().toLowerCase()}`
                    );
                  }
                  const isAcceptedOnFloor = !linkedMrn || isMrnAcceptedByProduction(linkedMrn);
                  unifiedChemRows.push({
                    id: log.id,
                    materialName: log.materialName,
                    materialType: log.materialType || 'Chemical',
                    painterName,
                    processStage,
                    batchNumber: (log.batchNumber || '').trim(),
                    mrnNo: resolvedMrnNo,
                    minNo: (log.minNo || linkedMrn?.issuedSlipNo || linkedMrn?.minNo || '').trim(),
                    qty: Number(log.issuedQty || 0),
                    uom: log.uom || 'Litres',
                    dateLabel: (log.logDate || log.date || linkedMrn?.date || '').trim(),
                    storeIncharge: (linkedMrn?.storeInchargeName || '').trim(),
                    receivedBy: (linkedMrn?.receivedBy || '').trim(),
                    netConsumedQty: Number(log.netConsumedQty || 0),
                    goodReturnedQty: Number(log.goodReturnedQty || 0),
                    custodyStatus: isAcceptedOnFloor ? 'accepted' : 'dispatched'
                  });
                });

                painterMrns.forEach(pmrn => {
                  if (pmrn.status !== 'Pending Store Issue') return;
                  const matchingDemands = (pmrn.painterDemands || []).filter(pd =>
                    groupAssignmentIds.has(pd.assignmentId)
                  );
                  const pendingChemMap = new Map<string, UnifiedChemRow>();
                  matchingDemands.forEach(pd => {
                    const pdAsg = shiftGroupById.get(pd.assignmentId);
                    (pd.companyMaterials || []).forEach((cm, cmIdx) => {
                      if (cm.isDirectFloorAssign || !cm.materialName.trim() || Number(cm.qty) <= 0) return;
                      const matProc = (cm.processStage || pdAsg?.processStage || '-').trim();
                      const ownerAsg =
                        (cm.processStage &&
                          shiftGroupAssignments.find(
                            a => (a.processStage || '').trim().toLowerCase() === matProc.toLowerCase()
                          )) ||
                        pdAsg;
                      const matPainter = formatPainterName(ownerAsg?.painterName || pd.painterName || '-');
                      const mrnProcKey = `${pmrn.mrnNo.trim().toLowerCase()}__${cm.materialName.trim().toLowerCase()}__${matProc.toLowerCase()}`;
                      const mrnLooseKey = `${pmrn.mrnNo.trim().toLowerCase()}__${cm.materialName.trim().toLowerCase()}`;
                      if (transferredMrnKeys.has(mrnProcKey) || transferredMrnKeys.has(mrnLooseKey)) return;

                      const rowKey = `${pmrn.mrnNo.trim().toLowerCase()}__${matPainter.toLowerCase()}__${matProc.toLowerCase()}__${cm.materialName.trim().toLowerCase()}__${(cm.uom || 'Litres').toLowerCase()}`;
                      const existing = pendingChemMap.get(rowKey);
                      if (existing) {
                        existing.qty = Number((existing.qty + Number(cm.qty)).toFixed(2));
                      } else {
                        pendingChemMap.set(rowKey, {
                          id: `mrn_${pmrn.mrnNo}_${cmIdx}_${rowKey}`,
                          materialName: cm.materialName,
                          materialType: cm.materialType || 'Floor Demand',
                          painterName: matPainter,
                          processStage: matProc,
                          batchNumber: (cm.batchNumber || cm.sourceGrnNo || '').trim(),
                          mrnNo: pmrn.mrnNo,
                          minNo: (pmrn.issuedSlipNo || pmrn.minNo || '').trim(),
                          qty: Number(Number(cm.qty || 0).toFixed(2)),
                          uom: cm.uom || 'Litres',
                          dateLabel: (pmrn.date || '').trim(),
                          storeIncharge: (pmrn.storeInchargeName || '').trim(),
                          receivedBy: (pmrn.receivedBy || '').trim(),
                          netConsumedQty: 0,
                          goodReturnedQty: 0,
                          custodyStatus: 'pending'
                        });
                      }
                    });
                  });
                  pendingChemMap.forEach(row => unifiedChemRows.push(row));
                });

                // Include Direct Floor Assign chemicals (non-GRN items with no Store MRN)
                const directChemMap = new Map<string, UnifiedChemRow>();
                painterAssignments
                  .filter(a => groupAssignmentIds.has(a.id) || (a.assignmentId && groupAssignmentIds.has(a.assignmentId)))
                  .forEach(asg => {
                    const asgPainter = formatPainterName(asg.painterName);
                    const asgProcDefault = (asg.processStage || '-').trim();
                    (asg.plannedMaterials || []).forEach(cm => {
                      if (!cm.isDirectFloorAssign || !cm.materialName.trim() || Number(cm.qty) <= 0) return;
                      const matProc = (cm.processStage || asgProcDefault).trim();
                      const dKey = `${asgPainter.toLowerCase()}__${matProc.toLowerCase()}__${cm.materialName.trim().toLowerCase()}__${cm.materialType}__${cm.uom}`;
                      const existing = directChemMap.get(dKey);
                      if (existing) {
                        existing.qty = Number((existing.qty + Number(cm.qty)).toFixed(2));
                      } else {
                        directChemMap.set(dKey, {
                          id: `direct_${dKey}`,
                          materialName: cm.materialName,
                          materialType: cm.materialType || 'Chemical',
                          painterName: asgPainter,
                          processStage: matProc,
                          batchNumber: 'Direct Floor (No Store Req)',
                          mrnNo: '',
                          minNo: '',
                          qty: Number(Number(cm.qty).toFixed(2)),
                          uom: cm.uom || 'Litres',
                          dateLabel: asg.assignmentDate || '',
                          storeIncharge: '',
                          receivedBy: '',
                          netConsumedQty: 0,
                          goodReturnedQty: 0,
                          custodyStatus: 'direct'
                        });
                      }
                    });
                  });
                directChemMap.forEach(row => unifiedChemRows.push(row));

                const resolvedChemTargetAsg =
                  shiftGroupAssignments.find(a => a.id === chemTargetAssignmentId) || activeTab2Assignment;
                const painterProcessOptions = batchSummary.painterProcessSummaries;

                const getChemBadgeProps = (status: UnifiedChemRow['custodyStatus']) => {
                  if (status === 'direct') {
                    return {
                      cls: 'bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]',
                      label: 'Direct Assign',
                      accepted: false
                    };
                  }
                  if (status === 'accepted') {
                    return {
                      cls: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]',
                      label: 'Accepted on Floor',
                      accepted: true
                    };
                  }
                  if (status === 'dispatched') {
                    return {
                      cls: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]',
                      label: 'Dispatched (Accept Pending)',
                      accepted: false
                    };
                  }
                  return {
                    cls: 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]',
                    label: 'Pending Store Transfer',
                    accepted: false
                  };
                };

                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                        Materials &amp; Chemicals ({unifiedChemRows.length})
                      </span>

                      {!isShiftExpired && (
                        <button
                          type="button"
                          onClick={() => setShowIssueChemDrawer(prev => !prev)}
                          className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shrink-0 active:scale-95 shadow-2xs"
                        >
                          {showIssueChemDrawer ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{showIssueChemDrawer ? 'Close Form' : 'Add Chemical'}</span>
                        </button>
                      )}
                    </div>

                    {showIssueChemDrawer && (
                      <div className="p-4 rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] space-y-3 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#8a6521]">
                            Raise Store Demand ({resolvedChemTargetAsg.processStage || 'Process'} • {formatPainterName(resolvedChemTargetAsg.painterName)})
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {[
                              { label: 'PAINT', type: 'PAINT' as PainterChemicalType },
                              { label: 'THINNER', type: 'THINNER' as PainterChemicalType },
                              { label: 'HARDNER', type: 'HARDNER' as PainterChemicalType },
                              { label: 'PRIMER', type: 'PRIMER' as PainterChemicalType },
                              { label: 'LEQUER', type: 'LEQUER' as PainterChemicalType },
                              { label: 'CUBIC FILM ROLE', type: 'CUBIC FILM ROLE' as PainterChemicalType }
                            ].map(preset => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setChemName(preset.label);
                                  setChemType(preset.type);
                                  setChemSelectedGrn(null);
                                }}
                                className="px-2.5 py-0.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {painterProcessOptions.length > 1 && (
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-mono font-bold text-[#17191c] block">
                              Assign Chemical To Painter / Process *
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {painterProcessOptions.map(pp => {
                                const isSel = pp.primaryAssignment.id === resolvedChemTargetAsg.id;
                                return (
                                  <button
                                    key={pp.key}
                                    type="button"
                                    onClick={() => setChemTargetAssignmentId(pp.primaryAssignment.id)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] transition cursor-pointer ${
                                      isSel
                                        ? 'bg-white text-[#8a6521] border-[#c09748] font-bold shadow-2xs'
                                        : 'bg-[#fafafb] hover:bg-white text-[#17191c] border-[#dcdfe4] font-medium'
                                    }`}
                                  >
                                    <span>{pp.painterLabel}</span>
                                    <span className="text-[#777b86]">•</span>
                                    <span>{pp.processStage}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div data-pk-dropdown-scope className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-5 space-y-1">
                            <label className="text-[11px] font-mono font-bold text-[#17191c] block">Material Name *</label>
                            <TypeableDropdown<PainterChemicalCatalogMeta>
                              value={chemName}
                              expandToScope
                              headerLabel="In-Stock GRN Lots (FIFO) & Vendor Materials"
                              selectedOptionId={
                                chemSelectedGrn?.batchId
                                  ? `grn__${chemSelectedGrn.batchId}`
                                  : chemName.trim()
                                    ? `dir__${chemName.trim().toLowerCase()}`
                                    : undefined
                              }
                              richOptions={chemicalCatalogOptions}
                              onChange={val => {
                                setChemName(val);
                                setChemSelectedGrn(null);
                              }}
                              onSelectOption={opt => {
                                const meta = opt.meta;
                                if (!meta) return;
                                setChemName(opt.value);
                                setChemUom(meta.uom);
                                if (meta.kind === 'GRN_FIFO' && meta.batchId) {
                                  setChemSelectedGrn({
                                    batchId: meta.batchId,
                                    grnNo: meta.grnNo || '',
                                    supplierBatchNo: meta.supplierBatchNo,
                                    balanceQty: meta.balanceQty
                                  });
                                } else {
                                  setChemSelectedGrn(null);
                                }
                              }}
                              placeholder="Pick GRN (FIFO) or type Direct material..."
                              inputClassName="h-9.5 rounded-[14px]"
                            />
                          </div>
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[11px] font-mono font-bold text-[#17191c] block">Type</label>
                            <select
                              value={chemType}
                              onChange={e => {
                                const nextType = e.target.value as PainterChemicalType;
                                setChemType(nextType);
                                if (nextType === 'CUBIC FILM ROLE' && !chemSelectedGrn) {
                                  setChemUom('Meter');
                                }
                              }}
                              className="w-full px-2.5 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            >
                              {PAINTER_CHEMICAL_TYPE_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-mono font-bold text-[#17191c] block">Daily Qty *</label>
                            <input
                              type="number"
                              min={0.1}
                              step="0.1"
                              value={chemQty}
                              onChange={e => setChemQty(Number(e.target.value))}
                              className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] font-mono text-xs font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-mono font-bold text-[#17191c] block">UOM</label>
                            <select
                              value={chemUom}
                              onChange={e => setChemUom(e.target.value as PainterChemicalUom)}
                              className="w-full px-2.5 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            >
                              <option value="Litres">Litres</option>
                              <option value="Kg">Kg</option>
                              <option value="Pcs">Pcs</option>
                              <option value="Meter">Meter</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[10.5px] font-mono text-[#777b86]">
                            {chemSelectedGrn
                              ? `Store Request against ${chemSelectedGrn.grnNo} (${chemSelectedGrn.balanceQty ?? 0} ${chemUom} avail)`
                              : 'Direct Floor Assign — Store me request nahi jayega'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setShowIssueChemDrawer(false);
                                setChemSelectedGrn(null);
                              }}
                              className="px-4 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!chemName.trim() || chemQty <= 0) {
                                  setToastMessage('⚠️ Material Name aur Qty (> 0) dono bharna zaroori hai.');
                                  setTimeout(() => setToastMessage(null), 4000);
                                  return;
                                }
                                const isDirect = !chemSelectedGrn;
                                const res = requestAssignmentChemicals(
                                  resolvedChemTargetAsg.id,
                                  [
                                    {
                                      materialName: chemName.trim(),
                                      materialType: chemType,
                                      batchNumber: chemSelectedGrn?.supplierBatchNo || chemBatch.trim() || undefined,
                                      stockBatchId: chemSelectedGrn?.batchId,
                                      sourceGrnNo: chemSelectedGrn?.grnNo,
                                      isDirectFloorAssign: isDirect,
                                      qty: chemQty,
                                      uom: chemUom,
                                      colour: resolvedChemTargetAsg.colorShade || undefined,
                                      processStage: resolvedChemTargetAsg.processStage
                                    }
                                  ],
                                  currentJcForModals
                                );
                                if (!res.success) {
                                  setToastMessage(`⚠️ ${res.error || 'Store Demand create nahi ho saki.'}`);
                                  setTimeout(() => setToastMessage(null), 4500);
                                  return;
                                }
                                clearFormDraft(chemDrawerDraftKey);
                                setShowIssueChemDrawer(false);
                                setChemBatch('');
                                setChemName('');
                                setChemSelectedGrn(null);
                                setToastMessage(
                                  isDirect || !res.mrnNo
                                    ? `✓ ${chemName.trim()} assigned directly on floor (No Store request).`
                                    : `✓ Floor Demand (${res.mrnNo}) sent to Store for ${chemName.trim()} (${chemSelectedGrn.grnNo})!`
                                );
                                setTimeout(() => setToastMessage(null), 4000);
                              }}
                              className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                            >
                              <Save className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>{chemSelectedGrn ? 'Send Demand to Store' : 'Assign Directly on Floor'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {unifiedChemRows.length === 0 ? (
                      <div className="px-4 py-3.5 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec]">
                        No materials or chemicals assigned yet.
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                          <table className="w-full table-fixed text-left text-xs border-collapse">
                            <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                              <tr className="divide-x divide-[#ececec]">
                                <th className="py-2.5 px-3 w-[28%]">MATERIAL</th>
                                <th className="py-2.5 px-3 w-[22%]">PAINTER / PROCESS</th>
                                <th className="py-2.5 px-3 w-[20%]">BATCH / REF</th>
                                <th className="py-2.5 px-3 w-[12%] text-right">ISSUED</th>
                                <th className="py-2.5 px-3 w-[18%] text-right">STATUS</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                              {unifiedChemRows.map(row => {
                                const badge = getChemBadgeProps(row.custodyStatus);
                                const refText = [row.batchNumber, row.mrnNo || row.minNo].filter(Boolean).join(' • ') || '-';
                                return (
                                  <tr key={row.id} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition align-middle">
                                    <td className="py-2.5 px-3 min-w-0">
                                      <div className="font-semibold text-[#17191c] truncate" title={row.materialName}>
                                        {row.materialName}
                                      </div>
                                      <div className="text-[10.5px] text-[#777b86] truncate">{row.materialType}</div>
                                    </td>
                                    <td className="py-2.5 px-3 min-w-0">
                                      <div className="font-semibold text-[#17191c] truncate" title={`${row.painterName} • ${row.processStage}`}>
                                        {row.painterName || '-'}
                                      </div>
                                      <span className="inline-flex items-center px-2 py-0.5 mt-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold">
                                        {row.processStage || '-'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#777b86] truncate" title={refText}>
                                      {refText}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#8a6521] whitespace-nowrap">
                                      {row.qty} {row.uom}
                                    </td>
                                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${badge.cls}`}>
                                        {badge.accepted && <CheckCircle2 className="w-3 h-3 text-[#c09748]" />}
                                        <span>{badge.label}</span>
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Cards (<640px) */}
                        <div className="sm:hidden space-y-2">
                          {unifiedChemRows.map(row => {
                            const badge = getChemBadgeProps(row.custodyStatus);
                            return (
                              <div key={row.id} className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[#17191c] truncate">{row.materialName}</span>
                                  <span className="font-mono font-bold text-[#8a6521] shrink-0">
                                    {row.qty} {row.uom}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10.5px] font-semibold text-[#17191c]">
                                    <span>{row.painterName || '-'}</span>
                                    <span className="text-[#777b86]">•</span>
                                    <span className="text-[#8a6521]">{row.processStage || '-'}</span>
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px] text-[#777b86]">
                                  <span className="font-mono truncate">
                                    {row.batchNumber || row.mrnNo || row.minNo || row.materialType}
                                  </span>
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* 4. Timestamped Painter Activity & Stage Output Logs */}
              {(() => {
                const groupPainterKeysForLogs = new Set(
                  shiftGroupAssignments.map(a => a.painterName.trim().toLowerCase()).filter(Boolean)
                );
                const painterActivityLogs = liveProgressLogs.filter(
                  l =>
                    (l.assignmentId && shiftGroupIdSet.has(l.assignmentId)) ||
                    (!l.assignmentId &&
                      l.painterName &&
                      groupPainterKeysForLogs.has(l.painterName.trim().toLowerCase()))
                );

                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                        Activity Logs ({painterActivityLogs.length})
                      </span>
                    </div>

                    {painterActivityLogs.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec] text-center">
                        No output logs recorded yet for this shift.
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                          <table className="w-full table-fixed text-left text-xs border-collapse">
                            <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                              <tr className="divide-x divide-[#ececec]">
                                <th className="py-2.5 px-3 w-[15%]">DATE &amp; TIME</th>
                                <th className="py-2.5 px-3 w-[39%]">MODEL / COATING</th>
                                <th className="py-2.5 px-3 text-right w-[21%]">OUTPUT</th>
                                <th className="py-2.5 px-3 text-right w-[25%]">BY</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                              {painterActivityLogs.map((log, idx) => {
                                const matchedAsg = log.assignmentId
                                  ? shiftGroupAssignments.find(
                                      a => a.id === log.assignmentId || a.assignmentId === log.assignmentId
                                    )
                                  : undefined;
                                const modelText =
                                  matchedAsg?.partDescription ||
                                  matchedAsg?.partCode ||
                                  log.stageName ||
                                  'EOD Output';
                                const procOwnerNote = matchedAsg
                                  ? `${matchedAsg.processStage || 'Process'} (${formatPainterName(matchedAsg.painterName)})`
                                  : log.painterName
                                    ? formatPainterName(log.painterName)
                                    : '';
                                const subNote = [procOwnerNote, log.defectReason, log.remarks].filter(Boolean).join(' • ');
                                const goodQty = Number(log.goodPieces ?? log.piecesCompleted ?? 0);
                                const rwQty = Number(log.reworkPieces || 0);
                                const scQty = Number(log.scrapPieces || 0);
                                const actorLabel = (log.recordedBy || '').trim() || '-';
                                return (
                                  <tr
                                    key={log.id || idx}
                                    className={`divide-x divide-[#ececec] transition align-middle ${
                                      idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'
                                    }`}
                                  >
                                    <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                                      <div className="text-[11px] font-semibold text-[#17191c]">{log.dateLabel}</div>
                                      <div className="text-[10.5px] text-[#777b86]">{log.timeLabel}</div>
                                    </td>
                                    <td className="py-2.5 px-3 min-w-0">
                                      <div className="font-semibold text-[#17191c] truncate" title={modelText}>
                                        {modelText}
                                      </div>
                                      {subNote && (
                                        <div className="text-[10.5px] text-[#777b86] truncate" title={subNote}>
                                          {subNote}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                                      <span className={goodQty > 0 ? 'font-bold text-[#8a6521]' : 'text-[#979799]'}>
                                        +{goodQty.toLocaleString('en-IN')} OK
                                      </span>
                                      {rwQty > 0 && <span className="text-[#777b86] ml-1">• {rwQty} RW</span>}
                                      {scQty > 0 && <span className="text-[#777b86] ml-1">• {scQty} Sc</span>}
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-[#17191c] break-words leading-snug" title={actorLabel}>
                                      {actorLabel}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Cards (<640px) */}
                        <div className="sm:hidden space-y-2">
                          {painterActivityLogs.map((log, idx) => {
                            const matchedAsg = log.assignmentId
                              ? shiftGroupAssignments.find(
                                  a => a.id === log.assignmentId || a.assignmentId === log.assignmentId
                                )
                              : undefined;
                            const modelText =
                              matchedAsg?.partDescription ||
                              matchedAsg?.partCode ||
                              log.stageName ||
                              'EOD Output';
                            const procOwnerNote = matchedAsg
                              ? `${matchedAsg.processStage || 'Process'} (${formatPainterName(matchedAsg.painterName)})`
                              : log.painterName
                                ? formatPainterName(log.painterName)
                                : '';
                            const goodQty = Number(log.goodPieces ?? log.piecesCompleted ?? 0);
                            const rwQty = Number(log.reworkPieces || 0);
                            const scQty = Number(log.scrapPieces || 0);
                            return (
                              <div key={log.id || idx} className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-1 text-xs">
                                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                                  <span className="text-[#777b86] truncate">{log.dateLabel} • {log.timeLabel}</span>
                                  <span className="font-bold text-[#8a6521] shrink-0">
                                    +{goodQty.toLocaleString('en-IN')} OK
                                    {rwQty > 0 ? ` • ${rwQty} RW` : ''}
                                    {scQty > 0 ? ` • ${scQty} Sc` : ''}
                                  </span>
                                </div>
                                <div className="font-semibold text-[#17191c] truncate" title={modelText}>
                                  {modelText}
                                </div>
                                {procOwnerNote && (
                                  <div className="text-[10.5px] text-[#8a6521] font-medium truncate">
                                    {procOwnerNote}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}
                  </div>

                  {/* Sticky Modal Footer */}
                  <div className="shrink-0 border-t border-[#ececec] px-4 sm:px-6 py-3 bg-[#fafafb] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(activeTab2Assignment.painterName)}
                        className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Painter PDF</span>
                      </button>

                      {currentUser.role === 'SUPER_ADMIN' && (
                        <button
                          type="button"
                          onClick={() => {
                            const groupIds = shiftGroupAssignments.map(a => a.id || a.assignmentId).filter(Boolean);
                            const painterLabel = formatPainterName(activeTab2Assignment.painterName);
                            openSuperAdminDeleteConfirm({
                              entityType: 'PAINTER_ASSIGNMENT',
                              key: groupIds.join(','),
                              entityLabel: 'Painter Shift Job',
                              title: `Delete ${painterLabel}'s Shift (${shiftDateLabel})`,
                              cascadeItems: [
                                `${shiftGroupAssignments.length} Painter Task${shiftGroupAssignments.length > 1 ? 's' : ''}`,
                                'EOD Activity Logs & Chemical Consumption Logs',
                                'Pending Store Floor Demands & Packing Slips'
                              ],
                              onAfterDelete: () => {
                                const deletedSet = new Set(groupIds);
                                setLiveProgressLogs(prev =>
                                  prev.filter(l => !(l.assignmentId && deletedSet.has(l.assignmentId)))
                                );
                                closePainterDetailsModal();
                                setToastMessage(`Deleted ${painterLabel}'s painter job.`);
                                setTimeout(() => setToastMessage(null), 3500);
                              }
                            });
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-[#777b86]" />
                          <span>Delete Job</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={closePainterDetailsModal}
                      className="px-4 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
                );
              })(),
              document.body
            )}

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#ececec]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] transition cursor-pointer active:scale-95 flex items-center gap-1.5 text-xs font-semibold"
                title="Back to Job Cards List"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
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
                <div><strong>Assigned Painter:</strong> {formatPainterName(painterName)}</div>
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
                <div className="text-[10px] text-gray-500">{currentUser.name || '-'}</div>
              </div>
              <div className="border-t border-[#17191c] pt-1">
                <strong>Received By (Painter)</strong>
                <div className="text-[10px] text-gray-500">{formatPainterName(painterName)}</div>
              </div>
              <div className="border-t border-[#17191c] pt-1">
                <strong>Approved By (Plant Head)</strong>
                <div className="text-[10px] text-gray-500">{initialData?.approvedBy || currentUser.name || '-'}</div>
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
        >
          <div 
            className="bg-white w-full max-w-4xl max-h-[88vh] rounded-[24px] border border-[#ececec] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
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
        <div className="fixed bottom-6 right-6 z-[90] bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 3-Tier Daily Painter Assignment Modal */}
      {showDailyAssignModal && (
        <DailyAssignmentModal
          isOpen={showDailyAssignModal}
          onClose={() => setShowDailyAssignModal(false)}
          masterJobCard={currentJcForModals}
          inwardParts={resolvedInwardParts}
          existingAssignments={currentJcAssignments}
          painters={painters.filter(p => matchesPlant(p.plant, currentJcForModals.plant || activePlant))}
          booths={paintingBooths.filter(b => matchesPlant(b.plant, currentJcForModals.plant || activePlant))}
          onAssignBatch={(batchData) => {
            const res = createPainterAssignmentsBatch(batchData, currentJcForModals);
            if (res?.success) {
              setShiftLedgerTab('ACTIVE');
              const totalPcs = batchData.taskLines.reduce((s, t) => s + Number(t.dailyTargetQty || 0), 0);
              const painterCount = batchData.painterEntries?.length || 1;
              const painterSummary =
                painterCount > 1
                  ? `${painterCount} Painters (${batchData.painterEntries?.map(e => formatPainterName(e.painterName)).join(', ')})`
                  : formatPainterName(batchData.painterName);
              setToastMessage(
                `✓ ${batchData.taskLines.length} Task${batchData.taskLines.length > 1 ? 's' : ''} (${totalPcs.toLocaleString('en-IN')} Pcs) assigned to ${painterSummary} — Floor Demand (${res.mrnNo || 'MRN'}) sent to Store!`
              );
              setTimeout(() => setToastMessage(null), 4000);
            }
            return res;
          }}
          onAssign={(assignmentData) => {
            const res = createPainterAssignment(assignmentData, currentJcForModals);
            if (res?.success) {
              setShiftLedgerTab('ACTIVE');
              setToastMessage(`✓ Daily Customer & Vendor materials assigned to ${formatPainterName(assignmentData.painterName)} — Floor Demand (${res.assignment?.storeDemandMrnNo || 'MRN'}) sent to Store!`);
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
        painters={(() => {
          const scoped = painters.filter(p => matchesPlant(p.plant, currentJcForModals.plant || activePlant));
          return scoped.length > 0 ? scoped : painters;
        })()}
        booths={(() => {
          const scoped = paintingBooths.filter(b => matchesPlant(b.plant, currentJcForModals.plant || activePlant));
          return scoped.length > 0 ? scoped : paintingBooths;
        })()}
        onConfirmTransfer={(params) => {
          const res = reassignPainterAssignment({
            ...params,
            transferredBy: currentUser?.name
          });
          if (res.success && res.newAssignment) {
            setSelectedAssignmentId(res.newAssignment.id);
            setToastMessage(
              `✓ Transferred ${params.transferQty.toLocaleString('en-IN')} Pcs to ${formatPainterName(params.newPainterName)} (${params.newBoothNumber}) • Audit logged!`
            );
            setTimeout(() => setToastMessage(null), 4000);
          }
          return res;
        }}
      />
    </div>
  );
};
