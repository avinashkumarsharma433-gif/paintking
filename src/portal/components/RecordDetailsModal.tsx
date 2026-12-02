import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, X } from 'lucide-react';

export interface RecordDetailBadge {
  label: string;
  tone?: 'gold' | 'neutral' | 'emerald' | 'amber' | 'rose' | 'blue';
}

export interface RecordDetailField {
  label: string;
  value: string | number;
  tone?: 'default' | 'gold' | 'emerald' | 'amber' | 'rose';
  mono?: boolean;
}

export interface RecordDetailHeroSlot {
  label: string;
  value: string | number;
  tone?: 'default' | 'gold' | 'emerald' | 'amber' | 'rose';
  mono?: boolean;
}

export interface RecordDetailTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  widthClass?: string;
  mono?: boolean;
  emphasis?: 'default' | 'emerald' | 'gold' | 'muted';
}

export interface RecordDetailTableRow {
  id: string;
  cells: Record<string, string | number | undefined>;
  mobileTitle?: string;
  mobileSubcode?: string;
  mobileQty?: string;
  mobileSubQty?: string;
}

export interface RecordDetailFooterRow {
  label: string;
  qty?: string | number;
  unit?: string;
  highlighted?: boolean;
}

export interface RecordDetailSignoffCard {
  label: string;
  value: string;
  sublabel?: string;
  badge?: string;
  badgeTone?: 'emerald' | 'gold' | 'amber' | 'neutral';
}

export interface RecordDetailAction {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  variant?: 'gold' | 'primary' | 'secondary';
  title?: string;
}

export interface RecordDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  refNo?: string;
  statusBadge?: RecordDetailBadge;
  subtitle?: string;
  badges?: RecordDetailBadge[];
  heroSlots?: RecordDetailHeroSlot[];
  metadataFields: RecordDetailField[];
  metadataColsClass?: string;
  tableTitle?: string;
  tableTotalLabel?: string;
  columns?: RecordDetailTableColumn[];
  rows?: RecordDetailTableRow[];
  footerSummaryRows?: RecordDetailFooterRow[];
  signoffs?: RecordDetailSignoffCard[];
  remarksLabel?: string;
  remarks?: string;
  actions?: RecordDetailAction[];
  children?: React.ReactNode;
}

const BADGE_CLASSES: Record<NonNullable<RecordDetailBadge['tone']>, string> = {
  gold: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]',
  neutral: 'bg-[#fafafb] text-[#17191c] border-[#ececec]',
  emerald: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  blue: 'bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]',
};

const FIELD_VALUE_CLASSES: Record<NonNullable<RecordDetailField['tone']>, string> = {
  default: 'text-[#17191c]',
  gold: 'text-[#8a6521]',
  emerald: 'text-[#8a6521]',
  amber: 'text-amber-700',
  rose: 'text-rose-700',
};

const CELL_EMPHASIS_CLASSES: Record<NonNullable<RecordDetailTableColumn['emphasis']>, string> = {
  default: 'text-[#17191c] font-medium',
  emerald: 'text-[#8a6521] font-bold',
  gold: 'text-[#8a6521] font-bold',
  muted: 'text-[#777b86] font-normal',
};

const ALIGN_CLASSES: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

/**
 * Universal PK-OS "View Details" Modal & Table Standard.
 * - Full-screen mobile (`<640px`), centered popup tablet/desktop (`sm:max-w-4xl sm:rounded-[24px]`).
 * - Top: Sticky header + Optional Champagne Hero Strip + Open Breathable Spec Grid (strictly MAX 2 details per cell: Label + Value).
 * - Middle: Standardized `#f2f2f3` bordered table on tablet/desktop (`hidden sm:block`) and compact stacked items on mobile (`sm:hidden`).
 * - Bottom: Custody/remarks strip + uniform light pill action footer.
 */
