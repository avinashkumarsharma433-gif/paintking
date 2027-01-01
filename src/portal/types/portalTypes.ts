/**
 * PaintKing Operations OS - Core Domain Types
 * Based on Paintking_Master_Formats_System_v1.xlsx & Floor Dynamics
 */

export type UserRole = 
  | 'SUPER_ADMIN'      // Root Controller: Full ERP + User/Account & Access Management
  | 'DIRECTOR'         // Executive / Director (Kuldeep Singh, Gurprit Singh)
  | 'PLANT_HEAD'       // Plant Head (Vasai / Haridwar / Vapi / Mumbai)
  | 'STORES'           // Stores & Inventory Manager
  | 'PRODUCTION'       // Production Supervisor / Booth Incharge
  | 'QA_QC'            // QA / QC Inspector
  | 'BILLING'          // Billing & Accounts Desk
  | 'SECURITY'         // Security Gate Guard
  | 'IQC_INSPECTOR'    // Incoming Quality Inspector (Gate 1)
  | 'FPA_IPQC_INSPECTOR' // First Part & In-Process Inspector (Gates 2 & 3)
  | 'OQC_PDI_INSPECTOR'  // Outgoing Quality & Pre-Dispatch Inspector (Gates 4 & 5)
  | 'MANAGER_QA'       // Quality Assurance Manager / Final Sign-off
  | 'OPERATOR'         // Painter / Line Operator
  | 'HR'               // HR Desk / Leave Administration
  | 'DEPT_INCHARGE';   // Department Incharge (Leave sanctioning)

export type PlantLocation = 'Vasai' | 'Haridwar' | 'Vapi' | 'Mumbai';

export type ShiftType = 'General Day Shift (08:30 - 18:30)' | 'Day 12H' | 'Night 12H' | 'Shift A (Morning)' | 'Shift B (Evening)' | 'Shift C (Night)';

// -------------------------------------------------------------
// STORE ROLE & BATCH-WISE STOCK ENGINE TYPES (PK-OS STORE UPGRADE)
// -------------------------------------------------------------

export type StockCategory = 'PARTY_MATERIAL' | 'COMPANY_CONSUMABLE';

export type StockMaterialType = 
  | 'paint' 
  | 'thinner' 
  | 'hardener' 
  | 'primer' 
  | 'activator' 
  | 'clear_coat'
  | 'uv_ink'
  | 'substrate' 
  | 'consumable'
  | string;

export const CHEMICAL_TYPE_OPTIONS: Array<{ value: StockMaterialType; label: string }> = [
  { value: 'paint', label: 'Paint' },
  { value: 'thinner', label: 'Thinner' },
  { value: 'hardener', label: 'Hardener' },
  { value: 'primer', label: 'Primer' },
  { value: 'clear_coat', label: 'Lacquer' }
];

export const MATERIAL_TYPE_OPTIONS: Array<{ value: StockMaterialType; label: string }> = [
  ...CHEMICAL_TYPE_OPTIONS,
  { value: 'substrate', label: 'Customer Substrate / Plastic Part' }
];

const LEGACY_MATERIAL_TYPE_LABELS: Record<string, string> = {
  paint: 'Paint',
  thinner: 'Thinner',
  hardener: 'Hardener',
  primer: 'Primer',
  clear_coat: 'Lacquer',
  substrate: 'Customer Substrate / Plastic Part',
  activator: 'Activator / Immersion Chemical',
  uv_ink: 'UV Ink / Plotter Chemical',
  consumable: 'Other Shop Consumable'
};

export const getMaterialTypeLabel = (type?: StockMaterialType | string): string => {
  if (!type) return 'Chemical';
  return LEGACY_MATERIAL_TYPE_LABELS[type] || String(type);
};

export type StockBatchStatus = 
  | 'Available' 
  | 'Quarantine' 
  | 'QC Hold' 
  | 'Expired' 
  | 'Exhausted';

export interface BatchIssueLine {
  batchId: string;
  grnNo: string;
  supplierBatchNo: string;
  issuedQty: number;
  expiryDate?: string;
  receivedDate?: string;
  uom?: string;
}

export interface StockBatch {
  batchId: string;
  itemCode: string;
  itemName: string;
  category: StockCategory;
  materialType: StockMaterialType;
  supplierBatchNo: string;
  grnNo: string;
  plant: PlantLocation;
  // Customer details for party materials:
  customer?: string;
  partCode?: string;
  colour?: string;
  // Dates & Quantities:
  receivedDate: string; // YYYY-MM-DD
  challanNo?: string;
  challanDate?: string;
  totalBoxes?: string;
  monthlyLotNo?: string;
  monthlyLotMonth?: string;
  mfgDate?: string;      // YYYY-MM-DD (optional)
  expiryDate?: string;   // YYYY-MM-DD (required for company consumables)
  uom: string;
  receivedQty: number;
  balanceQty: number;
  status: StockBatchStatus;
  storageLocation?: string;
  unitRate?: number;
}

export type FifoOverrideReasonCode = 
  | 'Older batch on QC Hold'
  | 'Older batch quantity insufficient'
  | 'Older batch container damaged or opened'
  | 'Customer specific batch requirement'
  | 'Other';

export interface FifoOverrideLog {
  id: string;
  mrnNo: string;
  minNo: string;
  itemName: string;
  suggestedBatchId: string;
  issuedBatchId: string;
  reasonCode: FifoOverrideReasonCode;
  remark: string;
  issuedBy: string;
  timestamp: string;
  plant: PlantLocation;
}

export type BalanceReturnCondition = 
  | 'Unopened / Intact'
  | 'Opened - Usable'
  | 'Mixed or Pot-life Expired - Scrap'
  | 'Damaged / Scrapped';

export type BalanceReturnStatus = 
  | 'Pending Store Verification'
  | 'Accepted'
  | 'Discrepancy Flagged'
  | 'Closed with Supervisor Sign-off';

export interface BalanceReturnLine {
  id: string;
  itemName: string;
  batchId: string;
  grnNo: string;
  supplierBatchNo?: string;
  category?: StockCategory;
  materialType?: StockMaterialType;
  issuedQty: number;
  processedQty: number;
  returnedQtyClaimed: number;
  storeCountedQty: number;
  uom: string;
  condition: BalanceReturnCondition;
  variance: number; // returnedQtyClaimed - storeCountedQty
  remarks?: string;
}

export interface BalanceReturnSlip {
  rtnNo: string; // e.g. "RTN-2026-001"
  date: string;  // YYYY-MM-DD
  time: string;  // HH:MM AM/PM
  plant: PlantLocation;
  jobCardNo: string;
  mrnNo: string;
  minNo: string;
  lines: BalanceReturnLine[];
  returnedBy: string;
  receivedByStore?: string;
  status: BalanceReturnStatus;
  isAutoGenerated?: boolean;
  generationType?: 'MANUAL_SUPERVISOR' | 'PLANT_CLOSING_AUTO';
  floorCutoffTime?: string; // e.g. "20:45"
  transitWindowMinutes?: number; // e.g. 15
  supervisorSignOff?: {
    signedBy: string;
    timestamp: string;
    decision: string;
    notes?: string;
  };
  remarks?: string;
}

export interface PlantShiftConfig {
  shiftName: string;
  startTime: string; // "08:30"
  closingTime: string; // "21:00" (9:00 PM Factory Closing)
  floorCutoffTime: string; // "20:45" (8:45 PM Floor Return Cutoff)
  transitWindowMinutes: number; // 15 minutes
  autoReconcileEnabled: boolean;
  lastReconciledDate?: string;
}

export interface RequisitionLineItem {
  id: string;
  itemCode?: string;
  itemName: string;
  category: StockCategory;
  materialType?: StockMaterialType;
  requestedQty: number;
  uom: string;
  issuedQty?: number;
  issuedLines?: BatchIssueLine[];
  pendingQty?: number;
  status?: 'Pending' | 'Fully Issued' | 'Partially Issued';
  partCode?: string;
  colour?: string;
  customer?: string;
  assignmentIds?: string[];
  painterNames?: string[];
  assignedByStore?: boolean;
  sourceBatchId?: string;
  sourceGrnNo?: string;
  supplierBatchNo?: string;
}

export type JobCardType = 'master' | 'painter_child' | 'rework_child';

export type DefectCategory = 
  | 'dust_nibs' 
  | 'paint_run' 
  | 'orange_peel' 
  | 'scratch' 
  | 'undercoat_show' 
  | 'shade_deviation' 
  | 'pinhole' 
  | 'none';

export interface PlantDayEndClosure {
  id: string;
  plant: PlantLocation;
  closureDate: string;
  shiftName: string; // 'General Day Shift (08:30 - 18:30)'
  totalPiecesSprayed: number;
  totalFirstPassGood: number;
  totalReworkInQueue: number;
  totalScrap: number;
  overnightWipCount: number;
  status: 'Open Day Active' | 'EOD Shutdown (Locked)';
  closedBy?: string;
  closedAt?: string;
  reopenedBy?: string;
  reopenedAt?: string;
  remarks?: string;
}

export type DocumentStatus = 'Draft' | 'Submitted' | 'Verified' | 'Approved' | 'Hold' | 'Closed';

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  role: UserRole;
  roleTitle: string;
  plant: PlantLocation;
  assignedPlant?: PlantLocation | 'ALL';
  allowedModules?: string[];
  isActive?: boolean;
  avatar: string;
}

export interface PortalUserAccount {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  roleTitle: string;
  plant: PlantLocation | 'ALL';
  allowedModules: string[];
  isActive: boolean;
  avatarUrl?: string;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// NEXT-GEN SINGLE UNIVERSAL JOB RECORD & STRICT GATING TYPES
export type MaterialCategoryOption = 'Party Material' | 'Internal Company';

export type JobPipelineStage = 
  | '1. Gate Intake'
  | '2. Store Receipt'
  | '3. Pre-Spray IQC'
  | '4. Shop Floor Spraying'
  | '5. Strict Final QA'
  | '6. Billing Invoice'
  | '7. Outward Dispatched';

export interface PreSprayIQCRecord {
  inspectedQty: number;
  approvedQty: number;       // Fit for spraying (allowed to move to Spraying booth!)
  rejectedQty: number;       // Raw substrate defect (returned to store/party)
  defectReason?: 'Raw Substrate Crack' | 'Flash Marks' | 'Silver Lines' | 'Surface Oil / Grease' | 'Molding Warp';
  inspector: string;
  timestamp: string;
  status: 'Pending' | 'Passed' | 'Hold';
  remarks?: string;
}

export interface FinalQAGateRecord {
  spectrophotometerDeltaE: number; // Spectrophotometer ΔE (Must be <= 0.70)
  adhesionTest: 'Pass (100% Tape)' | 'Fail (Flaking)';
  goodQty: number;
  rejectQty: number;
  qcEngineer: string;
  timestamp: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Hold'; // Locked if Rejected!
  remarks?: string;
}

export interface PieceTrackingDetails {
  totalInward: number;       // Total received at Gate
  preSprayApproved: number;  // Passed Pre-Spray IQC
  preSprayRejected: number;  // Substrate rejected before spray
  sprayedGood: number;       // Good sprayed parts
  finalQaPassed: number;     // QA approved parts
  finalQaRejected: number;   // QA rejected parts
  billedQty: number;         // Invoiced parts
  dispatchedQty: number;     // Outward dispatched
}

export interface UniversalJobRecord {
  jobId: string;             // SINGLE UNIVERSAL ID e.g. "PK-JOB-2026-101"
  partyName: string;
  customerRefChallan: string;
  challanDate?: string;
  receivingDate?: string;
  vehicleNo: string;
  category: MaterialCategoryOption; // STRICT 2 OPTIONS: 'Party Material' | 'Internal Company'
  createdDate: string;
  createdTime: string;
  
  // Single Job Material Specifications
  materialName: string;
  totalQuantity: number;
  unit: string;              // Pcs, Litres, KG, Drums, Boxes
  colorName: string;
  colorCode: string;
  unitRate: number;

  // Pipeline Status & Strict Gating Flags
  currentStage: JobPipelineStage;
  isPreSprayIqcApproved: boolean; // Must be true to enter Production!
  isFinalQaApproved: boolean;     // Must be true to enter Billing & Dispatch!
  
  // Embedded Stage Data
  preSprayIQC?: PreSprayIQCRecord;
  finalQA?: FinalQAGateRecord;
  pieceTracking: PieceTrackingDetails;
  
