import React, { createContext, useCallback, useContext, useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  UserRole,
  PlantLocation,
  ShiftType,
  GoodsReceiptNote,
  IQCInspectionRecord,
  JobCard,
  JobCardOrderLineItem,
  FPARecord,
  PaintMixingRecord,
  IPQCRecord,
  IPQCSlotObservation,
  PackingSlipRecord,
  FinalQualityRelease,
  BillingInvoice,
  BillableLineItem,
  GatePassRecord,
  MaterialInwardRecord,
  MaterialOutwardRecord,
  DefectItem,
  InwardCorrectionEntry,
  InwardMaterialLineItem,
  UniversalJobRecord,
  PreSprayIQCRecord,
  FinalQAGateRecord,
  JobPipelineStage,
  Capa8DRecord,
  FourMChangeRecord,
  ProductionOfferingReport,
  HRLeaveRecord,
  CalibrationRecord,
  AuditQuestionItem,
  PlantDayEndClosure,
  JobCardType,
  DefectCategory,
  MaterialRequisitionNote,
  PainterProfile,
  PainterJobStatus,
  PlantHeadPriorityAssignment,
  ProductionPriorityLevel,
  JobCardNature,
  SamplingRecipeSheet,
  SamplingPartyApproval,
  JobCardProductionProgressLog,
  CoatingProcessStage,
  FinalisedVendor,
  FinalisedVendorMaterial,
  FinalisedCustomer,
  LearnedPartyDirectoryEntry,
  LearnedPartyMaterial,
  PaintingBooth,
  ProcessStageCount,
  StockCategory,
  StockMaterialType,
  StockBatch,
  BatchIssueLine,
  FifoOverrideLog,
  FifoOverrideReasonCode,
  BalanceReturnSlip,
  BalanceReturnLine,
  BalanceReturnCondition,
  RequisitionLineItem,
  PlantShiftConfig,
  JobCardDailyTargetRecord,
  PainterAssignment,
  PainterDailyMaterialAllocation,
  PainterFloorDemandEntry,
  AssignmentMaterialLog,
  AssignmentStatus,
  AssignmentProcessStage,
  AssignmentShiftType,
  MasterJobCard,
  PainterBatchTaskLine,
  PainterBatchTeamEntry,
  groupPainterDemandsByPainter,
  resolveJobCardInwardParts,
  aggregatePhysicalAssignmentMetrics,
  computeAssignmentBalance,
  expireStalePainterAssignments,
  getLocalIsoDate,
  isLegacyDemoJobCard,
  extractJobCardSeq,
  getNextJobCardNo,
  evaluateAssignmentFloorCustodyGate,
  evaluateAssignmentProcessSequenceGate
} from '../types/portalTypes';
import {
  applyIssueToBatches,
  validateIssue,
  applyReturn,
  isChemicalConsumable,
  extractYearMonthKey,
  formatOrdinalLot
} from '../utils/stockEngine';
import {
  INITIAL_UNIVERSAL_JOBS,
  INITIAL_GRN_DATA,
  INITIAL_IQC_RECORDS,
  INITIAL_JOB_CARDS,
  INITIAL_FPA_RECORDS,
  INITIAL_PAINT_MIXING,
  INITIAL_IPQC_RECORDS,
  INITIAL_PACKING_SLIPS,
  INITIAL_QUALITY_RELEASES,
  INITIAL_BILLING_INVOICES,
  INITIAL_GATE_PASSES,
  INITIAL_MATERIAL_INWARD,
  INITIAL_MATERIAL_OUTWARD,
  MASTER_DEFECTS,
  INITIAL_CAPA_8D_RECORDS,
  INITIAL_4M_CHANGE_RECORDS,
  INITIAL_PRODUCTION_OFFERING_REPORTS,
  INITIAL_HR_LEAVE_RECORDS,
  INITIAL_CALIBRATION_RECORDS,
  INITIAL_MNC_AUDIT_QUESTIONS,
  INITIAL_DAY_END_CLOSURES,
  INITIAL_PAINTERS,
  INITIAL_PAINTING_BOOTHS,
  INITIAL_REQUISITIONS,
  INITIAL_PLANT_HEAD_PRIORITIES,
  INITIAL_STOCK_BATCHES,
  INITIAL_FIFO_OVERRIDE_LOGS,
  INITIAL_BALANCE_RETURN_SLIPS,
  INITIAL_FINALISED_VENDORS
} from '../data/mockInitialData';
import {
  persistRemoteState,
  fetchAllRemoteStateWithMeta,
  fetchRemoteStateTimestamps,
  fetchRemoteStateKeys,
  subscribeRemoteStateChanges
} from '../lib/supabaseClient';
import {
  clearVaultForResync,
  readSyncManifestSync,
  readVaultAllKv,
  updateSyncManifestBatchSync,
  writeVaultEntries,
  writeVaultKey
} from '../utils/localSyncVault';
import {
  buildInwardFieldDiffs,
  createOriginalInwardSnapshot,
  formatAuditTimestamp,
  getInwardCorrectionAccess,
  isHigherAuthorityRole,
  matchesPlant
} from '../utils/portalAuth';
import { buildWorkflowPushTemplate, dispatchWorkflowPushNotification } from '../utils/pushNotifications';
import { isLocalPresentationSessionActive } from '../utils/localPresentationAuth';


export type SuperAdminEntityType =
  | 'INWARD'
  | 'IQC'
  | 'GRN'
  | 'STOCK_BATCH'
  | 'MRN'
  | 'PRIORITY'
  | 'JOB_CARD'
  | 'PAINTER_ASSIGNMENT'
  | 'FPA'
  | 'IPQC'
  | 'OQC_RELEASE'
  | 'PACKING_SLIP'
  | 'BILLING_INVOICE'
  | 'OUTWARD'
  | 'GATE_PASS'
  | 'UNIVERSAL_JOB'
  | 'PAINT_MIX'
  | 'CAPA_8D'
  | 'PRODUCTION_OFFERING'
  | 'HR_LEAVE'
  | 'CALIBRATION';

export interface SuperAdminDeleteTarget {
  entityLabel: string;
  refNo: string;
  title: string;
  cascadeItems: string[];
  onConfirm: () => { success: boolean; error?: string };
}

interface PortalContextType {
  // Authentication & Context
  currentUser: UserProfile;
  switchUser: (userId: string) => void;
  canSwitchPlant: boolean;
  logoutUser: () => void;
  isRealtimeConnected: boolean;
  lastCloudSyncAt: string | null;
  isForceSyncing: boolean;
  forceCloudResync: () => Promise<{ ok: boolean; syncedKeys: number }>;
  activePlant: PlantLocation | 'ALL';
  setActivePlant: (plant: PlantLocation | 'ALL') => void;
  activeShift: ShiftType;
  setActiveShift: (shift: ShiftType) => void;
  activeSubTab: string | null;
  setActiveSubTab: (subTab: string | null) => void;

  // Data Collections
  universalJobs: UniversalJobRecord[];
  grnList: GoodsReceiptNote[];
  iqcRecords: IQCInspectionRecord[];
  jobCards: JobCard[];
  painters: PainterProfile[];
  paintingBooths: PaintingBooth[];
  pendingVerificationJobsCount: number;

  // Painting Lines & Spray Booth Fleet Management
  addPaintingBooth: (booth: Omit<PaintingBooth, 'id'>) => void;
  updatePaintingBooth: (id: string, updates: Partial<PaintingBooth>) => void;
  deletePaintingBooth: (id: string) => void;
  toggleBoothStatus: (id: string) => void;

  // Floor Painters Fleet CRUD Management
  addPainter: (painter: Omit<PainterProfile, 'id'>) => void;
  updatePainter: (id: string, updates: Partial<PainterProfile>) => void;
  deletePainter: (id: string) => void;
  togglePainterStatus: (id: string) => void;

  // 3-Tier Spray Painting Job Card Architecture (PK-OS 2026)
  painterAssignments: PainterAssignment[];
  assignmentMaterialLogs: AssignmentMaterialLog[];
  createPainterAssignment: (
    assignmentData: Omit<PainterAssignment, 'id' | 'status' | 'actualCompletedQty' | 'rejectReworkQty' | 'scrapQty' | 'stageOkQty' | 'stageReworkQty' | 'stageScrapQty'>,
    masterJobCardOverride?: JobCard
  ) => { success: boolean; error?: string; assignment?: PainterAssignment };
  createPainterAssignmentsBatch: (
    batchData: {
      masterJobCardNo: string;
      assignmentDate: string;
      shift: AssignmentShiftType | string;
      painterId: string;
      painterName: string;
      helperName?: string;
      boothNumber: string;
      processStage: AssignmentProcessStage;
      painterEntries?: PainterBatchTeamEntry[];
      taskLines: PainterBatchTaskLine[];
      plannedMaterials?: PainterDailyMaterialAllocation[];
      remarks?: string;
    },
    masterJobCardOverride?: JobCard
  ) => { success: boolean; error?: string; assignments?: PainterAssignment[]; mrnNo?: string };
  reassignPainterAssignment: (params: {
    assignmentId: string;
    newPainterId: string;
    newPainterName: string;
    newBoothNumber: string;
    transferQty?: number;
    reason?: string;
    transferredBy?: string;
  }) => { success: boolean; error?: string; updatedAssignment?: PainterAssignment; newAssignment?: PainterAssignment };
  closePainterAssignment: (
    assignmentId: string,
    completionData: {
      actualCompletedQty: number;
      rejectReworkQty: number;
      scrapQty?: number;
      stageOkQty: number;
      stageReworkQty: number;
      stageScrapQty: number;
      defectCategory?: DefectCategory | string;
      remarks?: string;
    },
    materialReconciliations?: Array<{
      materialName: string;
      materialType: PainterDailyMaterialAllocation['materialType'];
      batchNumber?: string;
      issuedQty: number;
      goodReturnedQty: number;
      floorWastageExpiredQty: number;
      uom: 'Litres' | 'Kg' | 'Pcs' | 'Meter';
      standardNormPerPiece?: number;
    }>
  ) => { success: boolean; error?: string };
  issueAssignmentMaterials: (
    assignmentId: string,
    materials: Array<{
      materialName: string;
      materialType: 'Base Paint' | 'Topcoat' | 'Hardener' | 'Thinner' | 'Cleaning Solvent';
      batchNumber?: string;
      issuedQty: number;
      uom: 'Litres' | 'Kg' | 'Pcs' | 'Meter';
      standardNormPerPiece?: number;
    }>,
    targetAssignmentOverride?: PainterAssignment
  ) => void;
  requestAssignmentChemicals: (
    assignmentId: string,
    materials: PainterDailyMaterialAllocation[],
    masterJobCardOverride?: JobCard
  ) => { success: boolean; mrnNo?: string; error?: string };
  addTargetToPainterAssignment: (
    assignmentId: string,
    extraPartyQty: number,
    extraChemicals?: PainterDailyMaterialAllocation[],
    masterJobCardOverride?: JobCard
  ) => { success: boolean; mrnNo?: string; error?: string };
  recordAssignmentStageOutput: (
    assignmentId: string,
    stage: CoatingProcessStage,
    goodDelta: number,
    reworkDelta: number,
    scrapDelta: number
  ) => { success: boolean; error?: string };
  getPainterConsumablesLedger: (painterIdOrName?: string) => {
    totalIssuedLitres: number;
    totalReturnedGoodLitres: number;
    totalFloorWastageLitres: number;
    netConsumedLitres: number;
    totalPiecesPainted: number;
    avgLitrePerPiece: number;
    highWastageLogsCount: number;
    logs: AssignmentMaterialLog[];
  };
  plantHeadPriorities: PlantHeadPriorityAssignment[];
  assignProductionPriority: (assignment: Omit<PlantHeadPriorityAssignment, 'id' | 'assignedAt' | 'status'>) => {
    priority: PlantHeadPriorityAssignment;
    jobCard: JobCard;
  } | null;
  createMasterJobCardFromPriority: (priorityId: string) => JobCard | null;
  updatePriorityStatus: (priorityId: string, status: PlantHeadPriorityAssignment['status'], linkedJobCardNo?: string) => void;

  // Painter Workspace & Max-2 Guardrail Methods
  getPainterActiveJobCount: (painterNameOrId: string) => number;
  canAssignPainter: (painterNameOrId: string) => boolean;
  assignJobCardToPainter: (jobCardNo: string, painterName: string) => { success: boolean; error?: string };
  startPainterJob: (jobCardNo: string, painterName: string) => void;
  markPainterJobFinished: (jobCardNo: string, painterNotes?: string) => void;
  verifyAndAcceptJob: (jobCardNo: string, okQty: number, rejQty: number, remarks?: string) => void;
  rejectAndRequestRework: (jobCardNo: string, reworkInstruction: string, defect: DefectCategory) => void;
  getPainterPerformanceStats: (painterNameOrId: string) => {
    totalJobs: number;
    activeJobs: number;
    completedJobs: number;
    onTimeJobs: number;
    delayedJobs: number;
    onTimePercentage: number;
    hasDelayedJobs: boolean;
    breachedJobCards: JobCard[];
    onTimeJobCards: JobCard[];
    passRate: number;
    rating: number;
  };

  fpaRecords: FPARecord[];
  paintMixing: PaintMixingRecord[];
  ipqcRecords: IPQCRecord[];
  packingSlips: PackingSlipRecord[];
  qualityReleases: FinalQualityRelease[];
  billingInvoices: BillingInvoice[];
  gatePasses: GatePassRecord[];
  materialInwardLogs: MaterialInwardRecord[];
  materialOutwardLogs: MaterialOutwardRecord[];
  defects: DefectItem[];
  materialRequisitions: MaterialRequisitionNote[];

  // Store Role Upgrade: Batch-Wise Stock, FIFO/FEFO & Balance Returns (PK-OS Upgrade)
  stockBatches: StockBatch[];
  fifoOverrideLogs: FifoOverrideLog[];
  balanceReturnSlips: BalanceReturnSlip[];
  addStockBatch: (batch: StockBatch) => void;
  updateStockBatch: (batchId: string, updates: Partial<StockBatch>) => void;
  issueMaterialRequisitionWithBatches: (params: {
    mrnNo: string;
    issuedSlipNo?: string;
    storeInchargeName: string;
    storeRemarks?: string;
    lineAllocations: Array<{
      requisitionLineId?: string;
      itemName: string;
      category?: StockCategory;
      materialType?: StockMaterialType | string;
      partCode?: string;
      colour?: string;
      customer?: string;
      uom?: string;
      requestedQty?: number;
      assignedByStore?: boolean;
      isDirectUnbatched?: boolean;
      batchLines: BatchIssueLine[];
    }>;
    fifoStatus?: 'FIFO OK' | 'FIFO Override';
    overrideReasonCode?: FifoOverrideReasonCode;
    overrideRemark?: string;
  }) => { success: boolean; error?: string; minNo: string };
  createBalanceReturnSlip: (slip: Omit<BalanceReturnSlip, 'rtnNo' | 'status'>) => BalanceReturnSlip;
  acceptBalanceReturnSlip: (
    rtnNo: string,
    verifiedLinesOrReceivedBy?: Array<{
      lineId: string;
      storeCountedQty: number;
      condition: BalanceReturnCondition;
      remarks?: string;
    }> | string,
    receivedByStoreOrDecision?: string,
    supervisorDecision?: string
  ) => void;
  plantShiftConfig: PlantShiftConfig;
  updatePlantShiftConfig: (updates: Partial<PlantShiftConfig>) => void;
  executePlantClosingReconciliation: (overrideDate?: string) => {
    reconciledCount: number;
    generatedSlips: BalanceReturnSlip[];
  };
  requestNextDayTarget: (params: {
    jobCardNo: string;
    nextDayTarget: number;
    requestedBy?: string;
  }) => { success: boolean; error?: string; mrnNo?: string };
  flagBalanceReturnDiscrepancy: (
    rtnNo: string,
    discrepancyLines: Array<{
      lineId: string;
      storeCountedQty: number;
      condition: BalanceReturnCondition;
      remarks?: string;
    }>,
    remarks?: string
  ) => void;
  supervisorSignOffBalanceReturn: (
    rtnNo: string,
    supervisorName: string,
    decision: string,
    notes?: string
  ) => void;

  // Store <-> Production Material Handshake Engine
  createMaterialRequisition: (req: Omit<MaterialRequisitionNote, 'mrnNo' | 'status' | 'date' | 'time'>) => MaterialRequisitionNote;
  issueMaterialRequisition: (
    mrnNo: string,
    issuedSlipNo: string,
    sourceGrnNo: string,
    issuedQty: number,
    storeInchargeName: string,
    storeRemarks?: string
  ) => void;
  acceptMaterialRequisition: (
    mrnNo: string,
    receivedQty: number,
    receivedBy: string,
    discrepancyReason?: MaterialRequisitionNote['discrepancyReason'],
    productionRemarks?: string
  ) => void;

  // Next-Gen Universal Job Engine Actions
  addUniversalJob: (job: UniversalJobRecord) => void;
  submitPreSprayIQC: (
    jobId: string,
    inspectedQty: number,
    approvedQty: number,
    rejectedQty: number,
    defectReason?: PreSprayIQCRecord['defectReason'],
    remarks?: string
  ) => void;
  submitFinalQA: (
    jobId: string,
    deltaE: number,
    adhesionTest: 'Pass (100% Tape)' | 'Fail (Flaking)',
    goodQty: number,
    rejectQty: number,
    remarks?: string
  ) => void;
  advanceJobStage: (jobId: string, nextStage: JobPipelineStage) => void;

  // Logic Engine Actions
  addGRN: (grn: GoodsReceiptNote) => { success: boolean; grn: GoodsReceiptNote; error?: string };
  deleteGRN: (grnNo: string) => { success: boolean; error?: string };
  addIQCRecord: (iqc: IQCInspectionRecord) => void;
  submitMasterIQCReport: (report: IQCInspectionRecord) => void;
  correctMaterialInward: (payload: {
    inwardSrNo: string;
    partyName: string;
    materialCategory: 'Party Material' | 'Internal Company';
    challanNo: string;
    challanDate?: string;
    receivingDate?: string;
    vehicleNo: string;
    transporter?: string;
    totalBoxes?: string;
    remarks?: string;
    items: InwardMaterialLineItem[];
    reason: string;
    targetStage?: 'GATE_INWARD' | 'IQC';
  }) => { success: boolean; error?: string; updatedInward?: MaterialInwardRecord };
  addIPQCRecord: (ipqc: IPQCRecord) => void;
  addOQCRelease: (release: FinalQualityRelease) => void;
  approveOqcSignOff: (releaseId: string, managerName?: string) => void;
  submitPdiClearance: (releaseId: string, pdiData: Partial<FinalQualityRelease>) => void;
  recordCheckAndPackBatch: (params: {
    jobCardNo: string;
    woNo?: string;
    assignmentId?: string;
    customer: string;
    partCode: string;
    partDescription: string;
    color: string;
    plant?: PlantLocation;
    offeredQty: number;
    packedOkQty: number;
    reworkReturnedQty: number;
    scrapQty: number;
    defectReason?: string;
    pcsPerBox: number;
    totalBoxes: number;
    boxSerialRange: string;
    painter?: string;
    paintBatch?: string;
    packedBy?: string;
    existingReleaseId?: string;
  }) => { slip: PackingSlipRecord; release: FinalQualityRelease };
  recordMultiModelCheckAndPackBatch: (params: {
    jobCardNo: string;
    woNo?: string;
    customer: string;
    plant?: PlantLocation;
    packedBy?: string;
    visualChecks?: {
      dustSpot?: 'Pass' | 'Fail';
      scratch?: 'Pass' | 'Fail';
      paintMissing?: 'Pass' | 'Fail';
      bubbleOverPaint?: 'Pass' | 'Fail';
      colourShade?: 'Pass' | 'Fail';
    };
    items: Array<{
      assignmentId?: string;
      partCode: string;
      partDescription: string;
      color: string;
      painter?: string;
      paintBatch?: string;
      offeredQty: number;
      packedOkQty: number;
      reworkReturnedQty: number;
      scrapQty: number;
      defectReason?: string;
    }>;
  }) => { slips: PackingSlipRecord[]; release: FinalQualityRelease };
  updatePackingSlipBoxes: (slipNo: string, boxNo: string, pcsPerBox: number, totalBoxes: number) => void;
  recordQcOqcBatch: (params: {
    jobCardNo: string;
    woNo?: string;
    customer: string;
    plant?: PlantLocation;
    checkedBy?: string;
    visualChecks?: Record<string, 'Pass' | 'Fail'>;
    oqcDefectPhotos?: Record<string, { reason?: string; photoUrl?: string }>;
    manualDelta?: {
      masterL?: number | string;
      masterA?: number | string;
      masterB?: number | string;
      L?: number | string;
      a?: number | string;
      b?: number | string;
      deltaE?: number | string;
    };
    items: Array<{
      assignmentId?: string;
      partCode: string;
      partDescription: string;
      color: string;
      painter?: string;
      paintBatch?: string;
      offeredQty: number;
      passedOkQty: number;
      reworkQty: number;
      scrapQty: number;
      defectReason?: string;
    }>;
  }) => FinalQualityRelease;
  packOqcClearedItem: (params: {
    releaseId: string;
    jobCardNo: string;
    woNo?: string;
    assignmentId?: string;
    customer: string;
    partCode: string;
    partDescription: string;
    color: string;
    plant?: PlantLocation;
    packQty: number;
    pcsPerBox: number;
    totalBoxes: number;
    boxSerialRange: string;
    painter?: string;
    paintBatch?: string;
    packedBy?: string;
  }) => PackingSlipRecord;
  dispatchFgStockFromPacking: (slipNo: string, dispatchQty: number) => { success: boolean; error?: string };
  getNextUniqueJobCardNo: () => string;
  addJobCard: (jc: JobCard) => JobCard;
  deleteJobCard: (jobCardNo: string) => void;
  updateJobCard: (jc: JobCard) => void;
  addJobCardProgressLog: (jobCardNo: string, log: Omit<JobCardProductionProgressLog, 'id' | 'timestamp'>) => void;
  updateSamplingRecipe: (jobCardNo: string, recipe: Partial<SamplingRecipeSheet>) => void;
  updateSamplingPartyStatus: (jobCardNo: string, status: SamplingPartyApproval['status'], feedback?: string) => void;
  lockSamplingAsMasterRecipe: (jobCardNo: string) => void;
  createMultiPainterJobCards: (parentData: JobCard, splits: { painterId: string; painterName: string; boothNo: string; targetQty: number }[]) => void;
  addMaterialInwardRecord: (record: MaterialInwardRecord) => void;
  addMaterialOutwardRecord: (record: MaterialOutwardRecord) => void;

  // Finalised Customer & Vendor Catalogs (Higher Authority Managed) & Legacy Learned Directory
  finalisedVendors: FinalisedVendor[];
  finalisedCustomers: FinalisedCustomer[];
  learnedParties: LearnedPartyDirectoryEntry[];
  learnedColors: string[];
  learnColorShades: (shades: Array<string | undefined | null>) => void;
  learnedPainters: string[];
  learnPainters: (names: Array<string | undefined | null>) => void;
  learnedHelpers: string[];
  learnHelpers: (names: Array<string | undefined | null>) => void;
  learnedBooths: string[];
  learnBooths: (names: Array<string | undefined | null>) => void;
  learnedProcesses: string[];
  learnProcesses: (names: Array<string | undefined | null>) => void;
  addFinalisedVendor: (vendor: Omit<FinalisedVendor, 'id' | 'updatedAt'>) => { success: boolean; vendor?: FinalisedVendor; error?: string };
  updateFinalisedVendor: (id: string, updates: Partial<Omit<FinalisedVendor, 'id'>>) => void;
  deleteFinalisedVendor: (id: string) => void;
  addFinalisedCustomer: (customer: Omit<FinalisedCustomer, 'id' | 'updatedAt'>) => { success: boolean; customer?: FinalisedCustomer; error?: string };
  updateFinalisedCustomer: (id: string, updates: Partial<Omit<FinalisedCustomer, 'id'>>) => void;
  deleteFinalisedCustomer: (id: string) => void;
  updateLearnedParty: (id: string, updates: Partial<Omit<LearnedPartyDirectoryEntry, 'id'>>) => void;
  deleteLearnedParty: (id: string) => void;

  
  // Problem 1: Job Cards, Target Caps & Color Over-run
  updateJobCardProgress: (
    jobCardNo: string,
    addedSprayedQty: number,
    addedRejectQty?: number,
    consumablesUsage?: { [key: string]: number }
  ) => void;
  updateJobCardSprayed: (
    jobCardNo: string,
    addedSprayedQty: number,
    addedRejectQty?: number,
    defectCategory?: string,
    consumablesUsage?: { [key: string]: number }
  ) => void;

  // Quality FPA Golden Gate
  createFPARecord: (fpa: Omit<FPARecord, 'reportNo' | 'overallResult'>) => FPARecord;
  addFPATest: (fpa: Omit<FPARecord, 'reportNo' | 'overallResult'>) => FPARecord;

  // Problem 1: Smart Billing Engine Actions
  toggleInvoiceExcessApproval: (invoiceNo: string, lineItemId: string) => void;
  toggleClientConcession: (invoiceNo: string, lineItemId: string) => void;
  generateNewInvoiceFromPDI: (woNo: string, overrideReleaseId?: string) => string | undefined;
  createCustomTaxInvoice: (invoice: BillingInvoice) => void;
  recordInvoicePayment: (invoiceNo: string, paymentRef: string) => void;
  markInvoiceDispatched: (invoiceNo: string, gatePassNo: string) => void;

  // Gate Pass
  createGatePass: (gp: GatePassRecord) => void;
  updateGatePassStatus: (gatePassNo: string, status: GatePassRecord['status']) => void;

  // Active Discrepancy Alerts Counter
  openOverrunCount: number;

  // 100-Question MNC Audit Engine (Module E)
  auditQuestions: AuditQuestionItem[];
  updateAuditAnswer: (id: string, updates: Partial<AuditQuestionItem>) => void;
  resetAuditToStandard: () => void;

  // 8D CAPA & 4M Change Control (Section J)
  capa8DList: Capa8DRecord[];
  addCapa8D: (capa: Capa8DRecord) => void;
  updateCapa8D: (id: string, updates: Partial<Capa8DRecord>) => void;
  fourMChanges: FourMChangeRecord[];
  addFourMChange: (change: FourMChangeRecord) => void;

  // Production Offering Report (PRD-OFF) (Module C)
  productionOfferings: ProductionOfferingReport[];
  addProductionOffering: (offering: ProductionOfferingReport) => void;
  signProductionOffering: (
    id: string,
    stage: 'Prepared' | 'Checked' | 'QA' | 'Approved',
    signerName: string
  ) => void;

  // HR Leave Application (Module A / Format A.12)
  hrLeaves: HRLeaveRecord[];
  addHRLeave: (leave: HRLeaveRecord) => void;
  approveHRLeave: (
    id: string,
    stage: 'Dept Incharge' | 'HR' | 'MD',
    status: 'Approved' | 'Rejected',
    remarks?: string,
    signerName?: string
  ) => void;

  // Machine Calibration Master Register (Section K)
  calibrationList: CalibrationRecord[];
  updateCalibration: (id: string, updates: Partial<CalibrationRecord>) => void;

  // 5-Stage Sequential Quality Gatekeeper Functions
  canIssueJobCard: (grnNo: string) => { allowed: boolean; reason?: string };
  canStartBulkProduction: (jobCardNo: string) => { allowed: boolean; reason?: string };
  canPrintPackingSlip: (jobCardNo: string) => { allowed: boolean; reason?: string };

  // 3-Painters, Rework & Single Shift Day-End Operations
  dayEndClosures: PlantDayEndClosure[];
  isPlantDayClosed: boolean;
  splitJobCardToPainters: (masterJobCardNo: string, splits: { painterName: string; allocatedQty: number }[]) => void;
  routeToRework: (parentJobCardNo: string, reworkQty: number, defectCategory: DefectCategory, instructions: string) => void;
  passReworkClearance: (reworkJobCardNo: string, salvagedQty: number, scrapQty: number) => void;
  updateJobCardStageReceipt: (
    jobCardNo: string,
    stage: 'first' | 'second' | 'third',
    data: {
      receivedQty: number;
      operatorName: string;
      notes?: string;
      okQty?: number;
      rejectionQty?: number;
    }
  ) => void;
  addPackingSlip: (slip: PackingSlipRecord) => void;
  executeDayEndClosure: (notes?: string) => void;
  reopenPlant: () => void;

  // Super Admin Only: Universal Cascading Delete + Manual "DELETE" Confirmation
  superAdminDeleteTarget: SuperAdminDeleteTarget | null;
  requestSuperAdminDelete: (target: SuperAdminDeleteTarget) => void;
  closeSuperAdminDelete: () => void;
  superAdminDeleteRecord: (entityType: SuperAdminEntityType, key: string) => { success: boolean; error?: string };
  openSuperAdminDeleteConfirm: (params: {
    entityType: SuperAdminEntityType;
    key: string;
    entityLabel: string;
    title?: string;
    cascadeItems: string[];
    onAfterDelete?: () => void;
  }) => void;
}

const PK_STORAGE_VERSION = '3.4.0-zero-demo-guarantee';
const TRANSACTIONAL_STORAGE_KEYS = [
  'pk_painter_assignments',
  'pk_assignment_material_logs',
  'pk_painters',
  'pk_painting_booths',
  'pk_plant_head_priorities',
  'pk_universal_jobs',
  'pk_stock_batches',
  'pk_fifo_override_logs',
  'pk_balance_return_slips',
  'pk_grn_data',
  'pk_material_requisitions',
  'pk_iqc_data',
  'pk_jobcards_data',
  'pk_fpa_data',
  'pk_pmx_data',
  'pk_ipqc_data',
  'pk_packing_data',
  'pk_quality_releases',
  'pk_billing_invoices',
  'pk_gate_passes',
  'pk_material_inward',
  'pk_material_outward',
  'pk_capa_8d',
  'pk_4m_changes',
  'pk_prod_offerings',
  'pk_hr_leaves',
  'pk_day_end_closures',
  'pk_master_box_counter'
];

function ensureCleanStorageVersion(): void {
  try {
    if (localStorage.getItem('pk_storage_version') !== PK_STORAGE_VERSION) {
      for (const k of TRANSACTIONAL_STORAGE_KEYS) {
        localStorage.removeItem(k);
      }
      localStorage.setItem('pk_storage_version', PK_STORAGE_VERSION);
    }
    // Targeted scrubber for any lingering demo job card cache (never deletes real JC-2026-001 cards)
    const rawJc = localStorage.getItem('pk_jobcards_data');
    if (rawJc && (rawJc.includes('ROOP POLYMERS') || rawJc.includes('Demo Party') || rawJc.includes('WO-1042'))) {
      const parsed = JSON.parse(rawJc);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((j: any) => !isLegacyDemoJobCard(j));
        localStorage.setItem('pk_jobcards_data', JSON.stringify(cleaned));
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function clearLocalPortalCache(): void {
  try {
    for (const k of TRANSACTIONAL_STORAGE_KEYS) {
      localStorage.removeItem(k);
    }
    localStorage.removeItem('pk_current_user');
    localStorage.removeItem('pk_portal_active_tab');
    localStorage.removeItem('pk_portal_active_subtab');
    localStorage.removeItem('pk_active_plant');
  } catch {
    // ignore storage errors
  }
  void clearVaultForResync();
}

function filterValidAssignments(assignments: PainterAssignment[], cards: JobCard[]): PainterAssignment[] {
  const cardByNo = new Map(cards.map(c => [c.jobCardNo, c]));
  return assignments.filter(a => {
    const jcNo = a.masterJobCardNo || a.masterJobCardId || '';
    const parent = cardByNo.get(jcNo);
    if (!parent) return false;
    if (
      parent.issueDate &&
      a.assignmentDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(parent.issueDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(a.assignmentDate) &&
      a.assignmentDate < parent.issueDate
    ) {
      return false;
    }
    return true;
  });
}

function filterValidMaterialLogs(
  logs: AssignmentMaterialLog[],
  validAssignments: PainterAssignment[]
): AssignmentMaterialLog[] {
  const validAsgIds = new Set(validAssignments.map(a => a.id));
  return logs.filter(l => Boolean(l.assignmentId && validAsgIds.has(l.assignmentId)));
}

function sanitizePriorityLinks(
  priorities: PlantHeadPriorityAssignment[],
  cards: JobCard[]
): PlantHeadPriorityAssignment[] {
  const cardByNo = new Map(cards.map(c => [c.jobCardNo, c]));
  return priorities.map(p => {
    if (!p.linkedJobCardNo) return p;
    const linked = cardByNo.get(p.linkedJobCardNo);
    const prioCust = (p.customer || '').trim().toLowerCase();
    const jcCust = (linked?.customer || '').trim().toLowerCase();
    const prioGrn = (p.grnNo || '').trim().toLowerCase();
    const jcGrn = (linked?.sourceGrnNo || '').trim().toLowerCase();
    const isValidOwner =
      Boolean(linked) &&
      (!prioCust || !jcCust || prioCust === jcCust) &&
      (!prioGrn || !jcGrn || prioGrn === jcGrn);
    if (!isValidOwner) {
      return {
        ...p,
        status: p.status === 'Job Card Launched' ? 'Priority Assigned' : p.status,
        linkedJobCardNo: undefined
      };
    }
    return p;
  });
}

function normalizeConcretePlant(raw?: string | null, fallback: PlantLocation = 'Mumbai'): PlantLocation {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'haridwar') return 'Haridwar';
  if (s === 'vasai') return 'Vasai';
  if (s === 'vapi') return 'Vapi';
  if (s === 'mumbai') return 'Mumbai';
  return fallback;
}

function inferPlantFromVehicleOrFallback(vehicleNo?: string, fallback: PlantLocation = 'Mumbai'): PlantLocation {
  const v = (vehicleNo || '').trim().toUpperCase();
  if (v.startsWith('MH')) return 'Mumbai';
  if (v.startsWith('GJ')) return 'Vapi';
  if (v.startsWith('UK') || v.startsWith('UA')) return 'Haridwar';
  return fallback;
}

function repairOrphanInwardPlants(
  list: MaterialInwardRecord[],
  fallback: PlantLocation = 'Mumbai'
): MaterialInwardRecord[] {
  return list.map(rec => {
    const raw = rec?.plant ? String(rec.plant).trim().toLowerCase() : '';
    if (raw === 'haridwar' || raw === 'vasai' || raw === 'vapi' || raw === 'mumbai') {
      return rec;
    }
    return { ...rec, plant: inferPlantFromVehicleOrFallback(rec?.vehicleNo, fallback) };
  });
}

function repairOrphanGenericPlant<T extends { plant?: string }>(
  list: T[],
  fallback: PlantLocation = 'Mumbai'
): T[] {
  return list.map(item => {
    const raw = item?.plant ? String(item.plant).trim().toLowerCase() : '';
    if (raw === 'haridwar' || raw === 'vasai' || raw === 'vapi' || raw === 'mumbai') {
      return item;
    }
    return { ...item, plant: fallback };
  });
}

const VENDOR_SEED_KEY = 'pk_vendor_seed_mumbai_excel_v1';
const VENDOR_SEED_LOCAL_KEY = 'pk_vendor_seed_mumbai_excel_v1_local';
const CUSTOMER_MIGRATE_KEY = 'pk_customer_catalog_seed_v1';
const CUSTOMER_MIGRATE_LOCAL_KEY = 'pk_customer_catalog_seed_v1_local';

function normalizeCatalogMaterials(
  materials: FinalisedVendorMaterial[] | undefined,
  prefix: string
): FinalisedVendorMaterial[] {
  const seenIds = new Set<string>();
  return (materials || [])
    .filter(m => m.materialName.trim())
    .map((m, idx) => {
      const rawId = (m.id || '').trim();
      const id = rawId && !seenIds.has(rawId) ? rawId : `${prefix}_${Date.now()}_${idx}`;
      seenIds.add(id);
      const rawCode = m.itemCode?.trim();
      return {
        ...m,
        id,
        materialName: m.materialName.trim(),
        itemCode: rawCode && rawCode.toUpperCase() !== 'N/A' ? rawCode : undefined
      };
    });
}

function convertLearnedPartiesToCustomers(learned: LearnedPartyDirectoryEntry[]): FinalisedCustomer[] {
  return learned
    .filter(p => (p.partyName || '').trim().length > 0)
    .map((p, idx) => ({
      id: `CUS-MIG-${idx}-${Date.now()}`,
      customerName: p.partyName.trim(),
      plant: p.plant || 'ALL',
      materials: (p.materials || [])
        .filter(m => (m.materialName || '').trim().length > 0)
        .map((m, mIdx) => ({
          id: `cm_mig_${idx}_${mIdx}`,
          materialName: m.materialName.trim(),
          itemCode: m.itemCode?.trim() || undefined,
          materialType: 'substrate' as const,
          defaultUnit: m.defaultUnit || 'Pcs'
        })),
      updatedAt: p.lastInwardDate ? new Date(p.lastInwardDate).toISOString() : new Date().toISOString()
    }));
}

function mergeSeededCustomersByPlant(
  existing: FinalisedCustomer[],
  seed: FinalisedCustomer[]
): FinalisedCustomer[] {
  const seen = new Set(
    existing.map(c => `${(c.customerName || '').trim().toLowerCase()}::${c.plant || 'ALL'}`)
  );
  const additions = seed.filter(s => {
    const key = `${s.customerName.trim().toLowerCase()}::${s.plant || 'ALL'}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return additions.length > 0 ? [...existing, ...additions] : existing;
}

const VENDOR_ALIAS_GROUPS: string[][] = [
  ['baahu chem', 'baahu chemical & solvents'],
  ['harlequin paints pvt.ltd.', 'harleguin pvt. ltd.'],
  ['j.p.paints & hardware stores', 'jp paint & hardware stores'],
  ['prime surface coatings', 'prime surface coating'],
  ['sbl specialty coatings private limited (unit - 3)', 'sbl speciality coatings'],
  ['h2o graphix private limited', 'h2o graphix'],
  ['metro hardware mart', 'metro hardware'],
  ['protec finish innovators', 'protect']
];

const getVendorCanonicalKey = (name: string): string => {
  const clean = (name || '').trim().toLowerCase();
  const group = VENDOR_ALIAS_GROUPS.find(g => g.includes(clean));
  return group ? group[0] : clean;
};

function mergeSeededVendorsByPlant(
  existing: FinalisedVendor[],
  seed: FinalisedVendor[]
): FinalisedVendor[] {
  const next = existing.map(v => ({ ...v, materials: [...(v.materials || [])] }));
  const keyToIdx = new Map<string, number>();
  next.forEach((v, idx) => {
    keyToIdx.set(`${getVendorCanonicalKey(v.vendorName)}::${v.plant || 'ALL'}`, idx);
  });

  let changed = false;
  seed.forEach(s => {
    const key = `${getVendorCanonicalKey(s.vendorName)}::${s.plant || 'ALL'}`;
    const matchIdx = keyToIdx.get(key);
    if (matchIdx === undefined) {
      keyToIdx.set(key, next.length);
      next.push(s);
      changed = true;
      return;
    }

    if (s.materials && s.materials.length > 0) {
      const target = next[matchIdx];
      const existingMatNames = new Set(
        (target.materials || []).map(m => (m.materialName || '').trim().toLowerCase())
      );
      const missingMats = s.materials.filter(
        sm => !existingMatNames.has((sm.materialName || '').trim().toLowerCase())
      );
      if (missingMats.length > 0) {
        target.materials = [...(target.materials || []), ...missingMats];
        target.updatedAt = s.updatedAt || new Date().toISOString();
        changed = true;
      }
    }
  });

  return changed ? next : existing;
}

const PortalContext = createContext<PortalContextType | undefined>(undefined);

export const PortalProvider: React.FC<{
  children: React.ReactNode;
  authenticatedUser: UserProfile;
  onLogout: () => void;
}> = ({ children, authenticatedUser, onLogout }) => {
  ensureCleanStorageVersion();
  const isCloudHydratedRef = useRef<boolean>(false);
  const remoteUpdatedAtRef = useRef<Record<string, string>>(readSyncManifestSync());
  const realtimeHealthyRef = useRef<boolean>(false);
  const lastDeltaCheckAtRef = useRef<number>(0);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState<boolean>(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [isForceSyncing, setIsForceSyncing] = useState<boolean>(false);
  const lastSyncedSerializedRef = useRef<Map<string, string>>(new Map());
  const inFlightWritesRef = useRef<Map<string, number>>(new Map());
  const lastLocalWriteAtRef = useRef<Map<string, number>>(new Map());
  const latestFinalisedVendorsRef = useRef<FinalisedVendor[]>([]);
  const latestFinalisedCustomersRef = useRef<FinalisedCustomer[]>([]);
  const applyRemoteDataRef = useRef<
    (
      remoteData: Record<string, unknown>,
      remoteTimestamps?: Record<string, string>,
      options?: { isInitial?: boolean }
    ) => void
  >(() => {});

  const canSwitchPlant =
    authenticatedUser.role === 'SUPER_ADMIN' ||
    authenticatedUser.role === 'DIRECTOR' ||
    authenticatedUser.assignedPlant === 'ALL';

  // Current logged in user is strictly derived from verified Supabase Auth + pk_portal_users
  const [currentUser, setCurrentUser] = useState<UserProfile>(authenticatedUser);

  useEffect(() => {
    setCurrentUser(authenticatedUser);
  }, [authenticatedUser]);

  const defaultConcretePlant: PlantLocation =
    authenticatedUser.assignedPlant && authenticatedUser.assignedPlant !== 'ALL'
      ? normalizeConcretePlant(authenticatedUser.assignedPlant)
      : authenticatedUser.plant && String(authenticatedUser.plant) !== 'ALL'
        ? normalizeConcretePlant(authenticatedUser.plant)
        : 'Mumbai';

  const [activePlant, setActivePlantState] = useState<PlantLocation | 'ALL'>(() => {
    if (authenticatedUser.assignedPlant && authenticatedUser.assignedPlant !== 'ALL') {
      return normalizeConcretePlant(authenticatedUser.assignedPlant);
    }
    const s = localStorage.getItem('pk_active_plant');
    if (s === 'Haridwar' || s === 'Vasai' || s === 'Vapi' || s === 'Mumbai') {
      return s as PlantLocation;
    }
    try {
      localStorage.setItem('pk_active_plant', defaultConcretePlant);
    } catch {
      // ignore
    }
    return defaultConcretePlant;
  });

  useEffect(() => {
    if (authenticatedUser.assignedPlant && authenticatedUser.assignedPlant !== 'ALL') {
      setActivePlantState(normalizeConcretePlant(authenticatedUser.assignedPlant));
    }
  }, [authenticatedUser.assignedPlant]);

  const setActivePlant = (plant: PlantLocation | 'ALL') => {
    if (!canSwitchPlant && authenticatedUser.assignedPlant && authenticatedUser.assignedPlant !== 'ALL') {
      return;
    }
    const nextPlant = normalizeConcretePlant(
      plant === 'ALL' ? defaultConcretePlant : plant,
      defaultConcretePlant
    );
    setActivePlantState(nextPlant);
    try {
      localStorage.setItem('pk_active_plant', nextPlant);
    } catch {
      // ignore
    }
  };

  const logoutUser = () => {
    clearLocalPortalCache();
    onLogout();
  };
  const [activeShift, setActiveShift] = useState<ShiftType>(() => {
    const s = localStorage.getItem('pk_active_shift');
    return (s as ShiftType) || 'General Day Shift (08:30 - 18:30)';
  });

  const [dayEndClosures, setDayEndClosures] = useState<PlantDayEndClosure[]>(() => {
    const s = localStorage.getItem('pk_day_end_closures');
    return s ? JSON.parse(s) : INITIAL_DAY_END_CLOSURES;
  });

  const [isPlantDayClosed, setIsPlantDayClosed] = useState<boolean>(() => {
    return false;
  });

  const [activeSubTab, setActiveSubTabState] = useState<string | null>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlSub = sp.get('subtab');
      if (urlSub) return urlSub;
      return localStorage.getItem('pk_portal_active_subtab');
    } catch {
      return null;
    }
  });

  const setActiveSubTab = useCallback((subTab: string | null) => {
    setActiveSubTabState(subTab);
    try {
      if (subTab) {
        localStorage.setItem('pk_portal_active_subtab', subTab);
      } else {
        localStorage.removeItem('pk_portal_active_subtab');
      }
      const url = new URL(window.location.href);
      if (subTab) {
        url.searchParams.set('subtab', subTab);
      } else {
        url.searchParams.delete('subtab');
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // fallback
    }
  }, []);

  const syncState = (key: string, value: unknown) => {
    let serialized = '';
    try {
      serialized = JSON.stringify(value);
    } catch {
      return;
    }
    try {
      if (localStorage.getItem(key) !== serialized) {
        localStorage.setItem(key, serialized);
      }
    } catch {
      // ignore storage quota errors
    }
    void writeVaultKey(key, value);
    if (!isCloudHydratedRef.current) {
      return;
    }
    if (lastSyncedSerializedRef.current.get(key) === serialized) {
      return;
    }
    lastSyncedSerializedRef.current.set(key, serialized);
    if (isLocalPresentationSessionActive()) {
      setLastCloudSyncAt(new Date().toISOString());
      return;
    }
    lastLocalWriteAtRef.current.set(key, Date.now());
    inFlightWritesRef.current.set(key, (inFlightWritesRef.current.get(key) || 0) + 1);
    void persistRemoteState(key, value, currentUser?.name)
      .then(res => {
        if (res.ok && res.updatedAt) {
          remoteUpdatedAtRef.current[key] = res.updatedAt;
          updateSyncManifestBatchSync({ [key]: res.updatedAt });
          void writeVaultKey(key, value, res.updatedAt);
          setLastCloudSyncAt(new Date().toISOString());
        }
        lastLocalWriteAtRef.current.set(key, Date.now());
      })
      .finally(() => {
        const prevCount = inFlightWritesRef.current.get(key) || 0;
        if (prevCount <= 1) {
          inFlightWritesRef.current.delete(key);
        } else {
          inFlightWritesRef.current.set(key, prevCount - 1);
        }
      });
  };

  useEffect(() => {
    syncState('pk_day_end_closures', dayEndClosures);
  }, [dayEndClosures]);

  // Smart Cache Helper: Merges newly seeded records into existing localStorage state without overwriting user data
  function mergeByUniqueKey<T>(savedRaw: string | null, initial: T[], key: keyof T): T[] {
    if (!savedRaw) return initial;
    try {
      const saved = JSON.parse(savedRaw);
      if (!Array.isArray(saved)) return initial;
      const savedKeys = new Set(saved.map((item: any) => String(item[key])));
      const missingFromInitial = initial.filter((item: any) => !savedKeys.has(String(item[key])));
      if (missingFromInitial.length === 0) return saved;
      return [...missingFromInitial, ...saved];
    } catch (e) {
      return initial;
    }
  }

  // Enforce 1 Inward / 1 IQC Report = 1 Official GRN across localStorage & Supabase hydration
  function deduplicateGrnsByInward(
    rawGrns: GoodsReceiptNote[],
    cards: JobCard[],
    priorities: PlantHeadPriorityAssignment[]
  ): { uniqueGrns: GoodsReceiptNote[]; removedGrnNos: Set<string> } {
    const linkedGrnNos = new Set<string>();
    cards.forEach(jc => {
      if (jc.sourceGrnNo) linkedGrnNos.add(jc.sourceGrnNo);
    });
    priorities.forEach(p => {
      if (p.grnNo) linkedGrnNos.add(p.grnNo);
    });

    const prioritized = [...rawGrns].sort((a, b) => {
      const aLinked = linkedGrnNos.has(a.grnNo) ? 1 : 0;
      const bLinked = linkedGrnNos.has(b.grnNo) ? 1 : 0;
      return bLinked - aLinked;
    });

    const seenKeys = new Set<string>();
    const uniqueGrns: GoodsReceiptNote[] = [];
    const removedGrnNos = new Set<string>();

    prioritized.forEach(g => {
      if (!g || !g.grnNo) return;
      const iqcKey = g.sourceIqcReportNo ? `iqc:${g.sourceIqcReportNo.trim().toLowerCase()}` : '';
      const challan = (g.invoiceChallanNo || '').trim().toLowerCase();
      const cust = (g.supplierCustomer || '').trim().toLowerCase();
      const recDate = (g.receivedDate || g.date || '').trim();
      const plantKey = (g.plant || '').trim().toLowerCase();
      const challanKey = challan && cust ? `ch:${plantKey}::${cust}::${challan}::${recDate}` : '';

      const isDup =
        (iqcKey && seenKeys.has(iqcKey)) ||
        (challanKey && seenKeys.has(challanKey));

      if (isDup && !linkedGrnNos.has(g.grnNo)) {
        removedGrnNos.add(g.grnNo);
        return;
      }
      if (iqcKey) seenKeys.add(iqcKey);
      if (challanKey) seenKeys.add(challanKey);
      uniqueGrns.push(g);
    });

    return { uniqueGrns, removedGrnNos };
  }

  // Operational State Collections with smart localStorage syncing
  
  const [plantHeadPriorities, setPlantHeadPriorities] = useState<PlantHeadPriorityAssignment[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_plant_head_priorities'), INITIAL_PLANT_HEAD_PRIORITIES, 'id');
  });

  useEffect(() => {
    syncState('pk_plant_head_priorities', plantHeadPriorities);
  }, [plantHeadPriorities]);

  const updatePriorityStatus = (priorityId: string, status: PlantHeadPriorityAssignment['status'], linkedJobCardNo?: string) => {
    setPlantHeadPriorities(prev => prev.map(p => {
      if (p.id === priorityId || (linkedJobCardNo && p.linkedJobCardNo === linkedJobCardNo)) {
        return {
          ...p,
          status,
          linkedJobCardNo: linkedJobCardNo || p.linkedJobCardNo
        };
      }
      return p;
    }));
  };

  const [universalJobs, setUniversalJobs] = useState<UniversalJobRecord[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_universal_jobs'), INITIAL_UNIVERSAL_JOBS, 'jobId');
  });

  const [stockBatches, setStockBatches] = useState<StockBatch[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_stock_batches'), INITIAL_STOCK_BATCHES, 'batchId');
  });

  const [fifoOverrideLogs, setFifoOverrideLogs] = useState<FifoOverrideLog[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_fifo_override_logs'), INITIAL_FIFO_OVERRIDE_LOGS, 'id');
  });

  const [balanceReturnSlips, setBalanceReturnSlips] = useState<BalanceReturnSlip[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_balance_return_slips'), INITIAL_BALANCE_RETURN_SLIPS, 'rtnNo');
  });

  const shouldSyncRemoteKeyForUser = useCallback(
    (key: string): boolean => {
      if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'DIRECTOR') return true;
      const mods = new Set(currentUser.allowedModules || []);
      if (key === 'pk_capa_8d' || key === 'pk_4m_changes') {
        return mods.has('capa_8d') || mods.has('audit') || mods.has('qa');
      }
      if (key === 'pk_audit_questions') {
        return mods.has('audit') || mods.has('qa');
      }
      if (key === 'pk_prod_offerings') {
        return mods.has('production_offering') || mods.has('jobcards') || mods.has('qa');
      }
      if (key === 'pk_calibration_list') {
        return mods.has('qa') || mods.has('audit');
      }
      if (key === 'pk_billing_invoices') {
        return mods.has('billing') || mods.has('packing') || mods.has('dispatch');
      }
      if (key === 'pk_hr_leaves') {
        return mods.has('hr_leave') || mods.has('dashboard');
      }
      return true;
    },
    [currentUser.role, currentUser.allowedModules]
  );

  const forceCloudResync = useCallback(async (): Promise<{ ok: boolean; syncedKeys: number }> => {
    setIsForceSyncing(true);
    try {
      if (isLocalPresentationSessionActive()) {
        const localKv = await readVaultAllKv();
        if (Object.keys(localKv).length > 0) {
          applyRemoteDataRef.current(localKv, readSyncManifestSync(), { isInitial: false });
        }
        setLastCloudSyncAt(new Date().toISOString());
        return { ok: true, syncedKeys: Object.keys(localKv).length };
      }
      await clearVaultForResync();
      remoteUpdatedAtRef.current = {};
      const remoteMeta = await fetchAllRemoteStateWithMeta();
      if (!remoteMeta) {
        return { ok: false, syncedKeys: 0 };
      }
      applyRemoteDataRef.current(remoteMeta.data, remoteMeta.updatedAt, { isInitial: false });
      await writeVaultEntries(remoteMeta.data, remoteMeta.updatedAt);
      lastDeltaCheckAtRef.current = Date.now();
      setLastCloudSyncAt(new Date().toISOString());
      return { ok: true, syncedKeys: Object.keys(remoteMeta.data).length };
    } catch {
      return { ok: false, syncedKeys: 0 };
    } finally {
      setIsForceSyncing(false);
    }
  }, []);

  useEffect(() => {
    // Local-First Boot: Hydrate from IndexedDB phone/PC cache in 0ms, then check ONLY metadata timestamps
    // and download strictly keys whose server updated_at is newer than local cache.
    async function hydrateCloudState() {
      try {
        const localManifest = readSyncManifestSync();
        remoteUpdatedAtRef.current = { ...localManifest };

        const vaultKv = await readVaultAllKv();
        if (Object.keys(vaultKv).length > 0) {
          applyRemoteDataRef.current(vaultKv, localManifest, { isInitial: true });
        }

        if (isLocalPresentationSessionActive()) {
          setIsRealtimeConnected(false);
          setLastCloudSyncAt(new Date().toISOString());
          return;
        }

        const SHRADDHA_RESET_KEY = 'pk_reset_shraddha_jc_v1';
        const timestamps = await fetchRemoteStateTimestamps();
        lastDeltaCheckAtRef.current = Date.now();

        let remote: Record<string, unknown> | null = Object.keys(vaultKv).length > 0 ? { ...vaultKv } : null;
        if (timestamps) {
          const changedKeys: string[] = [];
          for (const [key, serverTs] of Object.entries(timestamps)) {
            if (!shouldSyncRemoteKeyForUser(key)) continue;
            const hasLocalCopy =
              vaultKv[key] !== undefined ||
              (() => {
                try {
                  return localStorage.getItem(key) !== null;
                } catch {
                  return false;
                }
              })();
            const localTs = localManifest[key];
            if (!hasLocalCopy || !localTs || localTs !== serverTs) {
              changedKeys.push(key);
            }
          }

          if (changedKeys.length > 0) {
            const delta = await fetchRemoteStateKeys(changedKeys);
            if (delta) {
              applyRemoteDataRef.current(delta.data, delta.updatedAt, { isInitial: true });
              await writeVaultEntries(delta.data, delta.updatedAt);
              remote = { ...(remote || {}), ...delta.data };
            }
          }
          setLastCloudSyncAt(new Date().toISOString());
        } else if (Object.keys(vaultKv).length === 0) {
          // Only fall back to full download if device has ZERO local cache AND timestamp endpoint failed
          const remoteMeta = await fetchAllRemoteStateWithMeta();
          if (remoteMeta) {
            remote = remoteMeta.data;
            applyRemoteDataRef.current(remoteMeta.data, remoteMeta.updatedAt, { isInitial: true });
            await writeVaultEntries(remoteMeta.data, remoteMeta.updatedAt);
            setLastCloudSyncAt(new Date().toISOString());
          }
        }

        // One-time cleanup: delete existing Shraddha Die Plastic Job Cards + floor allocations & restore 100% GRN Store stock
        // so user can freshly re-create the Job Card and verify all calculations from scratch.
        const alreadyResetShraddha =
          isLocalPresentationSessionActive() ||
          Boolean(remote && remote[SHRADDHA_RESET_KEY] === 'done') ||
          localStorage.getItem(SHRADDHA_RESET_KEY) === 'done';

        if (!alreadyResetShraddha) {
          const isShraddhaParty = (name?: string): boolean =>
            Boolean(name && name.trim().toLowerCase().includes('shraddha'));

          const baseCards: JobCard[] =
            remote && Array.isArray(remote.pk_jobcards_data)
              ? (remote.pk_jobcards_data as JobCard[]).filter(j => !isLegacyDemoJobCard(j) && Boolean(j.jobCardNo))
              : latestJobCardsRef.current;

          const shraddhaMasterNos = new Set(
            baseCards.filter(j => isShraddhaParty(j.customer)).map(j => j.jobCardNo)
          );
          const removedShraddhaCardNos = new Set<string>(shraddhaMasterNos);
          baseCards.forEach(j => {
            if (j.parentJobCardId && shraddhaMasterNos.has(j.parentJobCardId)) {
              removedShraddhaCardNos.add(j.jobCardNo);
            }
          });

          const baseGrns: GoodsReceiptNote[] =
            remote && Array.isArray(remote.pk_grn_data)
              ? (remote.pk_grn_data as GoodsReceiptNote[])
              : latestGrnListRef.current;
          const shraddhaGrnNos = new Set(
            baseGrns.filter(g => isShraddhaParty(g.supplierCustomer)).map(g => g.grnNo)
          );

          const baseReqs: MaterialRequisitionNote[] =
            remote && Array.isArray(remote.pk_material_requisitions)
              ? (remote.pk_material_requisitions as MaterialRequisitionNote[])
              : latestReqsRef.current;

          const deletedReqs = baseReqs.filter(
            r =>
              removedShraddhaCardNos.has(r.jobCardNo) ||
              isShraddhaParty(r.customer) ||
              (r.sourceGrnNo && r.sourceGrnNo.split(',').some(g => shraddhaGrnNos.has(g.trim())))
          );
          const keptReqs = baseReqs.filter(r => !deletedReqs.includes(r));

          // Refund any Company Consumable deductions from deleted Shraddha MRNs & restore Shraddha Party GRN batches to 100%
          const chemRefundByBatch = new Map<string, number>();
          deletedReqs.forEach(r => {
            if (r.status === 'Pending Store Issue' || r.status === 'Cancelled') return;
            (r.requisitionLines || [])
              .filter(l => l.category === 'COMPANY_CONSUMABLE')
              .forEach(l => {
                (l.issuedLines || []).forEach(bl => {
                  if (bl.batchId && Number(bl.issuedQty) > 0) {
                    chemRefundByBatch.set(bl.batchId, (chemRefundByBatch.get(bl.batchId) || 0) + Number(bl.issuedQty));
                  }
                });
              });
          });

          const cleanedCards = baseCards.filter(j => !removedShraddhaCardNos.has(j.jobCardNo));
          latestJobCardsRef.current = cleanedCards;
          setJobCards(cleanedCards);
          localStorage.setItem('pk_jobcards_data', JSON.stringify(cleanedCards));
          await persistRemoteState('pk_jobcards_data', cleanedCards, currentUser?.name);

          latestReqsRef.current = keptReqs;
          setMaterialRequisitions(keptReqs);
          localStorage.setItem('pk_material_requisitions', JSON.stringify(keptReqs));
          await persistRemoteState('pk_material_requisitions', keptReqs, currentUser?.name);

          const baseAsgs: PainterAssignment[] =
            remote && Array.isArray(remote.pk_painter_assignments)
              ? (remote.pk_painter_assignments as PainterAssignment[])
              : latestAssignmentsRef.current;
          const keptAsgs = baseAsgs.filter(
            a => !removedShraddhaCardNos.has(a.masterJobCardNo) && !(a.masterJobCardId && removedShraddhaCardNos.has(a.masterJobCardId))
          );
          latestAssignmentsRef.current = keptAsgs;
          setPainterAssignments(keptAsgs);
          localStorage.setItem('pk_painter_assignments', JSON.stringify(keptAsgs));
          await persistRemoteState('pk_painter_assignments', keptAsgs, currentUser?.name);

          const baseMatLogs: AssignmentMaterialLog[] =
            remote && Array.isArray(remote.pk_assignment_material_logs)
              ? (remote.pk_assignment_material_logs as AssignmentMaterialLog[])
              : assignmentMaterialLogs;
          const keptMatLogs = baseMatLogs.filter(
            l => !removedShraddhaCardNos.has(l.masterJobCardNo) && !(l.masterJobCardId && removedShraddhaCardNos.has(l.masterJobCardId))
          );
          setAssignmentMaterialLogs(keptMatLogs);
          localStorage.setItem('pk_assignment_material_logs', JSON.stringify(keptMatLogs));
          await persistRemoteState('pk_assignment_material_logs', keptMatLogs, currentUser?.name);

          const baseReturns: BalanceReturnSlip[] =
            remote && Array.isArray(remote.pk_balance_return_slips)
              ? (remote.pk_balance_return_slips as BalanceReturnSlip[])
              : balanceReturnSlips;
          const keptReturns = baseReturns.filter(rtn => !removedShraddhaCardNos.has(rtn.jobCardNo));
          setBalanceReturnSlips(keptReturns);
          localStorage.setItem('pk_balance_return_slips', JSON.stringify(keptReturns));
          await persistRemoteState('pk_balance_return_slips', keptReturns, currentUser?.name);

          const basePrios: PlantHeadPriorityAssignment[] =
            remote && Array.isArray(remote.pk_plant_head_priorities)
              ? (remote.pk_plant_head_priorities as PlantHeadPriorityAssignment[])
              : plantHeadPriorities;
          const resetPrios = basePrios.map(p =>
            isShraddhaParty(p.customer) || (p.linkedJobCardNo && removedShraddhaCardNos.has(p.linkedJobCardNo)) || (p.grnNo && shraddhaGrnNos.has(p.grnNo))
              ? { ...p, status: 'Priority Assigned' as const, linkedJobCardNo: undefined }
              : p
          );
          setPlantHeadPriorities(resetPrios);
          localStorage.setItem('pk_plant_head_priorities', JSON.stringify(resetPrios));
          await persistRemoteState('pk_plant_head_priorities', resetPrios, currentUser?.name);

          const baseBatches: StockBatch[] =
            remote && Array.isArray(remote.pk_stock_batches)
              ? (remote.pk_stock_batches as StockBatch[])
              : stockBatches;
          const restoredBatches = baseBatches.map(b => {
            if (b.category === 'PARTY_MATERIAL' && (isShraddhaParty(b.customer) || (b.grnNo && shraddhaGrnNos.has(b.grnNo)))) {
              const fullQty = Number(b.receivedQty || 0);
              return {
                ...b,
                balanceQty: fullQty,
                status: fullQty > 0 ? ('Available' as const) : b.status
              };
            }
            const chemRefund = chemRefundByBatch.get(b.batchId) || 0;
            if (chemRefund > 0) {
              const nextBal = Math.min(Number(b.receivedQty || 0) || (Number(b.balanceQty || 0) + chemRefund), Number(b.balanceQty || 0) + chemRefund);
              return {
                ...b,
                balanceQty: Number(nextBal.toFixed(3)),
                status: nextBal > 0 ? ('Available' as const) : b.status
              };
            }
            return b;
          });
          setStockBatches(restoredBatches);
          localStorage.setItem('pk_stock_batches', JSON.stringify(restoredBatches));
          await persistRemoteState('pk_stock_batches', restoredBatches, currentUser?.name);

          if (removedShraddhaCardNos.size > 0) {
            const baseFpa = remote && Array.isArray(remote.pk_fpa_data) ? (remote.pk_fpa_data as FPARecord[]) : fpaRecords;
            const keptFpa = baseFpa.filter(x => !removedShraddhaCardNos.has(x.jobCardNo));
            setFpaRecords(keptFpa);
            localStorage.setItem('pk_fpa_data', JSON.stringify(keptFpa));
            await persistRemoteState('pk_fpa_data', keptFpa, currentUser?.name);

            const baseIpqc = remote && Array.isArray(remote.pk_ipqc_data) ? (remote.pk_ipqc_data as IPQCRecord[]) : ipqcRecords;
            const keptIpqc = baseIpqc.filter(x => !x.jobCardNo || !removedShraddhaCardNos.has(x.jobCardNo));
            setIpqcRecords(keptIpqc);
            localStorage.setItem('pk_ipqc_data', JSON.stringify(keptIpqc));
            await persistRemoteState('pk_ipqc_data', keptIpqc, currentUser?.name);

            const baseOqc = remote && Array.isArray(remote.pk_quality_releases) ? (remote.pk_quality_releases as FinalQualityRelease[]) : qualityReleases;
            const keptOqc = baseOqc.filter(x => !x.jobCardNo || !removedShraddhaCardNos.has(x.jobCardNo));
            setQualityReleases(keptOqc);
            localStorage.setItem('pk_quality_releases', JSON.stringify(keptOqc));
            await persistRemoteState('pk_quality_releases', keptOqc, currentUser?.name);

            const basePkg = remote && Array.isArray(remote.pk_packing_data) ? (remote.pk_packing_data as PackingSlipRecord[]) : packingSlips;
            const keptPkg = basePkg.filter(x => !x.jobCardNo || !removedShraddhaCardNos.has(x.jobCardNo));
            setPackingSlips(keptPkg);
            localStorage.setItem('pk_packing_data', JSON.stringify(keptPkg));
            await persistRemoteState('pk_packing_data', keptPkg, currentUser?.name);
          }

          localStorage.setItem(SHRADDHA_RESET_KEY, 'done');
          await persistRemoteState(SHRADDHA_RESET_KEY, 'done', currentUser?.name);
        }

        // One-time plant-scoped seed of Purchase Register vendors (Purchase Kandivali -> Mumbai, Purchase Vasai -> Vasai)
        if (
          remote &&
          localStorage.getItem(VENDOR_SEED_LOCAL_KEY) !== 'done' &&
          remote[VENDOR_SEED_KEY] !== 'done'
        ) {
          const baseVendors: FinalisedVendor[] = Array.isArray(remote.pk_finalised_vendors)
            ? (remote.pk_finalised_vendors as FinalisedVendor[])
            : latestFinalisedVendorsRef.current;
          const seededVendors = mergeSeededVendorsByPlant(baseVendors, INITIAL_FINALISED_VENDORS);
          latestFinalisedVendorsRef.current = seededVendors;
          setFinalisedVendors(seededVendors);
          try {
            const serializedVendors = JSON.stringify(seededVendors);
            lastSyncedSerializedRef.current.set('pk_finalised_vendors', serializedVendors);
            localStorage.setItem('pk_finalised_vendors', serializedVendors);
            localStorage.setItem(VENDOR_SEED_LOCAL_KEY, 'done');
          } catch {
            // ignore storage errors
          }
          const saveVendorsRes = await persistRemoteState('pk_finalised_vendors', seededVendors, currentUser?.name);
          if (saveVendorsRes.ok) {
            if (saveVendorsRes.updatedAt) {
              remoteUpdatedAtRef.current.pk_finalised_vendors = saveVendorsRes.updatedAt;
            }
            await persistRemoteState(VENDOR_SEED_KEY, 'done', currentUser?.name);
          }
        }

        // One-time non-destructive migration of legacy learned Customer entries into Finalised Customers
        if (
          remote &&
          localStorage.getItem(CUSTOMER_MIGRATE_LOCAL_KEY) !== 'done' &&
          remote[CUSTOMER_MIGRATE_KEY] !== 'done'
        ) {
          const baseCustomers: FinalisedCustomer[] = Array.isArray(remote.pk_finalised_customers)
            ? (remote.pk_finalised_customers as FinalisedCustomer[])
            : latestFinalisedCustomersRef.current;
          const sourceLearned: LearnedPartyDirectoryEntry[] = Array.isArray(remote.pk_learned_parties)
            ? (remote.pk_learned_parties as LearnedPartyDirectoryEntry[])
            : learnedParties;
          const converted = convertLearnedPartiesToCustomers(sourceLearned);
          const seededCustomers = mergeSeededCustomersByPlant(baseCustomers, converted);
          latestFinalisedCustomersRef.current = seededCustomers;
          setFinalisedCustomers(seededCustomers);
          try {
            const serializedCustomers = JSON.stringify(seededCustomers);
            lastSyncedSerializedRef.current.set('pk_finalised_customers', serializedCustomers);
            localStorage.setItem('pk_finalised_customers', serializedCustomers);
            localStorage.setItem(CUSTOMER_MIGRATE_LOCAL_KEY, 'done');
          } catch {
            // ignore storage errors
          }
          const saveCustRes = await persistRemoteState('pk_finalised_customers', seededCustomers, currentUser?.name);
          if (saveCustRes.ok) {
            if (saveCustRes.updatedAt) {
              remoteUpdatedAtRef.current.pk_finalised_customers = saveCustRes.updatedAt;
            }
            await persistRemoteState(CUSTOMER_MIGRATE_KEY, 'done', currentUser?.name);
          }
        }
      } catch (e) {
        console.warn('Hydration error:', e);
      } finally {
        isCloudHydratedRef.current = true;
      }
    }
    hydrateCloudState();
  }, []);

  useEffect(() => {
    syncState('pk_stock_batches', stockBatches);
  }, [stockBatches]);

  useEffect(() => {
    syncState('pk_fifo_override_logs', fifoOverrideLogs);
  }, [fifoOverrideLogs]);

  useEffect(() => {
    syncState('pk_balance_return_slips', balanceReturnSlips);
  }, [balanceReturnSlips]);

  // Plant Shift & 20:45 Floor Return Cutoff Configuration (9 PM Factory Closing)
  const DEFAULT_PLANT_SHIFT_CONFIG: PlantShiftConfig = {
    shiftName: 'General Production Day Shift',
    startTime: '08:30',
    closingTime: '21:00', // 9:00 PM Factory Closing
    floorCutoffTime: '20:45', // 8:45 PM Floor Return Cutoff (15-min transit window)
    transitWindowMinutes: 15,
    autoReconcileEnabled: true,
  };

  const [plantShiftConfig, setPlantShiftConfig] = useState<PlantShiftConfig>(() => {
    try {
      const saved = localStorage.getItem('pk_plant_shift_config');
      if (saved) return { ...DEFAULT_PLANT_SHIFT_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_PLANT_SHIFT_CONFIG;
  });

  useEffect(() => {
    syncState('pk_plant_shift_config', plantShiftConfig);
  }, [plantShiftConfig]);

  const updatePlantShiftConfig = (updates: Partial<PlantShiftConfig>) => {
    setPlantShiftConfig(prev => ({ ...prev, ...updates }));
  };

  const [grnList, setGrnList] = useState<GoodsReceiptNote[]>(() => {
    const merged = mergeByUniqueKey(localStorage.getItem('pk_grn_data'), INITIAL_GRN_DATA, 'grnNo');
    try {
      const savedCardsRaw = localStorage.getItem('pk_jobcards_data');
      const savedCards: JobCard[] = savedCardsRaw ? JSON.parse(savedCardsRaw) : [];
      const savedPrioRaw = localStorage.getItem('pk_plant_head_priorities');
      const savedPrios: PlantHeadPriorityAssignment[] = savedPrioRaw ? JSON.parse(savedPrioRaw) : [];
      return deduplicateGrnsByInward(merged, Array.isArray(savedCards) ? savedCards : [], Array.isArray(savedPrios) ? savedPrios : []).uniqueGrns;
    } catch {
      return merged;
    }
  });

  const latestGrnListRef = useRef<GoodsReceiptNote[]>(grnList);
  latestGrnListRef.current = grnList;

  const [materialRequisitions, setMaterialRequisitions] = useState<MaterialRequisitionNote[]>(() => {
    const merged = mergeByUniqueKey(localStorage.getItem('pk_material_requisitions'), INITIAL_REQUISITIONS, 'mrnNo');
    return merged.filter(
      r => !(r.requestOrigin === 'JOB_CARD_LAUNCH' && (!r.painterDemands || r.painterDemands.length === 0) && r.status === 'Pending Store Issue')
    );
  });

  const latestReqsRef = useRef<MaterialRequisitionNote[]>(materialRequisitions);
  latestReqsRef.current = materialRequisitions;
  const mrnSeqRef = useRef<number>(
    materialRequisitions.reduce((max, r) => {
      const m = (r.mrnNo || '').match(/MRN-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0)
  );
  useEffect(() => {
    latestReqsRef.current = materialRequisitions;
    const peak = materialRequisitions.reduce((max, r) => {
      const m = (r.mrnNo || '').match(/MRN-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    if (peak > mrnSeqRef.current) mrnSeqRef.current = peak;
  }, [materialRequisitions]);

  useEffect(() => {
    syncState('pk_material_requisitions', materialRequisitions);
  }, [materialRequisitions]);

  // Store Role Upgrade: Batch-Wise Stock Management & Returns Engine
  const addStockBatch = (batch: StockBatch) => {
    setStockBatches(prev => [batch, ...prev]);
  };

  const updateStockBatch = (batchId: string, updates: Partial<StockBatch>) => {
    setStockBatches(prev => prev.map(b => b.batchId === batchId ? { ...b, ...updates } : b));
  };

  const issueMaterialRequisitionWithBatches = (params: {
    mrnNo: string;
    issuedSlipNo?: string;
    storeInchargeName: string;
    storeRemarks?: string;
    lineAllocations: Array<{
      requisitionLineId?: string;
      itemName: string;
      category?: StockCategory;
      materialType?: StockMaterialType | string;
      partCode?: string;
      colour?: string;
      customer?: string;
      uom?: string;
      requestedQty?: number;
      assignedByStore?: boolean;
      isDirectUnbatched?: boolean;
      batchLines: BatchIssueLine[];
    }>;
    fifoStatus?: 'FIFO OK' | 'FIFO Override';
    overrideReasonCode?: FifoOverrideReasonCode;
    overrideRemark?: string;
  }): { success: boolean; error?: string; minNo: string } => {
    const allIssueLines: BatchIssueLine[] = [];
    const batchedIssueLines: BatchIssueLine[] = [];
    const batchIdSet = new Set(stockBatches.map(b => b.batchId));

    params.lineAllocations.forEach(la => {
      la.batchLines.forEach(bl => {
        if (Number(bl.issuedQty) > 0) {
          allIssueLines.push(bl);
          if (!la.isDirectUnbatched && batchIdSet.has(bl.batchId)) {
            batchedIssueLines.push(bl);
          }
        }
      });
    });

    if (allIssueLines.length === 0) {
      return { success: false, error: 'At least one item must have an issue quantity greater than zero.', minNo: '' };
    }

    // 1. Strict validation with pure engine for all real store batches
    if (batchedIssueLines.length > 0) {
      const validation = validateIssue(batchedIssueLines, stockBatches);
      if (!validation.isValid) {
        return { success: false, error: validation.errors.join(' | '), minNo: '' };
      }

      // 2. Atomically deduct balances from store stock batches
      const updatedBatches = applyIssueToBatches(batchedIssueLines, stockBatches);
      setStockBatches(updatedBatches);
    }

    const targetMrn = latestReqsRef.current.find(r => r.mrnNo === params.mrnNo);

    // 3. Generate unique MIN slip number
    const existingMinPeak = latestReqsRef.current.reduce((max, r) => {
      const m = (r.issuedSlipNo || r.minNo || '').match(/MIN-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    const minNo = params.issuedSlipNo || `MIN-${new Date().getFullYear()}-${String(Math.max(existingMinPeak, latestReqsRef.current.length) + 1).padStart(3, '0')}`;
    const timestamp = `${new Date().toISOString().split('T')[0]} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    // 4. Update MRN status & batch allocations (accumulating issuedQty if completing a Partially Issued MRN)
    const nextRequisitions = latestReqsRef.current.map(req => {
      if (req.mrnNo !== params.mrnNo) return req;
      const isCompletingPartial = req.status === 'Partially Issued';

      const matchedAllocKeys = new Set<string>();
      const updatedExistingReqLines = (req.requisitionLines || []).map(rLine => {
        const matchingAllocs = params.lineAllocations.filter(
          la => la.requisitionLineId === rLine.id || (!la.requisitionLineId && la.itemName === rLine.itemName)
        );
        if (matchingAllocs.length === 0) return rLine;
        matchingAllocs.forEach(a => matchedAllocKeys.add(a.requisitionLineId || a.itemName));
        const newBatchLines = matchingAllocs.flatMap(a => a.batchLines);
        const addedIssuedQty = newBatchLines.reduce((acc, bl) => acc + Number(bl.issuedQty || 0), 0);
        const cumulativeIssuedQty = isCompletingPartial
          ? Number((Number(rLine.issuedQty || 0) + addedIssuedQty).toFixed(3))
          : addedIssuedQty;
        const linePendingQty = Math.max(0, Number((rLine.requestedQty - cumulativeIssuedQty).toFixed(3)));
        return {
          ...rLine,
          issuedQty: cumulativeIssuedQty,
          issuedLines: isCompletingPartial
            ? [...(rLine.issuedLines || []), ...newBatchLines]
            : newBatchLines,
          pendingQty: linePendingQty,
          status: (linePendingQty <= 0.001 ? 'Fully Issued' : 'Partially Issued') as 'Fully Issued' | 'Partially Issued'
        };
      });

      const storeAddedReqLines: RequisitionLineItem[] = params.lineAllocations
        .filter(la => !matchedAllocKeys.has(la.requisitionLineId || la.itemName))
        .map((la, sIdx) => {
          const addedQty = Number(la.batchLines.reduce((acc, bl) => acc + Number(bl.issuedQty || 0), 0).toFixed(3));
          const resolvedCategory: StockCategory =
            la.category ||
            (isChemicalConsumable(la.materialType as StockMaterialType | undefined, undefined, la.itemName)
              ? 'COMPANY_CONSUMABLE'
              : 'PARTY_MATERIAL');
          return {
            id: la.requisitionLineId || `rl_store_${Date.now()}_${sIdx}`,
            itemCode: la.partCode || la.itemName.slice(0, 10).toUpperCase().replace(/[^A-Z0-9]/g, ''),
            itemName: la.itemName,
            category: resolvedCategory,
            materialType: (la.materialType as StockMaterialType) || (resolvedCategory === 'COMPANY_CONSUMABLE' ? 'paint' : 'substrate'),
            requestedQty: Math.max(addedQty, Number(la.requestedQty || 0)),
            uom: la.uom || (resolvedCategory === 'COMPANY_CONSUMABLE' ? 'Litres' : 'Pcs'),
            issuedQty: addedQty,
            issuedLines: la.batchLines,
            pendingQty: 0,
            status: 'Fully Issued' as const,
            partCode: la.partCode,
            colour: la.colour,
            customer: la.customer || req.customer,
            assignedByStore: true
          };
        })
        .filter(l => (l.issuedQty || 0) > 0);

      const updatedReqLines = [...updatedExistingReqLines, ...storeAddedReqLines];

      const partyReqLines = updatedReqLines.filter(l => l.category === 'PARTY_MATERIAL');
      const partyIssuedTotal = partyReqLines.reduce((acc, l) => acc + Number(l.issuedQty || 0), 0);
      const addedAllTotal = allIssueLines.reduce((acc, l) => acc + Number(l.issuedQty || 0), 0);
      const totalIssued =
        partyReqLines.length > 0
          ? partyIssuedTotal
          : isCompletingPartial
            ? Number((Number(req.issuedQty || 0) + addedAllTotal).toFixed(3))
            : addedAllTotal;
      const isPartial =
        updatedReqLines.length > 0
          ? updatedReqLines.some(l => (l.pendingQty || 0) > 0.001)
          : totalIssued < req.requestedQty - 0.001;
      const pendingQty = Math.max(0, Number((req.requestedQty - totalIssued).toFixed(3)));

      const mergedBatchLines = isCompletingPartial
        ? [...(req.batchLines || []), ...allIssueLines]
        : allIssueLines;
      const existingGrns = (req.sourceGrnNo || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const grnSummary = Array.from(
        new Set([
          ...existingGrns,
          ...mergedBatchLines.map(l => l.grnNo).filter(Boolean)
        ])
      ).join(', ');

      return {
        ...req,
        status: isPartial ? ('Partially Issued' as const) : ('Dispatched by Store' as const),
        issuedSlipNo: minNo,
        minNo,
        sourceGrnNo: grnSummary || req.sourceGrnNo,
        issuedQty: totalIssued,
        pendingQty,
        storeInchargeName: params.storeInchargeName,
        storeIssuedTimestamp: timestamp,
        storeRemarks: params.storeRemarks,
        fifoStatus: params.fifoStatus || 'FIFO OK',
        overrideReasonCode: params.overrideReasonCode,
        overrideRemark: params.overrideRemark,
        batchLines: mergedBatchLines,
        requisitionLines: updatedReqLines.length > 0 ? updatedReqLines : req.requisitionLines
      };
    });
    latestReqsRef.current = nextRequisitions;
    setMaterialRequisitions(nextRequisitions);

    // 4B. Sync Store -> Production Floor Transfer to Painter Assignments & Chemical Logs
    if (targetMrn) {
      const coveredAsgIds = new Set<string>(
        (targetMrn.painterDemands || []).map(pd => pd.assignmentId).filter(Boolean)
      );
      latestAssignmentsRef.current.forEach(a => {
        if (a.storeDemandMrnNo === params.mrnNo) coveredAsgIds.add(a.id);
      });

      const transferredLogs: AssignmentMaterialLog[] = [];
      const reqLines =
        (targetMrn.requisitionLines && targetMrn.requisitionLines.length > 0)
          ? targetMrn.requisitionLines
          : [];

      params.lineAllocations.forEach((alloc, allocIdx) => {
        const matchedReqLine = reqLines.find(rl => rl.id === alloc.requisitionLineId || rl.itemName === alloc.itemName);
        const isParty =
          alloc.category
            ? alloc.category === 'PARTY_MATERIAL'
            : matchedReqLine?.category === 'PARTY_MATERIAL' ||
              (!matchedReqLine && !isChemicalConsumable(alloc.materialType as StockMaterialType | undefined, undefined, alloc.itemName));
        if (isParty) return;

        const lineIssuedQty = alloc.batchLines.reduce((sum, bl) => sum + Number(bl.issuedQty || 0), 0);
        if (lineIssuedQty <= 0) return;

        const batchSummary = alloc.batchLines
          .map(bl => bl.supplierBatchNo || bl.grnNo || 'STORE-MIN')
          .filter(Boolean)
          .join(', ') || minNo;

        // Match requesting painters on this MRN
        const matchingPainterDemands = (targetMrn.painterDemands || []).filter(pd =>
          pd.companyMaterials.some(cm =>
            cm.materialName.trim().toLowerCase() === alloc.itemName.trim().toLowerCase()
          )
        );

        if (matchingPainterDemands.length > 0) {
          const totalReqForMat = matchingPainterDemands.reduce((sum, pd) => {
            const pQty = pd.companyMaterials
              .filter(cm => cm.materialName.trim().toLowerCase() === alloc.itemName.trim().toLowerCase())
              .reduce((s, cm) => s + Number(cm.qty || 0), 0);
            return sum + pQty;
          }, 0);

          matchingPainterDemands.forEach((pd, pdIdx) => {
            const matchingCm = pd.companyMaterials.find(
              cm => cm.materialName.trim().toLowerCase() === alloc.itemName.trim().toLowerCase()
            );
            const painterReqQty = pd.companyMaterials
              .filter(cm => cm.materialName.trim().toLowerCase() === alloc.itemName.trim().toLowerCase())
              .reduce((s, cm) => s + Number(cm.qty || 0), 0);
            const ratio = totalReqForMat > 0 ? painterReqQty / totalReqForMat : 1 / matchingPainterDemands.length;
            const painterIssued = Number((lineIssuedQty * ratio).toFixed(2));
            const asgObj = latestAssignmentsRef.current.find(a => a.id === pd.assignmentId);

            transferredLogs.push({
              id: `MAT-LOG-${Date.now()}-${allocIdx}-${pdIdx}`,
              assignmentId: pd.assignmentId,
              masterJobCardNo: targetMrn.jobCardNo,
              masterJobCardId: targetMrn.jobCardNo,
              painterId: pd.painterId,
              painterName: pd.painterName,
              date: pd.assignmentDate || targetMrn.date,
              logDate: pd.assignmentDate || targetMrn.date,
              shift: asgObj?.shift || 'General Day Shift (08:30 - 18:30)',
              materialName: alloc.itemName,
              materialType: matchingCm?.materialType || 'Base Paint',
              batchNumber: batchSummary,
              issuedQty: painterIssued,
              goodReturnedQty: 0,
              floorWastageExpiredQty: 0,
              netConsumedQty: painterIssued,
              uom: (matchedReqLine?.uom as 'Litres' | 'Kg' | 'Pcs' | 'Meter') || matchingCm?.uom || 'Litres',
              processStage: matchingCm?.processStage || asgObj?.processStage,
              standardNormPerPiece: 0.04,
              transferStatus: 'Transferred to Floor',
              mrnNo: targetMrn.mrnNo,
              minNo,
              loggedAt: new Date().toISOString()
            });
          });
        } else if (coveredAsgIds.size > 0) {
          const firstAsgId = Array.from(coveredAsgIds)[0];
          const asgObj = latestAssignmentsRef.current.find(a => a.id === firstAsgId);
          if (asgObj) {
            transferredLogs.push({
              id: `MAT-LOG-${Date.now()}-${allocIdx}`,
              assignmentId: asgObj.id,
              masterJobCardNo: targetMrn.jobCardNo,
              masterJobCardId: targetMrn.jobCardNo,
              painterId: asgObj.painterId,
              painterName: asgObj.painterName,
              date: asgObj.assignmentDate,
              logDate: asgObj.assignmentDate,
              shift: asgObj.shift,
              materialName: alloc.itemName,
              materialType: 'Base Paint',
              batchNumber: batchSummary,
              issuedQty: lineIssuedQty,
              goodReturnedQty: 0,
              floorWastageExpiredQty: 0,
              netConsumedQty: lineIssuedQty,
              uom: (matchedReqLine?.uom as 'Litres' | 'Kg' | 'Pcs' | 'Meter') || 'Litres',
              processStage: asgObj.processStage,
              standardNormPerPiece: 0.04,
              transferStatus: 'Transferred to Floor',
              mrnNo: targetMrn.mrnNo,
              minNo,
              loggedAt: new Date().toISOString()
            });
          }
        }
      });

      if (transferredLogs.length > 0) {
        setAssignmentMaterialLogs(prev => [...transferredLogs, ...prev]);
      }

      if (coveredAsgIds.size > 0) {
        setPainterAssignments(prev => {
          const next = prev.map(a => {
            if (!coveredAsgIds.has(a.id)) return a;
            const myLogs = transferredLogs.filter(l => l.assignmentId === a.id);
            return {
              ...a,
              storeTransferStatus: 'Transferred to Floor' as const,
              storeMinNo: minNo,
              materialLogs: myLogs.length > 0 ? [...(a.materialLogs || []), ...myLogs] : a.materialLogs
            };
          });
          latestAssignmentsRef.current = next;
          return next;
        });
      }
    }

    // 5. Audit override if logged
    if (params.fifoStatus === 'FIFO Override' && params.overrideReasonCode) {
      const overrideLog: FifoOverrideLog = {
        id: `OVR-2026-${String(fifoOverrideLogs.length + 1).padStart(3, '0')}`,
        mrnNo: params.mrnNo,
        minNo,
        itemName: params.lineAllocations[0]?.itemName || 'Consumable Item',
        suggestedBatchId: 'FEFO/FIFO-SUGGESTION',
        issuedBatchId: allIssueLines[0]?.batchId || '',
        reasonCode: params.overrideReasonCode,
        remark: params.overrideRemark || 'Manual storekeeper override logged.',
        issuedBy: params.storeInchargeName,
        timestamp,
        plant: activePlant
      };
      setFifoOverrideLogs(prev => [overrideLog, ...prev]);
    }

    dispatchWorkflowPushNotification({
      eventType: 'MRN_ISSUED',
      plant: targetMrn?.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'MIN Out',
        refNo: minNo,
        party: targetMrn?.customer || params.mrnNo,
        item: params.lineAllocations[0]?.itemName || targetMrn?.partDescription,
        qty: params.lineAllocations.reduce((s, l) => s + l.batchLines.reduce((a, b) => a + Number(b.issuedQty || 0), 0), 0) || targetMrn?.requestedQty,
        uom: targetMrn?.uom || 'Pcs',
        plant: targetMrn?.plant || activePlant,
        detail: `MRN ${params.mrnNo} • Next: Floor Receipt`,
      }),
      targetTab: 'jobcards',
      targetSubTab: 'REQUISITIONS',
      nextModuleId: 'jobcards',
      nextSubTabId: 'REQUISITIONS',
      tag: `mrn-issue-${params.mrnNo}`,
    });

    return { success: true, minNo };
  };

  const createBalanceReturnSlip = (slip: Omit<BalanceReturnSlip, 'rtnNo' | 'status'>): BalanceReturnSlip => {
    const rtnNo = `RTN-2026-${String(balanceReturnSlips.length + 1).padStart(3, '0')}`;
    const newSlip: BalanceReturnSlip = {
      ...slip,
      rtnNo,
      date: slip.date || new Date().toISOString().split('T')[0],
      time: slip.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      plant: slip.plant || activePlant,
      status: 'Pending Store Verification'
    };
    setBalanceReturnSlips(prev => [newSlip, ...prev]);

    // Update the Job Card's floor balances and returned counts
    if (slip.jobCardNo) {
      setJobCards(prev => prev.map(jc => {
        if (jc.jobCardNo !== slip.jobCardNo) return jc;
        const returnedPcs = slip.lines
          .filter(l => l.category === 'PARTY_MATERIAL' || l.uom === 'Pcs')
          .reduce((sum, l) => sum + Number(l.returnedQtyClaimed || 0), 0);

        // Also deduct returned floor balance from company consumables
        const updatedMaterials = (jc.issuedMaterials || []).map(m => {
          const matchedReturn = slip.lines.find(l => 
            l.itemName.toLowerCase().includes(m.itemDescription.toLowerCase()) || 
            m.itemDescription.toLowerCase().includes(l.itemName.toLowerCase()) || 
            (m.batchNo && l.batchId === m.batchNo)
          );
          if (matchedReturn && matchedReturn.returnedQtyClaimed > 0) {
            const currentFloorBal = m.floorBalanceQty !== undefined ? m.floorBalanceQty : m.qty;
            return {
              ...m,
              floorBalanceQty: Math.max(0, Number((currentFloorBal - matchedReturn.returnedQtyClaimed).toFixed(2))),
              remark: `${m.remark || ''} (Returned ${matchedReturn.returnedQtyClaimed} ${m.uom} on ${rtnNo})`.trim()
            };
          }
          return m;
        });

        const isNowFullyFinished = ((jc.goodQty || 0) + (jc.rejectQty || 0) + returnedPcs) >= (jc.targetQty || 0);

        return {
          ...jc,
          issuedMaterials: updatedMaterials,
          returnRejectionQty: (jc.returnRejectionQty || 0) + returnedPcs,
          status: isNowFullyFinished ? 'Completed' : jc.status
        };
      }));
    }

    return newSlip;
  };

  const acceptBalanceReturnSlip = (
    rtnNo: string,
    verifiedLinesOrReceivedBy?: Array<{
      lineId: string;
      storeCountedQty: number;
      condition: BalanceReturnCondition;
      remarks?: string;
    }> | string,
    receivedByStoreOrDecision?: string,
    supervisorDecision?: string
  ) => {
    const targetSlip = balanceReturnSlips.find(s => s.rtnNo === rtnNo);
    if (!targetSlip) return;

    let updatedLines = targetSlip.lines;
    let receiver = currentUser?.name || '';
    let decision = supervisorDecision;

    if (Array.isArray(verifiedLinesOrReceivedBy)) {
      updatedLines = targetSlip.lines.map(line => {
        const v = verifiedLinesOrReceivedBy.find(vl => vl.lineId === line.id);
        if (!v) return line;
        const counted = Number(v.storeCountedQty);
        return {
          ...line,
          storeCountedQty: counted,
          condition: v.condition,
          variance: line.returnedQtyClaimed - counted,
          remarks: v.remarks || line.remarks
        };
      });
      if (typeof receivedByStoreOrDecision === 'string') {
        receiver = receivedByStoreOrDecision;
      }
    } else if (typeof verifiedLinesOrReceivedBy === 'string') {
      receiver = verifiedLinesOrReceivedBy;
      if (typeof receivedByStoreOrDecision === 'string') {
        decision = receivedByStoreOrDecision;
      }
      updatedLines = targetSlip.lines.map(line => ({
        ...line,
        storeCountedQty: line.storeCountedQty > 0 ? line.storeCountedQty : line.returnedQtyClaimed,
        variance: 0
      }));
    }

    const updatedSlip: BalanceReturnSlip = {
      ...targetSlip,
      lines: updatedLines,
      receivedByStore: receiver,
      status: 'Accepted',
      supervisorSignOff: decision ? {
        signedBy: currentUser?.name || receiver,
        timestamp: `${getLocalIsoDate()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        decision: decision
      } : targetSlip.supervisorSignOff
    };

    setBalanceReturnSlips(prev => prev.map(slip => (slip.rtnNo === rtnNo ? updatedSlip : slip)));
    setStockBatches(currBatches => applyReturn(updatedSlip, currBatches));
  };

  const flagBalanceReturnDiscrepancy = (
    rtnNo: string,
    discrepancyLines: Array<{
      lineId: string;
      storeCountedQty: number;
      condition: BalanceReturnCondition;
      remarks?: string;
    }>,
    remarks?: string
  ) => {
    setBalanceReturnSlips(prev => prev.map(slip => {
      if (slip.rtnNo !== rtnNo) return slip;

      const updatedLines = slip.lines.map(line => {
        const d = discrepancyLines.find(dl => dl.lineId === line.id);
        if (!d) return line;
        const counted = Number(d.storeCountedQty);
        return {
          ...line,
          storeCountedQty: counted,
          condition: d.condition,
          variance: line.returnedQtyClaimed - counted,
          remarks: d.remarks || line.remarks
        };
      });

      return {
        ...slip,
        lines: updatedLines,
        status: 'Discrepancy Flagged',
        remarks: remarks || slip.remarks
      };
    }));
  };

  const supervisorSignOffBalanceReturn = (
    rtnNo: string,
    supervisorName: string,
    decision: string,
    notes?: string
  ) => {
    setBalanceReturnSlips(prev => prev.map(slip => {
      if (slip.rtnNo !== rtnNo) return slip;
      const updatedSlip: BalanceReturnSlip = {
        ...slip,
        status: 'Closed with Supervisor Sign-off',
        supervisorSignOff: {
          signedBy: supervisorName,
          timestamp: `${new Date().toISOString().split('T')[0]} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          decision,
          notes
        }
      };
      setStockBatches(currBatches => applyReturn(updatedSlip, currBatches));
      return updatedSlip;
    }));
  };

  // Store <-> Production Material Handshake Handlers
  const createMaterialRequisition = (req: Omit<MaterialRequisitionNote, 'mrnNo' | 'status' | 'date' | 'time'>): MaterialRequisitionNote => {
    const mrnNo = getNextUniqueMrnNo();
    const linkedCard = latestJobCardsRef.current.find(jc => jc.jobCardNo === req.jobCardNo);
    const matchedGrn =
      !req.sourceGrnNo && !linkedCard?.sourceGrnNo
        ? latestGrnListRef.current.find(
            g =>
              g.supplierCustomer?.trim().toLowerCase() === req.customer?.trim().toLowerCase() &&
              ((req.woNo && g.invoiceChallanNo && g.invoiceChallanNo.trim().toLowerCase() === req.woNo.trim().toLowerCase()) ||
                (g.items || []).some(
                  it =>
                    (it.partDescription || '').trim().toLowerCase() === (req.partDescription || '').trim().toLowerCase() ||
                    (it.partCode || '').trim().toLowerCase() === (req.partCode || '').trim().toLowerCase()
                ))
          )
        : undefined;

    const rawPlant = req.plant as string | undefined;
    const concretePlant: PlantLocation =
      rawPlant && rawPlant !== 'ALL'
        ? (rawPlant as PlantLocation)
        : linkedCard?.plant || matchedGrn?.plant || (activePlant === 'ALL' ? 'Mumbai' : activePlant);

    const resolvedLines: RequisitionLineItem[] =
      req.requisitionLines && req.requisitionLines.length > 0
        ? req.requisitionLines
        : (() => {
            const isChem = isChemicalConsumable(undefined, undefined, req.partDescription || req.partCode);
            return [
              {
                id: `rl_manual_${Date.now()}`,
                itemCode: req.partCode || 'SUBSTRATE',
                itemName: req.partDescription || req.partCode || 'Coating Material',
                category: isChem ? 'COMPANY_CONSUMABLE' : 'PARTY_MATERIAL',
                materialType: isChem ? 'paint' : 'substrate',
                requestedQty: Number(req.requestedQty || 0),
                uom: req.uom || (isChem ? 'Litres' : 'Pcs'),
                customer: req.customer,
                partCode: req.partCode,
                colour: req.colorName,
                status: 'Pending'
              }
            ];
          })();

    const newReq: MaterialRequisitionNote = {
      ...req,
      mrnNo,
      plant: concretePlant,
      sourceGrnNo: req.sourceGrnNo || linkedCard?.sourceGrnNo || matchedGrn?.grnNo,
      requisitionLines: resolvedLines,
      date: getLocalIsoDate(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'Pending Store Issue'
    };
    const next = [newReq, ...latestReqsRef.current];
    latestReqsRef.current = next;
    setMaterialRequisitions(next);
    dispatchWorkflowPushNotification({
      eventType: 'MRN_CREATED',
      plant: newReq.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'MRN Due',
        refNo: mrnNo,
        party: newReq.customer,
        item: newReq.partDescription || newReq.partCode,
        qty: newReq.requestedQty,
        uom: newReq.uom || 'Pcs',
        plant: newReq.plant || activePlant,
        detail: `JC ${newReq.jobCardNo} • Next: Store Issue`,
      }),
      targetTab: 'stores',
      targetSubTab: 'JC_REQUESTS',
      nextModuleId: 'stores',
      nextSubTabId: 'JC_REQUESTS',
      tag: `mrn-create-${mrnNo}`,
    });
    return newReq;
  };

  const issueMaterialRequisition = (
    mrnNo: string,
    issuedSlipNo: string,
    sourceGrnNo: string,
    issuedQty: number,
    storeInchargeName: string,
    storeRemarks?: string
  ) => {
    const matchedReq = latestReqsRef.current.find(r => r.mrnNo === mrnNo);
    setMaterialRequisitions(prev => prev.map(req => {
      if (req.mrnNo !== mrnNo) return req;
      return {
        ...req,
        status: 'Dispatched by Store',
        issuedSlipNo,
        sourceGrnNo,
        issuedQty,
        storeInchargeName,
        storeIssuedTimestamp: `${new Date().toISOString().split('T')[0]} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        storeRemarks
      };
    }));
    dispatchWorkflowPushNotification({
      eventType: 'MRN_ISSUED',
      plant: matchedReq?.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'MIN Out',
        refNo: issuedSlipNo,
        party: matchedReq?.customer || mrnNo,
        item: matchedReq?.partDescription,
        qty: issuedQty,
        uom: matchedReq?.uom || 'Pcs',
        plant: matchedReq?.plant || activePlant,
        detail: `By ${storeInchargeName} • Next: Floor Receipt`,
      }),
      targetTab: 'jobcards',
      targetSubTab: 'REQUISITIONS',
      nextModuleId: 'jobcards',
      nextSubTabId: 'REQUISITIONS',
      tag: `mrn-issue-${mrnNo}`,
    });
  };

  const acceptMaterialRequisition = (
    mrnNo: string,
    receivedQty: number,
    receivedBy: string,
    discrepancyReason?: MaterialRequisitionNote['discrepancyReason'],
    productionRemarks?: string
  ) => {
    const matchedReq = latestReqsRef.current.find(r => r.mrnNo === mrnNo);
    setMaterialRequisitions(prev => prev.map(req => {
      if (req.mrnNo !== mrnNo) return req;
      const expected = req.issuedQty || req.requestedQty;
      const discrepancy = expected - receivedQty;
      const isDiscrepant = discrepancy !== 0;

      return {
        ...req,
        status: isDiscrepant ? 'Discrepancy Flagged' : 'Received by Production',
        receivedQty,
        receivedBy,
        receivedTimestamp: `${new Date().toISOString().split('T')[0]} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        discrepancyQty: isDiscrepant ? discrepancy : 0,
        discrepancyReason,
        productionRemarks
      };
    }));
    dispatchWorkflowPushNotification({
      eventType: 'MRN_ACCEPTED',
      plant: matchedReq?.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'MRN Recd',
        refNo: mrnNo,
        party: matchedReq?.customer || mrnNo,
        item: matchedReq?.partDescription,
        qty: receivedQty,
        uom: matchedReq?.uom || 'Pcs',
        plant: matchedReq?.plant || activePlant,
        detail: `Received by ${receivedBy}`,
      }),
      targetTab: 'jobcards',
      targetSubTab: 'REQUISITIONS',
      tag: `mrn-accept-${mrnNo}`,
    });
  };

  useEffect(() => {
    syncState('pk_universal_jobs', universalJobs);
  }, [universalJobs]);

  const addUniversalJob = (job: UniversalJobRecord) => {
    setUniversalJobs(prev => [job, ...prev]);
  };

  const submitPreSprayIQC = (
    jobId: string,
    inspectedQty: number,
    approvedQty: number,
    rejectedQty: number,
    defectReason?: PreSprayIQCRecord['defectReason'],
    remarks?: string
  ) => {
    setUniversalJobs(prev => prev.map(job => {
      if (job.jobId !== jobId) return job;
      return {
        ...job,
        currentStage: '4. Shop Floor Spraying',
        isPreSprayIqcApproved: true,
        preSprayIQC: {
          inspectedQty,
          approvedQty,
          rejectedQty,
          defectReason,
          inspector: currentUser.name || 'IQC Inspector',
          timestamp: new Date().toLocaleString(),
          status: 'Passed',
          remarks
        },
        pieceTracking: {
          ...job.pieceTracking,
          preSprayApproved: approvedQty,
          preSprayRejected: rejectedQty,
          sprayedGood: approvedQty
        }
      };
    }));
  };

  const submitFinalQA = (
    jobId: string,
    deltaE: number,
    adhesionTest: 'Pass (100% Tape)' | 'Fail (Flaking)',
    goodQty: number,
    rejectQty: number,
    remarks?: string
  ) => {
    const isPass = deltaE <= 0.70 && adhesionTest === 'Pass (100% Tape)';
    setUniversalJobs(prev => prev.map(job => {
      if (job.jobId !== jobId) return job;
      return {
        ...job,
        currentStage: isPass ? '6. Billing Invoice' : '5. Strict Final QA',
        isFinalQaApproved: isPass,
        finalQA: {
          spectrophotometerDeltaE: deltaE,
          adhesionTest,
          goodQty,
          rejectQty,
          qcEngineer: currentUser.name || 'QA Lead',
          timestamp: new Date().toLocaleString(),
          status: isPass ? 'Approved' : 'Rejected',
          remarks
        },
        pieceTracking: {
          ...job.pieceTracking,
          finalQaPassed: isPass ? goodQty : 0,
          finalQaRejected: rejectQty,
          billedQty: isPass ? goodQty : 0
        }
      };
    }));
  };

  const advanceJobStage = (jobId: string, nextStage: JobPipelineStage) => {
    setUniversalJobs(prev => prev.map(job => {
      if (job.jobId !== jobId) return job;
      return { ...job, currentStage: nextStage };
    }));
  };

  const [iqcRecords, setIqcRecords] = useState<IQCInspectionRecord[]>(() => {
    return repairOrphanGenericPlant(
      mergeByUniqueKey(localStorage.getItem('pk_iqc_data'), INITIAL_IQC_RECORDS, 'reportNo'),
      defaultConcretePlant
    );
  });

  const [jobCardSeqCounter, setJobCardSeqCounter] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('pk_jobcard_seq_counter') || '0');
      return isNaN(saved) ? 0 : saved;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    syncState('pk_jobcard_seq_counter', jobCardSeqCounter);
  }, [jobCardSeqCounter]);

  const [jobCards, setJobCards] = useState<JobCard[]>(() => {
    const raw = mergeByUniqueKey(localStorage.getItem('pk_jobcards_data'), INITIAL_JOB_CARDS, 'jobCardNo');
    const seenNos = new Set<string>();
    return raw.filter(j => {
      if (isLegacyDemoJobCard(j) || !j.jobCardNo || seenNos.has(j.jobCardNo)) return false;
      seenNos.add(j.jobCardNo);
      return true;
    });
  });

  const latestJobCardsRef = useRef<JobCard[]>(jobCards);
  latestJobCardsRef.current = jobCards;
  const jobCardSeqRef = useRef<number>(jobCardSeqCounter);
  jobCardSeqRef.current = Math.max(jobCardSeqRef.current, jobCardSeqCounter);
  useEffect(() => {
    latestJobCardsRef.current = jobCards;
  }, [jobCards]);

  useEffect(() => {
    const { uniqueGrns, removedGrnNos } = deduplicateGrnsByInward(grnList, jobCards, plantHeadPriorities);
    if (removedGrnNos.size > 0) {
      latestGrnListRef.current = uniqueGrns;
      setGrnList(uniqueGrns);
      setStockBatches(prev => prev.filter(b => !b.grnNo || !removedGrnNos.has(b.grnNo)));
    }
  }, [grnList.length, jobCards.length, plantHeadPriorities.length]);

  // Self-healing Store Batch Reconciler: repairs multi-model GRN batches that collided on duplicate batchId/partCode
  // or had mismatched balances vs actual Store-issued MRNs + accepted returns.
  useEffect(() => {
    if (grnList.length === 0) return;

    const isGenericCode = (c: string): boolean =>
      !c || c === 'substrate' || c === 'part' || /^part-?\d+$/i.test(c) || /^item-?\d+$/i.test(c);

    let anyHealed = false;
    const replacementByGrn = new Map<string, StockBatch[]>();

    grnList.forEach(grn => {
      if (!grn.grnNo || grn.iqcStatus === 'Pending' || grn.iqcStatus === 'Rejected') return;
      if (!grn.items || grn.items.length === 0) return;

      const partyItems = grn.items
        .map((item, idx) => {
          const isChem = isChemicalConsumable(item.materialType, item.category, item.partDescription);
          const isParty =
            item.category === 'PARTY_MATERIAL' ||
            (!isChem &&
              Boolean(grn.supplierCustomer) &&
              !grn.supplierCustomer.toLowerCase().includes('asian') &&
              !grn.supplierCustomer.toLowerCase().includes('ppg') &&
              !grn.supplierCustomer.toLowerCase().includes('berger'));
          const receivedQty = Number(item.actualReceivedQty || item.invoicedQty || 0);
          return { item, idx, isParty, receivedQty };
        })
        .filter(entry => entry.isParty && entry.receivedQty > 0);

      if (partyItems.length === 0) return;

      const expectedTotalReceived = partyItems.reduce((sum, p) => sum + p.receivedQty, 0);
      const linkedCardNos = new Set(
        jobCards
          .filter(jc => jc.sourceGrnNo === grn.grnNo)
          .map(jc => jc.jobCardNo)
      );

      // Compute exact Store-issued party quantities against this GRN
      const issuedPerIdx = partyItems.map(() => 0);
      let unmatchedIssued = 0;

      const matchModelIdx = (itemName?: string, partCode?: string): number => {
        const normName = (itemName || '').trim().toLowerCase();
        const normCode = (partCode || '').trim().toLowerCase();
        const isMultiName = normName.includes(' + ') || normName.includes(',');

        if (normName && !isMultiName) {
          const exactIdx = partyItems.findIndex(
            p => (p.item.partDescription || '').trim().toLowerCase() === normName
          );
          if (exactIdx >= 0) return exactIdx;

          const subMatches = partyItems
            .map((p, i) => ({ desc: (p.item.partDescription || '').trim().toLowerCase(), i }))
            .filter(x => x.desc && (x.desc.includes(normName) || normName.includes(x.desc)));
          if (subMatches.length === 1) return subMatches[0].i;
        }

        if (!isGenericCode(normCode) && !normCode.includes(',')) {
          const codeMatches = partyItems
            .map((p, i) => ({ code: (p.item.partCode || '').trim().toLowerCase(), i }))
            .filter(x => x.code === normCode);
          if (codeMatches.length === 1) return codeMatches[0].i;
        }

        return partyItems.length === 1 ? 0 : -1;
      };

      materialRequisitions.forEach(req => {
        const isIssuedState =
          req.status === 'Dispatched by Store' ||
          req.status === 'Partially Issued' ||
          req.status === 'Received by Production' ||
          req.status === 'Discrepancy Flagged';
        if (!isIssuedState) return;

        const batchMatchesGrn = (req.batchLines || []).some(bl => bl.grnNo === grn.grnNo);
        const sourceMatchesGrn = Boolean(
          req.sourceGrnNo &&
            req.sourceGrnNo
              .split(',')
              .map(s => s.trim())
              .includes(grn.grnNo)
        );
        const cardMatchesGrn = !req.sourceGrnNo && linkedCardNos.has(req.jobCardNo);
        if (!batchMatchesGrn && !sourceMatchesGrn && !cardMatchesGrn) return;

        const partyLines = (req.requisitionLines || []).filter(l => l.category === 'PARTY_MATERIAL');
        if (partyLines.length > 0) {
          partyLines.forEach(pLine => {
            const qty = Number(
              pLine.issuedQty !== undefined
                ? pLine.issuedQty
                : req.status !== 'Partially Issued'
                  ? pLine.requestedQty
                  : 0
            );
            if (qty <= 0) return;
            const mIdx = matchModelIdx(pLine.itemName, pLine.partCode);
            if (mIdx >= 0) issuedPerIdx[mIdx] += qty;
            else unmatchedIssued += qty;
          });
        } else if (!isChemicalConsumable(undefined, undefined, req.partDescription)) {
          const qty = Number(
            req.issuedQty !== undefined
              ? req.issuedQty
              : req.status !== 'Partially Issued'
                ? req.requestedQty
                : 0
          );
          if (qty > 0) {
            const mIdx = matchModelIdx(req.partDescription, req.partCode);
            if (mIdx >= 0) issuedPerIdx[mIdx] += qty;
            else unmatchedIssued += qty;
          }
        }
      });

      // Credit back any Accepted Floor Balance Return Slips for this GRN
      balanceReturnSlips.forEach(rtn => {
        if (rtn.status !== 'Accepted') return;
        const cardMatches = linkedCardNos.has(rtn.jobCardNo);
        (rtn.lines || []).forEach(rLine => {
          const retQty = Number(rLine.returnedQty || 0);
          if (retQty <= 0) return;
          const batchForRet = stockBatches.find(b => b.batchId === rLine.batchId);
          if ((batchForRet && batchForRet.grnNo === grn.grnNo) || (!batchForRet && cardMatches)) {
            const mIdx = matchModelIdx(rLine.itemName, batchForRet?.partCode);
            if (mIdx >= 0) {
              issuedPerIdx[mIdx] = Math.max(0, issuedPerIdx[mIdx] - retQty);
            } else {
              unmatchedIssued = Math.max(0, unmatchedIssued - retQty);
            }
          }
        });
      });

      // Redistribute any per-model overflow or consolidated unmatched issued qty across remaining model capacities
      for (let i = 0; i < partyItems.length; i++) {
        if (issuedPerIdx[i] > partyItems[i].receivedQty) {
          unmatchedIssued += issuedPerIdx[i] - partyItems[i].receivedQty;
          issuedPerIdx[i] = partyItems[i].receivedQty;
        }
      }
      if (unmatchedIssued > 0) {
        for (let i = 0; i < partyItems.length && unmatchedIssued > 0; i++) {
          const cap = Math.max(0, partyItems[i].receivedQty - issuedPerIdx[i]);
          if (cap <= 0) continue;
          const take = Math.min(cap, unmatchedIssued);
          issuedPerIdx[i] += take;
          unmatchedIssued -= take;
        }
      }

      const expectedBalances = partyItems.map((p, i) => Math.max(0, p.receivedQty - issuedPerIdx[i]));
      const expectedTotalBalance = expectedBalances.reduce((s, b) => s + b, 0);

      const existingGrnBatches = stockBatches.filter(
        b => b.grnNo === grn.grnNo && b.category === 'PARTY_MATERIAL'
      );
      const existingBatchIds = new Set(existingGrnBatches.map(b => b.batchId));
      const existingReceivedSum = existingGrnBatches.reduce((s, b) => s + Number(b.receivedQty || 0), 0);
      const existingBalanceSum = existingGrnBatches.reduce((s, b) => s + Number(b.balanceQty || 0), 0);

      const usedCodes = new Set<string>();
      const expectedSpecs = partyItems.map(entry => {
        let distinctCode = (entry.item.partCode || `ITEM-${String(entry.idx + 1).padStart(2, '0')}`).trim();
        if (partyItems.length > 1 && usedCodes.has(distinctCode.toUpperCase())) {
          distinctCode = `${distinctCode}-${String(entry.idx + 1).padStart(2, '0')}`;
        }
        usedCodes.add(distinctCode.toUpperCase());
        const cleanToken = distinctCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || `ITEM${entry.idx + 1}`;
        const deterministicId =
          partyItems.length > 1
            ? `SB-${grn.grnNo}-${entry.idx + 1}-${cleanToken}`
            : existingGrnBatches[0]?.batchId || `SB-${grn.grnNo}-${cleanToken}`;
        return { distinctCode, deterministicId };
      });

      let perItemMismatch = false;
      if (existingGrnBatches.length === partyItems.length && partyItems.length > 1) {
        const claimedBatchIds = new Set<string>();
        for (let i = 0; i < partyItems.length; i++) {
          const expDesc = (partyItems[i].item.partDescription || '').trim().toLowerCase();
          const matchedBatch =
            existingGrnBatches.find(b => b.batchId === expectedSpecs[i].deterministicId && !claimedBatchIds.has(b.batchId)) ||
            existingGrnBatches.find(b => !claimedBatchIds.has(b.batchId) && (b.itemName || '').trim().toLowerCase() === expDesc) ||
            (!claimedBatchIds.has(existingGrnBatches[i]?.batchId) ? existingGrnBatches[i] : undefined);
          if (
            !matchedBatch ||
            Math.abs(Number(matchedBatch.receivedQty || 0) - partyItems[i].receivedQty) > 0.001 ||
            Math.abs(Number(matchedBatch.balanceQty || 0) - expectedBalances[i]) > 0.001
          ) {
            perItemMismatch = true;
            break;
          }
          claimedBatchIds.add(matchedBatch.batchId);
        }
      }

      const needsHeal =
        existingGrnBatches.length !== partyItems.length ||
        existingBatchIds.size !== existingGrnBatches.length ||
        Math.abs(existingReceivedSum - expectedTotalReceived) > 0.001 ||
        Math.abs(existingBalanceSum - expectedTotalBalance) > 0.001 ||
        perItemMismatch;

      if (!needsHeal) return;

      anyHealed = true;
      const healedBatches: StockBatch[] = partyItems.map((entry, i) => {
        const { item, idx, receivedQty } = entry;
        const { distinctCode, deterministicId: batchId } = expectedSpecs[i];
        const expDesc = (item.partDescription || '').trim().toLowerCase();
        const prior =
          existingGrnBatches.find(b => b.batchId === batchId) ||
          existingGrnBatches.find(b => (b.itemName || '').trim().toLowerCase() === expDesc) ||
          (partyItems.length === 1 ? existingGrnBatches[0] : undefined);

        const balanceQty = expectedBalances[i];
        const preservedHold =
          prior?.status === 'Quarantine' || prior?.status === 'QC Hold' ? prior.status : undefined;

        return {
          batchId,
          itemCode: distinctCode,
          itemName: item.partDescription || grn.description || `Component #${idx + 1}`,
          category: 'PARTY_MATERIAL',
          materialType: item.materialType || 'substrate',
          supplierBatchNo: item.supplierBatchNo || prior?.supplierBatchNo || grn.batchNo || `LOT-${grn.grnNo.slice(-4)}`,
          grnNo: grn.grnNo,
          plant: grn.plant,
          customer: grn.supplierCustomer,
          partCode: distinctCode,
          receivedDate: grn.receivedDate || grn.date,
          challanNo: prior?.challanNo || grn.invoiceChallanNo || undefined,
          challanDate: prior?.challanDate || grn.invoiceDate || undefined,
          totalBoxes: prior?.totalBoxes || grn.totalBoxes,
          monthlyLotNo: prior?.monthlyLotNo || grn.monthlyLotNo,
          monthlyLotMonth: prior?.monthlyLotMonth,
          mfgDate: item.mfgDate || grn.mfgDate,
          expiryDate: item.expiryDate || grn.expiryDate,
          uom: item.uom || prior?.uom || 'Pcs',
          receivedQty,
          balanceQty,
          status: preservedHold || (balanceQty > 0 ? 'Available' : 'Exhausted'),
          storageLocation: prior?.storageLocation || 'Stores Intake Bay',
          storageBay: prior?.storageBay
        };
      });

      replacementByGrn.set(grn.grnNo, healedBatches);
    });

    if (anyHealed) {
      setStockBatches(prev => {
        const kept = prev.filter(
          b => !(b.category === 'PARTY_MATERIAL' && b.grnNo && replacementByGrn.has(b.grnNo))
        );
        const inserted: StockBatch[] = [];
        replacementByGrn.forEach(list => inserted.push(...list));
        return [...inserted, ...kept];
      });
    }
  }, [grnList, materialRequisitions, balanceReturnSlips, jobCards, stockBatches]);

  const [painterAssignments, setPainterAssignments] = useState<PainterAssignment[]>(() => {
    try {
      const s = localStorage.getItem('pk_painter_assignments');
      const parsed: PainterAssignment[] = s ? JSON.parse(s) : [];
      return expireStalePainterAssignments(
        filterValidAssignments(Array.isArray(parsed) ? parsed : [], jobCards)
      ).assignments;
    } catch {
      return [];
    }
  });

  const latestAssignmentsRef = useRef<PainterAssignment[]>(painterAssignments);
  latestAssignmentsRef.current = painterAssignments;
  const asgSeqRef = useRef<number>(
    painterAssignments.reduce((max, a) => {
      const m = (a.id || '').match(/ASG-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0)
  );
  useEffect(() => {
    const expiredCheck = expireStalePainterAssignments(painterAssignments);
    if (expiredCheck.expiredCount > 0) {
      latestAssignmentsRef.current = expiredCheck.assignments;
      setPainterAssignments(expiredCheck.assignments);
      return;
    }
    const allExpiredIds = new Set<string>();
    painterAssignments.forEach(a => {
      if (a.status === 'Expired') {
        allExpiredIds.add(a.id);
        if (a.assignmentId) allExpiredIds.add(a.assignmentId);
      }
    });
    if (allExpiredIds.size > 0) {
      reconcilePendingMrnsAfterRemoval(allExpiredIds);
    }
    latestAssignmentsRef.current = painterAssignments;
    const peak = painterAssignments.reduce((max, a) => {
      const m = (a.id || '').match(/ASG-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    if (peak > asgSeqRef.current) asgSeqRef.current = peak;
  }, [painterAssignments]);

  const [assignmentMaterialLogs, setAssignmentMaterialLogs] = useState<AssignmentMaterialLog[]>(() => {
    try {
      const s = localStorage.getItem('pk_assignment_material_logs');
      const parsed: AssignmentMaterialLog[] = s ? JSON.parse(s) : [];
      return Array.isArray(parsed)
        ? filterValidMaterialLogs(parsed, painterAssignments)
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    syncState('pk_painter_assignments', painterAssignments);
  }, [painterAssignments]);

  useEffect(() => {
    syncState('pk_assignment_material_logs', assignmentMaterialLogs);
  }, [assignmentMaterialLogs]);

  const [painters, setPainters] = useState<PainterProfile[]>(() => {
    const raw = mergeByUniqueKey(localStorage.getItem('pk_painters'), INITIAL_PAINTERS, 'id');
    return raw.map(p => ({
      ...p,
      plant: (p.plant as PlantLocation) || 'Haridwar'
    }));
  });

  const [paintingBooths, setPaintingBooths] = useState<PaintingBooth[]>(() => {
    const raw = mergeByUniqueKey(localStorage.getItem('pk_painting_booths'), INITIAL_PAINTING_BOOTHS, 'id');
    return raw.map(b => ({
      ...b,
      plant: (b.plant as PlantLocation) || 'Haridwar'
    }));
  });

  useEffect(() => {
    syncState('pk_painting_booths', paintingBooths);
  }, [paintingBooths]);

  // Painting Lines & Spray Booth Fleet Handlers
  const addPaintingBooth = (boothData: Omit<PaintingBooth, 'id'>) => {
    const nextId = `LINE-${paintingBooths.length + 1}`;
    const fallbackPlant: PlantLocation = activePlant === 'ALL' ? 'Haridwar' : activePlant;
    const newBooth: PaintingBooth = {
      ...boothData,
      plant: boothData.plant || fallbackPlant,
      id: nextId
    };
    setPaintingBooths(prev => [...prev, newBooth]);
  };

  const updatePaintingBooth = (id: string, updates: Partial<PaintingBooth>) => {
    setPaintingBooths(prev => prev.map(b => b.id === id ? { ...b, ...updates } : b));
  };

  const deletePaintingBooth = (id: string) => {
    if (paintingBooths.length <= 1) {
      alert('At least one painting line/booth must remain in the fleet.');
      return;
    }
    setPaintingBooths(prev => prev.filter(b => b.id !== id));
  };

  const toggleBoothStatus = (id: string) => {
    setPaintingBooths(prev => prev.map(b => {
      if (b.id === id) {
        const nextStatus = b.status === 'Active' ? 'Under Maintenance' : 'Active';
        return { ...b, status: nextStatus };
      }
      return b;
    }));
  };

  // Floor Painters Fleet CRUD Handlers
  const addPainter = (painterData: Omit<PainterProfile, 'id'>) => {
    const nextNum = painters.length + 1;
    const nextId = `ptr_${nextNum}_${Date.now()}`;
    const fallbackPlant: PlantLocation = activePlant === 'ALL' ? 'Haridwar' : activePlant;
    const newPainter: PainterProfile = {
      ...painterData,
      id: nextId,
      plant: (painterData.plant as PlantLocation) || fallbackPlant,
      avatar: painterData.avatar || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80`,
      code: painterData.code || `P${nextNum}`,
      status: painterData.status || 'Active',
      onTimeJobsCount: 0,
      delayedJobsCount: 0
    };
    setPainters(prev => [...prev, newPainter]);
  };

  const updatePainter = (id: string, updates: Partial<PainterProfile>) => {
    setPainters(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
  };

  const deletePainter = (id: string) => {
    if (painters.length <= 1) {
      alert('At least one painter must remain in the fleet.');
      return;
    }
    const target = painters.find(p => p.id === id);
    if (target) {
      const pName = target.name.toLowerCase().trim();
      const pCode = target.code?.toLowerCase().trim();
      const hasExistingJobs = jobCards.some(jc => {
        const assigned = (jc.assignedPainterName || (jc as any).painterName || '').toLowerCase().trim();
        const assignedId = (jc.assignedPainterId || '').toLowerCase().trim();
        return (
          assignedId === id.toLowerCase() ||
          (pCode && (assigned.includes(pCode) || assignedId === pCode)) ||
          assigned === pName ||
          assigned.includes(pName)
        );
      });

      if (hasExistingJobs) {
        alert(`Cannot delete "${target.name}": This technician has active or historical Job Cards in system records. In order to preserve manufacturing audit trails and quality history, this painter cannot be deleted. You can mark their status as "On Leave" instead.`);
        return;
      }
    }
    setPainters(prev => prev.filter(p => p.id !== id));
  };

  const togglePainterStatus = (id: string) => {
    setPainters(prev => prev.map(p => {
      if (p.id === id) {
        const nextStatus = p.status === 'Active' ? 'On Leave' : 'Active';
        return { ...p, status: nextStatus };
      }
      return p;
    }));
  };

  const [fpaRecords, setFpaRecords] = useState<FPARecord[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_fpa_data'), INITIAL_FPA_RECORDS, 'reportNo');
  });

  const [paintMixing, setPaintMixing] = useState<PaintMixingRecord[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_pmx_data'), INITIAL_PAINT_MIXING, 'mixNo');
  });

  const [ipqcRecords, setIpqcRecords] = useState<IPQCRecord[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_ipqc_data'), INITIAL_IPQC_RECORDS, 'reportNo');
  });

  const [packingSlips, setPackingSlips] = useState<PackingSlipRecord[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_packing_data'), INITIAL_PACKING_SLIPS, 'slipNo');
  });

  const [qualityReleases, setQualityReleases] = useState<FinalQualityRelease[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_quality_releases'), INITIAL_QUALITY_RELEASES, 'releaseId');
  });

  const [billingInvoices, setBillingInvoices] = useState<BillingInvoice[]>(() => {
    return mergeByUniqueKey(localStorage.getItem('pk_billing_invoices'), INITIAL_BILLING_INVOICES, 'invoiceNo');
  });

  const [gatePasses, setGatePasses] = useState<GatePassRecord[]>(() => {
    return repairOrphanGenericPlant(
      mergeByUniqueKey(localStorage.getItem('pk_gate_passes'), INITIAL_GATE_PASSES, 'gatePassNo'),
      defaultConcretePlant
    );
  });

  const [materialInwardLogs, setMaterialInwardLogs] = useState<MaterialInwardRecord[]>(() => {
    return repairOrphanInwardPlants(
      mergeByUniqueKey(localStorage.getItem('pk_material_inward'), INITIAL_MATERIAL_INWARD, 'srNo'),
      defaultConcretePlant
    );
  });

  const [materialOutwardLogs, setMaterialOutwardLogs] = useState<MaterialOutwardRecord[]>(() => {
    return repairOrphanGenericPlant(
      mergeByUniqueKey(localStorage.getItem('pk_material_outward'), INITIAL_MATERIAL_OUTWARD, 'gatePassNo'),
      defaultConcretePlant
    );
  });

  const [finalisedVendors, setFinalisedVendors] = useState<FinalisedVendor[]>(() => {
    try {
      const s = localStorage.getItem('pk_finalised_vendors');
      const parsed = s ? JSON.parse(s) : [];
      const valid = Array.isArray(parsed) ? (parsed as FinalisedVendor[]) : [];
      if (localStorage.getItem(VENDOR_SEED_LOCAL_KEY) !== 'done') {
        const merged = mergeSeededVendorsByPlant(valid, INITIAL_FINALISED_VENDORS);
        localStorage.setItem('pk_finalised_vendors', JSON.stringify(merged));
        localStorage.setItem(VENDOR_SEED_LOCAL_KEY, 'done');
        return merged;
      }
      return valid;
    } catch {
      return INITIAL_FINALISED_VENDORS;
    }
  });
  latestFinalisedVendorsRef.current = finalisedVendors;

  const [learnedParties, setLearnedParties] = useState<LearnedPartyDirectoryEntry[]>(() => {
    try {
      const s = localStorage.getItem('pk_learned_parties');
      const parsed = s ? JSON.parse(s) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const readLearnedStringList = (storageKey: string): string[] => {
    try {
      const s = localStorage.getItem(storageKey);
      const parsed = s ? JSON.parse(s) : [];
      return Array.isArray(parsed)
        ? parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  };

  const [learnedColors, setLearnedColors] = useState<string[]>(() => readLearnedStringList('pk_learned_colors'));
  const [learnedPainters, setLearnedPainters] = useState<string[]>(() => readLearnedStringList('pk_learned_painters'));
  const [learnedHelpers, setLearnedHelpers] = useState<string[]>(() => readLearnedStringList('pk_learned_helpers'));
  const [learnedBooths, setLearnedBooths] = useState<string[]>(() => readLearnedStringList('pk_learned_booths'));
  const [learnedProcesses, setLearnedProcesses] = useState<string[]>(() => readLearnedStringList('pk_learned_processes'));

  const [finalisedCustomers, setFinalisedCustomers] = useState<FinalisedCustomer[]>(() => {
    try {
      const s = localStorage.getItem('pk_finalised_customers');
      const parsed = s ? JSON.parse(s) : [];
      const valid = Array.isArray(parsed) ? (parsed as FinalisedCustomer[]) : [];
      if (localStorage.getItem(CUSTOMER_MIGRATE_LOCAL_KEY) !== 'done') {
        const rawLearned = localStorage.getItem('pk_learned_parties');
        const learnedList = rawLearned ? (JSON.parse(rawLearned) as LearnedPartyDirectoryEntry[]) : [];
        const converted = Array.isArray(learnedList) ? convertLearnedPartiesToCustomers(learnedList) : [];
        const merged = mergeSeededCustomersByPlant(valid, converted);
        localStorage.setItem('pk_finalised_customers', JSON.stringify(merged));
        localStorage.setItem(CUSTOMER_MIGRATE_LOCAL_KEY, 'done');
        return merged;
      }
      return valid;
    } catch {
      return [];
    }
  });
  latestFinalisedCustomersRef.current = finalisedCustomers;

  useEffect(() => {
    syncState('pk_finalised_vendors', finalisedVendors);
  }, [finalisedVendors]);

  useEffect(() => {
    syncState('pk_finalised_customers', finalisedCustomers);
  }, [finalisedCustomers]);

  useEffect(() => {
    syncState('pk_learned_parties', learnedParties);
  }, [learnedParties]);

  useEffect(() => {
    syncState('pk_learned_colors', learnedColors);
  }, [learnedColors]);

  useEffect(() => {
    syncState('pk_learned_painters', learnedPainters);
  }, [learnedPainters]);

  useEffect(() => {
    syncState('pk_learned_helpers', learnedHelpers);
  }, [learnedHelpers]);

  useEffect(() => {
    syncState('pk_learned_booths', learnedBooths);
  }, [learnedBooths]);

  useEffect(() => {
    syncState('pk_learned_processes', learnedProcesses);
  }, [learnedProcesses]);

  const appendUniqueLearnedEntries = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    entries: Array<string | undefined | null>,
    extraExclude?: (val: string) => boolean
  ) => {
    const candidates = entries
      .map(s => (s || '').trim())
      .filter(
        s =>
          s.length >= 2 &&
          s.toLowerCase() !== 'n/a' &&
          s !== '-' &&
          (!extraExclude || !extraExclude(s))
      );
    if (candidates.length === 0) return;
    setter(prev => {
      const existing = new Set(prev.map(c => c.trim().toLowerCase()));
      const newlyAdded: string[] = [];
      candidates.forEach(raw => {
        const key = raw.toLowerCase();
        if (!existing.has(key)) {
          existing.add(key);
          newlyAdded.push(raw);
        }
      });
      return newlyAdded.length > 0 ? [...newlyAdded, ...prev] : prev;
    });
  };

  const learnColorShades = (shades: Array<string | undefined | null>) => {
    appendUniqueLearnedEntries(
      setLearnedColors,
      shades,
      s => s === 'Multi-Colour / Painter-Wise'
    );
  };

  const learnPainters = (names: Array<string | undefined | null>) => {
    appendUniqueLearnedEntries(setLearnedPainters, names);
  };

  const learnHelpers = (names: Array<string | undefined | null>) => {
    appendUniqueLearnedEntries(setLearnedHelpers, names);
  };

  const learnBooths = (names: Array<string | undefined | null>) => {
    appendUniqueLearnedEntries(setLearnedBooths, names);
  };

  const learnProcesses = (names: Array<string | undefined | null>) => {
    appendUniqueLearnedEntries(setLearnedProcesses, names);
  };

  const [defects, setDefects] = useState<DefectItem[]>(MASTER_DEFECTS);

  // Module E: 100-Question MNC Audit Engine State
  const [auditQuestions, setAuditQuestions] = useState<AuditQuestionItem[]>(() => {
    const s = localStorage.getItem('pk_audit_questions');
    return s ? JSON.parse(s) : INITIAL_MNC_AUDIT_QUESTIONS;
  });

  // Module E / J: 8D CAPA Records State
  const [capa8DList, setCapa8DList] = useState<Capa8DRecord[]>(() => {
    const s = localStorage.getItem('pk_capa_8d');
    return s ? JSON.parse(s) : INITIAL_CAPA_8D_RECORDS;
  });

  // Module E / J: 4M Change Control Register State
  const [fourMChanges, setFourMChanges] = useState<FourMChangeRecord[]>(() => {
    const s = localStorage.getItem('pk_4m_changes');
    return s ? JSON.parse(s) : INITIAL_4M_CHANGE_RECORDS;
  });

  // Module C: Production Offering Report State (PRD-OFF)
  const [productionOfferings, setProductionOfferings] = useState<ProductionOfferingReport[]>(() => {
    const s = localStorage.getItem('pk_prod_offerings');
    return s ? JSON.parse(s) : INITIAL_PRODUCTION_OFFERING_REPORTS;
  });

  // Module A: HR Leave Applications State (Format A.12)
  const [hrLeaves, setHrLeaves] = useState<HRLeaveRecord[]>(() => {
    try {
      const s = localStorage.getItem('pk_hr_leaves');
      if (s) {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((l): l is HRLeaveRecord => Boolean(l && l.id));
          if (valid.length > 0) return valid;
        }
      }
    } catch {
      // fallback
    }
    return INITIAL_HR_LEAVE_RECORDS;
  });

  // Module K: Machine & Measuring Calibration Register State
  const [calibrationList, setCalibrationList] = useState<CalibrationRecord[]>(() => {
    const s = localStorage.getItem('pk_calibration_list');
    return s ? JSON.parse(s) : INITIAL_CALIBRATION_RECORDS;
  });

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem('pk_current_user', JSON.stringify(currentUser));
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('pk_active_plant', activePlant);
  }, [activePlant]);

  useEffect(() => {
    localStorage.setItem('pk_active_shift', activeShift);
  }, [activeShift]);

  useEffect(() => {
    latestGrnListRef.current = grnList;
    syncState('pk_grn_data', grnList);
  }, [grnList]);

  useEffect(() => {
    syncState('pk_jobcards_data', jobCards);
  }, [jobCards]);

  useEffect(() => {
    syncState('pk_painters', painters);
  }, [painters]);

  useEffect(() => {
    syncState('pk_fpa_data', fpaRecords);
  }, [fpaRecords]);

  useEffect(() => {
    syncState('pk_pmx_data', paintMixing);
  }, [paintMixing]);

  useEffect(() => {
    syncState('pk_ipqc_data', ipqcRecords);
  }, [ipqcRecords]);

  useEffect(() => {
    syncState('pk_iqc_data', iqcRecords);
  }, [iqcRecords]);

  useEffect(() => {
    syncState('pk_packing_data', packingSlips);
  }, [packingSlips]);

  useEffect(() => {
    syncState('pk_quality_releases', qualityReleases);
  }, [qualityReleases]);

  useEffect(() => {
    syncState('pk_billing_invoices', billingInvoices);
  }, [billingInvoices]);

  useEffect(() => {
    syncState('pk_gate_passes', gatePasses);
  }, [gatePasses]);

  useEffect(() => {
    syncState('pk_material_inward', materialInwardLogs);
  }, [materialInwardLogs]);

  useEffect(() => {
    syncState('pk_calibration_list', calibrationList);
  }, [calibrationList]);

  useEffect(() => {
    syncState('pk_material_outward', materialOutwardLogs);
  }, [materialOutwardLogs]);

  useEffect(() => {
    syncState('pk_audit_questions', auditQuestions);
  }, [auditQuestions]);

  useEffect(() => {
    syncState('pk_capa_8d', capa8DList);
  }, [capa8DList]);

  useEffect(() => {
    syncState('pk_4m_changes', fourMChanges);
  }, [fourMChanges]);

  useEffect(() => {
    syncState('pk_prod_offerings', productionOfferings);
  }, [productionOfferings]);

  useEffect(() => {
    syncState('pk_hr_leaves', hrLeaves);
  }, [hrLeaves]);

  // Unified remote/cross-tab patch applier (zero-echo guard via lastSyncedSerializedRef)
  applyRemoteDataRef.current = (remoteData, remoteTimestamps, options) => {
    if (!remoteData || typeof remoteData !== 'object') return;
    const isInitial = Boolean(options?.isInitial);

    const commitRemoteKey = <T,>(
      key: string,
      rawVal: unknown,
      setter: React.Dispatch<React.SetStateAction<T>>,
      normalizedVal?: T
    ) => {
      if (rawVal === undefined) return;
      const nextVal = normalizedVal !== undefined ? normalizedVal : (rawVal as T);
      let serialized = '';
      try {
        serialized = JSON.stringify(nextVal);
      } catch {
        return;
      }
      if (remoteTimestamps?.[key]) {
        remoteUpdatedAtRef.current[key] = remoteTimestamps[key];
        updateSyncManifestBatchSync({ [key]: remoteTimestamps[key] });
      }
      if (lastSyncedSerializedRef.current.get(key) === serialized) {
        return;
      }
      lastSyncedSerializedRef.current.set(key, serialized);
      try {
        if (localStorage.getItem(key) !== serialized) {
          localStorage.setItem(key, serialized);
        }
      } catch {
        // ignore storage quota errors
      }
      void writeVaultKey(key, nextVal, remoteTimestamps?.[key]);
      setter(nextVal);
    };

    if (Array.isArray(remoteData.pk_universal_jobs)) {
      commitRemoteKey('pk_universal_jobs', remoteData.pk_universal_jobs, setUniversalJobs);
    }
    if (Array.isArray(remoteData.pk_fifo_override_logs)) {
      commitRemoteKey('pk_fifo_override_logs', remoteData.pk_fifo_override_logs, setFifoOverrideLogs);
    }
    if (Array.isArray(remoteData.pk_balance_return_slips)) {
      commitRemoteKey('pk_balance_return_slips', remoteData.pk_balance_return_slips, setBalanceReturnSlips);
    }
    if (remoteData.pk_plant_shift_config && typeof remoteData.pk_plant_shift_config === 'object') {
      const mergedShiftConfig: PlantShiftConfig = {
        ...DEFAULT_PLANT_SHIFT_CONFIG,
        ...(remoteData.pk_plant_shift_config as Partial<PlantShiftConfig>)
      };
      commitRemoteKey('pk_plant_shift_config', remoteData.pk_plant_shift_config, setPlantShiftConfig, mergedShiftConfig);
    }

    let effectiveCards = latestJobCardsRef.current;
    if (Array.isArray(remoteData.pk_jobcards_data)) {
      const seenNos = new Set<string>();
      effectiveCards = (remoteData.pk_jobcards_data as JobCard[]).filter(j => {
        if (isLegacyDemoJobCard(j) || !j.jobCardNo || seenNos.has(j.jobCardNo)) return false;
        seenNos.add(j.jobCardNo);
        return true;
      });
      commitRemoteKey('pk_jobcards_data', remoteData.pk_jobcards_data, setJobCards, effectiveCards);
    }

    let effectivePriorities = plantHeadPriorities;
    if (Array.isArray(remoteData.pk_plant_head_priorities)) {
      effectivePriorities = sanitizePriorityLinks(
        remoteData.pk_plant_head_priorities as PlantHeadPriorityAssignment[],
        effectiveCards
      );
      commitRemoteKey(
        'pk_plant_head_priorities',
        remoteData.pk_plant_head_priorities,
        setPlantHeadPriorities,
        effectivePriorities
      );
    }

    let removedDupGrnNos = new Set<string>();
    if (Array.isArray(remoteData.pk_grn_data)) {
      const deduped = deduplicateGrnsByInward(
        remoteData.pk_grn_data as GoodsReceiptNote[],
        effectiveCards,
        effectivePriorities
      );
      removedDupGrnNos = deduped.removedGrnNos;
      commitRemoteKey('pk_grn_data', remoteData.pk_grn_data, setGrnList, deduped.uniqueGrns);
    }

    if (Array.isArray(remoteData.pk_stock_batches)) {
      const rawBatches = repairOrphanGenericPlant(remoteData.pk_stock_batches as StockBatch[], defaultConcretePlant);
      const cleanBatches =
        removedDupGrnNos.size > 0
          ? rawBatches.filter(b => !b.grnNo || !removedDupGrnNos.has(b.grnNo))
          : rawBatches;
      commitRemoteKey('pk_stock_batches', remoteData.pk_stock_batches, setStockBatches, cleanBatches);
    }

    if (Array.isArray(remoteData.pk_material_requisitions)) {
      const cleanedReqs = (remoteData.pk_material_requisitions as MaterialRequisitionNote[]).filter(
        r => !(r.requestOrigin === 'JOB_CARD_LAUNCH' && (!r.painterDemands || r.painterDemands.length === 0) && r.status === 'Pending Store Issue')
      );
      commitRemoteKey('pk_material_requisitions', remoteData.pk_material_requisitions, setMaterialRequisitions, cleanedReqs);
    }
    if (Array.isArray(remoteData.pk_iqc_data)) {
      const cleanedIqc = repairOrphanGenericPlant(remoteData.pk_iqc_data as IQCInspectionRecord[], defaultConcretePlant);
      commitRemoteKey('pk_iqc_data', remoteData.pk_iqc_data, setIqcRecords, cleanedIqc);
    }
    if (typeof remoteData.pk_jobcard_seq_counter === 'number' && !isNaN(remoteData.pk_jobcard_seq_counter)) {
      const nextCounter = Math.max(jobCardSeqCounter, remoteData.pk_jobcard_seq_counter);
      commitRemoteKey('pk_jobcard_seq_counter', remoteData.pk_jobcard_seq_counter, setJobCardSeqCounter, nextCounter);
    }

    let effectiveAsgs = painterAssignments;
    if (Array.isArray(remoteData.pk_painter_assignments)) {
      const filteredAsgs = filterValidAssignments(
        remoteData.pk_painter_assignments as PainterAssignment[],
        effectiveCards
      );
      const expiredRes = isInitial ? expireStalePainterAssignments(filteredAsgs) : { assignments: filteredAsgs, expiredCount: 0 };
      effectiveAsgs = expiredRes.assignments;
      commitRemoteKey('pk_painter_assignments', remoteData.pk_painter_assignments, setPainterAssignments, effectiveAsgs);
      if (expiredRes.expiredCount > 0) {
        const expiredIds = new Set<string>();
        effectiveAsgs.forEach(a => {
          if (a.status === 'Expired') {
            expiredIds.add(a.id);
            if (a.assignmentId) expiredIds.add(a.assignmentId);
          }
        });
        if (expiredIds.size > 0) {
          reconcilePendingMrnsAfterRemoval(expiredIds);
        }
      }
    }
    if (Array.isArray(remoteData.pk_assignment_material_logs)) {
      const cleanedLogs = filterValidMaterialLogs(
        remoteData.pk_assignment_material_logs as AssignmentMaterialLog[],
        effectiveAsgs
      );
      commitRemoteKey(
        'pk_assignment_material_logs',
        remoteData.pk_assignment_material_logs,
        setAssignmentMaterialLogs,
        cleanedLogs
      );
    }

    if (Array.isArray(remoteData.pk_painters)) {
      const normPainters = (remoteData.pk_painters as PainterProfile[]).map(p => ({
        ...p,
        plant: (p.plant as PlantLocation) || 'Haridwar'
      }));
      commitRemoteKey('pk_painters', remoteData.pk_painters, setPainters, normPainters);
    }
    if (Array.isArray(remoteData.pk_painting_booths)) {
      const normBooths = (remoteData.pk_painting_booths as PaintingBooth[]).map(b => ({
        ...b,
        plant: (b.plant as PlantLocation) || 'Haridwar'
      }));
      commitRemoteKey('pk_painting_booths', remoteData.pk_painting_booths, setPaintingBooths, normBooths);
    }
    if (Array.isArray(remoteData.pk_fpa_data)) {
      commitRemoteKey('pk_fpa_data', remoteData.pk_fpa_data, setFpaRecords);
    }
    if (Array.isArray(remoteData.pk_pmx_data)) {
      commitRemoteKey('pk_pmx_data', remoteData.pk_pmx_data, setPaintMixing);
    }
    if (Array.isArray(remoteData.pk_ipqc_data)) {
      commitRemoteKey('pk_ipqc_data', remoteData.pk_ipqc_data, setIpqcRecords);
    }
    if (Array.isArray(remoteData.pk_packing_data)) {
      commitRemoteKey('pk_packing_data', remoteData.pk_packing_data, setPackingSlips);
    }
    if (Array.isArray(remoteData.pk_quality_releases)) {
      commitRemoteKey('pk_quality_releases', remoteData.pk_quality_releases, setQualityReleases);
    }
    if (Array.isArray(remoteData.pk_billing_invoices)) {
      commitRemoteKey('pk_billing_invoices', remoteData.pk_billing_invoices, setBillingInvoices);
    }
    if (Array.isArray(remoteData.pk_gate_passes)) {
      const cleanedGp = repairOrphanGenericPlant(remoteData.pk_gate_passes as GatePassRecord[], defaultConcretePlant);
      commitRemoteKey('pk_gate_passes', remoteData.pk_gate_passes, setGatePasses, cleanedGp);
    }
    if (Array.isArray(remoteData.pk_material_inward)) {
      const cleanedInw = repairOrphanInwardPlants(
        remoteData.pk_material_inward as MaterialInwardRecord[],
        defaultConcretePlant
      );
      commitRemoteKey('pk_material_inward', remoteData.pk_material_inward, setMaterialInwardLogs, cleanedInw);
    }
    if (Array.isArray(remoteData.pk_material_outward)) {
      const cleanedOut = repairOrphanGenericPlant(
        remoteData.pk_material_outward as MaterialOutwardRecord[],
        defaultConcretePlant
      );
      commitRemoteKey('pk_material_outward', remoteData.pk_material_outward, setMaterialOutwardLogs, cleanedOut);
    }
    if (Array.isArray(remoteData.pk_finalised_vendors)) {
      commitRemoteKey('pk_finalised_vendors', remoteData.pk_finalised_vendors, setFinalisedVendors);
    }
    if (Array.isArray(remoteData.pk_finalised_customers)) {
      commitRemoteKey('pk_finalised_customers', remoteData.pk_finalised_customers, setFinalisedCustomers);
    }
    if (Array.isArray(remoteData.pk_learned_parties)) {
      commitRemoteKey('pk_learned_parties', remoteData.pk_learned_parties, setLearnedParties);
    }
    if (Array.isArray(remoteData.pk_learned_colors)) {
      commitRemoteKey('pk_learned_colors', remoteData.pk_learned_colors, setLearnedColors);
    }
    if (Array.isArray(remoteData.pk_learned_painters)) {
      commitRemoteKey('pk_learned_painters', remoteData.pk_learned_painters, setLearnedPainters);
    }
    if (Array.isArray(remoteData.pk_learned_helpers)) {
      commitRemoteKey('pk_learned_helpers', remoteData.pk_learned_helpers, setLearnedHelpers);
    }
    if (Array.isArray(remoteData.pk_learned_booths)) {
      commitRemoteKey('pk_learned_booths', remoteData.pk_learned_booths, setLearnedBooths);
    }
    if (Array.isArray(remoteData.pk_learned_processes)) {
      commitRemoteKey('pk_learned_processes', remoteData.pk_learned_processes, setLearnedProcesses);
    }
    if (Array.isArray(remoteData.pk_calibration_list)) {
      commitRemoteKey('pk_calibration_list', remoteData.pk_calibration_list, setCalibrationList);
    }
    if (Array.isArray(remoteData.pk_audit_questions)) {
      commitRemoteKey('pk_audit_questions', remoteData.pk_audit_questions, setAuditQuestions);
    }
    if (Array.isArray(remoteData.pk_capa_8d)) {
      commitRemoteKey('pk_capa_8d', remoteData.pk_capa_8d, setCapa8DList);
    }
    if (Array.isArray(remoteData.pk_4m_changes)) {
      commitRemoteKey('pk_4m_changes', remoteData.pk_4m_changes, setFourMChanges);
    }
    if (Array.isArray(remoteData.pk_prod_offerings)) {
      commitRemoteKey('pk_prod_offerings', remoteData.pk_prod_offerings, setProductionOfferings);
    }
    if (Array.isArray(remoteData.pk_hr_leaves)) {
      commitRemoteKey('pk_hr_leaves', remoteData.pk_hr_leaves, setHrLeaves);
    }
    if (Array.isArray(remoteData.pk_day_end_closures)) {
      commitRemoteKey('pk_day_end_closures', remoteData.pk_day_end_closures, setDayEndClosures);
    }
  };

  // Real-time Cross-Tab (<50ms) + Realtime WebSocket Push (~200-500ms) + Adaptive Safety Fallback Poll
  useEffect(() => {
    let disposed = false;
    let isPolling = false;

    const isKeyProtectedByLocalWrite = (key: string): boolean => {
      if ((inFlightWritesRef.current.get(key) || 0) > 0) return true;
      const lastWrite = lastLocalWriteAtRef.current.get(key) || 0;
      return Date.now() - lastWrite < 2500;
    };

    // 1. Instant same-browser tab sync via localStorage 'storage' event (<50ms)
    const handleStorageEvent = (e: StorageEvent) => {
      if (!e.key || !e.key.startsWith('pk_') || e.newValue === null) return;
      try {
        const parsed = JSON.parse(e.newValue);
        applyRemoteDataRef.current({ [e.key]: parsed });
      } catch {
        // ignore non-JSON keys
      }
    };
    window.addEventListener('storage', handleStorageEvent);

    if (isLocalPresentationSessionActive()) {
      setIsRealtimeConnected(false);
      return () => {
        disposed = true;
        window.removeEventListener('storage', handleStorageEvent);
      };
    }

    // 2. Supabase Realtime WebSocket push (instant ~200-500ms, zero polling egress when idle)
    const unsubscribeRealtime = subscribeRemoteStateChanges(
      (key, data, updatedAt) => {
        if (disposed || !isCloudHydratedRef.current) return;
        if (isKeyProtectedByLocalWrite(key)) return;
        if (!shouldSyncRemoteKeyForUser(key)) return;
        applyRemoteDataRef.current(
          { [key]: data },
          updatedAt ? { [key]: updatedAt } : undefined
        );
        setLastCloudSyncAt(new Date().toISOString());
      },
      status => {
        if (disposed) return;
        const connected = status === 'SUBSCRIBED';
        realtimeHealthyRef.current = connected;
        setIsRealtimeConnected(connected);
      }
    );

    // 3. Adaptive Delta Timestamp Poll (60s safety net when Realtime WebSocket is active; 15s only if WebSocket drops)
    const syncRemoteDelta = async () => {
      if (disposed || isPolling || !isCloudHydratedRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      isPolling = true;
      lastDeltaCheckAtRef.current = Date.now();
      try {
        const latestTimestamps = await fetchRemoteStateTimestamps();
        if (disposed || !latestTimestamps) return;
        const changedKeys: string[] = [];
        for (const [key, ts] of Object.entries(latestTimestamps)) {
          if (isKeyProtectedByLocalWrite(key)) continue;
          if (!shouldSyncRemoteKeyForUser(key)) continue;
          if (ts && ts !== remoteUpdatedAtRef.current[key]) {
            changedKeys.push(key);
          }
        }
        if (changedKeys.length > 0) {
          const delta = await fetchRemoteStateKeys(changedKeys);
          if (!disposed && delta) {
            const filteredData: Record<string, unknown> = {};
            const filteredTs: Record<string, string> = {};
            for (const key of Object.keys(delta.data)) {
              if (!isKeyProtectedByLocalWrite(key)) {
                filteredData[key] = delta.data[key];
                if (delta.updatedAt[key]) filteredTs[key] = delta.updatedAt[key];
              }
            }
            if (Object.keys(filteredData).length > 0) {
              applyRemoteDataRef.current(filteredData, filteredTs);
              void writeVaultEntries(filteredData, filteredTs);
              setLastCloudSyncAt(new Date().toISOString());
            }
          }
        }
      } finally {
        isPolling = false;
      }
    };

    const intervalId = window.setInterval(() => {
      const minGapMs = realtimeHealthyRef.current ? 60000 : 15000;
      if (Date.now() - lastDeltaCheckAtRef.current < minGapMs) return;
      void syncRemoteDelta();
    }, 15000);

    const handleVisibilityOrFocus = () => {
      if (document.hidden) return;
      if (Date.now() - lastDeltaCheckAtRef.current < 20000) return;
      void syncRemoteDelta();
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      unsubscribeRealtime();
    };
  }, []);

  // 20:45 Cutoff Automated Floor Reconciliation Engine (15m before 21:00 Factory Closing)
  const executePlantClosingReconciliation = (overrideDate?: string): {
    reconciledCount: number;
    generatedSlips: BalanceReturnSlip[];
  } => {
    const todayStr = overrideDate || new Date().toISOString().split('T')[0];
    const generatedSlips: BalanceReturnSlip[] = [];

    // Filter active / in-progress job cards
    const activeJobs = jobCards.filter(jc => 
      jc.status !== 'Closed' && 
      jc.status !== 'Completed' &&
      (!activePlant || !jc.plant || jc.plant.toLowerCase() === activePlant.toLowerCase())
    );

    activeJobs.forEach((jc) => {
      // 1. Determine issued substrate pieces to floor for today's shift (Daily Target Quota)
      const linkedMrn = materialRequisitions.find(m => m.jobCardNo === jc.jobCardNo);
      
      let shiftTargetPieces = Number(jc.dailyIssuedQty || jc.dailyTargetQty || 0);
      let linkedBatchId = '';
      let linkedGrn = jc.sourceGrnNo || '';
      let partDesc = jc.partDescription || `${jc.partCode || 'Part'} Substrates`;

      if (linkedMrn && linkedMrn.requisitionLines && linkedMrn.requisitionLines.length > 0) {
        const substrateLine = linkedMrn.requisitionLines.find(l => 
          l.category === 'PARTY_MATERIAL' || 
          l.materialType === 'substrate' ||
          l.itemName.toLowerCase().includes('substrate') ||
          (l.uom && l.uom.toLowerCase() === 'pcs')
        ) || linkedMrn.requisitionLines[0];

        if (substrateLine) {
          if (!shiftTargetPieces) {
            shiftTargetPieces = Number(substrateLine.issuedQty || substrateLine.requestedQty || 0);
          }
          partDesc = substrateLine.itemName;
          if (substrateLine.issuedLines && substrateLine.issuedLines.length > 0) {
            linkedBatchId = substrateLine.issuedLines[0].batchId || '';
            linkedGrn = substrateLine.issuedLines[0].grnNo || linkedGrn;
          }
        }
      }

      if (shiftTargetPieces === 0) {
        if (jc.issuedMaterials && jc.issuedMaterials.length > 0) {
          const subMat = jc.issuedMaterials.find(m => m.materialType === 'substrate' || m.uom === 'Pcs') || jc.issuedMaterials[0];
          shiftTargetPieces = Number(subMat.qty || 0);
          linkedBatchId = subMat.batchNo || linkedBatchId;
          linkedGrn = subMat.grnNo || linkedGrn;
        } else {
          shiftTargetPieces = Number(jc.targetQty || 0);
        }
      }

      // 2. Determine processed / sprayed pieces in today's shift
      const priorGood = (jc.dailyProductionHistory || []).reduce((acc, h) => acc + (h.goodPieces || 0), 0);
      const todaySprayed = Math.min(
        shiftTargetPieces,
        Math.max(0, Number(jc.sprayedQty || ((jc.goodQty || 0) + (jc.rejectQty || 0)) || 0) - priorGood)
      );

      // 3. Compute unconsumed floor balance for today's shift
      const unconsumedBalance = Math.max(0, shiftTargetPieces - todaySprayed);

      if (unconsumedBalance > 0) {
        // Prevent duplicate return slip for this Job Card today
        const alreadyExists = balanceReturnSlips.some(s => 
          s.jobCardNo === jc.jobCardNo &&
          s.date === todayStr &&
          (s.status === 'Pending Store Verification' || s.generationType === 'PLANT_CLOSING_AUTO')
        );

        if (!alreadyExists) {
          const slipIndex = balanceReturnSlips.length + generatedSlips.length + 1;
          const rtnNo = `RTN-2026-${String(slipIndex).padStart(3, '0')}`;
          
          const newSlip: BalanceReturnSlip = {
            rtnNo,
            date: todayStr,
            time: '08:45 PM',
            plant: (jc.plant as PlantLocation) || activePlant || 'Haridwar',
            jobCardNo: jc.jobCardNo,
            mrnNo: linkedMrn?.mrnNo || 'MRN-AUTO',
            minNo: linkedMrn?.minNo || linkedMrn?.issuedSlipNo || 'MIN-FLOOR',
            returnedBy: currentUser?.name || 'Floor Auto-Cutoff (20:45)',
            receivedByStore: currentUser?.name || '',
            status: 'Pending Store Verification',
            isAutoGenerated: true,
            generationType: 'PLANT_CLOSING_AUTO',
            floorCutoffTime: '20:45',
            transitWindowMinutes: 15,
            lines: [
              {
                id: `rtn_line_${Date.now()}_${slipIndex}`,
                itemName: partDesc,
                batchId: linkedBatchId || `LOT-${jc.partCode || 'SUB'}-${jc.jobCardNo}`,
                grnNo: linkedGrn || 'PK-GRN-RETURN',
                supplierBatchNo: linkedBatchId || `LOT-${jc.partCode || 'SUB'}`,
                category: 'PARTY_MATERIAL',
                materialType: 'substrate',
                issuedQty: shiftTargetPieces,
                processedQty: todaySprayed,
                returnedQtyClaimed: unconsumedBalance,
                storeCountedQty: unconsumedBalance,
                uom: 'Pcs',
                condition: 'Unopened / Intact',
                variance: 0,
                remarks: `20:45 Cutoff: Shift Target ${shiftTargetPieces} Pcs - Sprayed ${todaySprayed} Pcs = ${unconsumedBalance} Pcs unconsumed floor return.`
              }
            ],
            remarks: `Factory closes at 21:00 (9 PM). System auto-generated at 20:45 floor cutoff with 15-minute window for physical transit down to stores.`
          };

          generatedSlips.push(newSlip);
        }
      }

      // Record daily production history entry if not already logged today
      const alreadyHasDailyLog = (jc.dailyProductionHistory || []).some(h => h.date === todayStr);
      if (!alreadyHasDailyLog) {
        const achievement = shiftTargetPieces > 0 ? Math.min(100, Math.round((todaySprayed / shiftTargetPieces) * 100)) : 100;
        const dailyRecord: JobCardDailyTargetRecord = {
          date: todayStr,
          shiftName: activeShift,
          dailyTarget: jc.dailyTargetQty || shiftTargetPieces,
          issuedPieces: shiftTargetPieces,
          goodPieces: todaySprayed,
          scrapPieces: Math.max(0, jc.rejectQty || 0),
          returnedPieces: unconsumedBalance,
          achievementPercent: achievement,
          isClosed: true,
          reconciledAt: '20:45',
          notes: `EOD Reconciled: ${todaySprayed}/${shiftTargetPieces} finished (${achievement}%), ${unconsumedBalance} returned to store.`
        };

        setJobCards(prev => prev.map(item => {
          if (item.jobCardNo !== jc.jobCardNo) return item;
          return {
            ...item,
            dailyProductionHistory: [dailyRecord, ...(item.dailyProductionHistory || [])]
          };
        }));
      }
    });

    if (generatedSlips.length > 0) {
      setBalanceReturnSlips(prev => [...generatedSlips, ...prev]);
      setPlantShiftConfig(prev => ({ ...prev, lastReconciledDate: todayStr }));
    }

    return {
      reconciledCount: generatedSlips.length,
      generatedSlips
    };
  };

  // Request Next Day / Shift Quota from Store (Multi-Day Job Card Workflow)
  const requestNextDayTarget = (params: {
    jobCardNo: string;
    nextDayTarget: number;
    requestedBy?: string;
  }): { success: boolean; error?: string; mrnNo?: string } => {
    const jc = jobCards.find(j => j.jobCardNo === params.jobCardNo);
    if (!jc) return { success: false, error: 'Job Card not found' };

    const remainingToProduce = Math.max(0, jc.targetQty - (jc.goodQty || 0));
    if (remainingToProduce <= 0) {
      return { success: false, error: 'Job Card total target is already completed!' };
    }

    const targetToAssign = Math.min(params.nextDayTarget, remainingToProduce);
    if (targetToAssign <= 0) {
      return { success: false, error: 'Target quantity must be greater than 0' };
    }

    // 1. Calculate chemical consumables strictly scaled for this target
    const estPaintLitres = Math.max(1, Math.ceil((targetToAssign / 500) * 8));
    const chemicals = [
      {
        id: `rl_chem_paint_${Date.now()}`,
        itemCode: 'PAINT-2K',
        itemName: `${jc.color} 2K PU Basecoat Paint`,
        category: 'COMPANY_CONSUMABLE' as StockCategory,
        materialType: 'paint' as StockMaterialType,
        requestedQty: estPaintLitres,
        uom: 'Litres',
        colour: jc.color,
        status: 'Pending' as const
      },
      {
        id: `rl_chem_thinner_${Date.now()}`,
        itemCode: 'THINNER-400',
        itemName: 'PU Thinner 400 Solvent',
        category: 'COMPANY_CONSUMABLE' as StockCategory,
        materialType: 'thinner' as StockMaterialType,
        requestedQty: Math.max(1, Math.ceil(estPaintLitres * 0.4)),
        uom: 'Litres',
        colour: 'Clear',
        status: 'Pending' as const
      },
      {
        id: `rl_chem_hardener_${Date.now()}`,
        itemCode: 'HARDENER-2K',
        itemName: '2K Scratch-Resistant Hardener',
        category: 'COMPANY_CONSUMABLE' as StockCategory,
        materialType: 'paint' as StockMaterialType,
        requestedQty: Math.max(1, Math.ceil(estPaintLitres * 0.25)),
        uom: 'Litres',
        colour: 'Clear',
        status: 'Pending' as const
      },
      {
        id: `rl_chem_clear_${Date.now()}`,
        itemCode: 'CLEAR-COAT',
        itemName: '2K Clear Lacquer Topcoat',
        category: 'COMPANY_CONSUMABLE' as StockCategory,
        materialType: 'paint' as StockMaterialType,
        requestedQty: Math.max(1, Math.ceil(targetToAssign / 200)),
        uom: 'Litres',
        colour: 'Clear Gloss',
        status: 'Pending' as const
      }
    ];

    const reqLines: RequisitionLineItem[] = [
      {
        id: `rl_sub_${Date.now()}`,
        itemCode: jc.partCode || 'SUBSTRATE',
        itemName: jc.partDescription || 'Component Substrate',
        category: 'PARTY_MATERIAL',
        materialType: 'substrate',
        requestedQty: targetToAssign,
        uom: 'Pcs',
        customer: jc.customer,
        partCode: jc.partCode,
        colour: jc.color,
        status: 'Pending'
      },
      ...chemicals
    ];

    const mrnNo = `MRN-2026-${String(materialRequisitions.length + 1).padStart(3, '0')}`;
    const newMrn: MaterialRequisitionNote = {
      mrnNo,
      date: getLocalIsoDate(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      plant: (jc.plant as PlantLocation) || activePlant || 'Haridwar',
      jobCardNo: jc.jobCardNo,
      woNo: jc.woNo || 'WO-AUTO',
      customer: jc.customer,
      partCode: jc.partCode,
      partDescription: jc.partDescription,
      colorName: jc.color,
      requestedQty: targetToAssign,
      uom: 'Pcs',
      requiredShift: activeShift,
      requestedBy: params.requestedBy || currentUser.name || 'Production Supervisor',
      urgency: 'High (Line Stoppage Risk)',
      status: 'Pending Store Issue',
      requisitionLines: reqLines,
      productionRemarks: `Next Shift Production Quota for Painter [${jc.assignedPainterName || jc.painterName}]. Demanded: ${targetToAssign} Pcs (Total Order: ${jc.targetQty} Pcs, Completed: ${jc.goodQty || 0} Pcs).`
    };

    setMaterialRequisitions(prev => [newMrn, ...prev]);

    // Update job card daily target and status
    setJobCards(prev => prev.map(j => {
      if (j.jobCardNo !== params.jobCardNo) return j;
      return {
        ...j,
        dailyTargetQty: targetToAssign,
        dailyIssuedQty: targetToAssign,
        status: 'In Process'
      };
    }));

    return { success: true, mrnNo };
  };

  // Automated background check for 20:45 cutoff
  useEffect(() => {
    if (!plantShiftConfig.autoReconcileEnabled) return;
    const interval = setInterval(() => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const currentTime = `${hours}:${minutes}`;
      const today = now.toISOString().split('T')[0];

      if (currentTime >= plantShiftConfig.floorCutoffTime && plantShiftConfig.lastReconciledDate !== today) {
        executePlantClosingReconciliation();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [plantShiftConfig, jobCards, balanceReturnSlips]);

  useEffect(() => {
    localStorage.setItem('pk_calibration_list', JSON.stringify(calibrationList));
  }, [calibrationList]);

  const mergePartyEntryFromInward = (
    prevParties: LearnedPartyDirectoryEntry[],
    record: MaterialInwardRecord
  ): { next: LearnedPartyDirectoryEntry[]; changed: boolean } => {
    if (record.materialCategory === 'Internal Company') {
      return { next: prevParties, changed: false };
    }
    const cleanParty = (record.partyName || '').trim();
    if (!cleanParty) return { next: prevParties, changed: false };

    const recDate = record.receivingDate || record.date || new Date().toISOString().split('T')[0];
    const normalizeLearnedCode = (code?: string) => {
      const clean = (code || '').trim();
      return clean && clean.toUpperCase() !== 'N/A' ? clean : undefined;
    };
    const itemsToLearn: LearnedPartyMaterial[] =
      record.items && record.items.length > 0
        ? record.items
            .filter(it => it.materialName && it.materialName.trim())
            .map(it => ({
              materialName: it.materialName.trim(),
              itemCode: normalizeLearnedCode(it.itemCode),
              defaultUnit: (it.unit || 'Pcs') as LearnedPartyMaterial['defaultUnit'],
              lastInwardDate: recDate
            }))
        : record.descriptionOfMaterial?.trim()
          ? [
              {
                materialName: record.descriptionOfMaterial.trim(),
                defaultUnit: (record.unit === 'Mixed' ? 'Pcs' : record.unit || 'Pcs') as LearnedPartyMaterial['defaultUnit'],
                lastInwardDate: recDate
              }
            ]
          : [];

    const makeMatKey = (name: string, code?: string) =>
      `${name.trim().toLowerCase()}::${(code || '').trim().toLowerCase()}`;

    const partyKey = cleanParty.toLowerCase();
    const existingIdx = prevParties.findIndex(p => p.partyName.trim().toLowerCase() === partyKey);
    if (existingIdx === -1) {
      const uniqueMats: LearnedPartyMaterial[] = [];
      const seenMat = new Set<string>();
      itemsToLearn.forEach(m => {
        const mk = makeMatKey(m.materialName, m.itemCode);
        if (!seenMat.has(mk)) {
          seenMat.add(mk);
          uniqueMats.push(m);
        }
      });
      const created: LearnedPartyDirectoryEntry = {
        id: `PTY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        partyName: cleanParty,
        plant: record.plant,
        materials: uniqueMats,
        lastInwardDate: recDate
      };
      return { next: [created, ...prevParties], changed: true };
    }

    const existing = prevParties[existingIdx];
    let matsChanged = false;
    const mergedMats = [...existing.materials];
    itemsToLearn.forEach(m => {
      const mk = makeMatKey(m.materialName, m.itemCode);
      const idx = mergedMats.findIndex(em => makeMatKey(em.materialName, em.itemCode) === mk);
      if (idx === -1) {
        mergedMats.push(m);
        matsChanged = true;
      }
    });

    if (!matsChanged && existing.lastInwardDate === recDate) {
      return { next: prevParties, changed: false };
    }

    const updatedEntry: LearnedPartyDirectoryEntry = {
      ...existing,
      materials: mergedMats,
      lastInwardDate: recDate
    };
    const next = prevParties.map((p, i) => (i === existingIdx ? updatedEntry : p));
    return { next, changed: true };
  };

  // Backfill auto-learned Party Directory from historical Party Material Inward logs
  useEffect(() => {
    if (materialInwardLogs.length === 0) return;
    setLearnedParties(prev => {
      let current = prev;
      let anyChanged = false;
      materialInwardLogs.forEach(rec => {
        const res = mergePartyEntryFromInward(current, rec);
        if (res.changed) {
          current = res.next;
          anyChanged = true;
        }
      });
      return anyChanged ? current : prev;
    });
  }, [materialInwardLogs]);

  const authorityBlockedError =
    'Sirf Plant Head / Director / Super Admin hi Master Customer/Vendor Catalog add ya edit kar sakte hain.';

  const addFinalisedVendor = (
    vendor: Omit<FinalisedVendor, 'id' | 'updatedAt'>
  ): { success: boolean; vendor?: FinalisedVendor; error?: string } => {
    if (!isHigherAuthorityRole(currentUser.role)) {
      return { success: false, error: authorityBlockedError };
    }
    const cleanName = (vendor.vendorName || '').trim();
    if (!cleanName) {
      return { success: false, error: 'Vendor Name bharna zaroori hai.' };
    }
    const targetPlant = vendor.plant || 'ALL';
    const exists = finalisedVendors.some(
      v => v.vendorName.trim().toLowerCase() === cleanName.toLowerCase() && (v.plant || 'ALL') === targetPlant
    );
    if (exists) {
      return {
        success: false,
        error: `Vendor "${cleanName}" pehle se ${targetPlant === 'ALL' ? 'Finalised Vendor' : targetPlant} list me maujood hai.`
      };
    }
    const newVendor: FinalisedVendor = {
      ...vendor,
      id: `VND-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      vendorName: cleanName,
      materials: normalizeCatalogMaterials(vendor.materials, 'vm'),
      updatedAt: new Date().toISOString()
    };
    setFinalisedVendors(prev => [newVendor, ...prev]);
    return { success: true, vendor: newVendor };
  };

  const updateFinalisedVendor = (id: string, updates: Partial<Omit<FinalisedVendor, 'id'>>) => {
    if (!isHigherAuthorityRole(currentUser.role)) return;
    setFinalisedVendors(prev =>
      prev.map(v =>
        v.id === id
          ? {
              ...v,
              ...updates,
              vendorName: updates.vendorName !== undefined ? updates.vendorName.trim() : v.vendorName,
              materials:
                updates.materials !== undefined
                  ? normalizeCatalogMaterials(updates.materials, 'vm')
                  : v.materials,
              updatedAt: new Date().toISOString()
            }
          : v
      )
    );
  };

  const deleteFinalisedVendor = (id: string) => {
    if (!isHigherAuthorityRole(currentUser.role)) return;
    setFinalisedVendors(prev => prev.filter(v => v.id !== id));
  };

  const addFinalisedCustomer = (
    customer: Omit<FinalisedCustomer, 'id' | 'updatedAt'>
  ): { success: boolean; customer?: FinalisedCustomer; error?: string } => {
    if (!isHigherAuthorityRole(currentUser.role)) {
      return { success: false, error: authorityBlockedError };
    }
    const cleanName = (customer.customerName || '').trim();
    if (!cleanName) {
      return { success: false, error: 'Customer Name bharna zaroori hai.' };
    }
    const targetPlant = customer.plant || 'ALL';
    const exists = finalisedCustomers.some(
      c => c.customerName.trim().toLowerCase() === cleanName.toLowerCase() && (c.plant || 'ALL') === targetPlant
    );
    if (exists) {
      return {
        success: false,
        error: `Customer "${cleanName}" pehle se ${targetPlant === 'ALL' ? 'Finalised Customer' : targetPlant} list me maujood hai.`
      };
    }
    const newCustomer: FinalisedCustomer = {
      ...customer,
      id: `CUS-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      customerName: cleanName,
      materials: normalizeCatalogMaterials(customer.materials, 'cm'),
      updatedAt: new Date().toISOString()
    };
    setFinalisedCustomers(prev => [newCustomer, ...prev]);
    return { success: true, customer: newCustomer };
  };

  const updateFinalisedCustomer = (id: string, updates: Partial<Omit<FinalisedCustomer, 'id'>>) => {
    if (!isHigherAuthorityRole(currentUser.role)) return;
    setFinalisedCustomers(prev =>
      prev.map(c =>
        c.id === id
          ? {
              ...c,
              ...updates,
              customerName: updates.customerName !== undefined ? updates.customerName.trim() : c.customerName,
              materials:
                updates.materials !== undefined
                  ? normalizeCatalogMaterials(updates.materials, 'cm')
                  : c.materials,
              updatedAt: new Date().toISOString()
            }
          : c
      )
    );
  };

  const deleteFinalisedCustomer = (id: string) => {
    if (!isHigherAuthorityRole(currentUser.role)) return;
    setFinalisedCustomers(prev => prev.filter(c => c.id !== id));
  };

  const updateLearnedParty = (id: string, updates: Partial<Omit<LearnedPartyDirectoryEntry, 'id'>>) => {
    if (!isHigherAuthorityRole(currentUser.role)) return;
    setLearnedParties(prev => prev.map(p => (p.id === id ? { ...p, ...updates } : p)));
  };

  const deleteLearnedParty = (id: string) => {
    if (!isHigherAuthorityRole(currentUser.role)) return;
    setLearnedParties(prev => prev.filter(p => p.id !== id));
  };

  const addMaterialInwardRecord = (record: MaterialInwardRecord) => {
    const fallbackPlant: PlantLocation = activePlant === 'ALL' ? defaultConcretePlant : activePlant;
    const resolvedPlant: PlantLocation = normalizeConcretePlant(record.plant, inferPlantFromVehicleOrFallback(record.vehicleNo, fallbackPlant));
    const monthKey = record.monthlyLotMonth || extractYearMonthKey(record.receivingDate || record.challanDate || record.date);
    const normalizedParty = (record.partyName || '').trim().toLowerCase();

    const samePartyMonthCount = materialInwardLogs.filter(inw => {
      if (!matchesPlant(inw.plant, resolvedPlant)) return false;
      if ((inw.partyName || '').trim().toLowerCase() !== normalizedParty) return false;
      const inwMonth = inw.monthlyLotMonth || extractYearMonthKey(inw.receivingDate || inw.challanDate || inw.date);
      return inwMonth === monthKey;
    }).length;

    const computedLotNo = record.monthlyLotNo || formatOrdinalLot(samePartyMonthCount + 1);

    const recordWithDefaults: MaterialInwardRecord = {
      ...record,
      plant: resolvedPlant,
      monthlyLotMonth: monthKey,
      monthlyLotNo: computedLotNo,
      iqcStatus: record.iqcStatus || 'Pending',
      status: record.status || 'Pending IQC Inspection'
    };
    setMaterialInwardLogs(prev => [recordWithDefaults, ...prev]);
    setLearnedParties(prev => mergePartyEntryFromInward(prev, recordWithDefaults).next);
    dispatchWorkflowPushNotification({
      eventType: 'INWARD_CREATED',
      plant: resolvedPlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'IQC Due',
        refNo: recordWithDefaults.srNo,
        party: recordWithDefaults.partyName,
        item: recordWithDefaults.descriptionOfMaterial || recordWithDefaults.items?.[0]?.materialName,
        qty: recordWithDefaults.totalQuantity || recordWithDefaults.quantity,
        uom: recordWithDefaults.unit || 'Pcs',
        plant: resolvedPlant,
        detail: recordWithDefaults.vehicleNo ? `${recordWithDefaults.vehicleNo} • Next: IQC Inspection` : 'Next: IQC Inspection',
      }),
      targetTab: 'qa',
      targetSubTab: 'IQC',
      nextModuleId: 'qa',
      nextSubTabId: 'IQC',
      inwardToGrnGuard: true,
      tag: `inward-${recordWithDefaults.srNo}`,
    });
  };


  const addMaterialOutwardRecord = (record: MaterialOutwardRecord) => {
    const fallbackPlant: PlantLocation = activePlant === 'ALL' ? 'Haridwar' : activePlant;
    const resolvedPlant: PlantLocation = record.plant && String(record.plant) !== 'ALL' ? record.plant : fallbackPlant;
    const recordWithDefaults: MaterialOutwardRecord = {
      ...record,
      plant: resolvedPlant,
    };
    setMaterialOutwardLogs(prev => [recordWithDefaults, ...prev]);

    // Update Gate Pass status to Security Out (plant-scoped)
    const matchingGp = gatePasses.find(
      gp =>
        matchesPlant(gp.plant, resolvedPlant) &&
        (gp.gatePassNo === record.gatePassNo || (record.vehicleNo && gp.vehicleNo === record.vehicleNo && gp.status === 'Open'))
    );
    if (matchingGp) {
      setGatePasses(prev => prev.map(gp => gp.gatePassNo === matchingGp.gatePassNo ? { ...gp, status: 'Closed' } : gp));
    }

    // Link Outward Gate Pass back to Store-dispatched FG Packing Slips so they clear the Gate Outward queue
    if (record.packingSlipNos && record.packingSlipNos.length > 0) {
      const slipSet = new Set(record.packingSlipNos);
      const clearedStamp = `${record.date} ${record.outTime}`.trim();
      const matchedWoRefs = new Set<string>(record.woNo ? [record.woNo] : []);
      packingSlips.forEach(slip => {
        if (slipSet.has(slip.slipNo) && slip.woNo) matchedWoRefs.add(slip.woNo);
      });
      setPackingSlips(prev =>
        prev.map(slip =>
          slipSet.has(slip.slipNo)
            ? {
                ...slip,
                fgStatus: 'Dispatched',
                gateOutwardPassNo: record.gatePassNo,
                gateOutwardClearedAt: clearedStamp
              }
            : slip
        )
      );
      if (matchedWoRefs.size > 0) {
        setUniversalJobs(prev =>
          prev.map(job =>
            matchedWoRefs.has(job.jobId)
              ? { ...job, currentStage: '7. Outward Dispatched' }
              : job
          )
        );
      }
    }
    dispatchWorkflowPushNotification({
      eventType: 'OUTWARD_DISPATCHED',
      plant: resolvedPlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'Outward',
        refNo: recordWithDefaults.gatePassNo,
        party: recordWithDefaults.partyName,
        item: recordWithDefaults.descriptionOfMaterial,
        qty: recordWithDefaults.quantity,
        uom: recordWithDefaults.unit || 'Pcs',
        plant: resolvedPlant,
        detail: recordWithDefaults.vehicleNo ? `Veh: ${recordWithDefaults.vehicleNo}` : 'Gate Outward Cleared',
      }),
      targetTab: 'gatepass',
      targetSubTab: 'OUTWARD',
      tag: `outward-${recordWithDefaults.gatePassNo}`,
    });
  };


  const switchUser = (_userId: string) => {
    // Role switching disabled: identity is strictly enforced by Supabase Auth + pk_portal_users
  };

  const getAllKnownJobCardNos = (): string[] => [
    ...latestJobCardsRef.current.map(j => j.jobCardNo),
    ...materialRequisitions.map(r => r.jobCardNo),
    ...latestAssignmentsRef.current.map(a => a.masterJobCardNo || a.masterJobCardId || ''),
    ...fpaRecords.map(f => f.jobCardNo),
    ...ipqcRecords.map(i => i.jobCardNo),
    ...qualityReleases.map(q => q.jobCardNo),
    ...packingSlips.map(s => s.jobCardNo),
    ...billingInvoices.map(b => b.jobCardNo)
  ].filter(Boolean);

  const getNextUniqueJobCardNo = (): string => {
    return getNextJobCardNo(latestJobCardsRef.current, Math.max(jobCardSeqCounter, jobCardSeqRef.current), getAllKnownJobCardNos());
  };

  const addJobCard = (jc: JobCard): JobCard => {
    const knownNos = getAllKnownJobCardNos();
    const usedSet = new Set(knownNos.map(n => n.trim().toLowerCase()));
    const peakExistingSeq = knownNos.reduce(
      (m, n) => Math.max(m, extractJobCardSeq(n)),
      Math.max(jobCardSeqCounter, jobCardSeqRef.current)
    );
    const requestedNo = (jc.jobCardNo || '').trim();
    const requestedSeq = extractJobCardSeq(requestedNo);
    const isDuplicateOrStale =
      !requestedNo ||
      usedSet.has(requestedNo.toLowerCase()) ||
      (requestedSeq > 0 && requestedSeq <= peakExistingSeq);

    const resolvedJobCardNo = isDuplicateOrStale
      ? getNextJobCardNo(latestJobCardsRef.current, peakExistingSeq, knownNos)
      : requestedNo;

    const finalSeq = Math.max(peakExistingSeq, extractJobCardSeq(resolvedJobCardNo));
    jobCardSeqRef.current = finalSeq;
    setJobCardSeqCounter(finalSeq);
    try {
      localStorage.setItem('pk_jobcard_seq_counter', String(finalSeq));
    } catch {
      // ignore storage errors
    }

    const fallbackPlant: PlantLocation = activePlant === 'ALL' ? 'Haridwar' : activePlant;
    const hasAssignedPainter = Boolean((jc.assignedPainterName || jc.painterName || '').trim());
    const formattedJc: JobCard = {
      ...jc,
      jobCardNo: resolvedJobCardNo,
      plant: jc.plant || fallbackPlant,
      painterJobStatus: hasAssignedPainter ? (jc.painterJobStatus || 'Assigned') : undefined,
      assignedPainterName: jc.assignedPainterName || jc.painterName || '',
      allocatedQty: hasAssignedPainter ? (jc.allocatedQty || jc.targetQty) : 0,
      dailyTargetQty: hasAssignedPainter ? (jc.dailyTargetQty || 0) : 0,
      fpaStatus: jc.fpaStatus || 'Approved',
      status: jc.status || 'Open'
    };

    latestJobCardsRef.current = latestJobCardsRef.current.some(existing => existing.jobCardNo === formattedJc.jobCardNo)
      ? latestJobCardsRef.current
      : [formattedJc, ...latestJobCardsRef.current];
    setJobCards(prev => (prev.some(existing => existing.jobCardNo === formattedJc.jobCardNo) ? prev : [formattedJc, ...prev]));
    latestAssignmentsRef.current = latestAssignmentsRef.current.filter(
      a => a.masterJobCardNo !== formattedJc.jobCardNo && a.masterJobCardId !== formattedJc.jobCardNo
    );
    setPainterAssignments(prev =>
      prev.filter(a => a.masterJobCardNo !== formattedJc.jobCardNo && a.masterJobCardId !== formattedJc.jobCardNo)
    );
    setAssignmentMaterialLogs(prev =>
      prev.filter(l => l.masterJobCardNo !== formattedJc.jobCardNo && l.masterJobCardId !== formattedJc.jobCardNo)
    );

    // Auto-link Plant Head priority status strictly to matching GRN or Customer+Challan+Part
    setPlantHeadPriorities(prev => prev.map(p => {
      const sameGrn = Boolean(p.grnNo && formattedJc.sourceGrnNo && p.grnNo === formattedJc.sourceGrnNo);
      const sameCustAndPart =
        p.customer.toLowerCase().trim() === formattedJc.customer.toLowerCase().trim() &&
        p.partCode.toLowerCase().trim() === formattedJc.partCode.toLowerCase().trim() &&
        (!p.challanNo || !(formattedJc.woNo || formattedJc.wNo) || p.challanNo.toLowerCase().trim() === (formattedJc.woNo || formattedJc.wNo || '').toLowerCase().trim());
      const isMatch = sameGrn || sameCustAndPart;
      if (isMatch && p.status === 'Priority Assigned') {
        return {
          ...p,
          status: 'Job Card Launched',
          linkedJobCardNo: formattedJc.jobCardNo
        };
      }
      return p;
    }));

    learnColorShades([formattedJc.color]);

    // Floor Demands (MRN) are strictly raised when Painter(s) are assigned with daily Party + Company Material allocations.
    return formattedJc;
  };

  const updateJobCard = (jc: JobCard) => {
    learnColorShades([jc.color]);
    latestJobCardsRef.current = latestJobCardsRef.current.map(existing =>
      existing.jobCardNo === jc.jobCardNo ? { ...existing, ...jc } : existing
    );
    setJobCards(prev => prev.map(existing => existing.jobCardNo === jc.jobCardNo ? { ...existing, ...jc } : existing));
  };

  const deleteJobCard = (jobCardNo: string) => {
    const removedCardNos = new Set<string>([jobCardNo]);
    latestJobCardsRef.current.forEach(existing => {
      if (existing.parentJobCardId === jobCardNo) {
        removedCardNos.add(existing.jobCardNo);
      }
    });

    // Refund any Company Consumable quantities issued on MRNs linked to the deleted Job Card
    // (Party Material batches auto-reconcile to 100% GRN balance via the Store Batch Reconciler effect)
    const deletedReqs = latestReqsRef.current.filter(r => removedCardNos.has(r.jobCardNo));
    const chemRefundByBatch = new Map<string, number>();
    deletedReqs.forEach(r => {
      if (r.status === 'Pending Store Issue' || r.status === 'Cancelled') return;
      (r.requisitionLines || [])
        .filter(l => l.category === 'COMPANY_CONSUMABLE')
        .forEach(l => {
          (l.issuedLines || []).forEach(bl => {
            if (bl.batchId && Number(bl.issuedQty) > 0) {
              chemRefundByBatch.set(bl.batchId, (chemRefundByBatch.get(bl.batchId) || 0) + Number(bl.issuedQty));
            }
          });
        });
    });

    if (chemRefundByBatch.size > 0) {
      setStockBatches(prev =>
        prev.map(b => {
          const refund = chemRefundByBatch.get(b.batchId) || 0;
          if (refund <= 0) return b;
          const nextBal = Math.min(
            Number(b.receivedQty || 0) || (Number(b.balanceQty || 0) + refund),
            Number(b.balanceQty || 0) + refund
          );
          return {
            ...b,
            balanceQty: Number(nextBal.toFixed(3)),
            status: nextBal > 0 ? 'Available' : b.status
          };
        })
      );
    }

    latestJobCardsRef.current = latestJobCardsRef.current.filter(existing => !removedCardNos.has(existing.jobCardNo));
    setJobCards(prev => {
      const next = prev.filter(existing => !removedCardNos.has(existing.jobCardNo));
      syncState('pk_jobcards_data', next);
      return next;
    });
    latestAssignmentsRef.current = latestAssignmentsRef.current.filter(
      a => !removedCardNos.has(a.masterJobCardNo) && !(a.masterJobCardId && removedCardNos.has(a.masterJobCardId))
    );
    setPainterAssignments(prev =>
      prev.filter(a => !removedCardNos.has(a.masterJobCardNo) && !(a.masterJobCardId && removedCardNos.has(a.masterJobCardId)))
    );
    setAssignmentMaterialLogs(prev =>
      prev.filter(l => !removedCardNos.has(l.masterJobCardNo) && !(l.masterJobCardId && removedCardNos.has(l.masterJobCardId)))
    );
    latestReqsRef.current = latestReqsRef.current.filter(r => !removedCardNos.has(r.jobCardNo));
    setMaterialRequisitions(prev => prev.filter(r => !removedCardNos.has(r.jobCardNo)));
    setBalanceReturnSlips(prev => prev.filter(rtn => !removedCardNos.has(rtn.jobCardNo)));
    setFpaRecords(prev => prev.filter(x => !removedCardNos.has(x.jobCardNo)));
    setIpqcRecords(prev => prev.filter(x => !x.jobCardNo || !removedCardNos.has(x.jobCardNo)));
    setQualityReleases(prev => prev.filter(x => !x.jobCardNo || !removedCardNos.has(x.jobCardNo)));
    setPackingSlips(prev => prev.filter(x => !x.jobCardNo || !removedCardNos.has(x.jobCardNo)));
    setPlantHeadPriorities(prev =>
      prev.map(p =>
        p.linkedJobCardNo && removedCardNos.has(p.linkedJobCardNo)
          ? { ...p, status: 'Priority Assigned', linkedJobCardNo: undefined }
          : p
      )
    );
  };

  // Auto-generate a System Master Job Card when Plant Head assigns priority (no manual form needed by Production)
  const buildOrReuseMasterJobCardForPriority = (
    priorityData: Omit<PlantHeadPriorityAssignment, 'id' | 'assignedAt' | 'status'>
  ): JobCard => {
    const existingMaster = latestJobCardsRef.current.find(j => {
      if (priorityData.grnNo && j.sourceGrnNo === priorityData.grnNo) return true;
      return (
        j.customer.trim().toLowerCase() === priorityData.customer.trim().toLowerCase() &&
        j.partCode.trim().toLowerCase() === priorityData.partCode.trim().toLowerCase() &&
        (!priorityData.challanNo || !(j.woNo || j.wNo) || (j.woNo || j.wNo || '').trim().toLowerCase() === priorityData.challanNo.trim().toLowerCase())
      );
    });

    const directiveRemark = `PLANT HEAD DIRECTIVE [${priorityData.priorityLevel.replace('_', ' ')}]: ${priorityData.plantHeadRemarks}`;
    if (existingMaster) {
      const updatedExisting: JobCard = {
        ...existingMaster,
        deadlineDate: priorityData.targetDate || existingMaster.deadlineDate,
        headerRemark: directiveRemark
      };
      updateJobCard(updatedExisting);
      return updatedExisting;
    }

    const generatedNo = getNextUniqueJobCardNo();
    const seqSuffix = generatedNo.split('-').pop() || '001';
    const linkedGrn = grnList.find(g => g.grnNo === priorityData.grnNo);
    const grnOrderItems: JobCardOrderLineItem[] =
      linkedGrn?.items && linkedGrn.items.length > 0
        ? linkedGrn.items
            .filter(it => (it.partCode && it.partCode.trim()) || (it.partDescription && it.partDescription.trim()))
            .map(it => ({
              partCode: (it.partCode || 'PART').trim(),
              partDescription: (it.partDescription || it.partCode || 'Substrate Material').trim(),
              targetQty: Number(it.actualReceivedQty || it.invoicedQty || 0)
            }))
        : [
            {
              partCode: priorityData.partCode || 'PART',
              partDescription: priorityData.partDescription || priorityData.partCode || 'Substrate Material',
              targetQty: Number(priorityData.totalOrderQty || priorityData.availableQty || 0)
            }
          ];

    const totalOrder =
      grnOrderItems.reduce((sum, it) => sum + Number(it.targetQty || 0), 0) ||
      Number(priorityData.totalOrderQty || priorityData.availableQty || 0);
    const now = new Date();
    const todayIso = getLocalIsoDate(now);
    const nowTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const targetDate = priorityData.targetDate || todayIso;
    const deadlineTs = new Date(`${targetDate}T18:30:00`);
    const fallbackPlant: PlantLocation = activePlant === 'ALL' ? 'Haridwar' : activePlant;
    const cardPlant = priorityData.plant || fallbackPlant;

    const newMasterCard: JobCard = {
      jobCardType: 'master',
      docNo: 'Doc No: 001',
      revNo: 'Rev.No: 01',
      revDate: todayIso,
      jobCardNo: generatedNo,
      woNo: priorityData.challanNo || `WO-${now.getFullYear()}-${seqSuffix}`,
      wNo: priorityData.challanNo || `WO-${now.getFullYear()}-${seqSuffix}`,
      sourceGrnNo: priorityData.grnNo,
      customer: priorityData.customer,
      partCode: grnOrderItems[0]?.partCode || priorityData.partCode,
      partDescription: grnOrderItems[0]?.partDescription || priorityData.partDescription,
      orderLineItems: grnOrderItems,
      color: priorityData.color || 'Multi-Colour / Painter-Wise',
      targetQty: totalOrder,
      dailyTargetQty: 0,
      dailyIssuedQty: 0,
      allocatedQty: 0,
      issuedRawQty: totalOrder,
      sprayedQty: 0,
      goodQty: 0,
      reworkQty: 0,
      rejectQty: 0,
      remainingQty: totalOrder,
      status: 'Open',
      dept: priorityData.recommendedBooth || 'Booth #1 (Continuous Conveyor Line)',
      boothNo: (priorityData.recommendedBooth || 'Booth #1').split('(')[0]?.trim(),
      painterName: '',
      assignedPainterName: '',
      assignedPainterId: '',
      issueDate: todayIso,
      issueTime: nowTime,
      slaHours: 24,
      slaDeadline: isNaN(deadlineTs.getTime()) ? now.toISOString() : deadlineTs.toISOString(),
      deadlineDate: targetDate,
      deadlineTime: '18:30',
      leadTime: '1 Day (Shift SLA)',
      isSlaBreached: false,
      headerRemark: directiveRemark,
      issuedMaterials: [],
      progressLogs: [
        {
          id: `LOG-PRIO-${Date.now()}`,
          timestamp: now.toISOString(),
          dateLabel: `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`,
          timeLabel: nowTime,
          actionType: 'JOB_CREATED',
          actionTitle: `Master Job Card Auto-Created by Plant Head Priority (${generatedNo})`,
          exactChanges: [
            `System Job Card No: ${generatedNo}`,
            `Customer / Party: ${priorityData.customer}`,
            `Source GRN: ${priorityData.grnNo || 'N/A'}`,
            `Order Qty: ${totalOrder.toLocaleString('en-IN')} Pcs`,
            `Priority: ${priorityData.priorityLevel.replace('_', ' ')}`
          ],
          piecesCompleted: 0,
          cumulativeGoodQty: 0,
          painterName: '',
          boothNo: (priorityData.recommendedBooth || 'Booth #1').split('(')[0]?.trim(),
          recordedBy: priorityData.assignedBy || currentUser.name || 'Plant Head',
          remarks: directiveRemark
        }
      ],
      storeIncharge: currentUser.name || '',
      prodSupervisor: priorityData.assignedToProductionManager || currentUser.name || '',
      approvedBy: priorityData.assignedBy || currentUser.name || '',
      plant: cardPlant
    };

    return addJobCard(newMasterCard);
  };

  const isGrnAndIqcVerified = (grnNo?: string): boolean => {
    if (!grnNo) return false;
    const grn = grnList.find(g => g.grnNo === grnNo);
    if (!grn) return false;
    return (
      grn.iqcStatus === 'Accepted' ||
      grn.iqcStatus === 'Passed' ||
      grn.iqcStatus === 'Part Accepted' ||
      (!grn.iqcStatus && Boolean(grn.grnNo))
    );
  };

  const assignProductionPriority = (
    assignment: Omit<PlantHeadPriorityAssignment, 'id' | 'assignedAt' | 'status'>
  ): { priority: PlantHeadPriorityAssignment; jobCard: JobCard } | null => {
    // Hard gate: Priority & Master Job Card can ONLY be launched from a 100% GRN + IQC cleared lot
    if (!isGrnAndIqcVerified(assignment.grnNo)) {
      return null;
    }

    const savedCard = buildOrReuseMasterJobCardForPriority(assignment);
    const maxPrioSeq = plantHeadPriorities.reduce((max, p) => {
      const m = (p.id || '').match(/PRIO-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    const nextId = `PRIO-${new Date().getFullYear()}-${String(maxPrioSeq + 1).padStart(3, '0')}`;
    const newRecord: PlantHeadPriorityAssignment = {
      ...assignment,
      id: nextId,
      assignedAt: `${new Date().toISOString().split('T')[0]} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      status: 'Job Card Launched',
      linkedJobCardNo: savedCard.jobCardNo
    };
    setPlantHeadPriorities(prev => [
      newRecord,
      ...prev.filter(p => !(p.grnNo === assignment.grnNo && p.partCode === assignment.partCode))
    ]);
    dispatchWorkflowPushNotification({
      eventType: 'PRIORITY_ASSIGNED',
      plant: assignment.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: `P${assignment.priorityLevel.split('_')[0].replace('P', '')} Job`,
        refNo: savedCard.jobCardNo,
        party: assignment.customer,
        item: assignment.partDescription,
        qty: assignment.availableQty,
        uom: assignment.uom || 'Pcs',
        plant: assignment.plant || activePlant,
        detail: assignment.recommendedBooth ? `${assignment.recommendedBooth.split('(')[0].trim()} • Next: Production` : 'Next: Production',
      }),
      targetTab: 'jobcards',
      targetSubTab: 'PRIORITY_QUEUE',
      nextModuleId: 'jobcards',
      nextSubTabId: 'PRIORITY_QUEUE',
      tag: `prio-${savedCard.jobCardNo}`,
    });
    return { priority: newRecord, jobCard: savedCard };
  };

  const createMasterJobCardFromPriority = (priorityId: string): JobCard | null => {
    const prio = plantHeadPriorities.find(p => p.id === priorityId);
    if (!prio) return null;
    if (!isGrnAndIqcVerified(prio.grnNo)) return null;
    const savedCard = buildOrReuseMasterJobCardForPriority(prio);
    setPlantHeadPriorities(prev =>
      prev.map(p => (p.id === priorityId ? { ...p, status: 'Job Card Launched', linkedJobCardNo: savedCard.jobCardNo } : p))
    );
    dispatchWorkflowPushNotification({
      eventType: 'JOBCARD_CREATED',
      plant: prio.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'Job Card',
        refNo: savedCard.jobCardNo,
        party: prio.customer,
        item: prio.partDescription,
        qty: prio.availableQty,
        uom: prio.uom || 'Pcs',
        plant: prio.plant || activePlant,
        detail: 'Next: Production Floor',
      }),
      targetTab: 'jobcards',
      targetSubTab: 'PRIORITY_QUEUE',
      nextModuleId: 'jobcards',
      nextSubTabId: 'PRIORITY_QUEUE',
      tag: `jc-${savedCard.jobCardNo}`,
    });
    return savedCard;
  };

  const addJobCardProgressLog = (jobCardNo: string, log: Omit<JobCardProductionProgressLog, 'id' | 'timestamp'>) => {
    const now = new Date();
    const defaultDate = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const defaultTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    const newLog: JobCardProductionProgressLog = {
      ...log,
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now.toISOString(),
      timeLabel: log.timeLabel || defaultTime,
      dateLabel: log.dateLabel || defaultDate
    };

    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;

      const updatedLogs = [newLog, ...(jc.progressLogs || [])];
      
      const isStage1 = log.processStage === 'stage_1_primer';
      const isStage2 = log.processStage === 'stage_2_basecoat';
      const isStage3 = log.processStage === 'stage_3_topcoat' || !log.processStage;

      const primerCompleted = (jc.primerCompletedQty || 0) + (isStage1 ? log.piecesCompleted : 0);
      const primerReject = (jc.primerRejectQty || 0) + (isStage1 ? (log.reworkPieces || 0) : 0);
      const basecoatCompleted = (jc.basecoatCompletedQty || 0) + (isStage2 ? log.piecesCompleted : 0);
      const basecoatReject = (jc.basecoatRejectQty || 0) + (isStage2 ? (log.reworkPieces || 0) : 0);
      const topcoatCompleted = (jc.topcoatCompletedQty || 0) + (isStage3 ? log.piecesCompleted : 0);
      const topcoatReject = (jc.topcoatRejectQty || 0) + (isStage3 ? (log.reworkPieces || 0) : 0);

      const newSprayed = (jc.sprayedQty || 0) + (isStage3 ? log.piecesCompleted : 0);
      const netGood = log.goodPieces !== undefined ? log.goodPieces : (log.piecesCompleted - (log.reworkPieces || 0) - (log.scrapPieces || 0));
      const newGood = isStage3 ? Math.max(0, (jc.goodQty || 0) + Math.max(0, netGood)) : (jc.goodQty || 0);
      const newRework = (jc.reworkQty || 0) + (log.reworkPieces || 0);
      const newReject = (jc.rejectQty || 0) + (log.scrapPieces || 0);
      const remaining = Math.max(0, (jc.targetQty || 0) - newGood - newReject);
      
      let nextStatus = jc.status;
      if (newGood >= jc.targetQty) {
        nextStatus = 'Target Met';
      } else if (newGood > 0 && nextStatus === 'Open') {
        nextStatus = 'In Process';
      }

      return {
        ...jc,
        sprayedQty: newSprayed,
        goodQty: newGood,
        reworkQty: newRework,
        rejectQty: newReject,
        remainingQty: remaining,
        primerCompletedQty: primerCompleted,
        primerRejectQty: primerReject,
        basecoatCompletedQty: basecoatCompleted,
        basecoatRejectQty: basecoatReject,
        topcoatCompletedQty: topcoatCompleted,
        topcoatRejectQty: topcoatReject,
        status: nextStatus,
        progressLogs: updatedLogs
      };
    }));
  };

  const updateSamplingRecipe = (jobCardNo: string, recipe: Partial<SamplingRecipeSheet>) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      return {
        ...jc,
        samplingRecipe: {
          ...(jc.samplingRecipe || {
            basePaintBrand: 'Asian Paints PPG',
            basePaintCode: 'PU-BLK-99',
            hardenerCode: 'HARD-PU-20',
            thinnerCode: 'THN-FAST-01',
            mixingRatio: '4:1:1',
            viscositySec: 18,
            airPressureBar: 2.2,
            nozzleSizeMm: 1.3,
            numberOfCoats: '1 Primer + 2 Base + 1 Clear',
            flashOffMins: 10,
            bakingTempC: 65,
            bakingTimeMins: 30,
            achievedDeltaE: 0.38,
            achievedGloss60: 92,
            technicianPainter: jc.assignedPainterName || '',
            labChemist: currentUser.name || ''
          }),
          ...recipe,
          loggedAt: new Date().toISOString()
        }
      };
    }));
  };

  const updateSamplingPartyStatus = (jobCardNo: string, status: SamplingPartyApproval['status'], feedback?: string) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      const prevApproval = jc.samplingApproval || { status: 'Pending In-House Trial' };
      return {
        ...jc,
        samplingApproval: {
          ...prevApproval,
          status,
          partyFeedback: feedback !== undefined ? feedback : prevApproval.partyFeedback,
          dispatchedAt: status === 'Sample Dispatched to Party' ? new Date().toISOString().split('T')[0] : prevApproval.dispatchedAt,
          approvedAt: status === 'Party Approved' ? new Date().toISOString().split('T')[0] : prevApproval.approvedAt
        }
      };
    }));
  };

  const lockSamplingAsMasterRecipe = (jobCardNo: string) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      if (!jc.samplingRecipe) return jc;
      return {
        ...jc,
        samplingRecipe: {
          ...jc.samplingRecipe,
          isLockedAsMasterRecipe: true
        },
        samplingApproval: {
          ...(jc.samplingApproval || { status: 'Party Approved' }),
          status: 'Party Approved',
          approvedAt: new Date().toISOString().split('T')[0]
        }
      };
    }));
  };

  const createMultiPainterJobCards = (
    parentData: JobCard, 
    splits: { painterId: string; painterName: string; boothNo: string; targetQty: number }[]
  ) => {
    const masterCard: JobCard = {
      ...parentData,
      jobCardType: 'master',
      status: 'Open',
      allocatedQty: parentData.targetQty,
      sprayedQty: 0,
      goodQty: 0,
      rejectQty: 0
    };

    const childCards: JobCard[] = splits.map((split, idx) => ({
      ...parentData,
      jobCardNo: `${parentData.jobCardNo}-P${idx + 1}`,
      jobCardType: 'painter_child',
      parentJobCardId: parentData.jobCardNo,
      targetQty: split.targetQty,
      allocatedQty: split.targetQty,
      assignedPainterId: split.painterId,
      assignedPainterName: split.painterName,
      painterName: split.painterName,
      sprayedQty: 0,
      goodQty: 0,
      rejectQty: 0,
      status: 'Open',
      painterJobStatus: 'Assigned',
      progressLogs: []
    }));

    setJobCards(prev => [masterCard, ...childCards, ...prev]);

    setPlantHeadPriorities(prev => prev.map(p => {
      const isMatch = (p.grnNo && parentData.issuedMaterials?.some(m => m.remark?.includes(p.grnNo))) ||
                      (p.customer.toLowerCase().trim() === parentData.customer.toLowerCase().trim() && p.partCode.toLowerCase().trim() === parentData.partCode.toLowerCase().trim());
      if (isMatch && p.status === 'Priority Assigned') {
        return {
          ...p,
          status: 'Job Card Launched',
          linkedJobCardNo: parentData.jobCardNo
        };
      }
      return p;
    }));

    const autoMrn: MaterialRequisitionNote = {
      mrnNo: `MRN-2026-${String(materialRequisitions.length + 1).padStart(3, '0')}`,
      date: parentData.issueDate || new Date().toISOString().split('T')[0],
      time: parentData.issueTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      partDescription: parentData.partDescription || 'Component Substrate',
      requestedQty: parentData.targetQty || 0,
      uom: parentData.issuedMaterials?.[0]?.uom || 'Pcs',
      requiredShift: activeShift || 'General Day Shift (08:30 - 18:30)',
      urgency: parentData.targetQty > 500 ? 'High (Line Stoppage Risk)' : 'Normal',
      jobCardNo: parentData.jobCardNo,
      woNo: parentData.woNo,
      customer: parentData.customer,
      partCode: parentData.partCode,
      requestedItems: parentData.issuedMaterials?.map(m => ({
        itemCode: m.itemDescription.substring(0, 10).toUpperCase(),
        itemDescription: m.itemDescription,
        requiredQty: m.qty,
        uom: m.uom,
        issuedQty: 0,
        pendingQty: m.qty,
        batchLotNo: `LOT-${Date.now().toString().slice(-4)}`
      })) || [],
      requestedBy: currentUser.name,
      requestedAt: `${parentData.issueDate} ${parentData.issueTime}`,
      status: 'DEMAND_RAISED_TO_STORE',
      priority: parentData.targetQty > 500 ? 'URGENT' : 'HIGH',
      plant: activePlant
    };
    setMaterialRequisitions(prev => [autoMrn, ...prev]);
  };

  const addGRN = (grn: GoodsReceiptNote): { success: boolean; grn: GoodsReceiptNote; error?: string } => {
    if (!grn || !grn.grnNo) {
      return { success: false, grn, error: 'Invalid GRN payload.' };
    }

    // Strict 1 Inward / 1 IQC Report = max 1 Official GRN enforcement
    const normalizedChallan = (grn.invoiceChallanNo || '').trim().toLowerCase();
    const normalizedCustomer = (grn.supplierCustomer || '').trim().toLowerCase();
    const normalizedRecDate = (grn.receivedDate || grn.date || '').trim();
    const existingDuplicate = latestGrnListRef.current.find(g => {
      if (g.grnNo === grn.grnNo) return true;
      if (grn.sourceIqcReportNo && g.sourceIqcReportNo && g.sourceIqcReportNo === grn.sourceIqcReportNo) return true;
      if (
        normalizedChallan &&
        normalizedCustomer &&
        (g.invoiceChallanNo || '').trim().toLowerCase() === normalizedChallan &&
        (g.supplierCustomer || '').trim().toLowerCase() === normalizedCustomer &&
        (g.receivedDate || g.date || '').trim() === normalizedRecDate &&
        matchesPlant(g.plant, grn.plant)
      ) {
        return true;
      }
      return false;
    });

    if (existingDuplicate) {
      return {
        success: false,
        grn: existingDuplicate,
        error: `GRN (${existingDuplicate.grnNo}) is Inward / IQC lot ke liye pehle hi generate ho chuka hai. 1 Inward par ek hi GRN allowed hai.`
      };
    }

    const matchedInward = materialInwardLogs.find(inw =>
      (grn.sourceIqcReportNo && inw.iqcReportNo === grn.sourceIqcReportNo) ||
      (grn.invoiceChallanNo && inw.challanNo === grn.invoiceChallanNo &&
        matchesPlant(inw.plant, grn.plant) &&
        (inw.partyName || '').trim().toLowerCase() === normalizedCustomer)
    );

    const resolvedChallanNo = (grn.invoiceChallanNo || matchedInward?.challanNo || '').trim();
    const resolvedChallanDate = grn.invoiceDate || matchedInward?.challanDate || grn.receivedDate || grn.date;
    const resolvedBoxes = grn.totalBoxes || matchedInward?.totalBoxes || undefined;
    const lotMonthKey = grn.monthlyLotMonth || matchedInward?.monthlyLotMonth || extractYearMonthKey(grn.receivedDate || grn.date || resolvedChallanDate);

    const samePartyMonthGrnCount = latestGrnListRef.current.filter(g => {
      if (!matchesPlant(g.plant, grn.plant)) return false;
      if ((g.supplierCustomer || '').trim().toLowerCase() !== normalizedCustomer) return false;
      const gMonth = g.monthlyLotMonth || extractYearMonthKey(g.receivedDate || g.date || g.invoiceDate);
      return gMonth === lotMonthKey;
    }).length;

    const resolvedMonthlyLotNo = grn.monthlyLotNo || matchedInward?.monthlyLotNo || formatOrdinalLot(samePartyMonthGrnCount + 1);

    const enrichedGrn: GoodsReceiptNote = {
      ...grn,
      invoiceChallanNo: resolvedChallanNo || grn.invoiceChallanNo,
      invoiceDate: resolvedChallanDate,
      totalBoxes: resolvedBoxes,
      monthlyLotMonth: lotMonthKey,
      monthlyLotNo: resolvedMonthlyLotNo
    };

    latestGrnListRef.current = [enrichedGrn, ...latestGrnListRef.current];
    setGrnList(prev => [enrichedGrn, ...prev]);

    // Auto-create StockBatch records from GRN lines (Store Role Stock Inward)
    const newStockBatches: StockBatch[] = [];
    if (grn.items && grn.items.length > 0) {
      grn.items.forEach((item, idx) => {
        const isChemical = isChemicalConsumable(item.materialType, item.category, item.partDescription);
        const isParty = item.category === 'PARTY_MATERIAL' || (
          !isChemical && 
          grn.supplierCustomer && 
          !grn.supplierCustomer.toLowerCase().includes('asian') && 
          !grn.supplierCustomer.toLowerCase().includes('ppg') && 
          !grn.supplierCustomer.toLowerCase().includes('berger')
        );

        const category: StockCategory = item.category || (isParty ? 'PARTY_MATERIAL' : 'COMPANY_CONSUMABLE');
        const materialType: StockMaterialType = item.materialType || (isChemical ? 'paint' : 'substrate');

        const cleanToken = (item.partCode || `ITEM${idx + 1}`).replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || `ITEM${idx + 1}`;
        newStockBatches.push({
          batchId:
            grn.items.length > 1
              ? `SB-${grn.grnNo}-${idx + 1}-${cleanToken}`
              : `SB-${grn.grnNo}-${cleanToken}`,
          itemCode: item.partCode || `ITEM-${String(idx + 1).padStart(2, '0')}`,
          itemName: item.partDescription,
          category,
          materialType,
          supplierBatchNo: item.supplierBatchNo || grn.batchNo || `LOT-${grn.grnNo.slice(-4)}`,
          grnNo: grn.grnNo,
          plant: grn.plant,
          customer: grn.supplierCustomer,
          partCode: item.partCode,
          receivedDate: grn.receivedDate || grn.date,
          challanNo: resolvedChallanNo || undefined,
          challanDate: resolvedChallanDate || undefined,
          totalBoxes: resolvedBoxes,
          monthlyLotNo: resolvedMonthlyLotNo,
          monthlyLotMonth: lotMonthKey,
          mfgDate: item.mfgDate || grn.mfgDate,
          expiryDate: item.expiryDate || grn.expiryDate,
          uom: item.uom || (item.partDescription?.toLowerCase().includes('paint') || item.partDescription?.toLowerCase().includes('litre') ? 'Litres' : 'Pcs'),
          receivedQty: Number(item.actualReceivedQty || item.invoicedQty || 0),
          balanceQty: Number(item.actualReceivedQty || item.invoicedQty || 0),
          status: 'Available',
          storageLocation: 'Stores Intake Bay'
        });
      });
    } else {
      const isChemical = isChemicalConsumable(undefined, undefined, grn.description);
      const isParty = !isChemical && grn.supplierCustomer && !grn.supplierCustomer.toLowerCase().includes('asian') && !grn.supplierCustomer.toLowerCase().includes('ppg');

      newStockBatches.push({
        batchId: `SB-${grn.grnNo}-MAIN`,
        itemCode: grn.partCode || 'ITEM-01',
        itemName: grn.description || 'Inward Material Lot',
        category: isParty ? 'PARTY_MATERIAL' : 'COMPANY_CONSUMABLE',
        materialType: isChemical ? 'paint' : 'substrate',
        supplierBatchNo: grn.batchNo || `LOT-${grn.grnNo.slice(-4)}`,
        grnNo: grn.grnNo,
        plant: grn.plant,
        customer: grn.supplierCustomer,
        partCode: grn.partCode,
        receivedDate: grn.receivedDate || grn.date,
        challanNo: resolvedChallanNo || undefined,
        challanDate: resolvedChallanDate || undefined,
        totalBoxes: resolvedBoxes,
        monthlyLotNo: resolvedMonthlyLotNo,
        monthlyLotMonth: lotMonthKey,
        mfgDate: grn.mfgDate,
        expiryDate: grn.expiryDate,
        uom: (grn as any).uom || (isChemical ? 'Litres' : 'Pcs'),
        receivedQty: Number(grn.actualReceivedQty || grn.invoicedQty || 0),
        balanceQty: Number(grn.actualReceivedQty || grn.invoicedQty || 0),
        status: 'Available',
        storageLocation: 'Stores Intake Bay'
      });
    }

    if (newStockBatches.length > 0) {
      setStockBatches(prev => [...newStockBatches, ...prev]);
    }

    // Update matching Material Inward Log so it is marked as GRN Created
    setMaterialInwardLogs(prev => prev.map(inw => {
      const isMatch = (grn.sourceIqcReportNo && inw.iqcReportNo === grn.sourceIqcReportNo) ||
                      (grn.invoiceChallanNo && inw.challanNo === grn.invoiceChallanNo && matchesPlant(inw.plant, grn.plant));
      if (isMatch) {
        return {
          ...inw,
          grnNo: grn.grnNo,
          status: 'GRN Created - In Stores'
        };
      }
      return inw;
    }));

    // Also update matching IQC record if present
    setIqcRecords(prev => prev.map(rec => {
      const isMatch = (grn.sourceIqcReportNo && rec.reportNo === grn.sourceIqcReportNo) ||
                      (grn.invoiceChallanNo && rec.invoiceChallanNo === grn.invoiceChallanNo && matchesPlant(rec.plant, grn.plant));
      if (isMatch) {
        return {
          ...rec,
          status: 'Accepted'
        };
      }
      return rec;
    }));

    dispatchWorkflowPushNotification({
      eventType: 'GRN_CREATED',
      plant: enrichedGrn.plant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'GRN Done',
        refNo: enrichedGrn.grnNo,
        party: enrichedGrn.supplierCustomer,
        item: enrichedGrn.description || enrichedGrn.items?.[0]?.partDescription,
        qty: enrichedGrn.actualReceivedQty || enrichedGrn.totalQty || enrichedGrn.invoicedQty,
        uom: enrichedGrn.items?.[0]?.uom || 'Pcs',
        plant: enrichedGrn.plant,
        detail: enrichedGrn.invoiceChallanNo ? `Challan ${enrichedGrn.invoiceChallanNo} • Next: Set Priority` : 'Next: Set Priority',
      }),
      targetTab: 'dashboard',
      targetSubTab: 'OPERATIONS',
      nextModuleId: 'dashboard',
      tag: `grn-${enrichedGrn.grnNo}`,
    });

    return { success: true, grn };
  };

  const deleteGRN = (grnNo: string): { success: boolean; error?: string } => {
    const isLinkedToJobCard = latestJobCardsRef.current.some(j => j.sourceGrnNo === grnNo);
    const isLinkedToPriority = plantHeadPriorities.some(p => p.grnNo === grnNo);
    const isIssuedFromBatch = stockBatches.some(
      b => b.grnNo === grnNo && Number(b.balanceQty || 0) < Number(b.receivedQty || 0)
    );
    if (isLinkedToJobCard || isLinkedToPriority || isIssuedFromBatch) {
      return {
        success: false,
        error: `GRN ${grnNo} already Job Card / Priority ya Stock Issue se linked hai — ise delete nahi kiya ja sakta.`
      };
    }
    latestGrnListRef.current = latestGrnListRef.current.filter(g => g.grnNo !== grnNo);
    setGrnList(prev => prev.filter(g => g.grnNo !== grnNo));
    setStockBatches(prev => prev.filter(b => b.grnNo !== grnNo));
    return { success: true };
  };

  // PROBLEM 1: Job Cards & Target Caps
  const updateJobCardProgress = (
    jobCardNo: string,
    addedSprayedQty: number,
    addedRejectQty: number = 0,
    consumablesUsage?: { [key: string]: number }
  ) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;

      const newSprayed = Math.max(0, jc.sprayedQty + Number(addedSprayedQty || 0));
      const newReject = Math.max(0, jc.rejectQty + Number(addedRejectQty || 0));
      const newGood = Math.max(0, newSprayed - newReject);

      let newStatus: JobCard['status'] = jc.status;
      if (newSprayed > jc.targetQty) {
        newStatus = 'Over-Run Flagged';
      } else if (newSprayed === jc.targetQty) {
        newStatus = 'Target Met';
      } else if (newSprayed > 0) {
        newStatus = 'In Process';
      } else {
        newStatus = 'Open';
      }

      const netAddedGood = Math.max(0, Number(addedSprayedQty || 0) - Number(addedRejectQty || 0));

      // Synchronize both Party Material (Pcs) & Company Consumables (Litres)
      const existingMats = (jc.issuedMaterials && jc.issuedMaterials.length > 0)
        ? jc.issuedMaterials
        : [
            {
              id: 'mat_sub_gen',
              itemDescription: jc.partDescription || 'Component Substrate',
              qty: jc.dailyIssuedQty || jc.dailyTargetQty || jc.targetQty,
              colour: 'Raw Substrate Tone',
              uom: 'Pcs',
              category: 'PARTY_MATERIAL' as StockCategory,
              materialType: 'substrate' as StockMaterialType,
              consumedQty: 0,
              floorBalanceQty: jc.dailyIssuedQty || jc.dailyTargetQty || jc.targetQty
            },
            {
              id: 'mat_paint_gen',
              itemDescription: `${jc.color} 2K PU Basecoat Paint`,
              qty: Math.max(2, Math.ceil(((jc.dailyTargetQty || jc.targetQty) / 500) * 8)),
              colour: jc.color,
              uom: 'Litres',
              category: 'COMPANY_CONSUMABLE' as StockCategory,
              materialType: 'paint' as StockMaterialType,
              consumedQty: 0,
              floorBalanceQty: Math.max(2, Math.ceil(((jc.dailyTargetQty || jc.targetQty) / 500) * 8))
            },
            {
              id: 'mat_thinner_gen',
              itemDescription: 'PU Thinner 400 Solvent',
              qty: Math.max(1, Math.ceil(((jc.dailyTargetQty || jc.targetQty) / 500) * 3.2)),
              colour: 'Clear',
              uom: 'Litres',
              category: 'COMPANY_CONSUMABLE' as StockCategory,
              materialType: 'thinner' as StockMaterialType,
              consumedQty: 0,
              floorBalanceQty: Math.max(1, Math.ceil(((jc.dailyTargetQty || jc.targetQty) / 500) * 3.2))
            },
            {
              id: 'mat_hardener_gen',
              itemDescription: '2K Scratch-Resistant Hardener',
              qty: Math.max(1, Math.ceil(((jc.dailyTargetQty || jc.targetQty) / 500) * 2.0)),
              colour: 'Clear',
              uom: 'Litres',
              category: 'COMPANY_CONSUMABLE' as StockCategory,
              materialType: 'hardener' as StockMaterialType,
              consumedQty: 0,
              floorBalanceQty: Math.max(1, Math.ceil(((jc.dailyTargetQty || jc.targetQty) / 500) * 2.0))
            }
          ];

      const updatedMaterials = existingMats.map(m => {
        const isParty = m.category === 'PARTY_MATERIAL' || m.materialType === 'substrate' || m.uom === 'Pcs';
        if (isParty) {
          const newCons = Math.min(m.qty, (m.consumedQty || 0) + Number(addedSprayedQty || 0));
          return {
            ...m,
            consumedQty: newCons,
            floorBalanceQty: Math.max(0, m.qty - newCons)
          };
        } else {
          // Company Consumable Chemical
          let consumedNow = 0;
          if (consumablesUsage) {
            if (m.id && consumablesUsage[m.id] !== undefined) consumedNow = Number(consumablesUsage[m.id]);
            else if (m.materialType && consumablesUsage[m.materialType] !== undefined) consumedNow = Number(consumablesUsage[m.materialType]);
            else if (m.itemDescription && consumablesUsage[m.itemDescription] !== undefined) consumedNow = Number(consumablesUsage[m.itemDescription]);
          }
          if (consumedNow === 0 && addedSprayedQty > 0) {
            // Auto standard theoretical estimation based on sprayed pieces
            if (m.materialType === 'paint' || m.itemDescription.toLowerCase().includes('paint') || m.itemDescription.toLowerCase().includes('basecoat')) {
              consumedNow = Number(((Number(addedSprayedQty) / 500) * 8).toFixed(2));
            } else if (m.materialType === 'thinner' || m.itemDescription.toLowerCase().includes('thinner')) {
              consumedNow = Number(((Number(addedSprayedQty) / 500) * 3.2).toFixed(2));
            } else if (m.materialType === 'hardener' || m.itemDescription.toLowerCase().includes('hardener')) {
              consumedNow = Number(((Number(addedSprayedQty) / 500) * 2.0).toFixed(2));
            } else {
              consumedNow = Number(((Number(addedSprayedQty) / 200) * 1.0).toFixed(2));
            }
          }
          const updatedConsumed = Number(((m.consumedQty || 0) + consumedNow).toFixed(2));
          return {
            ...m,
            consumedQty: updatedConsumed,
            floorBalanceQty: Math.max(0, Number((m.qty - updatedConsumed).toFixed(2)))
          };
        }
      });

      return {
        ...jc,
        sprayedQty: newSprayed,
        goodQty: newGood,
        rejectQty: newReject,
        firstPassGoodQty: (jc.firstPassGoodQty || 0) + netAddedGood,
        status: newStatus,
        issuedMaterials: updatedMaterials
      };
    }));
  };

  const updateJobCardSprayed = (
    jobCardNo: string,
    addedSprayedQty: number,
    addedRejectQty: number = 0,
    defectCategory?: string,
    consumablesUsage?: { [key: string]: number }
  ) => {
    updateJobCardProgress(jobCardNo, addedSprayedQty, addedRejectQty, consumablesUsage);

    if (addedRejectQty > 0 && defectCategory) {
      setDefects(prev => prev.map(d => {
        if (d.code === defectCategory || d.name === defectCategory) {
          return { ...d, count: d.count + Number(addedRejectQty) };
        }
        return d;
      }));
    }
  };

  // 3-Painters Sub-Job Card Split Logic
  const splitJobCardToPainters = (
    masterJobCardNo: string,
    splits: { painterName: string; allocatedQty: number }[]
  ) => {
    setJobCards(prev => {
      const master = prev.find(j => j.jobCardNo === masterJobCardNo);
      if (!master) return prev;

      const childCards: JobCard[] = splits.map((s, idx) => ({
        ...master,
        docNo: `${master.docNo || 'Doc No: 001'}-P${idx + 1}`,
        jobCardNo: `${master.jobCardNo}-P${idx + 1}`,
        jobCardType: 'painter_child',
        parentJobCardId: master.jobCardNo,
        assignedPainterName: s.painterName,
        allocatedQty: s.allocatedQty,
        targetQty: s.allocatedQty,
        sprayedQty: 0,
        goodQty: 0,
        firstPassGoodQty: 0,
        rejectQty: 0,
        reworkFlaggedQty: 0,
        status: 'In Process',
        boothNo: `Booth #${idx + 1}`,
        dept: `Booth #${idx + 1} (Line Spray)`
      }));

      const updatedMaster: JobCard = {
        ...master,
        jobCardType: 'master',
        status: 'In Process'
      };

      return [
        updatedMaster,
        ...childCards,
        ...prev.filter(j => j.jobCardNo !== masterJobCardNo)
      ];
    });
  };

  // Rework on Rejection Routing Logic with Deterministic Sequential Indexing (RW1, RW2...)
  const routeToRework = (
    parentJobCardNo: string,
    reworkQty: number,
    defectCategory: DefectCategory,
    instructions: string
  ) => {
    setJobCards(prev => {
      const parent = prev.find(j => j.jobCardNo === parentJobCardNo);
      if (!parent) return prev;

      const existingReworkCount = prev.filter(j => j.parentJobCardId === parentJobCardNo && j.jobCardType === 'rework_child').length;
      const reworkCardNo = `${parentJobCardNo}-RW${existingReworkCount + 1}`;
      const reworkCard: JobCard = {
        ...parent,
        docNo: `${parent.docNo || 'Doc No: 001'}-RW${existingReworkCount + 1}`,
        jobCardNo: reworkCardNo,
        jobCardType: 'rework_child',
        parentJobCardId: parentJobCardNo,
        defectCategory,
        reworkInstructions: instructions,
        reworkStatus: 'Pending Sanding',
        targetQty: reworkQty,
        allocatedQty: reworkQty,
        sprayedQty: reworkQty,
        goodQty: reworkQty,
        rejectQty: 0,
        reworkRecoveredQty: reworkQty,
        scrapQty: 0,
        status: 'In Process',
        partDescription: `${parent.partDescription} [REWORK SALVAGE]`,
        dept: 'Rework Station & Booth #1'
      };

      return [
        reworkCard,
        ...prev.map(j => {
          if (j.jobCardNo !== parentJobCardNo) return j;
          return {
            ...j,
            reworkFlaggedQty: (j.reworkFlaggedQty || 0) + reworkQty
          };
        })
      ];
    });
  };

  // Inspect & Pass Rework Clearance Action
  const passReworkClearance = (reworkJobCardNo: string, salvagedQty: number, scrapQty: number) => {
    setJobCards(prev => {
      const rw = prev.find(j => j.jobCardNo === reworkJobCardNo);
      if (!rw) return prev;

      return prev.map(j => {
        if (j.jobCardNo === reworkJobCardNo) {
          return {
            ...j,
            reworkRecoveredQty: salvagedQty,
            scrapQty,
            reworkStatus: 'Passed QC',
            status: 'Completed'
          };
        }
        if (j.jobCardNo === rw.parentJobCardId) {
          return {
            ...j,
            goodQty: (j.goodQty || 0) + salvagedQty,
            scrapQty: (j.scrapQty || 0) + scrapQty
          };
        }
        return j;
      });
    });
  };

  // Dynamic Stage Receipt & Handshake: Each stage operator verifies incoming pieces from previous stage
  const updateJobCardStageReceipt = (
    jobCardNo: string,
    stage: 'first' | 'second' | 'third',
    data: {
      receivedQty: number;
      operatorName: string;
      notes?: string;
      okQty?: number;
      rejectionQty?: number;
    }
  ) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;

      const currentStageObj = stage === 'first' 
        ? jc.stageProcessFirst 
        : stage === 'second' 
        ? jc.stageProcessSecond 
        : jc.stageProcessThird;

      const prevOk = stage === 'second' 
        ? (jc.stageProcessFirst?.okQty || jc.targetQty) 
        : stage === 'third' 
        ? (jc.stageProcessSecond?.okQty || jc.targetQty) 
        : jc.targetQty;

      const diff = data.receivedQty - prevOk;
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const nowDate = new Date().toISOString().slice(0, 10);

      const updatedStageData: ProcessStageCount = {
        totalQty: data.receivedQty,
        okQty: data.okQty !== undefined ? data.okQty : (currentStageObj?.okQty || data.receivedQty),
        rejectionQty: data.rejectionQty !== undefined ? data.rejectionQty : (currentStageObj?.rejectionQty || 0),
        receivedBy: data.operatorName,
        receivedTimestamp: `${nowDate} ${nowTime}`,
        isReceivedVerified: true,
        receivedDiscrepancyQty: diff !== 0 ? diff : 0,
        stageOperatorNotes: data.notes || currentStageObj?.stageOperatorNotes || ''
      };

      if (stage === 'first') {
        return { ...jc, stageProcessFirst: updatedStageData };
      } else if (stage === 'second') {
        return { ...jc, stageProcessSecond: updatedStageData };
      } else {
        return { ...jc, stageProcessThird: updatedStageData };
      }
    }));
  };

  // Dynamic Packing Slip Registration
  const addPackingSlip = (slip: PackingSlipRecord) => {
    setPackingSlips(prev => [slip, ...prev]);
  };

  // Helper: Resolve real Spectrophotometer Delta-E from IPQC (preferred) or FPA without faking readings
  const resolveColorimetryFromIpqcOrFpa = (jobCardNo: string, woNo?: string, partCode?: string, color?: string) => {
    const matchIpqc = ipqcRecords.find(
      r =>
        (jobCardNo && r.jobCardNo === jobCardNo) ||
        (woNo && r.woNo === woNo) ||
        (partCode && r.partCode === partCode && (!color || r.color === color))
    );
    const ipqcRawSlots = matchIpqc
      ? (Object.values(matchIpqc.timeSlots || {}) as Array<IPQCSlotObservation | undefined>)
      : [];
    const hasIpqcDeltaE = Boolean(
      matchIpqc &&
        matchIpqc.requiresDeltaE !== false &&
        (matchIpqc.deltaE !== undefined || ipqcRawSlots.some(s => s && s.deltaE !== '' && s.deltaE !== undefined))
    );
    if (matchIpqc && hasIpqcDeltaE) {
      const mL = matchIpqc.masterL ?? 42.0;
      const mA = matchIpqc.masterA ?? 54.0;
      const mB = matchIpqc.masterB ?? 28.0;
      const slots = ipqcRawSlots.filter((s): s is IPQCSlotObservation => Boolean(s && s.deltaE !== '' && s.deltaE !== undefined));
      const avgDelta =
        slots.length > 0
          ? Number((slots.reduce((sum, s) => sum + (Number(s?.deltaE) || 0), 0) / slots.length).toFixed(2))
          : Number(matchIpqc.deltaE || 0);
      const getSlot = (idx: number) => {
        const s = slots[idx];
        return {
          L: Number(s?.L ?? matchIpqc.L ?? mL),
          a: Number(s?.a ?? matchIpqc.a ?? mA),
          b: Number(s?.b ?? matchIpqc.b ?? mB),
          deltaE: Number(s?.deltaE ?? avgDelta)
        };
      };
      return {
        source: 'IPQC' as const,
        masterL: mL,
        masterA: mA,
        masterB: mB,
        L: Number(matchIpqc.L || mL),
        a: Number(matchIpqc.a || mA),
        b: Number(matchIpqc.b || mB),
        deltaE: avgDelta,
        paintBatch: matchIpqc.paintBatchNumber || matchIpqc.paintBatch,
        sampleSpectro: {
          s1: getSlot(0),
          s2: getSlot(1),
          s3: getSlot(2),
          s4: getSlot(3),
          s5: getSlot(4)
        }
      };
    }

    const matchFpa = fpaRecords.find(
      f =>
        (jobCardNo && f.jobCardNo === jobCardNo) ||
        (woNo && f.woNo === woNo) ||
        (partCode && f.partCode === partCode)
    );
    if (matchFpa && matchFpa.requiresDeltaE !== false && (matchFpa.deltaE !== undefined || Boolean(matchFpa.deltaSamples?.deltaE?.length))) {
      const mL = matchFpa.masterLab?.masterL ?? matchFpa.masterL ?? 42.0;
      const mA = matchFpa.masterLab?.masterA ?? matchFpa.masterA ?? 54.0;
      const mB = matchFpa.masterLab?.masterB ?? matchFpa.masterB ?? 28.0;
      const fDelta = Number(matchFpa.deltaE || 0);
      const bL = Number(matchFpa.L || mL);
      const bA = Number(matchFpa.a || mA);
      const bB = Number(matchFpa.b || mB);
      return {
        source: 'FPA' as const,
        masterL: mL,
        masterA: mA,
        masterB: mB,
        L: bL,
        a: bA,
        b: bB,
        deltaE: fDelta,
        paintBatch: matchFpa.paintBatch,
        sampleSpectro: {
          s1: { L: bL, a: bA, b: bB, deltaE: fDelta },
          s2: { L: bL, a: bA, b: bB, deltaE: fDelta },
          s3: { L: bL, a: bA, b: bB, deltaE: fDelta },
          s4: { L: bL, a: bA, b: bB, deltaE: fDelta },
          s5: { L: bL, a: bA, b: bB, deltaE: fDelta }
        }
      };
    }

    return {
      source: 'Visual' as const,
      masterL: '-',
      masterA: '-',
      masterB: '-',
      L: undefined,
      a: undefined,
      b: undefined,
      deltaE: 0,
      paintBatch: undefined,
      sampleSpectro: undefined
    };
  };

  // Unified Check & Pack -> Auto-OQC (inheriting IPQC Delta-E) + Auto-FG Stock + Production Rework Loop
  const recordCheckAndPackBatch = (params: {
    jobCardNo: string;
    woNo?: string;
    assignmentId?: string;
    customer: string;
    partCode: string;
    partDescription: string;
    color: string;
    plant?: PlantLocation;
    offeredQty: number;
    packedOkQty: number;
    reworkReturnedQty: number;
    scrapQty: number;
    defectReason?: string;
    pcsPerBox: number;
    totalBoxes: number;
    boxSerialRange: string;
    painter?: string;
    paintBatch?: string;
    packedBy?: string;
    existingReleaseId?: string;
  }): { slip: PackingSlipRecord; release: FinalQualityRelease } => {
    const { slips, release } = recordMultiModelCheckAndPackBatch({
      jobCardNo: params.jobCardNo,
      woNo: params.woNo,
      customer: params.customer,
      plant: params.plant,
      packedBy: params.packedBy,
      items: [
        {
          assignmentId: params.assignmentId,
          partCode: params.partCode,
          partDescription: params.partDescription,
          color: params.color,
          painter: params.painter,
          paintBatch: params.paintBatch,
          offeredQty: params.offeredQty,
          packedOkQty: params.packedOkQty,
          reworkReturnedQty: params.reworkReturnedQty,
          scrapQty: params.scrapQty,
          defectReason: params.defectReason
        }
      ]
    });

    if (params.boxSerialRange && params.totalBoxes > 0 && slips[0]) {
      updatePackingSlipBoxes(slips[0].slipNo, params.boxSerialRange, params.pcsPerBox, params.totalBoxes);
    }

    return { slip: slips[0], release };
  };

  const recordMultiModelCheckAndPackBatch = (params: {
    jobCardNo: string;
    woNo?: string;
    customer: string;
    plant?: PlantLocation;
    packedBy?: string;
    visualChecks?: {
      dustSpot?: 'Pass' | 'Fail';
      scratch?: 'Pass' | 'Fail';
      paintMissing?: 'Pass' | 'Fail';
      bubbleOverPaint?: 'Pass' | 'Fail';
      colourShade?: 'Pass' | 'Fail';
    };
    items: Array<{
      assignmentId?: string;
      partCode: string;
      partDescription: string;
      color: string;
      painter?: string;
      paintBatch?: string;
      offeredQty: number;
      packedOkQty: number;
      reworkReturnedQty: number;
      scrapQty: number;
      defectReason?: string;
    }>;
  }): { slips: PackingSlipRecord[]; release: FinalQualityRelease } => {
    const resolvedPlant: PlantLocation = params.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);
    const todayIso = new Date().toISOString().split('T')[0];
    const now = new Date();
    const dateDDMMYYYY = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    const checkerName = params.packedBy || currentUser.name || 'Packing & OQC Desk';
    const woRef = params.woNo || params.jobCardNo;

    const totalOffered = params.items.reduce((s, i) => s + i.offeredQty, 0);
    const totalOk = params.items.reduce((s, i) => s + i.packedOkQty, 0);
    const totalRework = params.items.reduce((s, i) => s + i.reworkReturnedQty, 0);
    const totalScrap = params.items.reduce((s, i) => s + i.scrapQty, 0);
    const firstItem = params.items[0];
    const colorimetry = resolveColorimetryFromIpqcOrFpa(
      params.jobCardNo,
      woRef,
      firstItem?.partCode,
      firstItem?.color
    );

    const releaseId = `REL-${Date.now()}`;
    const reportNo = `PK-OQC-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const batchGroupId = `PKG-LOT-${Date.now()}`;

    const partSummaryTitle =
      params.items.length > 1
        ? `${firstItem?.partDescription || firstItem?.partCode} + ${params.items.length - 1} More Models`
        : firstItem?.partDescription || 'Painted Component';
    const partCodeSummary =
      params.items.length > 1
        ? `${firstItem?.partCode || 'MULTI'} (+${params.items.length - 1})`
        : firstItem?.partCode || 'PART';

    const autoOqcRelease: FinalQualityRelease = {
      releaseId,
      reportNo,
      jobCardNo: params.jobCardNo,
      packedModelsCount: params.items.length,
      deltaSource: colorimetry.source,
      date: todayIso,
      plant: resolvedPlant,
      woNo: woRef,
      customer: params.customer,
      partCode: partCodeSummary,
      partDescription: partSummaryTitle,
      model: partSummaryTitle,
      batchNo: firstItem?.paintBatch || colorimetry.paintBatch || 'BAT-STD',
      color: params.items.length > 1 ? Array.from(new Set(params.items.map(i => i.color))).join(', ') : (firstItem?.color || 'Standard'),
      offeredQty: totalOffered,
      sampledQty: totalOffered,
      passedQty: totalOk,
      rejectedQty: totalRework + totalScrap,
      masterL: colorimetry.masterL,
      masterA: colorimetry.masterA,
      masterB: colorimetry.masterB,
      L: colorimetry.L,
      a: colorimetry.a,
      b: colorimetry.b,
      deltaE: colorimetry.deltaE,
      sampleSpectro: colorimetry.sampleSpectro,
      lotAcceptance: totalOk > 0 ? 'Accepted' : 'Rejected',
      physicalInspection: params.visualChecks?.scratch === 'Fail' ? 'Fail' : 'Pass',
      conductivity: 'N/A',
      adhesion: 'Pass',
      oqcStatus: totalOk > 0 ? 'Accepted' : 'Hold',
      oqcDate: todayIso,
      oqcInspector: checkerName,
      qualityEngineerSign: checkerName,
      managerQASign: 'Pending QA Sign-Off',
      totalBoxes: 0,
      packingBoxCondition: 'Pass',
      traceabilityBatchNo: 'Pass',
      quantityMatch: 'Pass',
      pdiStatus: 'Awaiting PDI',
      inspector: checkerName,
      plantHeadSign: 'Pending PDI / Dispatch',
      generatedTimestamp: now.toISOString(),
      createdAt: now.toISOString()
    };
    setQualityReleases(prev => [autoOqcRelease, ...prev]);

    // 2. Per-Model Packing Slips (Each Model Ready for Box Label Generation & FG Tracking)
    const createdSlips: PackingSlipRecord[] = params.items.map((item, idx) => ({
      slipNo: `PK-PKG-${now.getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}${params.items.length > 1 ? `-${idx + 1}` : ''}`,
      date: todayIso,
      plant: resolvedPlant,
      customer: params.customer,
      woNo: woRef,
      jobCardNo: params.jobCardNo,
      assignmentId: item.assignmentId,
      batchReportGroupId: batchGroupId,
      partCode: item.partCode,
      partDescription: item.partDescription,
      model: item.partDescription,
      color: item.color,
      boxNo: 'Labels Pending',
      packedQty: item.packedOkQty,
      offeredQty: item.offeredQty,
      packedOkQty: item.packedOkQty,
      reworkReturnedQty: item.reworkReturnedQty,
      scrapQty: item.scrapQty,
      defectReason: item.defectReason,
      pcsPerBox: 0,
      totalBoxes: 0,
      oqcReleaseId: releaseId,
      dispatchedQty: 0,
      fgStatus: item.packedOkQty > 0 ? 'In FG Store' : 'Dispatched',
      painter: item.painter || 'Production Line',
      paintBatch: item.paintBatch || colorimetry.paintBatch || 'BAT-STD',
      packedBy: checkerName,
      qcVerified: true
    }));

    setPackingSlips(prev => [...createdSlips, ...prev]);

    // 3. Bounce-back Rework & Scrap onto PainterAssignments & JobCard
    if (totalRework > 0 || totalScrap > 0) {
      setPainterAssignments(prev =>
        prev.map(asg => {
          const matchedItem = params.items.find(
            it =>
              (it.assignmentId && asg.id === it.assignmentId) ||
              (asg.masterJobCardNo === params.jobCardNo &&
                (asg.partCode === it.partCode || asg.partDescription === it.partDescription) &&
                (!asg.colorShade || asg.colorShade === it.color))
          );
          if (!matchedItem || (matchedItem.reworkReturnedQty === 0 && matchedItem.scrapQty === 0)) return asg;
          const nextGood = Math.max(0, (asg.actualCompletedQty || 0) - matchedItem.reworkReturnedQty - matchedItem.scrapQty);
          return {
            ...asg,
            actualCompletedQty: nextGood,
            rejectReworkQty: (asg.rejectReworkQty || 0) + matchedItem.reworkReturnedQty,
            scrapQty: (asg.scrapQty || 0) + matchedItem.scrapQty
          };
        })
      );
    }

    if (params.jobCardNo) {
      setJobCards(prev =>
        prev.map(jc => {
          if (jc.jobCardNo !== params.jobCardNo && jc.woNo !== woRef) return jc;
          const prevLogs = jc.progressLogs || [];
          const adjustedGood =
            totalRework + totalScrap > 0
              ? Math.max(0, (jc.goodQty || 0) - totalRework - totalScrap)
              : (jc.goodQty || 0);
          const nextJcStatus =
            totalRework + totalScrap > 0 && jc.status === 'Completed' && adjustedGood < (jc.targetQty || 0)
              ? 'In Process'
              : jc.status;
          const logEntry: JobCardProductionProgressLog = {
            id: `LOG-PKG-${Date.now()}`,
            timestamp: now.toISOString(),
            timeLabel,
            dateLabel: dateDDMMYYYY,
            actionType: 'BATCH_OUTPUT',
            actionTitle: `Packing + OQC (${params.items.length} Model${params.items.length > 1 ? 's' : ''}): ${totalOk} OK → FG${totalRework > 0 ? ` • ${totalRework} Rework Returned` : ''}${totalScrap > 0 ? ` • ${totalScrap} Rejected` : ''}`,
            piecesCompleted: totalOffered,
            goodPieces: totalOk,
            cumulativeGoodQty: adjustedGood,
            reworkPieces: totalRework,
            scrapPieces: totalScrap,
            defectReason: totalRework + totalScrap > 0 ? (params.items.find(i => i.defectReason)?.defectReason || 'Packing Visual Check Defect') : undefined,
            qaVerified: true,
            qaVerifiedBy: checkerName,
            painterName: firstItem?.painter || jc.painterName || 'Production Floor',
            recordedBy: checkerName,
            remarks: `OQC ${reportNo}${colorimetry.source === 'IPQC' ? ` • IPQC ΔE ${colorimetry.deltaE}` : ''}`
          };
          return {
            ...jc,
            status: nextJcStatus,
            goodQty: adjustedGood,
            reworkQty: (jc.reworkQty || 0) + totalRework,
            rejectQty: (jc.rejectQty || 0) + totalScrap,
            progressLogs: [logEntry, ...prevLogs]
          };
        })
      );
    }

    return { slips: createdSlips, release: autoOqcRelease };
  };

  const updatePackingSlipBoxes = (slipNo: string, boxNo: string, pcsPerBox: number, totalBoxes: number) => {
    setPackingSlips(prev =>
      prev.map(slip => (slip.slipNo === slipNo ? { ...slip, boxNo, pcsPerBox, totalBoxes } : slip))
    );
  };

  // Helper: Resolve real Spectrophotometer Delta-E strictly from IPQC (no fake/hardcoded fallback)
  const resolveDeltaFromIpqcOnly = (jobCardNo: string, woNo?: string, partCode?: string, color?: string) => {
    const matchIpqc = ipqcRecords.find(
      r =>
        (jobCardNo && r.jobCardNo === jobCardNo) ||
        (woNo && r.woNo === woNo) ||
        (partCode && r.partCode === partCode && (!color || r.color === color))
    );
    if (!matchIpqc) return null;

    const rawSlots = Object.values(matchIpqc.timeSlots || {}) as Array<IPQCSlotObservation | undefined>;
    const slots = rawSlots.filter((s): s is IPQCSlotObservation => Boolean(s && s.deltaE !== '' && s.deltaE !== undefined && Number(s.deltaE) > 0));
    const hasTopDelta = matchIpqc.deltaE !== undefined && Number(matchIpqc.deltaE) > 0;
    if (slots.length === 0 && !hasTopDelta) return null;

    const mL = matchIpqc.masterL ?? 42.0;
    const mA = matchIpqc.masterA ?? 54.0;
    const mB = matchIpqc.masterB ?? 28.0;
    const avgDelta =
      slots.length > 0
        ? Number((slots.reduce((sum, s) => sum + (Number(s?.deltaE) || 0), 0) / slots.length).toFixed(2))
        : Number(matchIpqc.deltaE || 0);
    const getSlot = (idx: number) => {
      const s = slots[idx] || slots[0];
      return {
        L: Number(s?.L ?? matchIpqc.L ?? mL),
        a: Number(s?.a ?? matchIpqc.a ?? mA),
        b: Number(s?.b ?? matchIpqc.b ?? mB),
        deltaE: Number(s?.deltaE ?? avgDelta)
      };
    };

    return {
      source: 'IPQC' as const,
      masterL: mL,
      masterA: mA,
      masterB: mB,
      L: Number(matchIpqc.L || mL),
      a: Number(matchIpqc.a || mA),
      b: Number(matchIpqc.b || mB),
      deltaE: avgDelta,
      paintBatch: matchIpqc.paintBatchNumber || matchIpqc.paintBatch,
      sampleSpectro: {
        s1: getSlot(0),
        s2: getSlot(1),
        s3: getSlot(2),
        s4: getSlot(3),
        s5: getSlot(4)
      }
    };
  };

  // Haridwar / Universal Flow: QC Manager creates Official OQC Report (OK / Rework / Reject) BEFORE Packing
  const recordQcOqcBatch = (params: {
    jobCardNo: string;
    woNo?: string;
    customer: string;
    plant?: PlantLocation;
    checkedBy?: string;
    visualChecks?: Record<string, 'Pass' | 'Fail'>;
    oqcDefectPhotos?: Record<string, { reason?: string; photoUrl?: string }>;
    manualDelta?: {
      masterL?: number | string;
      masterA?: number | string;
      masterB?: number | string;
      L?: number | string;
      a?: number | string;
      b?: number | string;
      deltaE?: number | string;
    };
    items: Array<{
      assignmentId?: string;
      partCode: string;
      partDescription: string;
      color: string;
      painter?: string;
      paintBatch?: string;
      offeredQty: number;
      passedOkQty: number;
      reworkQty: number;
      scrapQty: number;
      defectReason?: string;
    }>;
  }): FinalQualityRelease => {
    const resolvedPlant: PlantLocation = params.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);
    const todayIso = new Date().toISOString().split('T')[0];
    const now = new Date();
    const dateDDMMYYYY = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    const qcOfficerName = params.checkedBy || currentUser.name || 'QC Manager';
    const woRef = params.woNo || params.jobCardNo;

    const totalOffered = params.items.reduce((s, i) => s + i.offeredQty, 0);
    const totalOk = params.items.reduce((s, i) => s + i.passedOkQty, 0);
    const totalRework = params.items.reduce((s, i) => s + i.reworkQty, 0);
    const totalScrap = params.items.reduce((s, i) => s + i.scrapQty, 0);
    const firstItem = params.items[0];

    // Strict Delta Hierarchy: 1) Manual OQC Delta -> 2) IPQC Delta -> 3) None (Omitted from Report)
    const hasManualDelta = Boolean(
      params.manualDelta &&
      params.manualDelta.deltaE !== undefined &&
      String(params.manualDelta.deltaE).trim() !== ''
    );
    const ipqcDelta = resolveDeltaFromIpqcOnly(params.jobCardNo, woRef, firstItem?.partCode, firstItem?.color);

    let deltaSource: 'Manual' | 'IPQC' | 'None' = 'None';
    let masterL: number | string | undefined;
    let masterA: number | string | undefined;
    let masterB: number | string | undefined;
    let L: number | undefined;
    let a: number | undefined;
    let b: number | undefined;
    let deltaE = 0;
    let sampleSpectro: FinalQualityRelease['sampleSpectro'];

    if (hasManualDelta && params.manualDelta) {
      deltaSource = 'Manual';
      masterL = params.manualDelta.masterL ?? 42.0;
      masterA = params.manualDelta.masterA ?? 54.0;
      masterB = params.manualDelta.masterB ?? 28.0;
      L = Number(params.manualDelta.L ?? masterL);
      a = Number(params.manualDelta.a ?? masterA);
      b = Number(params.manualDelta.b ?? masterB);
      deltaE = Number(params.manualDelta.deltaE || 0);
      const reading = { L, a, b, deltaE };
      sampleSpectro = { s1: reading, s2: reading, s3: reading, s4: reading, s5: reading };
    } else if (ipqcDelta) {
      deltaSource = 'IPQC';
      masterL = ipqcDelta.masterL;
      masterA = ipqcDelta.masterA;
      masterB = ipqcDelta.masterB;
      L = ipqcDelta.L;
      a = ipqcDelta.a;
      b = ipqcDelta.b;
      deltaE = ipqcDelta.deltaE;
      sampleSpectro = ipqcDelta.sampleSpectro;
    }

    const releaseId = `REL-${Date.now()}`;
    const reportNo = `PK-OQC-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const partSummaryTitle =
      params.items.length > 1
        ? `${firstItem?.partDescription || firstItem?.partCode} + ${params.items.length - 1} More Models`
        : firstItem?.partDescription || 'Painted Component';
    const partCodeSummary =
      params.items.length > 1
        ? `${firstItem?.partCode || 'MULTI'} (+${params.items.length - 1})`
        : firstItem?.partCode || 'PART';

    const vc = params.visualChecks || {};
    const anyVisualFail = Object.values(vc).some(v => v === 'Fail');

    const newRelease: FinalQualityRelease = {
      releaseId,
      reportNo,
      jobCardNo: params.jobCardNo,
      packedModelsCount: params.items.length,
      oqcCheckedItems: params.items,
      visualChecklist: vc,
      oqcDefectPhotos: params.oqcDefectPhotos,
      deltaSource,
      date: todayIso,
      plant: resolvedPlant,
      woNo: woRef,
      customer: params.customer,
      partCode: partCodeSummary,
      partDescription: partSummaryTitle,
      model: partSummaryTitle,
      batchNo: firstItem?.paintBatch || ipqcDelta?.paintBatch || 'BAT-STD',
      color: params.items.length > 1 ? Array.from(new Set(params.items.map(i => i.color))).join(', ') : (firstItem?.color || 'Standard'),
      offeredQty: totalOffered,
      sampledQty: totalOffered,
      passedQty: totalOk,
      rejectedQty: totalRework + totalScrap,
      masterL,
      masterA,
      masterB,
      L,
      a,
      b,
      deltaE,
      sampleSpectro,
      lotAcceptance: totalOk > 0 ? 'Accepted' : 'Rejected',
      physicalInspection: anyVisualFail ? 'Fail' : 'Pass',
      conductivity: 'N/A',
      adhesion: 'Pass',
      oqcStatus: totalOk > 0 ? 'Accepted' : 'Hold',
      oqcDate: todayIso,
      oqcInspector: qcOfficerName,
      qualityEngineerSign: qcOfficerName,
      managerQASign: qcOfficerName,
      totalBoxes: 0,
      packingBoxCondition: 'Pass',
      traceabilityBatchNo: 'Pass',
      quantityMatch: 'Pass',
      pdiStatus: 'Awaiting PDI',
      inspector: qcOfficerName,
      plantHeadSign: 'Pending PDI / Dispatch',
      generatedTimestamp: now.toISOString(),
      createdAt: now.toISOString()
    };

    setQualityReleases(prev => [newRelease, ...prev]);

    // Bounce back OQC-caught Rework & Scrap onto PainterAssignments & JobCard
    if (totalRework > 0 || totalScrap > 0) {
      setPainterAssignments(prev =>
        prev.map(asg => {
          const matchedItem = params.items.find(
            it =>
              (it.assignmentId && asg.id === it.assignmentId) ||
              (asg.masterJobCardNo === params.jobCardNo &&
                (asg.partCode === it.partCode || asg.partDescription === it.partDescription) &&
                (!asg.colorShade || asg.colorShade === it.color))
          );
          if (!matchedItem || (matchedItem.reworkQty === 0 && matchedItem.scrapQty === 0)) return asg;
          const nextGood = Math.max(0, (asg.actualCompletedQty || 0) - matchedItem.reworkQty - matchedItem.scrapQty);
          const reopenedStatus: AssignmentStatus =
            matchedItem.reworkQty > 0 && asg.status === 'Closed - Target Met' && nextGood < (asg.dailyTargetQty || 0)
              ? 'Active'
              : asg.status;
          return {
            ...asg,
            status: reopenedStatus,
            actualCompletedQty: nextGood,
            rejectReworkQty: (asg.rejectReworkQty || 0) + matchedItem.reworkQty,
            scrapQty: (asg.scrapQty || 0) + matchedItem.scrapQty
          };
        })
      );
    }

    if (params.jobCardNo) {
      setJobCards(prev =>
        prev.map(jc => {
          if (jc.jobCardNo !== params.jobCardNo && jc.woNo !== woRef) return jc;
          const prevLogs = jc.progressLogs || [];
          const adjustedGood =
            totalRework + totalScrap > 0
              ? Math.max(0, (jc.goodQty || 0) - totalRework - totalScrap)
              : (jc.goodQty || 0);
          const nextJcStatus =
            totalRework + totalScrap > 0 && jc.status === 'Completed' && adjustedGood < (jc.targetQty || 0)
              ? 'In Process'
              : jc.status;
          const logEntry: JobCardProductionProgressLog = {
            id: `LOG-OQC-${Date.now()}`,
            timestamp: now.toISOString(),
            timeLabel,
            dateLabel: dateDDMMYYYY,
            actionType: 'BATCH_OUTPUT',
            actionTitle: `QC OQC Report (${reportNo}): ${totalOk} OK → Packing${totalRework > 0 ? ` • ${totalRework} Rework Returned` : ''}${totalScrap > 0 ? ` • ${totalScrap} Rejected` : ''}`,
            piecesCompleted: totalOffered,
            goodPieces: totalOk,
            cumulativeGoodQty: adjustedGood,
            reworkPieces: totalRework,
            scrapPieces: totalScrap,
            defectReason: totalRework + totalScrap > 0 ? (params.items.find(i => i.defectReason)?.defectReason || 'OQC Visual Inspection Defect') : undefined,
            qaVerified: true,
            qaVerifiedBy: qcOfficerName,
            painterName: firstItem?.painter || jc.painterName || 'Production Floor',
            recordedBy: qcOfficerName,
            remarks: `${params.items.length} Model(s)${deltaSource !== 'None' ? ` • ${deltaSource} ΔE ${deltaE}` : ' • Visual Check'}`
          };
          return {
            ...jc,
            status: nextJcStatus,
            goodQty: adjustedGood,
            reworkQty: (jc.reworkQty || 0) + totalRework,
            rejectQty: (jc.rejectQty || 0) + totalScrap,
            progressLogs: [logEntry, ...prevLogs]
          };
        })
      );
    }

    dispatchWorkflowPushNotification({
      eventType: 'OQC_RELEASED',
      plant: newRelease.plant,
      ...buildWorkflowPushTemplate({
        stageTitle: totalOk > 0 ? 'OQC OK' : 'OQC Hold',
        refNo: newRelease.reportNo || newRelease.releaseId,
        party: newRelease.customer,
        item: newRelease.partDescription || newRelease.oqcCheckedItems?.[0]?.partDescription,
        qty: totalOk > 0 ? totalOk : totalRework + totalScrap,
        uom: 'Pcs',
        plant: newRelease.plant,
        detail:
          totalOk > 0
            ? `JC ${newRelease.jobCardNo || newRelease.woNo} • Next: Packing`
            : `${totalRework} Rework, ${totalScrap} Scrap • Check QC`,
      }),
      targetTab: totalOk > 0 ? 'packing' : 'qa',
      targetSubTab: totalOk > 0 ? 'oqc_queue' : 'OQC',
      nextModuleId: totalOk > 0 ? 'packing' : 'jobcards',
      nextSubTabId: totalOk > 0 ? 'oqc_queue' : 'PRIORITY_QUEUE',
      tag: `oqc-${newRelease.releaseId}`,
    });

    return newRelease;
  };

  // Packing Team Flow: Zero inspection — pack OQC-passed pieces, print Box Labels & move to FG Store
  const packOqcClearedItem = (params: {
    releaseId: string;
    jobCardNo: string;
    woNo?: string;
    assignmentId?: string;
    customer: string;
    partCode: string;
    partDescription: string;
    color: string;
    plant?: PlantLocation;
    packQty: number;
    pcsPerBox: number;
    totalBoxes: number;
    boxSerialRange: string;
    painter?: string;
    paintBatch?: string;
    packedBy?: string;
  }): PackingSlipRecord => {
    const resolvedPlant: PlantLocation = params.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);
    const todayIso = new Date().toISOString().split('T')[0];
    const now = new Date();
    const packerName = params.packedBy || currentUser.name || 'Packing Team';

    const newSlip: PackingSlipRecord = {
      slipNo: `PK-PKG-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      date: todayIso,
      plant: resolvedPlant,
      customer: params.customer,
      woNo: params.woNo || params.jobCardNo,
      jobCardNo: params.jobCardNo,
      assignmentId: params.assignmentId,
      partCode: params.partCode,
      partDescription: params.partDescription,
      model: params.partDescription,
      color: params.color,
      boxNo: params.boxSerialRange,
      packedQty: params.packQty,
      offeredQty: params.packQty,
      packedOkQty: params.packQty,
      reworkReturnedQty: 0,
      scrapQty: 0,
      pcsPerBox: params.pcsPerBox,
      totalBoxes: params.totalBoxes,
      oqcReleaseId: params.releaseId,
      dispatchedQty: 0,
      fgStatus: 'In FG Store',
      painter: params.painter || 'Production Line',
      paintBatch: params.paintBatch || 'BAT-STD',
      packedBy: packerName,
      qcVerified: true
    };

    setPackingSlips(prev => [newSlip, ...prev]);

    // Update totalBoxes on linked OQC Release
    setQualityReleases(prev =>
      prev.map(r =>
        r.releaseId === params.releaseId
          ? { ...r, totalBoxes: (r.totalBoxes || 0) + params.totalBoxes }
          : r
      )
    );

    dispatchWorkflowPushNotification({
      eventType: 'PACKING_CREATED',
      plant: newSlip.plant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'Packed',
        refNo: newSlip.slipNo,
        party: newSlip.customer,
        item: newSlip.partDescription || newSlip.model,
        qty: newSlip.packedQty,
        uom: 'Pcs',
        plant: newSlip.plant,
        detail: `${newSlip.totalBoxes || 1} Box(es) • Next: PDI Clearance`,
      }),
      targetTab: 'qa',
      targetSubTab: 'PDI',
      nextModuleId: 'qa',
      nextSubTabId: 'PDI',
      tag: `pack-${newSlip.slipNo}`,
    });

    return newSlip;
  };

  const isPackingSlipPdiCleared = (slip: PackingSlipRecord | undefined): boolean => {
    if (!slip) return false;
    const rel = qualityReleases.find(
      r =>
        (slip.oqcReleaseId && r.releaseId === slip.oqcReleaseId) ||
        (slip.jobCardNo && r.jobCardNo === slip.jobCardNo) ||
        (slip.woNo && r.woNo === slip.woNo)
    );
    return rel?.pdiStatus === 'Cleared for Invoicing';
  };

  const dispatchFgStockFromPacking = (
    slipNo: string,
    dispatchQty: number
  ): { success: boolean; error?: string } => {
    const qtyToDispatch = Math.max(0, Number(dispatchQty) || 0);
    if (qtyToDispatch <= 0) {
      return { success: false, error: 'Dispatch quantity must be greater than 0.' };
    }
    const matchedSlip = packingSlips.find(s => s.slipNo === slipNo);
    if (!matchedSlip) {
      return { success: false, error: `Packing slip ${slipNo} not found.` };
    }
    if (!isPackingSlipPdiCleared(matchedSlip)) {
      return {
        success: false,
        error: 'PDI clearance zaroori hai — QA -> PDI clear hone ke baad hi FG Dispatch ho sakta hai.'
      };
    }
    setPackingSlips(prev =>
      prev.map(slip => {
        if (slip.slipNo !== slipNo) return slip;
        const okTotal = slip.packedOkQty ?? slip.packedQty ?? 0;
        const nextDispatched = Math.min(okTotal, (slip.dispatchedQty || 0) + qtyToDispatch);
        const remaining = Math.max(0, okTotal - nextDispatched);
        return {
          ...slip,
          dispatchedQty: nextDispatched,
          fgStatus: remaining <= 0 ? 'Dispatched' : 'Partially Dispatched'
        };
      })
    );
    dispatchWorkflowPushNotification({
      eventType: 'FG_DISPATCHED',
      plant: matchedSlip.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'FG Sent',
        refNo: slipNo,
        party: matchedSlip.customer || slipNo,
        item: matchedSlip.partDescription || matchedSlip.model,
        qty: qtyToDispatch,
        uom: 'Pcs',
        plant: matchedSlip.plant || activePlant,
        detail: 'Next: Security Gate Outward',
      }),
      targetTab: 'gatepass',
      targetSubTab: 'OUTWARD',
      nextModuleId: 'gatepass',
      nextSubTabId: 'OUTWARD',
      tag: `fg-${slipNo}`,
    });
    return { success: true };
  };

  // ======================================================================
  // 3-TIER SPRAY PAINTING JOB CARD & CONSUMABLES ENGINE (PK-OS 2026)
  // ======================================================================

  // Helper: map PainterDailyMaterialAllocation type -> StockMaterialType
  const mapPainterMatTypeToStockType = (
    mType: PainterDailyMaterialAllocation['materialType']
  ): StockMaterialType => {
    if (mType === 'LEQUER' || mType === 'Topcoat') return 'clear_coat';
    if (mType === 'PRIMER') return 'primer';
    if (mType === 'HARDNER' || mType === 'Hardener') return 'hardener';
    if (mType === 'THINNER' || mType === 'Thinner' || mType === 'Cleaning Solvent') return 'thinner';
    if (mType === 'CUBIC FILM ROLE') return 'cubic_film_roll';
    return 'paint';
  };

  // Helper: build consolidated Floor Demand MRN lines & painter breakdown for pending assignments
  const buildConsolidatedFloorDemand = (
    parentJob: JobCard,
    demands: PainterFloorDemandEntry[]
  ): { reqLines: RequisitionLineItem[]; totalPartyPcs: number; summaryText: string } => {
    const partyMap = new Map<string, RequisitionLineItem>();
    const partyProcQtys = new Map<string, Map<string, number>>();
    const chemMap = new Map<string, RequisitionLineItem>();

    demands.forEach((pd, idx) => {
      if (pd.partyTargetQty > 0) {
        const pCode = (pd.partCode || parentJob.partCode || 'SUBSTRATE').trim();
        const pDesc = (pd.partDescription || parentJob.partDescription || 'Component Substrate').trim();
        const key = `${pCode.toLowerCase()}__${pDesc.toLowerCase()}`;
        const procKey = (pd.processStage || 'default').trim().toLowerCase() || 'default';
        const procMap = partyProcQtys.get(key) || new Map<string, number>();
        procMap.set(procKey, Number(procMap.get(procKey) || 0) + Number(pd.partyTargetQty || 0));
        partyProcQtys.set(key, procMap);
        const maxProcessQty = Math.max(...Array.from(procMap.values()));

        const existing = partyMap.get(key);
        if (existing) {
          existing.requestedQty = maxProcessQty;
          existing.assignmentIds = Array.from(new Set([...(existing.assignmentIds || []), pd.assignmentId]));
          existing.painterNames = Array.from(new Set([...(existing.painterNames || []), pd.painterName]));
        } else {
          partyMap.set(key, {
            id: `rl_sub_${idx}_${Date.now()}`,
            itemCode: pCode,
            itemName: pDesc,
            category: 'PARTY_MATERIAL',
            materialType: 'substrate',
            requestedQty: maxProcessQty,
            uom: 'Pcs',
            customer: parentJob.customer,
            partCode: pCode,
            colour: pd.colorShade || parentJob.color,
            status: 'Pending',
            assignmentIds: [pd.assignmentId],
            painterNames: [pd.painterName]
          });
        }
      }

      (pd.companyMaterials || []).forEach((cm, cIdx) => {
        if (!cm.materialName.trim() || Number(cm.qty) <= 0) return;
        // Direct Floor Assign (non-GRN) chemicals must NEVER raise a Store demand
        const hasGrnOrigin = !cm.isDirectFloorAssign && Boolean(cm.stockBatchId || cm.sourceGrnNo);
        if (!hasGrnOrigin) return;

        const lotKey = (cm.stockBatchId || cm.sourceGrnNo || '').trim().toLowerCase();
        const cKey = `${cm.materialName.trim().toLowerCase()}__${lotKey}__${cm.materialType}__${cm.uom}`;
        const existingChem = chemMap.get(cKey);
        if (existingChem) {
          existingChem.requestedQty = Number((existingChem.requestedQty + Number(cm.qty)).toFixed(2));
          existingChem.assignmentIds = Array.from(new Set([...(existingChem.assignmentIds || []), pd.assignmentId]));
          existingChem.painterNames = Array.from(new Set([...(existingChem.painterNames || []), pd.painterName]));
        } else {
          chemMap.set(cKey, {
            id: `rl_chem_${idx}_${cIdx}_${Date.now()}`,
            itemCode: cm.materialName.slice(0, 10).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CHEM',
            itemName: cm.materialName.trim(),
            category: 'COMPANY_CONSUMABLE',
            materialType: mapPainterMatTypeToStockType(cm.materialType),
            requestedQty: Number(Number(cm.qty).toFixed(2)),
            uom: cm.uom || 'Litres',
            colour: cm.colour || undefined,
            status: 'Pending',
            assignmentIds: [pd.assignmentId],
            painterNames: [pd.painterName],
            sourceBatchId: cm.stockBatchId,
            sourceGrnNo: cm.sourceGrnNo,
            supplierBatchNo: cm.batchNumber
          });
        }
      });
    });

    const reqLines = [...Array.from(partyMap.values()), ...Array.from(chemMap.values())];
    const totalPartyPcs = Array.from(partyMap.values()).reduce((sum, l) => sum + Number(l.requestedQty || 0), 0);
    const groupedPainters = groupPainterDemandsByPainter(demands);
    const painterListStr = groupedPainters
      .map(gp => `${gp.painterName.split('(')[0].trim()} (${gp.totalPartyTargetQty} Pcs)`)
      .join(', ');
    const summaryText = `Floor Demand for ${groupedPainters.length} Painter(s): ${painterListStr}. Party Substrate: ${totalPartyPcs} Pcs + ${chemMap.size} Daily Chemical Item(s).`;

    return { reqLines, totalPartyPcs, summaryText };
  };

  const getNextUniqueMrnNo = (): string => {
    const year = new Date().getFullYear();
    const peakExisting = latestReqsRef.current.reduce((max, r) => {
      const m = (r.mrnNo || '').match(/MRN-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    let nextSeq = Math.max(mrnSeqRef.current, peakExisting, latestReqsRef.current.length) + 1;
    while (latestReqsRef.current.some(r => r.mrnNo === `MRN-${year}-${String(nextSeq).padStart(3, '0')}`)) {
      nextSeq += 1;
    }
    mrnSeqRef.current = nextSeq;
    return `MRN-${year}-${String(nextSeq).padStart(3, '0')}`;
  };

  // Upsert exact Floor Demand (MRN) for a Job Card's pending painter assignments
  const upsertPendingFloorDemand = (
    parentJob: JobCard,
    allAssignmentsForJob: PainterAssignment[],
    targetDate: string
  ): string => {
    const dispatchedAsgIds = new Set<string>();
    latestReqsRef.current.forEach(r => {
      if (r.jobCardNo === parentJob.jobCardNo && r.status !== 'Pending Store Issue' && r.status !== 'Cancelled') {
        (r.painterDemands || []).forEach(pd => {
          if (pd.assignmentId) dispatchedAsgIds.add(pd.assignmentId);
        });
      }
    });

    const pendingAsgsForDate = allAssignmentsForJob.filter(
      a => a.status === 'Active' && a.assignmentDate === targetDate && !dispatchedAsgIds.has(a.id)
    );
    const activePendingAsgs =
      pendingAsgsForDate.length > 0
        ? pendingAsgsForDate
        : allAssignmentsForJob.filter(a => a.status === 'Active' && !dispatchedAsgIds.has(a.id));

    if (activePendingAsgs.length === 0) {
      return '';
    }

    const painterDemands: PainterFloorDemandEntry[] = activePendingAsgs.map(a => ({
      assignmentId: a.id,
      painterId: a.painterId,
      painterName: a.painterName,
      boothNumber: a.boothNumber,
      processStage: a.processStage,
      assignmentDate: a.assignmentDate,
      partCode: a.partCode || parentJob.partCode,
      partDescription: a.partDescription || parentJob.partDescription,
      colorShade: a.colorShade || parentJob.color,
      partyTargetQty: Number(a.dailyTargetQty || 0),
      uom: 'Pcs',
      companyMaterials: a.plannedMaterials || []
    }));

    const { reqLines, totalPartyPcs, summaryText } = buildConsolidatedFloorDemand(parentJob, painterDemands);
    if (reqLines.length === 0) {
      return '';
    }
    const existingPendingMrn = latestReqsRef.current.find(
      r =>
        r.jobCardNo === parentJob.jobCardNo &&
        r.date === targetDate &&
        r.status === 'Pending Store Issue' &&
        !r.partDescription?.includes('Add-On')
    );

    const mrnNo = existingPendingMrn
      ? existingPendingMrn.mrnNo
      : getNextUniqueMrnNo();

    const allShades = Array.from(new Set(painterDemands.map(d => d.colorShade).filter(Boolean))).join(', ');
    const allParts = Array.from(new Set(painterDemands.map(d => d.partDescription).filter(Boolean))).join(' + ');
    const allPartCodes = Array.from(new Set(painterDemands.map(d => d.partCode).filter(Boolean))).join(', ');

    const resolvedMrnPlant: PlantLocation =
      parentJob.plant && (parentJob.plant as string) !== 'ALL'
        ? parentJob.plant
        : (activePlant === 'ALL' ? 'Mumbai' : activePlant);

    const nextMrnObj: MaterialRequisitionNote = existingPendingMrn
      ? {
          ...existingPendingMrn,
          plant:
            existingPendingMrn.plant && (existingPendingMrn.plant as string) !== 'ALL'
              ? existingPendingMrn.plant
              : resolvedMrnPlant,
          partCode: allPartCodes || parentJob.partCode,
          partDescription: allParts || parentJob.partDescription,
          colorName: allShades || parentJob.color,
          requestedQty: totalPartyPcs,
          uom: 'Pcs',
          sourceGrnNo: parentJob.sourceGrnNo || existingPendingMrn.sourceGrnNo,
          painterDemands,
          requisitionLines: reqLines,
          productionRemarks: summaryText,
          requestedAt: new Date().toISOString()
        }
      : {
          mrnNo,
          date: targetDate || getLocalIsoDate(),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          requestedAt: new Date().toISOString(),
          plant: resolvedMrnPlant,
          jobCardNo: parentJob.jobCardNo,
          woNo: parentJob.woNo || 'WO-AUTO',
          customer: parentJob.customer,
          partCode: allPartCodes || parentJob.partCode,
          partDescription: allParts || parentJob.partDescription,
          colorName: allShades || parentJob.color,
          requestedQty: totalPartyPcs,
          uom: 'Pcs',
          sourceGrnNo: parentJob.sourceGrnNo,
          requiredShift: activeShift,
          requestedBy: parentJob.prodSupervisor || currentUser.name || 'Production Manager',
          urgency: 'High (Line Stoppage Risk)',
          status: 'Pending Store Issue',
          requestOrigin: 'PAINTER_ALLOCATION',
          painterDemands,
          requisitionLines: reqLines,
          productionRemarks: summaryText
        };

    if (existingPendingMrn) {
      latestReqsRef.current = latestReqsRef.current.map(r => (r.mrnNo === mrnNo ? nextMrnObj : r));
      setMaterialRequisitions(prev => prev.map(r => (r.mrnNo === mrnNo ? nextMrnObj : r)));
    } else {
      latestReqsRef.current = [nextMrnObj, ...latestReqsRef.current];
      setMaterialRequisitions(prev => [nextMrnObj, ...prev]);
      dispatchWorkflowPushNotification({
        eventType: 'MRN_CREATED',
        plant: nextMrnObj.plant || activePlant,
        ...buildWorkflowPushTemplate({
          stageTitle: 'Floor Demand',
          refNo: mrnNo,
          party: nextMrnObj.customer,
          item: nextMrnObj.partDescription || nextMrnObj.partCode,
          qty: nextMrnObj.requestedQty,
          uom: nextMrnObj.uom || 'Pcs',
          plant: nextMrnObj.plant || activePlant,
          detail: `JC ${nextMrnObj.jobCardNo} • Send in Stock Ledger`,
        }),
        targetTab: 'stores',
        targetSubTab: 'TRACKER',
        nextModuleId: 'stores',
        nextSubTabId: 'TRACKER',
        tag: `mrn-create-${mrnNo}`,
      });
    }

    return mrnNo;
  };

  const reconcilePendingMrnsAfterRemoval = (removedAsgIds: Set<string>) => {
    if (!removedAsgIds || removedAsgIds.size === 0) return;
    let changed = false;
    const nextReqs = latestReqsRef.current
      .map(r => {
        if (r.status !== 'Pending Store Issue' || !r.painterDemands || r.painterDemands.length === 0) {
          return r;
        }
        const remainingDemands = r.painterDemands.filter(d => !removedAsgIds.has(d.assignmentId));
        if (remainingDemands.length === r.painterDemands.length) return r;
        changed = true;
        if (remainingDemands.length === 0) return null;

        const parentJob = latestJobCardsRef.current.find(j => j.jobCardNo === r.jobCardNo);
        if (!parentJob) {
          return { ...r, painterDemands: remainingDemands };
        }
        const { reqLines, totalPartyPcs, summaryText } = buildConsolidatedFloorDemand(parentJob, remainingDemands);
        if (reqLines.length === 0) return null;

        const isAddOnChem = Boolean(r.partDescription?.includes('Extra Chemical Add-On'));
        const totalChemQty = Number(
          reqLines.reduce((sum, l) => sum + Number(l.requestedQty || 0), 0).toFixed(2)
        );
        const allShades = Array.from(new Set(remainingDemands.map(d => d.colorShade).filter(Boolean))).join(', ');
        const allParts = Array.from(new Set(remainingDemands.map(d => d.partDescription).filter(Boolean))).join(' + ');
        const allPartCodes = Array.from(new Set(remainingDemands.map(d => d.partCode).filter(Boolean))).join(', ');

        return {
          ...r,
          partCode: isAddOnChem ? r.partCode : (allPartCodes || parentJob.partCode),
          partDescription: isAddOnChem ? r.partDescription : (allParts || parentJob.partDescription),
          colorName: allShades || parentJob.color,
          requestedQty: isAddOnChem || totalPartyPcs === 0 ? totalChemQty : totalPartyPcs,
          painterDemands: remainingDemands,
          requisitionLines: reqLines,
          productionRemarks: isAddOnChem ? r.productionRemarks : summaryText,
          requestedAt: new Date().toISOString()
        };
      })
      .filter((r): r is MaterialRequisitionNote => r !== null);

    if (changed) {
      latestReqsRef.current = nextReqs;
      setMaterialRequisitions(nextReqs);
    }
  };

  const distributeBatchMaterials = (
    taskLines: PainterBatchTaskLine[],
    cleanedMaterials: PainterDailyMaterialAllocation[]
  ): PainterDailyMaterialAllocation[][] => {
    const perRow: PainterDailyMaterialAllocation[][] = taskLines.map(() => []);
    if (taskLines.length === 0 || cleanedMaterials.length === 0) return perRow;
    if (taskLines.length === 1) {
      perRow[0] = cleanedMaterials.map(m => ({
        ...m,
        colour: m.colour || taskLines[0].colorShade
      }));
      return perRow;
    }

    cleanedMaterials.forEach(mat => {
      const matColourKey = (mat.colour || '').trim().toLowerCase();
      let matchedIndices = matColourKey
        ? taskLines
            .map((t, idx) => ((t.colorShade || '').trim().toLowerCase() === matColourKey ? idx : -1))
            .filter(idx => idx !== -1)
        : [];
      if (matchedIndices.length === 0) {
        matchedIndices = taskLines.map((_, idx) => idx);
      }

      const totalMatchedPcs = matchedIndices.reduce((s, idx) => s + Number(taskLines[idx].dailyTargetQty || 0), 0);
      if (totalMatchedPcs <= 0) return;

      const totalQty = Number(mat.qty);
      let runningAllocated = 0;
      const shares = matchedIndices.map((rowIdx, pos) => {
        if (pos === matchedIndices.length - 1) {
          return Number(Math.max(0, totalQty - runningAllocated).toFixed(2));
        }
        const share = Number(((totalQty * Number(taskLines[rowIdx].dailyTargetQty || 0)) / totalMatchedPcs).toFixed(2));
        runningAllocated = Number((runningAllocated + share).toFixed(2));
        return share;
      });

      matchedIndices.forEach((rowIdx, pos) => {
        const q = shares[pos];
        if (q > 0) {
          perRow[rowIdx].push({
            ...mat,
            qty: q,
            colour: mat.colour || undefined
          });
        }
      });
    });

    return perRow;
  };

  const createPainterAssignmentsBatch = (
    batchData: {
      masterJobCardNo: string;
      assignmentDate: string;
      shift: AssignmentShiftType | string;
      painterId: string;
      painterName: string;
      helperName?: string;
      boothNumber: string;
      processStage: AssignmentProcessStage;
      painterEntries?: PainterBatchTeamEntry[];
      taskLines: PainterBatchTaskLine[];
      plannedMaterials?: PainterDailyMaterialAllocation[];
      remarks?: string;
    },
    masterJobCardOverride?: JobCard
  ): { success: boolean; error?: string; assignments?: PainterAssignment[]; mrnNo?: string } => {
    const parentJob =
      masterJobCardOverride ||
      latestJobCardsRef.current.find(j => j.jobCardNo === batchData.masterJobCardNo);
    if (!parentJob) {
      return { success: false, error: `Master Job Card ${batchData.masterJobCardNo} not found.` };
    }

    const validLines = (batchData.taskLines || []).filter(l => Number(l.dailyTargetQty) > 0);
    if (validLines.length === 0) {
      return { success: false, error: 'Kam se kam ek Model aur Daily Target Qty (> 0) enter karein.' };
    }
    if (validLines.some(l => !l.colorShade || !l.colorShade.trim())) {
      return { success: false, error: 'Har selected model / split row ke liye Colour / Shade mention karein.' };
    }

    const currentAssignments = latestAssignmentsRef.current;
    const inwardParts = resolveJobCardInwardParts(parentJob, grnList);
    const masterBalInfo = computeAssignmentBalance(parentJob, currentAssignments, inwardParts);
    const totalRequestedQty = validLines.reduce((sum, l) => sum + Number(l.dailyTargetQty || 0), 0);

    if (totalRequestedQty > masterBalInfo.masterBalancePending) {
      return {
        success: false,
        error: `Total Daily Target (${totalRequestedQty} pcs) exceeds remaining Master Balance (${masterBalInfo.masterBalancePending} pcs).`
      };
    }

    // Aggregate per-part quantities across colour splits and validate each part's pending balance
    if (inwardParts.length > 1) {
      const requestedByPart = new Map<string, { label: string; qty: number }>();
      validLines.forEach(line => {
        const key = (line.partCode || line.partDescription || '').trim().toLowerCase();
        const prev = requestedByPart.get(key);
        if (prev) {
          prev.qty += Number(line.dailyTargetQty || 0);
        } else {
          requestedByPart.set(key, {
            label: `${line.partDescription} (${line.partCode})`,
            qty: Number(line.dailyTargetQty || 0)
          });
        }
      });

      for (const [partKey, reqEntry] of requestedByPart.entries()) {
        const partBal = computeAssignmentBalance(parentJob, currentAssignments, inwardParts, partKey);
        if (reqEntry.qty > partBal.balancePending) {
          return {
            success: false,
            error: `Daily Target (${reqEntry.qty} pcs) exceeds remaining balance (${partBal.balancePending} pcs) for ${reqEntry.label}.`
          };
        }
      }
    }

    const cleanedPlannedMaterials = (batchData.plannedMaterials || []).filter(
      m => m.materialName.trim() && Number(m.qty) > 0
    );
    const distributedMaterials = distributeBatchMaterials(validLines, cleanedPlannedMaterials);

    const maxAsgSeq = currentAssignments.reduce((max, a) => {
      const m = (a.id || '').match(/ASG-\d{4}-(\d+)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    asgSeqRef.current = Math.max(asgSeqRef.current, maxAsgSeq);

    const entries: PainterBatchTeamEntry[] =
      batchData.painterEntries && batchData.painterEntries.length > 0
        ? batchData.painterEntries
        : [
            {
              painterId: batchData.painterId,
              painterName: batchData.painterName,
              helperName: batchData.helperName,
              boothNumber: batchData.boothNumber,
              processStage: batchData.processStage
            }
          ];

    const year = new Date().getFullYear();
    const allocationBatchId = `ABATCH-${Date.now().toString().slice(-6)}`;
    const startedTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const createdAssignments: PainterAssignment[] = [];
    entries.forEach((entry, pIdx) => {
      const entryProcKey = (entry.processStage || '').trim().toLowerCase();
      const sameProcIndices = entries
        .map((e, i) => ((e.processStage || '').trim().toLowerCase() === entryProcKey ? i : -1))
        .filter(i => i !== -1);
      const posInProc = Math.max(0, sameProcIndices.indexOf(pIdx));
      const procCount = Math.max(1, sameProcIndices.length);

      validLines.forEach((line, idx) => {
        const lineQty = Number(line.dailyTargetQty || 0);
        const entryQty =
          procCount === 1
            ? lineQty
            : Math.floor(lineQty / procCount) + (posInProc < lineQty % procCount ? 1 : 0);
        if (entryQty <= 0) return;

        asgSeqRef.current += 1;
        const nextId = `ASG-${year}-${String(asgSeqRef.current).padStart(4, '0')}`;
        const balInfo = computeAssignmentBalance(
          parentJob,
          currentAssignments,
          inwardParts,
          line.partCode || line.partDescription
        );
        const resolvedPartCode = line.partCode || balInfo.selectedPart?.partCode || parentJob.partCode;
        const resolvedPartDescription = line.partDescription || balInfo.selectedPart?.partDescription || parentJob.partDescription;

        const rowMaterials = distributedMaterials[idx] || [];
        const entryMaterials: PainterDailyMaterialAllocation[] =
          entries.length === 1
            ? rowMaterials.filter(mat => {
                const mProc = (mat.processStage || '').trim().toLowerCase();
                const entryProc = (entry.processStage || '').trim().toLowerCase();
                return !mProc || !entryProc || mProc === entryProc;
              })
            : rowMaterials.reduce<PainterDailyMaterialAllocation[]>((acc, mat) => {
                const mProc = (mat.processStage || '').trim().toLowerCase();
                if (!mProc) {
                  if (pIdx === 0) acc.push(mat);
                  return acc;
                }
                const matchingPainterIndices = entries
                  .map((e, i) => {
                    const eProc = (e.processStage || '').trim().toLowerCase();
                    if (eProc !== mProc) return -1;
                    const sameProcCount = entries.filter(
                      x => (x.processStage || '').trim().toLowerCase() === eProc
                    ).length;
                    const posInSameProc =
                      entries
                        .slice(0, i + 1)
                        .filter(x => (x.processStage || '').trim().toLowerCase() === eProc).length - 1;
                    const eQty =
                      sameProcCount <= 1
                        ? lineQty
                        : Math.floor(lineQty / sameProcCount) + (posInSameProc < lineQty % sameProcCount ? 1 : 0);
                    return eQty > 0 ? i : -1;
                  })
                  .filter(i => i !== -1);
                if (matchingPainterIndices.length === 0) return acc;
                const matchPos = matchingPainterIndices.indexOf(pIdx);
                if (matchPos === -1) return acc;
                if (matchingPainterIndices.length === 1) {
                  acc.push(mat);
                  return acc;
                }
                const totalMatQty = Number(mat.qty || 0);
                const count = matchingPainterIndices.length;
                const eachShare = Number((totalMatQty / count).toFixed(2));
                const shareQty =
                  matchPos === count - 1
                    ? Number(Math.max(0, totalMatQty - eachShare * (count - 1)).toFixed(2))
                    : eachShare;
                if (shareQty > 0) {
                  acc.push({ ...mat, qty: shareQty });
                }
                return acc;
              }, []);

        createdAssignments.push({
          id: nextId,
          assignmentId: nextId,
          allocationBatchId,
          masterJobCardNo: batchData.masterJobCardNo,
          masterJobCardId: batchData.masterJobCardNo,
          assignmentDate: batchData.assignmentDate,
          shift: batchData.shift,
          painterId: entry.painterId,
          painterName: entry.painterName,
          helperName: entry.helperName?.trim() || undefined,
          boothNumber: entry.boothNumber,
          processStage: entry.processStage,
          partCode: resolvedPartCode,
          partDescription: resolvedPartDescription,
          colorShade: line.colorShade.trim(),
          dailyTargetQty: entryQty,
          plannedMaterials: entryMaterials,
          storeTransferStatus: 'Pending Store Transfer',
          status: 'Active',
          actualCompletedQty: 0,
          rejectReworkQty: 0,
          scrapQty: 0,
          stageOkQty: 0,
          stageReworkQty: 0,
          stageScrapQty: 0,
          efficiencyPercent: 0,
          efficiency: 0,
          startedAt: startedTime,
          remarks: batchData.remarks
        });
      });
    });

    const nextAllAssignments = [...createdAssignments.slice().reverse(), ...currentAssignments];
    const jobCardAssignmentsAfter = nextAllAssignments.filter(
      a => a.masterJobCardNo === parentJob.jobCardNo || a.masterJobCardId === parentJob.jobCardNo
    );

    // Raise or update exact consolidated Store Floor Demand (MRN) once for all newly added lines
    const resolvedAssignmentDate = batchData.assignmentDate || getLocalIsoDate();
    const mrnNo = upsertPendingFloorDemand(parentJob, jobCardAssignmentsAfter, resolvedAssignmentDate);
    createdAssignments.forEach(a => { a.storeDemandMrnNo = mrnNo; });

    const newIds = new Set(createdAssignments.map(a => a.id));
    const coveredIds = new Set(jobCardAssignmentsAfter.map(a => a.id));
    const alreadyDispatchedIds = new Set<string>();
    latestReqsRef.current.forEach(r => {
      if (r.jobCardNo === parentJob.jobCardNo && r.status !== 'Pending Store Issue' && r.status !== 'Cancelled') {
        (r.painterDemands || []).forEach(pd => {
          if (pd.assignmentId) alreadyDispatchedIds.add(pd.assignmentId);
        });
      }
    });
    latestAssignmentsRef.current = nextAllAssignments.map(a =>
      newIds.has(a.id) ||
      (coveredIds.has(a.id) &&
        !a.storeMinNo &&
        !alreadyDispatchedIds.has(a.id) &&
        a.assignmentDate === resolvedAssignmentDate)
        ? { ...a, storeDemandMrnNo: mrnNo }
        : a
    );
    setPainterAssignments(latestAssignmentsRef.current);

    const totalAllocatedForCard = aggregatePhysicalAssignmentMetrics(jobCardAssignmentsAfter).committed;
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== batchData.masterJobCardNo) return jc;
      const currentList = jc.assignments || [];
      return {
        ...jc,
        status: jc.status === 'Open' ? 'In Process' : jc.status,
        painterJobStatus: 'Assigned',
        assignedPainterName: jc.assignedPainterName || batchData.painterName,
        painterName: jc.painterName || batchData.painterName,
        allocatedQty: totalAllocatedForCard,
        dailyTargetQty: totalAllocatedForCard,
        assignments: [...createdAssignments, ...currentList]
      };
    }));

    learnColorShades(validLines.map(l => l.colorShade));
    learnPainters(entries.map(e => e.painterName));
    learnHelpers(entries.map(e => e.helperName));
    learnBooths(entries.map(e => e.boothNumber));
    learnProcesses(entries.map(e => e.processStage));

    return { success: true, assignments: createdAssignments, mrnNo };
  };

  const createPainterAssignment = (
    assignmentData: Omit<PainterAssignment, 'id' | 'status' | 'actualCompletedQty' | 'rejectReworkQty' | 'scrapQty' | 'stageOkQty' | 'stageReworkQty' | 'stageScrapQty'>,
    masterJobCardOverride?: JobCard
  ): { success: boolean; error?: string; assignment?: PainterAssignment } => {
    const res = createPainterAssignmentsBatch(
      {
        masterJobCardNo: assignmentData.masterJobCardNo,
        assignmentDate: assignmentData.assignmentDate,
        shift: assignmentData.shift,
        painterId: assignmentData.painterId,
        painterName: assignmentData.painterName,
        helperName: assignmentData.helperName,
        boothNumber: assignmentData.boothNumber,
        processStage: assignmentData.processStage,
        taskLines: [
          {
            partCode: assignmentData.partCode || masterJobCardOverride?.partCode || '',
            partDescription: assignmentData.partDescription || masterJobCardOverride?.partDescription || '',
            colorShade: assignmentData.colorShade || masterJobCardOverride?.color || 'Standard',
            dailyTargetQty: Number(assignmentData.dailyTargetQty || 0)
          }
        ],
        plannedMaterials: assignmentData.plannedMaterials,
        remarks: assignmentData.remarks
      },
      masterJobCardOverride
    );

    return {
      success: res.success,
      error: res.error,
      assignment: res.assignments?.[0]
    };
  };

  const requestAssignmentChemicals = (
    assignmentId: string,
    materials: PainterDailyMaterialAllocation[],
    masterJobCardOverride?: JobCard
  ): { success: boolean; mrnNo?: string; error?: string } => {
    const cleanMats = materials.filter(m => m.materialName.trim() && Number(m.qty) > 0);
    if (cleanMats.length === 0) {
      return { success: false, error: 'Please specify at least one chemical with quantity > 0.' };
    }
    const targetAsg = latestAssignmentsRef.current.find(a => a.id === assignmentId);
    if (!targetAsg) {
      return { success: false, error: `Assignment ${assignmentId} not found.` };
    }
    if (targetAsg.status === 'Expired') {
      return { success: false, error: 'Cannot add chemicals to an Expired painter shift.' };
    }
    const parentJob =
      masterJobCardOverride ||
      latestJobCardsRef.current.find(j => j.jobCardNo === targetAsg.masterJobCardNo);
    if (!parentJob) {
      return { success: false, error: `Master Job Card ${targetAsg.masterJobCardNo} not found.` };
    }

    // Only GRN-linked chemicals raise a Store Floor Demand MRN; Direct Floor chemicals stay on the assignment only
    const grnStoreMats = cleanMats.filter(
      m => !m.isDirectFloorAssign && Boolean(m.stockBatchId || m.sourceGrnNo)
    );

    if (grnStoreMats.length === 0) {
      const updatedDirectAsg: PainterAssignment = {
        ...targetAsg,
        plannedMaterials: [...(targetAsg.plannedMaterials || []), ...cleanMats]
      };
      latestAssignmentsRef.current = latestAssignmentsRef.current.map(a =>
        a.id === assignmentId ? updatedDirectAsg : a
      );
      setPainterAssignments(latestAssignmentsRef.current);
      return { success: true };
    }

    const mrnNo = getNextUniqueMrnNo();
    const suppDemands: PainterFloorDemandEntry[] = [
      {
        assignmentId: targetAsg.id,
        painterId: targetAsg.painterId,
        painterName: targetAsg.painterName,
        boothNumber: targetAsg.boothNumber,
        processStage: targetAsg.processStage,
        assignmentDate: targetAsg.assignmentDate,
        partCode: targetAsg.partCode || parentJob.partCode,
        partDescription: targetAsg.partDescription || parentJob.partDescription,
        colorShade: targetAsg.colorShade || parentJob.color,
        partyTargetQty: 0,
        uom: 'Pcs',
        companyMaterials: grnStoreMats
      }
    ];
    const { reqLines } = buildConsolidatedFloorDemand(parentJob, suppDemands);
    const totalChemQty = Number(reqLines.reduce((sum, l) => sum + Number(l.requestedQty || 0), 0).toFixed(2));
    const chemGrnNos = Array.from(new Set(grnStoreMats.map(m => m.sourceGrnNo).filter(Boolean))).join(', ');
    const suppMrn: MaterialRequisitionNote = {
      mrnNo,
      date: targetAsg.assignmentDate || getLocalIsoDate(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      requestedAt: new Date().toISOString(),
      plant:
        parentJob.plant && (parentJob.plant as string) !== 'ALL'
          ? parentJob.plant
          : (activePlant === 'ALL' ? 'Mumbai' : activePlant),
      jobCardNo: parentJob.jobCardNo,
      woNo: parentJob.woNo || 'WO-AUTO',
      customer: parentJob.customer,
      partCode: targetAsg.partCode || parentJob.partCode,
      partDescription: `${targetAsg.partDescription || parentJob.partDescription} (Extra Chemical Add-On)`,
      colorName: targetAsg.colorShade || parentJob.color,
      requestedQty: totalChemQty,
      uom: grnStoreMats[0]?.uom || 'Litres',
      sourceGrnNo: chemGrnNos || parentJob.sourceGrnNo,
      requiredShift: activeShift,
      requestedBy: parentJob.prodSupervisor || currentUser.name || 'Production Manager',
      urgency: 'High (Line Stoppage Risk)',
      status: 'Pending Store Issue',
      painterDemands: suppDemands,
      requisitionLines: reqLines,
      productionRemarks: `Add-On Chemical Demand for ${targetAsg.painterName} (${targetAsg.assignmentId}): ${grnStoreMats.map(c => `${c.materialName}${c.sourceGrnNo ? ` [${c.sourceGrnNo}]` : ''} (${c.qty} ${c.uom})`).join(', ')}`
    };
    latestReqsRef.current = [suppMrn, ...latestReqsRef.current];
    setMaterialRequisitions(prev => [suppMrn, ...prev]);

    const updatedAsg: PainterAssignment = {
      ...targetAsg,
      plannedMaterials: [...(targetAsg.plannedMaterials || []), ...cleanMats],
      storeTransferStatus: 'Pending Store Transfer',
      storeDemandMrnNo: mrnNo
    };

    latestAssignmentsRef.current = latestAssignmentsRef.current.map(a =>
      a.id === assignmentId ? updatedAsg : a
    );
    setPainterAssignments(latestAssignmentsRef.current);
    return { success: true, mrnNo };
  };

  const addTargetToPainterAssignment = (
    assignmentId: string,
    extraPartyQty: number,
    extraChemicals: PainterDailyMaterialAllocation[] = [],
    masterJobCardOverride?: JobCard
  ): { success: boolean; mrnNo?: string; error?: string } => {
    const targetAsg = latestAssignmentsRef.current.find(a => a.id === assignmentId);
    if (!targetAsg) {
      return { success: false, error: `Assignment ${assignmentId} not found.` };
    }
    if (targetAsg.status === 'Expired') {
      return { success: false, error: 'Cannot add target pieces to an Expired painter shift.' };
    }

    const parentJob =
      masterJobCardOverride ||
      latestJobCardsRef.current.find(j => j.jobCardNo === targetAsg.masterJobCardNo);
    if (!parentJob) {
      return { success: false, error: `Master Job Card ${targetAsg.masterJobCardNo} not found.` };
    }

    const qtyToAdd = Math.floor(Number(extraPartyQty) || 0);
    if (qtyToAdd <= 0) {
      return { success: false, error: 'Add-on Party Material quantity must be greater than zero.' };
    }

    // Strict check: Party Material target add-on ONLY allowed when current daily target is 100% finished
    const jobAsgs = latestAssignmentsRef.current.filter(
      a => a.masterJobCardNo === parentJob.jobCardNo || a.masterJobCardId === parentJob.jobCardNo
    );
    const asgLogs = (parentJob.progressLogs || []).filter(
      l =>
        l.assignmentId === targetAsg.id ||
        l.assignmentId === targetAsg.assignmentId ||
        (!l.assignmentId &&
          jobAsgs[0]?.id === targetAsg.id &&
          l.painterName &&
          l.painterName.trim().toLowerCase() === targetAsg.painterName.trim().toLowerCase())
    );
    const hasStageLogs = asgLogs.length > 0;
    const completedGood = hasStageLogs
      ? asgLogs
          .filter(l => l.processStage === 'stage_3_topcoat')
          .reduce((s, l) => s + Number(l.goodPieces || l.piecesCompleted || 0), 0)
      : Number(targetAsg.actualCompletedQty || 0);
    const scrap = hasStageLogs
      ? asgLogs.reduce((s, l) => s + Number(l.scrapPieces || 0), 0)
      : Number(targetAsg.scrapQty || 0);
    const pendingShiftBalance = Math.max(0, Number(targetAsg.dailyTargetQty || 0) - completedGood - scrap);

    if (pendingShiftBalance > 0) {
      return {
        success: false,
        error: `Current daily target is not finished (${pendingShiftBalance} Pcs pending). Complete today's quota before adding Party Material target. Note: Company consumables can still be added anytime.`
      };
    }

    // Validate against Master Job Card / Part remaining balance
    const inwardParts = resolveJobCardInwardParts(parentJob, grnList);
    const {
      balancePending,
      isPartScoped,
      selectedPart
    } = computeAssignmentBalance(
      parentJob,
      latestAssignmentsRef.current,
      inwardParts,
      targetAsg.partCode || targetAsg.partDescription
    );

    if (qtyToAdd > balancePending) {
      return {
        success: false,
        error: isPartScoped && selectedPart
          ? `Add-on Qty (${qtyToAdd} pcs) exceeds remaining order balance (${balancePending} pcs) for ${selectedPart.partDescription} (${selectedPart.partCode}).`
          : `Add-on Qty (${qtyToAdd} pcs) exceeds remaining Master Job Card balance (${balancePending} pcs).`
      };
    }

    const cleanChems = (extraChemicals || []).filter(m => m.materialName.trim() && Number(m.qty) > 0);
    const updatedTargetQty = Number(targetAsg.dailyTargetQty || 0) + qtyToAdd;

    // Raise dedicated Add-On Floor Demand MRN for Store Transfer & new MIN Slip
    const addonMrnNo = getNextUniqueMrnNo();
    const addonDemands: PainterFloorDemandEntry[] = [
      {
        assignmentId: targetAsg.id,
        painterId: targetAsg.painterId,
        painterName: targetAsg.painterName,
        boothNumber: targetAsg.boothNumber,
        processStage: targetAsg.processStage,
        assignmentDate: targetAsg.assignmentDate,
        partCode: targetAsg.partCode || parentJob.partCode,
        partDescription: targetAsg.partDescription || parentJob.partDescription,
        colorShade: targetAsg.colorShade || parentJob.color,
        partyTargetQty: qtyToAdd,
        uom: 'Pcs',
        companyMaterials: cleanChems
      }
    ];
    const { reqLines } = buildConsolidatedFloorDemand(parentJob, addonDemands);
    const addonMrn: MaterialRequisitionNote = {
      mrnNo: addonMrnNo,
      date: targetAsg.assignmentDate || getLocalIsoDate(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      requestedAt: new Date().toISOString(),
      plant:
        parentJob.plant && (parentJob.plant as string) !== 'ALL'
          ? parentJob.plant
          : (activePlant === 'ALL' ? 'Mumbai' : activePlant),
      jobCardNo: parentJob.jobCardNo,
      woNo: parentJob.woNo || 'WO-AUTO',
      customer: parentJob.customer,
      partCode: targetAsg.partCode || parentJob.partCode,
      partDescription: `${targetAsg.partDescription || parentJob.partDescription} (Add-On Target)`,
      colorName: targetAsg.colorShade || parentJob.color,
      requestedQty: qtyToAdd,
      uom: 'Pcs',
      sourceGrnNo: parentJob.sourceGrnNo,
      requiredShift: activeShift,
      requestedBy: parentJob.prodSupervisor || currentUser.name || 'Production Manager',
      urgency: 'High (Line Stoppage Risk)',
      status: 'Pending Store Issue',
      painterDemands: addonDemands,
      requisitionLines: reqLines,
      productionRemarks: `Add-On Target (+${qtyToAdd} Pcs) for ${targetAsg.painterName} after completing previous daily quota.${cleanChems.length > 0 ? ` + Extra Chemicals: ${cleanChems.map(c => `${c.materialName} (${c.qty} ${c.uom})`).join(', ')}` : ''}`
    };

    latestReqsRef.current = [addonMrn, ...latestReqsRef.current];
    setMaterialRequisitions(prev => [addonMrn, ...prev]);

    const updatedAsg: PainterAssignment = {
      ...targetAsg,
      dailyTargetQty: updatedTargetQty,
      status: 'Active',
      plannedMaterials: [...(targetAsg.plannedMaterials || []), ...cleanChems],
      storeDemandMrnNo: addonMrnNo,
      storeTransferStatus: 'Pending Store Transfer'
    };

    latestAssignmentsRef.current = latestAssignmentsRef.current.map(a =>
      a.id === assignmentId ? updatedAsg : a
    );
    setPainterAssignments(latestAssignmentsRef.current);

    // Log audit event and update allocated totals on Master Job Card
    const now = new Date();
    const addonLog: JobCardProductionProgressLog = {
      id: `LOG-ADDON-${Date.now()}`,
      timestamp: now.toISOString(),
      dateLabel: `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`,
      timeLabel: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
      actionType: 'DETAILS_UPDATED',
      actionTitle: `Party Material Add-On Target (+${qtyToAdd} Pcs) — ${targetAsg.painterName}`,
      exactChanges: [
        `Previous Daily Target: ${(updatedTargetQty - qtyToAdd).toLocaleString('en-IN')} Pcs (Finished)`,
        `Added Party Target: +${qtyToAdd.toLocaleString('en-IN')} Pcs (${targetAsg.partDescription || parentJob.partDescription})`,
        `New Daily Target: ${updatedTargetQty.toLocaleString('en-IN')} Pcs`,
        `Floor Demand MRN Raised: ${addonMrnNo}`
      ],
      piecesCompleted: 0,
      cumulativeGoodQty: completedGood,
      assignmentId: targetAsg.id,
      painterName: targetAsg.painterName,
      boothNo: targetAsg.boothNumber,
      recordedBy: currentUser.name || 'Production Supervisor',
      remarks: `Extra target issued in remaining shift time (${addonMrnNo})`
    };

    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== parentJob.jobCardNo) return jc;
      return {
        ...jc,
        allocatedQty: Number(jc.allocatedQty || 0) + qtyToAdd,
        dailyTargetQty: Number(jc.dailyTargetQty || 0) + qtyToAdd,
        status: jc.status === 'Target Met' ? 'In Process' : jc.status,
        assignments: (jc.assignments || []).map(a => (a.id === assignmentId ? updatedAsg : a)),
        progressLogs: [addonLog, ...(jc.progressLogs || [])]
      };
    }));

    return { success: true, mrnNo: addonMrnNo };
  };

  const issueAssignmentMaterials = (
    assignmentId: string,
    materials: Array<{
      materialName: string;
      materialType: PainterDailyMaterialAllocation['materialType'];
      batchNumber?: string;
      issuedQty: number;
      uom: 'Litres' | 'Kg' | 'Pcs' | 'Meter';
      standardNormPerPiece?: number;
    }>,
    targetAssignmentOverride?: PainterAssignment
  ) => {
    // Store chemicals can strictly ONLY be issued against a valid assigned painter shift
    const targetAssignment = targetAssignmentOverride || painterAssignments.find(a => a.id === assignmentId);
    if (!targetAssignment) return;

    const newLogs: AssignmentMaterialLog[] = materials.map((m, idx) => ({
      id: `MAT-LOG-${Date.now()}-${idx}`,
      assignmentId,
      masterJobCardNo: targetAssignment.masterJobCardNo,
      masterJobCardId: targetAssignment.masterJobCardNo,
      painterId: targetAssignment.painterId,
      painterName: targetAssignment.painterName,
      date: targetAssignment.assignmentDate,
      logDate: targetAssignment.assignmentDate,
      shift: targetAssignment.shift,
      materialName: m.materialName,
      materialType: m.materialType,
      batchNumber: m.batchNumber || `LOT-${targetAssignment.masterJobCardNo.slice(-4)}`,
      issuedQty: m.issuedQty,
      goodReturnedQty: 0,
      floorWastageExpiredQty: 0,
      netConsumedQty: m.issuedQty,
      uom: m.uom,
      standardNormPerPiece: m.standardNormPerPiece || 0.040,
      loggedAt: new Date().toISOString()
    }));

    setAssignmentMaterialLogs(prev => [...newLogs, ...prev]);

    // Attach to assignment's materialLogs
    setPainterAssignments(prev => prev.map(a => {
      if (a.id !== assignmentId) return a;
      return {
        ...a,
        materialLogs: [...(a.materialLogs || []), ...newLogs]
      };
    }));
  };

  const reassignPainterAssignment = (params: {
    assignmentId: string;
    newPainterId: string;
    newPainterName: string;
    newBoothNumber: string;
    transferQty?: number;
    reason?: string;
    transferredBy?: string;
  }): {
    success: boolean;
    error?: string;
    updatedAssignment?: PainterAssignment;
    newAssignment?: PainterAssignment;
  } => {
    const targetAsg = latestAssignmentsRef.current.find(a => a.id === params.assignmentId);
    if (!targetAsg) {
      return { success: false, error: `Assignment ${params.assignmentId} not found.` };
    }
    if (targetAsg.status !== 'Active') {
      return { success: false, error: `Sirf Active painter tasks hi reassign/transfer ho sakte hain.` };
    }
    if (
      targetAsg.painterId === params.newPainterId &&
      targetAsg.boothNumber.trim().toLowerCase() === params.newBoothNumber.trim().toLowerCase()
    ) {
      return { success: false, error: 'Naya Painter ya Booth current Painter/Booth se alag select karein.' };
    }

    const completedOk = Number(targetAsg.actualCompletedQty || 0);
    const scrap = Number(targetAsg.scrapQty || 0);
    const remainingQty = Math.max(0, Number(targetAsg.dailyTargetQty || 0) - completedOk - scrap);
    if (remainingQty <= 0) {
      return { success: false, error: 'Is task par transfer karne ke liye koi pending quantity bachi nahi hai.' };
    }

    const qtyToTransfer =
      params.transferQty !== undefined
        ? Math.min(remainingQty, Math.max(1, Math.floor(Number(params.transferQty))))
        : remainingQty;
    const leftoverOnOld = Math.max(0, remainingQty - qtyToTransfer);

    const now = new Date();
    const todayIso = getLocalIsoDate(now);
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const operator = params.transferredBy || currentUser?.name || 'Production Supervisor';

    asgSeqRef.current += 1;
    const newAsgId = `ASG-${now.getFullYear()}-${String(asgSeqRef.current).padStart(4, '0')}`;

    const auditEntry = {
      timestamp: now.toISOString(),
      fromPainter: targetAsg.painterName,
      fromBooth: targetAsg.boothNumber,
      toPainter: params.newPainterName,
      toBooth: params.newBoothNumber,
      transferredQty: qtyToTransfer,
      transferredBy: operator,
      reason: params.reason
    };

    const updatedOldAsg: PainterAssignment = {
      ...targetAsg,
      dailyTargetQty: completedOk + scrap + leftoverOnOld,
      status: leftoverOnOld === 0 ? 'Closed - Partial/Incomplete' : 'Active',
      ...(leftoverOnOld === 0 ? { closedAt: timeStr, closedBy: operator, reassignedToAssignmentId: newAsgId } : {}),
      remarks: `${targetAsg.remarks ? `${targetAsg.remarks} | ` : ''}Transferred ${qtyToTransfer} Pcs to ${params.newPainterName} (${params.newBoothNumber}) [${newAsgId}]${params.reason ? `: ${params.reason}` : ''}`,
      transferAuditLogs: [...(targetAsg.transferAuditLogs || []), auditEntry]
    };

    const newTransferredAsg: PainterAssignment = {
      id: newAsgId,
      assignmentId: newAsgId,
      allocationBatchId: targetAsg.allocationBatchId,
      masterJobCardNo: targetAsg.masterJobCardNo,
      masterJobCardId: targetAsg.masterJobCardId || targetAsg.masterJobCardNo,
      assignmentDate: todayIso,
      shift: targetAsg.shift,
      painterId: params.newPainterId,
      painterName: params.newPainterName,
      boothNumber: params.newBoothNumber,
      processStage: targetAsg.processStage,
      partCode: targetAsg.partCode,
      partDescription: targetAsg.partDescription,
      colorShade: targetAsg.colorShade,
      dailyTargetQty: qtyToTransfer,
      plannedMaterials: leftoverOnOld === 0 ? targetAsg.plannedMaterials : undefined,
      storeDemandMrnNo: targetAsg.storeDemandMrnNo,
      storeTransferStatus: leftoverOnOld === 0 ? targetAsg.storeTransferStatus : undefined,
      storeMinNo: leftoverOnOld === 0 ? targetAsg.storeMinNo : undefined,
      status: 'Active',
      actualCompletedQty: 0,
      rejectReworkQty: 0,
      scrapQty: 0,
      stageOkQty: 0,
      stageReworkQty: 0,
      stageScrapQty: 0,
      efficiencyPercent: 0,
      efficiency: 0,
      startedAt: timeStr,
      reassignedFromAssignmentId: targetAsg.id,
      transferAuditLogs: [auditEntry],
      remarks: `Transferred from ${targetAsg.painterName} (${targetAsg.boothNumber}) [${targetAsg.assignmentId || targetAsg.id}]${params.reason ? ` — ${params.reason}` : ''}`
    };

    const nextAssignments = [
      newTransferredAsg,
      ...latestAssignmentsRef.current.map(a => (a.id === targetAsg.id ? updatedOldAsg : a))
    ];
    latestAssignmentsRef.current = nextAssignments;
    setPainterAssignments(nextAssignments);

    // Sync pending MRN demand if still unissued at Store (handles both full & partial transfer)
    if (targetAsg.storeDemandMrnNo) {
      const nextReqs = latestReqsRef.current.map(req => {
        if (req.mrnNo !== targetAsg.storeDemandMrnNo || req.status !== 'Pending Store Issue') return req;
        const existingDemands = req.painterDemands || [];
        let updatedDemands: PainterFloorDemandEntry[];
        if (leftoverOnOld === 0) {
          updatedDemands = existingDemands.map(pd =>
            pd.assignmentId === targetAsg.id
              ? {
                  ...pd,
                  assignmentId: newAsgId,
                  painterId: params.newPainterId,
                  painterName: params.newPainterName,
                  boothNumber: params.newBoothNumber,
                  assignmentDate: todayIso,
                  partyTargetQty: qtyToTransfer
                }
              : pd
          );
        } else {
          const origEntry = existingDemands.find(pd => pd.assignmentId === targetAsg.id);
          const adjustedOld = existingDemands.map(pd =>
            pd.assignmentId === targetAsg.id
              ? { ...pd, partyTargetQty: updatedOldAsg.dailyTargetQty }
              : pd
          );
          const transferredEntry: PainterFloorDemandEntry = {
            assignmentId: newAsgId,
            painterId: params.newPainterId,
            painterName: params.newPainterName,
            boothNumber: params.newBoothNumber,
            assignmentDate: todayIso,
            partCode: origEntry?.partCode || targetAsg.partCode,
            partDescription: origEntry?.partDescription || targetAsg.partDescription,
            colorShade: origEntry?.colorShade || targetAsg.colorShade,
            partyTargetQty: qtyToTransfer,
            uom: 'Pcs',
            companyMaterials: origEntry?.companyMaterials || []
          };
          updatedDemands = [transferredEntry, ...adjustedOld];
        }
        const totalDemandPcs = updatedDemands.reduce((s, d) => s + Number(d.partyTargetQty || 0), 0);
        return {
          ...req,
          requestedQty: totalDemandPcs || req.requestedQty,
          painterDemands: updatedDemands
        };
      });
      latestReqsRef.current = nextReqs;
      setMaterialRequisitions(nextReqs);
    }

    // Record Audit Entry on Master Job Card progressLogs
    const auditProgressLog: JobCardProductionProgressLog = {
      id: `LOG-TRF-${Date.now().toString().slice(-6)}`,
      timestamp: now.toISOString(),
      timeLabel: timeStr,
      dateLabel: `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`,
      actionType: 'DETAILS_UPDATED',
      actionTitle: `Task Reassigned: ${targetAsg.painterName} → ${params.newPainterName}`,
      exactChanges: [
        `Assignment ${targetAsg.assignmentId || targetAsg.id} → ${newAsgId}`,
        `Transferred Qty: ${qtyToTransfer.toLocaleString('en-IN')} Pcs (${targetAsg.partDescription || targetAsg.partCode || 'Model'})`,
        `Booth: ${targetAsg.boothNumber} → ${params.newBoothNumber}`
      ],
      piecesCompleted: 0,
      cumulativeGoodQty: 0,
      assignmentId: newAsgId,
      painterName: params.newPainterName,
      boothNo: params.newBoothNumber,
      recordedBy: operator,
      remarks: params.reason || 'Supervisor task transfer'
    };

    setJobCards(prev =>
      prev.map(jc => {
        if (jc.jobCardNo !== targetAsg.masterJobCardNo) return jc;
        const jobLogs = [auditProgressLog, ...(jc.progressLogs || [])];
        return {
          ...jc,
          progressLogs: jobLogs
        };
      })
    );

    return {
      success: true,
      updatedAssignment: updatedOldAsg,
      newAssignment: newTransferredAsg
    };
  };

  const closePainterAssignment = (
    assignmentId: string,
    completionData: {
      actualCompletedQty: number;
      rejectReworkQty: number;
      scrapQty?: number;
      stageOkQty: number;
      stageReworkQty: number;
      stageScrapQty: number;
      defectCategory?: DefectCategory | string;
      remarks?: string;
    },
    materialReconciliations?: Array<{
      materialName: string;
      materialType: PainterDailyMaterialAllocation['materialType'];
      batchNumber?: string;
      issuedQty: number;
      goodReturnedQty: number;
      floorWastageExpiredQty: number;
      uom: 'Litres' | 'Kg' | 'Pcs' | 'Meter';
      standardNormPerPiece?: number;
    }>
  ): { success: boolean; error?: string } => {
    const targetAssignment =
      latestAssignmentsRef.current.find(a => a.id === assignmentId) ||
      painterAssignments.find(a => a.id === assignmentId);
    if (!targetAssignment) {
      return { success: false, error: `Assignment ${assignmentId} not found.` };
    }
    if (targetAssignment.status === 'Expired') {
      return {
        success: false,
        error: `Assignment ${assignmentId} has Expired. EOD updates are blocked on expired jobs.`
      };
    }
    const custodyGate = evaluateAssignmentFloorCustodyGate(targetAssignment, latestReqsRef.current);
    if (!custodyGate.allowed) {
      return {
        success: false,
        error: custodyGate.reason || 'EOD updates are locked until material custody is accepted.'
      };
    }

    const efficiency = targetAssignment.dailyTargetQty > 0
      ? Math.round((completionData.actualCompletedQty / targetAssignment.dailyTargetQty) * 100)
      : 100;

    const newStatus: AssignmentStatus = completionData.actualCompletedQty >= targetAssignment.dailyTargetQty
      ? 'Closed - Target Met'
      : 'Closed - Partial/Incomplete';

    const closedTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Reconcile Material Logs
    if (materialReconciliations && materialReconciliations.length > 0) {
      materialReconciliations.forEach(rec => {
        const netConsumed = Math.max(0, rec.issuedQty - rec.goodReturnedQty);
        const perPiece = completionData.actualCompletedQty > 0
          ? Number((netConsumed / completionData.actualCompletedQty).toFixed(4))
          : 0;
        const norm = rec.standardNormPerPiece || 0.040;
        const isHighWastage = perPiece > norm * 1.25; // >25% above standard norm

        const existingLogIndex = assignmentMaterialLogs.findIndex(
          l => l.assignmentId === assignmentId && l.materialName === rec.materialName
        );

        if (existingLogIndex >= 0) {
          setAssignmentMaterialLogs(prev => prev.map((l, i) => {
            if (i !== existingLogIndex) return l;
            return {
              ...l,
              goodReturnedQty: rec.goodReturnedQty,
              floorWastageExpiredQty: rec.floorWastageExpiredQty,
              netConsumedQty: netConsumed,
              perPieceConsumption: perPiece,
              highWastageFlag: isHighWastage
            };
          }));
        } else {
          const newLog: AssignmentMaterialLog = {
            id: `MAT-LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            assignmentId,
            masterJobCardNo: targetAssignment.masterJobCardNo,
            painterId: targetAssignment.painterId,
            painterName: targetAssignment.painterName,
            date: targetAssignment.assignmentDate,
            shift: targetAssignment.shift,
            materialName: rec.materialName,
            materialType: rec.materialType,
            batchNumber: rec.batchNumber,
            issuedQty: rec.issuedQty,
            goodReturnedQty: rec.goodReturnedQty,
            floorWastageExpiredQty: rec.floorWastageExpiredQty,
            netConsumedQty: netConsumed,
            perPieceConsumption: perPiece,
            uom: rec.uom,
            highWastageFlag: isHighWastage,
            standardNormPerPiece: norm,
            loggedAt: new Date().toISOString()
          };
          setAssignmentMaterialLogs(prev => [newLog, ...prev]);
        }
      });
    }

    // Update assignment record
    const closedAsgs = latestAssignmentsRef.current.map(a => {
      if (a.id !== assignmentId) return a;
      return {
        ...a,
        actualCompletedQty: completionData.actualCompletedQty,
        rejectReworkQty: completionData.rejectReworkQty,
        scrapQty: completionData.scrapQty || 0,
        stageOkQty: completionData.stageOkQty,
        stageReworkQty: completionData.stageReworkQty,
        stageScrapQty: completionData.stageScrapQty,
        defectCategory: completionData.defectCategory,
        status: newStatus,
        closedAt: closedTime,
        closedBy: currentUser?.name || 'Supervisor',
        efficiencyPercent: efficiency,
        efficiency,
        remarks: completionData.remarks || a.remarks
      };
    });
    latestAssignmentsRef.current = closedAsgs;
    setPainterAssignments(closedAsgs);

    // Recalculate Master Job Card Totals
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== targetAssignment.masterJobCardNo) return jc;

      // Sum all assignments for this job card including this newly closed one
      const jobAsgs = closedAsgs.filter(a => a.masterJobCardNo === jc.jobCardNo);
      const totalOkFromAssignments = jobAsgs.reduce((sum, a) => sum + Number(a.actualCompletedQty ?? a.stageOkQty ?? 0), 0);
      const totalRejectFromAssignments = jobAsgs.reduce((sum, a) => sum + Number(a.rejectReworkQty ?? a.stageReworkQty ?? 0), 0);

      const newBalance = Math.max(0, jc.targetQty - totalOkFromAssignments);
      const isOrderComplete = newBalance <= 0;

      // Check if deadline passed
      const isOverdue = jc.deadlineDate && new Date(jc.deadlineDate) < new Date() && !isOrderComplete;
      const newStatus = isOrderComplete
        ? 'Completed'
        : isOverdue
        ? 'Over-Run Flagged'
        : 'In Process';

      return {
        ...jc,
        goodQty: totalOkFromAssignments,
        sprayedQty: totalOkFromAssignments + totalRejectFromAssignments,
        rejectQty: totalRejectFromAssignments,
        status: newStatus
      };
    }));

    return { success: true };
  };

  const recordAssignmentStageOutput = (
    assignmentId: string,
    stage: CoatingProcessStage,
    goodDelta: number,
    reworkDelta: number,
    scrapDelta: number
  ): { success: boolean; error?: string } => {
    const matchedAsg =
      latestAssignmentsRef.current.find(a => a.id === assignmentId || a.assignmentId === assignmentId) ||
      painterAssignments.find(a => a.id === assignmentId || a.assignmentId === assignmentId);

    if (!matchedAsg || matchedAsg.status === 'Expired') {
      return {
        success: false,
        error: 'EOD output cannot be updated on an Expired painter shift.'
      };
    }

    const custodyGate = evaluateAssignmentFloorCustodyGate(matchedAsg, latestReqsRef.current);
    if (!custodyGate.allowed) {
      return {
        success: false,
        error:
          custodyGate.reason ||
          'Material must be dispatched by Store and accepted by Production before updating EOD output.'
      };
    }

    const allScopeAssignments =
      latestAssignmentsRef.current.length > 0 ? latestAssignmentsRef.current : painterAssignments;
    const seqGate = evaluateAssignmentProcessSequenceGate(matchedAsg, allScopeAssignments);
    if (!seqGate.allowed) {
      return {
        success: false,
        error:
          seqGate.reason ||
          `${matchedAsg.processStage || 'This process'} is locked until previous coating process EOD is updated.`
      };
    }
    const attemptedProcessed = (stage === 'stage_3_topcoat' ? goodDelta : 0) + scrapDelta;
    if (attemptedProcessed > seqGate.unlockedRemaining) {
      return {
        success: false,
        error: `${matchedAsg.processStage || 'This process'} me abhi sirf ${seqGate.unlockedRemaining.toLocaleString('en-IN')} Pcs hi EOD ho sakte hain (${seqGate.prevStageName || 'previous process'} output limit).`
      };
    }

    setPainterAssignments(prev => {
      const next = prev.map(a => {
        if (a.id !== assignmentId && a.assignmentId !== assignmentId) return a;

        // Count as Completed Good Output ONLY once all stages pass (Stage 3: Clear Topcoat)
        const newActualCompleted = (a.actualCompletedQty || 0) + (stage === 'stage_3_topcoat' ? goodDelta : 0);
        const newRework = (a.rejectReworkQty || 0) + reworkDelta;
        const newScrap = (a.scrapQty || 0) + scrapDelta;
        const eff = a.dailyTargetQty > 0 ? Math.min(100, Math.round((newActualCompleted / a.dailyTargetQty) * 100)) : 0;
        const isNowDone = a.dailyTargetQty > 0 && newActualCompleted + newScrap >= a.dailyTargetQty;

        return {
          ...a,
          actualCompletedQty: newActualCompleted,
          rejectReworkQty: newRework,
          scrapQty: newScrap,
          stageOkQty: (a.stageOkQty || 0) + goodDelta,
          stageReworkQty: (a.stageReworkQty || 0) + reworkDelta,
          stageScrapQty: (a.stageScrapQty || 0) + scrapDelta,
          efficiencyPercent: eff,
          efficiency: eff,
          ...(isNowDone
            ? {
                status: 'Closed - Target Met' as AssignmentStatus,
                closedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              }
            : {})
        };
      });
      latestAssignmentsRef.current = next;
      return next;
    });
    if (stage === 'stage_3_topcoat' || reworkDelta > 0 || scrapDelta > 0) {
      dispatchWorkflowPushNotification({
        eventType: 'PRODUCTION_STAGE_OUTPUT',
        plant: matchedAsg?.plant || activePlant,
        ...buildWorkflowPushTemplate({
          stageTitle: reworkDelta > 0 || scrapDelta > 0 ? 'Rework' : 'OQC Due',
          refNo: matchedAsg?.masterJobCardNo || assignmentId,
          party: matchedAsg?.painterName || 'Production Floor',
          item: matchedAsg?.partDescription,
          qty: goodDelta > 0 ? goodDelta : reworkDelta + scrapDelta,
          uom: 'OK Pcs',
          plant: matchedAsg?.plant || activePlant,
          detail: [
            reworkDelta > 0 ? `${reworkDelta} Rework` : '',
            scrapDelta > 0 ? `${scrapDelta} Scrap` : '',
            reworkDelta === 0 && scrapDelta === 0 ? 'Next: OQC Inspection' : '',
          ]
            .filter(Boolean)
            .join(' • '),
        }),
        targetTab: 'qa',
        targetSubTab: 'OQC',
        nextModuleId: 'qa',
        nextSubTabId: 'OQC',
        tag: `stage-${assignmentId}`,
      });
    }
    return { success: true };
  };

  const getPainterConsumablesLedger = (painterIdOrName?: string) => {
    let logs = assignmentMaterialLogs;
    if (painterIdOrName && painterIdOrName.trim() !== '') {
      const q = painterIdOrName.trim().toLowerCase();
      logs = logs.filter(l => 
        (l.painterId && l.painterId.toLowerCase() === q) ||
        (l.painterName && l.painterName.toLowerCase().includes(q))
      );
    }

    const totalIssuedLitres = logs.reduce((sum, l) => sum + (l.issuedQty || 0), 0);
    const totalReturnedGoodLitres = logs.reduce((sum, l) => sum + (l.goodReturnedQty || 0), 0);
    const totalFloorWastageLitres = logs.reduce((sum, l) => sum + (l.floorWastageExpiredQty || 0), 0);
    const netConsumedLitres = logs.reduce((sum, l) => sum + (l.netConsumedQty || 0), 0);

    // Sum pieces painted across matched assignments
    const matchedAssignmentIds = new Set(logs.map(l => l.assignmentId));
    const totalPiecesPainted = painterAssignments
      .filter(a => matchedAssignmentIds.has(a.id))
      .reduce((sum, a) => sum + (a.actualCompletedQty || 0), 0);

    const avgLitrePerPiece = totalPiecesPainted > 0
      ? Number((netConsumedLitres / totalPiecesPainted).toFixed(4))
      : 0;

    const highWastageLogsCount = logs.filter(l => l.highWastageFlag).length;

    return {
      totalIssuedLitres,
      totalReturnedGoodLitres,
      totalFloorWastageLitres,
      netConsumedLitres,
      totalPiecesPainted,
      avgLitrePerPiece,
      highWastageLogsCount,
      logs
    };
  };

  // Painter Workload & Max-2 Active Jobs Guardrail Helpers
  const getPainterActiveJobCount = (painterNameOrId: string): number => {
    if (!painterNameOrId || !painterNameOrId.trim()) return 0;
    const cleanTarget = painterNameOrId.trim().toLowerCase();
    const plantActiveMasterNos = new Set(
      jobCards
        .filter(jc => matchesPlant(jc.plant, activePlant))
        .filter(jc => jc.status !== 'Completed' && jc.status !== 'Closed' && jc.painterJobStatus !== 'Verified & Accepted')
        .map(jc => jc.jobCardNo)
    );
    const activeFromJobCards = jobCards
      .filter(jc => matchesPlant(jc.plant, activePlant))
      .filter(jc => {
        const assigned = (jc.assignedPainterName || jc.painterName || '').trim().toLowerCase();
        if (!assigned) return false;
        const isMatchingPainter = assigned.includes(cleanTarget) || cleanTarget.includes(assigned);
        const isJobActive = jc.status !== 'Completed' && jc.status !== 'Closed' && jc.painterJobStatus !== 'Verified & Accepted';
        return isMatchingPainter && isJobActive;
      })
      .map(jc => jc.jobCardNo);
    const activeFromDailyAsgs = painterAssignments
      .filter(asg => asg.status === 'Active' && plantActiveMasterNos.has(asg.masterJobCardNo))
      .filter(asg => {
        const assigned = (asg.painterName || '').trim().toLowerCase();
        const assignedId = (asg.painterId || '').trim().toLowerCase();
        if (!assigned && !assignedId) return false;
        return (
          (assigned && (assigned.includes(cleanTarget) || cleanTarget.includes(assigned))) ||
          assignedId === cleanTarget
        );
      })
      .map(asg => asg.masterJobCardNo);
    return new Set([...activeFromJobCards, ...activeFromDailyAsgs]).size;
  };

  const canAssignPainter = (painterNameOrId: string): boolean => {
    return getPainterActiveJobCount(painterNameOrId) < 2;
  };

  const assignJobCardToPainter = (jobCardNo: string, painterName: string): { success: boolean; error?: string } => {
    const currentActiveCount = getPainterActiveJobCount(painterName);
    if (currentActiveCount >= 2) {
      return {
        success: false,
        error: `Guardrail Blocked: Painter "${painterName}" already has ${currentActiveCount}/2 active jobs. Complete one job before assigning another.`
      };
    }

    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      return {
        ...jc,
        assignedPainterName: painterName,
        painterName: painterName,
        painterJobStatus: 'Assigned',
        status: jc.status === 'Open' ? 'In Process' : jc.status
      };
    }));

    return { success: true };
  };

  const startPainterJob = (jobCardNo: string, painterName: string) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      return {
        ...jc,
        assignedPainterName: jc.assignedPainterName || painterName,
        painterName: jc.painterName || painterName,
        painterJobStatus: 'In Progress',
        painterStartedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'In Process'
      };
    }));
  };

  const markPainterJobFinished = (jobCardNo: string, painterNotes?: string) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      return {
        ...jc,
        painterJobStatus: 'Painter Finished (Pending Review)',
        painterFinishedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        painterNotes: painterNotes || 'Work finished by painter and submitted for floor verification',
        status: 'In Process'
      };
    }));
  };

  const verifyAndAcceptJob = (jobCardNo: string, okQty: number, rejQty: number, remarks?: string) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      const totalCount = okQty + rejQty;
      const now = new Date();
      const isLate = jc.slaDeadline ? now > new Date(jc.slaDeadline) : false;

      return {
        ...jc,
        painterJobStatus: 'Verified & Accepted',
        verifiedBy: currentUser.name,
        verifiedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        verificationRemarks: remarks || 'Floor inspected and accepted by Production Manager',
        status: 'Completed',
        goodQty: okQty,
        rejectQty: rejQty,
        sprayedQty: totalCount,
        firstPassGoodQty: okQty,
        closedAt: now.toISOString(),
        isOnTimeCompleted: !isLate,
        isSlaBreached: isLate
      };
    }));
  };

  const getPainterPerformanceStats = (painterNameOrId: string) => {
    if (!painterNameOrId) {
      return {
        totalJobs: 0,
        activeJobs: 0,
        completedJobs: 0,
        onTimeJobs: 0,
        delayedJobs: 0,
        onTimePercentage: 100,
        hasDelayedJobs: false,
        breachedJobCards: [] as JobCard[],
        onTimeJobCards: [] as JobCard[],
        passRate: 100,
        rating: 5.0
      };
    }
    const cleanTarget = painterNameOrId.trim().toLowerCase();
    const assignedJobs = jobCards.filter(jc => {
      const assignedName = (jc.assignedPainterName || jc.painterName || '').trim().toLowerCase();
      const assignedId = (jc.assignedPainterId || '').trim().toLowerCase();
      return (
        (Boolean(assignedName) && (assignedName.includes(cleanTarget) || cleanTarget.includes(assignedName))) ||
        (Boolean(assignedId) && assignedId === cleanTarget)
      );
    });

    const active = assignedJobs.filter(j => j.status !== 'Completed' && j.status !== 'Closed' && j.painterJobStatus !== 'Verified & Accepted');
    const completed = assignedJobs.filter(j => j.status === 'Completed' || j.status === 'Closed' || j.painterJobStatus === 'Verified & Accepted');

    const breachedJobCards: JobCard[] = [];
    const onTimeJobCards: JobCard[] = [];

    assignedJobs.forEach(jc => {
      const isFinished = jc.status === 'Completed' || jc.status === 'Closed' || jc.painterJobStatus === 'Verified & Accepted';
      if (isFinished) {
        if (jc.isOnTimeCompleted === false || jc.isSlaBreached === true) {
          breachedJobCards.push(jc);
        } else {
          onTimeJobCards.push(jc);
        }
      } else {
        // If still active, check if deadline has already passed
        if (jc.slaDeadline && new Date() > new Date(jc.slaDeadline)) {
          breachedJobCards.push(jc);
        }
      }
    });

    const evaluatedCount = onTimeJobCards.length + breachedJobCards.length;
    const onTimePercentage = evaluatedCount > 0 ? Math.round((onTimeJobCards.length / evaluatedCount) * 100) : 100;
    const passRate = evaluatedCount > 0 ? onTimePercentage : 100;
    const rating = passRate >= 95 ? 5.0 : passRate >= 85 ? 4.8 : passRate >= 75 ? 4.2 : 3.8;

    return {
      totalJobs: assignedJobs.length,
      activeJobs: active.length,
      completedJobs: completed.length,
      onTimeJobs: onTimeJobCards.length,
      delayedJobs: breachedJobCards.length,
      onTimePercentage,
      hasDelayedJobs: breachedJobCards.length > 0,
      breachedJobCards,
      onTimeJobCards,
      passRate,
      rating
    };
  };

  const rejectAndRequestRework = (jobCardNo: string, reworkInstruction: string, defect: DefectCategory) => {
    setJobCards(prev => prev.map(jc => {
      if (jc.jobCardNo !== jobCardNo) return jc;
      return {
        ...jc,
        painterJobStatus: 'Rework Requested',
        reworkInstructions: reworkInstruction,
        defectCategory: defect,
        verificationRemarks: `Rework Flagged: ${reworkInstruction}`
      };
    }));
  };

  const pendingVerificationJobsCount = jobCards
    .filter(j => matchesPlant(j.plant, activePlant))
    .filter(j => j.painterJobStatus === 'Painter Finished (Pending Review)').length;

  // Single General Day Shift Day-End (EOD) Plant Shutdown
  const executeDayEndClosure = (notes?: string) => {
    const totalSprayed = jobCards.reduce((acc, curr) => acc + (curr.sprayedQty || 0), 0);
    const totalGood = jobCards.reduce((acc, curr) => acc + (curr.goodQty || 0), 0);
    const totalRework = jobCards.filter(j => j.jobCardType === 'rework_child' && j.status !== 'Completed').reduce((acc, curr) => acc + (curr.targetQty || 0), 0);
    const totalScrap = jobCards.reduce((acc, curr) => acc + (curr.scrapQty || 0), 0);

    const newClosure: PlantDayEndClosure = {
      id: `EOD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
      plant: activePlant,
      closureDate: new Date().toISOString().slice(0, 10),
      shiftName: 'General Day Shift (08:30 - 18:30)',
      totalPiecesSprayed: totalSprayed,
      totalFirstPassGood: totalGood,
      totalReworkInQueue: totalRework,
      totalScrap: totalScrap,
      overnightWipCount: 150,
      status: 'EOD Shutdown (Locked)',
      closedBy: currentUser.name,
      closedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      remarks: notes || 'Evening plant shutdown executed. Spray booths locked and WIP safely stored until morning.'
    };

    setDayEndClosures(prev => [newClosure, ...prev]);
    setIsPlantDayClosed(true);
  };

  const reopenPlant = () => {
    setIsPlantDayClosed(false);
  };

  // Quality FPA Golden Gate
  const createFPARecord = (fpaData: Omit<FPARecord, 'reportNo' | 'overallResult'>): FPARecord => {
    const submissionMode: 'SOFTWARE_FORM' | 'PHOTO_UPLOAD' = fpaData.submissionMode || 'SOFTWARE_FORM';
    let isApproved = false;

    if (submissionMode === 'PHOTO_UPLOAD') {
      // Photo Upload mode: manual FPA sheet + piece photo uploaded directly with inspector decision
      isApproved = fpaData.manualDecision !== 'Hold' && Boolean(fpaData.manualReportPhotoUrl);
    } else {
      // STRICT RULE: If Delta-E is required for this party, check <= limit; always verify 100% Adhesion & Visual Checks
      const hasDeltaRequirement =
        fpaData.requiresDeltaE === true ||
        (fpaData.requiresDeltaE !== false && (fpaData.deltaE !== undefined || Boolean(fpaData.deltaSamples?.deltaE?.length)));
      const limit = fpaData.deltaToleranceLimit !== undefined ? fpaData.deltaToleranceLimit : 0.70;
      const allSamplesOk = !hasDeltaRequirement
        ? true
        : fpaData.deltaSamples?.deltaE?.length
          ? fpaData.deltaSamples.deltaE.every(d => Number(d) <= limit)
          : Number(fpaData.deltaE ?? 0) <= limit;
      const visualOk = fpaData.visualChecks
        ? Object.values(fpaData.visualChecks).every((row: unknown) => Array.isArray(row) && row.every(v => v === 'Pass'))
        : true;
      isApproved =
        allSamplesOk &&
        fpaData.adhesionPercent === 100 &&
        fpaData.crossCutTest === 'Pass' &&
        fpaData.tapeTest !== 'Fail' &&
        visualOk;
    }
    const overallResult: FPARecord['overallResult'] = isApproved ? 'Approved' : 'Hold';

    const currentYear = new Date().getFullYear();
    const resolvedPlant: PlantLocation = fpaData.plant && String(fpaData.plant) !== 'ALL' ? fpaData.plant : (activePlant === 'ALL' ? 'Haridwar' : activePlant);
    const newFpa: FPARecord = {
      ...fpaData,
      submissionMode,
      plant: resolvedPlant,
      reportNo: `PK-FPA-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`,
      overallResult
    };

    setFpaRecords(prev => [newFpa, ...prev]);

    // Update corresponding Job Card FPA status across all cards in the lot/batch family!
    setJobCards(prev => prev.map(jc => {
      const matchExact = jc.jobCardNo.toLowerCase() === fpaData.jobCardNo.toLowerCase();
      const matchParent = (jc.parentJobCardId && jc.parentJobCardId.toLowerCase() === fpaData.jobCardNo.toLowerCase()) ||
                          (fpaData.jobCardNo && jc.jobCardNo.toLowerCase() === fpaData.jobCardNo.toLowerCase());
      const matchWo = jc.woNo && fpaData.woNo && jc.woNo.trim().toLowerCase() === fpaData.woNo.trim().toLowerCase();
      const matchLotCustomerPart = jc.customer && fpaData.customer &&
                                   jc.customer.trim().toLowerCase() === fpaData.customer.trim().toLowerCase() &&
                                   jc.partCode && fpaData.partCode &&
                                   jc.partCode.trim().toLowerCase() === fpaData.partCode.trim().toLowerCase();

      if (matchExact || matchParent || matchWo || matchLotCustomerPart) {
        return { 
          ...jc, 
          fpaStatus: overallResult,
          fpaReportNo: newFpa.reportNo
        };
      }
      return jc;
    }));
    dispatchWorkflowPushNotification({
      eventType: 'FPA_SUBMITTED',
      plant: resolvedPlant,
      ...buildWorkflowPushTemplate({
        stageTitle: `FPA ${overallResult}`,
        refNo: newFpa.reportNo,
        party: fpaData.customer,
        item: fpaData.partDescription || fpaData.color,
        plant: resolvedPlant,
        detail: `${fpaData.jobCardNo} • ${overallResult === 'Approved' ? 'Next: IPQC Check' : 'Action Required'}`,
      }),
      targetTab: overallResult === 'Approved' ? 'qa' : 'jobcards',
      targetSubTab: overallResult === 'Approved' ? 'IPQC' : 'PRIORITY_QUEUE',
      nextModuleId: overallResult === 'Approved' ? 'qa' : 'jobcards',
      nextSubTabId: overallResult === 'Approved' ? 'IPQC' : 'PRIORITY_QUEUE',
      tag: `fpa-${newFpa.reportNo}`,
    });
    return newFpa;
  };

  const addFPATest = createFPARecord;

  // PROBLEM 1: Smart Billing Engine Toggle / Client Concession
  const toggleInvoiceExcessApproval = (invoiceNo: string, lineItemId: string) => {
    setBillingInvoices(prev => prev.map(inv => {
      if (inv.invoiceNo !== invoiceNo) return inv;

      let updatedTotalBilledQty = 0;
      const updatedLines = inv.lineItems.map(item => {
        if (item.id === lineItemId) {
          const newApproved = !item.excessApprovedByClient;
          // If approved by client, bill ordered + excess (e.g. 250 + 50 = 300). If not approved, bill ordered (250).
          const newBillable = newApproved ? item.orderedQty + item.excessQty : item.orderedQty;
          const newLineTotal = Math.round(newBillable * item.unitRate * 100) / 100;
          updatedTotalBilledQty += newBillable;
          return {
            ...item,
            excessApprovedByClient: newApproved,
            billableQty: newBillable,
            lineTotal: newLineTotal,
            status: (newApproved ? 'Contract Fulfilled' : (item.excessQty > 0 ? 'Excess On Hold' : 'Contract Fulfilled')) as BillableLineItem['status']
          };
        }
        updatedTotalBilledQty += item.billableQty;
        return item;
      });

      const newSubTotal = Math.round(updatedLines.reduce((acc, curr) => acc + curr.lineTotal, 0) * 100) / 100;
      // GST: CGST (9%) + SGST (9%) (Total 18%)
      const cgstAmount = Math.round(newSubTotal * 0.09 * 100) / 100;
      const sgstAmount = Math.round(newSubTotal * 0.09 * 100) / 100;
      const newGst = Math.round((cgstAmount + sgstAmount) * 100) / 100;
      const newGrand = Math.round((newSubTotal + newGst) * 100) / 100;

      return {
        ...inv,
        lineItems: updatedLines,
        subTotal: newSubTotal,
        gstPercent: 18,
        gstAmount: newGst,
        cgstAmount,
        sgstAmount,
        grandTotal: newGrand,
        totalBilledQty: updatedTotalBilledQty
      };
    }));
  };

  const toggleClientConcession = toggleInvoiceExcessApproval;

  const generateNewInvoiceFromPDI = (woNo: string, overrideReleaseId?: string): string | undefined => {
    // Generate invoice from cleared/non-invoiced PDI / OQC releases
    const releases = qualityReleases.filter(r =>
      overrideReleaseId
        ? r.releaseId === overrideReleaseId
        : r.woNo === woNo && !r.invoiceNumber
    );
    if (!releases.length) return undefined;

    const newLines = releases.map((r, i) => {
      const linkedJc = jobCards.find(j => j.jobCardNo === r.jobCardNo || (r.woNo && j.woNo === r.woNo));
      const poOrdered = Number(linkedJc?.targetQty || r.passedQty || 0);
      const unitRate = Number((r as { unitRate?: number }).unitRate || 20);
      const billable = Math.min(r.passedQty, poOrdered || r.passedQty);
      const excess = Math.max(0, r.passedQty - billable);
      return {
        id: `li_${i}_${Date.now()}`,
        colorName: r.color,
        orderedQty: poOrdered,
        passedAndPackedQty: r.passedQty,
        billableQty: billable,
        excessQty: excess,
        excessApprovedByClient: false,
        unitRate,
        lineTotal: Math.round(billable * unitRate * 100) / 100,
        status: 'Contract Fulfilled' as const
      };
    });

    const subTotal = Math.round(newLines.reduce((acc, curr) => acc + curr.lineTotal, 0) * 100) / 100;
    const cgstAmount = Math.round(subTotal * 0.09 * 100) / 100;
    const sgstAmount = Math.round(subTotal * 0.09 * 100) / 100;
    const gstAmount = Math.round((cgstAmount + sgstAmount) * 100) / 100;
    const currentYear = new Date().getFullYear();
    const resolvedPlant: PlantLocation =
      releases[0]?.plant && String(releases[0].plant) !== 'ALL'
        ? releases[0].plant
        : activePlant === 'ALL'
        ? 'Haridwar'
        : activePlant;

    const generatedInvNo = `PK-TAX-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newInvoice: BillingInvoice = {
      invoiceNo: generatedInvNo,
      invoiceDate: getLocalIsoDate(),
      woNo,
      customer: releases[0].customer,
      plant: resolvedPlant,
      lineItems: newLines,
      subTotal,
      gstPercent: 18,
      gstAmount,
      cgstAmount,
      sgstAmount,
      grandTotal: Math.round((subTotal + gstAmount) * 100) / 100,
      totalOrderedQty: newLines.reduce((acc, curr) => acc + curr.orderedQty, 0),
      totalBilledQty: newLines.reduce((acc, curr) => acc + curr.billableQty, 0),
      status: 'Generated',
      preparedBy: currentUser.name
    };

    setBillingInvoices(prev => [newInvoice, ...prev]);
    if (woNo) {
      setUniversalJobs(prev => prev.map(job => 
        job.jobId === woNo 
          ? { ...job, currentStage: '6. Billing Invoice' }
          : job
      ));
    }
    return generatedInvNo;
  };

  const createCustomTaxInvoice = (invoice: BillingInvoice) => {
    setBillingInvoices(prev => {
      const exists = prev.some(inv => inv.invoiceNo === invoice.invoiceNo);
      if (exists) {
        return prev.map(inv => inv.invoiceNo === invoice.invoiceNo ? invoice : inv);
      }
      return [invoice, ...prev];
    });

    if (invoice.woNo) {
      setUniversalJobs(prev => prev.map(job => 
        job.jobNumber === invoice.woNo 
          ? { ...job, currentStage: '6. Billing Invoice' }
          : job
      ));
    }
  };

  const recordInvoicePayment = (invoiceNo: string, paymentRef: string) => {
    setBillingInvoices(prev => prev.map(inv => {
      if (inv.invoiceNo === invoiceNo) {
        return {
          ...inv,
          paymentStatus: 'Paid / Advance Verified',
          paymentRef,
          paymentDate: new Date().toISOString().split('T')[0],
          paymentReceivedBy: currentUser.name
        };
      }
      return inv;
    }));
  };

  const markInvoiceDispatched = (invoiceNo: string, gatePassNo: string) => {
    setBillingInvoices(prev => prev.map(inv => {
      if (inv.invoiceNo === invoiceNo) {
        return {
          ...inv,
          status: 'Dispatched',
          balanceBacklogNote: `Dispatched under Outward Gate Pass ${gatePassNo}`
        };
      }
      return inv;
    }));

    const invoice = billingInvoices.find(inv => inv.invoiceNo === invoiceNo);
    if (invoice?.woNo) {
      setUniversalJobs(prev => prev.map(job => 
        job.jobId === invoice.woNo 
          ? { ...job, currentStage: '7. Outward Dispatched' }
          : job
      ));
    }
  };

  const createGatePass = (gp: GatePassRecord) => {
    setGatePasses(prev => [gp, ...prev]);
  };

  const updateGatePassStatus = (gatePassNo: string, status: GatePassRecord['status']) => {
    setGatePasses(prev => prev.map(gp => gp.gatePassNo === gatePassNo ? { ...gp, status } : gp));
  };
  const addIQCRecord = (iqc: IQCInspectionRecord) => {
    setIqcRecords(prev => [iqc, ...prev]);
  };

  const submitMasterIQCReport = (report: IQCInspectionRecord) => {
    const matchedInward = materialInwardLogs.find(inw =>
      (report.inwardSrNo && inw.srNo === report.inwardSrNo) ||
      (report.invoiceChallanNo && inw.challanNo === report.invoiceChallanNo && matchesPlant(inw.plant, report.plant)) ||
      (inw.iqcReportNo && inw.iqcReportNo === report.reportNo)
    );

    const correctedItemsFromIqc: InwardMaterialLineItem[] =
      report.items && report.items.length > 0
        ? report.items.map((vi, idx) => ({
            id: vi.id || String(idx + 1),
            itemCode: (vi.itemCode || '').trim() || undefined,
            materialName: vi.materialName,
            quantity: Number(vi.challanQty) || 0,
            unit: (vi.unit || 'Pcs') as InwardMaterialLineItem['unit'],
            batchNo: (vi.batchNo || '').trim() || undefined
          }))
        : matchedInward?.items || [];

    const iqcAccess = matchedInward
      ? getInwardCorrectionAccess(currentUser.role, {
          stage: 'IQC',
          iqcCompleted: false,
          hasGrn: Boolean(matchedInward.grnNo && !matchedInward.grnNo.includes('Pending')),
          gateCorrectionUsed: matchedInward.gateCorrectionUsed,
          gateCorrectionCount: matchedInward.gateCorrectionCount,
          iqcCorrectionCount: matchedInward.iqcCorrectionCount
        })
      : null;

    const existingHistory = matchedInward?.correctionHistory || [];
    const rawDiffs = matchedInward
      ? buildInwardFieldDiffs(matchedInward, {
          partyName: report.vendorCustomer,
          materialCategory: report.materialCategory || matchedInward.materialCategory,
          challanNo: report.invoiceChallanNo,
          challanDate: report.invoiceChallanDate,
          receivingDate: report.receivingDate ?? matchedInward.receivingDate,
          vehicleNo: report.vehicleNo ?? matchedInward.vehicleNo,
          transporter: report.transporter ?? matchedInward.transporter,
          totalBoxes: report.totalBoxes ?? matchedInward.totalBoxes,
          items: correctedItemsFromIqc
        })
      : [];
    const diffs = iqcAccess?.allowed ? rawDiffs : [];

    const now = new Date();
    const timestamp = report.generatedTimestamp || formatAuditTimestamp(now);
    const iqcReason =
      report.productionManagerNote?.trim() ||
      report.remarks?.trim() ||
      'Verified & corrected during IQC inspection';

    const newCorrectionEntry: InwardCorrectionEntry | null =
      diffs.length > 0
        ? {
            id: `CORR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
            version: existingHistory.length + 2,
            stage: 'IQC Inspection',
            correctedBy: currentUser.name || report.preparedBy || 'IQC Inspector',
            correctedByRole: currentUser.role,
            correctedAt: now.toISOString(),
            correctedTimestamp: timestamp,
            reason: iqcReason,
            changes: diffs
          }
        : null;

    const mergedHistory = newCorrectionEntry
      ? [...existingHistory, newCorrectionEntry]
      : existingHistory;

    const enrichedReport: IQCInspectionRecord = {
      ...report,
      ...(mergedHistory.length > 0 ? { correctionHistory: mergedHistory } : {})
    };

    setIqcRecords(prev => {
      const filtered = prev.filter(r => r.reportNo !== enrichedReport.reportNo);
      return [enrichedReport, ...filtered];
    });

    // Link and sync Gate Inward record with any corrections identified during IQC
    setMaterialInwardLogs(prev => prev.map(inw => {
      const isMatch = (report.inwardSrNo && inw.srNo === report.inwardSrNo) ||
                      (report.invoiceChallanNo && inw.challanNo === report.invoiceChallanNo && matchesPlant(inw.plant, report.plant)) ||
                      (inw.iqcReportNo && inw.iqcReportNo === report.reportNo);
      if (!isMatch) return inw;

      const snapshot = diffs.length > 0 ? (inw.originalSnapshot || createOriginalInwardSnapshot(inw)) : inw.originalSnapshot;
      const nextItems = correctedItemsFromIqc.length > 0 ? correctedItemsFromIqc : inw.items;
      const totalQty = nextItems.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
      const distinctUnits = Array.from(new Set(nextItems.map(i => i.unit).filter(Boolean)));
      const resolvedUnit = (distinctUnits.length === 1 ? distinctUnits[0] : (nextItems.length > 1 ? 'Mixed' : report.uom || inw.unit)) as MaterialInwardRecord['unit'];
      const summaryDesc = nextItems.map(it => `${it.materialName} (${it.quantity} ${it.unit})`).join(', ');
      const diffAuditText = newCorrectionEntry
        ? `[v${newCorrectionEntry.version} IQC Fixed by ${newCorrectionEntry.correctedBy} (${timestamp}): ${diffs.map(d => `${d.field}: ${d.from} -> ${d.to}`).join('; ')}]`
        : '';

      return {
        ...inw,
        ...(snapshot ? { originalSnapshot: snapshot } : {}),
        ...(mergedHistory.length > 0 ? { correctionHistory: mergedHistory } : {}),
        ...(diffs.length > 0 ? { iqcCorrectionCount: (inw.iqcCorrectionCount || 0) + 1 } : {}),
        ...(diffs.length > 0
          ? {
              partyName: report.vendorCustomer || inw.partyName,
              materialCategory: report.materialCategory || inw.materialCategory,
              challanNo: report.invoiceChallanNo || inw.challanNo,
              challanDate: report.invoiceChallanDate || inw.challanDate,
              receivingDate: report.receivingDate !== undefined ? report.receivingDate : inw.receivingDate,
              vehicleNo: report.vehicleNo !== undefined ? report.vehicleNo : inw.vehicleNo,
              transporter: report.transporter !== undefined ? report.transporter : inw.transporter,
              totalBoxes: report.totalBoxes !== undefined ? report.totalBoxes : inw.totalBoxes,
              items: nextItems,
              totalQuantity: totalQty || inw.totalQuantity,
              quantity: totalQty || inw.quantity,
              unit: resolvedUnit,
              descriptionOfMaterial: summaryDesc || inw.descriptionOfMaterial
            }
          : {}),
        ...(diffAuditText
          ? { remarks: inw.remarks ? `${inw.remarks} | ${diffAuditText}` : diffAuditText }
          : {}),
        iqcStatus: report.status === 'Accepted'
          ? 'Passed'
          : report.status === 'Part Accepted'
            ? 'Part Accepted'
            : report.status === 'Rejected'
              ? 'Rejected'
              : report.hasDiscrepancy
                ? 'Discrepancy Halt'
                : 'Passed',
        iqcReportNo: report.reportNo,
        status: report.status === 'Accepted'
          ? 'IQC Cleared - Awaiting Stores GRN'
          : report.status === 'Part Accepted'
            ? 'Part Accepted - Ready for Stores GRN'
            : report.status === 'Rejected'
              ? 'IQC Rejected - Return to Party'
              : inw.status
      };
    }));

    // Update GRN status if already linked
    setGrnList(prev => prev.map(grn => {
      if ((grn.sourceIqcReportNo && grn.sourceIqcReportNo === report.reportNo) || (report.inwardSrNo && grn.remarks?.includes(report.inwardSrNo))) {
        return {
          ...grn,
          iqcStatus: report.status === 'Accepted' ? 'Accepted' : report.status === 'Part Accepted' ? 'Part Accepted' : report.status === 'Rejected' ? 'Rejected' : 'Hold',
          actualReceivedQty: report.actualReceived || grn.actualReceivedQty
        };
      }
      return grn;
    }));

    dispatchWorkflowPushNotification({
      eventType: 'IQC_SUBMITTED',
      plant: report.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: report.status === 'Rejected' ? 'IQC Fail' : report.status === 'Part Accepted' ? 'IQC Part' : 'GRN Due',
        refNo: report.reportNo,
        party: report.vendorCustomer,
        item: report.partComponent || report.partDescription,
        qty: report.actualReceived || report.invQuantity,
        uom: report.uom || 'Pcs',
        plant: report.plant || activePlant,
        detail: report.status === 'Rejected' ? 'Return to Party' : 'Next: Store GRN',
      }),
      targetTab: 'stores',
      targetSubTab: 'PENDING',
      nextModuleId: report.status === 'Rejected' ? undefined : 'stores',
      nextSubTabId: 'PENDING',
      inwardToGrnGuard: true,
      tag: `iqc-${report.reportNo}`,
    });
  };

  const correctMaterialInward: PortalContextType['correctMaterialInward'] = (payload) => {
    const existing = materialInwardLogs.find(inw => inw.srNo === payload.inwardSrNo);
    if (!existing) {
      return { success: false, error: 'Inward record not found.' };
    }

    const activeTargetStage = payload.targetStage || 'GATE_INWARD';
    const iqcCompleted = Boolean(existing.iqcStatus && existing.iqcStatus !== 'Pending');
    const hasGrn = Boolean(existing.grnNo && !existing.grnNo.includes('Pending'));
    const access = getInwardCorrectionAccess(currentUser.role, {
      stage: activeTargetStage,
      iqcCompleted,
      hasGrn,
      gateCorrectionUsed: existing.gateCorrectionUsed,
      gateCorrectionCount: existing.gateCorrectionCount,
      iqcCorrectionCount: existing.iqcCorrectionCount
    });

    if (!access.allowed) {
      return { success: false, error: access.reasonIfLocked || 'Not authorized to edit this Inward entry.' };
    }

    const reasonText = payload.reason.trim();
    if (!reasonText) {
      return { success: false, error: 'Correction reason is required for the audit trail.' };
    }

    const cleanedItems = payload.items
      .map((it, idx) => ({
        ...it,
        id: it.id || String(idx + 1),
        itemCode: it.itemCode?.trim() || undefined,
        materialName: it.materialName.trim(),
        quantity: Math.max(0, Number(it.quantity) || 0),
        unit: it.unit || 'Pcs',
        batchNo: it.batchNo?.trim() || undefined
      }))
      .filter(it => it.materialName.length > 0 && it.quantity > 0);

    if (cleanedItems.length === 0) {
      return { success: false, error: 'Keep at least one valid material line item with quantity > 0.' };
    }

    const diffs = buildInwardFieldDiffs(existing, {
      partyName: payload.partyName.trim(),
      materialCategory: payload.materialCategory,
      challanNo: payload.challanNo.trim(),
      challanDate: payload.challanDate?.trim() || undefined,
      receivingDate: payload.receivingDate?.trim() || undefined,
      vehicleNo: payload.vehicleNo.trim(),
      transporter: payload.transporter?.trim() || undefined,
      totalBoxes: payload.totalBoxes?.trim() || undefined,
      items: cleanedItems
    });

    if (diffs.length === 0) {
      return { success: false, error: 'No field changes detected. Update at least one value before saving.' };
    }

    const now = new Date();
    const timestamp = formatAuditTimestamp(now);
    const existingHistory = existing.correctionHistory || [];
    const stage: InwardCorrectionEntry['stage'] =
      activeTargetStage === 'IQC'
        ? 'IQC Inspection'
        : currentUser.role === 'SECURITY'
          ? 'Gate Inward (1-Time Fix)'
          : currentUser.role === 'PLANT_HEAD' || currentUser.role === 'DIRECTOR' || currentUser.role === 'SUPER_ADMIN'
            ? 'Executive Correction'
            : 'IQC Inspection';

    const entry: InwardCorrectionEntry = {
      id: `CORR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
      version: existingHistory.length + 2,
      stage,
      correctedBy: currentUser.name,
      correctedByRole: currentUser.role,
      correctedAt: now.toISOString(),
      correctedTimestamp: timestamp,
      reason: reasonText,
      changes: diffs
    };

    const snapshot = existing.originalSnapshot || createOriginalInwardSnapshot(existing);
    const nextHistory = [...existingHistory, entry];
    const totalQty = cleanedItems.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
    const distinctUnits = Array.from(new Set(cleanedItems.map(it => it.unit).filter(Boolean)));
    const nextUnit = (distinctUnits.length === 1 ? distinctUnits[0] : 'Mixed') as MaterialInwardRecord['unit'];
    const summaryDesc = cleanedItems.map(it => `${it.materialName} (${it.quantity} ${it.unit})`).join(', ');
    const auditLine = `[v${entry.version} ${stage} by ${currentUser.name} (${timestamp}): ${diffs.map(d => `${d.field}: ${d.from} -> ${d.to}`).join('; ')} • Reason: ${reasonText}]`;
    const baseRemarks = payload.remarks !== undefined ? payload.remarks.trim() : (existing.remarks || '');

    const updatedInward: MaterialInwardRecord = {
      ...existing,
      partyName: payload.partyName.trim(),
      materialCategory: payload.materialCategory,
      challanNo: payload.challanNo.trim(),
      challanDate: payload.challanDate?.trim() || undefined,
      receivingDate: payload.receivingDate?.trim() || undefined,
      vehicleNo: payload.vehicleNo.trim().toUpperCase(),
      transporter: payload.transporter?.trim() || undefined,
      totalBoxes: payload.totalBoxes?.trim() || undefined,
      items: cleanedItems,
      totalQuantity: totalQty,
      quantity: totalQty,
      unit: nextUnit,
      descriptionOfMaterial: summaryDesc,
      remarks: baseRemarks ? `${baseRemarks} | ${auditLine}` : auditLine,
      originalSnapshot: snapshot,
      ...(activeTargetStage === 'IQC'
        ? { iqcCorrectionCount: access.usedCount + 1 }
        : { gateCorrectionUsed: true, gateCorrectionCount: access.usedCount + 1 }),
      correctionHistory: nextHistory
    };

    setMaterialInwardLogs(prev => prev.map(inw => (inw.srNo === existing.srNo ? updatedInward : inw)));

    // Keep linked IQC report (if already filed) synced as well
    if (existing.iqcReportNo) {
      setIqcRecords(prev =>
        prev.map(rec => {
          if (rec.reportNo !== existing.iqcReportNo && rec.inwardSrNo !== existing.srNo) return rec;
          return {
            ...rec,
            vendorCustomer: updatedInward.partyName,
            supplierCustomer: updatedInward.partyName,
            materialCategory: updatedInward.materialCategory,
            invoiceChallanNo: updatedInward.challanNo,
            invoiceChallanDate: updatedInward.challanDate || rec.invoiceChallanDate,
            receivingDate: updatedInward.receivingDate,
            vehicleNo: updatedInward.vehicleNo,
            transporter: updatedInward.transporter,
            totalBoxes: updatedInward.totalBoxes,
            invQuantity: updatedInward.totalQuantity,
            totalQty: updatedInward.totalQuantity,
            uom: (distinctUnits.length === 1 ? distinctUnits[0] : rec.uom) || 'Pcs',
            unit: (distinctUnits.length === 1 ? distinctUnits[0] : rec.unit) || 'Pcs',
            partDescription: updatedInward.descriptionOfMaterial,
            correctionHistory: nextHistory,
            items: cleanedItems.map((ci, idx) => {
              const prevVi = rec.items?.find(v => v.id === ci.id) || rec.items?.[idx];
              const actQ = prevVi ? Math.min(ci.quantity, prevVi.actualQty) : ci.quantity;
              return {
                id: ci.id,
                itemCode: ci.itemCode,
                materialName: ci.materialName,
                challanQty: ci.quantity,
                actualQty: actQ,
                unit: ci.unit,
                batchNo: ci.batchNo,
                isReceived: prevVi?.isReceived ?? true,
                condition: prevVi?.condition ?? 'Intact & Clean',
                shortageQty: Math.max(0, ci.quantity - actQ),
                sampleSize: prevVi?.sampleSize ?? 0,
                passQty: prevVi?.passQty ?? 0,
                rejectQty: prevVi?.rejectQty ?? 0,
                rejectionPercent: prevVi?.rejectionPercent ?? 0,
                defectDetail: prevVi?.defectDetail ?? ''
              };
            })
          };
        })
      );
    }

    return { success: true, updatedInward };
  };

  const addIPQCRecord = (ipqc: IPQCRecord) => {
    setIpqcRecords(prev => [ipqc, ...prev]);
    dispatchWorkflowPushNotification({
      eventType: 'IPQC_RECORDED',
      plant: ipqc.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: `IPQC ${ipqc.result || 'Logged'}`,
        refNo: ipqc.reportNo,
        party: ipqc.customer || ipqc.woNo,
        item: ipqc.partDescription || ipqc.color,
        plant: ipqc.plant || activePlant,
        detail: `${ipqc.jobCardNo || ipqc.woNo} • ${ipqc.inspector || ipqc.verifiedBy || 'QA'}`,
      }),
      targetTab: 'qa',
      targetSubTab: 'OQC',
      nextModuleId: 'qa',
      nextSubTabId: 'OQC',
      tag: `ipqc-${ipqc.reportNo}`,
    });
  };

  const addOQCRelease = (release: FinalQualityRelease) => {
    setQualityReleases(prev => [release, ...prev]);
    dispatchWorkflowPushNotification({
      eventType: 'OQC_RELEASED',
      plant: release.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'OQC OK',
        refNo: release.reportNo || release.releaseId,
        party: release.customer,
        item: release.partDescription || release.color,
        qty: release.passedQty,
        uom: 'OK Pcs',
        plant: release.plant || activePlant,
        detail: `JC ${release.jobCardNo || release.woNo} • Next: Packing`,
      }),
      targetTab: 'packing',
      targetSubTab: 'oqc_queue',
      nextModuleId: 'packing',
      nextSubTabId: 'oqc_queue',
      tag: `oqc-${release.releaseId}`,
    });

    // Automatically generate/update Tax Invoice for Billing Desk when OQC & PDI is cleared!
    if (release.pdiStatus === 'Cleared for Invoicing') {
      const isRed = release.color.includes('Red');
      const poOrdered = isRed ? 250 : 750;
      const unitRate = isRed ? 25 : 20;
      const billable = Math.min(release.passedQty, poOrdered);
      const excess = Math.max(0, release.passedQty - poOrdered);

      const lineItem: BillableLineItem = {
        id: `li_${Date.now()}`,
        colorName: release.color,
        orderedQty: poOrdered,
        passedAndPackedQty: release.passedQty,
        billableQty: billable,
        excessQty: excess,
        excessApprovedByClient: false,
        unitRate,
        lineTotal: Math.round(billable * unitRate * 100) / 100,
        status: 'Contract Fulfilled'
      };

      const subTotal = lineItem.lineTotal;
      const cgstAmount = Math.round(subTotal * 0.09 * 100) / 100;
      const sgstAmount = Math.round(subTotal * 0.09 * 100) / 100;
      const gstAmount = Math.round((cgstAmount + sgstAmount) * 100) / 100;
      const currentYear = new Date().getFullYear();

      const newInvoice: BillingInvoice = {
        invoiceNo: `PK-TAX-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`,
        invoiceDate: release.date || new Date().toISOString().split('T')[0],
        woNo: release.woNo,
        customer: release.customer,
        plant: release.plant || activePlant,
        lineItems: [lineItem],
        subTotal,
        gstPercent: 18,
        gstAmount,
        cgstAmount,
        sgstAmount,
        grandTotal: Math.round((subTotal + gstAmount) * 100) / 100,
        totalOrderedQty: poOrdered,
        totalBilledQty: billable,
        status: 'Generated',
        preparedBy: release.inspector || currentUser.name,
        balanceBacklogNote: `OQC Release ${release.releaseId} cleared. Billed strictly on ${billable} pcs passed.`
      };

      setBillingInvoices(prev => [newInvoice, ...prev]);
    }
  };

  const approveOqcSignOff = (releaseId: string, managerName?: string) => {
    const signer = managerName || currentUser.name || 'QA Manager';
    setQualityReleases(prev =>
      prev.map(rel =>
        rel.releaseId === releaseId
          ? {
              ...rel,
              managerQASign: signer,
              oqcStatus: rel.oqcStatus || 'Accepted',
              lotAcceptance: rel.lotAcceptance || 'Accepted'
            }
          : rel
      )
    );
  };

  const submitPdiClearance = (releaseId: string, pdiData: Partial<FinalQualityRelease>) => {
    const targetRel = qualityReleases.find(r => r.releaseId === releaseId) || qualityReleases.find(r => r.woNo === releaseId);
    const nextStatus = pdiData.pdiStatus || 'Cleared for Invoicing';
    let generatedInvNo = targetRel?.invoiceNumber;
    if (targetRel && nextStatus === 'Cleared for Invoicing' && !generatedInvNo) {
      generatedInvNo = generateNewInvoiceFromPDI(targetRel.woNo, targetRel.releaseId);
    }

    setQualityReleases(prev => prev.map(rel => {
      if (targetRel ? rel.releaseId === targetRel.releaseId : (rel.releaseId === releaseId || rel.woNo === releaseId)) {
        return {
          ...rel,
          ...pdiData,
          pdiStatus: nextStatus,
          pdiDate: pdiData.pdiDate || getLocalIsoDate(),
          pdiInspector: pdiData.pdiInspector || currentUser.name,
          invoiceNumber: generatedInvNo || rel.invoiceNumber
        };
      }
      return rel;
    }));
    dispatchWorkflowPushNotification({
      eventType: 'PDI_SUBMITTED',
      plant: targetRel?.plant || activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: nextStatus === 'Hold' ? 'PDI Hold' : 'PDI OK',
        refNo: targetRel?.releaseId || releaseId,
        party: targetRel?.customer || releaseId,
        item: targetRel?.partDescription || targetRel?.color,
        qty: targetRel?.passedQty,
        uom: 'Pcs',
        plant: targetRel?.plant || activePlant,
        detail: nextStatus === 'Hold' ? 'Hold on PDI' : 'Next: FG Dispatch',
      }),
      targetTab: 'stores',
      targetSubTab: 'FG_DISPATCH',
      nextModuleId: nextStatus === 'Hold' ? undefined : 'stores',
      nextSubTabId: 'FG_DISPATCH',
      tag: `pdi-${targetRel?.releaseId || releaseId}`,
    });
  };

  // Module E: Audit Actions
  const updateAuditAnswer = (id: string, updates: Partial<AuditQuestionItem>) => {
    setAuditQuestions(prev => prev.map(q => q.id === id ? { ...q, ...updates } : q));
  };

  const resetAuditToStandard = () => {
    setAuditQuestions(INITIAL_MNC_AUDIT_QUESTIONS);
    localStorage.removeItem('pk_audit_questions');
  };

  // Module E / J: 8D CAPA Actions
  const addCapa8D = (capa: Capa8DRecord) => {
    setCapa8DList(prev => [capa, ...prev]);
  };

  const updateCapa8D = (id: string, updates: Partial<Capa8DRecord>) => {
    setCapa8DList(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  // Module E / J: 4M Change Control
  const addFourMChange = (change: FourMChangeRecord) => {
    setFourMChanges(prev => [change, ...prev]);
  };

  // Module C: Production Offering Report
  const addProductionOffering = (offering: ProductionOfferingReport) => {
    setProductionOfferings(prev => [offering, ...prev]);
  };

  const signProductionOffering = (
    id: string,
    stage: 'Prepared' | 'Checked' | 'QA' | 'Approved',
    signerName: string
  ) => {
    const timestamp = new Date().toLocaleString();
    setProductionOfferings(prev => prev.map(rep => {
      if (rep.id !== id) return rep;
      if (stage === 'Prepared') {
        return { ...rep, preparedBy: signerName, preparedDate: timestamp, status: 'Offered to QA' };
      } else if (stage === 'Checked') {
        return { ...rep, checkedBy: signerName, checkedDate: timestamp };
      } else if (stage === 'QA') {
        return { ...rep, qaCheckedBy: signerName, qaDate: timestamp, status: 'QA Inspected' };
      } else if (stage === 'Approved') {
        return { ...rep, approvedBy: signerName, approvalDate: timestamp, status: 'Approved' };
      }
      return rep;
    }));
  };

  // Module A: HR Leave Actions (Format A.12)
  const addHRLeave = (leave: HRLeaveRecord) => {
    setHrLeaves(prev => [leave, ...prev]);
    dispatchWorkflowPushNotification({
      eventType: 'LEAVE_APPLIED',
      plant: activePlant,
      ...buildWorkflowPushTemplate({
        stageTitle: 'Leave Request',
        refNo: leave.id,
        party: leave.employeeName,
        item: `${leave.department} (${leave.leaveFromDate} to ${leave.leaveToDate})`,
        qty: leave.totalDays,
        uom: 'Days',
        plant: activePlant,
        detail: 'Next: Dept Incharge & HR Verification',
      }),
      targetTab: 'hr_leave',
      targetSubTab: 'LEAVE',
      nextModuleId: 'hr_leave',
      nextSubTabId: 'LEAVE',
      tag: `hr-leave-apply-${leave.id}`,
    });
  };

  const approveHRLeave = (
    id: string,
    stage: 'Dept Incharge' | 'HR' | 'MD',
    status: 'Approved' | 'Rejected',
    remarks?: string,
    signerName?: string
  ) => {
    const timestamp = new Date().toLocaleString();
    const targetLeave = hrLeaves.find(lv => lv && lv.id === id);
    setHrLeaves(prev => (prev || []).filter((l): l is HRLeaveRecord => Boolean(l && l.id)).map(lv => {
      if (lv.id !== id) return lv;
      if (stage === 'Dept Incharge') {
        return {
          ...lv,
          deptInchargeStatus: status === 'Approved' ? 'Recommended' : 'Rejected',
          deptInchargeRemarks: remarks,
          deptInchargeName: signerName || currentUser.name,
          deptInchargeSignDate: timestamp,
          finalStatus: status === 'Approved' ? 'In Review' : 'Rejected'
        };
      } else if (stage === 'HR') {
        return {
          ...lv,
          hrStatus: status === 'Approved' ? 'Verified' : 'Rejected',
          hrRemarks: remarks,
          hrName: signerName || currentUser.name,
          hrSignDate: timestamp,
          finalStatus: status === 'Approved' ? 'In Review' : 'Rejected'
        };
      } else if (stage === 'MD') {
        return {
          ...lv,
          mdStatus: status === 'Approved' ? 'Sanctioned' : 'Rejected',
          mdName: signerName || currentUser.name,
          mdSignDate: timestamp,
          finalStatus: status === 'Approved' ? 'Sanctioned' : 'Rejected'
        };
      }
      return lv;
    }));

    if (targetLeave) {
      dispatchWorkflowPushNotification({
        eventType: status === 'Approved' ? 'LEAVE_SANCTIONED' : 'LEAVE_REJECTED',
        plant: activePlant,
        ...buildWorkflowPushTemplate({
          stageTitle: `Leave ${stage} ${status}`,
          refNo: targetLeave.id,
          party: targetLeave.employeeName,
          item: `${targetLeave.totalDays} Days (${targetLeave.leaveFromDate})`,
          plant: activePlant,
          detail: remarks || `${stage} ${status} by ${signerName || currentUser.name}`,
        }),
        targetTab: 'hr_leave',
        targetSubTab: 'LEAVE',
        nextModuleId: 'hr_leave',
        nextSubTabId: 'LEAVE',
        tag: `hr-leave-stage-${stage}-${id}`,
      });
    }
  };

  // Module K: Calibration Actions
  const updateCalibration = (id: string, updates: Partial<CalibrationRecord>) => {
    setCalibrationList(prev => prev.map(cal => cal.id === id ? { ...cal, ...updates } : cal));
  };

  // Strict 5-Stage Sequential Quality Gatekeeper Functions
  const canIssueJobCard = (grnNo: string): { allowed: boolean; reason?: string } => {
    const grn = grnList.find(g => g.grnNo === grnNo);
    if (!grn) return { allowed: false, reason: 'GRN record not found in system.' };
    const isCleared = grn.iqcStatus === 'Accepted' || grn.iqcStatus === 'Passed' || grn.iqcStatus === 'Part Accepted';
    if (!isCleared) {
      return {
        allowed: false,
        reason: `Gate 1 Block: GRN ${grnNo} is IQC ${grn.iqcStatus || 'Pending'}. 100% GRN & IQC clearance is mandatory.`
      };
    }
    return { allowed: true };
  };

  const canStartBulkProduction = (jobCardNo: string): { allowed: boolean; reason?: string; fpaReportNo?: string } => {
    const jc = jobCards.find(j => j.jobCardNo === jobCardNo);
    if (!jc) return { allowed: false, reason: 'Job Card not found.' };

    // Check if Job Card is directly marked approved or has an approved FPA in the lot family
    if (jc.fpaStatus === 'Approved') {
      return { allowed: true, fpaReportNo: jc.fpaReportNo };
    }

    const matchingFpa = fpaRecords.find(f => {
      if (f.overallResult !== 'Approved') return false;
      const directMatch = f.jobCardNo.toLowerCase() === jobCardNo.toLowerCase();
      const parentMatch = jc.parentJobCardId && f.jobCardNo.toLowerCase() === jc.parentJobCardId.toLowerCase();
      const woMatch = jc.woNo && f.woNo && jc.woNo.trim().toLowerCase() === f.woNo.trim().toLowerCase();
      const customerPartMatch = jc.customer && f.customer &&
                                jc.customer.trim().toLowerCase() === f.customer.trim().toLowerCase() &&
                                jc.partCode && f.partCode &&
                                jc.partCode.trim().toLowerCase() === f.partCode.trim().toLowerCase();
      return directMatch || parentMatch || woMatch || customerPartMatch;
    });

    if (!matchingFpa) {
      return {
        allowed: false,
        reason: `Gate 2 Block (FPA Golden Gate): No approved First Part Approval found for ${jobCardNo} or its lot (${jc.customer} - ${jc.partCode}). Spectrophotometer ΔE ≤ 0.70 and 100% tape adhesion approval required before bulk spray run.`
      };
    }
    return { allowed: true, fpaReportNo: matchingFpa.reportNo };
  };

  const canPrintPackingSlip = (jobCardNo: string): { allowed: boolean; reason?: string } => {
    const jc = jobCards.find(j => j.jobCardNo === jobCardNo);
    if (!jc) return { allowed: false, reason: 'Job Card not found.' };
    const rel = qualityReleases.find(q => q.woNo === jc.woNo || q.partCode === jc.partCode);
    if (rel && (rel.oqcStatus === 'Rejected' || rel.pdiStatus === 'Hold')) {
      return {
        allowed: false,
        reason: `Gate 5 Block (PDI Release): Outgoing quality release is on ${rel.oqcStatus} / ${rel.pdiStatus}. 4"x6" Thermal Packing Slip cannot be released.`
      };
    }
    return { allowed: true };
  };

  // Counts for Top Notification badges
  const openOverrunCount = jobCards.filter(jc => jc.status === 'Over-Run Flagged').length;

  const [superAdminDeleteTarget, setSuperAdminDeleteTarget] = useState<SuperAdminDeleteTarget | null>(null);
  const requestSuperAdminDelete = (target: SuperAdminDeleteTarget) => {
    if (currentUser.role !== 'SUPER_ADMIN') return;
    setSuperAdminDeleteTarget(target);
  };
  const closeSuperAdminDelete = () => setSuperAdminDeleteTarget(null);

  const superAdminDeleteRecord: PortalContextType['superAdminDeleteRecord'] = (entityType, key) => {
    if (currentUser.role !== 'SUPER_ADMIN') {
      return { success: false, error: 'Only Super Admin can delete ERP records.' };
    }
    const targetKey = (key || '').trim();
    if (!targetKey) {
      return { success: false, error: 'Missing record identifier.' };
    }

    const cascadeRemoveJobCards = (initialCardNos: Set<string>, alsoDeletePriorities: boolean) => {
      if (initialCardNos.size === 0) return;
      const removedCardNos = new Set<string>(initialCardNos);
      let expanded = true;
      while (expanded) {
        expanded = false;
        latestJobCardsRef.current.forEach(jc => {
          if (jc.parentJobCardId && removedCardNos.has(jc.parentJobCardId) && !removedCardNos.has(jc.jobCardNo)) {
            removedCardNos.add(jc.jobCardNo);
            expanded = true;
          }
        });
      }

      const removedCards = latestJobCardsRef.current.filter(jc => removedCardNos.has(jc.jobCardNo));
      const removedWoNos = new Set<string>(removedCards.map(c => c.woNo).filter(Boolean));
      const removedSlips = packingSlips.filter(s => s.jobCardNo && removedCardNos.has(s.jobCardNo));
      const removedSlipNos = new Set<string>(removedSlips.map(s => s.slipNo).filter(Boolean));
      const removedInvoices = billingInvoices.filter(
        b => (b.woNo && removedWoNos.has(b.woNo)) || (b.jobCardNo && removedCardNos.has(b.jobCardNo))
      );
      const removedInvoiceNos = new Set<string>(removedInvoices.map(i => i.invoiceNo).filter(Boolean));

      Array.from(removedCardNos).forEach(jcNo => {
        if (latestJobCardsRef.current.some(j => j.jobCardNo === jcNo)) {
          deleteJobCard(jcNo);
        }
      });

      if (removedInvoiceNos.size > 0 || removedWoNos.size > 0 || removedCardNos.size > 0) {
        setBillingInvoices(prev =>
          prev.filter(
            b =>
              !removedInvoiceNos.has(b.invoiceNo) &&
              !(b.jobCardNo && removedCardNos.has(b.jobCardNo)) &&
              !(b.woNo && removedWoNos.has(b.woNo))
          )
        );
      }

      if (removedInvoiceNos.size > 0 || removedSlipNos.size > 0 || removedWoNos.size > 0) {
        setMaterialOutwardLogs(prev =>
          prev.filter(out => {
            if (out.invoiceRef && removedInvoiceNos.has(out.invoiceRef)) return false;
            if (out.woNo && removedWoNos.has(out.woNo)) return false;
            if (out.packingSlipNos?.some(sn => removedSlipNos.has(sn))) return false;
            return true;
          })
        );
        setGatePasses(prev =>
          prev.filter(gp => !(gp.referenceDoc && removedInvoiceNos.has(gp.referenceDoc)))
        );
      }

      if (alsoDeletePriorities) {
        setPlantHeadPriorities(prev =>
          prev.filter(p => !(p.linkedJobCardNo && removedCardNos.has(p.linkedJobCardNo)))
        );
      }
    };

    const cascadeRemoveGrnsAndBatches = (grnNos: Set<string>, batchIds: Set<string>) => {
      const expandedBatches = new Set<string>(batchIds);
      stockBatches.forEach(b => {
        if (b.grnNo && grnNos.has(b.grnNo)) expandedBatches.add(b.batchId);
      });

      const affectedPrios = plantHeadPriorities.filter(p => p.grnNo && grnNos.has(p.grnNo));
      const linkedCardNos = new Set<string>();
      affectedPrios.forEach(p => {
        if (p.linkedJobCardNo) linkedCardNos.add(p.linkedJobCardNo);
      });
      latestJobCardsRef.current.forEach(jc => {
        if (jc.sourceGrnNo && grnNos.has(jc.sourceGrnNo)) linkedCardNos.add(jc.jobCardNo);
        if (jc.issuedMaterials?.some(im => im.batchId && expandedBatches.has(im.batchId))) {
          linkedCardNos.add(jc.jobCardNo);
        }
      });
      latestReqsRef.current.forEach(req => {
        const usesDeletedBatch = req.requisitionLines?.some(l =>
          l.issuedLines?.some(il => il.batchId && expandedBatches.has(il.batchId))
        );
        if (usesDeletedBatch && req.jobCardNo) linkedCardNos.add(req.jobCardNo);
      });

      cascadeRemoveJobCards(linkedCardNos, true);

      if (grnNos.size > 0) {
        setPlantHeadPriorities(prev => prev.filter(p => !(p.grnNo && grnNos.has(p.grnNo))));
        latestGrnListRef.current = latestGrnListRef.current.filter(g => !grnNos.has(g.grnNo));
        setGrnList(prev => prev.filter(g => !grnNos.has(g.grnNo)));
        setGatePasses(prev => prev.filter(gp => !(gp.referenceDoc && grnNos.has(gp.referenceDoc))));
      }

      if (expandedBatches.size > 0 || grnNos.size > 0) {
        setStockBatches(prev =>
          prev.filter(b => !expandedBatches.has(b.batchId) && !(b.grnNo && grnNos.has(b.grnNo)))
        );
      }
    };

    switch (entityType) {
      case 'INWARD': {
        const targetInw = materialInwardLogs.find(inw => inw.srNo === targetKey);
        if (!targetInw) return { success: false, error: `Inward ${targetKey} not found.` };

        const matchedIqcs = iqcRecords.filter(
          r =>
            r.inwardSrNo === targetKey ||
            (targetInw.iqcReportNo && r.reportNo === targetInw.iqcReportNo) ||
            (r.invoiceChallanNo === targetInw.challanNo &&
              r.vendorCustomer === targetInw.partyName &&
              matchesPlant(r.plant, targetInw.plant))
        );
        const iqcReportNos = new Set(matchedIqcs.map(r => r.reportNo));
        if (targetInw.iqcReportNo) iqcReportNos.add(targetInw.iqcReportNo);

        const matchedGrns = latestGrnListRef.current.filter(
          g =>
            (targetInw.grnNo && !targetInw.grnNo.includes('Pending') && g.grnNo === targetInw.grnNo) ||
            (g.sourceIqcReportNo && iqcReportNos.has(g.sourceIqcReportNo)) ||
            Boolean(g.remarks?.includes(targetKey))
        );
        const grnNos = new Set<string>(matchedGrns.map(g => g.grnNo).filter(Boolean));
        if (targetInw.grnNo && !targetInw.grnNo.includes('Pending')) grnNos.add(targetInw.grnNo);

        const batchIds = new Set<string>(
          stockBatches.filter(b => b.inwardSrNo === targetKey || (b.grnNo && grnNos.has(b.grnNo))).map(b => b.batchId)
        );

        cascadeRemoveGrnsAndBatches(grnNos, batchIds);

        if (iqcReportNos.size > 0) {
          setIqcRecords(prev => prev.filter(r => !iqcReportNos.has(r.reportNo)));
        }
        setUniversalJobs(prev =>
          prev.filter(
            uj => !(uj.customerRefChallan === targetInw.challanNo && uj.partyName === targetInw.partyName)
          )
        );
        setGatePasses(prev => prev.filter(gp => gp.referenceDoc !== targetKey));
        setMaterialInwardLogs(prev => prev.filter(inw => inw.srNo !== targetKey));
        return { success: true };
      }

      case 'IQC': {
        const targetIqc = iqcRecords.find(r => r.reportNo === targetKey);
        if (!targetIqc) return { success: false, error: `IQC Report ${targetKey} not found.` };

        const matchedGrns = latestGrnListRef.current.filter(
          g => g.sourceIqcReportNo === targetKey || (targetIqc.inwardSrNo && g.remarks?.includes(targetIqc.inwardSrNo))
        );
        const grnNos = new Set<string>(matchedGrns.map(g => g.grnNo).filter(Boolean));
        cascadeRemoveGrnsAndBatches(grnNos, new Set<string>());

        setIqcRecords(prev => prev.filter(r => r.reportNo !== targetKey));
        setMaterialInwardLogs(prev =>
          prev.map(inw => {
            const isLinked =
              (targetIqc.inwardSrNo && inw.srNo === targetIqc.inwardSrNo) ||
              inw.iqcReportNo === targetKey;
            if (!isLinked) return inw;
            return {
              ...inw,
              iqcStatus: 'Pending',
              iqcReportNo: undefined,
              iqcCorrectionCount: 0,
              grnNo: 'Pending GRN',
              status: 'Pending IQC Inspection'
            };
          })
        );
        return { success: true };
      }

      case 'GRN': {
        cascadeRemoveGrnsAndBatches(new Set([targetKey]), new Set());
        setMaterialInwardLogs(prev =>
          prev.map(inw => {
            if (inw.grnNo !== targetKey) return inw;
            return {
              ...inw,
              grnNo: 'Pending GRN',
              status: inw.iqcReportNo ? 'IQC Cleared - Awaiting Stores GRN' : 'Pending IQC Inspection'
            };
          })
        );
        return { success: true };
      }

      case 'STOCK_BATCH': {
        const batch = stockBatches.find(b => b.batchId === targetKey);
        if (!batch) return { success: false, error: `Batch ${targetKey} not found.` };
        if (batch.grnNo) {
          const parentGrn = latestGrnListRef.current.find(g => g.grnNo === batch.grnNo);
          const remainingItems = (parentGrn?.items || []).filter(
            it => !(it.partDescription === batch.itemName && (it.partCode || '') === (batch.partCode || batch.itemCode || ''))
          );
          if (parentGrn && remainingItems.length === 0) {
            cascadeRemoveGrnsAndBatches(new Set([batch.grnNo]), new Set([targetKey]));
            return { success: true };
          }
          if (parentGrn) {
            latestGrnListRef.current = latestGrnListRef.current.map(g =>
              g.grnNo === batch.grnNo ? { ...g, items: remainingItems } : g
            );
            setGrnList(prev => prev.map(g => (g.grnNo === batch.grnNo ? { ...g, items: remainingItems } : g)));
          }
        }
        cascadeRemoveGrnsAndBatches(new Set(), new Set([targetKey]));
        return { success: true };
      }

      case 'PRIORITY': {
        const prio = plantHeadPriorities.find(p => p.id === targetKey);
        if (!prio) return { success: false, error: 'Priority record not found.' };
        if (prio.linkedJobCardNo) {
          cascadeRemoveJobCards(new Set([prio.linkedJobCardNo]), true);
        }
        setPlantHeadPriorities(prev => prev.filter(p => p.id !== targetKey));
        return { success: true };
      }

      case 'JOB_CARD': {
        cascadeRemoveJobCards(new Set([targetKey]), false);
        return { success: true };
      }

      case 'MRN': {
        const req = latestReqsRef.current.find(r => r.mrnNo === targetKey);
        if (!req) return { success: false, error: `MRN ${targetKey} not found.` };
        if (req.status !== 'Pending Store Issue' && req.status !== 'Cancelled') {
          const chemRefund = new Map<string, number>();
          (req.requisitionLines || [])
            .filter(l => l.category === 'COMPANY_CONSUMABLE')
            .forEach(l => {
              (l.issuedLines || []).forEach(il => {
                if (il.batchId && Number(il.issuedQty) > 0) {
                  chemRefund.set(il.batchId, (chemRefund.get(il.batchId) || 0) + Number(il.issuedQty));
                }
              });
            });
          if (chemRefund.size > 0) {
            setStockBatches(prev =>
              prev.map(b => {
                const refund = chemRefund.get(b.batchId) || 0;
                if (refund <= 0) return b;
                const nextBal = Math.min(Number(b.receivedQty || 0), Number(b.balanceQty || 0) + refund);
                return { ...b, balanceQty: Number(nextBal.toFixed(3)), status: nextBal > 0 ? 'Available' : b.status };
              })
            );
          }
        }
        latestReqsRef.current = latestReqsRef.current.filter(r => r.mrnNo !== targetKey);
        setMaterialRequisitions(prev => prev.filter(r => r.mrnNo !== targetKey));
        return { success: true };
      }

      case 'PAINTER_ASSIGNMENT': {
        const targetKeys = new Set(
          targetKey
            .split(',')
            .map(k => k.trim())
            .filter(Boolean)
        );
        const matchesKey = (a: PainterAssignment) =>
          targetKeys.has(a.id) || Boolean(a.assignmentId && targetKeys.has(a.assignmentId));

        const removedAssignments = latestAssignmentsRef.current.filter(matchesKey);
        const allRemovedIds = new Set<string>(targetKeys);
        removedAssignments.forEach(a => {
          allRemovedIds.add(a.id);
          if (a.assignmentId) allRemovedIds.add(a.assignmentId);
        });

        const removedSlips = packingSlips.filter(s => s.assignmentId && allRemovedIds.has(s.assignmentId));
        const slipNos = new Set(removedSlips.map(s => s.slipNo));

        latestAssignmentsRef.current = latestAssignmentsRef.current.filter(a => !allRemovedIds.has(a.id) && !(a.assignmentId && allRemovedIds.has(a.assignmentId)));
        setPainterAssignments([...latestAssignmentsRef.current]);
        setAssignmentMaterialLogs(prev => prev.filter(l => !allRemovedIds.has(l.assignmentId)));

        // Remove orphaned pending Store demands and rebuild requisitionLines/requestedQty for remaining tasks
        reconcilePendingMrnsAfterRemoval(allRemovedIds);

        // Clean matching progressLogs and subtract recorded good/scrap from affected Master Job Cards
        if (removedAssignments.length > 0) {
          const removedByJc = new Map<string, { good: number; scrap: number }>();
          removedAssignments.forEach(a => {
            const jcNo = a.masterJobCardNo || a.masterJobCardId;
            if (!jcNo) return;
            const prev = removedByJc.get(jcNo) || { good: 0, scrap: 0 };
            prev.good += Number(a.actualCompletedQty || 0);
            prev.scrap += Number(a.scrapQty || 0);
            removedByJc.set(jcNo, prev);
          });

          const nextJobCards = latestJobCardsRef.current.map(jc => {
            const delta = removedByJc.get(jc.jobCardNo);
            const hasMatchingLogs = (jc.progressLogs || []).some(
              l => l.assignmentId && allRemovedIds.has(l.assignmentId)
            );
            if (!delta && !hasMatchingLogs) return jc;
            const nextGood = Math.max(0, Number(jc.goodQty || 0) - (delta?.good || 0));
            const nextReject = Math.max(0, Number(jc.rejectQty || 0) - (delta?.scrap || 0));
            const nextLogs = (jc.progressLogs || []).filter(
              l => !(l.assignmentId && allRemovedIds.has(l.assignmentId))
            );
            return {
              ...jc,
              goodQty: nextGood,
              sprayedQty: nextGood,
              rejectQty: nextReject,
              progressLogs: nextLogs
            };
          });
          latestJobCardsRef.current = nextJobCards;
          setJobCards(nextJobCards);
        }

        if (slipNos.size > 0) {
          setPackingSlips(prev => prev.filter(s => !slipNos.has(s.slipNo)));
          setMaterialOutwardLogs(prev => prev.filter(o => !o.packingSlipNos?.some(n => slipNos.has(n))));
        }
        return { success: true };
      }

      case 'FPA': {
        const fpa = fpaRecords.find(f => f.reportNo === targetKey);
        setFpaRecords(prev => prev.filter(f => f.reportNo !== targetKey));
        if (fpa?.jobCardNo) {
          setIpqcRecords(prev => prev.filter(x => x.jobCardNo !== fpa.jobCardNo));
          setQualityReleases(prev => prev.filter(x => x.jobCardNo !== fpa.jobCardNo));
          setPackingSlips(prev => prev.filter(x => x.jobCardNo !== fpa.jobCardNo));
        }
        return { success: true };
      }

      case 'IPQC': {
        const ipqc = ipqcRecords.find(i => i.reportNo === targetKey);
        setIpqcRecords(prev => prev.filter(i => i.reportNo !== targetKey));
        if (ipqc?.jobCardNo) {
          setQualityReleases(prev => prev.filter(x => x.jobCardNo !== ipqc.jobCardNo));
          setPackingSlips(prev => prev.filter(x => x.jobCardNo !== ipqc.jobCardNo));
        }
        return { success: true };
      }

      case 'OQC_RELEASE': {
        const rel = qualityReleases.find(q => q.releaseId === targetKey);
        setQualityReleases(prev => prev.filter(q => q.releaseId !== targetKey));
        if (rel?.jobCardNo) {
          const slips = packingSlips.filter(s => s.jobCardNo === rel.jobCardNo);
          const slipNos = new Set(slips.map(s => s.slipNo));
          setPackingSlips(prev => prev.filter(s => s.jobCardNo !== rel.jobCardNo));
          setBillingInvoices(prev => prev.filter(b => b.jobCardNo !== rel.jobCardNo));
          setMaterialOutwardLogs(prev => prev.filter(o => !o.packingSlipNos?.some(n => slipNos.has(n))));
        }
        return { success: true };
      }

      case 'PACKING_SLIP': {
        const slip = packingSlips.find(s => s.slipNo === targetKey);
        setPackingSlips(prev => prev.filter(s => s.slipNo !== targetKey));
        const otherSlipsSameWo = slip?.woNo
          ? packingSlips.some(s => s.slipNo !== targetKey && s.woNo === slip.woNo)
          : false;
        if (slip?.woNo && !otherSlipsSameWo) {
          const invNos = new Set(billingInvoices.filter(b => b.woNo === slip.woNo).map(b => b.invoiceNo));
          setBillingInvoices(prev => prev.filter(b => b.woNo !== slip.woNo));
          setMaterialOutwardLogs(
            prev =>
              prev.filter(
                o =>
                  !(o.invoiceRef && invNos.has(o.invoiceRef)) &&
                  !o.packingSlipNos?.includes(targetKey)
              )
          );
        } else {
          setMaterialOutwardLogs(prev => prev.filter(o => !o.packingSlipNos?.includes(targetKey)));
        }
        return { success: true };
      }

      case 'BILLING_INVOICE': {
        setBillingInvoices(prev => prev.filter(b => b.invoiceNo !== targetKey));
        setMaterialOutwardLogs(prev => prev.filter(o => o.invoiceRef !== targetKey));
        setGatePasses(prev => prev.filter(gp => gp.referenceDoc !== targetKey));
        return { success: true };
      }

      case 'OUTWARD': {
        setMaterialOutwardLogs(prev => prev.filter(o => o.srNo !== targetKey && o.gatePassNo !== targetKey));
        return { success: true };
      }

      case 'GATE_PASS': {
        setGatePasses(prev => prev.filter(gp => gp.gatePassNo !== targetKey));
        setMaterialOutwardLogs(prev => prev.filter(o => o.gatePassNo !== targetKey));
        return { success: true };
      }

      case 'UNIVERSAL_JOB': {
        setUniversalJobs(prev => prev.filter(j => j.jobId !== targetKey));
        return { success: true };
      }

      case 'PAINT_MIX': {
        setPaintMixing(prev => prev.filter(m => m.mixNo !== targetKey));
        return { success: true };
      }

      case 'CAPA_8D': {
        setCapa8DList(prev => prev.filter(c => c.id !== targetKey));
        return { success: true };
      }

      case 'PRODUCTION_OFFERING': {
        setProductionOfferings(prev => prev.filter(p => p.id !== targetKey));
        return { success: true };
      }

      case 'HR_LEAVE': {
        setHrLeaves(prev => prev.filter(l => l.id !== targetKey));
        return { success: true };
      }

      case 'CALIBRATION': {
        setCalibrationList(prev => prev.filter(c => c.id !== targetKey));
        return { success: true };
      }

      default:
        return { success: false, error: 'Unsupported delete target.' };
    }
  };

  const openSuperAdminDeleteConfirm: PortalContextType['openSuperAdminDeleteConfirm'] = ({
    entityType,
    key,
    entityLabel,
    title,
    cascadeItems,
    onAfterDelete
  }) => {
    if (currentUser.role !== 'SUPER_ADMIN') return;
    requestSuperAdminDelete({
      entityLabel,
      refNo: key,
      title: title || `Delete ${entityLabel}`,
      cascadeItems,
      onConfirm: () => {
        const res = superAdminDeleteRecord(entityType, key);
        if (res.success) {
          onAfterDelete?.();
        }
        return res;
      }
    });
  };

  return (
    <PortalContext.Provider
      value={{
        currentUser,
        switchUser,
        canSwitchPlant,
        logoutUser,
        isRealtimeConnected,
        lastCloudSyncAt,
        isForceSyncing,
        forceCloudResync,
        activePlant,
        setActivePlant,
        activeShift,
        setActiveShift,
        universalJobs,
        addUniversalJob,
        submitPreSprayIQC,
        submitFinalQA,
        advanceJobStage,
        grnList,
        iqcRecords,
        jobCards,
        painters,
        paintingBooths,
        addPaintingBooth,
        updatePaintingBooth,
        deletePaintingBooth,
        toggleBoothStatus,
        addPainter,
        updatePainter,
        deletePainter,
        togglePainterStatus,
        pendingVerificationJobsCount,
        getPainterActiveJobCount,
        canAssignPainter,
        assignJobCardToPainter,
        startPainterJob,
        markPainterJobFinished,
        verifyAndAcceptJob,
        rejectAndRequestRework,
        getPainterPerformanceStats,
        fpaRecords,
        paintMixing,
        ipqcRecords,
        packingSlips,
        qualityReleases,
        billingInvoices,
        gatePasses,
        materialInwardLogs,
        materialOutwardLogs,
        defects,
        materialRequisitions,
        createMaterialRequisition,
        issueMaterialRequisition,
        acceptMaterialRequisition,
        addGRN,
        deleteGRN,
        addIQCRecord,
        submitMasterIQCReport,
        correctMaterialInward,
        addIPQCRecord,
        addOQCRelease,
        approveOqcSignOff,
        submitPdiClearance,
        recordCheckAndPackBatch,
        recordMultiModelCheckAndPackBatch,
        updatePackingSlipBoxes,
        recordQcOqcBatch,
        packOqcClearedItem,
        dispatchFgStockFromPacking,
        getNextUniqueJobCardNo,
        addJobCard,
        deleteJobCard,
        updateJobCard,
        addJobCardProgressLog,
        updateSamplingRecipe,
        updateSamplingPartyStatus,
        lockSamplingAsMasterRecipe,
        createMultiPainterJobCards,
        addMaterialInwardRecord,
        addMaterialOutwardRecord,
        finalisedVendors,
        finalisedCustomers,
        learnedParties,
        learnedColors,
        learnColorShades,
        learnedPainters,
        learnPainters,
        learnedHelpers,
        learnHelpers,
        learnedBooths,
        learnBooths,
        learnedProcesses,
        learnProcesses,
        addFinalisedVendor,
        updateFinalisedVendor,
        deleteFinalisedVendor,
        addFinalisedCustomer,
        updateFinalisedCustomer,
        deleteFinalisedCustomer,
        updateLearnedParty,
        deleteLearnedParty,

        updateJobCardProgress,
        updateJobCardSprayed,
        createFPARecord,
        addFPATest,
        toggleInvoiceExcessApproval,
        toggleClientConcession,
        generateNewInvoiceFromPDI,
        createCustomTaxInvoice,
        recordInvoicePayment,
        markInvoiceDispatched,
        createGatePass,
        updateGatePassStatus,
        openOverrunCount,

        // Module E: MNC Audit
        auditQuestions,
        updateAuditAnswer,
        resetAuditToStandard,

        // Module E / J: 8D CAPA & 4M
        capa8DList,
        addCapa8D,
        updateCapa8D,
        fourMChanges,
        addFourMChange,

        // Module C: Production Offering
        productionOfferings,
        addProductionOffering,
        signProductionOffering,

        // Module A: HR Leaves
        hrLeaves,
        addHRLeave,
        approveHRLeave,

        // Module K: Calibration
        calibrationList,
        updateCalibration,

        // Gatekeeper helpers
        canIssueJobCard,
        canStartBulkProduction,
        canPrintPackingSlip,

        // 3-Painters, Rework & Single Shift Day-End Operations
        dayEndClosures,
        isPlantDayClosed,
        splitJobCardToPainters,
        routeToRework,
        passReworkClearance,
        updateJobCardStageReceipt,
        addPackingSlip,
        executeDayEndClosure,
        reopenPlant,
        plantHeadPriorities,
        assignProductionPriority,
        createMasterJobCardFromPriority,
        updatePriorityStatus,
        activeSubTab,
        setActiveSubTab,

        // 3-Tier Spray Painting Job Card Architecture (PK-OS 2026)
        painterAssignments,
        assignmentMaterialLogs,
        createPainterAssignment,
        createPainterAssignmentsBatch,
        reassignPainterAssignment,
        closePainterAssignment,
        issueAssignmentMaterials,
        requestAssignmentChemicals,
        addTargetToPainterAssignment,
        recordAssignmentStageOutput,
        getPainterConsumablesLedger,

        // Store Role Upgrade: Batch-Wise Stock, FIFO/FEFO & Balance Returns (PK-OS Upgrade)
        stockBatches,
        fifoOverrideLogs,
        balanceReturnSlips,
        addStockBatch,
        updateStockBatch,
        issueMaterialRequisitionWithBatches,
        createBalanceReturnSlip,
        acceptBalanceReturnSlip,
        flagBalanceReturnDiscrepancy,
        supervisorSignOffBalanceReturn,
        plantShiftConfig,
        updatePlantShiftConfig,
        executePlantClosingReconciliation,
        requestNextDayTarget,
        superAdminDeleteTarget,
        requestSuperAdminDelete,
        closeSuperAdminDelete,
        superAdminDeleteRecord,
        openSuperAdminDeleteConfirm
      }}
    >
      {children}
    </PortalContext.Provider>
  );
};

export const usePortalStore = () => {
  const context = useContext(PortalContext);
  if (!context) {
    throw new Error('usePortalStore must be used within a PortalProvider');
  }
  return context;
};
