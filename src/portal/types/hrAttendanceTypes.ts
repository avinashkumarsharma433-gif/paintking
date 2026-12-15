export type EmployeePayType = 'DAILY' | 'FIXED_MONTHLY';
export type EmployeePfMode = 'EPFO_CAP_15K' | 'UNCAPPED_12_PCT' | 'CUSTOM_FIXED';

export interface Employee {
  id: string; // e.g. "PK-EMP-0101"
  name: string;
  designation: string;
  department: 'Liquid Coating' | 'Hydrographics' | 'UV Digital' | 'Injection Moulding' | 'Quality Assurance' | 'Administration' | 'HR' | 'Maintenance';
  shift: 'General (09:00 - 18:00)' | 'Morning Shift A (06:00 - 14:30)' | 'Evening Shift B (14:00 - 22:30)' | 'Night Shift C (22:00 - 06:30)';
  phone: string;
  email: string;
  joinDate: string; // YYYY-MM-DD
  avatarUrl?: string;
  faceEnrolled: boolean;
  faceDescriptors?: number[][]; // 128-D or 512-D face embedding vectors (multiple angles)
  embeddingDimensions?: 128 | 512;
  wearsGlasses?: boolean;
  status: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';
  payType?: EmployeePayType; // 'DAILY' (Daily + OT) or 'FIXED_MONTHLY' (MonthlySalary / 26)
  dailyRate?: number; // Per-day standard salary in INR (e.g. 750, 1000)
  monthlySalary?: number; // Standard monthly base salary in INR (e.g. 22000)
  isOtEligible?: boolean; // Whether employee is eligible for Overtime (default true for DAILY, false for FIXED_MONTHLY)
  otMultiplier?: number; // e.g. 1.0, 1.5, 2.0 (default 1.0)
  otHourlyRate?: number; // Optional custom OT hourly rate; defaults to (dailyRate / dutyHours) * otMultiplier
  paidHolidays?: boolean;
  paidWeeklyOff?: boolean;
  pfEnabled?: boolean;
  pfMode?: EmployeePfMode;
  pfRatePct?: number; // default 12
  pfWageCap?: number; // default 15000 (EPFO statutory cap)
  pfFixedAmount?: number; // used when pfMode === 'CUSTOM_FIXED'
  uanNumber?: string;
  esicEnabled?: boolean;
  esicNumber?: string;
  ptAmount?: number; // Professional tax / monthly deduction
  bankAccountNo?: string;
  bankIfsc?: string;
  bankName?: string;
  upiId?: string;
  plant?: string; // 'Haridwar' | 'Mumbai' | 'Vapi' | 'Vasai'
  locationId?: string; // Optional assigned geofence location ID
  portalUserId?: string; // Linked Supabase pk_portal_users.id
}

export interface HrStaffProfileSummary {
  id: string;
  email: string;
  fullName: string;
  role: string;
  roleTitle: string;
  plant: string;
  isActive: boolean;
  avatarUrl?: string;
}

export interface DailyAttendanceSummary {
  date: string;
  dayName: string;
  inTime?: string;
  outTime?: string;
  status: AttendanceStatus;
  dayTag?: 'WORKED' | 'SUNDAY_WORKED' | 'HOLIDAY_WORKED' | 'WEEKLY_OFF' | 'HOLIDAY' | 'UNPAID_LEAVE' | 'ABSENT' | 'HALF_DAY';
  payableWeight?: number; // 1.0, 0.5, 0
  workHours: number; // e.g. 8.5
  otHours: number; // hours beyond standard duty hours
  earnedAmount: number; // calculated day earnings
}

export interface PayrollPolicy {
  standardDutyHours: number; // default 9.0 (synced with Register Shift Timing)
  fixedSalaryDivisorDays: number; // default 26
  paidLeaves: boolean; // default false (strict No-Work-No-Pay)
  paidHolidays: boolean; // default false
  paidWeeklyOff: boolean; // default false (Sundays unpaid unless punched IN)
  sundayWorkedMultiplier: number; // default 1.0
  defaultOtMultiplier: number; // default 1.0
  minOtMinutesThreshold: number; // default 0 (ignore trivial < X min OT if set)
  pfDefaultRatePct: number; // default 12
  pfDefaultWageCap: number; // default 15000
  esicRatePct: number; // default 0.75
  esicGrossCap: number; // default 21000
}

