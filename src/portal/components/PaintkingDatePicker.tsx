import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';

interface PaintkingDatePickerProps {
  value?: string; // YYYY-MM-DD or DD-MM-YYYY format
  onChange: (dateStr: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  minDate?: string;
  maxDate?: string;
  required?: boolean;
  highlightedDates?: string[]; // Dates with production activity to show dot indicator
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export const MIN_PICKER_YEAR = 1950;
const DECADE_JUMPS = [2020, 2010, 2000, 1990, 1980, 1970];

export type CalendarViewMode = 'days' | 'month' | 'year';

interface CalendarMonthYearTriggersProps {
  viewMonth: number;
  viewYear: number;
  viewMode: CalendarViewMode;
  onToggleMode: (mode: 'month' | 'year') => void;
}

export const CalendarMonthYearTriggers: React.FC<CalendarMonthYearTriggersProps> = ({
  viewMonth,
  viewYear,
  viewMode,
  onToggleMode,
}) => (
  <div className="flex items-center gap-1">
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleMode('month');
      }}
      className={`px-2 py-1 rounded-[8px] font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
        viewMode === 'month'
          ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
          : 'text-[#17191c] hover:bg-[#faf7ed] hover:text-[#8a6521] border border-transparent'
      }`}
      title="Select Month"
    >
      <span>{MONTH_NAMES[viewMonth]}</span>
      <ChevronDown className={`w-3 h-3 transition-transform ${viewMode === 'month' ? 'rotate-180 text-[#c09748]' : 'text-[#777b86]'}`} />
    </button>

    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleMode('year');
      }}
      className={`px-2 py-1 rounded-[8px] font-mono font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
        viewMode === 'year'
          ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
          : 'text-[#17191c] hover:bg-[#faf7ed] hover:text-[#8a6521] border border-transparent'
      }`}
      title="Select Year"
    >
      <span>{viewYear}</span>
      <ChevronDown className={`w-3 h-3 transition-transform ${viewMode === 'year' ? 'rotate-180 text-[#c09748]' : 'text-[#777b86]'}`} />
    </button>
  </div>
);

interface CalendarMonthYearGridProps {
  viewMode: 'month' | 'year';
  viewMonth: number;
  viewYear: number;
  onSelectMonth: (monthIdx: number) => void;
  onSelectYear: (year: number) => void;
}

