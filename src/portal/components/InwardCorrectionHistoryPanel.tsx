import React, { useState } from 'react';
import { ChevronRight, History } from 'lucide-react';
import { InwardCorrectionEntry, InwardOriginalSnapshot } from '../types/portalTypes';
import { formatMaterialOwnership } from '../utils/portalAuth';

interface InwardCorrectionHistoryPanelProps {
  originalSnapshot?: InwardOriginalSnapshot;
  correctionHistory?: InwardCorrectionEntry[];
}

/**
 * Shared collapsible accordion audit log showing original Gate v1 snapshot
 * followed by every versioned correction (who, role, timestamp, reason, field diffs).
 */
export const InwardCorrectionHistoryPanel: React.FC<InwardCorrectionHistoryPanelProps> = ({
  originalSnapshot,
  correctionHistory
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!correctionHistory || correctionHistory.length === 0) return null;

  const latest = correctionHistory[correctionHistory.length - 1];

  return (
    <div className="bg-[#fafafb] border border-[#ececec] rounded-[16px] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(prev => !prev)}
        aria-expanded={expanded}
        className="w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[#f2f2f3]/70 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <ChevronRight
            className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
              expanded ? 'rotate-90 text-[#c09748]' : 'text-[#777b86]'
            }`}
          />
          <History className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#17191c] truncate">
            Correction &amp; Audit History ({correctionHistory.length})
          </span>
        </div>
        <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shrink-0">
          Active = v{latest.version}
        </span>
      </button>

      {expanded && (
      <div className="px-3.5 pb-3.5 pt-2 border-t border-[#ececec] space-y-2 animate-in fade-in duration-150">
        {originalSnapshot && (
          <div className="px-3 py-2 rounded-[12px] bg-white border border-[#ececec] text-[11px] space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="font-bold text-[#17191c]">
                v1 • Original Gate Entry (Frozen)
              </span>
              <span className="font-mono text-[10px] text-[#777b86]">
                {originalSnapshot.capturedBy} • {originalSnapshot.capturedAt}
              </span>
            </div>
            <p className="text-[#777b86]">
              {formatMaterialOwnership(originalSnapshot.materialCategory)}:{' '}
              <strong className="text-[#17191c]">{originalSnapshot.partyName}</strong> • Challan{' '}
              <span className="font-mono">{originalSnapshot.challanNo}</span> • Qty{' '}
              <span className="font-mono">
                {originalSnapshot.totalQuantity.toLocaleString('en-IN')} {originalSnapshot.unit || ''}
              </span>
            </p>
          </div>
        )}

        {correctionHistory.map(entry => (
          <div
            key={entry.id}
            className="px-3 py-2.5 rounded-[12px] bg-white border border-[#f4e5be] text-[11px] space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-mono font-bold text-[10px]">
                  v{entry.version}
                </span>
                <span className="font-bold text-[#17191c]">{entry.stage}</span>
                <span className="text-[#777b86]">by</span>
                <span className="font-semibold text-[#17191c]">
                  {entry.correctedBy} ({entry.correctedByRole})
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#777b86]">
                {entry.correctedTimestamp}
              </span>
            </div>

            {entry.reason && (
              <p className="text-[11px] text-[#8a6521] font-medium">
                Reason: {entry.reason}
              </p>
            )}

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {entry.changes.map((diff, idx) => (
                <span
                  key={`${entry.id}-${idx}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[#fafafb] border border-[#ececec] text-[10.5px]"
                >
                  <span className="font-semibold text-[#777b86]">{diff.field}:</span>
                  <span className="line-through text-rose-700 font-mono">{diff.from}</span>
                  <span className="text-[#979799]">&rarr;</span>
                  <span className="font-bold text-[#17191c] font-mono">{diff.to}</span>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
};
