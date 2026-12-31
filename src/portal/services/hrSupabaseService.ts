import { supabase, fetchRemoteState, persistRemoteState } from '../lib/supabaseClient';
import { compressStaffAvatar, uploadDataUrlToCloudinary } from '../utils/imageCompression';
import { readHrCursorsSync, readVaultKey, updateHrCursorsSync, writeVaultKey } from '../utils/localSyncVault';
import { buildLocalPresentationAccount, isLocalPresentationSessionActive } from '../utils/localPresentationAuth';
import {
  AttendanceRecord,
  Employee,
  EmployeePayType,
  EmployeePfMode,
  ExpenseCategory,
  ExpenseClaimStatus,
  HrAdvanceRecord,
  HrExpenseClaim,
  HrPayrollRun,
  HrPayrollRunLineItem,
  HrStaffProfileSummary,
  LocationStamp,
  PayrollPolicy,
  PunchEvidenceMetadata,
  TemporaryAttendanceLink,
  TerminalConfig,
} from '../types/hrAttendanceTypes';

export type HrSyncMode = 'RELATIONAL' | 'CLOUD_STATE' | 'LOCAL';

const HR_EMP_LOCAL_KEY = 'pk_hr_employees';
const HR_ATT_LOCAL_KEY = 'pk_hr_attendance_records';
const HR_EMP_VAULT_KEY = 'pk_hr_employees_vault_v1';
const HR_ATT_VAULT_KEY = 'pk_hr_attendance_vault_v1';
const HR_EXPENSES_LOCAL_KEY = 'pk_hr_expenses';
const HR_ADVANCES_LOCAL_KEY = 'pk_hr_advances';
const HR_PAYROLL_RUNS_LOCAL_KEY = 'pk_hr_payroll_runs';

const EMP_LITE_COLUMNS =
  'id, name, role, designation, department, shift, phone, email, join_date, plant, avatar_url, face_enrolled, embedding_dimensions, wears_glasses, status, daily_rate, monthly_salary, is_ot_eligible, ot_multiplier, ot_hourly_rate, pay_type, paid_holidays, paid_weekly_off, pf_enabled, pf_mode, pf_rate_pct, pf_wage_cap, pf_fixed_amount, uan_number, esic_enabled, esic_number, pt_amount, bank_account_no, bank_ifsc, bank_name, upi_id, portal_user_id, is_active, updated_at';

const EMP_FULL_COLUMNS: string =
  'id, name, role, designation, department, shift, phone, email, join_date, plant, avatar_url, face_enrolled, embedding_dimensions, wears_glasses, status, daily_rate, monthly_salary, is_ot_eligible, ot_multiplier, ot_hourly_rate, pay_type, paid_holidays, paid_weekly_off, pf_enabled, pf_mode, pf_rate_pct, pf_wage_cap, pf_fixed_amount, uan_number, esic_enabled, esic_number, pt_amount, bank_account_no, bank_ifsc, bank_name, upi_id, portal_user_id, is_active, updated_at, face_descriptors';

const EMP_LEGACY_LITE_COLUMNS =
  'id, name, role, designation, department, shift, phone, email, join_date, plant, avatar_url, face_enrolled, embedding_dimensions, wears_glasses, status, daily_rate, monthly_salary, is_ot_eligible, ot_hourly_rate, portal_user_id, is_active';

const EMP_LEGACY_FULL_COLUMNS: string =
  'id, name, role, designation, department, shift, phone, email, join_date, plant, avatar_url, face_enrolled, embedding_dimensions, wears_glasses, status, daily_rate, monthly_salary, is_ot_eligible, ot_hourly_rate, portal_user_id, is_active, face_descriptors';

const ATT_LITE_COLUMNS =
  'id, employee_id, employee_name, department, punch_date, in_time, out_time, status, shift_name, total_work_minutes, plant, in_location, out_location, is_manual_override, override_reason, override_by';

let inMemoryEmployeesCache: {
  employees: Employee[];
  hasDescriptors: boolean;
  fetchedAt: number;
  mode: HrSyncMode;
  needsSqlMigration: boolean;
} | null = null;
let inFlightEmpPromise: Promise<{ employees: Employee[]; mode: HrSyncMode; needsSqlMigration: boolean }> | null = null;
let inFlightEmpIncludesDesc = false;

let inMemoryAttendanceCache: {
  records: AttendanceRecord[];
  fetchedAt: number;
  mode: HrSyncMode;
  needsSqlMigration: boolean;
} | null = null;
let inFlightAttPromise: Promise<{ records: AttendanceRecord[]; mode: HrSyncMode; needsSqlMigration: boolean }> | null = null;

function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  return d.toISOString().slice(0, 10);
}

function isSchemaMissingError(message?: string, code?: string): boolean {
  if (!message && !code) return false;
  const msg = (message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('column') ||
    msg.includes('relation') ||
    msg.includes('schema cache')
  );
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or private mode
  }
}

export function getCachedHrEmployees(): Employee[] {
  return readLocalJson<Employee[]>(HR_EMP_LOCAL_KEY, []).filter(e => Boolean(e && e.id && e.name));
}

export function isHrHelperDesignation(designation?: string | null): boolean {
  const clean = (designation || '').trim();
  return /\bhelpers?\b/i.test(clean);
}

export function isHrPainterDesignation(designation?: string | null): boolean {
  const clean = (designation || '').trim();
  return /\bpainters?\b/i.test(clean) && !isHrHelperDesignation(clean);
}

function mapRowToEmployee(row: Record<string, unknown>): Employee {
  const rawShift = String(row.shift || 'General (09:00 - 18:00)');
  const validShifts: Employee['shift'][] = [
    'General (09:00 - 18:00)',
    'Morning Shift A (06:00 - 14:30)',
    'Evening Shift B (14:00 - 22:30)',
    'Night Shift C (22:00 - 06:30)',
  ];
  const shift = validShifts.includes(rawShift as Employee['shift'])
    ? (rawShift as Employee['shift'])
    : 'General (09:00 - 18:00)';

  const rawDept = String(row.department || 'Liquid Coating');
  const validDepts: Employee['department'][] = [
    'Liquid Coating',
    'Hydrographics',
    'UV Digital',
    'Injection Moulding',
    'Quality Assurance',
    'Administration',
    'HR',
    'Maintenance',
  ];
  const department = validDepts.includes(rawDept as Employee['department'])
    ? (rawDept as Employee['department'])
    : 'Liquid Coating';

  const rawStatus = String(row.status || (row.is_active === false ? 'INACTIVE' : 'ACTIVE'));
  const status: Employee['status'] =
    rawStatus === 'ON_LEAVE' || rawStatus === 'INACTIVE' ? rawStatus : 'ACTIVE';

  const plant = typeof row.plant === 'string' && row.plant.trim() ? row.plant : 'Haridwar';

  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    designation: String(row.designation || row.role || 'Production Operator'),
    department,
    shift,
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    joinDate: String(row.join_date || ''),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : undefined,
    faceEnrolled: Boolean(row.face_enrolled || (Array.isArray(row.face_descriptors) && row.face_descriptors.length > 0)),
    faceDescriptors: Array.isArray(row.face_descriptors) ? (row.face_descriptors as number[][]) : undefined,
    embeddingDimensions: row.embedding_dimensions === 512 ? 512 : 128,
    wearsGlasses: Boolean(row.wears_glasses),
    status,
    dailyRate: row.daily_rate !== null && row.daily_rate !== undefined ? Number(row.daily_rate) : 750,
    monthlySalary: row.monthly_salary !== null && row.monthly_salary !== undefined ? Number(row.monthly_salary) : undefined,
    isOtEligible: row.is_ot_eligible !== false,
    otMultiplier: row.ot_multiplier !== null && row.ot_multiplier !== undefined ? Number(row.ot_multiplier) : 1.0,
    otHourlyRate: row.ot_hourly_rate !== null && row.ot_hourly_rate !== undefined ? Number(row.ot_hourly_rate) : undefined,
    payType: (row.pay_type === 'FIXED_MONTHLY' ? 'FIXED_MONTHLY' : 'DAILY') as EmployeePayType,
    paidHolidays: Boolean(row.paid_holidays),
    paidWeeklyOff: Boolean(row.paid_weekly_off),
    pfEnabled: Boolean(row.pf_enabled),
    pfMode: (row.pf_mode === 'UNCAPPED_12_PCT' || row.pf_mode === 'CUSTOM_FIXED' ? row.pf_mode : 'EPFO_CAP_15K') as EmployeePfMode,
    pfRatePct: row.pf_rate_pct !== null && row.pf_rate_pct !== undefined ? Number(row.pf_rate_pct) : 12,
    pfWageCap: row.pf_wage_cap !== null && row.pf_wage_cap !== undefined ? Number(row.pf_wage_cap) : 15000,
    pfFixedAmount: row.pf_fixed_amount !== null && row.pf_fixed_amount !== undefined ? Number(row.pf_fixed_amount) : undefined,
    uanNumber: typeof row.uan_number === 'string' ? row.uan_number : undefined,
    esicEnabled: Boolean(row.esic_enabled),
    esicNumber: typeof row.esic_number === 'string' ? row.esic_number : undefined,
    ptAmount: row.pt_amount !== null && row.pt_amount !== undefined ? Number(row.pt_amount) : 0,
    bankAccountNo: typeof row.bank_account_no === 'string' ? row.bank_account_no : undefined,
    bankIfsc: typeof row.bank_ifsc === 'string' ? row.bank_ifsc : undefined,
    bankName: typeof row.bank_name === 'string' ? row.bank_name : undefined,
    upiId: typeof row.upi_id === 'string' ? row.upi_id : undefined,
    plant,
    locationId: plant.toLowerCase().includes('mumbai')
      ? 'mumbai-hq'
      : plant.toLowerCase().includes('vapi')
        ? 'vapi-unit'
        : plant.toLowerCase().includes('vasai')
          ? 'vasai-unit'
          : 'haridwar-unit',
    portalUserId: typeof row.portal_user_id === 'string' ? row.portal_user_id : undefined,
  };
}