  storeIncharge?: string;
  securityOfficer?: string;
  remarks?: string;
}

// 1. Inward Goods Receipt Note (PK-STR-GRN-001 / Doc No: 00)
export interface OrderColorSplit {
  colorName: string;
  colorCode: string;
  orderedQty: number;
  unitRate: number;
  paintedQty?: number;
  passedQty?: number;
  billableQty?: number;
  status?: 'Pending' | 'In-Production' | 'Completed' | 'Over-Run';
}

export interface GRNLineItem {
  id?: string;
  partCode: string;
  partDescription: string;
  invoicedQty: number;
  actualReceivedQty: number;
  shortExcessQty: number; // actualReceivedQty - invoicedQty
  okByIqcQty: number;
  rejectionQty: number;
  sampleCheckedQty?: number;
  remark?: string;
  // Next-Gen Batch Traceability
  supplierBatchNo?: string;
  mfgDate?: string;
  expiryDate?: string;
  category?: StockCategory;
  materialType?: StockMaterialType;
  uom?: string;
}

export interface GoodsReceiptNote {
  docNo?: string;           // "DOC NO: 00"
  revNo?: string;           // "00"
  revDate?: string;
  grnNo: string;            // "PK-GRN-2026-881"
  date: string;             // "2026-09-13"
  plant: PlantLocation;
  vehicleNo: string;
  supplierCustomer: string; // Supplier / Customer Name
  invoiceChallanNo: string;
  invoiceDate: string;
  receivedDate?: string;
  mfgDate?: string;
  expiryDate?: string;
  transporter: string;      // Transport Name
  items?: GRNLineItem[];     // Line items table
  totalQty?: number;         // Sum of actual received qty
  iqcStatus: 'Pending' | 'Accepted' | 'Part Accepted' | 'Rejected' | 'Hold';
  storeIncharge: string;
  qualityApprovedBy?: string;
  approvedBy?: string;
  remarks?: string;
  // Compatibility fields for easy access
  partCode?: string;
  description?: string;
  batchNo?: string;
  invoicedQty?: number;
  actualReceivedQty?: number;
  colorSplits?: OrderColorSplit[];
  sourceIqcReportNo?: string;
  totalBoxes?: string;
  monthlyLotNo?: string;
  monthlyLotMonth?: string;
}

// 1.5 Material Requisition & Store-to-Production Handshake (PK-PRD-MRN-001 / Doc No: 002)
export type RequisitionStatus = 
  | 'Pending Store Issue'      // Production raised demand, waiting for Store
  | 'Partially Issued'        // Stock insufficient, partial issue completed with pending qty
  | 'Dispatched by Store'     // Store issued MIN slip, waiting for Production to receive
  | 'Received by Production'   // Production Supervisor verified count & accepted
  | 'Discrepancy Flagged'     // Physical count mismatch (e.g. sent 500, received 490)
  | 'Cancelled'
  | 'DEMAND_RAISED_TO_STORE';

export interface MaterialRequisitionNote {
  mrnNo: string;               // e.g. "MRN-2026-001"
  date: string;
  time: string;
  plant: PlantLocation;
  jobCardNo: string;           // Target Job Card e.g. "JC-1042-RED"
  woNo: string;
  customer: string;
  partCode: string;
  partDescription: string;
  colorName?: string;
  requestedQty: number;
  uom: string;                 // Pcs, Litres, Kg
  requiredShift: ShiftType;
  requestedBy: string;         // Production Manager / Line Supervisor
  urgency: 'Normal' | 'High (Line Stoppage Risk)' | 'Urgent Batch Run';
  priority?: string;
  status: RequisitionStatus;
  
  // Store Handshake Fields
  issuedSlipNo?: string;       // Generated MIN slip e.g. "MIN-2026-001"
  sourceGrnNo?: string;        // Inward lot allocated e.g. "PK-GRN-2026-1252"
  issuedQty?: number;
  storeInchargeName?: string;
  storeIssuedTimestamp?: string;
  storeRemarks?: string;

  // Production Handshake & Receipt Fields
  receivedQty?: number;
  receivedBy?: string;
  receivedTimestamp?: string;
  discrepancyQty?: number;     // e.g. -10 pcs
  discrepancyReason?: 'Damaged in Trolley Transit' | 'Count Shortage from Store' | 'Wrong Shade / Drum' | 'Packaging Tear';
  productionRemarks?: string;
  requestedItems?: any;
  requestedAt?: string;

  // Next-Gen Requisition Lines & FIFO Tracking (PK-OS Store Role Upgrade)
  requisitionLines?: RequisitionLineItem[];
  painterDemands?: PainterFloorDemandEntry[];
  minNo?: string;
  fifoStatus?: 'FIFO OK' | 'FIFO Override';
  overrideReasonCode?: FifoOverrideReasonCode;
  overrideRemark?: string;
  pendingQty?: number;
  batchLines?: BatchIssueLine[];
  requestOrigin?: 'JOB_CARD_LAUNCH' | 'PAINTER_ALLOCATION' | 'MANUAL_MRN' | 'STORE_DIRECT';
}

// 3. Job Card Cubic Paint Frame (PK-PRD-JCR-001 / Doc No: 001)
export interface IssuedMaterialItem {
  id?: string;
  itemDescription: string;  // e.g. ABS TV Bezel / Basecoat Metallic Red / Thinner 400
  qty: number;
  colour: string;
  uom: string;              // Pcs, Litres, KG, Drums, Mtr
  remark?: string;
  // Upgraded Traceability Fields (PK-OS Store Role Upgrade)
  category?: StockCategory;
  materialType?: StockMaterialType;
  batchLines?: BatchIssueLine[];
  grnNo?: string;
  batchNo?: string;         // Primary or summary batch no for backwards compatibility
  expiryDate?: string;
  // Company Consumables Floor Tracking (Chemicals & Raw Materials)
  consumedQty?: number;     // Actually consumed/mixed on production floor
  floorBalanceQty?: number; // Unopened/unconsumed balance currently on floor
  theoreticalQty?: number;  // Standard engineering consumption target
}

export interface JobCardMaterialAllocation {
  id?: string;
  partCode: string;
  partDescription: string;
  grnTotalQty: number;
  alreadyAllocatedQty: number;
  availableQty: number;
  allocatedQty: number;
  color: string;
  uom?: string;
}

export interface ProcessStageCount {
  totalQty: number;
  okQty: number;
  rejectionQty: number;
  receivedBy?: string;
  receivedTimestamp?: string;
  isReceivedVerified?: boolean;
  receivedDiscrepancyQty?: number;
  stageOperatorNotes?: string;
}

export type PainterJobStatus = 
  | 'Assigned'                           // Production Manager assigned, Painter not started
  | 'In Progress'                        // Painter started spraying
  | 'Painter Finished (Pending Review)'  // Painter marked complete, awaiting PM floor verification
  | 'Verified & Accepted'                // PM inspected & accepted -> releases to QA
  | 'Rework Requested';                  // PM found defects, returned to painter

export interface PaintingBooth {
  id: string;
  name: string;
  type: string;
  status: 'Active' | 'Under Maintenance' | 'Changeover';
  capacityPerShift: number;
  airPressureBar?: number;
  curingTempC?: number;
  plant: string;
  notes?: string;
}

export interface PainterProfile {
  id: string;
  name: string;
  code: string; // e.g. "P1", "P2"
  avatar: string;
  boothNo: string;
  boothNumber?: string;
  shift: ShiftType;
  specialization: string; // e.g. "PU Metallic Spray", "Clear Coat & Dipping"
  phone?: string;
  status?: 'Active' | 'On Leave' | 'Inactive';
  plant: PlantLocation;
  onTimeJobsCount?: number;
  delayedJobsCount?: number;
}

export type JobCardNature = 'STANDARD_PRODUCTION' | 'SAMPLING_RND';

export interface SamplingRecipeSheet {
  basePaintBrand: string;
  basePaintCode: string;
  hardenerCode: string;
  thinnerCode: string;
  mixingRatio: string; // e.g. "4:1:1"
  viscositySec: number; // e.g. 18s Ford Cup 4
  airPressureBar: number; // e.g. 2.2 bar
  nozzleSizeMm: number; // e.g. 1.3 mm
  numberOfCoats: string; // e.g. "1 Primer + 2 Base + 1 Clear"
  flashOffMins: number; // e.g. 10 mins
  bakingTempC: number; // e.g. 65°C
  bakingTimeMins: number; // e.g. 30 mins
  achievedDeltaE: number; // e.g. 0.38
  achievedGloss60: number; // e.g. 92 GU
  technicianPainter: string;
  labChemist: string;
  loggedAt?: string;
  isLockedAsMasterRecipe?: boolean;
  notes?: string;
}

export interface SamplingPartyApproval {
  status: 'Pending In-House Trial' | 'Sample Dispatched to Party' | 'Party Approved' | 'Party Revision Requested';
  dispatchedAt?: string;
  courierOrHandover?: string;
  partyFeedback?: string;
  approvedAt?: string;
  approvedByPartyPerson?: string;
}

export type CoatingProcessStage = 
  | 'stage_1_primer'      // Primer Undercoat / Pre-Treatment
  | 'stage_2_basecoat'    // Basecoat Colour Coat / Hydrographic Immersion
  | 'stage_3_topcoat';    // Clear Topcoat / Final Baking & QC

export type JobCardActionType = 
  | 'BATCH_OUTPUT'         // Production batch sprayed/logged
  | 'MATERIAL_ISSUED'      // Additional paint, solvent or consumable issued
  | 'JOB_CREATED'          // Initial job card created & launched
  | 'STATUS_CHANGE'        // Status transitioned (e.g. Target Met)
  | 'DETAILS_UPDATED';     // Modifications to deadline, booth, painter, etc.

export interface JobCardProductionProgressLog {
  id: string;
  timestamp: string; // ISO string
  timeLabel: string; // e.g. "04:45 PM"
  dateLabel: string; // e.g. "27-10-2026"
  actionType?: JobCardActionType;
  actionTitle?: string;
  exactChanges?: string[]; // Detailed list of exact updates performed
  piecesCompleted: number; // pieces finished in this slot
  goodPieces?: number; // good pieces passed in this slot
  cumulativeGoodQty: number; // running good total
  reworkPieces?: number;
  scrapPieces?: number;
  defectCategory?: DefectCategory;
  defectReason?: string;
  reworkAction?: string; // ISO 8.7 Corrective Action (e.g. 2000-grit Sanding + Re-clear)
  qaVerified?: boolean;  // ISO Re-inspection disposition check
  qaVerifiedBy?: string;
  processStage?: CoatingProcessStage;
  stageName?: string;
  assignmentId?: string;
  painterName: string;
  boothNo?: string;
  recordedBy: string;
  remarks?: string;
}

export interface DailyMaterialConsumptionSnapshot {
  materialId?: string;
  itemDescription: string;
  materialType?: StockMaterialType | string;
  category?: StockCategory;
  consumedQty: number;
  uom: string;
}

export interface JobCardDailyTargetRecord {
  date: string; // YYYY-MM-DD
  shiftName?: string;
  dailyTarget: number; // e.g. 2000
  issuedPieces: number; // e.g. 2000 from store
  goodPieces: number; // pieces successfully finished
  scrapPieces: number; // permanent dead loss/broken only (no rework tracking)
  returnedPieces: number; // unpainted pieces returned to store at EOD
  achievementPercent: number; // (goodPieces / dailyTarget) * 100
  isClosed: boolean;
  reconciledAt?: string;
  notes?: string;
  materialsConsumed?: DailyMaterialConsumptionSnapshot[];
}

// ======================================================================
// 3-TIER SPRAY PAINTING PRODUCTION ARCHITECTURE (PK-OS 2026)
// Tier 1: MasterJobCard (Order/Batch level - Never split)
// Tier 2: PainterAssignment (Daily/Shift allocation per painter & booth)
// Tier 3: AssignmentMaterialLog (Chemical & consumable traceability)
// ======================================================================

export type AssignmentShiftType = 'General Day Shift (08:30 - 18:30)' | 'Day 12H' | 'Night 12H' | 'Rotational Shift';
export type AssignmentProcessStage =
  | 'Primer'
  | 'Basecoat'
  | 'Hydrographic'
  | 'Top Coat'
  | (string & {});

export const ASSIGNMENT_PROCESS_STAGE_OPTIONS: Array<{ value: AssignmentProcessStage; label: string }> = [
  { value: 'Primer', label: 'Primer' },
  { value: 'Basecoat', label: 'Basecoat' },
  { value: 'Hydrographic', label: 'Hydrographic' },
  { value: 'Top Coat', label: 'Top Coat' }
];
export type AssignmentStatus = 'Active' | 'Closed - Target Met' | 'Closed - Partial/Incomplete' | 'Expired';

export type PainterChemicalType =
  | 'PAINT'
  | 'THINNER'
  | 'HARDNER'
  | 'PRIMER'
  | 'LEQUER'
  | 'CUBIC FILM ROLE';

export const PAINTER_CHEMICAL_TYPE_OPTIONS: Array<{ value: PainterChemicalType; label: string }> = [
  { value: 'PAINT', label: 'PAINT' },
  { value: 'THINNER', label: 'THINNER' },
  { value: 'HARDNER', label: 'HARDNER' },
  { value: 'PRIMER', label: 'PRIMER' },
  { value: 'LEQUER', label: 'LEQUER' },
  { value: 'CUBIC FILM ROLE', label: 'CUBIC FILM ROLE' }
];

export const COMMON_COATING_COLOR_SHADES: readonly string[] = [
  'Anthracite',
  'Anthracite Grey',
  'Warm Grey',
  'Charcoal Grey',
  'Slate Grey',
  'Graphite',
  'Graphite Grey',
  'Dark Grey',
  'Light Grey',
  'Smoke Grey',
  'Ash Grey',
  'Metallic Grey',
  'Gunmetal',
  'Titanium Grey',
  'Pewter',
  'Black',
  'Jet Black',
  'Matte Black',
  'Satin Black',
  'Glossy Black',
  'Carbon Black',
  'SP Black',
  'Zett Black',
  'White',
  'Pure White',
  'Pearl White',
  'Milk White',
  'Off White',
  'Snow White',
  'Ivory',
  'Cream',
  'Beige',
  'Almond',
  'Sandstone',
  'Champagne',
  'Brown',
  'Dark Brown',
  'Light Brown',
  'Chocolate Brown',
  'Coffee Brown',
  'Walnut Brown',
  'Teak Brown',
  'Wood Brown',
  'Saddle Brown',
  'Chestnut Brown',
  'Copper Brown',
  'Cocoa Brown',
  'Mocha',
  'Bronze',
  'Dark Bronze',
  'Antique Bronze',
  'Silver',
  'Metallic Silver',
  'Satin Silver',
  'Chrome Silver',
  'FT Silver',
  'SF Silver',
  'Steel Silver',
  'Champagne Gold',
  'Gold',
  'Rose Gold',
  'Copper',
  'Brass Gold',
  'Blue',
  'Navy Blue',
  'Royal Blue',
  'Sky Blue',
  'Cobalt Blue',
  'Slate Blue',
  'Midnight Blue',
  'Light Blue',
  'Dark Blue',
  'Steel Blue',
  'Teal',
  'Cyan',
  'Turquoise',
  'Green',
  'Dark Green',
  'Light Green',
  'Olive Green',
  'Forest Green',
  'Mint Green',
  'Emerald Green',
  'Sage Green',
  'Bottle Green',
  'Sea Green',
  'Red',
  'Dark Red',
  'Cherry Red',
  'Crimson Red',
  'Candy Red',
  'Signal Red',
  'Maroon',
  'Burgundy',
  'Pink',
  'Rose Pink',
  'Coral',
  'Yellow',
  'Golden Yellow',
  'Lemon Yellow',
  'Mustard Yellow',
  'Amber',
  'Orange',
  'Dark Orange',
  'Purple',
  'Violet',
  'Lavender',
  'Clear Lacquer',
  'Glossy Clear',
  'Matt Lacquer',
  'Satin Clear'
];

export const mergeLearnedOptions = (
  ...groups: Array<Array<string | undefined | null>>
): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  groups.forEach(group => {
    group.forEach(raw => {
      const clean = (raw || '').trim();
      if (!clean || clean === '-' || clean.toLowerCase() === 'n/a') return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      result.push(clean);
    });
  });
  return result;
};

