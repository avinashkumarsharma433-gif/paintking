import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, ChevronDown, Filter, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { getLocalIsoDate, normalizeComparableIsoDate } from '../types/portalTypes';
import { PaintkingDatePicker } from './PaintkingDatePicker';

export type DatePreset = 'all' | 'today' | 'yesterday' | 'last_7_days' | 'this_month' | 'custom';

export interface ListFilterState {
  party: string;
  datePreset: DatePreset;
  fromDate: string;
  toDate: string;
  status: string;
  category: string;
}

export const DEFAULT_LIST_FILTERS: ListFilterState = {
  party: 'ALL',
  datePreset: 'all',
  fromDate: '',
  toDate: '',
  status: 'ALL',
  category: 'ALL',
};

export interface FilterChipOption {
  value: string;
  label: string;
}

/**
 * Computes inclusive YYYY-MM-DD bounds for one-tap date filter presets using local calendar time.
 */
export function getDateRangeForPreset(
  preset: DatePreset,
  todayIso: string = getLocalIsoDate()
): { fromDate: string; toDate: string } {
  if (preset === 'all' || preset === 'custom') {
    return { fromDate: '', toDate: '' };
  }
  const [y, m, d] = todayIso.split('-').map(Number);
  const baseDate = new Date(y, (m || 1) - 1, d || 1);

  if (preset === 'today') {
    return { fromDate: todayIso, toDate: todayIso };
  }
  if (preset === 'yesterday') {
    const yest = new Date(baseDate);
    yest.setDate(yest.getDate() - 1);
    const iso = getLocalIsoDate(yest);
    return { fromDate: iso, toDate: iso };
  }
  if (preset === 'last_7_days') {
    const start = new Date(baseDate);
    start.setDate(start.getDate() - 6);
    return { fromDate: getLocalIsoDate(start), toDate: todayIso };
  }
  if (preset === 'this_month') {
    const monthStart = `${String(baseDate.getFullYear())}-${String(baseDate.getMonth() + 1).padStart(2, '0')}-01`;
    return { fromDate: monthStart, toDate: todayIso };
  }
  return { fromDate: '', toDate: '' };
}

/**
 * Checks whether a record date (YYYY-MM-DD, DD-MM-YYYY, or ISO timestamp) falls within inclusive bounds.
 */
export function matchesDateRange(
  rawDate: string | undefined,
  fromDate: string,
  toDate: string
): boolean {
  if (!fromDate && !toDate) return true;
  const iso = normalizeComparableIsoDate(rawDate);
  if (!iso) return false;
  if (fromDate && iso < fromDate) return false;
  if (toDate && iso > toDate) return false;
  return true;
}

/**
 * Formats YYYY-MM-DD cleanly into DD-MM-YYYY for active filter summary chips.
 */
function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    const [y, m, d] = isoDate.slice(0, 10).split('-');
    return `${d}-${m}-${y}`;
  }
  return isoDate;
}

/**
 * Counts how many non-default filter dimensions are currently active.
 */
export function countActiveFilters(filters: ListFilterState): number {
  let count = 0;
  if (filters.party && filters.party !== 'ALL') count += 1;
  if (filters.fromDate || filters.toDate) count += 1;
  if (filters.status && filters.status !== 'ALL') count += 1;
  if (filters.category && filters.category !== 'ALL') count += 1;
  return count;
}

interface FilterToggleButtonProps {
  isOpen: boolean;
  onToggle: () => void;
  activeCount: number;
}

/**
 * Compact pill trigger placed beside the search input so default screens remain calm and uncluttered.
 */