function mapEmployeeToLegacyRow(emp: Employee): Record<string, unknown> {
  return {
    id: emp.id,
    name: emp.name,
    role: emp.designation || 'Production Operator',
    designation: emp.designation || 'Production Operator',
    department: emp.department,
    shift: emp.shift,
    phone: emp.phone || '',
    email: emp.email || '',
    join_date: emp.joinDate || '',
    plant: emp.plant || 'Haridwar',
    avatar_url: emp.avatarUrl && !emp.avatarUrl.startsWith('data:image/') ? emp.avatarUrl : null,
    face_enrolled: Boolean(emp.faceEnrolled),
    face_descriptors: emp.faceDescriptors || null,
    embedding_dimensions: emp.embeddingDimensions || 128,
    wears_glasses: Boolean(emp.wearsGlasses),
    status: emp.status || 'ACTIVE',
    is_active: emp.status !== 'INACTIVE',
    daily_rate: emp.dailyRate ?? 750,
    monthly_salary: emp.monthlySalary ?? null,
    is_ot_eligible: emp.isOtEligible !== false,
    ot_hourly_rate: emp.otHourlyRate ?? null,
    portal_user_id: emp.portalUserId || null,
    updated_at: new Date().toISOString(),
  };
}

function mapEmployeeToRow(emp: Employee): Record<string, unknown> {
  return {
    ...mapEmployeeToLegacyRow(emp),
    ot_multiplier: emp.otMultiplier ?? 1.0,
    pay_type: emp.payType || 'DAILY',
    paid_holidays: Boolean(emp.paidHolidays),
    paid_weekly_off: Boolean(emp.paidWeeklyOff),
    pf_enabled: Boolean(emp.pfEnabled),
    pf_mode: emp.pfMode || 'EPFO_CAP_15K',
    pf_rate_pct: emp.pfRatePct ?? 12,
    pf_wage_cap: emp.pfWageCap ?? 15000,
    pf_fixed_amount: emp.pfFixedAmount ?? null,
    uan_number: emp.uanNumber || null,
    esic_enabled: Boolean(emp.esicEnabled),
    esic_number: emp.esicNumber || null,
    pt_amount: emp.ptAmount ?? 0,
    bank_account_no: emp.bankAccountNo || null,
    bank_ifsc: emp.bankIfsc || null,
    bank_name: emp.bankName || null,
    upi_id: emp.upiId || null,
  };
}

function mapRowToAttendance(row: Record<string, unknown>): AttendanceRecord {
  const rawStatus = String(row.status || 'PRESENT');
  const validStatuses: AttendanceRecord['status'][] = [
    'PRESENT',
    'LATE',
    'HALF_DAY',
    'ABSENT',
    'ON_LEAVE',
  ];
  const status: AttendanceRecord['status'] = validStatuses.includes(rawStatus as AttendanceRecord['status'])
    ? (rawStatus as AttendanceRecord['status'])
    : 'PRESENT';

  return {
    id: String(row.id || ''),
    employeeId: String(row.employee_id || ''),
    employeeName: String(row.employee_name || 'Staff'),
    department: String(row.department || 'Operations'),
    date: String(row.punch_date || '').slice(0, 10),
    inTime: typeof row.in_time === 'string' ? row.in_time : undefined,
    outTime: typeof row.out_time === 'string' ? row.out_time : undefined,
    inLocation: (row.in_location as AttendanceRecord['inLocation']) || undefined,
    outLocation: (row.out_location as AttendanceRecord['outLocation']) || undefined,
    inEvidence: (row.in_evidence as AttendanceRecord['inEvidence']) || undefined,
    outEvidence: (row.out_evidence as AttendanceRecord['outEvidence']) || undefined,
    status,
    shiftName: String(row.shift_name || 'General (09:00 - 18:00)'),
    totalWorkMinutes: row.total_work_minutes !== null && row.total_work_minutes !== undefined ? Number(row.total_work_minutes) : 0,
    plant: typeof row.plant === 'string' ? row.plant : undefined,
    isManualOverride: Boolean(row.is_manual_override),
    overrideReason: typeof row.override_reason === 'string' ? row.override_reason : undefined,
    overrideBy: typeof row.override_by === 'string' ? row.override_by : undefined,
  };
}

function sanitizeEvidenceForDb(ev?: PunchEvidenceMetadata): PunchEvidenceMetadata | null {
  if (!ev) return null;
  if (ev.snapshotDataUrl && ev.snapshotDataUrl.startsWith('data:image/')) {
    const { snapshotDataUrl: _omitBase64, ...rest } = ev;
    return rest;
  }
  return ev;
}

function mapAttendanceToRow(rec: AttendanceRecord): Record<string, unknown> {
  const safeInEv = sanitizeEvidenceForDb(rec.inEvidence);
  const safeOutEv = sanitizeEvidenceForDb(rec.outEvidence);
  const snapCandidate = safeInEv?.snapshotDataUrl || safeOutEv?.snapshotDataUrl || null;
  const safeSnapUrl =
    snapCandidate && !snapCandidate.startsWith('data:image/') ? snapCandidate : null;

  return {
    id: rec.id,
    employee_id: rec.employeeId,
    employee_name: rec.employeeName,
    department: rec.department || 'Operations',
    punch_date: rec.date,
    type: rec.outTime ? 'OUT' : 'IN',
    in_time: rec.inTime || null,
    out_time: rec.outTime || null,
    status: rec.status || 'PRESENT',
    shift_name: rec.shiftName || 'General (09:00 - 18:00)',
    total_work_minutes: rec.totalWorkMinutes ?? 0,
    in_location: rec.inLocation || null,
    out_location: rec.outLocation || null,
    in_evidence: safeInEv,
    out_evidence: safeOutEv,
    is_manual_override: Boolean(rec.isManualOverride),
    override_reason: rec.overrideReason || null,
    override_by: rec.overrideBy || null,
    confidence: rec.inEvidence?.similarity ? Number((rec.inEvidence.similarity * 100).toFixed(2)) : null,
    plant: rec.plant || rec.inLocation?.locationName || 'Haridwar',
    snapshot_url: safeSnapUrl,
  };
}

