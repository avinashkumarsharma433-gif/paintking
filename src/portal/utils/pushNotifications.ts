import { useCallback, useEffect, useState } from 'react';
import {
  extractEdgeFunctionError,
  getFreshAuthHeaders,
  recoverIfServerSessionDead,
  supabase,
} from '../lib/supabaseClient';
import { UserProfile } from '../types/portalTypes';
import { isLocalPresentationSessionActive } from './localPresentationAuth';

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

let inFlightSubUserId: string | null = null;
let inFlightSubPromise: Promise<{ ok: boolean; error?: string }> | null = null;
let lastRegisteredUserId: string | null = null;
let lastRegisteredAtMs = 0;

export async function persistPushSubscriptionForUser(user: UserProfile): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (isLocalPresentationSessionActive()) {
    return { ok: false, error: 'Notifications disabled in Local Presentation Mode.' };
  }
  if (!isWebPushSupported()) {
    return { ok: false, error: 'Push notifications are not supported on this browser.' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, error: 'Notification permission not granted.' };
  }

  if (lastRegisteredUserId === user.id && Date.now() - lastRegisteredAtMs < 15000) {
    return { ok: true };
  }
  if (inFlightSubPromise && inFlightSubUserId === user.id) {
    return inFlightSubPromise;
  }

  const run = (async (): Promise<{ ok: boolean; error?: string }> => {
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

      const headers = await getFreshAuthHeaders();
      const { data, error } = await supabase.functions.invoke('push-notify', {
        body: {
          action: 'register_subscription',
          endpoint,
          p256dh,
          auth,
          userAgent: navigator.userAgent.slice(0, 240),
        },
        headers,
      });

      if (error) {
        const msg = await extractEdgeFunctionError(error, 'Unable to register device push subscription.');
        if (msg.includes('401') || /auth session missing/i.test(msg)) {
          void recoverIfServerSessionDead();
        }
        return { ok: false, error: msg };
      }
      if (data && typeof data === 'object' && 'error' in data && (data as { error?: unknown }).error) {
        return { ok: false, error: String((data as { error?: unknown }).error) };
      }
      lastRegisteredUserId = user.id;
      lastRegisteredAtMs = Date.now();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to register device push subscription.',
      };
    } finally {
      if (inFlightSubUserId === user.id) {
        inFlightSubUserId = null;
        inFlightSubPromise = null;
      }
    }
  })();

  inFlightSubUserId = user.id;
  inFlightSubPromise = run;
  return run;
}

/**
 * Unbinds the current browser endpoint from the signing-out user so another account
 * logging in on the same phone never inherits the old user's alerts.
 */
export async function unregisterCurrentDevicePushSubscription(): Promise<void> {
  lastRegisteredUserId = null;
  lastRegisteredAtMs = 0;
  inFlightSubUserId = null;
  inFlightSubPromise = null;
  if (!isWebPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (!sub?.endpoint) return;
    const headers = await getFreshAuthHeaders();
    await supabase.functions.invoke('push-notify', {
      body: {
        action: 'unregister_subscription',
        endpoint: sub.endpoint,
      },
      headers,
    });
  } catch {
    // Non-blocking on logout
  }
}

export interface WorkflowPushTemplateInput {
  stageTitle: string;
  refNo?: string;
  party?: string;
  item?: string;
  qty?: number | string;
  uom?: string;
  plant?: string;
  detail?: string;
}

