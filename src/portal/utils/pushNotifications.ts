import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { PortalUserAccount, UserProfile } from '../types/portalTypes';
import { canAccessModuleSubTab } from './portalAuth';

// VAPID public key (safe to ship in browser; matching private key stays in Supabase Secrets)
const DEFAULT_VAPID_PUBLIC_KEY =
  'BJYQSJHLyafuplwosUD5ALUzGlL9fcJSN4na6l7_aXWtmBCkF34RrgW_ZE96hchOoyJMsyBZOMVtR5Jy4RwYWfI';

function getVapidPublicKey(): string {
  const envKey = (import.meta as ImportMeta & { env?: { VITE_VAPID_PUBLIC_KEY?: string } }).env
    ?.VITE_VAPID_PUBLIC_KEY;
  return (envKey || DEFAULT_VAPID_PUBLIC_KEY).trim();
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) return existing;
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export async function persistPushSubscriptionForUser(user: UserProfile): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isWebPushSupported()) {
    return { ok: false, error: 'Push notifications are not supported on this browser.' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, error: 'Notification permission not granted.' };
  }

  const reg = (await getActiveServiceWorkerRegistration()) || (await navigator.serviceWorker.ready.catch(() => null));
  if (!reg || !reg.pushManager) {
    return { ok: false, error: 'Service worker push manager is unavailable.' };
  }

  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const appServerKey = urlBase64ToUint8Array(getVapidPublicKey());
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const subJson = sub.toJSON();
    const endpoint = sub.endpoint;
    const p256dh = subJson.keys?.p256dh;
    const auth = subJson.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      return { ok: false, error: 'Incomplete browser push subscription keys.' };
    }

    const { error } = await supabase.from('pk_push_subscriptions').upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh,
        auth,
        plant: user.assignedPlant || user.plant || 'ALL',
        role: user.role,
        user_agent: navigator.userAgent.slice(0, 240),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' }
    );

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to register device push subscription.',
    };
  }
}

export interface WorkflowPushNotificationInput {
  eventType: string;
  plant?: string;
  title: string;
  body: string;
  targetTab: string;
  targetSubTab?: string;
  nextModuleId?: string;
  nextSubTabId?: string;
  currentModuleId?: string;
  currentSubTabId?: string;
  inwardToGrnGuard?: boolean;
  tag?: string;
}

/**
 * Fires server-side WhatsApp-style Web Push to Plant Head + Next-Stage staff (non-blocking).
 * Recipient filtering (self-suppress + Inward-to-GRN single-owner rule) runs inside push-notify.
 */
export function dispatchWorkflowPushNotification(payload: WorkflowPushNotificationInput): void {
  void supabase.functions
    .invoke('push-notify', {
      body: {
        action: 'notify_workflow',
        ...payload,
      },
    })
    .catch(() => undefined);
}

function isEdgeFunctionMissingError(message: string | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to send a request to the edge function') ||
    lower.includes('requested function was not found') ||
    lower.includes('404')
  );
}

export async function sendSelfTestPushNotification(): Promise<{
  ok: boolean;
  sent?: number;
  skipped?: boolean;
  error?: string;
}> {
  try {
    const { data, error } = await supabase.functions.invoke('push-notify', {
      body: { action: 'test_self' },
    });
    if (error) {
      return {
        ok: false,
        error: isEdgeFunctionMissingError(error.message)
          ? 'push-notify Edge Function not deployed yet (run: npx supabase functions deploy push-notify --no-verify-jwt)'
          : error.message,
      };
    }
    if (data && typeof data === 'object' && 'skipped' in data && data.skipped) {
      return { ok: false, skipped: true, error: String((data as { reason?: string }).reason || 'Push keys not configured yet') };
    }
    const sent = data && typeof data === 'object' && 'sent' in data ? Number((data as { sent?: number }).sent) : 0;
    return { ok: sent > 0, sent };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Test push failed' };
  }
}

export type WorkflowPushEventGroup =
  | 'Gate & Stores'
  | 'Production'
  | 'Quality (QA)'
  | 'Packing & Dispatch';

export interface WorkflowPushEventPreset {
  eventType: string;
  stageOrder: number;
  group: WorkflowPushEventGroup;
  label: string;
  description: string;
  defaultTitle: string;
  defaultBody: string;
  targetTab: string;
  targetSubTab?: string;
  nextModuleId?: string;
  nextSubTabId?: string;
  inwardToGrnGuard?: boolean;
}

