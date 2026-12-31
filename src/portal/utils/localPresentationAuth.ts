import { PortalUserAccount, UserProfile } from '../types/portalTypes';
import { ALL_MODULE_IDS, ALL_SUB_ACCESS_IDS } from './portalAuth';

export const LOCAL_PRESENTATION_USER_ID = 'local-presentation-admin';
export const LOCAL_PRESENTATION_EMAIL = 'demo@paintking.in';
export const LOCAL_PRESENTATION_PASSWORD = 'PaintKing@2026';

const LOCAL_SESSION_STORAGE_KEY = 'pk_local_presentation_session_v1';
const LOCAL_DEMO_DIRTY_FLAG = 'pk_had_local_demo_data';

const ALL_PRESENTATION_MODULES = Array.from(
  new Set([...ALL_MODULE_IDS, ...ALL_SUB_ACCESS_IDS])
);

export function buildLocalPresentationProfile(): UserProfile {
  return {
    id: LOCAL_PRESENTATION_USER_ID,
    name: 'Presentation Admin',
    email: LOCAL_PRESENTATION_EMAIL,
    role: 'SUPER_ADMIN',
    roleTitle: 'Super Admin (Local Demo Mode)',
    plant: 'Haridwar',
    assignedPlant: 'ALL',
    allowedModules: ALL_PRESENTATION_MODULES,
    isActive: true,
    avatar: '/logo.svg',
  };
}

export function buildLocalPresentationAccount(): PortalUserAccount {
  const profile = buildLocalPresentationProfile();
  return {
    id: profile.id,
    email: LOCAL_PRESENTATION_EMAIL,
    fullName: profile.name,
    role: profile.role,
    roleTitle: profile.roleTitle,
    plant: 'ALL',
    allowedModules: profile.allowedModules || ALL_PRESENTATION_MODULES,
    isActive: true,
    avatarUrl: profile.avatar,
  };
}

export function isLocalPresentationSessionActive(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(LOCAL_SESSION_STORAGE_KEY) === 'active';
  } catch {
    return false;
  }
}

export function getActiveLocalPresentationProfile(): UserProfile | null {
  if (!isLocalPresentationSessionActive()) return null;
  return buildLocalPresentationProfile();
}

export function authenticateLocalPresentationLogin(
  normalizedEmail: string,
  password: string
): UserProfile | null {
  const cleanEmail = normalizedEmail.trim().toLowerCase();
  if (cleanEmail !== LOCAL_PRESENTATION_EMAIL) {
    return null;
  }
  if (password.trim().toLowerCase() !== LOCAL_PRESENTATION_PASSWORD.toLowerCase()) {
    return null;
  }
  try {
    localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, 'active');
    localStorage.setItem(LOCAL_DEMO_DIRTY_FLAG, '1');
  } catch {
    // ignore storage errors
  }
  return buildLocalPresentationProfile();
}

export function clearLocalPresentationSession(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(LOCAL_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function hasLocalDemoDataToPurge(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(LOCAL_DEMO_DIRTY_FLAG) === '1';
  } catch {
    return false;
  }
}

export function clearLocalDemoDirtyFlag(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(LOCAL_DEMO_DIRTY_FLAG);
  } catch {
    // ignore
  }
}