export const buildColorShadeOptions = (
  extraShades: Array<string | undefined | null> = []
): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (raw?: string | null) => {
    const clean = (raw || '').trim();
    if (!clean || clean === 'Multi-Colour / Painter-Wise') return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };
  extraShades.forEach(s => push(s));
  COMMON_COATING_COLOR_SHADES.forEach(s => push(s));
  return result;
};

export type PainterChemicalUom = 'Litres' | 'Kg' | 'Pcs' | 'Meter';

export const PAINTER_CHEMICAL_UOM_OPTIONS: Array<{ value: PainterChemicalUom; label: string }> = [
  { value: 'Litres', label: 'Ltr' },
  { value: 'Kg', label: 'Kg' },
  { value: 'Pcs', label: 'Pcs' },
  { value: 'Meter', label: 'Mtr' }
];

export interface PainterChemicalCatalogMeta {
  kind: 'GRN_FIFO' | 'DIRECT_FLOOR';
  batchId?: string;
  grnNo?: string;
  supplierBatchNo?: string;
  receivedDate?: string;
  balanceQty?: number;
  uom: PainterChemicalUom;
  itemCode?: string;
}

export interface PainterChemicalCatalogOption {
  id: string;
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  highlight?: boolean;
  meta: PainterChemicalCatalogMeta;
}

const formatIsoToDDMM = (iso?: string): string => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
};

export const normalizePainterUom = (unit?: string): PainterChemicalUom => {
  const lower = (unit || '').trim().toLowerCase();
  if (lower === 'kg' || lower === 'kgs') return 'Kg';
  if (lower === 'meter' || lower === 'meters' || lower === 'mtr' || lower === 'mtrs') return 'Meter';
  if (
    lower === 'pcs' ||
    lower === 'pc' ||
    lower === 'pieces' ||
    lower === 'boxes' ||
    lower === 'rolls' ||
    lower === 'roll' ||
    lower === 'packets'
  ) {
    return 'Pcs';
  }
  return 'Litres';
};