export const WORKFLOW_PUSH_EVENT_CATALOG: WorkflowPushEventPreset[] = [
  {
    eventType: 'INWARD_CREATED',
    stageOrder: 1,
    group: 'Gate & Stores',
    label: 'Gate Inward Logged -> Ready for IQC',
    description: 'Fires when Gate Security / Store creates a new Inward entry.',
    defaultTitle: 'New Gate Inward — Ready for IQC',
    defaultBody: 'Test Party (INW-TEST-001) • 500 Pcs',
    targetTab: 'qa',
    targetSubTab: 'IQC',
    nextModuleId: 'qa',
    nextSubTabId: 'IQC',
    inwardToGrnGuard: true,
  },
  {
    eventType: 'IQC_SUBMITTED',
    stageOrder: 2,
    group: 'Quality (QA)',
    label: 'IQC Inspection Cleared -> Ready for GRN',
    description: 'Fires when IQC report is submitted to release material for Store GRN.',
    defaultTitle: 'IQC Approved — Ready for Store GRN',
    defaultBody: 'Test Party (IQC-TEST-001)',
    targetTab: 'stores',
    targetSubTab: 'PENDING',
    nextModuleId: 'stores',
    nextSubTabId: 'PENDING',
    inwardToGrnGuard: true,
  },
  {
    eventType: 'GRN_CREATED',
    stageOrder: 3,
    group: 'Gate & Stores',
    label: 'Store GRN Created -> Ready for Priority',
    description: 'Fires when Store generates a GRN & stock batch lot.',
    defaultTitle: 'Store GRN Created — Ready for Priority',
    defaultBody: 'Test Party (GRN-TEST-001)',
    targetTab: 'dashboard',
    targetSubTab: 'OPERATIONS',
    nextModuleId: 'dashboard',
  },
  {
    eventType: 'PRIORITY_ASSIGNED',
    stageOrder: 4,
    group: 'Production',
    label: 'Priority Job Card Assigned',
    description: 'Fires when Plant Head assigns priority & launches a Job Card.',
    defaultTitle: 'Priority P1 Job Card Launched',
    defaultBody: 'Test Customer (JC-TEST-001) — Ready for Production',
    targetTab: 'jobcards',
    targetSubTab: 'PRIORITY_QUEUE',
    nextModuleId: 'jobcards',
    nextSubTabId: 'PRIORITY_QUEUE',
  },
  {
    eventType: 'JOBCARD_CREATED',
    stageOrder: 5,
    group: 'Production',
    label: 'Master Job Card Launched',
    description: 'Fires when a Master Job Card is launched from a pending priority.',
    defaultTitle: 'Master Job Card Launched (JC-TEST-001)',
    defaultBody: 'Test Customer — Ready for Production',
    targetTab: 'jobcards',
    targetSubTab: 'PRIORITY_QUEUE',
    nextModuleId: 'jobcards',
    nextSubTabId: 'PRIORITY_QUEUE',
  },
  {
    eventType: 'MRN_CREATED',
    stageOrder: 6,
    group: 'Gate & Stores',
    label: 'New Store Demand (MRN)',
    description: 'Fires when Production raises an MRN material demand to Stores.',
    defaultTitle: 'New Store Demand (MRN-TEST-001)',
    defaultBody: 'Test Customer • 250 Pcs',
    targetTab: 'stores',
    targetSubTab: 'ISSUES',
    nextModuleId: 'stores',
    nextSubTabId: 'ISSUES',
  },
  {
    eventType: 'MRN_ISSUED',
    stageOrder: 7,
    group: 'Gate & Stores',
    label: 'Materials Issued by Store (MIN)',
    description: 'Fires when Store issues stock against an MRN (MIN slip generated).',
    defaultTitle: 'Materials Issued (MIN-TEST-001)',
    defaultBody: 'Test Customer — Ready for Production Receipt',
    targetTab: 'jobcards',
    targetSubTab: 'REQUISITIONS',
    nextModuleId: 'jobcards',
    nextSubTabId: 'REQUISITIONS',
  },
  {
    eventType: 'MRN_ACCEPTED',
    stageOrder: 8,
    group: 'Production',
    label: 'Floor Material Receipt Accepted',
    description: 'Fires when Production confirms receipt of issued store materials.',
    defaultTitle: 'Floor Material Receipt (MRN-TEST-001)',
    defaultBody: 'Test Customer • 250 Pcs received by Supervisor',
    targetTab: 'jobcards',
    targetSubTab: 'REQUISITIONS',
  },
  {
    eventType: 'FPA_SUBMITTED',
    stageOrder: 9,
    group: 'Quality (QA)',
    label: 'Golden Part (FPA) Approved -> Ready for IPQC',
    description: 'Fires when First Piece Approval (FPA) is recorded.',
    defaultTitle: 'FPA Approved: Test Customer',
    defaultBody: 'JC-TEST-001 (FPA-TEST-001)',
    targetTab: 'qa',
    targetSubTab: 'IPQC',
    nextModuleId: 'qa',
    nextSubTabId: 'IPQC',
  },
  {
    eventType: 'IPQC_RECORDED',
    stageOrder: 10,
    group: 'Quality (QA)',
    label: 'In-Process (IPQC) Logged -> Ready for OQC',
    description: 'Fires when shift IPQC patrol check is submitted.',
    defaultTitle: 'IPQC Approved: Test Customer',
    defaultBody: 'JC-TEST-001 • QA Inspector',
    targetTab: 'qa',
    targetSubTab: 'OQC',
    nextModuleId: 'qa',
    nextSubTabId: 'OQC',
  },
  {
    eventType: 'PRODUCTION_STAGE_OUTPUT',
    stageOrder: 11,
    group: 'Production',
    label: 'Topcoat / Rework Output -> Ready for OQC',
    description: 'Fires when Painter logs Topcoat output, rework, or scrap.',
    defaultTitle: 'Topcoat Output Ready for OQC (JC-TEST-001)',
    defaultBody: 'Painter • 240 OK',
    targetTab: 'qa',
    targetSubTab: 'OQC',
    nextModuleId: 'qa',
    nextSubTabId: 'OQC',
  },
  {
    eventType: 'OQC_RELEASED',
    stageOrder: 12,
    group: 'Quality (QA)',
    label: 'OQC Cleared -> Ready for Packing',
    description: 'Fires when Outgoing Quality Control releases finished pieces.',
    defaultTitle: 'OQC Cleared — Ready for Packing',
    defaultBody: 'Test Customer (JC-TEST-001) • 240 OK Pcs',
    targetTab: 'packing',
    targetSubTab: 'oqc_queue',
    nextModuleId: 'packing',
    nextSubTabId: 'oqc_queue',
  },
  {
    eventType: 'PACKING_CREATED',
    stageOrder: 13,
    group: 'Packing & Dispatch',
    label: 'Packing Completed -> Ready for PDI',
    description: 'Fires when boxes/cartons are packed & QR labels generated.',
    defaultTitle: 'Packing Done — Ready for PDI (PCK-TEST-001)',
    defaultBody: 'Test Customer (JC-TEST-001) • 240 Pcs',
    targetTab: 'qa',
    targetSubTab: 'PDI',
    nextModuleId: 'qa',
    nextSubTabId: 'PDI',
  },
  {
    eventType: 'PDI_SUBMITTED',
    stageOrder: 14,
    group: 'Quality (QA)',
    label: 'PDI Cleared -> Ready for FG Dispatch',
    description: 'Fires when Pre-Dispatch Inspection clears the packed lot.',
    defaultTitle: 'PDI Cleared for Invoicing: Test Customer',
    defaultBody: 'JC-TEST-001 — Ready for FG Dispatch',
    targetTab: 'stores',
    targetSubTab: 'FG_DISPATCH',
    nextModuleId: 'stores',
    nextSubTabId: 'FG_DISPATCH',
  },
  {
    eventType: 'FG_DISPATCHED',
    stageOrder: 15,
    group: 'Packing & Dispatch',
    label: 'FG Dispatched -> Ready for Gate Outward',
    description: 'Fires when Store dispatches FG stock toward Gate Security.',
    defaultTitle: 'FG Dispatched — Ready for Gate Outward',
    defaultBody: 'Test Customer • 240 Pcs',
    targetTab: 'gatepass',
    targetSubTab: 'OUTWARD',
    nextModuleId: 'gatepass',
    nextSubTabId: 'OUTWARD',
  },
  {
    eventType: 'OUTWARD_DISPATCHED',
    stageOrder: 16,
    group: 'Packing & Dispatch',
    label: 'Outward Gate Pass Issued',
    description: 'Fires when Gate Security records final vehicle outward exit.',
    defaultTitle: 'Outward Gate Pass Issued (GP-TEST-001)',
    defaultBody: 'Test Customer • 240 Pcs',
    targetTab: 'gatepass',
    targetSubTab: 'OUTWARD',
  },
];

