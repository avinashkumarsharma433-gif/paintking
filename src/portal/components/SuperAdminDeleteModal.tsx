import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ShieldAlert, Trash2, X } from 'lucide-react';
import { SuperAdminDeleteTarget, usePortalStore } from '../context/PortalStoreContext';

/**
 * Global Super Admin Delete Confirmation Modal.
 * Requires manual character-by-character typing of "DELETE" (paste blocked).
 */
export const SuperAdminDeleteModal: React.FC = () => {
  const { currentUser, superAdminDeleteTarget, closeSuperAdminDelete } = usePortalStore();
  const [typedConfirm, setTypedConfirm] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTypedConfirm('');
    setPasteNotice(null);
    setErrorMsg(null);
  }, [superAdminDeleteTarget]);

  useEffect(() => {
    if (!superAdminDeleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSuperAdminDelete();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [superAdminDeleteTarget, closeSuperAdminDelete]);

  if (!superAdminDeleteTarget || currentUser.role !== 'SUPER_ADMIN') {
    return null;
  }

  const target: SuperAdminDeleteTarget = superAdminDeleteTarget;
  const isReady = typedConfirm === 'DELETE';

  const handleManualTypeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    // Block multi-character paste or autofill jumps (> 1 character inserted at once)
    if (next.length - typedConfirm.length > 1) {
      setPasteNotice('Paste is blocked. Please manually type D-E-L-E-T-E one letter at a time.');
      return;
    }
    setPasteNotice(null);
    setErrorMsg(null);
    setTypedConfirm(next);
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady) return;
    const res = target.onConfirm();
    if (!res.success) {
      setErrorMsg(res.error || 'Could not delete record.');
      return;
    }
    closeSuperAdminDelete();
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans antialiased">
      <div className="relative bg-white w-full max-w-md rounded-[24px] border border-[#ececec] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        <button
          type="button"
          onClick={closeSuperAdminDelete}
          aria-label="Close delete dialog"
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition"
        >
          <X className="w-4 h-4" />
        </button>

        <form onSubmit={handleConfirm} className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3 pr-8">
            <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="inline-block px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                Super Admin • Permanent Delete
              </span>
              <h3 className="font-serif text-lg text-[#17191c] leading-snug">
                {target.title}
              </h3>
              <p className="text-xs text-[#777b86]">
                {target.entityLabel}:{' '}
                <strong className="font-mono text-[#17191c]">{target.refNo}</strong>
              </p>
            </div>
          </div>

          {target.cascadeItems.length > 0 && (
            <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Downstream Steps Also Deleted:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {target.cascadeItems.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10.5px] font-medium text-[#17191c]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#777b86]">
              Type <span className="font-mono text-rose-700">DELETE</span> manually (Paste disabled)
            </label>
            <input
              type="text"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={typedConfirm}
              onChange={handleManualTypeChange}
              onPaste={e => {
                e.preventDefault();
                setPasteNotice('Paste is blocked. Manually type D-E-L-E-T-E one letter at a time.');
              }}
              onDrop={e => {
                e.preventDefault();
                setPasteNotice('Drag & drop is disabled. Manually type DELETE.');
              }}
              placeholder="Type DELETE letter by letter..."
              className={`w-full h-10 px-3.5 rounded-[14px] border bg-white font-mono text-sm font-bold tracking-wider focus:outline-none transition ${
                isReady
                  ? 'border-rose-400 text-rose-700 bg-rose-50/30'
                  : 'border-[#dcdfe4] text-[#17191c] focus:border-[#c09748]'
              }`}
            />
            {pasteNotice && (
              <p className="text-[11px] font-medium text-rose-700">{pasteNotice}</p>
            )}
            {errorMsg && (
              <p className="text-[11px] font-medium text-rose-700">{errorMsg}</p>
            )}
          </div>

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeSuperAdminDelete}
              className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isReady}
              className={`px-4 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 transition ${
                isReady
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 cursor-pointer active:scale-95'
                  : 'bg-[#f2f2f3] text-[#979799] border-[#ececec] cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Permanently</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