export const buildPainterChemicalOptions = (
  finalisedVendors: FinalisedVendor[],
  stockBatches: StockBatch[],
  plantMatches?: (itemPlant?: string | null) => boolean
): PainterChemicalCatalogOption[] => {
  const matchesTargetPlant = (p?: string | null): boolean =>
    !p || p === 'ALL' || !plantMatches || plantMatches(p);

  // 1. In-Stock GRN Lots (FIFO: oldest receivedDate first, then earliest expiry, then GRN/batch)
  const inStockConsumables = stockBatches
    .filter(
      b =>
        b.category === 'COMPANY_CONSUMABLE' &&
        b.materialType !== 'substrate' &&
        b.status !== 'Exhausted' &&
        Number(b.balanceQty || 0) > 0 &&
        matchesTargetPlant(b.plant)
    )
    .slice()
    .sort((a, b) => {
      const da = a.receivedDate || '9999-12-31';
      const db = b.receivedDate || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      const ea = a.expiryDate || '9999-12-31';
      const eb = b.expiryDate || '9999-12-31';
      if (ea !== eb) return ea.localeCompare(eb);
      const ga = a.grnNo || '';
      const gb = b.grnNo || '';
      if (ga !== gb) return ga.localeCompare(gb);
      return (a.batchId || '').localeCompare(b.batchId || '');
    });

  const fifoRankByName = new Map<string, number>();
  const inStockNameKeys = new Set<string>();
  const grnFifoOptions: PainterChemicalCatalogOption[] = [];

  for (const b of inStockConsumables) {
    const name = (b.itemName || '').trim();
    if (!name) continue;
    const nameKey = name.toLowerCase();
    inStockNameKeys.add(nameKey);
    const rank = (fifoRankByName.get(nameKey) || 0) + 1;
    fifoRankByName.set(nameKey, rank);

    const uom = normalizePainterUom(b.uom);
    const avail = Number(Number(b.balanceQty || 0).toFixed(2));
    const recLabel = formatIsoToDDMM(b.receivedDate);
    const expLabel = formatIsoToDDMM(b.expiryDate);
    const detailParts = [
      b.grnNo || 'GRN',
      recLabel ? `Rec: ${recLabel}` : '',
      b.supplierBatchNo ? `Lot: ${b.supplierBatchNo}` : '',
      expLabel ? `Exp: ${expLabel}` : ''
    ].filter(Boolean);

    grnFifoOptions.push({
      id: `grn__${b.batchId}`,
      value: name,
      label: name,
      sublabel: detailParts.join(' • '),
      badge: `FIFO #${rank} • ${avail} ${uom}`,
      highlight: true,
      meta: {
        kind: 'GRN_FIFO',
        batchId: b.batchId,
        grnNo: b.grnNo,
        supplierBatchNo: b.supplierBatchNo,
        receivedDate: b.receivedDate,
        balanceQty: avail,
        uom,
        itemCode: b.itemCode
      }
    });
  }

  // 2. Non-GRN Vendor Catalog Materials (Direct Floor Assign — no Store MRN)
  const directByKey = new Map<string, PainterChemicalCatalogOption>();
  for (const vendor of finalisedVendors) {
    for (const mat of vendor.materials || []) {
      const name = (mat.materialName || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (inStockNameKeys.has(key) || directByKey.has(key)) continue;
      const uom = normalizePainterUom(mat.defaultUnit);
      directByKey.set(key, {
        id: `dir__${key}`,
        value: name,
        label: name,
        sublabel: 'Non-GRN Vendor Item • Direct Floor Assign',
        badge: 'Direct Floor',
        highlight: false,
        meta: {
          kind: 'DIRECT_FLOOR',
          uom,
          itemCode: mat.itemCode
        }
      });
    }
  }

  const directOptions = Array.from(directByKey.values()).sort((a, b) =>
    a.label.localeCompare(b.label)
  );

  return [...grnFifoOptions, ...directOptions];
};

export type PainterMaterialTypeValue =
  | PainterChemicalType
  | 'Base Paint'
  | 'Topcoat'
  | 'Hardener'
  | 'Thinner'
  | 'Cleaning Solvent';

export interface PainterDailyMaterialAllocation {
  materialName: string;
  materialType: PainterMaterialTypeValue;
  qty: number;
  uom: PainterChemicalUom;
  batchNumber?: string;
  colour?: string;
  stockBatchId?: string;
  sourceGrnNo?: string;
  isDirectFloorAssign?: boolean;
  processStage?: AssignmentProcessStage;
}

export interface PainterFloorDemandEntry {
  assignmentId: string;
  painterId: string;
  painterName: string;
  boothNumber: string;
  processStage?: AssignmentProcessStage;
  assignmentDate: string;
  partCode?: string;
  partDescription?: string;
  colorShade?: string;
  partyTargetQty: number;
  uom: 'Pcs';
  companyMaterials: PainterDailyMaterialAllocation[];
}

export interface AssignmentMaterialLog {
  id: string;                          // e.g. "MAT-LOG-001"
  assignmentId: string;                // FK -> PainterAssignment.id
  masterJobCardNo: string;             // Reference to Master Job Card
  masterJobCardId?: string;            // Compatibility alias
  painterId: string;                   // Permanent Painter ID
  painterName: string;                 // Painter Name
  date: string;                        // YYYY-MM-DD
  logDate?: string;                    // Compatibility alias
  shift: string;                       // Shift string
  materialItemId?: string;             // Store item part code / ID
  materialName: string;                // e.g. "PU Metallic Silver Basecoat"
  materialType: PainterMaterialTypeValue;
  batchNumber?: string;                // Store lot/batch number
  issuedQty: number;                   // Deducted from store (Litres / Kg)
  goodReturnedQty: number;             // Unmixed/fresh returned to store (Litres / Kg)
  floorWastageExpiredQty: number;      // Mixed/pot-life expired loss (Litres / Kg)
  netConsumedQty: number;              // Auto-calculated: issuedQty - goodReturnedQty
  perPieceConsumption?: number;        // Auto-calculated: netConsumedQty / actualCompletedQty
  highWastageFlag?: boolean;           // True if exceeding standard norm
  standardNormPerPiece?: number;       // BOM standard norm
  uom: PainterChemicalUom;
  processStage?: AssignmentProcessStage;
  transferStatus?: 'Pending Store Transfer' | 'Transferred to Floor';
  mrnNo?: string;
  minNo?: string;
  remarks?: string;
  loggedAt?: string;
}

export interface PainterBatchTaskLine {
  partCode: string;
  partDescription: string;
  colorShade: string;
  dailyTargetQty: number;
}

export interface PainterBatchTeamEntry {
  painterId: string;
  painterName: string;
  helperName?: string;
  boothNumber: string;
  processStage: AssignmentProcessStage;
}

export interface PainterAssignment {
  id: string;                          // e.g. "ASG-2026-001"
  assignmentId?: string;               // Compatibility alias
  allocationBatchId?: string;          // Shared batch id when multiple models/colours assigned together
  masterJobCardNo: string;             // FK -> MasterJobCard.jobCardNo
  masterJobCardId?: string;            // Compatibility alias
  assignmentDate: string;              // Single Date YYYY-MM-DD
  shift: AssignmentShiftType | string;
  painterId: string;
  painterName: string;
  helperName?: string;
  boothNumber: string;                 // e.g. "Booth #1 (Continuous Conveyor Line)"
  processStage: AssignmentProcessStage;
  partCode?: string;                   // Specific inward part code assigned to this painter's shift
  partDescription?: string;            // Specific inward material/part name assigned to this painter's shift
  colorShade?: string;                 // Specific colour/shade assigned to this painter's shift
  dailyTargetQty: number;              // Cannot exceed MasterJobCard.balancePendingQty
  plannedMaterials?: PainterDailyMaterialAllocation[]; // Daily company materials allocated with this assignment
  storeDemandMrnNo?: string;           // Linked Store Floor Demand MRN
  storeTransferStatus?: 'Pending Store Transfer' | 'Transferred to Floor';
  storeMinNo?: string;                 // Store Material Issue Note generated on transfer
  actualCompletedQty: number;          // Entered at shift close
  rejectReworkQty: number;             // Re-spray / Rework items
  scrapQty: number;                    // Permanent loss
  stageOkQty: number;                  // Stage-specific good yield
  stageReworkQty: number;              // Stage-specific rework flagged
  stageScrapQty: number;               // Stage-specific unrecoverable scrap
  defectCategory?: DefectCategory | string; // e.g. "D01-Run", "D02-Dust"
  status: AssignmentStatus;
  startedAt?: string;                  // Time HH:MM
  closedAt?: string;                   // Time HH:MM
  closedBy?: string;                   // Supervisor name
  efficiencyPercent?: number;          // (actualCompletedQty / dailyTargetQty) * 100
  efficiency?: number;                 // Compatibility alias
  remarks?: string;                    // e.g. "Painter absent next day", "Cleanroom filter replaced"
  materialLogs?: AssignmentMaterialLog[];
  expiredAt?: string;
  reassignedFromAssignmentId?: string;
  reassignedToAssignmentId?: string;
  transferAuditLogs?: Array<{
    timestamp: string;
    fromPainter: string;
    fromBooth: string;
    toPainter: string;
    toBooth: string;
    transferredQty: number;
    transferredBy: string;
    reason?: string;
  }>;
}

export interface MasterJobCard {
  jobCardNo: string;                   // Auto-generated e.g. "JC-2026-001"
  inwardId?: string;                   // Link to Material Inward / GRN
  woNo: string;                        // Work Order No
  customer: string;                    // Party Name
  partCode: string;
  partDescription: string;
  color: string;                       // Color / Shade code
  totalOrderQty: number;               // Total Party Order e.g. 10,000 pcs
  completedOkQty: number;              // Auto-sum of OK pieces from all assignments
  reworkRejectQty: number;             // Auto-sum of reject/rework pieces
  balancePendingQty: number;           // totalOrderQty - completedOkQty
  finalDeadline: string;               // ISO Date or "YYYY-MM-DD"
  finalDeadlineTime?: string;
  status: 'Pending' | 'In-Progress' | 'Overdue' | 'Completed';
  plant: PlantLocation;
  createdAt: string;
  createdBy?: string;
  notes?: string;
  assignments?: PainterAssignment[];
}

export interface JobCardOrderLineItem {
  partCode: string;
  partDescription: string;
  targetQty: number;
}

export interface JobCard {
  jobCardNature?: JobCardNature;
  samplingRecipe?: SamplingRecipeSheet;
  samplingApproval?: SamplingPartyApproval;
  orderLineItems?: JobCardOrderLineItem[]; // All inward material/part types under this Master Job Card
  progressLogs?: JobCardProductionProgressLog[];
  dailyProductionHistory?: JobCardDailyTargetRecord[];
  dailyTargetQty?: number; // Active shift daily target (e.g. 2,000 Pcs)
  dailyIssuedQty?: number; // Pieces issued by store for active shift
  materialAllocations?: JobCardMaterialAllocation[];
  primerCompletedQty?: number;
  primerRejectQty?: number;
  basecoatCompletedQty?: number;
  basecoatRejectQty?: number;
  topcoatCompletedQty?: number;
  topcoatRejectQty?: number;
  docNo?: string;           // "Doc No: 001"
  revNo?: string;           // "00"
  revDate?: string;
  jobCardNo: string;        // "JC-99824-RED"
  woNo: string;             // W.No. (Work Order No)
  customer: string;
  partCode: string;
  partDescription: string;
  model?: string;
  family?: string;
  batchNo?: string;
  dcNumber?: string;
  color: string;
  targetQty: number;        // Target Cap e.g. 250
  sprayedQty: number;       // Actual sprayed count
  goodQty: number;
  rejectQty: number;
  reworkQty?: number;       // ISO 8.7 Rework Recovered / In Rework
  status: 'Open' | 'In Process' | 'Target Met' | 'Over-Run Flagged' | 'Completed' | 'Closed';
  fpaReportNo?: string;
  ipqcAuditCount?: number;
  completedTime?: string;
  createdAt?: string;
  fpaStatus?: 'Pending' | 'Approved' | 'Hold' | 'Rejected'; // Quality Gate 1: First Part Approval
  storesDispatchStatus?: 'Pending' | 'Dispatched';
  storesDispatchedAt?: string;
  
  // Painter Execution & Verification Lifecycle
  painterJobStatus?: PainterJobStatus;
  painterStartedAt?: string;
  painterFinishedAt?: string;
  painterNotes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
  closedAt?: string;
  isOnTimeCompleted?: boolean;

  // 3-Painters & Rework Architecture
  jobCardType?: JobCardType;
  assignedPainterId?: string;
  assignedPainterName?: string; // e.g. "Ramesh Kumar (P1)", "Suresh Verma (P2)", "Mahesh Sharma (P3)"
  parentJobCardId?: string;
  allocatedQty?: number;
  firstPassGoodQty?: number;
  reworkFlaggedQty?: number;
  reworkRecoveredQty?: number;
  scrapQty?: number;
  defectCategory?: DefectCategory;
  reworkInstructions?: string;
  reworkStatus?: 'Pending Sanding' | 'In Re-spray' | 'In Oven Re-bake' | 'Passed QC' | 'Scrapped';

  // SLA & Sequential Gate Control
  processType?: string;
  slaHours?: number;
  slaDeadline?: string;
  deadlineDate?: string;
  deadlineTime?: string;
  remainingQty?: number;
  isSlaBreached?: boolean;
  sourceGrnNo?: string;
  iqcApproved?: boolean;
  oqcApproved?: boolean;
  pdiApproved?: boolean;
  date?: string;
  plant?: PlantLocation;
  shift?: ShiftType;

  // INITIAL PROCESS (Exact Screenshot 1)
  painterName: string;
  wNo: string;              // W.No.
  issueDate: string;
  issueTime: string;
  leadTime: string;
  dept: string;             // Dept. e.g. Base Coat, Dipping, UV, Spray

  // FINAL PROCESS (Return tracking - Exact Screenshot 1)
  returnMaterialDesc?: string;
  returnPainterName?: string;
  returnDate?: string;
  returnTime?: string;
  returnOkQty?: number;
  returnRejectionQty?: number;
  checkingPerson?: string;
  headerRemark?: string;

  // ISSUE MATERIAL DETAILS TABLE (Exact Screenshot 1)
  issuedMaterials: IssuedMaterialItem[];

  // SIGNATURES
  storeIncharge: string;
  prodSupervisor: string;
  approvedBy: string;

  // 3-STAGE PRODUCTION PROCESS TRACKING (Exact Screenshot 1)
  stageProcessFirst?: ProcessStageCount;  // Process First (Base Coat)
  stageProcessSecond?: ProcessStageCount; // Process Second (Dipping)
  stageProcessThird?: ProcessStageCount;  // Process Third (Final Laquar)
  stageRemark?: string;
  preparedBy?: string;

  // 3-Tier Relational Architecture Integration
  assignments?: PainterAssignment[];
  assignmentMaterialLogs?: AssignmentMaterialLog[];
  checkedBy?: string;
  stageApprovedBy?: string;

  // Legacy/compatibility fields
  boothNo?: string;
  paintBatch?: string;
  thinnerBatch?: string;
  hardenerBatch?: string;
  issuedRawQty?: number;
  startTime?: string;
  endTime?: string;
}

// 4. First Part Approval (FPA - Golden Gate) (PK-QA-FPA-001)
export interface FPAVisualCheckRow {
  bubble: ('Pass' | 'Fail')[];
  dustSpot: ('Pass' | 'Fail')[];
  overPaint: ('Pass' | 'Fail')[];
  paintMissing: ('Pass' | 'Fail')[];
  colour: ('Pass' | 'Fail')[];
  overallFinishing: ('Pass' | 'Fail')[];
}

export interface FPADeltaValueRow {
  L: (number | string)[];      // 5 Samples S1 - S5
  a: (number | string)[];      // 5 Samples S1 - S5
  b: (number | string)[];      // 5 Samples S1 - S5
  deltaE: (number | string)[]; // 5 Samples S1 - S5
}

export interface FPAMasterLab {
  masterL: number | string;
  masterA: number | string;
  masterB: number | string;
  masterPlaqueRef?: string;
}

export interface FPARecord {
  reportNo: string;
  date: string;
  plant: PlantLocation;
  woNo: string;
  jobCardNo: string;
  customer: string;
  partCode: string;
  partDescription?: string;
  family?: string;              // Component Family / Mould Family (e.g. Switch Frame, Bezel, Auto Trim)
  color: string;
  paintDescription?: string;   // e.g. "Monza Red 2K PU Basecoat"
  paintBatch: string;
  thinnerBatch?: string;       // e.g. "THN-2609-02"
  hardenerBatch?: string;      // Hardener / Catalyst batch
  chemicalBatches?: Array<{
    name: string;
    type: string;
    batchNo: string;
  }>;
  painter: string;
  booth: string;
  startupTime?: string;        // e.g. "08:30 AM"
  approvalTime?: string;       // e.g. "09:15 AM"
  viscositySec: number;        // Ford Cup 4 viscosity (e.g. 14-16s)
  glossGU?: number;            // Optional 60-degree Gloss Meter value (GU)
  
  // 1. Visual Tests Checklist
  visualChecks?: FPAVisualCheckRow;
  sample1: 'Pass' | 'Fail';
  sample2: 'Pass' | 'Fail';
  sample3: 'Pass' | 'Fail';
  sample4: 'Pass' | 'Fail';
  sample5: 'Pass' | 'Fail';
  
  // 2. Adhesion Test & Tape Impression Space
  adhesionPercent: number;     // Must be 100%
  crossCutTest: 'Pass' | 'Fail';
  tapeTest: 'Pass' | 'Fail';
  tapeImpressionBox?: boolean; // Physical box for sticking 3M adhesive cross-cut tape
  
  // 3. Delta Value Test (Optional — only for parties requiring Spectrometer ΔE)
  requiresDeltaE?: boolean;
  masterLab?: FPAMasterLab;
  masterL?: number | string;
  masterA?: number | string;
  masterB?: number | string;
  deltaSamples?: FPADeltaValueRow;
  L?: number;
  a?: number;
  b?: number;
  deltaE?: number;              // Overall / Avg or Master DeltaE
  deltaToleranceLimit?: number; // Configurable OEM/Client Delta Tolerance Limit (e.g. 0.70, 1.00)
  
  conductivity?: 'Pass' | 'Fail' | 'N/A';
  overallResult: 'Approved' | 'Hold' | 'Rejected';

  // Dual Submission Mode (Software Form vs Manual Sheet/Piece Photo Upload)
  submissionMode?: 'SOFTWARE_FORM' | 'PHOTO_UPLOAD';
  manualDecision?: 'Approved' | 'Hold';
  manualReportPhotoUrl?: string;
  tapeSamplePhotoUrl?: string;
  productionPiecePhotoUrl?: string;
  
  // Signatures & Notes
  qcEngineer: string;
  managerQAApproval: boolean;
  remarks?: string;
  acceptancePainter?: string;
  acceptanceProductionIncharge?: string;
}

// 5. Paint Mixing Record (PK-PRD-PMX-001)
export interface PaintMixingRecord {
  mixNo: string;
  date: string;
  plant: PlantLocation;
  woNo: string;
  color: string;
  paintCode: string;
  paintBatch: string;
  paintQtyL: number;
  hardenerCode: string;
  hardenerBatch: string;
  hardenerQtyL: number;
  thinnerCode: string;
  thinnerBatch: string;
  thinnerQtyL: number;
  mixRatio: string;            // e.g. 4:1:1
  viscosityFordCupSec: number; // e.g. 15s
  potLifeEnd: string;
  mixedBy: string;
  usageBooth: string;
}

// 1b. IQC Incoming Material Inspection (PK-STR-IQC-001)
export interface IQCAspectItem {
  srNo: number;
  aspect: string;
  methodOfMeasurement: string;
  impact: 'Critical' | 'Major' | 'Minor';
  result: 'Pass' | 'Fail' | 'N/A' | string;
  observation?: string;
  defectPhotoUrl?: string;
}

export interface IQCVerifiedItem {
  id: string;
  itemCode?: string;
  materialName: string;
  challanQty: number;
  actualQty: number;
  unit: string;
  isReceived: boolean;
  condition: 'Intact & Clean' | 'Damaged / Scratched' | 'Wet' | 'Repacked';
  shortageQty: number;
  notes?: string;
  sampleSize?: number;
  samplingPercentage?: number;
  passQty?: number;
  rejectQty?: number;
  rejectionPercent?: number;
  defectDetail?: string;
  batchNo?: string;
}

export interface IQCInspectionRecord {
  reportNo: string;
  inwardSrNo?: string;           // Linked Security Gate Inward Entry
  date: string;
  inspectionDate?: string;
  inspectionTime?: string;
  generatedAt?: string;          // ISO timestamp when report was generated
  generatedTimestamp?: string;   // Formatted human-readable timestamp e.g. "22 Sep 2026, 04:47 PM"
  plant: PlantLocation;
  vendorCustomer: string;
  supplierCustomer?: string;     // Backward compat
  partComponent: string;
  partCode?: string;             // Backward compat
  partDescription?: string;
  invoiceChallanNo: string;
  invoiceChallanDate: string;
  batchNo: string;
  invQuantity: number;
  totalQty?: number;             // Backward compat
  uom: string;
  unit?: string;
  actualReceived: number;
  shortageQty?: number;          // Discrepancy = invQuantity - actualReceived
  excessQty?: number;
  boxCondition?: 'Intact & Clean' | 'Damaged / Crushed' | 'Wet / Moisture' | 'Repacked' | 'Intact & Clean (Palletized Crates)';
  materialCategory?: 'Party Material' | 'Internal Company';
  deltaEValue?: number | string;
  hasDiscrepancy?: boolean;
  discrepancyReportedToProductionManager?: boolean;
  productionManagerNote?: string;
  
  // Security line items verified by IQC
  items?: IQCVerifiedItem[];

  // The 7 Core + any Optional aspects
  aspects?: IQCAspectItem[];

  sampleSize?: number;
  samplePercentage?: number;     // Standard 20% rule
  sampledQty?: number;           // Backward compat
  passQty?: number;
  rejectQty?: number;
  rejectionPercent?: number;
  rejectionDetail?: string;
  batchRejectionTriggered?: boolean; // Triggered if rejection >= 1.0% in sample
  
  docNo?: string;                // "DOC NO: 00" / "Issue Date - 01.01.2021"
  revNo?: string;                // "00"
  revDate?: string;              // "00"
  
  rootCause?: string;
  correctiveAction?: string;
  preventiveAction?: string;
  remarks?: string;

  // Visual individual defect checks for backward compat
  damage?: 'Pass' | 'Fail';
  scratch?: 'Pass' | 'Fail';
  sinkMark?: 'Pass' | 'Fail';
  shortFill?: 'Pass' | 'Fail';
  bubble?: 'Pass' | 'Fail';
  pinMark?: 'Pass' | 'Fail';
  dustSpot?: 'Pass' | 'Fail';
  overPaint?: 'Pass' | 'Fail';
  paintMissing?: 'Pass' | 'Fail';
  colour?: 'Pass' | 'Fail';
  overallFinishing?: 'Pass' | 'Fail';

  status: 'Accepted' | 'Hold' | 'Rejected' | 'Part Accepted';
  inspector?: string;
  preparedBy?: string;           // IQC Inspector
  verifiedBy?: string;           // Production Manager / QA Manager
  receivingDate?: string;
  vehicleNo?: string;
  transporter?: string;
  totalBoxes?: string;
  correctionHistory?: InwardCorrectionEntry[];
}

export interface IQCSamplingItemSummary {
  id: string;
  itemCode?: string;
  materialName: string;
  unit: string;
  challanQty: number;
  inwardQty: number;
  shortageQty: number;
  sampleSize: number;
  samplingPercentage: number;
  passQty: number;
  rejectQty: number;
  rejectionPercent: number;
  defectDetail: string;
}

export interface IQCSamplingSummary {
  items: IQCSamplingItemSummary[];
  primaryUom: string;
  totalChallanQty: number;
  totalInwardQty: number;
  totalShortageQty: number;
  totalSampledQty: number;
  totalPassQty: number;
  totalRejectQty: number;
  overallSamplingPct: number;
  overallRejectionPct: number;
}

export const formatIqcPercent = (pct: number): string => {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  const rounded = Number(pct.toFixed(2));
  return `${rounded}%`;
};

/**
 * Computes consistent per-model and consolidated IQC sampling metrics
 * (including Sampled % against Inward Qty) across Step 2, View Details, and PDF.
 */
export const computeIqcSamplingSummary = (
  items?: Array<Partial<IQCVerifiedItem>>,
  fallback?: {
    partDescription?: string;
    partComponent?: string;
    partCode?: string;
    invQuantity?: number;
    totalQty?: number;
    actualReceived?: number;
    shortageQty?: number;
    uom?: string;
    unit?: string;
    sampleSize?: number;
    sampledQty?: number;
    passQty?: number;
    rejectQty?: number;
    rejectionDetail?: string;
  }
): IQCSamplingSummary => {
  const fallbackUom = fallback?.uom || fallback?.unit || 'Pcs';
  const hasExplicitItems = Array.isArray(items) && items.length > 0;
  const sourceItems: Array<Partial<IQCVerifiedItem>> = hasExplicitItems
    ? items!
    : [
        {
          id: '1',
          itemCode: fallback?.partCode,
          materialName: fallback?.partDescription || fallback?.partComponent || 'Inward Material',
          challanQty: Number(fallback?.invQuantity ?? fallback?.totalQty ?? 0) || 0,
          actualQty: Number(fallback?.actualReceived ?? fallback?.totalQty ?? fallback?.invQuantity ?? 0) || 0,
          unit: fallbackUom,
          shortageQty: Number(fallback?.shortageQty || 0) || 0,
          sampleSize: fallback?.sampleSize ?? fallback?.sampledQty,
          passQty: fallback?.passQty,
          rejectQty: fallback?.rejectQty,
          defectDetail: fallback?.rejectionDetail,
        },
      ];

  const primaryUom = fallbackUom || sourceItems[0]?.unit || 'Pcs';
  const fallbackSample = fallback?.sampleSize ?? fallback?.sampledQty;

  const normalizedItems: IQCSamplingItemSummary[] = sourceItems.map((it, idx) => {
    const challanQty = Math.max(0, Number(it.challanQty ?? it.actualQty ?? 0) || 0);
    const inwardQty = Math.max(0, Number(it.actualQty ?? it.challanQty ?? 0) || 0);
    const shortageQty = Math.max(0, Number(it.shortageQty ?? Math.max(0, challanQty - inwardQty)) || 0);

    let rawSample = 0;
    if (it.sampleSize !== undefined && it.sampleSize !== null) {
      rawSample = Number(it.sampleSize) || 0;
    } else if (sourceItems.length === 1 && fallbackSample !== undefined && fallbackSample !== null) {
      rawSample = Number(fallbackSample) || 0;
    }
    const sampleSize = Math.max(0, Math.floor(rawSample));

    const rejectQty = sampleSize > 0
      ? Math.max(0, Math.min(sampleSize, Math.floor(Number(it.rejectQty) || 0)))
      : 0;
    const passQty =
      it.passQty !== undefined && it.passQty !== null
        ? Math.max(0, Math.min(sampleSize, Math.floor(Number(it.passQty) || 0)))
        : Math.max(0, sampleSize - rejectQty);

    const samplingPercentage = inwardQty > 0 ? Number(((sampleSize / inwardQty) * 100).toFixed(2)) : 0;
    const rejectionPercent = sampleSize > 0 ? Number(((rejectQty / sampleSize) * 100).toFixed(2)) : 0;
    const defectDetail =
      (it.defectDetail || '').trim() ||
      (rejectQty > 0 ? `${rejectQty} defects noted` : 'Nil - All parts pass visual & physical checks');

    return {
      id: String(it.id || idx + 1),
      itemCode: it.itemCode,
      materialName: it.materialName || `Model ${idx + 1}`,
      unit: it.unit || primaryUom,
      challanQty,
      inwardQty,
      shortageQty,
      sampleSize,
      samplingPercentage,
      passQty,
      rejectQty,
      rejectionPercent,
      defectDetail,
    };
  });

  const totalChallanQty = normalizedItems.reduce((acc, it) => acc + it.challanQty, 0);
  const totalInwardQty = normalizedItems.reduce((acc, it) => acc + it.inwardQty, 0);
  const totalShortageQty = normalizedItems.reduce((acc, it) => acc + it.shortageQty, 0);
  const totalSampledQty = normalizedItems.reduce((acc, it) => acc + it.sampleSize, 0);
  const totalPassQty = normalizedItems.reduce((acc, it) => acc + it.passQty, 0);
  const totalRejectQty = normalizedItems.reduce((acc, it) => acc + it.rejectQty, 0);

  const overallSamplingPct =
    totalInwardQty > 0 ? Number(((totalSampledQty / totalInwardQty) * 100).toFixed(2)) : 0;
  const overallRejectionPct =
    totalSampledQty > 0 ? Number(((totalRejectQty / totalSampledQty) * 100).toFixed(2)) : 0;

  return {
    items: normalizedItems,
    primaryUom,
    totalChallanQty,
    totalInwardQty,
    totalShortageQty,
    totalSampledQty,
    totalPassQty,
    totalRejectQty,
    overallSamplingPct,
    overallRejectionPct,
  };
};

// 6. Multi-Slot In-Process Inspection Report (PK-QA-IPQ-001 / Exact Format)
export type IPQCTimeSlotKey = 
  | 'slot_08_11' // 08:00 - 11:00 (Shift A)
  | 'slot_11_14' // 11:00 - 14:00 (Shift A)
  | 'slot_14_17' // 14:00 - 17:00 (Shift A)
  | 'slot_17_20' // 17:00 - 20:00 (Shift A)
  | 'slot_20_23' // 20:00 - 23:00 (Shift B)
  | 'slot_23_02' // 23:00 - 02:00 (Shift B)
  | 'slot_02_05' // 02:00 - 05:00 (Shift B)
  | 'slot_05_08'; // 05:00 - 08:00 (Shift B)

export interface IPQCSlotObservation {
  bubble?: 'Pass' | 'Fail' | string;
  dustSpot?: 'Pass' | 'Fail' | string;
  overPaint?: 'Pass' | 'Fail' | string;
  paintMissing?: 'Pass' | 'Fail' | string;
  L?: number | string;
  a?: number | string;
  b?: number | string;
  deltaE?: number | string;
  overallFinishing?: 'Pass' | 'Fail' | 'Perfect' | string;
  adhesionTest?: 'Pass' | 'Fail' | 'Perfect' | string;
}

export interface IPQCRecord {
  reportNo: string;
  date: string;
  plant: PlantLocation;
  
  // Header Meta from Official Sheet
  docNo?: string;                  // e.g. "DOC NO: PK-QA-IPQ-001"
  issueDate?: string;              // "01.01.2021"
  revNo?: string;                  // "00"
  revDate?: string;                // "00"
  
  // Job & Paint Mix Identification
  partDescription?: string;
  partCode: string;
  family?: string;
  customer?: string;
  workOrderNo?: string;
  woNo: string;
  jobCardNo?: string;
  color: string;
  
  paintDescription?: string;
  paintBatchNumber?: string;
  paintBatch?: string;
  thinnerBatchNumber?: string;
  thinnerBatch?: string;
  paintViscosity?: string | number;
  viscositySec?: number;
  paintingBooth?: string;
  booth: string;
  painter: string;
  
  // Supervisors
  supervisorShiftA?: string;
  supervisorShiftB?: string;
  
  // 8 Time-Slot Observations Grid
  timeSlots?: Partial<Record<IPQCTimeSlotKey, IPQCSlotObservation>>;
  loggedSlotKey?: IPQCTimeSlotKey;  // The specific slot recorded in this report
  
  // Backward-compatible single-slot summary fields
  shift?: ShiftType | 'Day' | 'Night' | 'Day 12H';
  checkTime?: string;              // e.g. 09:00, 11:00, 14:00
  exactAuditTime?: string;         // Exact creation / execution clock time, e.g. "02:28 PM"
  bubble?: 'Pass' | 'Fail';
  dustSpot?: 'Pass' | 'Fail';
  overPaint?: 'Pass' | 'Fail';
  paintMissing?: 'Pass' | 'Fail';
  L?: number;
  a?: number;
  b?: number;
  deltaE?: number;                 // Spectrophotometer ΔE
  overallFinishing?: 'Pass' | 'Fail';
  adhesionTest?: 'Pass' | 'Fail';
  result?: 'Pass' | 'Fail' | 'Hold';
  
  // Master Colorimetry Benchmark (Inherited from FPA / Job Card when ΔE enabled)
  requiresDeltaE?: boolean;
  masterL?: number | string;
  masterA?: number | string;
  masterB?: number | string;
  masterPlaqueRef?: string;
  
  // Signatures & Comments
  submissionMode?: 'SOFTWARE_FORM' | 'PHOTO_UPLOAD';
  ipqcPhotoUrl?: string;
  defectPhotos?: Record<string, { reason?: string; photoUrl?: string }>;
  commentOfQualityEngineer?: string;
  remarks?: string;
  inspectedByShiftA?: string;
  inspectedByShiftB?: string;
  verifiedBy?: string;
  inspector?: string;
  generatedTimestamp?: string;
  createdAt?: string;
}

// 7. Packing & Box Traceability (PK-STR-PKG-001)
export interface PackingSlipRecord {
  slipNo: string;
  date: string;
  plant: PlantLocation;
  customer: string;
  woNo: string;
  jobCardNo?: string;
  assignmentId?: string;
  batchReportGroupId?: string;
  partCode: string;
  partDescription?: string;
  model: string;
  color: string;
  boxNo: string;
  packedQty: number;
  offeredQty?: number;
  packedOkQty?: number;
  reworkReturnedQty?: number;
  scrapQty?: number;
  defectReason?: string;
  pcsPerBox?: number;
  totalBoxes?: number;
  oqcReleaseId?: string;
  dispatchedQty?: number;
  fgStatus?: 'In FG Store' | 'Partially Dispatched' | 'Dispatched';
  gateOutwardPassNo?: string;
  gateOutwardClearedAt?: string;
  painter: string;
  paintBatch: string;
  packedBy: string;
  qcVerified: boolean;
}

// 8. OQC & PDI Final Quality Release (PK-QA-OQC-001 & PK-QA-PDI-001)
export interface OQCSampleObservationItem {
  damage: 'Pass' | 'Fail';
  scratch: 'Pass' | 'Fail';
  sinkMark: 'Pass' | 'Fail';
  shortFill: 'Pass' | 'Fail';
  bubble: 'Pass' | 'Fail';
  pinMark: 'Pass' | 'Fail';
  dustSpot: 'Pass' | 'Fail';
  overPaint: 'Pass' | 'Fail';
  paintMissing: 'Pass' | 'Fail';
  colour: 'Pass' | 'Fail';
  overallFinishing: 'Pass' | 'Fail';
}

export interface OQCCheckedModelItem {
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
}

export interface FinalQualityRelease {
  releaseId: string;
  reportNo?: string;          // e.g. "PK-OQC-2026-081"
  jobCardNo?: string;
  packedModelsCount?: number;
  oqcCheckedItems?: OQCCheckedModelItem[];
  visualChecklist?: Record<string, 'Pass' | 'Fail'>;
  oqcDefectPhotos?: Record<string, { reason?: string; photoUrl?: string }>;
  pdiDefectPhotos?: Record<string, { reason?: string; photoUrl?: string }>;
  deltaSource?: 'IPQC' | 'Manual' | 'FPA' | 'Visual' | 'None';
  date: string;
  plant: PlantLocation;
  woNo: string;
  customer: string;
  partCode: string;
  partDescription?: string;
  model?: string;
  family?: string;
  batchNo?: string;
  dcNumber?: string;
  color: string;
  offeredQty: number;
  sampledQty: number;
  passedQty: number;
  rejectedQty: number;
  
  // Official Excel OQC Checklist (A to K)
  samplesObservation?: OQCSampleObservationItem[];
  sample1?: 'Pass' | 'Fail';
  sample2?: 'Pass' | 'Fail';
  sample3?: 'Pass' | 'Fail';
  sample4?: 'Pass' | 'Fail';
  sample5?: 'Pass' | 'Fail';
  
  // Delta Value Test (Spectrometer) - Master benchmarks & 5 Samples (S1 - S5)
  masterL?: number | string;
  masterA?: number | string;
  masterB?: number | string;
  L?: number;
  a?: number;
  b?: number;
  deltaE: number;
  sampleSpectro?: {
    s1: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s2: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s3: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s4: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
    s5: { L: number | string; a: number | string; b: number | string; deltaE: number | string };
  };
  
  // Acceptance & Signatures
  lotAcceptance?: 'Accepted' | 'Rejected' | 'Hold';
  productionInchargeSign?: string;
  qualityEngineerSign?: string;
  managerQASign?: string;
  generatedTimestamp?: string;
  createdAt?: string;

  // Official Excel PDI Inspection Format (PK-QA-PDI-001)
  pdiReportNo?: string;
  paintBatchNumber?: string;
  paintDescription?: string;
  paintViscosity?: string | number;
  lotSize?: number;
  boxQty?: number;
  invoiceNumber?: string;
  // Asthetical Values (1 to 5)
  boxBinCondition?: 'Pass' | 'Fail' | string;
  polybagCondition?: 'Pass' | 'Fail' | string;
  identificationSlip?: 'Pass' | 'Fail' | string;
  shortExcess?: 'Pass' | 'Fail' | 'Perfect' | string;
  paintingDefects?: 'Pass' | 'Fail' | string;
  // Adhesion Test
  crossCutTapeTest?: 'OK' | 'NOT OK' | 'Pass' | 'Fail';
  // Delta Values Test (Spectrometer)
  pdiMasterL?: number | string;
  pdiMasterA?: number | string;
  pdiMasterB?: number | string;
  pdiL?: number | string;
  pdiA?: number | string;
  pdiB?: number | string;
  pdiDeltaE?: number | string;
  // PDI Sampling & Lot Acceptance
  pdiCheckedSample?: number;
  pdiRejectedNos?: number;
  pdiDefectDetails?: string;
  pdiLotAcceptance?: 'Accepted' | 'Rejected' | 'Hold';
  pdiQualityEngineerSign?: string;
  pdiManagerQASign?: string;

  // Technical Coating Specs (OQC Legacy / Compatibility)
  dftMicrons?: number;
  glossGU?: number;
  physicalInspection: 'Pass' | 'Fail';
  conductivity: 'Pass' | 'Fail' | 'N/A';
  adhesion: 'Pass' | 'Fail';
  oqcStatus: 'Accepted' | 'Rejected' | 'Hold';
  oqcDate?: string;
  oqcInspector?: string;
  // Packaging, Traceability & Dispatch Specs (PDI)
  totalBoxes?: number;
  sampledBoxes?: number;
  packingBoxCondition: 'Pass' | 'Fail';
  traceabilityBatchNo: 'Pass' | 'Fail';
  quantityMatch: 'Pass' | 'Fail';
  dunnageProtection?: 'Pass' | 'Fail';
  coaIncluded?: 'Pass' | 'Fail';
  vehicleReadiness?: 'Pass' | 'Fail' | 'N/A';
  pdiStatus: 'Cleared for Invoicing' | 'Hold' | 'Awaiting PDI';
  pdiDate?: string;
  pdiInspector?: string;
  inspector: string;
  plantHeadSign: string;
}

// 9. Billing & Reconciliation Invoice (PK-ACC-INV-001) - Problem 1 Fix
export interface BillableLineItem {
  id: string;
  colorName: string;
  orderedQty: number;
  passedAndPackedQty: number;
  billableQty: number;
  excessQty: number;           // over-run e.g. +50
  excessApprovedByClient: boolean;
  unitRate: number;
  lineTotal: number;
  status: 'Contract Fulfilled' | 'Shortfall / Pending' | 'Excess On Hold';
}

export interface BillingInvoice {
  invoiceNo: string;
  invoiceDate: string;
  woNo: string;
  customer: string;
  plant: PlantLocation;
  lineItems: BillableLineItem[];
  subTotal: number;
  gstPercent: number;
  gstAmount: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  gstType?: 'INTRA_STATE' | 'INTER_STATE';
  grandTotal: number;
  totalOrderedQty: number;
  totalBilledQty: number;
  status: 'Draft' | 'Generated' | 'Dispatched' | 'Paid';
  balanceBacklogNote?: string;
  preparedBy: string;
  paymentTerms?: string;
  sacHsnCode?: string;
  customerGstin?: string;
  vehicleNo?: string;
  driverName?: string;
  driverPhone?: string;
  clientType?: 'REGULAR_CREDIT' | 'NEW_CLIENT_ADVANCE';
  paymentStatus?: 'Unpaid' | 'Paid / Advance Verified';
  paymentRef?: string;
  paymentDate?: string;
  paymentReceivedBy?: string;
}

// 10. Gate Pass & Security Registers (PK-ADM-GTP-001)
export interface GatePassRecord {
  gatePassNo: string;
  date: string;
  time: string;
  plant: PlantLocation;
  type: 'Inward' | 'Outward';
  movementType: 'Customer Material' | 'Finished Goods' | 'Returnable' | 'Scrap' | 'Tool/Sample';
  partyName: string;
  vehicleNo: string;
  driverPhone?: string;
  itemDescription: string;
  qty: number;
  referenceDoc: string; // GRN or Invoice No
  status: 'Open' | 'Security Out' | 'Security In' | 'Closed';
  securityOfficer: string;
}

// 10b. Dynamic Line Item for Material Inward (Supports 4-5 different items per truck arrival)
export interface InwardMaterialLineItem {
  id: string;
  itemCode?: string;    // Optional Item / Part Code e.g. "PK-VENT-01", "ABS-MOLD-77"
  materialName: string; // e.g. "Paint Daba 2KG", "ABS Vent Bezel", "Thinner Drum"
  quantity: number;     // e.g. 5
  unit: 'Pcs' | 'Litres' | 'Drums' | 'Boxes' | 'Kg' | 'Rolls' | 'Packets';
  batchNo?: string;     // Optional Lot / Batch number
  rawSubstrate?: string;// Optional Substrate (ABS, PC, Nylon, Aluminum, Steel, etc.)
  materialType?: StockMaterialType; // e.g. 'paint', 'thinner', 'hardener', 'primer', 'substrate'
  expiryDate?: string;  // YYYY-MM-DD for chemicals
  category?: StockCategory;
  remarks?: string;
}

export interface InwardFieldDiff {
  field: string;
  from: string;
  to: string;
}

export interface InwardCorrectionEntry {
  id: string;
  version: number; // v2, v3... (v1 = Original Gate Snapshot)
  stage: 'Gate Inward (1-Time Fix)' | 'IQC Inspection' | 'Executive Correction';
  correctedBy: string;
  correctedByRole: string;
  correctedAt: string;
  correctedTimestamp: string;
  reason?: string;
  changes: InwardFieldDiff[];
}

export interface InwardOriginalSnapshot {
  capturedAt: string;
  capturedBy: string;
  partyName: string;
  materialCategory: 'Party Material' | 'Internal Company';
  challanNo: string;
  challanDate?: string;
  receivingDate?: string;
  vehicleNo: string;
  transporter?: string;
  totalBoxes?: string;
  totalQuantity: number;
  unit?: string;
  items: InwardMaterialLineItem[];
}

// 10b. Security Material Inward Register (12 Fields + Multi-Item Dynamic Rows)
export interface MaterialInwardRecord {
  srNo: string;
  date: string;
  challanNo: string;
  challanDate?: string;     // Supplier Challan Date
  receivingDate?: string;   // Physical Material Receiving Date at factory
  grnNo: string;
  inTime: string;
  vehicleNo: string;
  partyName: string;
  descriptionOfMaterial?: string; // Summary of items
  quantity?: number;
  unit?: 'Pcs' | 'Litres' | 'Drums' | 'Boxes' | 'Kg' | 'Rolls' | 'Packets' | 'Mixed';
  items: InwardMaterialLineItem[]; // Multi-item dynamic rows for 1 vehicle!
  totalQuantity: number;
  materialCategory: 'Party Material' | 'Internal Company'; // EXACT 2 OPTIONS REQUESTED!
  transporter?: string;
  driverName?: string;      // Optional Driver Name
  driverPhone?: string;     // Optional Driver Contact
  ewayBillNo?: string;      // Optional GST E-Way Bill Number
  poNumber?: string;        // Optional Customer Purchase Order / Ref
  totalBoxes?: string;      // Optional Box / Package count (e.g. "5 Cartons")
  monthlyLotNo?: string;    // Auto-assigned per-party monthly lot ordinal ("1st", "2nd", ...)
  monthlyLotMonth?: string; // Calendar month key YYYY-MM for monthly lot sequence reset
  receivedBy: string;
  securitySignature: string;
  remarks?: string;
  plant: PlantLocation;
  status: 'Received at Gate' | 'Handed to Stores' | 'Issued to Floor' | 'Pending IQC Inspection' | 'GRN Created - In Stores' | 'IQC Cleared - Awaiting Stores GRN' | 'Part Accepted - Ready for Stores GRN' | 'IQC Rejected - Return to Party';
  iqcStatus?: 'Pending' | 'In-Progress' | 'Passed' | 'Part Accepted' | 'Rejected' | 'Discrepancy Halt';
  iqcReportNo?: string;
  originalSnapshot?: InwardOriginalSnapshot;
  gateCorrectionUsed?: boolean;
  gateCorrectionCount?: number;
  iqcCorrectionCount?: number;
  correctionHistory?: InwardCorrectionEntry[];
}


// 10c. Security Material Outward Register (11 Fields)
export interface MaterialOutwardRecord {
  srNo: string;
  date: string;
  vehicleNo: string;
  gatePassNo: string;
  outTime: string;
  partyName: string;
  descriptionOfMaterial: string;
  quantity: number;
  unit: 'Pcs' | 'Litres' | 'Drums' | 'Boxes' | 'Kg';
  transporter: string;
  securitySignature: string;
  remarks?: string;
  plant: PlantLocation;
  invoiceRef?: string;
  woNo?: string;
  clientType?: 'REGULAR_CREDIT' | 'NEW_CLIENT_ADVANCE';
  paymentStatus?: 'Unpaid' | 'Paid / Advance Verified';
  paymentRef?: string;
  driverPhone?: string;
  boxCount?: number;
  packingSlipNos?: string[];
  boxRangeLabel?: string;
  totalBoxes?: number;
}

// 11. Defect & CAPA Record (PK-QA-REJ-001 & PK-QA-CAP-001)
export interface DefectItem {
  code: string; // D01-D16
  name: string;
  severity: 'Critical' | 'Major' | 'Minor';
  count: number;
}

// 12. MNC Vendor Audit Questionnaire Types (100 Questions, Sections A–M)
export type { AuditQuestionItem } from '../data/mncAuditQuestionsData';
export { MNC_AUDIT_SECTIONS } from '../data/mncAuditQuestionsData';

// 13. 8D Problem Solving CAPA Record (PK-QA-8D-001)
export interface Capa8DRecord {
  id: string; // e.g. "CAPA-8D-2026-001"
  complaintNo: string;
  customerName: string;
  partName: string;
  partCode: string;
  dateOpened: string;
  targetClosureDate: string;
  actualClosureDate?: string;
  status: 'Open' | 'Containment Implemented' | 'Root Cause Validated' | 'CAPA Implemented' | 'Verified & Closed';
  severity: 'Critical' | 'Major' | 'Minor';

  // D1: Team Formation
  d1Champion: string;
  d1Leader: string;
  d1Members: string[];

  // D2: Problem Description (5W2H)
  d2What: string;
  d2Where: string;
  d2When: string;
  d2Who: string;
  d2Why: string;
  d2HowMany: string;
  d2ProblemStatement: string;

  // D3: Containment Actions (within 24h)
  d3ContainmentAction: string;
  d3ContainmentQtyChecked: number;
  d3ContainmentQtyRejected: number;
  d3ImplementedDate: string;
  d3Owner: string;

  // D4: Root Cause Analysis (5-Why & Fishbone)
  d4Fishbone: {
    man: string[];
    machine: string[];
    material: string[];
    method: string[];
    measurement: string[];
    environment: string[];
  };
  d4FiveWhy: string[]; // [Why 1, Why 2, Why 3, Why 4, Why 5]
  d4RootCauseSummary: string;
  d4EscapePoint: string;

  // D5: Permanent Corrective Actions (PCA)
  d5CorrectiveActions: string[];
  d5PcaOwner: string;
  d5TargetDate: string;

  // D6: Validate & Implement PCA
  d6ValidationMethod: string;
  d6TrialQuantity: number;
  d6TrialDefectRate: number;
  d6ImplementationDate: string;

  // D7: Prevent Recurrence (Standardization & Horizontal Deployment)
  d7SopUpdated: boolean;
  d7ControlPlanUpdated: boolean;
  d7FmeaUpdated: boolean;
  d7HorizontalDeploymentParts: string[];

  // D8: Closure & Team Sign-off
  d8ReviewedByQA: string;
  d8ApprovedByDirector: string;
  d8ClosureDate?: string;
  d8EffectivenessVerified: boolean;
}

// 14. 4M Change Control Register (PK-QA-4MC-001)
export interface FourMChangeRecord {
  id: string; // e.g. "4M-2026-012"
  date: string;
  changeType: 'Man (Operator/Painter)' | 'Machine (Gun/Booth/Oven)' | 'Material (Paint/Thinner/Substrate)' | 'Method (Jigging/Curing/Pressure)';
  description: string;
  reasonForChange: string;
  impactAssessment: string;
  trialRunApproved: boolean;
  trialFpaReportNo?: string;
  customerIntimationRequired: boolean;
  customerApprovalReceived?: boolean;
  plant: PlantLocation;
  proposedBy: string;
  approvedByQA: string;
  status: 'Requested' | 'In Trial' | 'Approved' | 'Rejected';
}

// 15. Production Offering Report (PK-PRD-OFF-01 / Doc No: PRD-OFF)
export interface ProductionOfferingLineItem {
  id: string;
  jobCardNo: string;
  customer: string;
  partDescription: string;
  color: string;
  offeredQty: number;
  passedQty: number;
  rejectionQty: number;
  reworkQty: number;
  remarks?: string;
}

export interface ProductionOfferingReport {
  id: string; // e.g. "PRD-OFF-2026-089"
  docNo: string; // "PK-PRD-OFF-01"
  date: string;
  shift: ShiftType;
  plant: PlantLocation;
  lineItems: ProductionOfferingLineItem[];
  totalOfferedQty: number;
  totalPassedQty: number;
  totalRejectionQty: number;
  totalReworkQty: number;
  preparedBy: string; // Floor Incharge
  preparedDate?: string;
  checkedBy: string; // Prod. Supervisor
  checkedDate?: string;
  qaCheckedBy: string; // QA Inspector
  qaDate?: string;
  approvedBy: string; // Plant Head / Director
  approvalDate?: string;
  status: 'Draft' | 'Offered to QA' | 'QA Inspected' | 'Approved' | 'Hold';
}

// 16. HR Leave Application Format (PK-HR-LV-01)
export interface HRLeaveRecord {
  id: string; // e.g. "LV-2026-044"
  docNo: string; // "PK-HR-LV-01"
  employeeId: string;
  employeeName: string;
  fatherName: string;
  department: string;
  designation: string;
  currentAddress: string;
  permanentAddress: string;
  reasonForLeave: string;
  leaveFromDate: string;
  leaveToDate: string;
  totalDays: number;
  employeeSignatureDate: string;

  // Multi-tier Sign-off Chain:
  deptInchargeStatus: 'Pending' | 'Recommended' | 'Rejected';
  deptInchargeName?: string;
  deptInchargeRemarks?: string;
  deptInchargeSignDate?: string;

  hrStatus: 'Pending' | 'Verified' | 'Rejected';
  hrName?: string;
  hrRemarks?: string;
  hrSignDate?: string;

  mdStatus: 'Pending' | 'Sanctioned' | 'Rejected';
  mdName?: string;
  mdSignDate?: string;

  finalStatus: 'Draft' | 'Submitted' | 'In Review' | 'Sanctioned' | 'Rejected';
}

// 17. Machine & Measuring Equipment Calibration Register (PK-MTN-CAL-001)
export interface CalibrationRecord {
  id: string; // e.g. "CAL-2026-001"
  plant?: PlantLocation;
  equipmentName: string; // e.g. "X-Rite Spectrophotometer", "Elcometer 456 DFT Gauge", "Ford Cup No. 4"
  equipmentCode: string; // e.g. "PK-EQ-SPC-01"
  makeModel: string; // e.g. "X-Rite Ci62"
  serialNo: string;
  rangeAccuracy: string; // e.g. "0-100% reflectance, ΔE 0.01"
  calibrationAgency: string; // e.g. "NABL Accredited Lab / Zenith Metrology"
  certificateNo: string;
  lastCalibrationDate: string;
  nextCalibrationDue: string;
  calibrationFrequencyMonths: number;
  status: 'Calibrated (Valid)' | 'Due Soon' | 'Overdue (Locked)';
  location: string;
  custodian: string;
}




// 18. Plant Head Production Priority Scheduling & Allocation (PK-PPC-SCH-001)
export type ProductionPriorityLevel = 'P1_URGENT' | 'P2_HIGH' | 'P3_NORMAL' | 'HOLD';

export interface PlantHeadPriorityAssignment {
  id: string; // e.g. "PRIO-2026-001"
  grnNo: string;
  challanNo?: string;
  customer: string;
  partCode: string;
  partDescription: string;
  color?: string;
  availableQty: number;
  totalOrderQty?: number;
  uom: string;
  priorityLevel: ProductionPriorityLevel; // P1_URGENT, P2_HIGH, P3_NORMAL, HOLD
  targetDate: string;
  targetShift?: ShiftType;
  recommendedBooth?: string;
  assignedToProductionManager: string; // e.g. "Vikram Patel"
  plantHeadRemarks: string; // e.g. "Tata Autocomp urgent delivery. Paint after White batch on Line 1."
  assignedBy: string; // "Satish Sharma (Plant Head)"
  assignedAt: string;
  status: 'Priority Assigned' | 'Job Card Launched' | 'Completed';
  linkedJobCardNo?: string;
  plant: PlantLocation;
}

export interface GroupedPainterDemandSummary {
  painterKey: string;
  painterName: string;
  boothLabel: string;
  partyBreakdownLabel: string;
  totalPartyTargetQty: number;
  uom: string;
  companyMaterials: PainterDailyMaterialAllocation[];
}

/**
 * Consolidates `PainterFloorDemandEntry[]` by unique Painter Name so Store sees
 * 1 row per Painter with their full Party Substrate + full Paint/Thinner totals
 * (even when a single painter has multiple colour-split tasks on the floor).
 */
export function groupPainterDemandsByPainter(
  demands?: PainterFloorDemandEntry[]
): GroupedPainterDemandSummary[] {
  if (!demands || demands.length === 0) return [];

  const map = new Map<
    string,
    {
      painterName: string;
      booths: Set<string>;
      partsMap: Map<string, { label: string; qty: number }>;
      totalPartyTargetQty: number;
      uom: string;
      chemMap: Map<string, PainterDailyMaterialAllocation>;
    }
  >();

  demands.forEach((pd, idx) => {
    const rawName = (pd.painterName || pd.painterId || `Painter ${idx + 1}`).split('(')[0].trim();
    const painterKey = rawName.toLowerCase();

    let bucket = map.get(painterKey);
    if (!bucket) {
      bucket = {
        painterName: rawName,
        booths: new Set<string>(),
        partsMap: new Map(),
        totalPartyTargetQty: 0,
        uom: pd.uom || 'Pcs',
        chemMap: new Map()
      };
      map.set(painterKey, bucket);
    }

    if (pd.boothNumber && pd.boothNumber.trim()) {
      bucket.booths.add(pd.boothNumber.trim());
    }

    const partyQty = Number(pd.partyTargetQty || 0);
    if (partyQty > 0) {
      bucket.totalPartyTargetQty += partyQty;
      const partLabel = (pd.partDescription || pd.partCode || 'Substrate').trim();
      const partKey = partLabel.toLowerCase();
      const prevPart = bucket.partsMap.get(partKey);
      if (prevPart) {
        prevPart.qty += partyQty;
      } else {
        bucket.partsMap.set(partKey, { label: partLabel, qty: partyQty });
      }
    }

    (pd.companyMaterials || []).forEach(cm => {
      if (!cm.materialName || !cm.materialName.trim() || Number(cm.qty) <= 0) return;
      const mName = cm.materialName.trim();
      const mUom = cm.uom || 'Litres';
      const cKey = `${mName.toLowerCase()}__${mUom.toLowerCase()}`;
      const prevChem = bucket!.chemMap.get(cKey);
      if (prevChem) {
        prevChem.qty = Number((Number(prevChem.qty || 0) + Number(cm.qty || 0)).toFixed(2));
      } else {
        bucket!.chemMap.set(cKey, {
          ...cm,
          materialName: mName,
          qty: Number(Number(cm.qty || 0).toFixed(2)),
          uom: mUom
        });
      }
    });
  });

  return Array.from(map.entries()).map(([painterKey, b]) => {
    const partyBreakdownLabel = Array.from(b.partsMap.values())
      .map(p => `${p.label} (${p.qty.toLocaleString('en-IN')} ${b.uom})`)
      .join(' + ');

    return {
      painterKey,
      painterName: b.painterName,
      boothLabel: Array.from(b.booths).join(', ') || 'Main Booth',
      partyBreakdownLabel,
      totalPartyTargetQty: b.totalPartyTargetQty,
      uom: b.uom,
      companyMaterials: Array.from(b.chemMap.values())
    };
  });
}

/**
 * Resolves all inward substrate/material line items for a Master Job Card:
 * 1) Explicit `orderLineItems` saved on the Job Card
 * 2) Linked GRN `items[]` from `grnList` (matching `sourceGrnNo` or `invoiceChallanNo`)
 * 3) Legacy single-part fallback (`partCode`, `partDescription`, `targetQty`)
 */
export function resolveJobCardInwardParts(
  jc?: Partial<JobCard> | null,
  grnList?: GoodsReceiptNote[]
): JobCardOrderLineItem[] {
  const ensureDistinctPartCodes = (rawItems: JobCardOrderLineItem[]): JobCardOrderLineItem[] => {
    if (rawItems.length <= 1) return rawItems;
    const seenCodes = new Set<string>();
    return rawItems.map((it, idx) => {
      let code = (it.partCode || 'PART').trim();
      if (seenCodes.has(code.toLowerCase())) {
        code = `${code}-${String(idx + 1).padStart(2, '0')}`;
      }
      seenCodes.add(code.toLowerCase());
      return { ...it, partCode: code };
    });
  };

  if (jc?.orderLineItems && jc.orderLineItems.length > 0) {
    return ensureDistinctPartCodes(
      jc.orderLineItems
        .filter(it => (it.partCode && it.partCode.trim()) || (it.partDescription && it.partDescription.trim()))
        .map(it => ({
          partCode: (it.partCode || 'PART').trim(),
          partDescription: (it.partDescription || it.partCode || 'Substrate Material').trim(),
          targetQty: Number(it.targetQty || 0)
        }))
    );
  }

  if (grnList && grnList.length > 0 && jc) {
    const challan = (jc.woNo || jc.wNo || '').trim().toLowerCase();
    const matchedGrn =
      (jc.sourceGrnNo ? grnList.find(g => g.grnNo === jc.sourceGrnNo) : undefined) ||
      (challan ? grnList.find(g => g.invoiceChallanNo && g.invoiceChallanNo.trim().toLowerCase() === challan) : undefined);

    if (matchedGrn?.items && matchedGrn.items.length > 0) {
      return ensureDistinctPartCodes(
        matchedGrn.items
          .filter(it => (it.partCode && it.partCode.trim()) || (it.partDescription && it.partDescription.trim()))
          .map(it => ({
            partCode: (it.partCode || 'PART').trim(),
            partDescription: (it.partDescription || it.partCode || 'Substrate Material').trim(),
            targetQty: Number(it.actualReceivedQty || it.invoicedQty || 0)
          }))
      );
    }
  }

  if (jc?.partCode || jc?.partDescription) {
    return [
      {
        partCode: (jc.partCode || 'PART-01').trim(),
        partDescription: (jc.partDescription || jc.partCode || 'Substrate Component').trim(),
        targetQty: Number(jc.targetQty || 0)
      }
    ];
  }

  return [];
}

/**
 * Aggregates physical completed and committed piece counts across assignments.
 * Assignments within the same coating process sum together (shared quota), whereas
 * distinct coating processes on the same pieces take the max so parallel processes
 * are never double-counted against Master Order / Floor Demand piece balances.
 */
export function aggregatePhysicalAssignmentMetrics(
  assignments: PainterAssignment[]
): { completedOk: number; committed: number } {
  if (assignments.length === 0) return { completedOk: 0, committed: 0 };
  const byProc = new Map<string, { completedOk: number; committed: number }>();
  assignments.forEach(a => {
    const procKey = (a.processStage || 'default').trim().toLowerCase() || 'default';
    const prev = byProc.get(procKey) || { completedOk: 0, committed: 0 };
    const ok = Number(a.actualCompletedQty || 0);
    const commit =
      a.status === 'Active'
        ? Math.max(Number(a.dailyTargetQty || 0), ok)
        : ok + Number(a.scrapQty || 0);
    byProc.set(procKey, {
      completedOk: prev.completedOk + ok,
      committed: prev.committed + commit
    });
  });

  let maxCompleted = 0;
  let maxCommitted = 0;
  byProc.forEach(v => {
    if (v.completedOk > maxCompleted) maxCompleted = v.completedOk;
    if (v.committed > maxCommitted) maxCommitted = v.committed;
  });
  return { completedOk: maxCompleted, committed: maxCommitted };
}

export function computeAssignmentBalance(
  masterJobCard: Partial<JobCard> | null | undefined,
  existingAssignments: PainterAssignment[],
  parts: JobCardOrderLineItem[],
  selectedPartCode?: string
): {
  totalOrder: number;
  completedOk: number;
  balancePending: number;
  masterBalancePending: number;
  isPartScoped: boolean;
  selectedPart?: JobCardOrderLineItem;
} {
  const jcNo = masterJobCard?.jobCardNo;
  const masterAssignments = jcNo
    ? existingAssignments.filter(a => a.masterJobCardNo === jcNo || a.masterJobCardId === jcNo)
    : [];
  const masterAgg = aggregatePhysicalAssignmentMetrics(masterAssignments);
  const masterCompleted = Math.max(masterJobCard?.goodQty || 0, masterAgg.completedOk);
  const masterCommitted = masterAgg.committed;
  const masterBalancePending = Math.max(0, (masterJobCard?.targetQty || 0) - Math.max(masterCompleted, masterCommitted));

  if (parts.length > 1 && selectedPartCode) {
    const normalized = selectedPartCode.trim().toLowerCase();
    const matchedPart =
      parts.find(p => p.partCode.trim().toLowerCase() === normalized) ||
      parts.find(p => p.partDescription.trim().toLowerCase() === normalized);

    if (matchedPart && matchedPart.targetQty > 0) {
      const targetDesc = matchedPart.partDescription.trim().toLowerCase();
      const targetCode = matchedPart.partCode.trim().toLowerCase();
      const baseTargetCode = targetCode.replace(/-\d{2}$/, '');
      const hasSharedBaseCode =
        parts.filter(p => p.partCode.trim().toLowerCase().replace(/-\d{2}$/, '') === baseTargetCode).length > 1;

      const partAssignments = masterAssignments.filter(a => {
        const aCode = (a.partCode || '').trim().toLowerCase();
        const aDesc = (a.partDescription || '').trim().toLowerCase();
        if (aDesc && targetDesc) {
          return aDesc === targetDesc;
        }
        if (hasSharedBaseCode) {
          return aCode === targetCode;
        }
        return aCode === targetCode || aDesc === targetDesc;
      });
      const partAgg = aggregatePhysicalAssignmentMetrics(partAssignments);
      const partCompleted = partAgg.completedOk;
      const partCommitted = partAgg.committed;
      const partPending = Math.max(0, matchedPart.targetQty - Math.max(partCompleted, partCommitted));
      return {
        totalOrder: matchedPart.targetQty,
        completedOk: partCompleted,
        balancePending: Math.min(partPending, masterBalancePending),
        masterBalancePending,
        isPartScoped: true,
        selectedPart: matchedPart
      };
    }
  }

  return {
    totalOrder: masterJobCard?.targetQty || 0,
    completedOk: masterCompleted,
    balancePending: masterBalancePending,
    masterBalancePending,
    isPartScoped: false,
    selectedPart: parts[0]
  };
}

export function normalizeComparableIsoDate(dateStr?: string): string {
  if (!dateStr) return '';
  const s = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(s)) {
    const [d, m, y] = s.split(/[-/]/);
    return `${y}-${m}-${d}`;
  }
  return '';
}