export function evaluateUserEventRoute(
  account: PortalUserAccount,
  event: WorkflowPushEventPreset,
  eventPlant?: string
): { wouldRoute: boolean; reason: string } {
  if (!account.isActive) {
    return { wouldRoute: false, reason: 'Account is suspended' };
  }
  const targetPlant = eventPlant || account.plant || 'ALL';
  if (
    targetPlant !== 'ALL' &&
    account.plant !== 'ALL' &&
    account.plant.trim().toLowerCase() !== targetPlant.trim().toLowerCase()
  ) {
    return {
      wouldRoute: false,
      reason: `Plant mismatch (${account.plant} vs ${targetPlant})`,
    };
  }
  if (account.role === 'PLANT_HEAD') {
    return { wouldRoute: true, reason: 'Receives as Plant Head' };
  }
  if (account.role === 'SUPER_ADMIN' || account.role === 'DIRECTOR') {
    return { wouldRoute: false, reason: `${account.role} skips stage auto-push` };
  }
  if (!event.nextModuleId) {
    return { wouldRoute: false, reason: 'Plant Head-only stage alert' };
  }
  const hasAccess = event.nextSubTabId
    ? canAccessModuleSubTab(
        { role: account.role, allowedModules: account.allowedModules },
        event.nextModuleId,
        event.nextSubTabId
      )
    : account.allowedModules.includes(event.nextModuleId);

  if (hasAccess) {
    const scope = event.nextSubTabId ? `${event.nextModuleId}:${event.nextSubTabId}` : event.nextModuleId;
    return { wouldRoute: true, reason: `Matches route (${scope})` };
  }
  const scope = event.nextSubTabId ? `${event.nextModuleId}:${event.nextSubTabId}` : event.nextModuleId;
  return { wouldRoute: false, reason: `Requires ${scope}` };
}

