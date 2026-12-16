import React, { useState, useEffect, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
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
  groupPainterDemandsByPainter,
  resolveJobCardInwardParts,
  computeAssignmentBalance,
  evaluateAssignmentFloorCustodyGate,
  isMrnAcceptedByProduction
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
  Check,
  Lock,
  Unlock,
  Edit3,
  Tag,
  Eye,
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
import { matchesPlant } from '../utils/portalAuth';
import { downloadStandardJobCardPdf } from '../utils/pdfStandardHeader';
import { BalanceReturnModal } from './BalanceReturnModal';
import { ReassignPainterModal } from './ReassignPainterModal';
import { DailyAssignmentModal } from './DailyAssignmentModal';
import { PKDropdown } from './PKDropdown';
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
    currentUser, 
    grnList, 
    jobCards, 
    painters, 
    paintingBooths,
    getPainterActiveJobCount,
    balanceReturnSlips,
    painterAssignments,
    assignmentMaterialLogs,
    materialRequisitions,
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

  // Dedicated Tab state for Existing Job Card ('EXECUTION' | 'PAINTER_ASSIGNMENTS')
  const [existingCardTab, setExistingCardTab] = useState<'EXECUTION' | 'PAINTER_ASSIGNMENTS'>('EXECUTION');
  const [shiftLedgerTab, setShiftLedgerTab] = useState<'ACTIVE' | 'EXPIRED'>('ACTIVE');
  const [shiftSearchQuery, setShiftSearchQuery] = useState<string>('');
  const [isShiftFilterOpen, setIsShiftFilterOpen] = useState<boolean>(false);
  const [shiftFilters, setShiftFilters] = useState<ListFilterState>({ ...DEFAULT_LIST_FILTERS });
  const [tab2StatusTab, setTab2StatusTab] = useState<'ACTIVE' | 'EXPIRED'>('ACTIVE');
  const [tab2SearchQuery, setTab2SearchQuery] = useState<string>('');
  const [isTab2FilterOpen, setIsTab2FilterOpen] = useState<boolean>(false);
  const [tab2Filters, setTab2Filters] = useState<ListFilterState>({ ...DEFAULT_LIST_FILTERS });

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

  const shiftTimingFilterOptions = useMemo(
    () =>
      Array.from(new Set(currentJcAssignments.map(a => (a.shift || '').trim()).filter(Boolean)))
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
    if (f.status !== 'ALL' && (asg.shift || '').trim() !== f.status) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hay = [
        asg.painterName,
        asg.partDescription,
        asg.partCode,
        asg.colorShade,
        asg.boothNumber,
        asg.shift,
        asg.assignmentDate
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const tab2BaseShifts = tab2StatusTab === 'ACTIVE' ? activeJcShifts : expiredJcShifts;

  const tab2Assignments = useMemo(
    () => tab2BaseShifts.filter(a => matchesShiftQueryAndFilters(a, tab2SearchQuery, tab2Filters)),
    [tab2BaseShifts, tab2SearchQuery, tab2Filters]
  );

  useEffect(() => {
    if (selectedAssignmentId === 'ALL') return;
    if (tab2Assignments.length === 0) return;
    if (
      !selectedAssignmentId ||
      !tab2Assignments.some(a => a.id === selectedAssignmentId || a.assignmentId === selectedAssignmentId)
    ) {
      setSelectedAssignmentId(tab2Assignments[0].id);
    }
  }, [tab2Assignments, selectedAssignmentId]);

  const activeTab2Assignment = useMemo(() => {
    if (selectedAssignmentId === 'ALL' || !selectedAssignmentId) return null;
    return tab2Assignments.find(a => a.id === selectedAssignmentId || a.assignmentId === selectedAssignmentId) || null;
  }, [tab2Assignments, selectedAssignmentId]);

  const uniquePainterGroups = useMemo(() => {
    const map = new Map<string, {
      painterKey: string;
      displayName: string;
      assignments: PainterAssignment[];
      hasActive: boolean;
    }>();

    tab2Assignments.forEach(asg => {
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
  }, [tab2Assignments]);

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
        label: 'Delayed',
        badgeColor: 'bg-rose-50 text-rose-800 border-rose-200',
        detail: `Overdue by ${hours > 0 ? `${hours}h ` : ''}${mins}m`
      };
    }

    const remainingMins = Math.round(diffMs / 60000);
    const hours = Math.floor(remainingMins / 60);
    const mins = remainingMins % 60;

    if (hours < 2) {
      return {
        label: 'Ending Soon',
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

    const targetAssignment = activeTab2Assignment;
    if (targetAssignment) {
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
                    <span>{p.split(' ')[0]}</span>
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
                Exact paints, thinners, and hardeners consumed by painter {selectedPainterFilter !== 'ALL' ? selectedPainterFilter : (painterName || 'Vikram Patel')} on the floor.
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
                      <span className="text-[#777b86] font-mono">By {log.painterName || painterName || 'Painter'}</span>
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

            {/* Dedicated 3-Tab Pill Navigation (Zero Duplicate Hero Card) */}
            <div className="flex items-center gap-2 border-b border-[#ececec] pb-3.5 flex-wrap">
              <button
                type="button"
                onClick={() => setExistingCardTab('EXECUTION')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                  existingCardTab === 'EXECUTION'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs ring-1 ring-[#c09748]/20'
                    : 'bg-white text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#c09748]" />
                <span>1. Order Overview</span>
              </button>

              <button
                type="button"
                onClick={() => setExistingCardTab('PAINTER_ASSIGNMENTS')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                  existingCardTab === 'PAINTER_ASSIGNMENTS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs ring-1 ring-[#c09748]/20'
                    : 'bg-white text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#c09748]" />
                <span>2. Painters &amp; Materials ({currentJcAssignments.length})</span>
              </button>
            </div>

            {existingCardTab === 'EXECUTION' ? (
              <div className="space-y-5">

                {/* SECTION 1: EXECUTION SUMMARY */}
                <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#f2f2f3]">
                    <h2 className="font-serif font-normal text-lg sm:text-xl text-[#17191c]">
                      Order Summary
                    </h2>

                    <div className={`px-3 py-1 rounded-full border text-[11px] font-mono font-bold flex items-center gap-1.5 ${deadlineStatus.badgeColor}`}>
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{deadlineStatus.label}</span>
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

                {/* SECTION 2: ORDER REFERENCE & SUBSTRATE PARTS (ZERO DUPLICATION) */}
                <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#f2f2f3]">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c09748] block">
                        Order Reference &amp; Substrates
                      </span>
                      <h3 className="font-serif font-normal text-lg sm:text-xl text-[#17191c] mt-0.5">
                        Work Order Metadata &amp; Part Breakdown
                      </h3>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                      {resolvedInwardParts.length > 1 ? `${resolvedInwardParts.length} Part Types` : '1 Part Type'}
                    </span>
                  </div>

                  {/* Clean 4-Cell Reference Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                      <div className="text-[11px] font-medium text-[#777b86]">Party Name</div>
                      <div className="font-semibold text-sm text-[#17191c] mt-0.5 truncate" title={customer}>{customer || '-'}</div>
                    </div>
                    <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                      <div className="text-[11px] font-medium text-[#777b86]">Challan / WO Ref</div>
                      <div className="font-mono font-bold text-sm text-[#17191c] mt-0.5 truncate">{wNo || '-'}</div>
                    </div>
                    <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                      <div className="text-[11px] font-medium text-[#777b86]">Job Card No</div>
                      <div className="font-mono font-bold text-sm text-[#8a6521] mt-0.5 truncate">{jobCardNo || '-'}</div>
                    </div>
                    <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                      <div className="text-[11px] font-medium text-[#777b86]">Target Date</div>
                      <div className="font-mono font-semibold text-sm text-[#17191c] mt-0.5 truncate">
                        {deadlineDate}
                        {deadlineTime ? ` • ${deadlineTime}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Substrate Part Breakdown (Combined Spec + Per-Part Balance) */}
                  {resolvedInwardParts.length > 1 ? (
                    <div className="space-y-2.5">
                      {/* Desktop Table */}
                      <div className="hidden sm:block border border-[#ececec] rounded-[18px] overflow-hidden">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                              <th className="py-2.5 px-3 w-10 text-center">#</th>
                              <th className="py-2.5 px-4">Part / Substrate Description</th>
                              <th className="py-2.5 px-3 text-right">Order Qty</th>
                              <th className="py-2.5 px-3 text-right">Completed / Scrap</th>
                              <th className="py-2.5 px-4 text-right">Remaining</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ececec] bg-white">
                            {resolvedInwardParts.map((part, idx) => {
                              const pMatches = currentJcAssignments.filter(a => {
                                const aCode = (a.partCode || '').trim().toLowerCase();
                                const aDesc = (a.partDescription || '').trim().toLowerCase();
                                return aCode === part.partCode.trim().toLowerCase() || aDesc === part.partDescription.trim().toLowerCase();
                              });
                              const pStats = pMatches.reduce(
                                (acc, a) => {
                                  const m = getAssignmentLiveMetrics(a);
                                  acc.good += m.completedGood;
                                  acc.scrap += m.scrap;
                                  return acc;
                                },
                                { good: 0, scrap: 0 }
                              );
                              const pRemaining = Math.max(0, part.targetQty - pStats.good - pStats.scrap);
                              const validCode = part.partCode && part.partCode.trim() !== '' && part.partCode.trim().toUpperCase() !== 'N/A';

                              return (
                                <tr key={`${part.partCode}-${idx}`} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                                  <td className="py-2.5 px-3 text-center font-mono text-[#777b86] font-semibold">{idx + 1}</td>
                                  <td className="py-2.5 px-4">
                                    <div className="font-semibold text-[#17191c]">{part.partDescription}</div>
                                    {validCode && (
                                      <span className="text-[11px] font-mono text-[#777b86]">Code: {part.partCode}</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-[#17191c]">
                                    {part.targetQty.toLocaleString('en-IN')} Pcs
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono">
                                    <span className="font-bold text-emerald-700">{pStats.good.toLocaleString('en-IN')} OK</span>
                                    {pStats.scrap > 0 && (
                                      <span className="text-rose-700 ml-1.5">• {pStats.scrap} Sc</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono font-bold text-[#8a6521]">
                                    {pRemaining.toLocaleString('en-IN')} Pcs
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards (<640px) */}
                      <div className="sm:hidden space-y-2">
                        {resolvedInwardParts.map((part, idx) => {
                          const pMatches = currentJcAssignments.filter(a => {
                            const aCode = (a.partCode || '').trim().toLowerCase();
                            const aDesc = (a.partDescription || '').trim().toLowerCase();
                            return aCode === part.partCode.trim().toLowerCase() || aDesc === part.partDescription.trim().toLowerCase();
                          });
                          const pStats = pMatches.reduce(
                            (acc, a) => {
                              const m = getAssignmentLiveMetrics(a);
                              acc.good += m.completedGood;
                              acc.scrap += m.scrap;
                              return acc;
                            },
                            { good: 0, scrap: 0 }
                          );
                          const pRemaining = Math.max(0, part.targetQty - pStats.good - pStats.scrap);
                          const validCode = part.partCode && part.partCode.trim() !== '' && part.partCode.trim().toUpperCase() !== 'N/A';

                          return (
                            <div key={`${part.partCode}-${idx}`} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1.5 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-bold text-[#17191c]">{part.partDescription}</span>
                                <span className="font-mono font-bold text-[#17191c] shrink-0">{part.targetQty.toLocaleString('en-IN')} Pcs</span>
                              </div>
                              {validCode && <div className="text-[11px] font-mono text-[#777b86]">Code: {part.partCode}</div>}
                              <div className="flex items-center justify-between pt-1 border-t border-[#ececec] font-mono text-[11px]">
                                <span className="text-emerald-700 font-bold">{pStats.good.toLocaleString('en-IN')} OK</span>
                                <span className="text-[#8a6521] font-bold">Bal: {pRemaining.toLocaleString('en-IN')} Pcs</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    (() => {
                      const singleCode = resolvedInwardParts[0]?.partCode || partCode;
                      const singleDesc = resolvedInwardParts[0]?.partDescription || partDescription || 'Customer Substrate Component';
                      const validSingleCode = singleCode && singleCode.trim() !== '' && singleCode.trim().toUpperCase() !== 'N/A';

                      return (
                        <div className="p-4 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-xs font-medium text-[#777b86]">Substrate Part:</span>
                            <span className="text-sm font-bold text-[#17191c]">{singleDesc}</span>
                            {validSingleCode && (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-white text-[#777b86] border border-[#ececec]">
                                Code: {singleCode}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs font-bold text-[#8a6521] bg-[#faf3e0] px-3 py-1 rounded-full border border-[#f4e5be] self-start sm:self-auto">
                            Order: {targetQty.toLocaleString('en-IN')} Pcs
                          </span>
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* SECTION 3: PAINTER SHIFTS (ACTIVE & EXPIRED TABS + STANDARD SEARCH & FILTERS) */}
                {(() => {
                  const tabBaseShifts = shiftLedgerTab === 'ACTIVE' ? activeJcShifts : expiredJcShifts;
                  const displayedShifts = tabBaseShifts.filter(a =>
                    matchesShiftQueryAndFilters(a, shiftSearchQuery, shiftFilters)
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
                              {activeJcShifts.length}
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
                              {expiredJcShifts.length}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto sm:justify-end">
                          <div className="relative flex-1 sm:w-64">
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
                        </div>
                      </div>

                      <ActiveFilterChips
                        filters={shiftFilters}
                        onChange={setShiftFilters}
                        onOpenFilter={() => setIsShiftFilterOpen(true)}
                        categoryOptions={shiftPartFilterOptions}
                        statusOptions={shiftTimingFilterOptions}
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
                        statusLabel="Shift Timing"
                        statusOptions={shiftTimingFilterOptions}
                        getMatchCount={draft =>
                          tabBaseShifts.filter(a =>
                            matchesShiftQueryAndFilters(a, shiftSearchQuery, draft)
                          ).length
                        }
                      />

                      {displayedShifts.length === 0 ? (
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
                            {!hasSearchOrFilter && shiftLedgerTab === 'ACTIVE' && expiredJcShifts.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setShiftLedgerTab('EXPIRED')}
                                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                              >
                                View Expired ({expiredJcShifts.length})
                              </button>
                            )}
                            {!hasSearchOrFilter && shiftLedgerTab === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExistingCardTab('PAINTER_ASSIGNMENTS');
                                  setShowDailyAssignModal(true);
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>Assign Painter</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Desktop Table (5 Structured Columns) */}
                          <div className="hidden md:block border border-[#ececec] rounded-[18px] overflow-hidden bg-white shadow-2xs">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                                  <th className="py-2.5 px-4 whitespace-nowrap">Date &amp; Shift</th>
                                  <th className="py-2.5 px-4">Painter &amp; Booth</th>
                                  <th className="py-2.5 px-4">Part &amp; Colour Shade</th>
                                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Quota / OK / Scrap</th>
                                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ececec]">
                                {displayedShifts.map((asg, idx) => {
                                  const todayIso = new Date().toISOString().split('T')[0];
                                  const metrics = getAssignmentLiveMetrics(asg);
                                  const quota = Number(asg.dailyTargetQty || 0);
                                  const good = metrics.completedGood;
                                  const scrap = metrics.scrap;
                                  const achievedPct = metrics.efficiency;

                                  return (
                                    <tr
                                      key={asg.id || idx}
                                      onClick={() => {
                                        setSelectedAssignmentId(asg.id);
                                        setExistingCardTab('PAINTER_ASSIGNMENTS');
                                      }}
                                      className={`${idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'} hover:bg-[#faf7ed]/60 cursor-pointer transition`}
                                      title="Open painter workspace in Tab 2"
                                    >
                                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                                        <div className="flex items-center gap-2 font-bold text-[#17191c]">
                                          <span className={`w-2 h-2 rounded-full ${asg.assignmentDate === todayIso ? 'bg-emerald-500' : 'bg-[#c09748]'}`} />
                                          <span>{asg.assignmentDate}</span>
                                          {asg.assignmentDate === todayIso && (
                                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                              Today
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-[#777b86] pl-4">{asg.shift}</div>
                                      </td>

                                      <td className="py-3 px-4">
                                        <div className="font-semibold text-[#17191c]">{asg.painterName}</div>
                                        <div className="text-[11px] font-mono text-[#777b86]">
                                          {(asg.boothNumber || (asg as any).boothNo || '-').split('(')[0].trim()} • {asg.processStage || 'Full System'}
                                        </div>
                                      </td>

                                      <td className="py-3 px-4">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          {(asg.partDescription || asg.partCode) && (
                                            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4]">
                                              {asg.partDescription || asg.partCode}
                                            </span>
                                          )}
                                          {asg.colorShade && (
                                            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                                              {asg.colorShade}
                                            </span>
                                          )}
                                          {!asg.partDescription && !asg.partCode && !asg.colorShade && (
                                            <span className="text-[#777b86] font-mono text-[11px]">Standard</span>
                                          )}
                                        </div>
                                      </td>

                                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                                        <div className="font-bold text-[#17191c]">
                                          {good.toLocaleString('en-IN')} / {quota.toLocaleString('en-IN')} Pcs
                                        </div>
                                        <div className="text-[11px] text-[#777b86]">
                                          <span className="text-emerald-700 font-semibold">{achievedPct}% OK</span>
                                          {scrap > 0 && <span className="text-rose-700 ml-1.5">• {scrap} Scrap</span>}
                                        </div>
                                      </td>

                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <span
                                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                            asg.status.includes('Met')
                                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                              : asg.status === 'Expired'
                                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                                              : asg.status.includes('Active')
                                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                              : 'bg-[#f2f2f3] text-[#777b86] border-[#ececec]'
                                          }`}
                                        >
                                          {asg.status}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile Cards (<768px) */}
                          <div className="md:hidden space-y-2.5">
                            {displayedShifts.map((asg, idx) => {
                              const metrics = getAssignmentLiveMetrics(asg);
                              const quota = Number(asg.dailyTargetQty || 0);
                              return (
                                <div
                                  key={asg.id || idx}
                                  onClick={() => {
                                    setSelectedAssignmentId(asg.id);
                                    setExistingCardTab('PAINTER_ASSIGNMENTS');
                                  }}
                                  className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono font-bold text-[#17191c]">{asg.assignmentDate} ({asg.shift})</span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                        asg.status.includes('Met')
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          : asg.status === 'Expired'
                                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                                          : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                      }`}
                                    >
                                      {asg.status}
                                    </span>
                                  </div>

                                  <div>
                                    <div className="font-bold text-[#17191c]">{asg.painterName}</div>
                                    <div className="text-[11px] font-mono text-[#777b86]">
                                      {(asg.boothNumber || (asg as any).boothNo || '-').split('(')[0].trim()} • {asg.processStage || 'Full System'}
                                      {asg.colorShade ? ` • ${asg.colorShade}` : ''}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between pt-1.5 border-t border-[#ececec] font-mono text-[11px]">
                                    <span className="text-[#17191c] font-bold">{metrics.completedGood} / {quota} Pcs OK</span>
                                    <span className="text-[#8a6521] font-bold">{metrics.efficiency}% Achieved</span>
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

                {/* SECTION 4: MATERIALS & CHEMICALS CONSUMED */}
                {(() => {
                  const validAssignmentIds = new Set(currentJcAssignments.map(a => a.id));
                  const jcLogs = currentJcAssignments.length === 0
                    ? []
                    : assignmentMaterialLogs.filter(
                        l =>
                          (l.masterJobCardNo === jobCardNo || (l as any).masterJobCardId === jobCardNo) &&
                          Boolean(l.assignmentId && validAssignmentIds.has(l.assignmentId))
                      );
                  const aggregatedMap = new Map<string, {
                    materialName: string;
                    materialType: string;
                    uom: string;
                    issued: number;
                    painters: Set<string>;
                    batches: Set<string>;
                  }>();

                  jcLogs.forEach(log => {
                    const key = `${log.materialName}__${log.materialType}__${log.uom}`;
                    const existing = aggregatedMap.get(key) || {
                      materialName: log.materialName,
                      materialType: log.materialType,
                      uom: log.uom,
                      issued: 0,
                      painters: new Set<string>(),
                      batches: new Set<string>()
                    };
                    existing.issued += Number(log.issuedQty || 0);
                    if (log.painterName) existing.painters.add(log.painterName);
                    if (log.batchNumber) existing.batches.add(log.batchNumber);
                    aggregatedMap.set(key, existing);
                  });

                  const aggregatedMaterials = Array.from(aggregatedMap.values());
                  const hasTier3Logs = aggregatedMaterials.length > 0;
                  const hasCompanyMaterials = currentJcAssignments.length > 0 && companyMaterials.length > 0;

                  return (
                    <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#f2f2f3]">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c09748] block">
                            Chemical Traceability
                          </span>
                          <h3 className="font-serif font-normal text-lg sm:text-xl text-[#17191c] mt-0.5">
                            Total Materials &amp; Chemicals Consumed
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExistingCardTab('PAINTER_ASSIGNMENTS')}
                          className="text-xs font-bold text-[#8a6521] hover:underline cursor-pointer self-start sm:self-auto"
                        >
                          Issue / Audit Chemicals in Tab 2 →
                        </button>
                      </div>

                      {hasTier3Logs ? (
                        <>
                          <div className="hidden sm:block border border-[#ececec] rounded-[18px] overflow-hidden bg-white shadow-2xs">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                                  <th className="py-2.5 px-3 w-10 text-center">#</th>
                                  <th className="py-2.5 px-4">Material Description</th>
                                  <th className="py-2.5 px-3 text-right text-[#8a6521] whitespace-nowrap">Issued (= Consumed)</th>
                                  <th className="py-2.5 px-3 text-center">UOM</th>
                                  <th className="py-2.5 px-4 whitespace-nowrap">Batches / Painters</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ececec]">
                                {aggregatedMaterials.map((mat, idx) => (
                                  <tr key={`${mat.materialName}-${idx}`} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                                    <td className="py-3 px-3 text-center font-mono text-[#777b86] font-semibold">{idx + 1}</td>
                                    <td className="py-3 px-4">
                                      <div className="font-semibold text-[#17191c]">{mat.materialName}</div>
                                      <span className="text-[11px] text-[#777b86] uppercase font-mono">{mat.materialType}</span>
                                    </td>
                                    <td className="py-3 px-3 text-right font-mono font-bold text-[#8a6521]">{mat.issued.toFixed(2)}</td>
                                    <td className="py-3 px-3 text-center font-mono text-[#777b86]">{mat.uom}</td>
                                    <td className="py-3 px-4 text-xs text-[#777b86]">
                                      <div className="font-mono text-[11px] text-[#17191c]">
                                        {Array.from(mat.batches).join(', ') || '-'}
                                      </div>
                                      <div className="text-[11px] text-[#777b86]">
                                        Painters: {Array.from(mat.painters).join(', ') || '-'}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="sm:hidden space-y-2">
                            {aggregatedMaterials.map((mat, idx) => (
                              <div key={`${mat.materialName}-${idx}`} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-bold text-[#17191c]">{mat.materialName}</span>
                                  <span className="font-mono font-bold text-[#8a6521] shrink-0">{mat.issued.toFixed(2)} {mat.uom}</span>
                                </div>
                                <div className="text-[11px] font-mono text-[#777b86]">{mat.materialType} • Batch: {Array.from(mat.batches).join(', ') || '-'}</div>
                                <div className="text-[11px] text-[#777b86]">Painters: {Array.from(mat.painters).join(', ') || '-'}</div>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : hasCompanyMaterials ? (
                        <div className="border border-[#ececec] rounded-[18px] overflow-hidden bg-white shadow-2xs">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                                  <th className="py-2.5 px-3 w-10 text-center">#</th>
                                  <th className="py-2.5 px-4">Material Description</th>
                                  <th className="py-2.5 px-3 text-right text-[#8a6521] whitespace-nowrap">Issued (= Consumed)</th>
                                  <th className="py-2.5 px-3 text-center">UOM</th>
                                  <th className="py-2.5 px-4 whitespace-nowrap">Shade / Batch</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ececec]">
                                {companyMaterials.map((item, idx) => (
                                  <tr key={item.id || idx} className={idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'}>
                                    <td className="py-3 px-3 text-center font-mono text-[#777b86] font-semibold">{idx + 1}</td>
                                    <td className="py-3 px-4 font-semibold text-[#17191c]">{item.itemDescription}</td>
                                    <td className="py-3 px-3 text-right font-mono font-bold text-[#8a6521]">{item.qty}</td>
                                    <td className="py-3 px-3 text-center font-mono text-[#777b86]">{item.uom}</td>
                                    <td className="py-3 px-4 font-mono text-xs text-[#777b86]">{item.colour || item.batchNo || '-'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : (
                        <div className="px-4 py-3 rounded-[16px] bg-[#fafafb] border border-dashed border-[#dcdfe4] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#777b86]">
                          <span>No paints, thinners, or hardeners issued yet on this job card.</span>
                          <button
                            type="button"
                            onClick={() => setExistingCardTab('PAINTER_ASSIGNMENTS')}
                            className="text-xs font-bold text-[#8a6521] hover:underline cursor-pointer self-start sm:self-auto shrink-0"
                          >
                            Open Painter Operations →
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
      ) : (
        /* TAB 2: PAINTER OPERATIONS & MATERIALS */
        (() => {
          const tab2FilterCount = countActiveFilters(tab2Filters);
          const hasTab2SearchOrFilter = tab2SearchQuery.trim().length > 0 || tab2FilterCount > 0;

          return (
        <div className="space-y-5">
          {/* Standard Filter Toolbar: Left Active/Expired Tabs | Right Search + Filter Modal + Assign Painter */}
          <div className="p-4 sm:p-5 bg-white rounded-[24px] border border-[#ececec] shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="inline-flex items-center p-0.5 rounded-full bg-[#fafafb] border border-[#ececec] gap-0.5 self-start lg:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setTab2StatusTab('ACTIVE')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                    tab2StatusTab === 'ACTIVE'
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                      : 'border-transparent text-[#777b86] hover:text-[#17191c]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Active</span>
                  <span className="px-1.5 rounded-full text-[11px] leading-4 font-mono bg-white/90 text-[#17191c] border border-[#ececec]">
                    {activeJcShifts.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab2StatusTab('EXPIRED')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                    tab2StatusTab === 'EXPIRED'
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                      : 'border-transparent text-[#777b86] hover:text-[#17191c]'
                  }`}
                >
                  <span>Expired</span>
                  <span className="px-1.5 rounded-full text-[11px] leading-4 font-mono bg-white/90 text-[#777b86] border border-[#ececec]">
                    {expiredJcShifts.length}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto lg:justify-end">
                <div className="relative flex-1 sm:w-60 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-[#777b86] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tab2SearchQuery}
                    onChange={e => setTab2SearchQuery(e.target.value)}
                    placeholder="Search painter, part, shade..."
                    style={{ paddingLeft: '28px' }}
                    className="w-full h-8 pr-7 sm:pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748] focus:bg-white transition"
                  />
                  {tab2SearchQuery && (
                    <button
                      type="button"
                      onClick={() => setTab2SearchQuery('')}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <FilterToggleButton
                  isOpen={isTab2FilterOpen}
                  onToggle={() => setIsTab2FilterOpen(prev => !prev)}
                  activeCount={tab2FilterCount}
                />

                <button
                  type="button"
                  onClick={() => setShowDailyAssignModal(true)}
                  className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Assign Painter</span>
                </button>
              </div>
            </div>

            <ActiveFilterChips
              filters={tab2Filters}
              onChange={setTab2Filters}
              onOpenFilter={() => setIsTab2FilterOpen(true)}
              categoryOptions={shiftPartFilterOptions}
              statusOptions={shiftTimingFilterOptions}
            />

            <ListFilterModal
              isOpen={isTab2FilterOpen}
              onClose={() => setIsTab2FilterOpen(false)}
              filters={tab2Filters}
              onApply={setTab2Filters}
              title="Filter Painters & Shifts"
              partyLabel="Painter"
              partyOptions={shiftPainterFilterOptions}
              dateLabel="Shift Date Range"
              categoryLabel="Part / Substrate"
              categoryOptions={shiftPartFilterOptions}
              categoryAsDropdown
              statusLabel="Shift Timing"
              statusOptions={shiftTimingFilterOptions}
              getMatchCount={draft =>
                tab2BaseShifts.filter(a =>
                  matchesShiftQueryAndFilters(a, tab2SearchQuery, draft)
                ).length
              }
            />

            {tab2Assignments.length > 0 && (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-3 border-t border-[#f2f2f3]">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAssignmentId('ALL');
                      setShowOutputLogger(false);
                      setShowIssueChemDrawer(false);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                      selectedAssignmentId === 'ALL'
                        ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                        : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 text-[#8a6521]" />
                    <span>All Painters</span>
                  </button>

                  {uniquePainterGroups.map(grp => {
                    const isSelected = selectedPainterGroup?.painterKey === grp.painterKey;
                    return (
                      <button
                        key={grp.painterKey}
                        type="button"
                        onClick={() => {
                          const targetAsg =
                            (isSelected && activeTab2Assignment) ? activeTab2Assignment : grp.assignments[0];
                          setSelectedAssignmentId(targetAsg.id);
                          setShowOutputLogger(false);
                          setShowIssueChemDrawer(false);
                          setShowAddTargetDrawer(false);
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-2 border ${
                          isSelected
                            ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] font-bold shadow-2xs'
                            : 'bg-white hover:bg-[#fafafb] text-[#17191c] border-[#ececec]'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${grp.hasActive ? 'bg-[#c09748]' : 'bg-emerald-500'}`} />
                        <span>{grp.displayName}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedPainterGroup && (
                  <div className="w-full lg:w-80 lg:shrink-0">
                    <PKDropdown
                      value={activeTab2Assignment?.id || selectedPainterGroup.assignments[0]?.id || ''}
                      onChange={val => {
                        setSelectedAssignmentId(val);
                        setShowOutputLogger(false);
                        setShowIssueChemDrawer(false);
                        setShowAddTargetDrawer(false);
                      }}
                      options={selectedPainterGroup.assignments.map(asg => ({
                        value: asg.id,
                        label: `${asg.partDescription || asg.partCode || 'Substrate'} (${asg.colorShade || 'Standard'})`,
                        sublabel: `${asg.assignmentDate} • ${asg.status}`,
                        badge: `${Number(asg.dailyTargetQty || 0).toLocaleString('en-IN')} Pcs`
                      }))}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {currentJcAssignments.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#777b86] bg-white rounded-[24px] border border-dashed border-[#ececec]">
              No painters assigned yet.
            </div>
          ) : tab2Assignments.length === 0 ? (
            <div className="p-5 rounded-[24px] bg-white border border-dashed border-[#dcdfe4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#777b86]">
              <span>
                {hasTab2SearchOrFilter
                  ? 'No painter shifts match your search or selected filters.'
                  : tab2StatusTab === 'ACTIVE'
                    ? 'No active painter shifts right now.'
                    : 'No expired painter shifts for this job card.'}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {hasTab2SearchOrFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab2SearchQuery('');
                      setTab2Filters({ ...DEFAULT_LIST_FILTERS });
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer transition"
                  >
                    Reset Filters
                  </button>
                )}
                {!hasTab2SearchOrFilter && tab2StatusTab === 'ACTIVE' && expiredJcShifts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab2StatusTab('EXPIRED')}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer transition"
                  >
                    View Expired ({expiredJcShifts.length})
                  </button>
                )}
              </div>
            </div>
          ) : activeTab2Assignment ? (
            /* SELECTED PAINTER WORKSPACE (3 CLEAN CARDS) */
            <div className="space-y-5 animate-in fade-in duration-150">
              {(() => {
                const metrics = getAssignmentLiveMetrics(activeTab2Assignment);
                const partBalInfo = computeAssignmentBalance(
                  currentJcForModals,
                  currentJcAssignments,
                  resolvedInwardParts,
                  activeTab2Assignment.partCode || activeTab2Assignment.partDescription
                );
                const remainingPartOrderBal = partBalInfo.balancePending;
                const isDailyFinished = metrics.pending <= 0;
                const canAddPartyTarget = isDailyFinished && remainingPartOrderBal > 0;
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
                const isEodLocked = !floorCustodyGate.allowed;
                const eodCoatTags = [
                  appliedCoats.primer ? 'Primer' : null,
                  appliedCoats.basecoat ? 'Basecoat' : null,
                  appliedCoats.topcoat ? 'Topcoat' : null
                ].filter(Boolean) as string[];

                return (
                  /* CARD A: UNIFIED SHIFT SUMMARY, KPIs & EOD / ADD-TARGET DRAWERS */
                  <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#ececec] shadow-xs space-y-4">
                    {/* Header Row: Painter Identity + Status on Left, Action Pills on Right */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-[#f2f2f3]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center text-[#8a6521] shrink-0">
                          <User className="w-5 h-5 text-[#8a6521]" />
                        </div>
                        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                          <h3 className="font-serif font-normal text-lg sm:text-xl text-[#17191c] truncate">
                            {activeTab2Assignment.painterName}
                          </h3>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            activeTab2Assignment.status.startsWith('Closed')
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : activeTab2Assignment.status === 'Expired'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          }`}>
                            {activeTab2Assignment.status}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                          type="button"
                          disabled={isEodLocked}
                          title={isEodLocked ? floorCustodyGate.reason : 'Log End-of-Day Production Output'}
                          onClick={() => {
                            if (isEodLocked) return;
                            if (!showOutputLogger) {
                              handleSelectStage('stage_3_topcoat');
                              setShowOutputLogger(true);
                            } else {
                              setShowOutputLogger(false);
                            }
                          }}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition inline-flex items-center gap-1.5 border ${
                            isEodLocked
                              ? 'bg-[#f2f2f3] text-[#a3a6af] border-[#dcdfe4] cursor-not-allowed'
                              : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be] cursor-pointer shadow-2xs active:scale-95'
                          }`}
                        >
                          {isEodLocked ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : showOutputLogger ? (
                            <X className="w-3.5 h-3.5" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          <span>{showOutputLogger && !isEodLocked ? 'Close EOD Form' : 'Log EOD Output'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={!canAddPartyTarget}
                          title={
                            !isDailyFinished
                              ? `Complete ${metrics.pending} remaining Pcs before adding target`
                              : remainingPartOrderBal <= 0
                                ? 'No remaining customer material balance'
                                : 'Assign extra customer material target for this shift'
                          }
                          onClick={() => {
                            setAddTargetError(null);
                            setAddTargetExtraQty(Math.min(remainingPartOrderBal, 500));
                            setAddTargetExtraChems([]);
                            setShowAddTargetDrawer(prev => !prev);
                          }}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 border ${
                            canAddPartyTarget
                              ? 'bg-white hover:bg-[#faf7ed] text-[#8a6521] border-[#f4e5be] cursor-pointer shadow-2xs active:scale-95'
                              : 'bg-[#f2f2f3] text-[#a3a6af] border-[#dcdfe4] cursor-not-allowed'
                          }`}
                        >
                          {canAddPartyTarget ? <Plus className="w-3.5 h-3.5 text-[#c09748]" /> : <Lock className="w-3.5 h-3.5" />}
                          <span>{showAddTargetDrawer ? 'Close Add Target' : 'Add Target'}</span>
                        </button>

                        {activeTab2Assignment.status === 'Active' &&
                          Math.max(0, Number(activeTab2Assignment.dailyTargetQty || 0) - Number(activeTab2Assignment.actualCompletedQty || 0) - Number(activeTab2Assignment.scrapQty || 0)) > 0 && (
                            <button
                              type="button"
                              onClick={() => setReassigningAssignment(activeTab2Assignment)}
                              className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5 text-[#c09748]" />
                              <span>Reassign</span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(activeTab2Assignment.painterName)}
                          className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                          title={`Download Painter Job Card PDF for ${activeTab2Assignment.painterName}`}
                        >
                          <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                          <span>Painter PDF</span>
                        </button>
                      </div>
                    </div>

                    {/* Structured 4-Column Shift Metadata Grid */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="px-3.5 py-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                        <div className="text-[11px] font-medium text-[#777b86]">Shift Date &amp; Booth</div>
                        <div className="font-mono text-xs font-semibold text-[#17191c] mt-0.5 truncate">
                          {activeTab2Assignment.assignmentDate} • {(activeTab2Assignment.boothNumber || (activeTab2Assignment as any).boothNo || 'Booth #1').split('(')[0].trim()}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                        <div className="text-[11px] font-medium text-[#777b86]">Part / Substrate</div>
                        <div className="text-xs font-semibold text-[#17191c] mt-0.5 truncate">
                          {activeTab2Assignment.partDescription || activeTab2Assignment.partCode || 'All Substrates'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                        <div className="text-[11px] font-medium text-[#777b86]">Colour Shade</div>
                        <div className="text-xs font-semibold text-[#8a6521] mt-0.5 truncate">
                          {activeTab2Assignment.colorShade || 'Standard'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                        <div className="text-[11px] font-medium text-[#777b86]">Store Requisition</div>
                        {floorCustodyGate.allowed ? (
                          <div className="font-mono text-xs font-bold text-emerald-700 mt-0.5 truncate">
                            Accepted • {activeTab2Assignment.storeMinNo || floorCustodyGate.blockingMrn?.issuedSlipNo || 'On Floor'}
                          </div>
                        ) : floorCustodyGate.stageLabel === 'Pending Production Acceptance' ? (
                          <div className="font-mono text-xs font-bold text-[#8a6521] mt-0.5 truncate">
                            Dispatched (Accept Pending) • {activeTab2Assignment.storeMinNo || floorCustodyGate.blockingMrn?.issuedSlipNo || floorCustodyGate.blockingMrn?.mrnNo}
                          </div>
                        ) : floorCustodyGate.stageLabel === 'Discrepancy Flagged' ? (
                          <div className="font-mono text-xs font-bold text-rose-700 mt-0.5 truncate">
                            Discrepancy • {floorCustodyGate.blockingMrn?.mrnNo}
                          </div>
                        ) : activeTab2Assignment.storeDemandMrnNo || floorCustodyGate.blockingMrn ? (
                          <div className="font-mono text-xs font-bold text-[#8a6521] mt-0.5 truncate">
                            Pending Store • {activeTab2Assignment.storeDemandMrnNo || floorCustodyGate.blockingMrn?.mrnNo}
                          </div>
                        ) : (
                          <div className="text-xs font-medium text-[#a3a6af] mt-0.5">Not Issued</div>
                        )}
                      </div>
                    </div>

                    {isEodLocked && floorCustodyGate.reason && (
                      <div className="px-3.5 py-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] text-xs text-[#8a6521] flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                        <span>{floorCustodyGate.reason}</span>
                      </div>
                    )}

                    {activeTab2Assignment.supervisorNotes && (
                      <div className="px-3.5 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs text-[#777b86]">
                        <span className="font-semibold text-[#17191c]">Note: </span>
                        {activeTab2Assignment.supervisorNotes}
                      </div>
                    )}

                    {/* Single Unified 5-KPI Row (Matches Section 1 Order Summary) */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-1">
                        <span className="text-[11px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-[#c09748]" />
                          Target
                        </span>
                        <div className="font-mono text-xl font-bold text-[#17191c]">
                          {activeTab2Assignment.dailyTargetQty.toLocaleString()} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
                        </div>
                      </div>

                      <div className="bg-[#faf7ed] p-3.5 rounded-[18px] border border-[#f4e5be] space-y-1">
                        <span className="text-[11px] font-mono uppercase text-[#8a6521] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                          Completed
                        </span>
                        <div className="font-mono text-xl font-bold text-[#8a6521]">
                          {metrics.completedGood.toLocaleString()} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
                        </div>
                      </div>

                      <div className="bg-amber-50/70 p-3.5 rounded-[18px] border border-amber-200 space-y-1">
                        <span className="text-[11px] font-mono uppercase text-amber-800 font-bold flex items-center gap-1">
                          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                          Rework
                        </span>
                        <div className="font-mono text-xl font-bold text-amber-900">
                          {metrics.rework.toLocaleString()} <span className="text-xs font-normal text-amber-700">Pcs</span>
                        </div>
                      </div>

                      <div className="bg-rose-50/70 p-3.5 rounded-[18px] border border-rose-200 space-y-1">
                        <span className="text-[11px] font-mono uppercase text-rose-800 font-bold flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                          Scrap
                        </span>
                        <div className="font-mono text-xl font-bold text-rose-900">
                          {metrics.scrap.toLocaleString()} <span className="text-xs font-normal text-rose-700">Pcs</span>
                        </div>
                      </div>

                      <div className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-1 col-span-2 sm:col-span-1">
                        <span className="text-[11px] font-mono uppercase text-[#777b86] font-bold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#979799]" />
                          Pending
                        </span>
                        <div className="font-mono text-xl font-bold text-[#17191c]">
                          {metrics.pending.toLocaleString()} <span className="text-xs font-normal text-[#777b86]">Pcs</span>
                        </div>
                      </div>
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
                              S{st.num} ({st.shortLabel}): <strong className="text-emerald-700">{sums.good} OK</strong> / <strong className="text-amber-800">{sums.rework} RW</strong> / <strong className="text-rose-700">{sums.scrap} Sc</strong>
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
                            Add-On Target ({activeTab2Assignment.painterName})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#f4e5be] font-mono text-[11px] font-bold text-[#8a6521]">
                            Max Balance: {remainingPartOrderBal.toLocaleString('en-IN')} Pcs
                          </span>
                        </div>

                        {addTargetError && (
                          <div className="p-2.5 rounded-[12px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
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
                                        ? `Basecoat 2K PU Paint (${activeTab2Assignment.colorShade})`
                                        : 'Basecoat 2K PU Paint',
                                      materialType: 'Base Paint',
                                      qty: paintL,
                                      uom: 'Litres'
                                    },
                                    {
                                      materialName: 'PU Thinner 400 Solvent',
                                      materialType: 'Thinner',
                                      qty: Math.max(0.25, Number((paintL * 0.35).toFixed(2))),
                                      uom: 'Litres'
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
                                    { materialName: '', materialType: 'Base Paint', qty: 1, uom: 'Litres' }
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
                          <div className="space-y-1.5 p-1">
                            {addTargetExtraChems.map((cm, cIdx) => (
                              <div key={cIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-[12px] border border-[#ececec]">
                                <div className="sm:col-span-3">
                                  <select
                                    value={cm.materialType}
                                    onChange={e =>
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) =>
                                          i === cIdx
                                            ? { ...r, materialType: e.target.value as PainterDailyMaterialAllocation['materialType'] }
                                            : r
                                        )
                                      )
                                    }
                                    className="w-full h-8.5 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-[11px] font-semibold"
                                  >
                                    <option value="Base Paint">Base Paint</option>
                                    <option value="Topcoat">Topcoat</option>
                                    <option value="Hardener">Hardener</option>
                                    <option value="Thinner">Thinner</option>
                                    <option value="Cleaning Solvent">Cleaning Solvent</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-4">
                                  <input
                                    type="text"
                                    value={cm.materialName}
                                    onChange={e =>
                                      setAddTargetExtraChems(prev =>
                                        prev.map((r, i) => (i === cIdx ? { ...r, materialName: e.target.value } : r))
                                      )
                                    }
                                    placeholder="Chemical Name"
                                    className="w-full h-8.5 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-semibold"
                                  />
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
                                          i === cIdx ? { ...r, uom: e.target.value as 'Litres' | 'Kg' | 'Pcs' } : r
                                        )
                                      )
                                    }
                                    className="w-full h-8.5 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-mono"
                                  >
                                    <option value="Litres">Ltr</option>
                                    <option value="Kg">Kg</option>
                                    <option value="Pcs">Pcs</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setAddTargetExtraChems(prev => prev.filter((_, i) => i !== cIdx))}
                                    className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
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
                              setShowAddTargetDrawer(false);
                              setAddTargetExtraChems([]);
                              setToastMessage(
                                `✓ Added +${addTargetExtraQty.toLocaleString('en-IN')} Pcs Party target to ${activeTab2Assignment.painterName}! Floor Demand (${res.mrnNo}) raised to Store.`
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

                    {/* Inline EOD Final Output Form */}
                    {showOutputLogger && !isEodLocked && (
                      <form
                        onSubmit={handleSaveOutputBatch}
                        className="p-5 rounded-[20px] bg-[#faf7ed] border border-[#f4e5be] space-y-4 animate-in fade-in duration-150"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#f4e5be]">
                          <h4 className="font-serif text-base text-[#17191c]">
                            EOD Output • Pending {currentStageMaxAllowed.toLocaleString()} Pcs
                          </h4>
                          <div className="flex items-center gap-2 flex-wrap">
                            {currentStageMaxAllowed > 0 && !isOperatorBlocked && (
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

                        {isOperatorBlocked && (
                          <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-900">
                            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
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

                        {/* Coating System Applied */}
                        <div className="p-3.5 rounded-[16px] bg-white border border-[#f4e5be] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <span className="text-[11px] font-mono uppercase tracking-wider text-[#8a6521] font-bold">
                            Coating Layers ({eodCoatTags.length}-Coat)
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            {(
                              [
                                { key: 'primer', label: 'Primer' },
                                { key: 'basecoat', label: 'Basecoat' },
                                { key: 'topcoat', label: 'Clear Topcoat' }
                              ] as const
                            ).map(layer => {
                              const checked = appliedCoats[layer.key];
                              return (
                                <button
                                  key={layer.key}
                                  type="button"
                                  onClick={() =>
                                    setAppliedCoats(prev => ({ ...prev, [layer.key]: !prev[layer.key] }))
                                  }
                                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                                    checked
                                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748]'
                                      : 'bg-[#fafafb] text-[#777b86] border-[#ececec]'
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                      checked ? 'bg-[#c09748] border-[#c09748] text-white' : 'bg-white border-[#dcdfe4]'
                                    }`}
                                  >
                                    {checked && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <span>{layer.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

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
                            <label className="text-[10.5px] font-mono font-bold text-emerald-800 block">
                              Direct OK (Passed)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={logPiecesSprayed}
                              value={logGoodPieces}
                              onChange={e => handleGoodPiecesChange(Number(e.target.value))}
                              className="w-full px-3 py-2 rounded-[14px] bg-white border border-emerald-300 font-mono text-sm font-bold text-emerald-800 focus:outline-none focus:border-emerald-500"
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
                            <label className="text-[10.5px] font-mono font-bold text-rose-800 block">
                              Dead Scrap (Rejected)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={logPiecesSprayed}
                              value={logRejectPieces}
                              onChange={e => handleRejectPiecesChange(Number(e.target.value))}
                              className="w-full px-3 py-2 rounded-[14px] bg-white border border-rose-300 font-mono text-sm font-bold text-rose-800 focus:outline-none focus:border-rose-500"
                            />
                          </div>
                        </div>

                        {(logReworkPieces > 0 || logRejectPieces > 0) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <div className="space-y-1">
                              <label className="text-[10.5px] font-mono font-bold text-rose-900 block">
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
                            onClick={() => setShowOutputLogger(false)}
                            className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isOperatorBlocked || logPiecesSprayed <= 0 || currentStageMaxAllowed <= 0}
                            className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                          >
                            <Save className="w-3.5 h-3.5 text-[#8a6521]" />
                            <span>Save EOD Output ({logPiecesSprayed} Pcs)</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })()}

              {/* 3. Company Paints, Thinners & Consumables (Total Assigned to Painter — Independent of Model Tab) */}
              {(() => {
                const activePainterKey = activeTab2Assignment.painterName.trim().toLowerCase();
                const samePainterAsgIds = new Set<string>();
                painterAssignments.forEach(a => {
                  if (
                    (a.masterJobCardNo === jobCardNo || a.masterJobCardId === jobCardNo) &&
                    a.painterName.trim().toLowerCase() === activePainterKey
                  ) {
                    samePainterAsgIds.add(a.id);
                    if (a.assignmentId) samePainterAsgIds.add(a.assignmentId);
                  }
                });
                samePainterAsgIds.add(activeTab2Assignment.id);
                if (activeTab2Assignment.assignmentId) samePainterAsgIds.add(activeTab2Assignment.assignmentId);

                const rawPainterChemLogs = assignmentMaterialLogs.filter(
                  l =>
                    samePainterAsgIds.has(l.assignmentId) ||
                    ((l.masterJobCardNo === jobCardNo || l.masterJobCardId === jobCardNo) &&
                      l.painterName.trim().toLowerCase() === activePainterKey)
                );

                // Consolidate split task logs into single total rows per chemical + slip (no model/colour separation)
                const consolidatedLogMap = new Map<string, AssignmentMaterialLog>();
                rawPainterChemLogs.forEach(log => {
                  const slipRef = (log.minNo || log.mrnNo || '').trim().toLowerCase();
                  const key = `${log.materialName.trim().toLowerCase()}__${(log.uom || 'Litres').toLowerCase()}__${slipRef}`;
                  const existing = consolidatedLogMap.get(key);
                  if (existing) {
                    existing.issuedQty = Number((Number(existing.issuedQty || 0) + Number(log.issuedQty || 0)).toFixed(2));
                    existing.netConsumedQty = Number((Number(existing.netConsumedQty || 0) + Number(log.netConsumedQty || 0)).toFixed(2));
                  } else {
                    consolidatedLogMap.set(key, {
                      ...log,
                      issuedQty: Number(Number(log.issuedQty || 0).toFixed(2)),
                      netConsumedQty: Number(Number(log.netConsumedQty || 0).toFixed(2))
                    });
                  }
                });
                const painterChemLogs = Array.from(consolidatedLogMap.values());

                const painterMrns = materialRequisitions.filter(
                  r =>
                    r.jobCardNo === jobCardNo &&
                    ((r.painterDemands || []).some(
                      pd =>
                        pd.painterName.trim().toLowerCase() === activePainterKey ||
                        samePainterAsgIds.has(pd.assignmentId)
                    ) ||
                      r.mrnNo === activeTab2Assignment.storeDemandMrnNo)
                );

                type UnifiedChemRow = {
                  id: string;
                  materialName: string;
                  subtitle: string;
                  slipRef: string;
                  qty: number;
                  uom: string;
                  custodyStatus: 'accepted' | 'dispatched' | 'pending';
                };

                const unifiedChemRows: UnifiedChemRow[] = [];
                const transferredMrnKeys = new Set<string>();

                painterChemLogs.forEach(log => {
                  if (log.mrnNo) {
                    transferredMrnKeys.add(
                      `${log.mrnNo.trim().toLowerCase()}__${log.materialName.trim().toLowerCase()}`
                    );
                  }
                  const linkedMrn = materialRequisitions.find(
                    r =>
                      (log.mrnNo && r.mrnNo === log.mrnNo) ||
                      (log.minNo && (r.issuedSlipNo === log.minNo || r.minNo === log.minNo))
                  );
                  const isAcceptedOnFloor = !linkedMrn || isMrnAcceptedByProduction(linkedMrn);
                  unifiedChemRows.push({
                    id: log.id,
                    materialName: log.materialName,
                    subtitle: `${log.materialType || 'Chemical'} • Batch: ${log.batchNumber || 'N/A'}`,
                    slipRef: log.minNo || log.mrnNo || 'Store Transfer',
                    qty: Number(log.issuedQty || 0),
                    uom: log.uom || 'Litres',
                    custodyStatus: isAcceptedOnFloor ? 'accepted' : 'dispatched'
                  });
                });

                painterMrns.forEach(pmrn => {
                  if (pmrn.status !== 'Pending Store Issue') return;
                  const painterMatchingDemands = (pmrn.painterDemands || []).filter(
                    pd =>
                      pd.painterName.trim().toLowerCase() === activePainterKey ||
                      samePainterAsgIds.has(pd.assignmentId)
                  );
                  const groupedForPainter = groupPainterDemandsByPainter(painterMatchingDemands)[0];
                  (groupedForPainter?.companyMaterials || []).forEach((cm, cmIdx) => {
                    const key = `${pmrn.mrnNo.trim().toLowerCase()}__${cm.materialName.trim().toLowerCase()}`;
                    if (transferredMrnKeys.has(key)) return;
                    unifiedChemRows.push({
                      id: `mrn_${pmrn.mrnNo}_${cmIdx}_${cm.materialName}`,
                      materialName: cm.materialName,
                      subtitle: cm.materialType || 'Floor Demand',
                      slipRef: pmrn.mrnNo,
                      qty: Number(cm.qty || 0),
                      uom: cm.uom || 'Litres',
                      custodyStatus: 'pending'
                    });
                  });
                });

                const getChemBadgeProps = (status: UnifiedChemRow['custodyStatus']) => {
                  if (status === 'accepted') {
                    return {
                      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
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
                  <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#ececec] shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#f2f2f3]">
                      <div className="flex items-center gap-2">
                        <FlaskConical className="w-4 h-4 text-[#c09748]" />
                        <h4 className="font-serif font-normal text-lg text-[#17191c]">
                          Materials &amp; Chemicals
                        </h4>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                          {unifiedChemRows.length}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowIssueChemDrawer(prev => !prev)}
                        className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-xs transition cursor-pointer flex items-center gap-1.5 self-start sm:self-auto active:scale-95 shadow-2xs"
                      >
                        {showIssueChemDrawer ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{showIssueChemDrawer ? 'Close Form' : 'Add Chemical'}</span>
                      </button>
                    </div>

                    {showIssueChemDrawer && (
                      <div className="p-4 rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] space-y-3 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#8a6521]">
                            Raise Store Demand ({activeTab2Assignment.assignmentId})
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {[
                              { label: 'Basecoat PU Paint', type: 'Base Paint' as const },
                              { label: 'PU Thinner 400 Solvent', type: 'Thinner' as const },
                              { label: '2K PU Hardener', type: 'Hardener' as const },
                              { label: '2K Clear Lacquer', type: 'Topcoat' as const }
                            ].map(preset => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setChemName(preset.label);
                                  setChemType(preset.type);
                                }}
                                className="px-2.5 py-0.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-5 space-y-1">
                            <label className="text-[11px] font-mono font-bold text-[#17191c] block">Material Name *</label>
                            <input
                              type="text"
                              value={chemName}
                              onChange={e => setChemName(e.target.value)}
                              className="w-full px-3 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs font-medium text-[#17191c] focus:outline-none focus:border-[#c09748]"
                              placeholder="e.g. Basecoat 2K PU Paint"
                            />
                          </div>
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[11px] font-mono font-bold text-[#17191c] block">Type</label>
                            <select
                              value={chemType}
                              onChange={e => setChemType(e.target.value as any)}
                              className="w-full px-2.5 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            >
                              <option value="Base Paint">Base Paint</option>
                              <option value="Topcoat">Topcoat</option>
                              <option value="Hardener">Hardener</option>
                              <option value="Thinner">Thinner</option>
                              <option value="Cleaning Solvent">Cleaning Solvent</option>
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
                              onChange={e => setChemUom(e.target.value as any)}
                              className="w-full px-2.5 py-2 rounded-[14px] bg-white border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            >
                              <option value="Litres">Litres</option>
                              <option value="Kg">Kg</option>
                              <option value="Pcs">Pcs</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[10.5px] font-mono text-[#777b86]">
                            Sends Floor Demand (MRN) to Stores for production floor transfer.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowIssueChemDrawer(false)}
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
                                  setToastMessage(`⚠️ ${res.error || 'Store Demand create nahi ho saki.'}`);
                                  setTimeout(() => setToastMessage(null), 4500);
                                  return;
                                }
                                setShowIssueChemDrawer(false);
                                setChemBatch('');
                                setToastMessage(`✓ Floor Demand (${res.mrnNo}) sent to Store for ${chemName.trim()}!`);
                                setTimeout(() => setToastMessage(null), 4000);
                              }}
                              className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                            >
                              <Save className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Send Demand to Store</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {unifiedChemRows.length === 0 ? (
                      <div className="px-4 py-4 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[18px] border border-dashed border-[#dcdfe4]">
                        No materials or chemicals assigned yet.
                      </div>
                    ) : (
                      <>
                        <div className="hidden md:block border border-[#ececec] rounded-[18px] overflow-hidden bg-white shadow-2xs">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                              <tr>
                                <th className="py-2.5 px-4">Material &amp; Batch</th>
                                <th className="py-2.5 px-4 whitespace-nowrap">MIN / MRN Slip</th>
                                <th className="py-2.5 px-4 text-right whitespace-nowrap">Qty</th>
                                <th className="py-2.5 px-4 text-right whitespace-nowrap">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ececec]">
                              {unifiedChemRows.map((row, idx) => {
                                const badge = getChemBadgeProps(row.custodyStatus);
                                return (
                                <tr key={row.id} className={`${idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'} hover:bg-[#faf7ed]/50 transition`}>
                                  <td className="py-3 px-4">
                                    <div className="font-semibold text-[#17191c]">{row.materialName}</div>
                                    <div className="text-[11px] font-mono text-[#777b86]">{row.subtitle}</div>
                                  </td>
                                  <td className="py-3 px-4 font-mono text-xs text-[#17191c] whitespace-nowrap">
                                    {row.slipRef}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-bold text-[#8a6521] whitespace-nowrap">
                                    {row.qty} {row.uom}
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badge.cls}`}>
                                      {badge.accepted && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                                      <span>{badge.label}</span>
                                    </span>
                                  </td>
                                </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div className="md:hidden space-y-2.5">
                          {unifiedChemRows.map(row => {
                            const badge = getChemBadgeProps(row.custodyStatus);
                            return (
                            <div key={row.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#17191c]">{row.materialName}</span>
                                <span className="font-mono font-bold text-[#8a6521] shrink-0">{row.qty} {row.uom}</span>
                              </div>
                              <div className="text-[11px] font-mono text-[#777b86] flex items-center justify-between gap-2">
                                <span>{row.subtitle}</span>
                                <span>{row.slipRef}</span>
                              </div>
                              <div className="pt-1 flex justify-end">
                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badge.cls}`}>
                                  {badge.accepted && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                                  <span>{badge.label}</span>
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
                const painterActivityLogs = liveProgressLogs.filter(
                  l =>
                    l.assignmentId === activeTab2Assignment.id ||
                    l.assignmentId === activeTab2Assignment.assignmentId ||
                    (!l.assignmentId &&
                      l.painterName &&
                      l.painterName.trim().toLowerCase() === activeTab2Assignment.painterName.trim().toLowerCase())
                );

                return (
                  <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#ececec] shadow-xs space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#f2f2f3]">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-[#c09748]" />
                        <h4 className="font-serif font-normal text-lg text-[#17191c]">
                          Activity Logs
                        </h4>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                        {painterActivityLogs.length} Entries
                      </span>
                    </div>

                    {painterActivityLogs.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#dcdfe4]">
                        No output logs recorded yet for this shift.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {painterActivityLogs.map(log => (
                          <div
                            key={log.id}
                            className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-[11px] font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                                  {log.dateLabel} • {log.timeLabel}
                                </span>
                                {log.stageName && (
                                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10.5px] font-semibold text-[#17191c]">
                                    {log.stageName}
                                  </span>
                                )}
                                <span className="font-semibold text-[#17191c]">{log.actionTitle}</span>
                              </div>
                              {(log.defectReason || log.reworkAction || log.remarks) && (
                                <p className="text-[11px] text-[#777b86]">
                                  {log.defectReason ? `Defect: ${log.defectReason}` : ''}
                                  {log.reworkAction ? ` • Action: ${log.reworkAction}` : ''}
                                  {log.remarks ? ` • ${log.remarks}` : ''}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                                +{log.goodPieces ?? log.piecesCompleted ?? 0} OK
                              </span>
                              {(log.reworkPieces || 0) > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                                  +{log.reworkPieces} RW
                                </span>
                              )}
                              {(log.scrapPieces || 0) > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                                  +{log.scrapPieces} Scrap
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            /* ALL PAINTERS COMBINED SUMMARY VIEW */
            <div className="space-y-5">
              {/* Clean 5-Col Painter Assignments Table + Mobile Cards */}
              <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-[#ececec] shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#f2f2f3]">
                  <h4 className="font-serif font-normal text-lg text-[#17191c]">
                    All Painter Shifts ({tab2Assignments.length})
                  </h4>
                </div>

                {tab2Assignments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[18px] border border-dashed border-[#dcdfe4]">
                    No painter shifts match the current selection.
                  </div>
                ) : (
                <>
                <div className="hidden md:block border border-[#ececec] rounded-[18px] overflow-hidden bg-white shadow-2xs">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold uppercase border-b border-[#ececec]">
                      <tr>
                        <th className="py-2.5 px-4 whitespace-nowrap">Date &amp; Shift</th>
                        <th className="py-2.5 px-4">Painter &amp; Booth</th>
                        <th className="py-2.5 px-4">Part &amp; Shade</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Quota / OK</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Action &amp; Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec]">
                      {tab2Assignments.map((asg, idx) => {
                        const metrics = getAssignmentLiveMetrics(asg);
                        const canReassign =
                          asg.status === 'Active' &&
                          Math.max(0, Number(asg.dailyTargetQty || 0) - Number(asg.actualCompletedQty || 0) - Number(asg.scrapQty || 0)) > 0;
                        return (
                          <tr key={asg.id} className={`${idx % 2 === 1 ? 'bg-[#fafafb]' : 'bg-white'} hover:bg-[#faf7ed]/50 transition`}>
                            <td className="py-3 px-4 font-mono whitespace-nowrap">
                              <div className="font-bold text-[#17191c]">{asg.assignmentDate}</div>
                              <div className="text-[11px] text-[#777b86]">{asg.shift}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#17191c]">{asg.painterName}</div>
                              <div className="text-[11px] font-mono text-[#777b86]">
                                {(asg.boothNumber || (asg as any).boothNo || 'Booth #1').split('(')[0].trim()}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {(asg.partDescription || asg.partCode) && (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4]">
                                    {asg.partDescription || asg.partCode}
                                  </span>
                                )}
                                {asg.colorShade && (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                                    {asg.colorShade}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                              <div className="font-bold text-[#17191c]">
                                {metrics.completedGood.toLocaleString('en-IN')} / {asg.dailyTargetQty.toLocaleString('en-IN')} Pcs
                              </div>
                              <div className="text-[11px] text-emerald-700 font-semibold">{metrics.efficiency}% OK</div>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {canReassign && (
                                  <button
                                    type="button"
                                    onClick={() => setReassigningAssignment(asg)}
                                    className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] font-semibold text-[11px] transition cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <ArrowRightLeft className="w-3 h-3 text-[#c09748]" />
                                    <span>Reassign</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSelectedAssignmentId(asg.id)}
                                  className="px-3 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold text-[11px] transition cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Eye className="w-3 h-3 text-[#8a6521]" />
                                  <span>Open</span>
                                </button>
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                  asg.status === 'Closed - Target Met'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : asg.status === 'Closed - Partial/Incomplete'
                                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                                      : asg.status === 'Expired'
                                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                                      : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                }`}>
                                  {asg.status}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-2.5">
                  {tab2Assignments.map(asg => {
                    const metrics = getAssignmentLiveMetrics(asg);
                    return (
                      <div key={asg.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#17191c]">{asg.assignmentDate} ({asg.shift})</span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            asg.status === 'Closed - Target Met'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : asg.status === 'Expired'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          }`}>
                            {asg.status}
                          </span>
                        </div>
                        <div className="font-bold text-[#17191c]">{asg.painterName} • {(asg.boothNumber || (asg as any).boothNo || 'Booth #1').split('(')[0].trim()}</div>
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#ececec]">
                          <span className="font-mono text-[11px] font-bold text-[#8a6521]">{metrics.completedGood} / {asg.dailyTargetQty} Pcs OK</span>
                          <button
                            type="button"
                            onClick={() => setSelectedAssignmentId(asg.id)}
                            className="px-3 py-1 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-[11px] cursor-pointer"
                          >
                            Open Workspace
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </>
                )}
              </div>

              {/* Combined Chemical Material Traceability Ledger */}
              <div className="bg-white rounded-[24px] p-6 border border-[#ececec] shadow-xs space-y-4">
                <h4 className="font-serif font-normal text-base text-[#17191c]">
                  All Chemicals Issued &amp; Consumed Across Painters
                </h4>

                {(() => {
                  const validAsgIds = new Set(tab2Assignments.map(a => a.id));
                  const validJcMatLogs = tab2Assignments.length === 0
                    ? []
                    : assignmentMaterialLogs.filter(
                        l =>
                          (l.masterJobCardNo === jobCardNo || (l as any).masterJobCardId === jobCardNo) &&
                          Boolean(l.assignmentId && validAsgIds.has(l.assignmentId))
                      );
                  return validJcMatLogs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                      No shift chemical logs recorded yet for this job card. Select a painter above to issue paints or thinners.
                    </div>
                  ) : (
                    <>
                      <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[18px]">
                        <table className="w-full text-left text-xs bg-white border-collapse">
                          <thead className="bg-[#f2f2f3] text-[#17191c] text-[11px] font-bold border-b border-[#ececec]">
                            <tr>
                              <th className="p-3">Date</th>
                              <th className="p-3">Painter</th>
                              <th className="p-3">Material &amp; Batch</th>
                              <th className="p-3">MIN / MRN</th>
                              <th className="p-3 text-right text-[#8a6521]">Issued (= Consumed)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ececec]">
                            {validJcMatLogs.map(log => (
                              <tr key={log.id} className="hover:bg-[#fafafb] transition">
                                <td className="p-3 font-mono text-[11px] text-[#777b86]">{log.logDate}</td>
                                <td className="p-3 font-semibold text-[#17191c]">{log.painterName}</td>
                                <td className="p-3 font-mono text-[11px]">
                                  <div className="font-sans font-semibold text-[#17191c]">{log.materialName}</div>
                                  <span className="text-[11px] text-[#777b86]">{log.materialType} • Batch: {log.batchNumber || 'N/A'}</span>
                                </td>
                                <td className="p-3 font-mono text-[11px] text-[#17191c]">{log.minNo || log.mrnNo || '-'}</td>
                                <td className="p-3 text-right font-mono font-bold text-[#8a6521]">{log.issuedQty} {log.uom}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="md:hidden space-y-2.5">
                        {validJcMatLogs.map(log => (
                          <div key={log.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                              <span className="text-[#777b86]">{log.logDate}</span>
                              <span className="font-bold text-[#8a6521]">{log.issuedQty} {log.uom}</span>
                            </div>
                            <div className="font-semibold text-[#17191c]">{log.materialName}</div>
                            <div className="text-[11px] text-[#777b86] flex items-center justify-between gap-2">
                              <span>{log.painterName}</span>
                              <span className="font-mono">{log.minNo || log.mrnNo || '-'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Combined Timestamped Logs */}
              <div className="bg-white rounded-[24px] p-6 border border-[#ececec] shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#ececec]">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-[#c09748]" />
                    <h4 className="font-serif font-normal text-base text-[#17191c]">
                      All Painter Activity &amp; EOD Output Logs ({liveProgressLogs.length})
                    </h4>
                  </div>
                </div>
                {liveProgressLogs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                    No EOD production output logs recorded yet. Select any painter above to log EOD Final Output.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {liveProgressLogs.slice(0, 15).map(log => (
                      <div key={log.id} className="p-3 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[10.5px] font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                            {log.dateLabel} • {log.timeLabel}
                          </span>
                          {log.painterName && <strong className="text-[#17191c]">{log.painterName.split('(')[0].trim()}</strong>}
                          <span className="text-[#777b86]">{log.actionTitle}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                            +{log.goodPieces ?? log.piecesCompleted ?? 0} OK
                          </span>
                          {(log.reworkPieces || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">+{log.reworkPieces} RW</span>
                          )}
                          {(log.scrapPieces || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold">+{log.scrapPieces} Scrap</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
          );
        })()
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

              <button
                type="button"
                onClick={() => setShowReturnModal(true)}
                className="px-4 py-2 rounded-full bg-[#faf7ed] hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                title="Generate Return Leftover to Store slip"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#c09748]" />
                <span>Return Leftover</span>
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