/**
 * Returns local calendar date in YYYY-MM-DD format (avoids UTC drift between 00:00–05:29 IST).
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Auto-expires past-date Active PainterAssignments that logged 0 output (actualCompletedQty === 0),
 * automatically freeing their allocated dailyTargetQty back into computeAssignmentBalance.
 */
export function expireStalePainterAssignments(
  assignments: PainterAssignment[],
  todayIso: string = getLocalIsoDate()
): { assignments: PainterAssignment[]; expiredCount: number } {
  let expiredCount = 0;
  const next = assignments.map(asg => {
    const normDate = normalizeComparableIsoDate(asg.assignmentDate);
    const isPastActive =
      asg.status === 'Active' &&
      Boolean(normDate) &&
      normDate < todayIso;

    if (!isPastActive) return asg;

    const doneQty = Number(asg.actualCompletedQty || 0);
    const scrapQty = Number(asg.scrapQty || 0);
    const targetQty = Number(asg.dailyTargetQty || 0);
    if (targetQty > 0 && doneQty + scrapQty >= targetQty) {
      expiredCount += 1;
      return {
        ...asg,
        status: 'Closed - Target Met' as AssignmentStatus,
        closedAt: asg.closedAt || 'Auto-Closed',
        closedBy: asg.closedBy || 'System (Target Met)'
      };
    }

    const unusedFreed = Math.max(0, targetQty - doneQty - scrapQty);
    expiredCount += 1;
    const expireNote = `Auto-expired: Shift date ${asg.assignmentDate} ended (${doneQty} OK logged; ${unusedFreed} Pcs freed back to Master JC)`;
    return {
      ...asg,
      status: 'Expired' as AssignmentStatus,
      expiredAt: todayIso,
      closedAt: 'Auto-Expired',
      closedBy: 'System (Daily EOD Expiry)',
      remarks: asg.remarks ? `${asg.remarks} | ${expireNote}` : expireNote
    };
  });
  return { assignments: next, expiredCount };
}