export type ExpenseCategory = 'Travel' | 'Fuel' | 'Toll & Parking' | 'Site Material' | 'Food/Lodging' | 'Other';
export type ExpenseClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID_IN_PAYROLL';

export interface HrExpenseClaim {
  id: string;
  employeeId: string;
  employeeName: string;
  plant?: string;
  expenseDate: string; // YYYY-MM-DD
  payrollMonth: string; // YYYY-MM
  category: ExpenseCategory;
  description: string;
  amount: number;
  receiptUrl?: string;
  status: ExpenseClaimStatus;
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  payrollRunId?: string;
  createdAt?: string;
}

export interface HrAdvanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  plant?: string;
  advanceDate: string; // YYYY-MM-DD
  payrollMonth?: string; // YYYY-MM first recovery month
  amount: number;
  monthlyDeduction: number;
  recoveredAmount: number;
  reason: string;
  status: 'ACTIVE' | 'CLOSED';
  approvedBy?: string;
  createdAt?: string;
}

export interface EmployeeMonthlyPayrollSummary {
  employee: Employee;
  month: string; // YYYY-MM
  payType: EmployeePayType;
  totalDaysInMonth: number;
  presentDays: number;
  halfDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  sundayWorkedDays: number;
  holidayWorkedDays: number;
  payableDays: number;
  dutyHoursPerDay: number;
  hourlyOtRate: number;
  totalWorkHours: number;
  totalOtHours: number;
  dailyRate: number;
  monthlySalaryBase: number;
  baseSalaryEarned: number;
  otEarnings: number;
  attendanceBonus: number;
  totalGrossPayable: number; // Base + OT + Bonus (PF-eligible gross)
  pfDeduction: number;
  employerPfShare: number;
  esicDeduction: number;
  ptDeduction: number;
  advanceDeduction: number;
  penaltyDeduction: number;
  totalDeductions: number;
  reimbursementsTotal: number;
  reimbursementItems: { id: string; category: string; description: string; amount: number; expenseDate: string }[];
  netPayable: number; // max(0, gross - deductions + reimbursements)
  dailyBreakdown: DailyAttendanceSummary[];
}

export interface HrPayrollRunLineItem {
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  payType: EmployeePayType;
  payableDays: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  sundayWorkedDays: number;
  holidayWorkedDays: number;
  totalOtHours: number;
  dailyRate: number;
  baseSalaryEarned: number;
  otEarnings: number;
  totalGrossPayable: number;
  pfDeduction: number;
  employerPfShare: number;
  esicDeduction: number;
  ptDeduction: number;
  advanceDeduction: number;
  totalDeductions: number;
  reimbursementsTotal: number;
  netPayable: number;
  bankAccountNo?: string;
  bankIfsc?: string;
  bankName?: string;
  upiId?: string;
}

