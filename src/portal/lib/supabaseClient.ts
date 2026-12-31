import { createClient } from '@supabase/supabase-js';
import { PortalUserAccount, UserProfile } from '../types/portalTypes';
import { mapAccountToUserProfile, mapDbRowToPortalAccount } from '../utils/portalAuth';
import {
  buildLocalPresentationAccount,
  buildLocalPresentationProfile,
  isLocalPresentationSessionActive,
} from '../utils/localPresentationAuth';

const supabaseUrl = (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL) || 'https://iklgqagswphcuwhqgvwd.supabase.co';
const supabaseAnonKey = (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_SUPABASE_ANON_KEY) || 'sb_publishable_G0jPc8zm51IKh__dU5rk9A_YdgONIK7';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

/**
 * Universal Sync Helper: Loads state from Supabase with fallback to localStorage
 */
export async function fetchRemoteState<T>(key: string, localFallback: T): Promise<T> {
  if (isLocalPresentationSessionActive()) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // ignore parse errors
    }
    return localFallback;
  }
  try {
    const { data, error } = await supabase
      .from('pk_portal_state')
      .select('data')
      .eq('key', key)
      .maybeSingle();

    if (error) {
      console.warn(`[SupabaseSync] fetch error for ${key}:`, error.message);
      return localFallback;
    }

    if (data && data.data) {
      return data.data as T;
    }
  } catch (err) {
    console.warn(`[SupabaseSync] network exception for ${key}:`, err);
  }
  return localFallback;
}

/**
 * Universal Sync Helper: Loads all persisted portal state keys + server timestamps in a single query
 */
export async function fetchAllRemoteStateWithMeta(): Promise<{
  data: Record<string, unknown>;
  updatedAt: Record<string, string>;
} | null> {
  if (isLocalPresentationSessionActive()) {
    return null;
  }
  try {
    const { data, error } = await supabase
      .from('pk_portal_state')
      .select('key, data, updated_at');

    if (error) {
      console.warn('[SupabaseSync] fetchAll error:', error.message);
      return null;
    }

    if (data && Array.isArray(data)) {
      const result: Record<string, unknown> = {};
      const updatedAt: Record<string, string> = {};
      for (const row of data) {
        if (row && typeof row.key === 'string') {
          result[row.key] = row.data;
          if (typeof row.updated_at === 'string') {
            updatedAt[row.key] = row.updated_at;
          }
        }
      }
      return { data: result, updatedAt };
    }
  } catch (err) {
    console.warn('[SupabaseSync] fetchAll network exception:', err);
  }
  return null;
}

/**
 * Universal Sync Helper: Loads all persisted portal state keys in a single query
 */
export async function fetchAllRemoteState(): Promise<Record<string, unknown> | null> {
  const meta = await fetchAllRemoteStateWithMeta();
  return meta ? meta.data : null;
}

/**
 * Lightweight Live Sync Helper: Fetches only (key, updated_at) metadata (~1-2KB)
 */
export async function fetchRemoteStateTimestamps(): Promise<Record<string, string> | null> {
  if (isLocalPresentationSessionActive()) return null;
  try {
    const { data, error } = await supabase
      .from('pk_portal_state')
      .select('key, updated_at');

    if (error || !Array.isArray(data)) {
      return null;
    }

    const updatedAt: Record<string, string> = {};
    for (const row of data) {
      if (row && typeof row.key === 'string' && typeof row.updated_at === 'string') {
        updatedAt[row.key] = row.updated_at;
      }
    }
    return updatedAt;
  } catch {
    return null;
  }
}

/**
 * Targeted Delta Fetch: Downloads only keys whose updated_at changed remotely
 */
export async function fetchRemoteStateKeys(keys: string[]): Promise<{
  data: Record<string, unknown>;
  updatedAt: Record<string, string>;
} | null> {
  if (isLocalPresentationSessionActive()) return null;
  if (!keys.length) return null;
  try {
    const { data, error } = await supabase
      .from('pk_portal_state')
      .select('key, data, updated_at')
      .in('key', keys);

    if (error || !Array.isArray(data)) {
      return null;
    }

    const result: Record<string, unknown> = {};
    const updatedAt: Record<string, string> = {};
    for (const row of data) {
      if (row && typeof row.key === 'string') {
        result[row.key] = row.data;
        if (typeof row.updated_at === 'string') {
          updatedAt[row.key] = row.updated_at;
        }
      }
    }
    return { data: result, updatedAt };
  } catch {
    return null;
  }
}

/**
 * Supabase Realtime listener for pk_portal_state changes across all browsers/devices
 */