export function isLegacyDemoJobCard(j: Partial<JobCard> | null | undefined): boolean {
  if (!j) return false;
  return (
    j.customer === 'ROOP POLYMERS LTD' ||
    j.customer === 'Demo Party' ||
    j.woNo === 'WO-1042' ||
    j.wNo === 'WO-1042'
  );
}

export function extractJobCardSeq(jobCardNo?: string): number {
  const match = (jobCardNo || '').match(/JC-\d{4}-(\d+)/i);
  if (!match) return 0;
  const n = parseInt(match[1], 10);
  return isNaN(n) ? 0 : n;
}

export function getNextJobCardNo(
  jobCards: Array<Partial<JobCard>>,
  minCounter: number = 0,
  extraKnownJobCardNos: Array<string | undefined | null> = []
): string {
  const year = new Date().getFullYear();
  let storedCounter = 0;
  try {
    if (typeof window !== 'undefined') {
      storedCounter = Number(localStorage.getItem('pk_jobcard_seq_counter') || '0') || 0;
    }
  } catch {
    storedCounter = 0;
  }
  const maxFromCards = jobCards.reduce((max, jc) => Math.max(max, extractJobCardSeq(jc.jobCardNo)), 0);
  const maxFromExtras = extraKnownJobCardNos.reduce((max, no) => Math.max(max, extractJobCardSeq(no || undefined)), 0);
  const highestSeq = Math.max(maxFromCards, maxFromExtras, storedCounter, minCounter);
  return `JC-${year}-${String(highestSeq + 1).padStart(3, '0')}`;
}