export const CalendarMonthYearGrid: React.FC<CalendarMonthYearGridProps> = ({
  viewMode,
  viewMonth,
  viewYear,
  onSelectMonth,
  onSelectYear,
}) => {
  const currentYear = new Date().getFullYear();
  const maxYear = Math.max(currentYear + 10, viewYear);
  const minYear = Math.min(MIN_PICKER_YEAR, viewYear);
  const yearListRef = useRef<HTMLDivElement>(null);

  const years = Array.from(
    { length: maxYear - minYear + 1 },
    (_, idx) => maxYear - idx
  );

  const scrollToYear = (targetYear: number) => {
    const container = yearListRef.current;
    if (!container) return;
    const btn = container.querySelector<HTMLButtonElement>(`[data-year="${targetYear}"]`);
    if (btn) {
      btn.scrollIntoView({ block: 'center' });
    }
  };

  useEffect(() => {
    if (viewMode === 'year') {
      scrollToYear(viewYear);
    }
  }, [viewMode, viewYear]);

  if (viewMode === 'month') {
    const currentMonth = new Date().getMonth();
    return (
      <div className="grid grid-cols-3 gap-1.5 py-2">
        {SHORT_MONTH_NAMES.map((mName, idx) => {
          const isSelected = idx === viewMonth;
          const isCurrent = idx === currentMonth && viewYear === currentYear;
          return (
            <button
              key={mName}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectMonth(idx);
              }}
              className={`h-9 rounded-[10px] text-xs font-semibold transition cursor-pointer flex items-center justify-center ${
                isSelected
                  ? 'bg-[#c09748] text-white shadow-2xs'
                  : isCurrent
                  ? 'bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]'
                  : 'bg-[#fafafb] hover:bg-[#faf7ed] hover:text-[#8a6521] text-[#17191c] border border-[#ececec]'
              }`}
            >
              {mName}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-2 py-1">
      {/* Quick Decade Jump Strip */}
      <div className="flex items-center gap-1 flex-wrap">
        {DECADE_JUMPS.map(decade => (
          <button
            key={decade}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              scrollToYear(decade + 4);
            }}
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border transition cursor-pointer ${
              viewYear >= decade && viewYear <= decade + 9
                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:border-[#c09748]/50 hover:text-[#17191c]'
            }`}
          >
            {decade}s
          </button>
        ))}
      </div>

      {/* Scrollable 4-Column Year Grid */}
      <div
        ref={yearListRef}
        className="grid grid-cols-4 gap-1.5 max-h-[176px] overflow-y-auto pr-0.5"
      >
        {years.map(yr => {
          const isSelected = yr === viewYear;
          const isCurrent = yr === currentYear;
          return (
            <button
              key={yr}
              type="button"
              data-year={yr}
              onClick={(e) => {
                e.stopPropagation();
                onSelectYear(yr);
              }}
              className={`h-8 rounded-[8px] font-mono text-xs font-semibold transition cursor-pointer flex items-center justify-center ${
                isSelected
                  ? 'bg-[#c09748] text-white shadow-2xs'
                  : isCurrent
                  ? 'bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]'
                  : 'bg-[#fafafb] hover:bg-[#faf7ed] hover:text-[#8a6521] text-[#17191c] border border-[#ececec]'
              }`}
            >
              {yr}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const PaintkingDatePicker: React.FC<PaintkingDatePickerProps> = ({
  value,
  onChange,
  placeholder = 'DD-MM-YYYY',
  className = '',
  disabled = false,
  highlightedDates = [],
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number } | null>(null);

  // Parse initial date or default to current date
  const parseDate = (dStr?: string) => {
    if (!dStr) return new Date();
    if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      const [y, m, d] = dStr.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(dStr)) {
      const [d, m, y] = dStr.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    const d = new Date(dStr);
    return isNaN(d.getTime()) ? new Date() : d;
  };

  const selectedDate = value ? parseDate(value) : null;
  const [viewYear, setViewYear] = useState<number>(() => (selectedDate ? selectedDate.getFullYear() : new Date().getFullYear()));
  const [viewMonth, setViewMonth] = useState<number>(() => (selectedDate ? selectedDate.getMonth() : new Date().getMonth()));
  const [viewMode, setViewMode] = useState<CalendarViewMode>('days');

  // Sync view when value changes
  useEffect(() => {
    if (value) {
      const d = parseDate(value);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [value]);

  // Synchronously compute desktop position BEFORE paint so it NEVER flashes in center
  const calculatePosition = () => {
    if (!triggerRef.current || typeof window === 'undefined') return null;
    if (window.innerWidth < 640) {
      return null; // Mobile: Centered modal
    }

    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 280;
    const popoverHeight = 310;

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 16) {
      left = window.innerWidth - popoverWidth - 16;
    }
    if (left < 16) left = 16;

    let top = rect.bottom + 6;
    // If overflowing bottom of viewport, flip upward
    if (top + popoverHeight > window.innerHeight - 16) {
      top = Math.max(16, rect.top - popoverHeight - 6);
    }

    return { top, left };
  };

  const openCalendar = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    const coords = calculatePosition();
    setPopoverCoords(coords);
    setViewMode('days');
    setIsOpen(true);
  };

  // Keep position updated on scroll or resize
  useLayoutEffect(() => {
    if (isOpen) {
      const coords = calculatePosition();
      setPopoverCoords(coords);

      const handleUpdate = () => {
        const c = calculatePosition();
        setPopoverCoords(c);
      };

      window.addEventListener('resize', handleUpdate);
      window.addEventListener('scroll', handleUpdate, true);
      return () => {
        window.removeEventListener('resize', handleUpdate);
        window.removeEventListener('scroll', handleUpdate, true);
      };
    }
  }, [isOpen]);

  // Click outside listener
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (!isOpen) return;
      if (triggerRef.current && triggerRef.current.contains(e.target as Node)) {
        return;
      }
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const prevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMode === 'month') {
      setViewYear(v => Math.max(MIN_PICKER_YEAR, v - 1));
      return;
    }
    if (viewMode === 'year') {
      setViewYear(v => Math.max(MIN_PICKER_YEAR, v - 12));
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(v => Math.max(MIN_PICKER_YEAR, v - 1));
    } else {
      setViewMonth(v => v - 1);
    }
  };

  const nextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    const maxYear = new Date().getFullYear() + 10;
    if (viewMode === 'month') {
      setViewYear(v => Math.min(maxYear, v + 1));
      return;
    }
    if (viewMode === 'year') {
      setViewYear(v => Math.min(maxYear, v + 12));
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(v => Math.min(maxYear, v + 1));
    } else {
      setViewMonth(v => v + 1);
    }
  };

  const toggleViewMode = (mode: 'month' | 'year') => {
    setViewMode(prev => (prev === mode ? 'days' : mode));
  };

  const selectDay = (day: number) => {
    const formattedMonth = String(viewMonth + 1).padStart(2, '0');
    const formattedDay = String(day).padStart(2, '0');
    const isoString = `${viewYear}-${formattedMonth}-${formattedDay}`;
    onChange(isoString);
    setIsOpen(false);
  };

  const setToday = (e: React.MouseEvent) => {
    e.stopPropagation();
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    onChange(`${y}-${m}-${d}`);
    setViewYear(y);
    setViewMonth(today.getMonth());
    setIsOpen(false);
  };

  const clearDate = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
  };

  // Formatted display text (DD-MM-YYYY)
  const displayValue = (() => {
    if (!value || value.trim() === '') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split('-');
      return `${d}-${m}-${y}`;
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(value)) {
      return value;
    }
    try {
      const d = parseDate(value);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    } catch {
      return value;
    }
  })();

  // Calendar matrix calculation
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sunday
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  const isToday = (day: number) => {
    const today = new Date();
    return (
      today.getDate() === day &&
      today.getMonth() === viewMonth &&
      today.getFullYear() === viewYear
    );
  };

  const isSelected = (day: number) => {
    if (!selectedDate) return false;
    return (
      selectedDate.getDate() === day &&
      selectedDate.getMonth() === viewMonth &&
      selectedDate.getFullYear() === viewYear
    );
  };

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;

  return (
    <>
      {/* Input Trigger Box */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={openCalendar}
        className={`w-full h-9 px-3 rounded-[8px] border bg-white text-xs text-[#17191c] flex items-center justify-between text-left transition-colors cursor-pointer select-none ${
          isOpen
            ? 'border-[#17191c] ring-1 ring-[#17191c]/10 shadow-xs'
            : 'border-[#dcdfe4] hover:border-gray-400'
        } ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : ''} ${className}`}
      >
        <span className={displayValue ? 'text-[#17191c] font-medium font-mono text-xs' : 'text-gray-400 font-sans text-xs'}>
          {displayValue || placeholder}
        </span>
        <CalendarIcon className={`w-3.5 h-3.5 shrink-0 transition-colors ${
          isOpen ? 'text-[#c09748]' : 'text-[#777b86]'
        }`} />
      </button>

      {/* PaintKing Custom Calendar Popover Rendered in Portal with z-[999999] */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[999999] pointer-events-auto">
          {/* Backdrop on mobile (dimmed) or transparent capture on desktop */}
          <div 
            className="fixed inset-0 bg-black/45 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none transition-opacity"
            onClick={() => {
              if (!isMobile) setIsOpen(false);
            }}
          />

          {/* Calendar Card: Fixed at exact top/left on desktop, centered modal on mobile */}
          <div
            ref={popoverRef}
            style={
              !isMobile && popoverCoords
                ? {
                    position: 'fixed',
                    top: `${popoverCoords.top}px`,
                    left: `${popoverCoords.left}px`,
                  }
                : undefined
            }
            className={`bg-white rounded-[16px] sm:rounded-[14px] border border-[#dcdfe4] shadow-2xl p-4 sm:p-3.5 space-y-2.5 animate-in zoom-in-95 duration-100 w-[290px] sm:w-[280px] ${
              isMobile || !popoverCoords
                ? 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10'
                : 'z-10'
            }`}
          >
            {/* Header: Month & Year Selector + Controls + Close Button */}
            <div className="flex items-center justify-between pb-2 border-b border-[#f0f0f2]">
              <CalendarMonthYearTriggers
                viewMonth={viewMonth}
                viewYear={viewYear}
                viewMode={viewMode}
                onToggleMode={toggleViewMode}
              />

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="w-6 h-6 rounded-[6px] hover:bg-gray-100 text-[#777b86] hover:text-[#17191c] flex items-center justify-center transition cursor-pointer"
                  title={viewMode === 'year' ? 'Earlier Years' : viewMode === 'month' ? 'Previous Year' : 'Previous Month'}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={nextMonth}
                  className="w-6 h-6 rounded-[6px] hover:bg-gray-100 text-[#777b86] hover:text-[#17191c] flex items-center justify-center transition cursor-pointer"
                  title={viewMode === 'year' ? 'Later Years' : viewMode === 'month' ? 'Next Year' : 'Next Month'}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                {/* Close Cross Button on top right */}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-6 h-6 rounded-full hover:bg-gray-100 text-[#777b86] hover:text-[#17191c] flex items-center justify-center transition cursor-pointer ml-1"
                  title="Close Calendar"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {viewMode !== 'days' ? (
              <CalendarMonthYearGrid
                viewMode={viewMode}
                viewMonth={viewMonth}
                viewYear={viewYear}
                onSelectMonth={(m) => {
                  setViewMonth(m);
                  setViewMode('days');
                }}
                onSelectYear={(yr) => {
                  setViewYear(yr);
                  setViewMode('days');
                }}
              />
            ) : (
              <>
                {/* Weekday Labels */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {DAY_NAMES.map(d => (
                    <div key={d} className="text-[10px] font-bold text-[#777b86] uppercase">
                      {d}
                    </div>
                  ))}
                </div>

                {/* Calendar Days Matrix */}
                <div className="grid grid-cols-7 gap-1 text-center text-xs">
                  {/* Previous month leading days */}
                  {Array.from({ length: firstDayOfWeek }).map((_, idx) => {
                    const prevDayNum = daysInPrevMonth - firstDayOfWeek + idx + 1;
                    return (
                      <div
                        key={`prev-${idx}`}
                        className="h-7 sm:h-6.5 flex items-center justify-center text-[11px] text-gray-300 font-mono"
                      >
                        {prevDayNum}
                      </div>
                    );
                  })}

                  {/* Current month active days */}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const selected = isSelected(dayNum);
                    const today = isToday(dayNum);

                    const monthStr = String(viewMonth + 1).padStart(2, '0');
                    const dayStr = String(dayNum).padStart(2, '0');
                    const curIso = `${viewYear}-${monthStr}-${dayStr}`;
                    const hasActivity = highlightedDates.some(hd => {
                      if (!hd) return false;
                      if (hd === curIso) return true;
                      if (hd.includes('-') && hd.split('-')[0].length === 2) {
                        const [d, m, y] = hd.split('-');
                        return `${y}-${m}-${d}` === curIso;
                      }
                      return hd.startsWith(curIso);
                    });

                    return (
                      <button
                        key={`cur-${dayNum}`}
                        type="button"
                        onClick={() => selectDay(dayNum)}
                        className={`h-7 sm:h-6.5 w-full rounded-[6px] font-mono text-xs flex items-center justify-center transition cursor-pointer relative ${
                          selected
                            ? 'bg-[#17191c] text-white font-bold shadow-xs'
                            : today
                            ? 'bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be] font-bold hover:bg-[#faf3e0]'
                            : 'text-[#17191c] hover:bg-[#f4f4f5] font-medium'
                        }`}
                      >
                        <span>{dayNum}</span>
                        {/* Dot indicator if work was logged on this date */}
                        {hasActivity && (
                          <span 
                            title="Production & material activity recorded on this date" 
                            className={`w-1.5 h-1.5 rounded-full absolute bottom-0.5 ${
                              selected ? 'bg-[#c09748]' : 'bg-emerald-600'
                            }`} 
                          />
                        )}
                        {!hasActivity && today && !selected && (
                          <span className="w-1 h-1 rounded-full bg-[#c09748] absolute bottom-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Action Footer (Today & Clear Buttons) */}
            <div className="flex items-center justify-between pt-2 border-t border-[#f0f0f2] text-xs">
              <button
                type="button"
                onClick={clearDate}
                className="text-[#777b86] hover:text-rose-600 font-medium cursor-pointer transition flex items-center gap-1 text-[11px]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear</span>
              </button>

              <button
                type="button"
                onClick={setToday}
                className="px-3 py-1 rounded-full bg-[#17191c] hover:bg-[#2a2d32] text-white font-medium text-xs cursor-pointer shadow-2xs transition"
              >
                Today
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