export interface UserPushSubscriptionSummary {
  deviceCount: number;
  lastUpdatedAt: string | null;
  devices: string[];
}

export async function fetchPushSubscriptionSummaries(): Promise<{
  ok: boolean;
  needsDeploy?: boolean;
  vapidConfigured?: boolean;
  subscriptionsByUser: Record<string, UserPushSubscriptionSummary>;
  error?: string;
}> {
  try {
    const { data, error } = await supabase.functions.invoke('push-notify', {
      body: { action: 'list_subscription_summary' },
    });
    if (error) {
      return {
        ok: false,
        needsDeploy: isEdgeFunctionMissingError(error.message),
        subscriptionsByUser: {},
        error: error.message,
      };
    }
    const payload = data as {
      functionVersion?: number;
      vapidConfigured?: boolean;
      subscriptionsByUser?: Record<string, UserPushSubscriptionSummary>;
      error?: string;
    } | null;
    if (!payload || payload.functionVersion !== 2 || !payload.subscriptionsByUser) {
      return {
        ok: false,
        needsDeploy: true,
        subscriptionsByUser: {},
        error: payload?.error || 'Deploy updated push-notify Edge Function first.',
      };
    }
    return {
      ok: true,
      vapidConfigured: payload.vapidConfigured !== false,
      subscriptionsByUser: payload.subscriptionsByUser,
    };
  } catch (err) {
    return {
      ok: false,
      subscriptionsByUser: {},
      error: err instanceof Error ? err.message : 'Unable to check push subscriptions.',
    };
  }
}

export interface AdminTestPushRequest {
  targetUserId: string;
  deliveryMode: 'direct_target' | 'simulate_workflow';
  eventType: string;
  plant?: string;
  title: string;
  body: string;
  targetTab: string;
  targetSubTab?: string;
  nextModuleId?: string;
  nextSubTabId?: string;
  inwardToGrnGuard?: boolean;
  tag?: string;
}