export const FilterToggleButton: React.FC<FilterToggleButtonProps> = ({
  isOpen,
  onToggle,
  activeCount,
}) => {
  const isHighlighted = isOpen || activeCount > 0;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className={`h-8 px-3 rounded-full border text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 active:scale-95 ${
        isHighlighted
          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
          : 'bg-[#fafafb] hover:bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
      }`}
    >
      <SlidersHorizontal className={`w-3.5 h-3.5 ${isHighlighted ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
      <span>Filters</span>
      {activeCount > 0 && (
        <span className="px-1.5 py-0.2 rounded-full bg-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold leading-tight">
          {activeCount}
        </span>
      )}
    </button>
  );
};

interface ActiveFilterChipsProps {
  filters: ListFilterState;
  onChange: (next: ListFilterState) => void;
  onOpenFilter?: () => void;
  statusOptions?: FilterChipOption[];
  categoryOptions?: FilterChipOption[];
}

/**
 * Compact one-line summary chips shown below the toolbar when filters are active; click label to edit or X to remove.
 */
export const ActiveFilterChips: React.FC<ActiveFilterChipsProps> = ({
  filters,
  onChange,
  onOpenFilter,
  statusOptions = [],
  categoryOptions = [],
}) => {
  const activeCount = countActiveFilters(filters);
  if (activeCount === 0) return null;

  const statusLabel = statusOptions.find(o => o.value === filters.status)?.label || filters.status;
  const categoryLabel = categoryOptions.find(o => o.value === filters.category)?.label || filters.category;

  const dateLabel = (() => {
    if (filters.datePreset === 'today') return 'Today';
    if (filters.datePreset === 'yesterday') return 'Yesterday';
    if (filters.datePreset === 'last_7_days') return 'Last 7 Days';
    if (filters.datePreset === 'this_month') return 'This Month';
    if (filters.fromDate && filters.toDate) {
      return filters.fromDate === filters.toDate
        ? formatShortDate(filters.fromDate)
        : `${formatShortDate(filters.fromDate)} → ${formatShortDate(filters.toDate)}`;
    }
    if (filters.fromDate) return `From ${formatShortDate(filters.fromDate)}`;
    if (filters.toDate) return `Till ${formatShortDate(filters.toDate)}`;
    return '';
  })();

  const renderChip = (
    key: string,
    label: string,
    onRemove: () => void,
    icon?: React.ReactNode
  ) => (
    <div
      key={key}
      className="inline-flex items-center rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[11px] font-semibold overflow-hidden shadow-2xs"
    >
      <button
        type="button"
        onClick={onOpenFilter}
        title="Click to edit filters"
        className="pl-2.5 pr-1.5 py-1 inline-flex items-center gap-1 hover:bg-[#f4e5be]/60 transition cursor-pointer"
      >
        {icon}
        <span className="truncate max-w-[190px]">{label}</span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        title={`Remove ${label}`}
        className="pr-2 pl-1 py-1 hover:bg-[#f4e5be] transition cursor-pointer flex items-center"
      >
        <X className="w-3 h-3 shrink-0" />
      </button>
    </div>
  );

  return (
    <div className="px-3 sm:px-4 py-2 bg-[#fafafb] border-b border-[#ececec] flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-medium text-[#777b86] mr-1 inline-flex items-center gap-1">
        <Filter className="w-3 h-3 text-[#c09748]" />
        <span>Filtered:</span>
      </span>

      {filters.party !== 'ALL' &&
        renderChip('party', filters.party, () => onChange({ ...filters, party: 'ALL' }))}

      {dateLabel &&
        renderChip(
          'date',
          dateLabel,
          () => onChange({ ...filters, datePreset: 'all', fromDate: '', toDate: '' }),
          <Calendar className="w-3 h-3 shrink-0" />
        )}

      {filters.category !== 'ALL' &&
        renderChip('category', categoryLabel, () => onChange({ ...filters, category: 'ALL' }))}

      {filters.status !== 'ALL' &&
        renderChip('status', statusLabel, () => onChange({ ...filters, status: 'ALL' }))}

      <button
        type="button"
        onClick={() => onChange({ ...DEFAULT_LIST_FILTERS })}
        className="ml-auto px-2.5 py-1 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
      >
        <RotateCcw className="w-3 h-3" />
        <span>Clear all</span>
      </button>
    </div>
  );
};

interface InlineSelectOption {
  value: string;
  label: string;
}

interface InlineSearchSelectProps {
  options: InlineSelectOption[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
}

/**
 * Self-contained inline searchable dropdown used inside ListFilterModal so users never face a popup over a popup.
 */
const InlineSearchSelect: React.FC<InlineSearchSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  searchable = false,
  searchPlaceholder = 'Search...',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selected = options.find(o => o.value === value);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter(o => o.label.toLowerCase().includes(q))
    : options;

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-expanded={open}
        className={`w-full h-9.5 px-3.5 rounded-[14px] border text-xs font-medium text-[#17191c] flex items-center justify-between gap-2 transition cursor-pointer select-none ${
          open
            ? 'bg-white border-[#c09748] ring-2 ring-[#c09748]/15'
            : 'bg-[#fafafb] hover:bg-[#f2f2f3]/70 border-[#dcdfe4]'
        }`}
      >
        <span className="truncate">
          {selected ? selected.label : <span className="text-[#a3a6af] font-normal">{placeholder}</span>}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#777b86] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#8a6521]' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-[14px] border border-[#dcdfe4] bg-white shadow-xl overflow-hidden animate-in fade-in duration-100">
          {searchable && (
            <div className="p-2 border-b border-[#ececec] bg-[#fafafb]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#777b86] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  autoFocus
                  className="w-full h-8 pl-8 pr-7 rounded-[10px] border border-[#dcdfe4] bg-white text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#777b86] hover:text-[#17191c] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <div className="py-4 px-3 text-center text-xs text-[#777b86]">
                Koi matching name nahi mila.
              </div>
            ) : (
              filtered.map(opt => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-[10px] text-xs text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#faf3e0] text-[#8a6521] font-semibold'
                        : 'text-[#17191c] hover:bg-[#f2f2f3]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#8a6521] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface ListFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  filters: ListFilterState;
  onApply: (next: ListFilterState) => void;
  title?: string;
  partyOptions?: string[];
  partyLabel?: string;
  showDateFilter?: boolean;
  dateLabel?: string;
  categoryLabel?: string;
  categoryOptions?: FilterChipOption[];
  categoryAsDropdown?: boolean;
  statusLabel?: string;
  statusOptions?: FilterChipOption[];
  getMatchCount?: (draft: ListFilterState) => number;
}

const DATE_PRESET_CHIPS: { value: DatePreset; label: string }[] = [
  { value: 'all', label: 'All Dates' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'this_month', label: 'This Month' },
];

/**
 * Clean centered Filter Popup modal (Select -> Apply) keeping the main list screen completely uncluttered.
 */
export const ListFilterModal: React.FC<ListFilterModalProps> = ({
  isOpen,
  onClose,
  filters,
  onApply,
  title = 'Filter Records',
  partyOptions = [],
  partyLabel = 'Customer',
  showDateFilter = true,
  dateLabel = 'Date Range',
  categoryLabel = 'Type',
  categoryOptions = [],
  categoryAsDropdown = false,
  statusLabel = 'Status',
  statusOptions = [],
  getMatchCount,
}) => {
  const [draft, setDraft] = useState<ListFilterState>(filters);

  useEffect(() => {
    if (isOpen) {
      setDraft({ ...filters });
    }
  }, [isOpen, filters]);

  if (!isOpen || typeof document === 'undefined') return null;

  const draftActiveCount = countActiveFilters(draft);
  const previewCount = getMatchCount ? getMatchCount(draft) : undefined;

  const allPartyLabel =
    partyLabel === 'Customer / Vendor'
      ? 'All Customers & Vendors'
      : partyLabel.endsWith('s')
        ? `All ${partyLabel}`
        : `All ${partyLabel}s`;

  const selectOptions: InlineSelectOption[] = [
    { value: 'ALL', label: allPartyLabel },
    ...partyOptions.map(name => ({ value: name, label: name })),
  ];

  const handlePresetClick = (preset: DatePreset) => {
    const range = getDateRangeForPreset(preset);
    setDraft(prev => ({
      ...prev,
      datePreset: preset,
      fromDate: range.fromDate,
      toDate: range.toDate,
    }));
  };

  const handleFromDateChange = (nextFrom: string) => {
    const normalized = normalizeComparableIsoDate(nextFrom);
    setDraft(prev => {
      const adjustedTo =
        normalized && prev.toDate && normalized > prev.toDate ? normalized : prev.toDate;
      return {
        ...prev,
        datePreset: normalized || adjustedTo ? 'custom' : 'all',
        fromDate: normalized,
        toDate: adjustedTo,
      };
    });
  };

  const handleToDateChange = (nextTo: string) => {
    const normalized = normalizeComparableIsoDate(nextTo);
    setDraft(prev => {
      const adjustedFrom =
        normalized && prev.fromDate && normalized < prev.fromDate ? normalized : prev.fromDate;
      return {
        ...prev,
        datePreset: adjustedFrom || normalized ? 'custom' : 'all',
        fromDate: adjustedFrom,
        toDate: normalized,
      };
    });
  };

  const handleApplyClick = () => {
    onApply({ ...draft });
    onClose();
  };

  const renderChipGroup = (
    label: string,
    options: FilterChipOption[],
    selectedValue: string,
    onSelect: (val: string) => void
  ) => (
    <div className="space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777b86]">
        {label}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelect('ALL')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 ${
            selectedValue === 'ALL'
              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
              : 'bg-[#fafafb] hover:bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
          }`}
        >
          All
        </button>
        {options.map(opt => {
          const active = selectedValue === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelect(opt.value)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 ${
                active
                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                  : 'bg-[#fafafb] hover:bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-[90000] flex items-center justify-center p-3 sm:p-4">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs transition-opacity animate-in fade-in duration-150"
        onClick={onClose}
      />

      <div className="relative z-10 bg-white rounded-[24px] border border-[#dcdfe4] shadow-2xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-visible animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#ececec] rounded-t-[24px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-lg font-serif font-normal text-[#17191c] tracking-tight truncate">
              {title}
            </h2>
            {draftActiveCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10.5px] font-mono font-bold shrink-0">
                {draftActiveCount} selected
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Sections (overflow-visible so party dropdown floats cleanly over date range without resizing popup) */}
        <div className="p-5 space-y-5 overflow-visible flex-1">
          {/* 1. Party Selector */}
          {partyOptions.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777b86]">
                {partyLabel}
              </div>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <InlineSearchSelect
                    options={selectOptions}
                    value={draft.party}
                    onChange={val => setDraft(prev => ({ ...prev, party: val || 'ALL' }))}
                    placeholder={`All ${partyLabel}`}
                    searchable
                    searchPlaceholder={`Search ${partyLabel.toLowerCase()}...`}
                  />
                </div>
                {draft.party !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setDraft(prev => ({ ...prev, party: 'ALL' }))}
                    title="Clear party selection"
                    className="w-9.5 h-9.5 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] border border-[#dcdfe4] text-[#777b86] hover:text-[#17191c] flex items-center justify-center shrink-0 cursor-pointer transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. Date Presets & Custom From/To Range */}
          {showDateFilter && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777b86]">
                {dateLabel}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {DATE_PRESET_CHIPS.map(chip => {
                  const isSelected = draft.datePreset === chip.value;
                  return (
                    <button
                      key={chip.value}
                      type="button"
                      onClick={() => handlePresetClick(chip.value)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                          : 'bg-[#fafafb] hover:bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-medium text-[#777b86] block pl-1">From Date</span>
                  <PaintkingDatePicker
                    value={draft.fromDate}
                    onChange={handleFromDateChange}
                    placeholder="Select start date"
                    className="h-9.5! rounded-[14px]! px-3.5! bg-[#fafafb]!"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10.5px] font-medium text-[#777b86] block pl-1">To Date</span>
                  <PaintkingDatePicker
                    value={draft.toDate}
                    onChange={handleToDateChange}
                    placeholder="Select end date"
                    className="h-9.5! rounded-[14px]! px-3.5! bg-[#fafafb]!"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. Tab-Aware Category */}
          {categoryOptions.length > 0 &&
            (!categoryAsDropdown && categoryOptions.length <= 4 ? (
              renderChipGroup(categoryLabel, categoryOptions, draft.category, val =>
                setDraft(prev => ({ ...prev, category: val }))
              )
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777b86]">
                  {categoryLabel}
                </div>
                <InlineSearchSelect
                  options={[{ value: 'ALL', label: `All ${categoryLabel}` }, ...categoryOptions]}
                  value={draft.category}
                  onChange={val => setDraft(prev => ({ ...prev, category: val || 'ALL' }))}
                  placeholder={`All ${categoryLabel}`}
                  searchable
                  searchPlaceholder={`Search ${categoryLabel.toLowerCase()}...`}
                />
              </div>
            ))}

          {/* 4. Tab-Aware Status */}
          {statusOptions.length > 0 &&
            (statusOptions.length <= 4 ? (
              renderChipGroup(statusLabel, statusOptions, draft.status, val =>
                setDraft(prev => ({ ...prev, status: val }))
              )
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777b86]">
                  {statusLabel}
                </div>
                <InlineSearchSelect
                  options={[{ value: 'ALL', label: `All ${statusLabel}` }, ...statusOptions]}
                  value={draft.status}
                  onChange={val => setDraft(prev => ({ ...prev, status: val || 'ALL' }))}
                />
              </div>
            ))}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-5 py-3.5 bg-[#fafafb] border-t border-[#ececec] rounded-b-[24px] flex items-center justify-between gap-2">
          <div>
            {draftActiveCount > 0 && (
              <button
                type="button"
                onClick={() => setDraft({ ...DEFAULT_LIST_FILTERS })}
                className="px-3 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyClick}
              className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {typeof previewCount === 'number'
                  ? `Show ${previewCount} Record${previewCount === 1 ? '' : 's'}`
                  : 'Apply Filters'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