export function subscribeRemoteStateChanges(
  onRowChange: (key: string, data: unknown, updatedAt?: string) => void,
  onStatusChange?: (status: string) => void
): () => void {
  const channel = supabase
    .channel(`pk-portal-state-live-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pk_portal_state' },
      payload => {
        const rec = (payload.new || null) as Record<string, unknown> | null;
        if (rec && typeof rec.key === 'string' && 'data' in rec) {
          onRowChange(
            rec.key,
            rec.data,
            typeof rec.updated_at === 'string' ? rec.updated_at : undefined
          );
        }
      }
    )
    .subscribe(status => {
      onStatusChange?.(status);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * Universal Sync Helper: Persists state to Supabase in background
 */
export async function persistRemoteState(
  key: string,
  data: unknown,
  updatedBy?: string
): Promise<{ ok: boolean; updatedAt?: string }> {
  if (isLocalPresentationSessionActive()) {
    return { ok: true, updatedAt: new Date().toISOString() };
  }
  try {
    const updatedAt = new Date().toISOString();
    const { error } = await supabase
      .from('pk_portal_state')
      .upsert({
        key,
        data,
        updated_at: updatedAt,
        updated_by: updatedBy || 'factory-terminal',
      });

    if (error) {
      console.warn(`[SupabaseSync] persist error for ${key}:`, error.message);
      return { ok: false };
    }
    return { ok: true, updatedAt };
  } catch (err) {
    console.warn(`[SupabaseSync] network exception for ${key}:`, err);
    return { ok: false };
  }
}

export async function fetchMyPortalProfile(userId: string): Promise<{
  profile: UserProfile | null;
  error?: string;
}> {
  if (isLocalPresentationSessionActive()) {
    return { profile: buildLocalPresentationProfile() };
  }
  try {
    const { data, error } = await supabase
      .from('pk_portal_users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return { profile: null, error: error.message };
    }
    if (!data) {
      return { profile: null, error: 'Account profile not provisioned in pk_portal_users. Contact Super Admin.' };
    }

    const account = mapDbRowToPortalAccount(data as Record<string, unknown>);
    return { profile: mapAccountToUserProfile(account) };
  } catch (err) {
    return { profile: null, error: err instanceof Error ? err.message : 'Failed to load profile' };
  }
}

export async function fetchAllPortalUsers(): Promise<{
  users: PortalUserAccount[];
  error?: string;
}> {
  if (isLocalPresentationSessionActive()) {
    return { users: [buildLocalPresentationAccount()] };
  }
  try {
    const { data, error } = await supabase
      .from('pk_portal_users')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return { users: [], error: error.message };
    }

    const users = Array.isArray(data)
      ? data.map(row => mapDbRowToPortalAccount(row as Record<string, unknown>))
      : [];
    return { users };
  } catch (err) {
    return { users: [], error: err instanceof Error ? err.message : 'Failed to load users' };
  }
}

export interface AdminUserMutationPayload {
  action: 'create_user' | 'update_user' | 'delete_user';
  userId?: string;
  email?: string;
  password?: string;
  fullName?: string;
  role?: string;
  roleTitle?: string;
  plant?: string;
  allowedModules?: string[];
  isActive?: boolean;
  avatarUrl?: string | null;
}

let inFlightAuthTokenPromise: Promise<string | undefined> | null = null;

function isSessionInvalidMessage(msg: string): boolean {
  return /auth session missing|invalid jwt|session_not_found|refresh token not found|invalid refresh token/i.test(msg);
}

/**
 * Verifies with Supabase Auth if a cached local JWT was revoked/signed out on the server.
 * Clears ONLY the local device session (never revoking other devices) when server confirms 401/403.
 */
export async function recoverIfServerSessionDead(): Promise<boolean> {
  try {
    const { error } = await supabase.auth.getUser();
    if (
      error &&
      (error.status === 401 || error.status === 403 || isSessionInvalidMessage(error.message || ''))
    ) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      return true;
    }
  } catch {
    // Ignore transient network errors
  }
  return false;
}

export async function getFreshAuthHeaders(): Promise<Record<string, string> | undefined> {
  if (!inFlightAuthTokenPromise) {
    inFlightAuthTokenPromise = (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        let session = data.session;
        const nowSec = Math.floor(Date.now() / 1000);
        if (!session || (session.expires_at && session.expires_at - nowSec < 60)) {
          const refreshed = await supabase.auth.refreshSession();
          if (refreshed.data.session) {
            session = refreshed.data.session;
          } else if (refreshed.error && isSessionInvalidMessage(refreshed.error.message || '')) {
            await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
            return undefined;
          }
        }
        return session?.access_token;
      } catch {
        return undefined;
      } finally {
        inFlightAuthTokenPromise = null;
      }
    })();
  }

  const token = await inFlightAuthTokenPromise;
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export async function extractEdgeFunctionError(error: unknown, fallback: string): Promise<string> {
  if (!error || typeof error !== 'object') return fallback;
  const errObj = error as { message?: string; context?: unknown };
  const ctx = errObj.context;
  if (ctx && typeof (ctx as Response).clone === 'function') {
    const resp = ctx as Response;
    const json = await resp
      .clone()
      .json()
      .catch(() => null);
    if (json && typeof json === 'object' && 'error' in json && typeof (json as { error?: unknown }).error === 'string') {
      const detail = (json as { error: string }).error.trim();
      if (detail) return `${detail} (HTTP ${resp.status})`;
    }
    const text = await resp
      .clone()
      .text()
      .catch(() => '');
    if (text && text.trim()) {
      return `${text.trim().slice(0, 140)} (HTTP ${resp.status})`;
    }
  }
  return errObj.message || fallback;
}

export async function invokeAdminUsersFunction(payload: AdminUserMutationPayload): Promise<{
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
  edgeFunctionMissing?: boolean;
}> {
  if (isLocalPresentationSessionActive()) {
    return {
      success: false,
      error: 'Local Presentation Mode active — cloud account changes will unlock after 14 Jan.',
    };
  }
  try {
    const headers = await getFreshAuthHeaders();
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: payload,
      headers,
    });

    if (error) {
      const msg = await extractEdgeFunctionError(error, 'Edge function call failed');
      const isMissing = msg.includes('Failed to send a request') || msg.includes('404') || msg.includes('NOT_FOUND');
      return { success: false, error: msg, edgeFunctionMissing: isMissing };
    }

    if (data && typeof data === 'object' && 'error' in data && data.error) {
      return { success: false, error: String(data.error) };
    }

    return { success: true, data: (data as Record<string, unknown>) || {} };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error calling admin-users';
    return {
      success: false,
      error: msg,
      edgeFunctionMissing: msg.includes('Failed to fetch') || msg.includes('Failed to send'),
    };
  }
}