export interface AdminTestPushResponse {
  ok: boolean;
  needsDeploy?: boolean;
  skipped?: boolean;
  sent: number;
  devices: number;
  recipients: number;
  recipientNames: string[];
  targetUserIncluded: boolean;
  wouldRouteInProduction: boolean;
  routingReason?: string | null;
  failures?: Array<{ statusCode: number; message: string }>;
  error?: string;
}

export async function sendAdminTestPushNotification(
  req: AdminTestPushRequest
): Promise<AdminTestPushResponse> {
  try {
    const { data, error } = await supabase.functions.invoke('push-notify', {
      body: {
        action: 'admin_test_event',
        ...req,
      },
    });
    if (error) {
      return {
        ok: false,
        needsDeploy: isEdgeFunctionMissingError(error.message),
        sent: 0,
        devices: 0,
        recipients: 0,
        recipientNames: [],
        targetUserIncluded: false,
        wouldRouteInProduction: false,
        error: error.message,
      };
    }
    const payload = data as {
      functionVersion?: number;
      skipped?: boolean;
      reason?: string;
      sent?: number;
      devices?: number;
      recipients?: number;
      recipientNames?: string[];
      targetUserIncluded?: boolean;
      wouldRouteInProduction?: boolean;
      routingReason?: string | null;
      failures?: Array<{ statusCode: number; message: string }>;
      error?: string;
    } | null;

    if (payload?.skipped) {
      return {
        ok: false,
        skipped: true,
        sent: 0,
        devices: 0,
        recipients: 0,
        recipientNames: [],
        targetUserIncluded: false,
        wouldRouteInProduction: false,
        error: payload.reason || 'VAPID keys not configured yet',
      };
    }

    if (!payload || payload.functionVersion !== 2) {
      return {
        ok: false,
        needsDeploy: true,
        sent: 0,
        devices: 0,
        recipients: 0,
        recipientNames: [],
        targetUserIncluded: false,
        wouldRouteInProduction: false,
        error: payload?.error || 'Deploy updated push-notify Edge Function first.',
      };
    }

    const sent = Number(payload.sent || 0);
    return {
      ok: sent > 0,
      sent,
      devices: Number(payload.devices || 0),
      recipients: Number(payload.recipients || 0),
      recipientNames: Array.isArray(payload.recipientNames) ? payload.recipientNames : [],
      targetUserIncluded: Boolean(payload.targetUserIncluded),
      wouldRouteInProduction: Boolean(payload.wouldRouteInProduction),
      routingReason: payload.routingReason || null,
      failures: Array.isArray(payload.failures) ? payload.failures : [],
      error: payload.error,
    };
  } catch (err) {
    return {
      ok: false,
      sent: 0,
      devices: 0,
      recipients: 0,
      recipientNames: [],
      targetUserIncluded: false,
      wouldRouteInProduction: false,
      error: err instanceof Error ? err.message : 'Admin test push failed',
    };
  }
}

export function usePushNotifications(currentUser: UserProfile) {
  const supported = isWebPushSupported();
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supported || !currentUser?.id) return;
    setPermission(Notification.permission);
    if (Notification.permission === 'granted') {
      void persistPushSubscriptionForUser(currentUser);
    }
  }, [supported, currentUser]);

  const enableNotifications = useCallback(async () => {
    if (!supported) {
      setPushMessage('This browser does not support push alerts.');
      return false;
    }
    setIsSubscribing(true);
    setPushMessage(null);
    try {
      const nextPerm = await Notification.requestPermission();
      setPermission(nextPerm);
      if (nextPerm !== 'granted') {
        setPushMessage(
          nextPerm === 'denied'
            ? 'Notifications blocked in phone/browser settings.'
            : 'Notification permission dismissed.'
        );
        return false;
      }
      const res = await persistPushSubscriptionForUser(currentUser);
      if (!res.ok) {
        setPushMessage(res.error || 'Could not save device alert token.');
        return false;
      }
      setPushMessage('WhatsApp-style alerts enabled on this device.');
      return true;
    } finally {
      setIsSubscribing(false);
    }
  }, [supported, currentUser]);

  return {
    supported,
    permission,
    isGranted: permission === 'granted',
    isDenied: permission === 'denied',
    isSubscribing,
    pushMessage,
    clearPushMessage: () => setPushMessage(null),
    enableNotifications,
  };
}