export async function loadHrEmployeesFromSupabase(options?: {
  includeDescriptors?: boolean;
  forceRefresh?: boolean;
}): Promise<{
  employees: Employee[];
  mode: HrSyncMode;
  needsSqlMigration: boolean;
}> {
  const includeDescriptors = Boolean(options?.includeDescriptors);
  const forceRefresh = Boolean(options?.forceRefresh);

  if (
    !forceRefresh &&
    inMemoryEmployeesCache &&
    Date.now() - inMemoryEmployeesCache.fetchedAt < 30000 &&
    (!includeDescriptors || inMemoryEmployeesCache.hasDescriptors)
  ) {
    return {
      employees: inMemoryEmployeesCache.employees,
      mode: inMemoryEmployeesCache.mode,
      needsSqlMigration: inMemoryEmployeesCache.needsSqlMigration,
    };
  }

  if (inFlightEmpPromise && (!includeDescriptors || inFlightEmpIncludesDesc) && !forceRefresh) {
    return inFlightEmpPromise;
  }

  const run = (async (): Promise<{
    employees: Employee[];
    mode: HrSyncMode;
    needsSqlMigration: boolean;
  }> => {
    const vaultCached = (await readVaultKey<Employee[]>(HR_EMP_VAULT_KEY)) || [];
    const localCache = (
      vaultCached.length > 0 ? vaultCached : readLocalJson<Employee[]>(HR_EMP_LOCAL_KEY, [])
    ).filter(e => Boolean(e && e.id && e.name));

    if (isLocalPresentationSessionActive()) {
      inMemoryEmployeesCache = {
        employees: localCache,
        hasDescriptors: true,
        fetchedAt: Date.now(),
        mode: 'LOCAL',
        needsSqlMigration: false,
      };
      return { employees: localCache, mode: 'LOCAL', needsSqlMigration: false };
    }

    try {
      const cachedById = new Map<string, Employee>(localCache.map(e => [e.id, e]));
      const cursors = readHrCursorsSync();

      // Incremental ID + updated_at diff when cache already exists on this phone/PC
      if (!forceRefresh && localCache.length > 0 && cursors.employeesUpdatedAt) {
        const metaRes = await supabase.from('pk_employees').select('id, updated_at');
        if (!metaRes.error && Array.isArray(metaRes.data)) {
          const serverIds = new Set<string>();
          const staleIds: string[] = [];
          let latestUpdatedAt = cursors.employeesUpdatedAt || '';

          for (const rawRow of metaRes.data) {
            const id = String((rawRow as { id?: unknown }).id || '');
            if (!id) continue;
            serverIds.add(id);
            const rowUpdated = typeof (rawRow as { updated_at?: unknown }).updated_at === 'string'
              ? String((rawRow as { updated_at: string }).updated_at)
              : '';
            if (rowUpdated && rowUpdated > latestUpdatedAt) {
              latestUpdatedAt = rowUpdated;
            }
            const existing = cachedById.get(id);
            const needsDescFetch =
              includeDescriptors &&
              existing?.faceEnrolled &&
              (!existing.faceDescriptors || existing.faceDescriptors.length === 0);
            if (!existing || needsDescFetch || (rowUpdated && (!cursors.employeesUpdatedAt || rowUpdated > cursors.employeesUpdatedAt))) {
              staleIds.push(id);
            }
          }

          let nextList = localCache.filter(e => serverIds.has(e.id));
          const hadDeletes = nextList.length !== localCache.length;

          if (staleIds.length === 0 && !hadDeletes) {
            const hasDesc = nextList.every(
              e => !e.faceEnrolled || (Array.isArray(e.faceDescriptors) && e.faceDescriptors.length > 0)
            );
            inMemoryEmployeesCache = {
              employees: nextList,
              hasDescriptors: includeDescriptors || hasDesc,
              fetchedAt: Date.now(),
              mode: 'RELATIONAL',
              needsSqlMigration: false,
            };
            return { employees: nextList, mode: 'RELATIONAL', needsSqlMigration: false };
          }

          if (staleIds.length > 0) {
            const deltaCols: string = includeDescriptors ? EMP_FULL_COLUMNS : EMP_LITE_COLUMNS;
            const deltaRes = await supabase
              .from('pk_employees')
              .select(deltaCols)
              .in('id', staleIds);

            if (!deltaRes.error && Array.isArray(deltaRes.data)) {
              const deltaMapped = (deltaRes.data as unknown as Record<string, unknown>[]).map(r => mapRowToEmployee(r));
              const deltaMap = new Map(deltaMapped.map(e => [e.id, e]));
              nextList = Array.from(serverIds).map(id => {
                const updated = deltaMap.get(id);
                const prev = cachedById.get(id);
                if (updated) {
                  // Preserve cached descriptors when fetching lite updates
                  if (!includeDescriptors && !updated.faceDescriptors && prev?.faceDescriptors) {
                    return { ...updated, faceDescriptors: prev.faceDescriptors };
                  }
                  return updated;
                }
                return prev!;
              }).filter(Boolean);
            }
          }

          if (latestUpdatedAt) {
            updateHrCursorsSync({
              employeesUpdatedAt: latestUpdatedAt,
              ...(includeDescriptors ? { descriptorsUpdatedAt: latestUpdatedAt } : {}),
            });
          }
          void writeVaultKey(HR_EMP_VAULT_KEY, nextList);
          writeLocalJson(
            HR_EMP_LOCAL_KEY,
            nextList.map(({ faceDescriptors: _omit, ...lite }) => lite)
          );
          inMemoryEmployeesCache = {
            employees: nextList,
            hasDescriptors: includeDescriptors,
            fetchedAt: Date.now(),
            mode: 'RELATIONAL',
            needsSqlMigration: false,
          };
          return { employees: nextList, mode: 'RELATIONAL', needsSqlMigration: false };
        }
      }

      const empCols: string = includeDescriptors ? EMP_FULL_COLUMNS : EMP_LITE_COLUMNS;
      let { data, error } = await supabase
        .from('pk_employees')
        .select(empCols)
        .order('created_at', { ascending: false });

      let schemaMissing = false;
      if (error && isSchemaMissingError(error.message, error.code)) {
        schemaMissing = true;
        const legacyCols: string = includeDescriptors ? EMP_LEGACY_FULL_COLUMNS : EMP_LEGACY_LITE_COLUMNS;
        const legacy = await supabase
          .from('pk_employees')
          .select(legacyCols)
          .order('created_at', { ascending: false });
        data = legacy.data as typeof data;
        error = legacy.error;
      }

      if (error) {
        const errSchemaMissing = schemaMissing || isSchemaMissingError(error.message, error.code);
        const cloudFallback = await fetchRemoteState<Employee[] | null>(HR_EMP_LOCAL_KEY, null);
        if (Array.isArray(cloudFallback)) {
          void writeVaultKey(HR_EMP_VAULT_KEY, cloudFallback);
          writeLocalJson(HR_EMP_LOCAL_KEY, cloudFallback);
          return { employees: cloudFallback, mode: 'CLOUD_STATE', needsSqlMigration: errSchemaMissing };
        }
        return { employees: localCache, mode: 'LOCAL', needsSqlMigration: errSchemaMissing };
      }

      const rows = Array.isArray(data) ? (data as unknown as Record<string, unknown>[]) : [];
      if (rows.length > 0) {
        let maxUpdatedAt = '';
        let mapped = rows.map(rec => {
          if (typeof rec.updated_at === 'string' && rec.updated_at > maxUpdatedAt) {
            maxUpdatedAt = rec.updated_at;
          }
          const emp = mapRowToEmployee(rec);
          const prev = cachedById.get(emp.id);
          if (!includeDescriptors && !emp.faceDescriptors && prev?.faceDescriptors) {
            return { ...emp, faceDescriptors: prev.faceDescriptors };
          }
          return emp;
        });
        if (schemaMissing) {
          const cloudFallback = await fetchRemoteState<Employee[] | null>(HR_EMP_LOCAL_KEY, null);
          if (Array.isArray(cloudFallback) && cloudFallback.length > 0) {
            const existingIds = new Set(mapped.map(e => e.id));
            const missingFromTable = cloudFallback.filter(e => e && e.id && e.name && !existingIds.has(e.id));
            if (missingFromTable.length > 0) {
              mapped = [...missingFromTable, ...mapped];
              void supabase
                .from('pk_employees')
                .upsert(missingFromTable.map(mapEmployeeToLegacyRow), { onConflict: 'id' });
            }
          }
        }
        updateHrCursorsSync({
          employeesUpdatedAt: maxUpdatedAt || new Date().toISOString(),
          ...(includeDescriptors ? { descriptorsUpdatedAt: maxUpdatedAt || new Date().toISOString() } : {}),
        });
        void writeVaultKey(HR_EMP_VAULT_KEY, mapped);
        writeLocalJson(
          HR_EMP_LOCAL_KEY,
          mapped.map(({ faceDescriptors: _omit, ...lite }) => lite)
        );
        inMemoryEmployeesCache = {
          employees: mapped,
          hasDescriptors: includeDescriptors,
          fetchedAt: Date.now(),
          mode: 'RELATIONAL',
          needsSqlMigration: schemaMissing,
        };
        return { employees: mapped, mode: 'RELATIONAL', needsSqlMigration: schemaMissing };
      }

      const legacyCloud = await fetchRemoteState<Employee[] | null>(HR_EMP_LOCAL_KEY, null);
      const seedSource = Array.isArray(legacyCloud) && legacyCloud.length > 0 ? legacyCloud : localCache;
      if (seedSource.length > 0) {
        await supabase
          .from('pk_employees')
          .upsert(seedSource.map(schemaMissing ? mapEmployeeToLegacyRow : mapEmployeeToRow), { onConflict: 'id' });
        void writeVaultKey(HR_EMP_VAULT_KEY, seedSource);
        return { employees: seedSource, mode: 'RELATIONAL', needsSqlMigration: schemaMissing };
      }

      return { employees: [], mode: 'RELATIONAL', needsSqlMigration: schemaMissing };
    } catch {
      return { employees: localCache, mode: 'LOCAL', needsSqlMigration: false };
    } finally {
      inFlightEmpPromise = null;
      inFlightEmpIncludesDesc = false;
    }
  })();

  inFlightEmpPromise = run;
  inFlightEmpIncludesDesc = includeDescriptors;
  return run;
}

