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
  action?: 'notify_workflow' | 'test_self' | 'list_subscription_summary' | 'admin_test_event';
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
  targetUserId?: string;
  deliveryMode?: 'direct_target' | 'simulate_workflow';
}

interface PushSubSummaryRow {
  user_id: string;
  user_agent: string | null;
  updated_at: string | null;
}

interface RoutingExplanation {
  wouldRoute: boolean;
  reason: string;
}

function summarizeUserAgent(ua: string | null | undefined): string {
  if (!ua) return 'Registered Browser';
  const lower = ua.toLowerCase();
  const os = lower.includes('android')
    ? 'Android'
    : lower.includes('iphone') || lower.includes('ipad')
      ? 'iOS'
      : lower.includes('windows')
        ? 'Windows'
        : lower.includes('mac os')
          ? 'macOS'
          : 'Device';
  const browser = lower.includes('edg/')
    ? 'Edge'
    : lower.includes('chrome')
      ? 'Chrome'
      : lower.includes('safari')
        ? 'Safari'
        : lower.includes('firefox')
          ? 'Firefox'
          : 'Browser';
  return `${os} • ${browser}`;
}

function computeWorkflowRecipients(
  activeUsers: PortalUserRow[],
  actor: PortalUserRow,
  payload: NotifyPayload,
  options?: { bypassActorSelfSuppress?: boolean }
): Set<string> {
  const recipientUserIds = new Set<string>();
  const bypassSelf = Boolean(options?.bypassActorSelfSuppress);
  const eventPlant = payload.plant || actor.plant || 'ALL';
  const actorIsNonAdmin =
    actor.role !== 'SUPER_ADMIN' &&
    actor.role !== 'DIRECTOR' &&
    actor.role !== 'PLANT_HEAD';

  // Rule 1: Notify all active Plant Heads in this Plant (except actor themselves unless bypassed)
  for (const u of activeUsers) {
    if (!bypassSelf && u.id === actor.id) continue;
    if (!matchesUnit(u.plant, eventPlant)) continue;
    if (u.role === 'PLANT_HEAD') {
      recipientUserIds.add(u.id);
    }
  }

  // Rule 2: Notify Next-Stage Workers (skipping actor & same-owner Inward-to-GRN pipelines)
  const nextModuleId = payload.nextModuleId;
  const nextSubTabId = payload.nextSubTabId;

  if (nextModuleId) {
    const actorOwnsNext = Boolean(
      !bypassSelf &&
        actorIsNonAdmin &&
        hasSubAccess(actor, nextModuleId, nextSubTabId)
    );
    const actorOwnsFullInwardToGrn = Boolean(
      !bypassSelf &&
        actorIsNonAdmin &&
        payload.inwardToGrnGuard &&
        handlesFullInwardToGrn(actor)
    );

    if (!actorOwnsNext && !actorOwnsFullInwardToGrn) {
      for (const u of activeUsers) {
        if (!bypassSelf && u.id === actor.id) continue;
        if (!matchesUnit(u.plant, eventPlant)) continue;
        if (u.role === 'SUPER_ADMIN' || u.role === 'DIRECTOR' || u.role === 'PLANT_HEAD') {
          continue; // Plant Heads already notified above
        }
        if (hasSubAccess(u, nextModuleId, nextSubTabId)) {
          recipientUserIds.add(u.id);
        }
      }
    }
  }

  return recipientUserIds;
}

