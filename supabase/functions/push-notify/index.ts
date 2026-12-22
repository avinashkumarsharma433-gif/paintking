import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface PortalUserRow {
  id: string;
  email: string;
  full_name: string;
  role: string;
  role_title: string;
  plant: string;
  allowed_modules: string[] | null;
  is_active: boolean;
}

interface PushSubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface NotifyPayload {
  action?:
    | 'notify_workflow'
    | 'notify_presence_self'
    | 'test_self'
    | 'test_user'
    | 'list_subscriptions'
    | 'run_pending_reminders'
    | 'register_subscription'
    | 'unregister_subscription';
  targetUserId?: string;
  empId?: string;
  presenceStatus?: 'ABSENT' | 'ON_LEAVE';
  dateKey?: string;
  inOfficeVerified?: boolean;
  locationName?: string;
  endpoint?: string;
  p256dh?: string;
  auth?: string;
  userAgent?: string;
  eventType?: string;
  plant?: string;
  title?: string;
  body?: string;
  targetTab?: string;
  targetSubTab?: string;
  nextModuleId?: string;
  nextSubTabId?: string;
  currentModuleId?: string;
  currentSubTabId?: string;
  inwardToGrnGuard?: boolean;
  tag?: string;
  force?: boolean;
}

const ROLE_DEFAULT_MODULES: Record<string, string[]> = {
  SUPER_ADMIN: ['dashboard', 'gatepass', 'stores', 'jobcards', 'painter_desk', 'qa', 'calibration', 'packing', 'billing', 'hr_leave', 'user_management', 'qa:iqc', 'qa:fpa', 'qa:ipqc', 'qa:oqc', 'qa:pdi'],
  DIRECTOR: ['dashboard', 'gatepass', 'stores', 'jobcards', 'painter_desk', 'qa', 'calibration', 'packing', 'billing', 'hr_leave', 'qa:iqc', 'qa:fpa', 'qa:ipqc', 'qa:oqc', 'qa:pdi'],
  PLANT_HEAD: ['dashboard', 'gatepass', 'stores', 'jobcards', 'painter_desk', 'qa', 'calibration', 'packing', 'billing', 'hr_leave', 'qa:iqc', 'qa:fpa', 'qa:ipqc', 'qa:oqc', 'qa:pdi'],
  STORES: ['stores', 'gatepass', 'packing', 'qa', 'qa:iqc', 'qa:oqc', 'qa:pdi', 'hr_leave'],
  PRODUCTION: ['jobcards', 'painter_desk', 'packing', 'qa', 'qa:fpa', 'qa:ipqc', 'hr_leave'],
  MANAGER_QA: ['qa', 'qa:iqc', 'qa:fpa', 'qa:ipqc', 'qa:oqc', 'qa:pdi', 'jobcards', 'packing', 'hr_leave'],
  QA_QC: ['qa', 'qa:iqc', 'qa:fpa', 'qa:ipqc', 'qa:oqc', 'qa:pdi', 'jobcards', 'packing', 'hr_leave'],
  IQC_INSPECTOR: ['qa', 'qa:iqc', 'hr_leave'],
  FPA_IPQC_INSPECTOR: ['qa', 'qa:fpa', 'qa:ipqc', 'jobcards', 'hr_leave'],
  OQC_PDI_INSPECTOR: ['qa', 'qa:oqc', 'qa:pdi', 'packing', 'hr_leave'],
  BILLING: ['billing', 'hr_leave'],
  SECURITY: ['gatepass', 'hr_leave'],
  OPERATOR: ['painter_desk', 'jobcards', 'hr_leave'],
  HR: ['hr_leave'],
  DEPT_INCHARGE: ['jobcards', 'painter_desk', 'hr_leave'],
};

const MODULE_SUB_MAP: Record<string, Record<string, string>> = {
  gatepass: {
    INWARD: 'gatepass:inward',
    OUTWARD: 'gatepass:outward',
    GATE_PASS: 'gatepass:vehicles',
    MASTER_DIRECTORY: 'gatepass:vendors',
  },
  stores: {
    PENDING: 'stores:inward_grn',
    TRACKER: 'stores:stock_ledger',
    ISSUES: 'stores:stock_issues',
    FG_DISPATCH: 'stores:fg_dispatch',
  },
  jobcards: {
    PRIORITY_QUEUE: 'jobcards:priority_queue',
    REQUISITIONS: 'jobcards:requisitions',
    BOOTH_FLEET: 'jobcards:booth_fleet',
  },
  qa: {
    IQC: 'qa:iqc',
    FPA: 'qa:fpa',
    IPQC: 'qa:ipqc',
    OQC: 'qa:oqc',
    PDI: 'qa:pdi',
  },
  packing: {
    oqc_queue: 'packing:oqc_queue',
    fg_labels: 'packing:fg_labels',
  },
  hr_leave: {
    REGISTER: 'hr_leave:register',
    DIRECTORY: 'hr_leave:directory',
    LEAVE: 'hr_leave:leave',
    PAYROLL: 'hr_leave:payroll',
    SHIFTS: 'hr_leave:shifts',
    TERMINAL: 'hr_leave:terminal',
    LAB: 'hr_leave:lab',
  },
};

function matchesUnit(userPlant: string | null | undefined, targetPlant: string | null | undefined): boolean {
  if (!targetPlant || targetPlant === 'ALL') return true;
  if (!userPlant || userPlant === 'ALL') return true;
  const u = userPlant.trim().toLowerCase();
  const t = targetPlant.trim().toLowerCase();
  return u === t || u.startsWith(t) || t.startsWith(u);
}

function getEffectiveModules(user: PortalUserRow): string[] {
  if (Array.isArray(user.allowed_modules) && user.allowed_modules.length > 0) {
    return user.allowed_modules;
  }
  return ROLE_DEFAULT_MODULES[user.role] || [];
}

