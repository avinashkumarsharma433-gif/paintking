/**
 * Universal in-memory + sessionStorage + localStorage draft persistence for PaintKing forms & popups.
 * Keeps partially filled form fields intact across popup close/reopen, tab switches, and reloads,
 * and clears automatically only after a form is successfully submitted/saved.
 */

const memoryDrafts = new Map<string, unknown>();
const blockedImmediateWrites = new Set<string>();
const DRAFT_PREFIX = 'pk_form_draft::';

function readFromStorage<T>(storage: Storage | undefined, fullKey: string): T | null {
  try {
    if (!storage) return null;
    const raw = storage.getItem(fullKey);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readFormDraft<T>(draftKey: string): T | null {
  if (!draftKey) return null;
  const fullKey = `${DRAFT_PREFIX}${draftKey}`;
  let resolved: T | null = null;

  if (memoryDrafts.has(draftKey)) {
    resolved = memoryDrafts.get(draftKey) as T;
  } else if (typeof window !== 'undefined') {
    resolved =
      readFromStorage<T>(window.sessionStorage, fullKey) ??
      readFromStorage<T>(window.localStorage, fullKey);
    if (resolved !== null) {
      memoryDrafts.set(draftKey, resolved);
    }
  }

  if (resolved !== null) {
    // Prevent same-commit / StrictMode mount effects from overwriting a restored draft with empty defaults.
    blockedImmediateWrites.add(draftKey);
    queueMicrotask(() => {
      blockedImmediateWrites.delete(draftKey);
    });
  }

  return resolved;
}

export function writeFormDraft<T>(draftKey: string, data: T): void {
  if (!draftKey || blockedImmediateWrites.has(draftKey)) return;
  const fullKey = `${DRAFT_PREFIX}${draftKey}`;
  memoryDrafts.set(draftKey, data);
  const serialized = (() => {
    try {
      return JSON.stringify(data);
    } catch {
      return null;
    }
  })();
  if (!serialized || typeof window === 'undefined') return;
  try {
    window.sessionStorage?.setItem(fullKey, serialized);
  } catch {
    // ignore storage quota errors
  }
  try {
    window.localStorage?.setItem(fullKey, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function clearFormDraft(draftKey: string): void {
  if (!draftKey) return;
  const fullKey = `${DRAFT_PREFIX}${draftKey}`;
  blockedImmediateWrites.delete(draftKey);
  memoryDrafts.delete(draftKey);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(fullKey);
  } catch {
    // ignore storage removal errors
  }
  try {
    window.localStorage?.removeItem(fullKey);
  } catch {
    // ignore storage removal errors
  }
}