// ============================================================================
// FINALISED VENDOR CATALOG & AUTO-LEARNED PARTY DIRECTORY (INWARD GUARDRAIL)
// ============================================================================

export type FinalisedPartyKind = 'CUSTOMER' | 'VENDOR';

export type FinalisedCatalogUnit = 'Litres' | 'Kg' | 'Drums' | 'Boxes' | 'Pcs' | 'Rolls' | 'Packets';

export interface FinalisedVendorMaterial {
  id: string;
  materialName: string;
  itemCode?: string;
  materialType: StockMaterialType;
  defaultUnit: FinalisedCatalogUnit;
}

export interface FinalisedVendor {
  id: string;
  vendorName: string;
  contactPerson?: string;
  phone?: string;
  gstNo?: string;
  plant?: PlantLocation | 'ALL';
  materials: FinalisedVendorMaterial[];
  updatedAt: string;
}

export interface FinalisedCustomer {
  id: string;
  customerName: string;
  contactPerson?: string;
  phone?: string;
  gstNo?: string;
  plant?: PlantLocation | 'ALL';
  materials: FinalisedVendorMaterial[];
  updatedAt: string;
}

export interface LearnedPartyMaterial {
  materialName: string;
  itemCode?: string;
  defaultUnit: 'Pcs' | 'Boxes' | 'Drums' | 'Litres' | 'Kg' | 'Rolls' | 'Packets';
  lastInwardDate?: string;
}