function hasSubAccess(user: PortalUserRow, moduleId: string, subTabKey?: string): boolean {
  if (!user.is_active) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  const mods = getEffectiveModules(user);
  const subMap = MODULE_SUB_MAP[moduleId];
  if (!subMap || !subTabKey) {
    return mods.includes(moduleId);
  }
  const allModuleSubIds = Object.values(subMap);
  const explicitSubIds = mods.filter((m) => allModuleSubIds.includes(m));
  const targetSubId = subMap[subTabKey];
  if (explicitSubIds.length > 0) {
    return targetSubId ? explicitSubIds.includes(targetSubId) : false;
  }
  if (mods.includes(moduleId)) {
    return true;
  }
  return false;
}

function handlesFullInwardToGrn(user: PortalUserRow): boolean {
  return (
    hasSubAccess(user, 'gatepass', 'INWARD') &&
    hasSubAccess(user, 'qa', 'IQC') &&
    hasSubAccess(user, 'stores', 'PENDING')
  );
}

const FIVE_HOUR_THRESHOLD_MINS = 300; // 5 hours after item enters pending queue
const IST_OFFSET_MS = 330 * 60 * 1000;

function toIstDateKey(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

interface AbsentLinkedUserInfo {
  empId: string;
  name: string;
  status: 'ABSENT' | 'ON_LEAVE';
}

function buildPresencePushPayload(params: {
  userId: string;
  empId: string;
  status: 'ABSENT' | 'ON_LEAVE';
  dateKey: string;
  plant?: string;
  targetTab?: string;
}): string {
  const title = params.status === 'ON_LEAVE' ? 'Marked On Leave Today' : 'Face Punch IN Pending';
  const body = `HR ID ${params.empId} par aaj punch record nahi hai — aap kaam continue kar sakte hain, par HR Kiosk me Punch IN zaroor karein.`;
  const targetUrl = params.targetTab === 'hr_leave' ? '/?page=portal&tab=hr_leave' : '/?page=portal';
  return JSON.stringify({
    title,
    body,
    icon: '/icons/notif-spacer-192x192.png',
    badge: '/icons/badge-96x96.png',
    tag: `presence-self-${params.dateKey}-${params.userId}`,
    url: targetUrl,
    plant: params.plant || 'ALL',
  });
}

async function loadDismissedPresenceUserIdsToday(
  // deno-lint-ignore no-explicit-any
  adminClient: any,
  todayIstDate: string,
  userIds: string[]
): Promise<Set<string>> {
  const dismissed = new Set<string>();
  if (userIds.length === 0) return dismissed;
  try {
    const keys = userIds.map((uid) => `pk_presence_dismiss_${uid}`);
    const { data } = await adminClient
      .from('pk_portal_state')
      .select('key, data')
      .in('key', keys);
    if (Array.isArray(data)) {
      for (const row of data as Array<{ key?: string; data?: { date?: string } }>) {
        if (row?.key && row.data?.date === todayIstDate) {
          dismissed.add(row.key.replace(/^pk_presence_dismiss_/, ''));
        }
      }
    }
  } catch {
    // Non-blocking lookup
  }
  return dismissed;
}

async function loadAbsentLinkedUsersToday(
  // deno-lint-ignore no-explicit-any
  adminClient: any,
  todayIstDate: string
): Promise<Map<string, AbsentLinkedUserInfo>> {
  const absentMap = new Map<string, AbsentLinkedUserInfo>();
  try {
    const [{ data: stateRows }, { data: relEmps, error: relEmpErr }] = await Promise.all([
      adminClient
        .from('pk_portal_state')
        .select('key, data')
        .in('key', ['pk_hr_employees', 'pk_hr_attendance_records']),
      adminClient
        .from('pk_employees')
        .select('id, name, portal_user_id, is_active, status'),
    ]);

    const stateByKey = new Map<string, unknown>();
    if (Array.isArray(stateRows)) {
      for (const r of stateRows as Array<{ key: string; data: unknown }>) {
        stateByKey.set(r.key, r.data);
      }
    }

    const employees: Array<{ id: string; name: string; portalUserId: string; isActive: boolean; isOnLeaveProfile: boolean }> = [];
    if (!relEmpErr && Array.isArray(relEmps) && relEmps.length > 0) {
      for (const e of relEmps as Array<Record<string, unknown>>) {
        if (typeof e.portal_user_id === 'string' && e.portal_user_id) {
          const empStatus = String(e.status || 'ACTIVE').toUpperCase();
          employees.push({
            id: String(e.id || ''),
            name: String(e.name || 'Staff'),
            portalUserId: e.portal_user_id,
            isActive: e.is_active !== false && empStatus !== 'INACTIVE',
            isOnLeaveProfile: empStatus === 'ON_LEAVE',
          });
        }
      }
    } else {
      const stateEmps = stateByKey.get('pk_hr_employees');
      if (Array.isArray(stateEmps)) {
        for (const e of stateEmps as Array<Record<string, unknown>>) {
          if (typeof e.portalUserId === 'string' && e.portalUserId) {
            const empStatus = String(e.status || 'ACTIVE').toUpperCase();
            employees.push({
              id: String(e.id || ''),
              name: String(e.name || 'Staff'),
              portalUserId: e.portalUserId,
              isActive: empStatus !== 'INACTIVE' && e.isActive !== false,
              isOnLeaveProfile: empStatus === 'ON_LEAVE',
            });
          }
        }
      }
    }

    if (employees.length === 0) return absentMap;

    const presentEmpIds = new Set<string>();
    const leaveEmpIds = new Set<string>();
    const { data: relAtt, error: relAttErr } = await adminClient
      .from('pk_attendance_logs')
      .select('employee_id, in_time, status, punch_date')
      .eq('punch_date', todayIstDate);

    if (!relAttErr && Array.isArray(relAtt) && relAtt.length > 0) {
      for (const a of relAtt as Array<Record<string, unknown>>) {
        const st = String(a.status || 'PRESENT').toUpperCase();
        if (a.employee_id && (st === 'LEAVE' || st === 'ON_LEAVE')) {
          leaveEmpIds.add(String(a.employee_id));
        } else if (a.employee_id && a.in_time && st !== 'ABSENT') {
          presentEmpIds.add(String(a.employee_id));
        }
      }
    } else {
      const stateAtt = stateByKey.get('pk_hr_attendance_records');
      if (Array.isArray(stateAtt)) {
        for (const a of stateAtt as Array<Record<string, unknown>>) {
          const d = String(a.date || '');
          const st = String(a.status || 'PRESENT').toUpperCase();
          if (d === todayIstDate && a.employeeId && (st === 'LEAVE' || st === 'ON_LEAVE')) {
            leaveEmpIds.add(String(a.employeeId));
          } else if (d === todayIstDate && a.employeeId && a.inTime && st !== 'ABSENT') {
            presentEmpIds.add(String(a.employeeId));
          }
        }
      }
    }

    for (const emp of employees) {
      if (emp.isActive && !presentEmpIds.has(emp.id)) {
        const isLeave = emp.isOnLeaveProfile || leaveEmpIds.has(emp.id);
        absentMap.set(emp.portalUserId, {
          empId: emp.id,
          name: emp.name,
          status: isLeave ? 'ON_LEAVE' : 'ABSENT',
        });
      }
    }
  } catch {
    // Smart Guard presence enrichment is best-effort and must never break workflow notifications
  }
  return absentMap;
}

function getIstHour(ms: number): number {
  return new Date(ms + IST_OFFSET_MS).getUTCHours();
}

function parseIstTimestampMs(
  isoCandidate?: unknown,
  dateCandidate?: unknown,
  timeCandidate?: unknown
): number | null {
  if (typeof isoCandidate === 'string' && isoCandidate.trim()) {
    const raw = isoCandidate.trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
      const ms = Date.parse(raw);
      if (!Number.isNaN(ms)) return ms;
    }
    const spaceMatch = raw.match(/^(\d{4}-\d{2}-\d{2}|\d{2}-\d{2}-\d{4})\s+(.+)$/);
    if (spaceMatch) {
      const ms = parseIstTimestampMs(undefined, spaceMatch[1], spaceMatch[2]);
      if (ms !== null) return ms;
    }
  }

  if (typeof dateCandidate !== 'string' || !dateCandidate.trim()) return null;
  const dStr = dateCandidate.trim();
  let year = 0;
  let month = 0;
  let day = 0;

  const isoDate = dStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dmyDate = dStr.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (isoDate) {
    year = Number(isoDate[1]);
    month = Number(isoDate[2]);
    day = Number(isoDate[3]);
  } else if (dmyDate) {
    day = Number(dmyDate[1]);
    month = Number(dmyDate[2]);
    year = Number(dmyDate[3]);
  } else {
    const fallback = Date.parse(dStr);
    return Number.isNaN(fallback) ? null : fallback;
  }

  let hh = 9;
  let mm = 0;
  if (typeof timeCandidate === 'string' && timeCandidate.trim()) {
    const tMatch = timeCandidate.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
    if (tMatch) {
      hh = Number(tMatch[1]);
      mm = Number(tMatch[2]);
      const mer = (tMatch[3] || '').toUpperCase();
      if (mer === 'PM' && hh < 12) hh += 12;
      if (mer === 'AM' && hh === 12) hh = 0;
    }
  }

  // Convert IST (+05:30) wall-clock date+time to UTC epoch ms
  return Date.UTC(year, month - 1, day, hh, mm, 0) - 330 * 60 * 1000;
}