export async function saveHrEmployeeToSupabase(
  emp: Employee,
  allEmployeesSnapshot: Employee[]
): Promise<{ mode: HrSyncMode; error?: string }> {
  void writeVaultKey(HR_EMP_VAULT_KEY, allEmployeesSnapshot);
  writeLocalJson(
    HR_EMP_LOCAL_KEY,
    allEmployeesSnapshot.map(({ faceDescriptors: _omit, ...lite }) => lite)
  );
  inMemoryEmployeesCache = {
    employees: allEmployeesSnapshot,
    hasDescriptors: Boolean(inMemoryEmployeesCache?.hasDescriptors || emp.faceDescriptors?.length),
    fetchedAt: Date.now(),
    mode: isLocalPresentationSessionActive() ? 'LOCAL' : 'RELATIONAL',
    needsSqlMigration: false,
  };
  if (isLocalPresentationSessionActive()) {
    return { mode: 'LOCAL' };
  }
  try {
    let { error } = await supabase
      .from('pk_employees')
      .upsert(mapEmployeeToRow(emp), { onConflict: 'id' });

    if (error && isSchemaMissingError(error.message, error.code)) {
      const legacyRes = await supabase
        .from('pk_employees')
        .upsert(mapEmployeeToLegacyRow(emp), { onConflict: 'id' });
      error = legacyRes.error;
    }

    if (error) {
      const res = await persistRemoteState(HR_EMP_LOCAL_KEY, allEmployeesSnapshot, 'HR Suite');
      return { mode: res.ok ? 'CLOUD_STATE' : 'LOCAL', error: error.message };
    }

    updateHrCursorsSync({ employeesUpdatedAt: new Date().toISOString() });
    return { mode: 'RELATIONAL' };
  } catch (err) {
    return { mode: 'LOCAL', error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function deleteHrEmployeeFromSupabase(
  empId: string,
  remainingEmployees: Employee[],
  remainingAttendance: AttendanceRecord[]
): Promise<{ mode: HrSyncMode }> {
  void writeVaultKey(HR_EMP_VAULT_KEY, remainingEmployees);
  void writeVaultKey(HR_ATT_VAULT_KEY, remainingAttendance);
  writeLocalJson(
    HR_EMP_LOCAL_KEY,
    remainingEmployees.map(({ faceDescriptors: _omit, ...lite }) => lite)
  );
  writeLocalJson(HR_ATT_LOCAL_KEY, remainingAttendance);
  inMemoryEmployeesCache = null;
  inMemoryAttendanceCache = null;
  if (isLocalPresentationSessionActive()) {
    return { mode: 'LOCAL' };
  }
  try {
    await supabase.from('pk_attendance_logs').delete().eq('employee_id', empId);
    const { error } = await supabase.from('pk_employees').delete().eq('id', empId);
    if (error) {
      return { mode: isSchemaMissingError(error.message, error.code) ? 'CLOUD_STATE' : 'LOCAL' };
    }
    return { mode: 'RELATIONAL' };
  } catch {
    return { mode: 'LOCAL' };
  }
}

export async function loadAttendanceEvidenceById(attendanceId: string): Promise<{
  inEvidence?: AttendanceRecord['inEvidence'];
  outEvidence?: AttendanceRecord['outEvidence'];
} | null> {
  if (isLocalPresentationSessionActive()) {
    const vaultCached = (await readVaultKey<AttendanceRecord[]>(HR_ATT_VAULT_KEY)) || [];
    const hit = vaultCached.find(r => r.id === attendanceId);
    return hit ? { inEvidence: hit.inEvidence, outEvidence: hit.outEvidence } : null;
  }
  try {
    const { data, error } = await supabase
      .from('pk_attendance_logs')
      .select('in_evidence, out_evidence, snapshot_url')
      .eq('id', attendanceId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as Record<string, unknown>;
    const inEv = (row.in_evidence as AttendanceRecord['inEvidence']) || undefined;
    const outEv = (row.out_evidence as AttendanceRecord['outEvidence']) || undefined;
    if (!inEv?.snapshotDataUrl && typeof row.snapshot_url === 'string' && row.snapshot_url) {
      return {
        inEvidence: {
          similarity: 1,
          margin: 0,
          livenessScore: 1,
          modelVersion: 'kiosk',
          deviceId: 'terminal',
          punchTimestamp: '',
          ...(inEv || {}),
          snapshotDataUrl: row.snapshot_url,
        },
        outEvidence: outEv,
      };
    }
    return { inEvidence: inEv, outEvidence: outEv };
  } catch {
    return null;
  }
}

export async function loadHrAttendanceFromSupabase(options?: {
  forceRefresh?: boolean;
}): Promise<{
  records: AttendanceRecord[];
  mode: HrSyncMode;
  needsSqlMigration: boolean;
}> {
  const forceRefresh = Boolean(options?.forceRefresh);
  if (
    !forceRefresh &&
    inMemoryAttendanceCache &&
    Date.now() - inMemoryAttendanceCache.fetchedAt < 20000
  ) {
    return {
      records: inMemoryAttendanceCache.records,
      mode: inMemoryAttendanceCache.mode,
      needsSqlMigration: inMemoryAttendanceCache.needsSqlMigration,
    };
  }
  if (inFlightAttPromise && !forceRefresh) {
    return inFlightAttPromise;
  }

  const run = (async (): Promise<{
    records: AttendanceRecord[];
    mode: HrSyncMode;
    needsSqlMigration: boolean;
  }> => {
    const vaultCached = (await readVaultKey<AttendanceRecord[]>(HR_ATT_VAULT_KEY)) || [];
    const localCache = (
      vaultCached.length > 0 ? vaultCached : readLocalJson<AttendanceRecord[]>(HR_ATT_LOCAL_KEY, [])
    ).filter(r => Boolean(r && r.id && r.employeeId));

    if (isLocalPresentationSessionActive()) {
      inMemoryAttendanceCache = {
        records: localCache,
        fetchedAt: Date.now(),
        mode: 'LOCAL',
        needsSqlMigration: false,
      };
      return { records: localCache, mode: 'LOCAL', needsSqlMigration: false };
    }

    try {
      const cursors = readHrCursorsSync();
      // Incremental window sync when Vault already holds past attendance: only fetch recent +/- 3 days for edits/punches
      if (!forceRefresh && localCache.length > 0 && cursors.attendanceLastSyncAt) {
        const latestDate = localCache.reduce(
          (maxD, r) => (r.date && r.date > maxD ? r.date : maxD),
          new Date().toISOString().slice(0, 10)
        );
        const cutoffDate = shiftIsoDateDays(latestDate, -3);
        const deltaRes = await supabase
          .from('pk_attendance_logs')
          .select(ATT_LITE_COLUMNS)
          .gte('punch_date', cutoffDate)
          .order('created_at', { ascending: false })
          .limit(400);

        if (!deltaRes.error && Array.isArray(deltaRes.data)) {
          const prevMap = new Map<string, AttendanceRecord>(localCache.map(r => [r.id, r]));
          const deltaMapped = deltaRes.data.map(r => {
            const mapped = mapRowToAttendance(r as Record<string, unknown>);
            const old = prevMap.get(mapped.id);
            return {
              ...mapped,
              inEvidence: mapped.inEvidence || old?.inEvidence,
              outEvidence: mapped.outEvidence || old?.outEvidence,
            };
          });
          const mergedMap = new Map<string, AttendanceRecord>(localCache.map(r => [r.id, r]));
          for (const rec of deltaMapped) {
            mergedMap.set(rec.id, rec);
          }
          const merged = Array.from(mergedMap.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          updateHrCursorsSync({ attendanceLastSyncAt: new Date().toISOString() });
          void writeVaultKey(HR_ATT_VAULT_KEY, merged);
          writeLocalJson(HR_ATT_LOCAL_KEY, merged.slice(0, 500));
          inMemoryAttendanceCache = {
            records: merged,
            fetchedAt: Date.now(),
            mode: 'RELATIONAL',
            needsSqlMigration: false,
          };
          return { records: merged, mode: 'RELATIONAL', needsSqlMigration: false };
        }
      }

      const { data, error } = await supabase
        .from('pk_attendance_logs')
        .select(ATT_LITE_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(2000);

      if (error) {
        const schemaMissing = isSchemaMissingError(error.message, error.code);
        const cloudFallback = await fetchRemoteState<AttendanceRecord[] | null>(HR_ATT_LOCAL_KEY, null);
        if (Array.isArray(cloudFallback)) {
          void writeVaultKey(HR_ATT_VAULT_KEY, cloudFallback);
          writeLocalJson(HR_ATT_LOCAL_KEY, cloudFallback.slice(0, 500));
          return { records: cloudFallback, mode: 'CLOUD_STATE', needsSqlMigration: schemaMissing };
        }
        return { records: localCache, mode: 'LOCAL', needsSqlMigration: schemaMissing };
      }

      const rows = Array.isArray(data) ? data : [];
      if (rows.length > 0) {
        const mapped = rows.map(r => mapRowToAttendance(r as Record<string, unknown>));
        updateHrCursorsSync({ attendanceLastSyncAt: new Date().toISOString() });
        void writeVaultKey(HR_ATT_VAULT_KEY, mapped);
        writeLocalJson(HR_ATT_LOCAL_KEY, mapped.slice(0, 500));
        inMemoryAttendanceCache = {
          records: mapped,
          fetchedAt: Date.now(),
          mode: 'RELATIONAL',
          needsSqlMigration: false,
        };
        return { records: mapped, mode: 'RELATIONAL', needsSqlMigration: false };
      }

      const legacyCloud = await fetchRemoteState<AttendanceRecord[] | null>(HR_ATT_LOCAL_KEY, null);
      const seedSource = Array.isArray(legacyCloud) && legacyCloud.length > 0 ? legacyCloud : localCache;
      if (seedSource.length > 0) {
        await supabase.from('pk_attendance_logs').upsert(seedSource.map(mapAttendanceToRow), { onConflict: 'id' });
        void writeVaultKey(HR_ATT_VAULT_KEY, seedSource);
        return { records: seedSource, mode: 'RELATIONAL', needsSqlMigration: false };
      }

      return { records: [], mode: 'RELATIONAL', needsSqlMigration: false };
    } catch {
      return { records: localCache, mode: 'LOCAL', needsSqlMigration: false };
    } finally {
      inFlightAttPromise = null;
    }
  })();

  inFlightAttPromise = run;
  return run;
}

export async function saveHrAttendanceToSupabase(
  record: AttendanceRecord,
  allRecordsSnapshot: AttendanceRecord[]
): Promise<{ mode: HrSyncMode }> {
  void writeVaultKey(HR_ATT_VAULT_KEY, allRecordsSnapshot);
  writeLocalJson(HR_ATT_LOCAL_KEY, allRecordsSnapshot.slice(0, 500));
  inMemoryAttendanceCache = {
    records: allRecordsSnapshot,
    fetchedAt: Date.now(),
    mode: isLocalPresentationSessionActive() ? 'LOCAL' : 'RELATIONAL',
    needsSqlMigration: false,
  };
  if (isLocalPresentationSessionActive()) {
    return { mode: 'LOCAL' };
  }
  try {
    const { error } = await supabase
      .from('pk_attendance_logs')
      .upsert(mapAttendanceToRow(record), { onConflict: 'id' });

    if (error) {
      if (isSchemaMissingError(error.message, error.code)) {
        const res = await persistRemoteState(HR_ATT_LOCAL_KEY, allRecordsSnapshot, 'HR Suite');
        return { mode: res.ok ? 'CLOUD_STATE' : 'LOCAL' };
      }
      return { mode: 'LOCAL' };
    }

    updateHrCursorsSync({ attendanceLastSyncAt: new Date().toISOString() });
    return { mode: 'RELATIONAL' };
  } catch {
    return { mode: 'LOCAL' };
  }
}

export async function loadHrSettingFromSupabase<T>(
  settingKey: string,
  localStorageKey: string,
  defaultValue: T
): Promise<T> {
  const localValue = readLocalJson<T>(localStorageKey, defaultValue);
  if (isLocalPresentationSessionActive()) return localValue;
  try {
    const { data, error } = await supabase
      .from('pk_hr_settings')
      .select('data')
      .eq('key', settingKey)
      .maybeSingle();

    if (!error && data && data.data !== undefined && data.data !== null) {
      writeLocalJson(localStorageKey, data.data);
      return data.data as T;
    }

    const fallbackRemote = await fetchRemoteState<T | null>(`hr_setting_${settingKey}`, null);
    if (fallbackRemote !== null && fallbackRemote !== undefined) {
      writeLocalJson(localStorageKey, fallbackRemote);
      return fallbackRemote;
    }
  } catch {
    // fallback to local cache
  }
  return localValue;
}

export async function saveHrSettingToSupabase<T>(
  settingKey: string,
  settingType: string,
  localStorageKey: string,
  value: T,
  plant: string = 'ALL',
  updatedBy: string = 'HR Admin'
): Promise<void> {
  writeLocalJson(localStorageKey, value);
  if (isLocalPresentationSessionActive()) return;
  try {
    const { error } = await supabase.from('pk_hr_settings').upsert(
      {
        key: settingKey,
        plant,
        setting_type: settingType,
        data: value,
        updated_at: new Date().toISOString(),
        updated_by: updatedBy,
      },
      { onConflict: 'key' }
    );
    if (error) {
      await persistRemoteState(`hr_setting_${settingKey}`, value, updatedBy);
    }
  } catch {
    await persistRemoteState(`hr_setting_${settingKey}`, value, updatedBy);
  }
}

export async function fetchPortalStaffRosterForHr(
  activePlant?: string
): Promise<HrStaffProfileSummary[]> {
  if (isLocalPresentationSessionActive()) {
    const acc = buildLocalPresentationAccount();
    return [{
      id: acc.id,
      email: acc.email,
      fullName: acc.fullName,
      role: acc.role,
      roleTitle: acc.roleTitle,
      plant: acc.plant,
      isActive: true,
      avatarUrl: acc.avatarUrl,
    }];
  }
  try {
    const { data, error } = await supabase
      .from('pk_portal_users')
      .select('id, email, full_name, role, role_title, plant, is_active, avatar_url')
      .order('full_name', { ascending: true });

    if (error || !Array.isArray(data)) return [];
    const list: HrStaffProfileSummary[] = data.map(r => ({
      id: String(r.id || ''),
      email: String(r.email || ''),
      fullName: String(r.full_name || ''),
      role: String(r.role || 'OPERATOR'),
      roleTitle: String(r.role_title || 'Plant Staff'),
      plant: String(r.plant || 'Haridwar'),
      isActive: Boolean(r.is_active),
      avatarUrl: typeof r.avatar_url === 'string' ? r.avatar_url : undefined,
    }));

    if (!activePlant || activePlant === 'ALL') return list;
    const pLow = activePlant.trim().toLowerCase();
    return list.filter(
      u => u.plant === 'ALL' || u.plant.trim().toLowerCase().includes(pLow) || pLow.includes(u.plant.trim().toLowerCase())
    );
  } catch {
    return [];
  }
}

export function subscribeHrRealtime(handlers: {
  onEmployeeChange: () => void;
  onAttendanceChange: () => void;
  onSettingsChange: (key: string, data: unknown) => void;
  onExpensesChange?: () => void;
  onAdvancesChange?: () => void;
  onPayrollRunsChange?: () => void;
}): () => void {
  if (isLocalPresentationSessionActive()) {
    return () => {};
  }
  let channel = supabase
    .channel(`pk-hr-live-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pk_employees' },
      () => handlers.onEmployeeChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pk_attendance_logs' },
      () => handlers.onAttendanceChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pk_hr_settings' },
      payload => {
        const rec = (payload.new || null) as Record<string, unknown> | null;
        if (rec && typeof rec.key === 'string' && 'data' in rec) {
          handlers.onSettingsChange(rec.key, rec.data);
        }
      }
    );

  if (handlers.onExpensesChange) {
    const cb = handlers.onExpensesChange;
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: 'pk_hr_expenses' }, () => cb());
  }
  if (handlers.onAdvancesChange) {
    const cb = handlers.onAdvancesChange;
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: 'pk_hr_advances' }, () => cb());
  }
  if (handlers.onPayrollRunsChange) {
    const cb = handlers.onPayrollRunsChange;
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: 'pk_hr_payroll_runs' }, () => cb());
  }

  channel.subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export interface SelfEnrollmentSubmissionPayload {
  name: string;
  designation: string;
  department: Employee['department'];
  shift: Employee['shift'];
  phone: string;
  email: string;
  joinDate: string;
  plant: string;
  avatarUrl: string;
  faceDescriptors: number[][];
  embeddingDimensions: 128 | 512;
  wearsGlasses: boolean;
}

export interface SelfEnrollmentResult {
  id: string;
  name: string;
  designation: string;
  department: string;
  shift: string;
  plant: string;
  avatarUrl: string;
  joinDate: string;
}

/**
 * Standardizes any employee photo (File or captured DataURL) to 500x500 WebP and
 * uploads it to the unified Supabase Storage bucket `staff-avatars/employees/<id>/...`.
 */
export async function uploadEmployeeAvatarToSupabase(
  avatarSource: File | string,
  employeeId: string
): Promise<string> {
  if (
    typeof avatarSource === 'string' &&
    (avatarSource.includes('res.cloudinary.com/') ||
      avatarSource.includes('/storage/v1/object/public/staff-avatars/'))
  ) {
    return avatarSource;
  }

  const compressedDataUrl = await compressStaffAvatar(avatarSource, 500, 0.85);

  if (isLocalPresentationSessionActive()) {
    return compressedDataUrl;
  }

  // Route avatars to Cloudinary CDN first so Supabase Storage egress stays zero
  try {
    const cloudUrl = await uploadDataUrlToCloudinary(compressedDataUrl, {
      category: 'hr_avatars',
      referenceNo: employeeId,
      proofType: 'staff_avatar',
      maxDimension: 500,
      quality: 0.85,
      tags: ['hr_avatar', employeeId],
    });
    if (cloudUrl && cloudUrl.startsWith('https://')) {
      return cloudUrl;
    }
  } catch {
    // Fallback to Supabase Storage with 1-year immutable Cache-Control
  }

  const res = await fetch(compressedDataUrl);
  const blob = await res.blob();
  const isWebp = compressedDataUrl.startsWith('data:image/webp');
  const ext = isWebp ? 'webp' : 'jpg';
  const contentType = isWebp ? 'image/webp' : 'image/jpeg';

  const safeEmpId = (employeeId || 'emp')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48) || 'emp';
  const objectPath = `employees/${safeEmpId}/avatar-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('staff-avatars')
    .upload(objectPath, blob, { contentType, cacheControl: '31536000', upsert: true });

  if (uploadErr) {
    throw new Error(uploadErr.message || 'Failed to upload profile photo to Supabase Storage.');
  }

  const { data: pub } = supabase.storage.from('staff-avatars').getPublicUrl(objectPath);
  if (!pub?.publicUrl) {
    throw new Error('Could not resolve public URL for uploaded staff avatar.');
  }
  return pub.publicUrl;
}

export interface ServerDuplicateCheckResult {
  isDuplicate: boolean;
  duplicateEmployeeId?: string;
  duplicateEmployeeName?: string;
  duplicateDesignation?: string;
  duplicateDepartment?: string;
  distance?: number;
}

/**
 * Queries the `self-enroll` Edge Function on Step 1 capture to block duplicate faces
 * immediately before running multi-angle poses without leaking staff records to anon clients.
 */
export async function checkDuplicateFaceOnServer(
  descriptor: number[]
): Promise<ServerDuplicateCheckResult | null> {
  if (isLocalPresentationSessionActive()) return null;
  if (!Array.isArray(descriptor) || descriptor.length === 0) return null;
  try {
    const { data, error } = await supabase.functions.invoke('self-enroll', {
      body: { action: 'check_duplicate', descriptor },
    });
    if (error || !data || typeof data !== 'object') return null;
    const obj = data as Record<string, unknown>;
    if (obj.isDuplicate !== true) return { isDuplicate: false };
    return {
      isDuplicate: true,
      duplicateEmployeeId: typeof obj.duplicateEmployeeId === 'string' ? obj.duplicateEmployeeId : undefined,
      duplicateEmployeeName: typeof obj.duplicateEmployeeName === 'string' ? obj.duplicateEmployeeName : undefined,
      duplicateDesignation: typeof obj.duplicateDesignation === 'string' ? obj.duplicateDesignation : undefined,
      duplicateDepartment: typeof obj.duplicateDepartment === 'string' ? obj.duplicateDepartment : undefined,
      distance: typeof obj.distance === 'number' ? obj.distance : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Persists a self-enrolled employee (500x500 WebP avatar -> Supabase staff-avatars + face vectors).
 * Sends payload to `self-enroll` Edge Function which uploads the avatar to `staff-avatars` via
 * service_role and runs server-side duplicate face checks before saving `pk_employees`.
 */
export async function submitEmployeeSelfEnrollment(
  payload: SelfEnrollmentSubmissionPayload
): Promise<SelfEnrollmentResult> {
  const rawAvatar = (payload.avatarUrl || '').trim();
  if (
    !rawAvatar.startsWith('data:image/') &&
    !rawAvatar.includes('/storage/v1/object/public/staff-avatars/')
  ) {
    throw new Error('Valid profile photo is required before saving to Supabase.');
  }

  // 1. Try Edge Function first (handles server-side upload to staff-avatars + duplicate guard)
  try {
    const { data, error } = await supabase.functions.invoke('self-enroll', {
      body: payload,
    });
    if (!error && data && (data as { employee?: SelfEnrollmentResult }).employee) {
      return (data as { employee: SelfEnrollmentResult }).employee;
    }
    if (data && typeof (data as { error?: string }).error === 'string') {
      throw new Error((data as { error: string }).error);
    }
    if (error && 'context' in error && error.context instanceof Response) {
      const errBody = (await error.context.json().catch(() => null)) as { error?: string } | null;
      if (errBody?.error) {
        throw new Error(errBody.error);
      }
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.toLowerCase().includes('duplicate') ||
        err.message.toLowerCase().includes('upload') ||
        err.message.toLowerCase().includes('photo'))
    ) {
      throw err;
    }
  }

  if (!rawAvatar.startsWith('https://')) {
    throw new Error('Self-enrollment server upload unavailable. Please retry in a moment.');
  }

  // 2. Fallback to Postgres SECURITY DEFINER RPC when an HTTPS Supabase Storage URL is already resolved
  const { data: rpcData, error: rpcError } = await supabase.rpc('submit_employee_self_enrollment', {
    p_name: payload.name,
    p_designation: payload.designation,
    p_department: payload.department,
    p_shift: payload.shift,
    p_phone: payload.phone,
    p_email: payload.email,
    p_join_date: payload.joinDate,
    p_plant: payload.plant,
    p_avatar_url: payload.avatarUrl,
    p_face_descriptors: payload.faceDescriptors,
    p_embedding_dimensions: payload.embeddingDimensions,
    p_wears_glasses: payload.wearsGlasses,
  });

  if (rpcError || !rpcData) {
    throw new Error(
      rpcError?.message || 'Unable to save enrollment to Supabase. Ensure self-enroll schema/function is deployed.'
    );
  }

  return rpcData as SelfEnrollmentResult;
}

export interface EmployeePresenceStatus {
  employee: Employee;
  isPresentToday: boolean;
  status: 'PRESENT' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT';
  inTime?: string;
  outTime?: string;
}

export function getIstDateKey(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function normalizePortalPlant(rawPlant?: string): 'Mumbai' | 'Haridwar' | 'Vasai' | 'Vapi' {
  const clean = (rawPlant || '').trim().toLowerCase();
  if (clean.includes('haridwar')) return 'Haridwar';
  if (clean.includes('vasai')) return 'Vasai';
  if (clean.includes('vapi')) return 'Vapi';
  return 'Mumbai';
}

export function buildSuggestedLoginHandle(fullName: string): string {
  const slug = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s.]/g, '')
    .replace(/\s+/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return (slug || 'staff.user').slice(0, 32);
}

export function resolveEmployeePresenceToday(
  employee: Employee,
  attendanceRecords: AttendanceRecord[],
  todayDateKey: string = getIstDateKey()
): EmployeePresenceStatus {
  const todayLog = attendanceRecords.find(
    r => r.employeeId === employee.id && r.date === todayDateKey
  );

  if (todayLog && todayLog.inTime && todayLog.status !== 'ABSENT' && todayLog.status !== 'ON_LEAVE') {
    return {
      employee,
      isPresentToday: true,
      status: todayLog.status === 'HALF_DAY' ? 'HALF_DAY' : 'PRESENT',
      inTime: todayLog.inTime,
      outTime: todayLog.outTime,
    };
  }

  if (employee.status === 'ON_LEAVE' || todayLog?.status === 'ON_LEAVE') {
    return {
      employee,
      isPresentToday: false,
      status: 'ON_LEAVE',
    };
  }

  return {
    employee,
    isPresentToday: false,
    status: 'ABSENT',
  };
}

/**
 * Links (or unlinks when employeeId is empty) an HR Employee record to a Supabase pk_portal_users.id.
 * Ensures a strict 1-to-1 portalUserId mapping across pk_employees / pk_hr_employees.
 */
export async function linkHrEmployeeToPortalUser(
  employeeId: string | undefined,
  portalUserId: string,
  allEmployeesSnapshot?: Employee[]
): Promise<Employee[]> {
  const baseEmployees =
    allEmployeesSnapshot && allEmployeesSnapshot.length > 0
      ? allEmployeesSnapshot
      : (await loadHrEmployeesFromSupabase()).employees;

  const targetEmpId = (employeeId || '').trim();
  const changed: Employee[] = [];
  const nextEmployees = baseEmployees.map(emp => {
    if (targetEmpId && emp.id === targetEmpId) {
      if (emp.portalUserId === portalUserId) return emp;
      const updated: Employee = { ...emp, portalUserId };
      changed.push(updated);
      return updated;
    }
    if (emp.portalUserId === portalUserId) {
      const cleared: Employee = { ...emp, portalUserId: undefined };
      changed.push(cleared);
      return cleared;
    }
    return emp;
  });

  for (const item of changed) {
    await saveHrEmployeeToSupabase(item, nextEmployees);
  }
  return nextEmployees;
}

// =====================================================================
// EXPENSES (Travel / Site Purchase Claims), ADVANCES & PAYROLL RUNS
// =====================================================================

function mapRowToExpense(row: Record<string, unknown>): HrExpenseClaim {
  return {
    id: String(row.id || ''),
    employeeId: String(row.employee_id || ''),
    employeeName: String(row.employee_name || ''),
    plant: typeof row.plant === 'string' ? row.plant : 'Haridwar',
    expenseDate: String(row.expense_date || '').slice(0, 10),
    payrollMonth: String(row.payroll_month || ''),
    category: (String(row.category || 'Travel') as ExpenseCategory),
    description: String(row.description || ''),
    amount: Number(row.amount || 0),
    receiptUrl: typeof row.receipt_url === 'string' ? row.receipt_url : undefined,
    status: (String(row.status || 'APPROVED') as ExpenseClaimStatus),
    createdBy: typeof row.created_by === 'string' ? row.created_by : undefined,
    approvedBy: typeof row.approved_by === 'string' ? row.approved_by : undefined,
    approvedAt: typeof row.approved_at === 'string' ? row.approved_at : undefined,
    payrollRunId: typeof row.payroll_run_id === 'string' ? row.payroll_run_id : undefined,
    createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
  };
}

function mapExpenseToRow(exp: HrExpenseClaim): Record<string, unknown> {
  return {
    id: exp.id,
    employee_id: exp.employeeId,
    employee_name: exp.employeeName,
    plant: exp.plant || 'Haridwar',
    expense_date: exp.expenseDate,
    payroll_month: exp.payrollMonth,
    category: exp.category,
    description: exp.description,
    amount: exp.amount,
    receipt_url: exp.receiptUrl || null,
    status: exp.status,
    created_by: exp.createdBy || null,
    approved_by: exp.approvedBy || null,
    approved_at: exp.approvedAt || null,
    payroll_run_id: exp.payrollRunId || null,
  };
}

export async function loadHrExpensesFromSupabase(): Promise<HrExpenseClaim[]> {
  const local = readLocalJson<HrExpenseClaim[]>(HR_EXPENSES_LOCAL_KEY, []);
  if (isLocalPresentationSessionActive()) return local;
  try {
    const { data, error } = await supabase
      .from('pk_hr_expenses')
      .select('id, employee_id, employee_name, plant, expense_date, payroll_month, category, description, amount, receipt_url, status, created_by, approved_by, approved_at, payroll_run_id, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      if (isSchemaMissingError(error.message, error.code)) {
        const cloud = await fetchRemoteState<HrExpenseClaim[] | null>(HR_EXPENSES_LOCAL_KEY, null);
        if (Array.isArray(cloud)) {
          writeLocalJson(HR_EXPENSES_LOCAL_KEY, cloud);
          return cloud;
        }
      }
      return local;
    }
    const mapped = (Array.isArray(data) ? data : []).map(r => mapRowToExpense(r as Record<string, unknown>));
    writeLocalJson(HR_EXPENSES_LOCAL_KEY, mapped);
    return mapped;
  } catch {
    return local;
  }
}

export async function saveHrExpenseToSupabase(
  exp: HrExpenseClaim,
  allExpensesSnapshot: HrExpenseClaim[]
): Promise<void> {
  writeLocalJson(HR_EXPENSES_LOCAL_KEY, allExpensesSnapshot);
  if (isLocalPresentationSessionActive()) return;
  try {
    const { error } = await supabase.from('pk_hr_expenses').upsert(mapExpenseToRow(exp), { onConflict: 'id' });
    if (error && isSchemaMissingError(error.message, error.code)) {
      await persistRemoteState(HR_EXPENSES_LOCAL_KEY, allExpensesSnapshot, 'HR Expense');
      return;
    }
    void persistRemoteState(HR_EXPENSES_LOCAL_KEY, allExpensesSnapshot, 'HR Expense');
  } catch {
    await persistRemoteState(HR_EXPENSES_LOCAL_KEY, allExpensesSnapshot, 'HR Expense');
  }
}

export async function deleteHrExpenseFromSupabase(
  expenseId: string,
  remainingSnapshot: HrExpenseClaim[]
): Promise<void> {
  writeLocalJson(HR_EXPENSES_LOCAL_KEY, remainingSnapshot);
  if (isLocalPresentationSessionActive()) return;
  try {
    const { error } = await supabase.from('pk_hr_expenses').delete().eq('id', expenseId);
    void persistRemoteState(HR_EXPENSES_LOCAL_KEY, remainingSnapshot, 'HR Expense');
    if (error && isSchemaMissingError(error.message, error.code)) return;
  } catch {
    await persistRemoteState(HR_EXPENSES_LOCAL_KEY, remainingSnapshot, 'HR Expense');
  }
}

function mapRowToAdvance(row: Record<string, unknown>): HrAdvanceRecord {
  return {
    id: String(row.id || ''),
    employeeId: String(row.employee_id || ''),
    employeeName: String(row.employee_name || ''),
    plant: typeof row.plant === 'string' ? row.plant : 'Haridwar',
    advanceDate: String(row.advance_date || '').slice(0, 10),
    payrollMonth: typeof row.payroll_month === 'string' ? row.payroll_month : undefined,
    amount: Number(row.amount || 0),
    monthlyDeduction: Number(row.monthly_deduction || 0),
    recoveredAmount: Number(row.recovered_amount || 0),
    reason: String(row.reason || ''),
    status: row.status === 'CLOSED' ? 'CLOSED' : 'ACTIVE',
    approvedBy: typeof row.approved_by === 'string' ? row.approved_by : undefined,
    createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
  };
}

function mapAdvanceToRow(adv: HrAdvanceRecord): Record<string, unknown> {
  return {
    id: adv.id,
    employee_id: adv.employeeId,
    employee_name: adv.employeeName,
    plant: adv.plant || 'Haridwar',
    advance_date: adv.advanceDate,
    payroll_month: adv.payrollMonth || null,
    amount: adv.amount,
    monthly_deduction: adv.monthlyDeduction,
    recovered_amount: adv.recoveredAmount,
    reason: adv.reason,
    status: adv.status,
    approved_by: adv.approvedBy || null,
  };
}

export async function loadHrAdvancesFromSupabase(): Promise<HrAdvanceRecord[]> {
  const local = readLocalJson<HrAdvanceRecord[]>(HR_ADVANCES_LOCAL_KEY, []);
  if (isLocalPresentationSessionActive()) return local;
  try {
    const { data, error } = await supabase
      .from('pk_hr_advances')
      .select('id, employee_id, employee_name, plant, advance_date, payroll_month, amount, monthly_deduction, recovered_amount, reason, status, approved_by, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      if (isSchemaMissingError(error.message, error.code)) {
        const cloud = await fetchRemoteState<HrAdvanceRecord[] | null>(HR_ADVANCES_LOCAL_KEY, null);
        if (Array.isArray(cloud)) {
          writeLocalJson(HR_ADVANCES_LOCAL_KEY, cloud);
          return cloud;
        }
      }
      return local;
    }
    const mapped = (Array.isArray(data) ? data : []).map(r => mapRowToAdvance(r as Record<string, unknown>));
    writeLocalJson(HR_ADVANCES_LOCAL_KEY, mapped);
    return mapped;
  } catch {
    return local;
  }
}

export async function saveHrAdvanceToSupabase(
  adv: HrAdvanceRecord,
  allAdvancesSnapshot: HrAdvanceRecord[]
): Promise<void> {
  writeLocalJson(HR_ADVANCES_LOCAL_KEY, allAdvancesSnapshot);
  if (isLocalPresentationSessionActive()) return;
  try {
    const { error } = await supabase.from('pk_hr_advances').upsert(mapAdvanceToRow(adv), { onConflict: 'id' });
    if (error && isSchemaMissingError(error.message, error.code)) {
      await persistRemoteState(HR_ADVANCES_LOCAL_KEY, allAdvancesSnapshot, 'HR Advance');
      return;
    }
    void persistRemoteState(HR_ADVANCES_LOCAL_KEY, allAdvancesSnapshot, 'HR Advance');
  } catch {
    await persistRemoteState(HR_ADVANCES_LOCAL_KEY, allAdvancesSnapshot, 'HR Advance');
  }
}

export async function deleteHrAdvanceFromSupabase(
  advanceId: string,
  remainingSnapshot: HrAdvanceRecord[]
): Promise<void> {
  writeLocalJson(HR_ADVANCES_LOCAL_KEY, remainingSnapshot);
  if (isLocalPresentationSessionActive()) return;
  try {
    await supabase.from('pk_hr_advances').delete().eq('id', advanceId);
    void persistRemoteState(HR_ADVANCES_LOCAL_KEY, remainingSnapshot, 'HR Advance');
  } catch {
    await persistRemoteState(HR_ADVANCES_LOCAL_KEY, remainingSnapshot, 'HR Advance');
  }
}

function mapRowToPayrollRun(row: Record<string, unknown>): HrPayrollRun {
  return {
    id: String(row.id || ''),
    month: String(row.month || ''),
    plant: String(row.plant || 'ALL'),
    status: row.status === 'PAID' ? 'PAID' : row.status === 'FINALIZED' ? 'FINALIZED' : 'DRAFT',
    policySnapshot: (row.policy_snapshot as PayrollPolicy) || ({} as PayrollPolicy),
    lineItems: Array.isArray(row.line_items) ? (row.line_items as HrPayrollRunLineItem[]) : [],
    totalGrossPayout: Number(row.total_gross_payout || 0),
    totalDeductions: Number(row.total_deductions || 0),
    totalReimbursements: Number(row.total_reimbursements || 0),
    totalNetPayout: Number(row.total_net_payout || 0),
    finalizedBy: typeof row.finalized_by === 'string' ? row.finalized_by : undefined,
    finalizedAt: typeof row.finalized_at === 'string' ? row.finalized_at : undefined,
    paymentReference: typeof row.payment_reference === 'string' ? row.payment_reference : undefined,
  };
}

export async function loadHrPayrollRunsFromSupabase(): Promise<HrPayrollRun[]> {
  const local = readLocalJson<HrPayrollRun[]>(HR_PAYROLL_RUNS_LOCAL_KEY, []);
  if (isLocalPresentationSessionActive()) return local;
  try {
    const { data, error } = await supabase
      .from('pk_hr_payroll_runs')
      .select('id, month, plant, status, policy_snapshot, line_items, total_gross_payout, total_deductions, total_reimbursements, total_net_payout, finalized_by, finalized_at, payment_reference')
      .order('month', { ascending: false });

    if (error) {
      if (isSchemaMissingError(error.message, error.code)) {
        const cloud = await fetchRemoteState<HrPayrollRun[] | null>(HR_PAYROLL_RUNS_LOCAL_KEY, null);
        if (Array.isArray(cloud)) {
          writeLocalJson(HR_PAYROLL_RUNS_LOCAL_KEY, cloud);
          return cloud;
        }
      }
      return local;
    }
    const mapped = (Array.isArray(data) ? data : []).map(r => mapRowToPayrollRun(r as Record<string, unknown>));
    writeLocalJson(HR_PAYROLL_RUNS_LOCAL_KEY, mapped);
    return mapped;
  } catch {
    return local;
  }
}

export async function saveHrPayrollRunToSupabase(
  run: HrPayrollRun,
  allRunsSnapshot: HrPayrollRun[]
): Promise<void> {
  writeLocalJson(HR_PAYROLL_RUNS_LOCAL_KEY, allRunsSnapshot);
  if (isLocalPresentationSessionActive()) return;
  try {
    const payload = {
      id: run.id,
      month: run.month,
      plant: run.plant,
      status: run.status,
      policy_snapshot: run.policySnapshot,
      line_items: run.lineItems,
      total_gross_payout: run.totalGrossPayout,
      total_deductions: run.totalDeductions,
      total_reimbursements: run.totalReimbursements,
      total_net_payout: run.totalNetPayout,
      finalized_by: run.finalizedBy || null,
      finalized_at: run.finalizedAt || null,
      payment_reference: run.paymentReference || null,
    };
    const { error } = await supabase.from('pk_hr_payroll_runs').upsert(payload, { onConflict: 'id' });
    if (error && isSchemaMissingError(error.message, error.code)) {
      await persistRemoteState(HR_PAYROLL_RUNS_LOCAL_KEY, allRunsSnapshot, 'HR Payroll');
      return;
    }
    void persistRemoteState(HR_PAYROLL_RUNS_LOCAL_KEY, allRunsSnapshot, 'HR Payroll');
  } catch {
    await persistRemoteState(HR_PAYROLL_RUNS_LOCAL_KEY, allRunsSnapshot, 'HR Payroll');
  }
}

export const HR_ATTENDANCE_LINKS_KEY = 'pk_hr_attendance_links';

export async function loadTemporaryAttendanceLinksFromSupabase(): Promise<TemporaryAttendanceLink[]> {
  const list = await loadHrSettingFromSupabase<TemporaryAttendanceLink[]>(
    HR_ATTENDANCE_LINKS_KEY,
    HR_ATTENDANCE_LINKS_KEY,
    []
  );
  return Array.isArray(list) ? list : [];
}

export async function saveTemporaryAttendanceLinksToSupabase(
  links: TemporaryAttendanceLink[],
  plant: string = 'ALL',
  updatedBy: string = 'HR Admin'
): Promise<void> {
  await saveHrSettingToSupabase<TemporaryAttendanceLink[]>(
    HR_ATTENDANCE_LINKS_KEY,
    'ATTENDANCE_LINKS',
    HR_ATTENDANCE_LINKS_KEY,
    links,
    plant,
    updatedBy
  );
}

export interface TemporaryAttendanceSessionResponse {
  valid: boolean;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'INVALID' | 'ERROR';
  serverNow: number;
  link?: TemporaryAttendanceLink | null;
  terminalConfig?: Partial<TerminalConfig> | null;
  employees?: Employee[];
  attendanceRecords?: AttendanceRecord[];
  error?: string;
}

export async function fetchTemporaryAttendanceSession(
  token: string
): Promise<TemporaryAttendanceSessionResponse> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return {
      valid: false,
      status: 'INVALID',
      serverNow: Date.now(),
      error: 'Missing attendance camera link token.',
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke('attendance-link', {
      body: { action: 'session', token: cleanToken },
    });
    if (!error && data && typeof (data as TemporaryAttendanceSessionResponse).status === 'string') {
      return data as TemporaryAttendanceSessionResponse;
    }
  } catch {
    // fallback to Postgres SECURITY DEFINER RPC below
  }

  const { data: rpcData, error: rpcErr } = await supabase.rpc('get_temporary_attendance_link_session', {
    p_token: cleanToken,
  });

  if (!rpcErr && rpcData && typeof (rpcData as TemporaryAttendanceSessionResponse).status === 'string') {
    return rpcData as TemporaryAttendanceSessionResponse;
  }

  return {
    valid: false,
    status: 'ERROR',
    serverNow: Date.now(),
    error:
      rpcErr?.message ||
      'Attendance link service is unavailable. Please ensure latest Supabase schema / Edge Function is deployed.',
  };
}

export interface TemporaryAttendancePunchResponse {
  valid: boolean;
  status: 'RECORDED' | 'ALREADY_RECORDED' | 'EXPIRED' | 'REVOKED' | 'INVALID' | 'ERROR';
  serverNow?: number;
  record?: AttendanceRecord;
  error?: string;
}

export async function submitTemporaryAttendancePunch(params: {
  token: string;
  employeeId: string;
  type: 'IN' | 'OUT';
  locationStamp: LocationStamp;
  evidence?: PunchEvidenceMetadata;
}): Promise<TemporaryAttendancePunchResponse> {
  const cleanToken = (params.token || '').trim();
  try {
    const { data, error } = await supabase.functions.invoke('attendance-link', {
      body: {
        action: 'punch',
        token: cleanToken,
        employeeId: params.employeeId,
        type: params.type,
        locationStamp: params.locationStamp,
        evidence: params.evidence,
      },
    });
    if (!error && data && typeof (data as TemporaryAttendancePunchResponse).status === 'string') {
      return data as TemporaryAttendancePunchResponse;
    }
  } catch {
    // fallback to RPC below
  }

  const { data: rpcData, error: rpcErr } = await supabase.rpc('submit_temporary_attendance_punch', {
    p_token: cleanToken,
    p_employee_id: params.employeeId,
    p_type: params.type,
    p_location_stamp: params.locationStamp,
    p_evidence: params.evidence || null,
  });

  if (!rpcErr && rpcData && typeof (rpcData as TemporaryAttendancePunchResponse).status === 'string') {
    return rpcData as TemporaryAttendancePunchResponse;
  }

  return {
    valid: true,
    status: 'ERROR',
    error: rpcErr?.message || 'Could not record punch via temporary link.',
  };
}
