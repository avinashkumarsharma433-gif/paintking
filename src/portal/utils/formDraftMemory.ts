/**
 * Universal in-memory + sessionStorage draft persistence for PaintKing forms & popups.
 * Keeps partially filled form fields intact across popup close/reopen, tab switches, and reloads,
 * and clears automatically only after a form is successfully submitted/saved.
 */

const memoryDrafts = new Map<string, unknown>();
const DRAFT_PREFIX = 'pk_form_draft::';

export function readFormDraft<T>(draftKey: string): T | null {
  if (!draftKey) return null;
  if (memoryDrafts.has(draftKey)) {
    return memoryDrafts.get(draftKey) as T;
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(`${DRAFT_PREFIX}${draftKey}`);
      if (raw) {
        const parsed = JSON.parse(raw) as T;
        memoryDrafts.set(draftKey, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore storage read errors
  }
  return null;
}

export function writeFormDraft<T>(draftKey: string, data: T): void {
  if (!draftKey) return;
  memoryDrafts.set(draftKey, data);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(`${DRAFT_PREFIX}${draftKey}`, JSON.stringify(data));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearFormDraft(draftKey: string): void {
  if (!draftKey) return;
  memoryDrafts.delete(draftKey);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(`${DRAFT_PREFIX}${draftKey}`);
    }
  } catch {
    // ignore storage removal errors
  }
}