export interface HrPayrollRun {
  id: string; // e.g. PR-2026-12-ALL
  month: string; // YYYY-MM
  plant: string;
  status: 'DRAFT' | 'FINALIZED' | 'PAID';
  policySnapshot: PayrollPolicy;
  lineItems: HrPayrollRunLineItem[];
  totalGrossPayout: number;
  totalDeductions: number;
  totalReimbursements: number;
  totalNetPayout: number;
  finalizedBy?: string;
  finalizedAt?: string;
  paymentReference?: string;
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT' | 'ON_LEAVE';

export interface LocationStamp {
  lat: number;
  lng: number;
  accuracy: number;
  distanceToHQ: number; // in meters
  isHQVerified: boolean;
  locationName: string;
}

export interface PunchEvidenceMetadata {
  snapshotDataUrl?: string;
  similarity: number;
  margin: number;
  livenessScore: number;
  modelVersion: string;
  deviceId: string;
  geofenceStamp?: LocationStamp;
  punchTimestamp: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string; // YYYY-MM-DD
  inTime?: string; // HH:mm:ss
  outTime?: string; // HH:mm:ss
  inLocation?: LocationStamp;
  outLocation?: LocationStamp;
  inEvidence?: PunchEvidenceMetadata;
  outEvidence?: PunchEvidenceMetadata;
  status: AttendanceStatus;
  shiftName: string;
  totalWorkMinutes?: number;
  plant?: string;
  isManualOverride?: boolean;
  overrideReason?: string;
  overrideBy?: string;
}

export interface BiometricAuditLog {
  id: string;
  timestamp: string;
  date: string;
  action: 'ENROLL' | 'DELETE' | 'MANUAL_OVERRIDE' | 'EXPORT' | 'IMPORT';
  employeeId: string;
  employeeName: string;
  actor: string;
  details: string;
}

export interface GeofenceTarget {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export interface TerminalConfig {
  activeLocationId: string;
  strictGeofence: boolean;
  bypassGeofenceForDev: boolean;
  minRecognitionConfidence: number; // 0.0 - 1.0 (e.g. 0.46)
  cooldownMinutes: number; // default 5 minutes
  selectedCameraId?: string;
  requiredConsecutiveFrames?: number; // multi-frame confirmation (default 3)
  minRecognitionMargin?: number; // margin over second-best (default 0.05)
  terminalMode?: 'AUTO' | 'FIXED_IN' | 'FIXED_OUT';
  minPunchGapMinutes?: number; // default 15 minutes minimum gap between IN and OUT
  maxShiftDurationHours?: number; // default 20 hours
  autoScheduleEnabled?: boolean; // auto-enable/disable camera between scheduled hours
  scheduleStartTime?: string; // 'HH:MM' 24h e.g. '08:00'
  scheduleEndTime?: string; // 'HH:MM' 24h e.g. '21:00'
  pureCameraKioskMode?: boolean; // hide HUD clutter in fullscreen so only live video + greeting show
}

export interface EnrollmentQualityDetails {
  passed: boolean;
  reasons: string[];
  qualityScore: number; // 0 - 100
  blurScore: number; // variance of Laplacian
  exposureScore: number; // 0 - 255 luminance
  eyeAspectRatio: number; // EAR
  boxCoveragePct: number; // % of frame
  detectedPose: 'NEUTRAL' | 'SMILE' | 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'TILT' | 'GLASSES_EXPRESSION' | 'UNKNOWN';
}

export interface UnknownAttemptLog {
  id: string;
  timestamp: string;
  date: string;
  thumbnailDataUrl: string;
  bestDistance: number;
  closestEmployeeName?: string;
  reason: string;
}

export interface RecognitionStageLatency {
  detectionMs: number;
  landmarksMs: number;
  embeddingMs: number;
  matchingMs: number;
  totalPipelineMs: number;
}

export interface PlantShiftDefinition {
  id: string; // e.g. "SHIFT_GEN"
  name: string; // e.g. "General Day Shift"
  code: string; // e.g. "GEN-01"
  startTime: string; // e.g. "09:00"
  endTime: string; // e.g. "18:00"
  graceMinutes: number; // e.g. 15 (punch after 09:15 marked LATE)
  halfDayThresholdHours: number; // e.g. 4.0
  isNightShift: boolean; // crosses midnight
  isActive: boolean;
}

export interface PlantHoliday {
  id: string;
  name: string; // e.g. "Diwali / Deepawali"
  date: string; // YYYY-MM-DD
  isOptional: boolean;
}

export interface TemporaryAttendanceLink {
  id: string;
  token: string;
  label: string;
  plant: string;
  createdBy: string;
  createdAt: string; // ISO timestamp
  expiresAt: string; // ISO timestamp
  durationLabel: string; // e.g. "5 Mins", "1 Day", "Custom"
  requireHeadOfficeGps: boolean;
  revoked?: boolean;
  punchCount?: number;
  lastPunchAt?: string;
}