export interface LearnedPartyDirectoryEntry {
  id: string;
  partyName: string;
  plant?: PlantLocation;
  materials: LearnedPartyMaterial[];
  lastInwardDate?: string;
}

// ============================================================================
// FLOOR CUSTODY GATE: EOD LOCKED UNTIL STORE DISPATCH + PRODUCTION ACCEPTANCE
// ============================================================================

export type FloorCustodyStageLabel =
  | 'Accepted'
  | 'Pending Store Dispatch'
  | 'Pending Production Acceptance'
  | 'Discrepancy Flagged'
  | 'Expired Shift';

export interface FloorCustodyGateResult {
  allowed: boolean;
  stageLabel: FloorCustodyStageLabel;
  reason?: string;
  blockingMrn?: MaterialRequisitionNote;
}

/**
 * Returns true when an MRN has been dispatched by Store and accepted on the floor by Production.
 */
export function isMrnAcceptedByProduction(req: MaterialRequisitionNote | null | undefined): boolean {
  if (!req) return false;
  if (req.status === 'Received by Production') return true;
  if (req.status === 'Discrepancy Flagged' && Boolean(req.receivedBy)) return true;
  return false;
}

function evaluateMrnForGate(mrn: MaterialRequisitionNote): FloorCustodyGateResult {
  if (isMrnAcceptedByProduction(mrn)) {
    return { allowed: true, stageLabel: 'Accepted', blockingMrn: mrn };
  }
  if (mrn.status === 'Pending Store Issue' || mrn.status === 'DEMAND_RAISED_TO_STORE') {
    return {
      allowed: false,
      stageLabel: 'Pending Store Dispatch',
      blockingMrn: mrn,
      reason: `Store has not dispatched ${mrn.mrnNo} yet. EOD updates unlock after Store issues material and Production accepts floor custody.`
    };
  }
  if (mrn.status === 'Dispatched by Store' || mrn.status === 'Partially Issued') {
    return {
      allowed: false,
      stageLabel: 'Pending Production Acceptance',
      blockingMrn: mrn,
      reason: `${mrn.issuedSlipNo || mrn.mrnNo} is dispatched by Store — Production Team must accept floor custody before updating EOD output.`
    };
  }
  return {
    allowed: false,
    stageLabel: 'Discrepancy Flagged',
    blockingMrn: mrn,
    reason: `${mrn.mrnNo} has a discrepancy flagged. Resolve & accept floor custody before updating EOD output.`
  };
}

/**
 * Enforces that EOD production output cannot be updated until Store dispatches material
 * and Production accepts floor custody for the assignment/job card MRN.
 */
export function evaluateAssignmentFloorCustodyGate(
  asg: PainterAssignment | null | undefined,
  materialRequisitions: MaterialRequisitionNote[]
): FloorCustodyGateResult {
  if (!asg) {
    return {
      allowed: false,
      stageLabel: 'Pending Store Dispatch',
      reason: 'Select a painter assignment with accepted Store floor material before logging EOD output.'
    };
  }

  const normAsgDate = normalizeComparableIsoDate(asg.assignmentDate);
  const isTargetAlreadyMet =
    Number(asg.dailyTargetQty || 0) > 0 &&
    Number(asg.actualCompletedQty || 0) + Number(asg.scrapQty || 0) >= Number(asg.dailyTargetQty || 0);
  const isStaleExpired =
    asg.status === 'Expired' ||
    (asg.status === 'Active' &&
      Boolean(normAsgDate) &&
      normAsgDate < getLocalIsoDate() &&
      !isTargetAlreadyMet);
  if (isStaleExpired) {
    return {
      allowed: false,
      stageLabel: 'Expired Shift',
      reason: 'This painter job has Expired — EOD output cannot be updated on expired jobs.'
    };
  }

  const activeReqs = materialRequisitions.filter(r => r.status !== 'Cancelled');

  if (asg.storeDemandMrnNo) {
    const exactMrn = activeReqs.find(r => r.mrnNo === asg.storeDemandMrnNo);
    if (exactMrn) {
      return evaluateMrnForGate(exactMrn);
    }
  }

  const linkedMrns = activeReqs.filter(r =>
    (r.painterDemands || []).some(
      pd => pd.assignmentId === asg.id || (asg.assignmentId && pd.assignmentId === asg.assignmentId)
    )
  );
  if (linkedMrns.length > 0) {
    return evaluateMrnForGate(linkedMrns[0]);
  }

  const jcMrns = activeReqs.filter(r => r.jobCardNo === asg.masterJobCardNo);
  if (jcMrns.length > 0) {
    const acceptedJcMrn = jcMrns.find(isMrnAcceptedByProduction);
    if (acceptedJcMrn) {
      return { allowed: true, stageLabel: 'Accepted', blockingMrn: acceptedJcMrn };
    }
    return evaluateMrnForGate(jcMrns[0]);
  }

  // Legacy/seeded assignments that already recorded output before MRN tracking
  const hasPriorOutput =
    Number(asg.actualCompletedQty || 0) > 0 ||
    Number(asg.rejectReworkQty || 0) > 0 ||
    Number(asg.scrapQty || 0) > 0;
  if (asg.storeTransferStatus === 'Pending Store Transfer' || !hasPriorOutput) {
    return {
      allowed: false,
      stageLabel: 'Pending Store Dispatch',
      reason: 'Material must be dispatched by Store and accepted by Production before updating EOD output.'
    };
  }

  return { allowed: true, stageLabel: 'Accepted' };
}

export function getProcessStageOrderRank(stage?: string): number {
  const s = (stage || '').trim().toLowerCase();
  if (s.includes('primer')) return 1;
  if (s.includes('base')) return 2;
  if (s.includes('hydro')) return 3;
  if (s.includes('top') || s.includes('final') || s.includes('clear') || s.includes('lacquer')) return 4;
  return 99;
}

export interface ProcessSequenceGateResult {
  allowed: boolean;
  unlockedRemaining: number;
  prevStageName?: string;
  prevCompletedGood?: number;
  reason?: string;
}

export function evaluateAssignmentProcessSequenceGate(
  targetAsg: PainterAssignment | null | undefined,
  allAssignments: PainterAssignment[],
  resolveMetrics?: (a: PainterAssignment) => { completedGood: number; scrap: number }
): ProcessSequenceGateResult {
  if (!targetAsg) {
    return { allowed: false, unlockedRemaining: 0, reason: 'No painter assignment selected.' };
  }

  const getM = (a: PainterAssignment) =>
    resolveMetrics
      ? resolveMetrics(a)
      : { completedGood: Number(a.actualCompletedQty || 0), scrap: Number(a.scrapQty || 0) };

  const targetMetrics = getM(targetAsg);
  const targetOwnPending = Math.max(
    0,
    Number(targetAsg.dailyTargetQty || 0) - targetMetrics.completedGood - targetMetrics.scrap
  );
  const targetRank = getProcessStageOrderRank(targetAsg.processStage);
  if (targetRank <= 1 || targetRank >= 99) {
    return { allowed: true, unlockedRemaining: targetOwnPending };
  }

  const modelKeyOf = (a: PainterAssignment) =>
    `${(a.partCode || a.partDescription || '').trim().toLowerCase()}__${(a.colorShade || 'Standard').trim().toLowerCase()}`;
  const targetModelKey = modelKeyOf(targetAsg);
  const jcNo = (targetAsg.masterJobCardNo || targetAsg.masterJobCardId || '').trim();

  const jcPeers = allAssignments.filter(a => {
    if (a.status === 'Expired') return false;
    const aJc = (a.masterJobCardNo || a.masterJobCardId || '').trim();
    if (jcNo && aJc !== jcNo) return false;
    return modelKeyOf(a) === targetModelKey;
  });

  const batchId = (targetAsg.allocationBatchId || '').trim();
  const batchPeers = batchId ? jcPeers.filter(a => (a.allocationBatchId || '').trim() === batchId) : [];
  const batchHasPrior = batchPeers.some(a => getProcessStageOrderRank(a.processStage) < targetRank);
  const scopedPeers = batchHasPrior ? batchPeers : jcPeers;

  const priorRanks = scopedPeers
    .map(a => getProcessStageOrderRank(a.processStage))
    .filter(r => r < targetRank);

  if (priorRanks.length === 0) {
    return { allowed: true, unlockedRemaining: targetOwnPending };
  }

  const prevRank = Math.max(...priorRanks);
  const prevAsgs = scopedPeers.filter(a => getProcessStageOrderRank(a.processStage) === prevRank);
  const prevStageName = prevAsgs[0]?.processStage || 'Previous Process';
  const prevCompletedGood = prevAsgs.reduce((s, a) => s + getM(a).completedGood, 0);

  const sameRankAsgs = scopedPeers.filter(a => getProcessStageOrderRank(a.processStage) === targetRank);
  const currentStageProcessed = sameRankAsgs.reduce((s, a) => {
    const m = getM(a);
    return s + m.completedGood + m.scrap;
  }, 0);

  const availableFromPrev = Math.max(0, prevCompletedGood - currentStageProcessed);
  const unlockedRemaining = Math.max(0, Math.min(targetOwnPending, availableFromPrev));

  if (targetOwnPending > 0 && unlockedRemaining <= 0) {
    const reason =
      prevCompletedGood <= 0
        ? `${targetAsg.processStage || 'Next process'} locked hai — pahle ${prevStageName} ka EOD mark karein (abhi 0 OK in ${prevStageName}).`
        : `${prevStageName} me abhi sirf ${prevCompletedGood.toLocaleString('en-IN')} OK Pcs complete hain (${currentStageProcessed.toLocaleString('en-IN')} Pcs ${targetAsg.processStage} me already mark ho chuke hain). Aage ke liye pahle ${prevStageName} update karein.`;
    return {
      allowed: false,
      unlockedRemaining: 0,
      prevStageName,
      prevCompletedGood,
      reason
    };
  }

  return {
    allowed: true,
    unlockedRemaining,
    prevStageName,
    prevCompletedGood
  };
}
