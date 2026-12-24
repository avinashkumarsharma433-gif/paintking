import React, { useState, useEffect, useRef } from 'react';
import { X, ArrowRightLeft, Paintbrush, AlertTriangle } from 'lucide-react';
import { PainterAssignment, PainterProfile, PaintingBooth } from '../types/portalTypes';
import { formatPainterName } from '../utils/portalAuth';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';

interface ReassignPainterModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: PainterAssignment | null;
  painters: PainterProfile[];
  booths: PaintingBooth[];
  onConfirmTransfer: (params: {
    assignmentId: string;
    newPainterId: string;
    newPainterName: string;
    newBoothNumber: string;
    transferQty: number;
    reason?: string;
  }) => { success: boolean; error?: string };
}

/**
 * Clean modal for Supervisors to transfer remaining uncompleted pieces of an Active
 * PainterAssignment directly to another Painter & Spray Booth with audit tracking.
 */
export const ReassignPainterModal: React.FC<ReassignPainterModalProps> = ({
  isOpen,
  onClose,
  assignment,
  painters,
  booths,
  onConfirmTransfer
}) => {
  const remainingQty = assignment
    ? Math.max(
        0,
        Number(assignment.dailyTargetQty || 0) -
          Number(assignment.actualCompletedQty || 0) -
          Number(assignment.scrapQty || 0)
      )
    : 0;

  const activePainters = painters.filter(p => p.status !== 'Inactive');
  const activeBooths = booths.filter(b => b.status === 'Active' || !b.status);

  const [selectedPainterId, setSelectedPainterId] = useState<string>('');
  const [selectedBooth, setSelectedBooth] = useState<string>('');
  const [transferQty, setTransferQty] = useState<number>(remainingQty);
  const [reason, setReason] = useState<string>('Workload rebalance / Painter unavailability');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const reassignDraftKey = assignment ? `reassign_painter::${assignment.id}` : '';
  const hydratedDraftKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen || !assignment || !reassignDraftKey) {
      hydratedDraftKeyRef.current = null;
      return;
    }
    const saved = readFormDraft<{
      selectedPainterId: string;
      selectedBooth: string;
      transferQty: number;
      reason: string;
    }>(reassignDraftKey);
    if (saved) {
      setSelectedPainterId(saved.selectedPainterId);
      setSelectedBooth(saved.selectedBooth);
      setTransferQty(Math.min(remainingQty, Math.max(0, Number(saved.transferQty) || 0)));
      setReason(saved.reason || '');
      setErrorMsg(null);
      hydratedDraftKeyRef.current = reassignDraftKey;
      return;
    }
    const altPainter =
      activePainters.find(p => p.id !== assignment.painterId && p.name !== assignment.painterName) ||
      activePainters[0];
    setSelectedPainterId(altPainter?.id || '');
    setSelectedBooth(altPainter?.boothNo || activeBooths[0]?.name || assignment.boothNumber || 'Booth #1');
    setTransferQty(remainingQty);
    setReason('Workload rebalance / Painter unavailability');
    setErrorMsg(null);
    hydratedDraftKeyRef.current = reassignDraftKey;
  }, [isOpen, reassignDraftKey]);

  useEffect(() => {
    if (!isOpen || !reassignDraftKey || hydratedDraftKeyRef.current !== reassignDraftKey) return;
    writeFormDraft(reassignDraftKey, {
      selectedPainterId,
      selectedBooth,
      transferQty,
      reason
    });
  }, [isOpen, reassignDraftKey, selectedPainterId, selectedBooth, transferQty, reason]);

  if (!isOpen || !assignment) return null;

  const selectedPainter = activePainters.find(p => p.id === selectedPainterId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedPainter) {
      setErrorMsg('Please select a target Painter.');
      return;
    }
    if (!selectedBooth.trim()) {
      setErrorMsg('Please select a target Spray Booth.');
      return;
    }
    if (transferQty <= 0 || transferQty > remainingQty) {
      setErrorMsg(`Transfer quantity must be between 1 and ${remainingQty.toLocaleString('en-IN')} Pcs.`);
      return;
    }

    const res = onConfirmTransfer({
      assignmentId: assignment.id,
      newPainterId: selectedPainter.id,
      newPainterName: selectedPainter.name,
      newBoothNumber: selectedBooth,
      transferQty,
      reason: reason.trim() || undefined
    });

    if (!res.success) {
      setErrorMsg(res.error || 'Could not transfer task.');
      return;
    }
    clearFormDraft(reassignDraftKey);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-[24px] max-w-lg w-full border border-[#ececec] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center text-[#8a6521]">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-lg text-[#17191c]">Reassign / Transfer Painter Task</h3>
              <p className="text-[11px] font-mono text-[#777b86]">
                {assignment.assignmentId || assignment.id} • {assignment.masterJobCardNo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-[#ececec] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3.5 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-[#8a6521] font-bold flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5" />
                Current: {formatPainterName(assignment.painterName)}
              </span>
              <span className="text-[#17191c] font-bold">{assignment.boothNumber}</span>
            </div>
            <div className="text-[11px] text-[#777b86]">
              Model: <strong className="text-[#17191c]">{assignment.partDescription || assignment.partCode || 'Coating Task'}</strong>
              {assignment.colorShade ? ` (${assignment.colorShade})` : ''} • Remaining:{' '}
              <strong className="text-emerald-700 font-mono">{remainingQty.toLocaleString('en-IN')} Pcs</strong>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">New Painter</label>
              <select
                value={selectedPainterId}
                onChange={e => {
                  const pId = e.target.value;
                  setSelectedPainterId(pId);
                  const found = activePainters.find(p => p.id === pId);
                  if (found?.boothNo) setSelectedBooth(found.boothNo);
                }}
                className="w-full px-3 py-2 rounded-[16px] bg-[#fafafb] border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748] cursor-pointer"
                required
              >
                {activePainters.map(p => (
                  <option key={p.id} value={p.id}>
                    {formatPainterName(p.name)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Target Spray Booth</label>
              <select
                value={selectedBooth}
                onChange={e => setSelectedBooth(e.target.value)}
                className="w-full px-3 py-2 rounded-[16px] bg-[#fafafb] border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748] cursor-pointer"
                required
              >
                {activeBooths.map(b => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
                {!activeBooths.some(b => b.name === selectedBooth) && selectedBooth && (
                  <option value={selectedBooth}>{selectedBooth}</option>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Qty to Transfer (Max {remainingQty.toLocaleString('en-IN')} Pcs)
              </label>
              <input
                type="number"
                min={1}
                max={remainingQty}
                value={transferQty}
                onChange={e => setTransferQty(Math.max(0, Math.min(remainingQty, parseInt(e.target.value, 10) || 0)))}
                className="w-full px-3 py-2 rounded-[16px] bg-[#fafafb] border border-[#dcdfe4] font-mono font-bold text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Transfer Reason (Audit)</label>
              <input
                type="text"
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder="Reason for reassignment..."
                className="w-full px-3 py-2 rounded-[16px] bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#ececec] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-white border border-[#dcdfe4] text-[#777b86] hover:text-[#17191c] text-xs font-semibold cursor-pointer transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={remainingQty <= 0}
              className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Confirm Transfer &amp; Log Audit</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