function cleanText(val?: string | number | null): string {
  if (val === undefined || val === null) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Builds a strict 4-detail WhatsApp-style push template from real ERP records:
 * Subject: "<Action> • <RefNo>"   (1. What/Action, 2. Ref No)
 * Line 1:  "<Customer / Party>"     (3. Party / Customer)
 * Line 2:  "<Qty UOM>"              (4. Quantity; falls back to short detail if no qty)
 */
export function buildWorkflowPushTemplate(input: WorkflowPushTemplateInput): {
  title: string;
  body: string;
} {
  const stage = cleanText(input.stageTitle) || 'ERP Update';
  const ref = cleanText(input.refNo);
  const title = ref ? (stage.length + ref.length + 3 <= 22 ? `${stage} • ${ref}` : `${stage}: ${ref}`) : stage;

  const party = truncateText(cleanText(input.party), 38);
  const uom = cleanText(input.uom) || 'Pcs';
  let qtyLabel = '';
  if (typeof input.qty === 'number' && Number.isFinite(input.qty) && input.qty > 0) {
    qtyLabel = `${input.qty.toLocaleString('en-IN')} ${uom}`;
  } else {
    const rawQty = cleanText(input.qty);
    if (rawQty && rawQty !== '0') {
      qtyLabel = rawQty.includes(' ') ? rawQty : `${rawQty} ${uom}`;
    }
  }

  const fallbackDetail = truncateText(cleanText(input.detail), 38);
  const line2 = qtyLabel || fallbackDetail;

  const lines = [party, line2].filter(Boolean);
  return {
    title,
    body: lines.length > 0 ? lines.join('\n') : 'New update in PaintKing ERP.',
  };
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
  if (isLocalPresentationSessionActive()) return;
  void getFreshAuthHeaders()
    .then(async (headers) => {
      const { error } = await supabase.functions.invoke('push-notify', {
        body: {
          action: 'notify_workflow',
          ...payload,
        },
        headers,
      });
      if (error) {
        const msg = await extractEdgeFunctionError(error, '');
        if (msg.includes('401') || /auth session missing/i.test(msg)) {
          void recoverIfServerSessionDead();
        }
      }
    })
    .catch(() => undefined);
}

/**
 * Triggers a once-per-day mobile/desktop Web Push alert to the logged-in user's own
 * registered devices ONLY when location permission confirms they are inside a PaintKing office/plant
 * and their Face Punch IN is still missing today.
 */
export function dispatchPresenceSelfPushNotification(params: {
  userId: string;
  empId: string;
  status: 'ABSENT' | 'ON_LEAVE';
  canOpenHrKiosk: boolean;
  dateKey: string;
  inOfficeVerified: boolean;
  locationName?: string;
}): void {
  if (isLocalPresentationSessionActive()) return;
  if (!params.inOfficeVerified) return;

  const storageKey = `pk_presence_push_sent_${params.dateKey}_${params.userId}`;
  const sig = `${params.empId}:${params.status}`;
  try {
    if (localStorage.getItem(storageKey) === sig) return;
  } catch {
    // ignore storage read error
  }

  void getFreshAuthHeaders()
    .then(async (headers) => {
      const { error } = await supabase.functions.invoke('push-notify', {
        body: {
          action: 'notify_presence_self',
          empId: params.empId,
          presenceStatus: params.status,
          dateKey: params.dateKey,
          inOfficeVerified: true,
          locationName: params.locationName,
          targetTab: params.canOpenHrKiosk ? 'hr_leave' : 'dashboard',
        },
        headers,
      });
      if (!error) {
        try {
          localStorage.setItem(storageKey, sig);
        } catch {
          // ignore
        }
      }
    })
    .catch(() => undefined);
}

export async function sendSelfTestPushNotification(): Promise<{
  ok: boolean;
  sent?: number;
  skipped?: boolean;
  error?: string;
}> {
  try {
    const headers = await getFreshAuthHeaders();
    const { data, error } = await supabase.functions.invoke('push-notify', {
      body: { action: 'test_self' },
      headers,
    });
    if (error) {
      return { ok: false, error: await extractEdgeFunctionError(error, 'Test push failed') };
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

export async function fetchPushSubscriptionStatus(): Promise<{
  counts: Record<string, number>;
  error?: string;
}> {
  if (isLocalPresentationSessionActive()) {
    return { counts: {} };
  }
  try {
    const headers = await getFreshAuthHeaders();
    const { data, error } = await supabase.functions.invoke('push-notify', {
      body: { action: 'list_subscriptions' },
      headers,
    });
    if (error) {
      const msg = await extractEdgeFunctionError(error, 'Unable to load alert status');
      if (msg.includes('401') || /auth session missing/i.test(msg)) {
        void recoverIfServerSessionDead();
      }
      return { counts: {}, error: msg };
    }
    if (!data || typeof data !== 'object') return { counts: {} };
    const raw = (data as { countsByUser?: unknown }).countsByUser;
    if (!raw || typeof raw !== 'object') return { counts: {} };
    return { counts: raw as Record<string, number> };
  } catch (err) {
    return {
      counts: {},
      error: err instanceof Error ? err.message : 'Unable to load alert status',
    };
  }
}

export async function fetchPushSubscriptionCounts(): Promise<Record<string, number>> {
  const res = await fetchPushSubscriptionStatus();
  return res.counts;
}

export async function sendAdminTestPushToUser(params: {
  targetUserId: string;
  title?: string;
  body?: string;
}): Promise<{
  ok: boolean;
  sent?: number;
  devices?: number;
  targetName?: string;
  error?: string;
}> {
  try {
    const headers = await getFreshAuthHeaders();
    const { data, error } = await supabase.functions.invoke('push-notify', {
      body: {
        action: 'test_user',
        targetUserId: params.targetUserId,
        title: params.title,
        body: params.body,
      },
      headers,
    });
    if (error) {
      const msg = await extractEdgeFunctionError(error, 'Unable to send test alert');
      if (msg.includes('401') || /auth session missing/i.test(msg)) {
        void recoverIfServerSessionDead();
      }
      return { ok: false, error: msg };
    }
    if (data && typeof data === 'object' && 'skipped' in data && (data as { skipped?: boolean }).skipped) {
      return {
        ok: false,
        error: String((data as { reason?: string }).reason || 'VAPID keys not configured on server'),
      };
    }
    const resObj = (data && typeof data === 'object' ? data : {}) as {
      sent?: number;
      devices?: number;
      targetName?: string;
      error?: string;
    };
    if (resObj.error) {
      return { ok: false, error: resObj.error };
    }
    const sent = Number(resObj.sent || 0);
    const devices = Number(resObj.devices || 0);
    return { ok: sent > 0, sent, devices, targetName: resObj.targetName };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to send test alert' };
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