function explainTargetUserRouting(
  targetUser: PortalUserRow | undefined,
  payload: NotifyPayload
): RoutingExplanation {
  if (!targetUser) {
    return { wouldRoute: false, reason: 'Target user not found or inactive.' };
  }
  const eventPlant = payload.plant || targetUser.plant || 'ALL';
  if (!matchesUnit(targetUser.plant, eventPlant)) {
    return {
      wouldRoute: false,
      reason: `Plant mismatch (User: ${targetUser.plant}, Event: ${eventPlant})`,
    };
  }
  if (targetUser.role === 'PLANT_HEAD') {
    return {
      wouldRoute: true,
      reason: `Plant Head receives all workflow alerts in ${eventPlant} Unit`,
    };
  }
  if (targetUser.role === 'SUPER_ADMIN' || targetUser.role === 'DIRECTOR') {
    return {
      wouldRoute: false,
      reason: `${targetUser.role} is excluded from floor stage auto-notifications`,
    };
  }
  if (!payload.nextModuleId) {
    return {
      wouldRoute: false,
      reason: 'Plant Head-only stage alert (no next-stage worker route)',
    };
  }
  const scopeLabel = payload.nextSubTabId
    ? `${payload.nextModuleId}:${payload.nextSubTabId}`
    : payload.nextModuleId;
  if (hasSubAccess(targetUser, payload.nextModuleId, payload.nextSubTabId)) {
    return {
      wouldRoute: true,
      reason: `Matches live production route (${scopeLabel})`,
    };
  }
  return {
    wouldRoute: false,
    reason: `Not in production route (requires ${scopeLabel})`,
  };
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

    const hasVapidKeys = Boolean(vapidPublicKey && vapidPrivateKey);

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing Authorization Bearer token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: authUser },
      error: authErr,
    } = await callerClient.auth.getUser();

    if (authErr || !authUser) {
      return new Response(JSON.stringify({ error: 'Unauthorized session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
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
    const actor = activeUsers.find((u) => u.id === authUser.id);
    if (!actor) {
      return new Response(JSON.stringify({ error: 'User profile is inactive' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bodyJson = (await req.json()) as NotifyPayload;
    const action = bodyJson.action || 'notify_workflow';

    if (action === 'list_subscription_summary') {
      if (actor.role !== 'SUPER_ADMIN') {
        return new Response(JSON.stringify({ error: 'Super Admin access required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: subSummaryRows, error: subSummaryErr } = await adminClient
        .from('pk_push_subscriptions')
        .select('user_id, user_agent, updated_at')
        .order('updated_at', { ascending: false });

      if (subSummaryErr) {
        return new Response(JSON.stringify({ error: subSummaryErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const subscriptionsByUser: Record<
        string,
        { deviceCount: number; lastUpdatedAt: string | null; devices: string[] }
      > = {};

      for (const row of (subSummaryRows || []) as PushSubSummaryRow[]) {
        const existing = subscriptionsByUser[row.user_id] || {
          deviceCount: 0,
          lastUpdatedAt: row.updated_at || null,
          devices: [],
        };
        existing.deviceCount += 1;
        if (row.updated_at && (!existing.lastUpdatedAt || row.updated_at > existing.lastUpdatedAt)) {
          existing.lastUpdatedAt = row.updated_at;
        }
        const label = summarizeUserAgent(row.user_agent);
        if (existing.devices.length < 5 && !existing.devices.includes(label)) {
          existing.devices.push(label);
        }
        subscriptionsByUser[row.user_id] = existing;
      }

      return new Response(
        JSON.stringify({
          functionVersion: 2,
          vapidConfigured: hasVapidKeys,
          subscriptionsByUser,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    if (!hasVapidKeys) {
      return new Response(JSON.stringify({ skipped: true, reason: 'VAPID keys not configured yet' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    let recipientUserIds = new Set<string>();
    let targetUser: PortalUserRow | undefined;
    let routingCheck: RoutingExplanation | null = null;

    if (action === 'test_self') {
      recipientUserIds.add(actor.id);
    } else if (action === 'admin_test_event') {
      if (actor.role !== 'SUPER_ADMIN') {
        return new Response(JSON.stringify({ error: 'Super Admin access required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (bodyJson.targetUserId) {
        targetUser = activeUsers.find((u) => u.id === bodyJson.targetUserId);
        if (!targetUser) {
          return new Response(JSON.stringify({ error: 'Target staff account not found or is suspended' }), {
            status: 404,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        routingCheck = explainTargetUserRouting(targetUser, bodyJson);
      }

      const mode = bodyJson.deliveryMode || 'direct_target';
      if (mode === 'direct_target') {
        if (!targetUser) {
          return new Response(JSON.stringify({ error: 'targetUserId is required for direct test' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        recipientUserIds.add(targetUser.id);
      } else {
        recipientUserIds = computeWorkflowRecipients(activeUsers, actor, bodyJson, {
          bypassActorSelfSuppress: true,
        });
      }
    } else {
      recipientUserIds = computeWorkflowRecipients(activeUsers, actor, bodyJson);
    }

    const recipientNames = Array.from(recipientUserIds)
      .map((id) => activeUsers.find((u) => u.id === id)?.full_name)
      .filter((name): name is string => Boolean(name));

    if (recipientUserIds.size === 0) {
      return new Response(
        JSON.stringify({
          functionVersion: 2,
          sent: 0,
          devices: 0,
          recipients: 0,
          recipientNames: [],
          targetUserIncluded: false,
          wouldRouteInProduction: routingCheck?.wouldRoute ?? false,
          routingReason: routingCheck?.reason ?? 'No matching recipients for this event and unit.',
          cleaned: 0,
          failures: [],
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const { data: subsData, error: subsErr } = await adminClient
      .from('pk_push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .in('user_id', Array.from(recipientUserIds));

    if (subsErr || !subsData || subsData.length === 0) {
      return new Response(
        JSON.stringify({
          functionVersion: 2,
          sent: 0,
          devices: 0,
          recipients: recipientUserIds.size,
          recipientNames,
          targetUserIncluded: targetUser ? recipientUserIds.has(targetUser.id) : false,
          wouldRouteInProduction: routingCheck?.wouldRoute ?? false,
          routingReason: routingCheck?.reason ?? null,
          cleaned: 0,
          failures: [],
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const subscriptions = subsData as PushSubRow[];
    const tabParam = bodyJson.targetTab ? `&tab=${encodeURIComponent(bodyJson.targetTab)}` : '';
    const subParam = bodyJson.targetSubTab ? `&subtab=${encodeURIComponent(bodyJson.targetSubTab)}` : '';
    const targetUrl = `/?page=portal${tabParam}${subParam}`;

    const pushMessage = JSON.stringify({
      title: bodyJson.title || 'PaintKing Operations Update',
      body: bodyJson.body || 'New update recorded in PaintKing ERP.',
      tag: bodyJson.tag || `${bodyJson.eventType || 'pk-erp'}-${Date.now()}`,
      url: targetUrl,
      plant: bodyJson.plant || actor.plant || 'ALL',
    });

    const staleEndpoints: string[] = [];
    const failures: Array<{ statusCode: number; message: string }> = [];
    let sentCount = 0;

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            pushMessage,
            { TTL: 86400, urgency: 'high' }
          );
          sentCount += 1;
        } catch (err: unknown) {
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          const message = err instanceof Error ? err.message : 'Push delivery failed';
          if (statusCode === 404 || statusCode === 410) {
            staleEndpoints.push(sub.endpoint);
          } else {
            console.warn('[push-notify] send failed:', err);
          }
          failures.push({ statusCode, message });
        }
      })
    );

    if (staleEndpoints.length > 0) {
      await adminClient.from('pk_push_subscriptions').delete().in('endpoint', staleEndpoints);
    }

    return new Response(
      JSON.stringify({
        functionVersion: 2,
        sent: sentCount,
        devices: subscriptions.length,
        recipients: recipientUserIds.size,
        recipientNames,
        targetUserIncluded: targetUser ? recipientUserIds.has(targetUser.id) : false,
        wouldRouteInProduction: routingCheck?.wouldRoute ?? false,
        routingReason: routingCheck?.reason ?? null,
        cleaned: staleEndpoints.length,
        failures,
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