function formatHoursAgoLabel(ageMinutes: number): string {
  const hrs = Math.floor(ageMinutes / 60);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const rem = hrs % 24;
    return rem > 0 ? `${days}d ${rem}h ago` : `${days}d ago`;
  }
  if (hrs >= 2) return `${hrs} hours ago`;
  if (hrs === 1) return '1 hour ago';
  return `${Math.max(1, ageMinutes)} mins ago`;
}

function shortPartyLabel(raw: unknown): string {
  const clean = String(raw || 'Pending Lot').replace(/\s+/g, ' ').trim();
  if (clean.length <= 24) return clean;
  return `${clean.slice(0, 23).trimEnd()}…`;
}

interface PendingReminderItem {
  id: string;
  plant: string;
  party: string;
  ageMinutes: number;
  istDate: string;
}

interface QueueReminderState {
  fiveHourIds?: string[];
  lastMorningDate?: string;
}

interface PresenceSelfReminderState {
  date?: string;
  sentKeys?: string[];
}

interface PendingQueueSpec {
  queueKey: string;
  stageLabel: string;
  targetTab: string;
  targetSubTab?: string;
  nextModuleId?: string;
  nextSubTabId?: string;
  items: PendingReminderItem[];
}

async function dispatchPushToRecipients(params: {
  // deno-lint-ignore no-explicit-any
  adminClient: any;
  recipientUserIds: Set<string>;
  pushMessage: string;
}): Promise<{ sent: number; devices: number; cleaned: number }> {
  if (params.recipientUserIds.size === 0) {
    return { sent: 0, devices: 0, cleaned: 0 };
  }

  const { data: subsData, error: subsErr } = await params.adminClient
    .from('pk_push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .in('user_id', Array.from(params.recipientUserIds));

  if (subsErr || !subsData || subsData.length === 0) {
    return { sent: 0, devices: 0, cleaned: 0 };
  }

  const subscriptions = subsData as PushSubRow[];
  const staleEndpoints: string[] = [];
  let sentCount = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          params.pushMessage,
          { TTL: 86400, urgency: 'high' }
        );
        sentCount += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleEndpoints.push(sub.endpoint);
        } else {
          console.warn('[push-notify] send failed:', err);
        }
      }
    })
  );

  if (staleEndpoints.length > 0) {
    await params.adminClient.from('pk_push_subscriptions').delete().in('endpoint', staleEndpoints);
  }

  return { sent: sentCount, devices: subscriptions.length, cleaned: staleEndpoints.length };
}