export const RecordDetailsModal: React.FC<RecordDetailsModalProps> = ({
  isOpen,
  onClose,
  title,
  refNo,
  statusBadge,
  subtitle,
  badges = [],
  heroSlots = [],
  metadataFields,
  metadataColsClass = 'grid-cols-2 sm:grid-cols-4',
  tableTitle,
  tableTotalLabel,
  columns = [],
  rows = [],
  footerSummaryRows = [],
  signoffs = [],
  remarksLabel = 'Verification Remarks & Notes',
  remarks,
  actions = [],
  children,
}) => {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const summaryColSpan = Math.max(1, columns.length - 2);

  const modalContent = (
    <div className="fixed inset-0 z-[90000] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden overscroll-none">
      <div className="bg-white w-full h-full sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden overscroll-contain font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150">
        {/* 1. COMPACT EDITORIAL MODAL HEADER */}
        <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3.5 bg-white">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              {refNo && (
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#c09748] shrink-0" />
                  <span className="text-[11px] font-mono font-bold text-[#8a6521] tracking-wide truncate">
                    {refNo}
                  </span>
                </div>
              )}
              <h3 className="text-lg sm:text-[22px] font-serif text-[#17191c] font-normal tracking-tight leading-tight truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11px] font-mono text-[#777b86] truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {statusBadge && (
                <span
                  className={`hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${BADGE_CLASSES[statusBadge.tone || 'neutral']}`}
                >
                  {statusBadge.label}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0 active:scale-95"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {(statusBadge || badges.length > 0) && (
            <div className={`flex items-center gap-1.5 flex-wrap text-[10.5px] ${statusBadge && badges.length === 0 ? 'sm:hidden mt-1.5' : 'mt-2'}`}>
              {statusBadge && (
                <span
                  className={`sm:hidden px-2.5 py-0.5 rounded-full font-semibold border font-mono ${BADGE_CLASSES[statusBadge.tone || 'neutral']}`}
                >
                  {statusBadge.label}
                </span>
              )}
              {badges.map((b, i) => (
                <span
                  key={i}
                  className={`px-2.5 py-0.5 rounded-full font-semibold border font-mono ${BADGE_CLASSES[b.tone || 'neutral']}`}
                >
                  {b.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 2. SCROLLABLE BODY */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
          {/* 2A. TOP JOB / RECORD DETAILS (2-Zone Editorial Layout — Strictly Max 2 Details Per Cell) */}
          {(heroSlots.length > 0 || metadataFields.length > 0) && (
            <div className="space-y-2.5">
              {heroSlots.length > 0 && (
                <div
                  className={`rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] px-4 py-3 grid gap-x-5 gap-y-2.5 ${
                    heroSlots.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {heroSlots.map((slot, idx) => (
                    <div
                      key={idx}
                      className={`min-w-0 space-y-0.5 ${
                        heroSlots.length === 3 && idx === 0 ? 'col-span-2 sm:col-span-1' : ''
                      } ${
                        idx > 0 ? 'sm:border-l sm:border-[#f4e5be] sm:pl-4' : ''
                      }`}
                    >
                      <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
                        {slot.label}
                      </span>
                      <div
                        className={`text-sm font-semibold break-words ${slot.mono ? 'font-mono font-bold' : ''} ${FIELD_VALUE_CLASSES[slot.tone || 'default']}`}
                        title={String(slot.value ?? '-')}
                      >
                        {slot.value ?? '-'}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {metadataFields.length > 0 && (
                <div className={`rounded-[18px] border border-[#ececec] bg-[#fafafb] px-4 py-3.5 grid gap-x-5 gap-y-3 ${metadataColsClass}`}>
                  {metadataFields.map((field, idx) => (
                    <div key={idx} className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
                        {field.label}
                      </span>
                      <div
                        className={`text-xs font-semibold break-words ${field.mono ? 'font-mono font-bold' : ''} ${FIELD_VALUE_CLASSES[field.tone || 'default']}`}
                        title={String(field.value ?? '-')}
                      >
                        {field.value ?? '-'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2B. LINE ITEMS / BREAKDOWN TABLE */}
          {columns.length > 0 && (
            <div className="space-y-2">
              {(tableTitle || tableTotalLabel) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {tableTitle && (
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                      {tableTitle}
                    </span>
                  )}
                  {tableTotalLabel && (
                    <span className="text-[11px] font-mono font-semibold text-[#17191c] bg-[#fafafb] px-2.5 py-0.5 rounded-full border border-[#ececec]">
                      {tableTotalLabel}
                    </span>
                  )}
                </div>
              )}

              {/* Tablet & Desktop Standardized Table */}
              <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                      <tr className="divide-x divide-[#ececec]">
                        {columns.map(col => (
                          <th
                            key={col.key}
                            className={`py-2.5 px-3 ${ALIGN_CLASSES[col.align || 'left']} ${col.widthClass || ''}`}
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {rows.map(row => (
                        <tr key={row.id} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition">
                          {columns.map(col => (
                            <td
                              key={col.key}
                              className={`py-2.5 px-3 ${ALIGN_CLASSES[col.align || 'left']} ${col.mono ? 'font-mono' : ''} ${CELL_EMPHASIS_CLASSES[col.emphasis || 'default']}`}
                            >
                              {row.cells[col.key] ?? '-'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    {footerSummaryRows.length > 0 && (
                      <tfoot className="border-t border-[#dcdfe4] bg-[#fafafb]">
                        {footerSummaryRows.map((fr, idx) => (
                          <tr
                            key={idx}
                            className={`divide-x divide-[#ececec] ${fr.highlighted ? 'bg-[#f2f2f3] font-bold' : 'font-semibold'}`}
                          >
                            <td colSpan={summaryColSpan} className="py-2.5 px-3 text-right text-[11px] uppercase tracking-wider text-[#17191c]">
                              {fr.label}
                            </td>
                            {columns.length >= 2 && (
                              <td className="py-2.5 px-3 text-center font-mono text-xs text-[#17191c]">
                                {fr.qty ?? ''}
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-center text-xs text-[#777b86]">
                              {fr.unit ?? ''}
                            </td>
                          </tr>
                        ))}
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Mobile Unified Card Breakdown */}
              <div className="sm:hidden border border-[#ececec] rounded-[16px] overflow-hidden bg-white divide-y divide-[#ececec]">
                {rows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-[#17191c] break-words">
                        {row.mobileTitle ?? String(Object.values(row.cells)[1] ?? '')}
                      </div>
                      <div className="text-[10.5px] font-mono text-[#777b86]">
                        #{idx + 1}{row.mobileSubcode ? ` • ${row.mobileSubcode}` : ''}
                      </div>
                    </div>
                    {(row.mobileQty || row.mobileSubQty) && (
                      <div className="shrink-0 text-right space-y-0.5 whitespace-nowrap">
                        {row.mobileQty && (
                          <div className="font-mono font-bold text-xs text-[#8a6521]">
                            {row.mobileQty}
                          </div>
                        )}
                        {row.mobileSubQty && (
                          <div className="font-mono text-[10.5px] font-semibold text-[#17191c]">
                            {row.mobileSubQty}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {footerSummaryRows.map((fr, idx) => (
                  <div
                    key={idx}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#17191c] ${
                      fr.highlighted ? 'bg-[#f2f2f3]' : 'bg-[#fafafb]'
                    }`}
                  >
                    <span className="uppercase tracking-wider text-[10px]">{fr.label}</span>
                    <span className="font-mono">
                      {fr.qty ?? ''} {fr.unit ?? ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {children}

          {/* 2C. UNIFIED VERIFICATION & REMARKS PANEL (Matches Spec Grid — Max 2 Details Per Slot) */}
          {(signoffs.length > 0 || remarks) && (
            <div className="rounded-[18px] border border-[#ececec] bg-[#fafafb] px-4 py-3.5 space-y-3">
              {signoffs.length > 0 && (
                <div className="grid grid-cols-2 gap-x-5 gap-y-2.5">
                  {signoffs.map((s, idx) => (
                    <div key={idx} className="min-w-0 space-y-0.5">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
                        {s.label}
                      </span>
                      <div className="font-semibold text-xs text-[#17191c] flex items-center gap-1.5 min-w-0">
                        <BadgeCheck className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                        <span className="truncate" title={s.value}>{s.value}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {remarks && (
                <div className={signoffs.length > 0 ? 'pt-2.5 border-t border-[#ececec] space-y-0.5' : 'space-y-0.5'}>
                  <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">
                    {remarksLabel}
                  </span>
                  <div className="text-xs text-[#17191c] font-medium leading-relaxed">{remarks}</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. STICKY ACTION FOOTER (Shown only when actions exist; header X closes modal) */}
        {actions.length > 0 && (
          <div className="shrink-0 border-t border-[#ececec] px-4 sm:px-6 py-3 bg-[#fafafb] flex items-center justify-end gap-2.5">
            <div className={`grid ${actions.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} sm:flex sm:items-center sm:justify-end gap-2 w-full sm:w-auto`}>
              {actions.map((act, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={act.onClick}
                  title={act.title}
                  className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 whitespace-nowrap shadow-2xs ${
                    act.variant === 'gold'
                      ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                      : act.variant === 'primary'
                        ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                        : 'bg-white hover:bg-gray-50 text-[#777b86] border-[#e5e7eb]'
                  }`}
                >
                  {act.icon}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