async function runPendingReminders(params: {
  // deno-lint-ignore no-explicit-any
  adminClient: any;
  activeUsers: PortalUserRow[];
  nowMs: number;
  force?: boolean;
}): Promise<{ queuesChecked: number; remindersDispatched: number; sentDevices: number }> {
  const STATE_KEYS = [
    'pk_material_inward',
    'pk_iqc_data',
    'pk_grn_data',
    'pk_plant_head_priorities',
    'pk_jobcards_data',
    'pk_material_requisitions',
    'pk_quality_releases',
    'pk_packing_data',
    'pk_push_reminder_state',
  ];

  const { data: stateRows, error: stateErr } = await params.adminClient
    .from('pk_portal_state')
    .select('key, data')
    .in('key', STATE_KEYS);

  if (stateErr || !Array.isArray(stateRows)) {
    throw new Error(stateErr?.message || 'Failed to read pk_portal_state');
  }

  const byKey = new Map<string, unknown>();
  for (const row of stateRows as Array<{ key: string; data: unknown }>) {
    byKey.set(row.key, row.data);
  }

  // deno-lint-ignore no-explicit-any
  const arr = (k: string): any[] => (Array.isArray(byKey.get(k)) ? (byKey.get(k) as any[]) : []);
  const inwards = arr('pk_material_inward');
  const iqcReports = arr('pk_iqc_data');
  const grnList = arr('pk_grn_data');
  const priorities = arr('pk_plant_head_priorities');
  const jobCards = arr('pk_jobcards_data');
  const requisitions = arr('pk_material_requisitions');
  const qualityReleases = arr('pk_quality_releases');
  const packingSlips = arr('pk_packing_data');

  const rawState = byKey.get('pk_push_reminder_state');
  const reminderState: Record<string, QueueReminderState | PresenceSelfReminderState> =
    rawState && typeof rawState === 'object' && !Array.isArray(rawState)
      ? { ...(rawState as Record<string, QueueReminderState | PresenceSelfReminderState>) }
      : {};

  const todayIstDate = toIstDateKey(params.nowMs);
  const currentIstHour = getIstHour(params.nowMs);
  const isDaytimeShift = currentIstHour >= 8 && currentIstHour < 22;
  const isMorningDigestWindow = currentIstHour >= 10 && currentIstHour < 12;
  const absentTodayByUserId = await loadAbsentLinkedUsersToday(params.adminClient, todayIstDate);

  const toItem = (
    idRaw: unknown,
    plantRaw: unknown,
    partyRaw: unknown,
    tsMs: number | null,
    fallbackSeq: number
  ): PendingReminderItem | null => {
    const plant = String(plantRaw || 'Haridwar').trim() || 'Haridwar';
    if (plant === 'ALL' || tsMs === null) return null;
    const id = String(idRaw || `${partyRaw}-${fallbackSeq}`).trim();
    const ageMinutes = Math.max(0, Math.floor((params.nowMs - tsMs) / 60000));
    return { id, plant, party: shortPartyLabel(partyRaw), ageMinutes, istDate: toIstDateKey(tsMs) };
  };

  const hasLinkedGrn = (inw: Record<string, unknown>): boolean =>
    grnList.some(
      (g) =>
        (inw.iqcReportNo && g.sourceIqcReportNo && g.sourceIqcReportNo === inw.iqcReportNo) ||
        (inw.challanNo &&
          g.invoiceChallanNo &&
          String(g.invoiceChallanNo).trim().toLowerCase() === String(inw.challanNo).trim().toLowerCase() &&
          String(g.supplierCustomer || '').trim().toLowerCase() === String(inw.partyName || '').trim().toLowerCase() &&
          matchesUnit(String(g.plant || ''), String(inw.plant || '')))
    );

  const iqcPendingItems: PendingReminderItem[] = [];
  const grnPendingItems: PendingReminderItem[] = [];
  inwards.forEach((inw, idx) => {
    const status = String(inw.status || '');
    const iqcStatus = String(inw.iqcStatus || 'Pending');
    if (status === 'Pending IQC Inspection' || iqcStatus === 'Pending' || iqcStatus === 'In-Progress') {
      const item = toItem(inw.srNo, inw.plant, inw.partyName, parseIstTimestampMs(inw.createdAt, inw.receivingDate || inw.date, inw.inTime), idx);
      if (item) iqcPendingItems.push(item);
    } else if (
      (iqcStatus === 'Passed' || iqcStatus === 'Accepted' || iqcStatus === 'Part Accepted') &&
      status !== 'GRN Created - In Stores' &&
      !hasLinkedGrn(inw)
    ) {
      const matchedIqc = iqcReports.find(
        (r) =>
          (inw.iqcReportNo && r.reportNo === inw.iqcReportNo) ||
          (r.inwardSrNo && r.inwardSrNo === inw.srNo)
      );
      const ts = parseIstTimestampMs(
        matchedIqc?.generatedAt || inw.createdAt,
        matchedIqc?.inspectionDate || matchedIqc?.date || inw.receivingDate || inw.date,
        matchedIqc?.inspectionTime || inw.inTime
      );
      const item = toItem(inw.srNo, inw.plant, inw.partyName, ts, idx);
      if (item) grnPendingItems.push(item);
    }
  });

  const priorityPendingItems: PendingReminderItem[] = [];
  grnList.forEach((grn, idx) => {
    const iqcStatus = String(grn.iqcStatus || '');
    if (iqcStatus !== 'Accepted' && iqcStatus !== 'Passed' && iqcStatus !== 'Part Accepted') return;
    const hasPrio = priorities.some((p) => p.grnNo === grn.grnNo);
    const hasJc = jobCards.some((j) => j.sourceGrnNo === grn.grnNo);
    if (!hasPrio && !hasJc) {
      const item = toItem(grn.grnNo, grn.plant, grn.supplierCustomer, parseIstTimestampMs(undefined, grn.receivedDate || grn.date), idx);
      if (item) priorityPendingItems.push(item);
    }
  });

  const mrnIssueItems: PendingReminderItem[] = [];
  const mrnReceiptItems: PendingReminderItem[] = [];
  requisitions.forEach((req, idx) => {
    if (req.status === 'Pending Store Issue' || req.status === 'DEMAND_RAISED_TO_STORE' || req.status === 'Partially Issued') {
      const item = toItem(req.mrnNo, req.plant, req.customer, parseIstTimestampMs(req.requestedAt, req.date, req.time), idx);
      if (item) mrnIssueItems.push(item);
    } else if (req.status === 'Dispatched by Store') {
      const item = toItem(req.mrnNo, req.plant, req.customer, parseIstTimestampMs(req.storeIssuedTimestamp, req.date, req.time), idx);
      if (item) mrnReceiptItems.push(item);
    }
  });

  const fpaPendingItems: PendingReminderItem[] = [];
  jobCards.forEach((jc, idx) => {
    if ((jc.status === 'Open' || jc.status === 'In Process') && (!jc.fpaStatus || jc.fpaStatus === 'Pending')) {
      const item = toItem(jc.jobCardNo, jc.plant, jc.customer, parseIstTimestampMs(jc.createdAt, jc.issueDate, jc.issueTime), idx);
      if (item) fpaPendingItems.push(item);
    }
  });

  const packingPendingItems: PendingReminderItem[] = [];
  const pdiPendingItems: PendingReminderItem[] = [];
  qualityReleases.forEach((rel, idx) => {
    const passedQty = Number(rel.passedQty || 0);
    if (passedQty > 0) {
      const packedSum = packingSlips
        .filter((s) => s.oqcReleaseId === rel.releaseId)
        .reduce((acc, s) => acc + Number(s.packedQty || 0), 0);
      if (packedSum < passedQty) {
        const item = toItem(rel.releaseId, rel.plant, rel.customer, parseIstTimestampMs(rel.createdAt || rel.generatedTimestamp, rel.date), idx);
        if (item) packingPendingItems.push(item);
      }
    }
    if (rel.pdiStatus === 'Awaiting PDI') {
      const item = toItem(rel.releaseId, rel.plant, rel.customer, parseIstTimestampMs(rel.createdAt || rel.generatedTimestamp, rel.date), idx);
      if (item) pdiPendingItems.push(item);
    }
  });

  const fgPendingItems: PendingReminderItem[] = [];
  packingSlips.forEach((slip, idx) => {
    if (slip.fgStatus !== 'Dispatched') {
      const rel = qualityReleases.find((r) => r.releaseId === slip.oqcReleaseId);
      if (!rel || rel.pdiStatus === 'Cleared for Invoicing') {
        const item = toItem(slip.slipNo, slip.plant, slip.customer, parseIstTimestampMs(undefined, slip.date), idx);
        if (item) fgPendingItems.push(item);
      }
    }
  });

  const queues: PendingQueueSpec[] = [
    { queueKey: 'IQC_PENDING', stageLabel: 'IQC Pending', targetTab: 'qa', targetSubTab: 'IQC', nextModuleId: 'qa', nextSubTabId: 'IQC', items: iqcPendingItems },
    { queueKey: 'GRN_PENDING', stageLabel: 'GRN Pending', targetTab: 'stores', targetSubTab: 'PENDING', nextModuleId: 'stores', nextSubTabId: 'PENDING', items: grnPendingItems },
    { queueKey: 'PRIORITY_PENDING', stageLabel: 'Priority Due', targetTab: 'dashboard', targetSubTab: 'OPERATIONS', items: priorityPendingItems },
    { queueKey: 'MRN_ISSUE_PENDING', stageLabel: 'Demand Due', targetTab: 'stores', targetSubTab: 'ISSUES', nextModuleId: 'stores', nextSubTabId: 'ISSUES', items: mrnIssueItems },
    { queueKey: 'MRN_RECEIPT_PENDING', stageLabel: 'Receipt Due', targetTab: 'jobcards', targetSubTab: 'REQUISITIONS', nextModuleId: 'jobcards', nextSubTabId: 'REQUISITIONS', items: mrnReceiptItems },
    { queueKey: 'FPA_PENDING', stageLabel: 'FPA Pending', targetTab: 'qa', targetSubTab: 'FPA', nextModuleId: 'qa', nextSubTabId: 'FPA', items: fpaPendingItems },
    { queueKey: 'PACKING_PENDING', stageLabel: 'Packing Due', targetTab: 'packing', targetSubTab: 'oqc_queue', nextModuleId: 'packing', nextSubTabId: 'oqc_queue', items: packingPendingItems },
    { queueKey: 'PDI_PENDING', stageLabel: 'PDI Pending', targetTab: 'qa', targetSubTab: 'PDI', nextModuleId: 'qa', nextSubTabId: 'PDI', items: pdiPendingItems },
    { queueKey: 'FG_DISPATCH_PENDING', stageLabel: 'FG Ready', targetTab: 'stores', targetSubTab: 'FG_DISPATCH', nextModuleId: 'stores', nextSubTabId: 'FG_DISPATCH', items: fgPendingItems },
  ];

  let remindersDispatched = 0;
  let sentDevices = 0;
  let stateChanged = false;
  const seenPlantKeys = new Set<string>();

  for (const q of queues) {
    const byPlant = new Map<string, PendingReminderItem[]>();
    for (const item of q.items) {
      const list = byPlant.get(item.plant) || [];
      list.push(item);
      byPlant.set(item.plant, list);
    }

    for (const [plant, list] of byPlant.entries()) {
      const stateKey = `${plant}:${q.queueKey}`;
      seenPlantKeys.add(stateKey);

      const activeIds = new Set(list.map((it) => it.id));
      const prevState = (reminderState[stateKey] as QueueReminderState | undefined) || {};
      const prunedFiveHourIds = (prevState.fiveHourIds || []).filter((id) => activeIds.has(id));
      if (prunedFiveHourIds.length !== (prevState.fiveHourIds || []).length) {
        reminderState[stateKey] = { ...prevState, fiveHourIds: prunedFiveHourIds };
        stateChanged = true;
      }

      const fiveHourDue =
        isDaytimeShift &&
        list.some(
          (it) =>
            it.ageMinutes >= FIVE_HOUR_THRESHOLD_MINS &&
            it.istDate === todayIstDate &&
            !prunedFiveHourIds.includes(it.id)
        );
      const morningDue =
        isMorningDigestWindow &&
        prevState.lastMorningDate !== todayIstDate &&
        list.some((it) => it.istDate < todayIstDate);

      if (!params.force && !fiveHourDue && !morningDue) {
        continue;
      }

      const recipientUserIds = new Set<string>();
      const stageWorkerIds: string[] = [];
      for (const u of params.activeUsers) {
        if (!matchesUnit(u.plant, plant)) continue;
        if (u.role === 'PLANT_HEAD') {
          recipientUserIds.add(u.id);
        } else if (
          q.nextModuleId &&
          u.role !== 'SUPER_ADMIN' &&
          u.role !== 'DIRECTOR' &&
          hasSubAccess(u, q.nextModuleId, q.nextSubTabId)
        ) {
          recipientUserIds.add(u.id);
          stageWorkerIds.push(u.id);
        }
      }

      if (recipientUserIds.size === 0) continue;

      const allStageWorkersAbsent =
        stageWorkerIds.length > 0 && stageWorkerIds.every((id) => absentTodayByUserId.has(id));

      const relevantItems = morningDue
        ? list.filter((it) => it.istDate < todayIstDate || it.ageMinutes >= FIVE_HOUR_THRESHOLD_MINS)
        : list.filter((it) => it.ageMinutes >= FIVE_HOUR_THRESHOLD_MINS);
      const displayPool = relevantItems.length > 0 ? relevantItems : list;
      const sorted = [...displayPool].sort((a, b) => b.ageMinutes - a.ageMinutes);
      const visibleLines = sorted.slice(0, 4).map((it) => `${it.party} — ${formatHoursAgoLabel(it.ageMinutes)}`);
      if (sorted.length > 4) {
        visibleLines.push(`+${sorted.length - 4} more pending`);
      }
      if (allStageWorkersAbsent) {
        const absentName = absentTodayByUserId.get(stageWorkerIds[0])?.name || 'Role Staff';
        visibleLines.push(`Backup Needed: ${absentName} Absent`);
      }

      const tabParam = `&tab=${encodeURIComponent(q.targetTab)}`;
      const subParam = q.targetSubTab ? `&subtab=${encodeURIComponent(q.targetSubTab)}` : '';
      const pushMessage = JSON.stringify({
        title: `${q.stageLabel} (${sorted.length})`,
        body: visibleLines.join('\n'),
        icon: '/icons/notif-spacer-192x192.png',
        badge: '/icons/badge-96x96.png',
        tag: `reminder-${q.queueKey.toLowerCase()}-${plant.toLowerCase()}`,
        url: `/?page=portal${tabParam}${subParam}`,
        plant,
      });

      const res = await dispatchPushToRecipients({
        adminClient: params.adminClient,
        recipientUserIds,
        pushMessage,
      });

      if (res.sent > 0) {
        remindersDispatched += 1;
        sentDevices += res.sent;
        const nextFiveHourIds = Array.from(
          new Set([
            ...prunedFiveHourIds,
            ...list.filter((it) => it.ageMinutes >= FIVE_HOUR_THRESHOLD_MINS).map((it) => it.id),
          ])
        );
        reminderState[stateKey] = {
          fiveHourIds: nextFiveHourIds,
          lastMorningDate: morningDue ? todayIstDate : prevState.lastMorningDate,
        };
        stateChanged = true;
      }
    }
  }

  for (const existingKey of Object.keys(reminderState)) {
    if (!existingKey.startsWith('__') && !seenPlantKeys.has(existingKey)) {
      delete reminderState[existingKey];
      stateChanged = true;
    }
  }

  if (stateChanged) {
    await params.adminClient.from('pk_portal_state').upsert(
      {
        key: 'pk_push_reminder_state',
        data: reminderState,
        updated_at: new Date(params.nowMs).toISOString(),
        updated_by: 'push-notify-cron',
      },
      { onConflict: 'key' }
    );
  }

  return { queuesChecked: queues.length, remindersDispatched, sentDevices };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:info@paintking.in';

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return new Response(JSON.stringify({ error: 'Missing Supabase server credentials' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!vapidPublicKey || !vapidPrivateKey) {
      return new Response(JSON.stringify({ skipped: true, reason: 'VAPID keys not configured yet' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bodyJson = (await req.json().catch(() => ({}))) as NotifyPayload;
    const action = bodyJson.action || 'notify_workflow';

    const cronSecret = (Deno.env.get('PUSH_CRON_SECRET') ?? '').trim();
    const callerCronHeader = (req.headers.get('x-cron-secret') ?? '').trim();
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const isAuthorizedCron =
      action === 'run_pending_reminders' &&
      ((cronSecret.length > 0 && callerCronHeader === cronSecret) ||
        (token.length > 0 && token === serviceRoleKey));

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: usersData, error: usersErr } = await adminClient
      .from('pk_portal_users')
      .select('id, email, full_name, role, role_title, plant, allowed_modules, is_active')
      .eq('is_active', true);

    if (usersErr || !usersData) {
      return new Response(JSON.stringify({ error: 'Failed to load active users' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const activeUsers = usersData as PortalUserRow[];
    let actor: PortalUserRow | undefined;

    if (!isAuthorizedCron) {
      if (!token) {
        return new Response(JSON.stringify({ error: 'Missing Authorization Bearer token' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const {
        data: { user: authUser },
        error: authErr,
      } = await adminClient.auth.getUser(token);

      if (authErr || !authUser) {
        return new Response(JSON.stringify({ error: authErr?.message || 'Unauthorized session' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      actor = activeUsers.find((u) => u.id === authUser.id);
      if (!actor) {
        return new Response(JSON.stringify({ error: 'User profile is inactive' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    if (action === 'run_pending_reminders') {
      if (!isAuthorizedCron && actor?.role !== 'SUPER_ADMIN') {
        return new Response(JSON.stringify({ error: 'Super Admin or Cron secret required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
      const summary = await runPendingReminders({
        adminClient,
        activeUsers,
        nowMs: Date.now(),
        force: Boolean(bodyJson.force && actor?.role === 'SUPER_ADMIN'),
      });
      return new Response(JSON.stringify({ ok: true, ...summary }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!actor) {
      return new Response(JSON.stringify({ error: 'Unauthorized actor' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'register_subscription') {
      const endpoint = String(bodyJson.endpoint || '').trim();
      const p256dh = String(bodyJson.p256dh || '').trim();
      const auth = String(bodyJson.auth || '').trim();
      if (!endpoint || !p256dh || !auth) {
        return new Response(JSON.stringify({ error: 'Incomplete push subscription payload' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { error: upsertErr } = await adminClient.from('pk_push_subscriptions').upsert(
        {
          user_id: actor.id,
          endpoint,
          p256dh,
          auth,
          plant: actor.plant || 'ALL',
          role: actor.role || 'OPERATOR',
          user_agent: String(bodyJson.userAgent || '').slice(0, 240),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' }
      );
      if (upsertErr) {
        return new Response(JSON.stringify({ error: upsertErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true, userId: actor.id }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'unregister_subscription') {
      const endpoint = String(bodyJson.endpoint || '').trim();
      if (endpoint) {
        await adminClient
          .from('pk_push_subscriptions')
          .delete()
          .eq('user_id', actor.id)
          .eq('endpoint', endpoint);
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'list_subscriptions') {
      if (actor.role !== 'SUPER_ADMIN') {
        return new Response(JSON.stringify({ error: 'Super Admin only' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: subRows, error: subErr } = await adminClient
        .from('pk_push_subscriptions')
        .select('user_id');
      if (subErr) {
        return new Response(JSON.stringify({ error: subErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const countsByUser: Record<string, number> = {};
      for (const row of (subRows || []) as Array<{ user_id: string }>) {
        if (row?.user_id) {
          countsByUser[row.user_id] = (countsByUser[row.user_id] || 0) + 1;
        }
      }
      return new Response(JSON.stringify({ countsByUser }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    if (action === 'notify_presence_self') {
      const empId = String(bodyJson.empId || '').trim();
      const status: 'ABSENT' | 'ON_LEAVE' = bodyJson.presenceStatus === 'ON_LEAVE' ? 'ON_LEAVE' : 'ABSENT';
      const dateKey = String(bodyJson.dateKey || toIstDateKey(Date.now())).trim();
      if (!empId || bodyJson.inOfficeVerified !== true) {
        return new Response(JSON.stringify({ sent: 0, skipped: true, reason: 'In-office GPS verification required' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const dismissedToday = await loadDismissedPresenceUserIdsToday(adminClient, dateKey, [actor.id]);
      if (dismissedToday.has(actor.id)) {
        return new Response(JSON.stringify({ sent: 0, dismissed: true }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: stateRow } = await adminClient
        .from('pk_portal_state')
        .select('data')
        .eq('key', 'pk_push_reminder_state')
        .maybeSingle();

      const reminderState: Record<string, unknown> =
        stateRow?.data && typeof stateRow.data === 'object' && !Array.isArray(stateRow.data)
          ? { ...(stateRow.data as Record<string, unknown>) }
          : {};
      const prevPresence = reminderState.__presenceSelf as PresenceSelfReminderState | undefined;
      const sentKeys =
        prevPresence?.date === dateKey && Array.isArray(prevPresence.sentKeys)
          ? [...prevPresence.sentKeys]
          : [];
      const sig = `${actor.id}:${status}`;

      if (!bodyJson.force && sentKeys.includes(sig)) {
        return new Response(JSON.stringify({ sent: 0, alreadySentToday: true }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const pushMessage = buildPresencePushPayload({
        userId: actor.id,
        empId,
        status,
        dateKey,
        plant: actor.plant,
        targetTab: bodyJson.targetTab,
      });

      const res = await dispatchPushToRecipients({
        adminClient,
        recipientUserIds: new Set([actor.id]),
        pushMessage,
      });

      if (res.sent > 0) {
        if (!sentKeys.includes(sig)) sentKeys.push(sig);
        reminderState.__presenceSelf = { date: dateKey, sentKeys };
        await adminClient.from('pk_portal_state').upsert(
          {
            key: 'pk_push_reminder_state',
            data: reminderState,
            updated_at: new Date().toISOString(),
            updated_by: 'push-notify-presence',
          },
          { onConflict: 'key' }
        );
      }

      return new Response(JSON.stringify({ sent: res.sent, devices: res.devices }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let recipientUserIds = new Set<string>();
    let targetDisplayName: string | undefined;
    let targetPlant: string | undefined;
    let targetRole: string | undefined;

    if (action === 'test_self') {
      recipientUserIds.add(actor.id);
      targetDisplayName = actor.full_name;
      targetPlant = actor.plant;
      targetRole = actor.role;
    } else if (action === 'test_user') {
      if (actor.role !== 'SUPER_ADMIN') {
        return new Response(JSON.stringify({ error: 'Super Admin only' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const target = activeUsers.find((u) => u.id === bodyJson.targetUserId);
      if (!target) {
        return new Response(JSON.stringify({ error: 'Target active user not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      targetDisplayName = target.full_name;
      targetPlant = target.plant;
      targetRole = target.role;
      recipientUserIds.add(target.id);
    } else {
      const eventPlant = bodyJson.plant || actor.plant || 'ALL';
      const actorIsNonAdmin =
        actor.role !== 'SUPER_ADMIN' &&
        actor.role !== 'DIRECTOR' &&
        actor.role !== 'PLANT_HEAD';

      // Rule 1: Notify all active Plant Heads in this Plant (except actor themselves)
      for (const u of activeUsers) {
        if (u.id === actor.id) continue;
        if (!matchesUnit(u.plant, eventPlant)) continue;
        if (u.role === 'PLANT_HEAD') {
          recipientUserIds.add(u.id);
        }
      }

      // Rule 2: Notify Next-Stage Workers (skipping actor & same-owner Inward-to-GRN pipelines)
      const nextModuleId = bodyJson.nextModuleId;
      const nextSubTabId = bodyJson.nextSubTabId;
      const absentNamesForStage: string[] = [];
      let matchedStageWorkersCount = 0;
      let presentStageWorkersCount = 0;

      if (nextModuleId) {
        const actorOwnsNext = Boolean(
          actorIsNonAdmin &&
            nextModuleId &&
            hasSubAccess(actor, nextModuleId, nextSubTabId)
        );
        const actorOwnsFullInwardToGrn = Boolean(
          actorIsNonAdmin &&
            bodyJson.inwardToGrnGuard &&
            handlesFullInwardToGrn(actor)
        );

        if (!actorOwnsNext && !actorOwnsFullInwardToGrn) {
          const absentTodayByUserId = await loadAbsentLinkedUsersToday(
            adminClient,
            toIstDateKey(Date.now())
          );
          for (const u of activeUsers) {
            if (u.id === actor.id) continue;
            if (!matchesUnit(u.plant, eventPlant)) continue;
            if (u.role === 'SUPER_ADMIN' || u.role === 'DIRECTOR' || u.role === 'PLANT_HEAD') {
              continue; // Plant Heads already notified above
            }
            if (hasSubAccess(u, nextModuleId, nextSubTabId)) {
              matchedStageWorkersCount += 1;
              recipientUserIds.add(u.id);
              const absentInfo = absentTodayByUserId.get(u.id);
              if (absentInfo) {
                absentNamesForStage.push(absentInfo.name);
              } else {
                presentStageWorkersCount += 1;
              }
            }
          }
          // If all matched stage role-holders are absent today, ensure Directors also get backup notice
          if (matchedStageWorkersCount > 0 && presentStageWorkersCount === 0) {
            for (const u of activeUsers) {
              if (u.id !== actor.id && u.role === 'DIRECTOR' && matchesUnit(u.plant, eventPlant)) {
                recipientUserIds.add(u.id);
              }
            }
          }
        }
      }

      if (matchedStageWorkersCount > 0 && presentStageWorkersCount === 0 && absentNamesForStage.length > 0 && bodyJson.body) {
        bodyJson.body = `${bodyJson.body}\nBackup: ${absentNamesForStage[0]} Absent Today`;
      }
    }

    if (recipientUserIds.size === 0) {
      return new Response(JSON.stringify({ sent: 0, recipients: 0 }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const tabParam = bodyJson.targetTab ? `&tab=${encodeURIComponent(bodyJson.targetTab)}` : '';
    const subParam = bodyJson.targetSubTab ? `&subtab=${encodeURIComponent(bodyJson.targetSubTab)}` : '';
    const targetUrl = `/?page=portal${tabParam}${subParam}`;

    const unitTag = targetPlant && targetPlant !== 'ALL' ? `${targetPlant} Unit` : 'All Units';
    const roleTag = targetRole ? targetRole.replace(/_/g, ' ') : 'Staff';
    const shortRole = roleTag.length > 8 ? roleTag.split(' ')[0] : roleTag;
    const defaultTestTitle = targetDisplayName
      ? `Alerts On • ${shortRole}`
      : 'PaintKing Update';
    const defaultTestBody = targetDisplayName
      ? `${targetDisplayName}\n${unitTag}`
      : 'New update recorded in PaintKing ERP.';

    const pushMessage = JSON.stringify({
      title: bodyJson.title || defaultTestTitle,
      body: bodyJson.body || defaultTestBody,
      icon: '/icons/notif-spacer-192x192.png',
      badge: '/icons/badge-96x96.png',
      tag: bodyJson.tag || `${bodyJson.eventType || action}-${Date.now()}`,
      url: targetUrl,
      plant: bodyJson.plant || targetPlant || actor.plant || 'ALL',
    });

    const result = await dispatchPushToRecipients({
      adminClient,
      recipientUserIds,
      pushMessage,
    });

    return new Response(
      JSON.stringify({
        sent: result.sent,
        devices: result.devices,
        recipients: recipientUserIds.size,
        targetName: targetDisplayName,
        cleaned: result.cleaned,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
