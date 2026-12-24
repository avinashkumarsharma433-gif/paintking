import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export interface PKDropdownOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  disabled?: boolean;
}

interface PKDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: PKDropdownOption[];
  placeholder?: string;
  compact?: boolean;
  /** Render flat without outer border/radius for inline table cell editing. */
  inlineCell?: boolean;
  triggerClassName?: string;
  /** When true and inside a `[data-pk-dropdown-scope]` container, expands menu width across the full form width and renders at top z-index. */
  expandToScope?: boolean;
  /** Enable typing directly in the field to filter options while strictly requiring dropdown selection. */
  searchable?: boolean;
  searchPlaceholder?: string;
}

export interface DropdownMenuCoords {
  left: number;
  minWidth: number;
  maxWidth: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  fitContent: boolean;
}

export function computeDropdownMenuCoords(
  anchorEl: HTMLElement | null,
  expandToScope: boolean,
  minFallbackWidth = 0
): DropdownMenuCoords | null {
  if (!anchorEl || typeof window === 'undefined') return null;
  const rect = anchorEl.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const scopeEl = expandToScope ? (anchorEl.closest('[data-pk-dropdown-scope]') as HTMLElement | null) : null;
  const scopeRect = scopeEl ? scopeEl.getBoundingClientRect() : null;

  const minWidth = Math.max(rect.width, minFallbackWidth);
  const maxWidth = scopeRect
    ? Math.max(minWidth, Math.min(viewportW - 16, scopeRect.width))
    : Math.max(minWidth, viewportW - 16);

  const left = Math.max(8, Math.min(rect.left, viewportW - minWidth - 8));
  const spaceBelow = viewportH - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

  return {
    left,
    minWidth,
    maxWidth,
    maxHeight: Math.max(140, Math.min(280, openUpward ? spaceAbove : spaceBelow)),
    fitContent: expandToScope,
    ...(openUpward
      ? { bottom: viewportH - rect.top + 6 }
      : { top: rect.bottom + 6 })
  };
}

export function clampDropdownMenuLeft(
  anchorEl: HTMLElement | null,
  menuEl: HTMLElement | null,
  coords: DropdownMenuCoords | null,
  expandToScope: boolean
): number | null {
  if (!anchorEl || !menuEl || !coords || !coords.fitContent || typeof window === 'undefined') {
    return null;
  }
  const rect = anchorEl.getBoundingClientRect();
  const menuRect = menuEl.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const scopeEl = expandToScope ? (anchorEl.closest('[data-pk-dropdown-scope]') as HTMLElement | null) : null;
  const scopeRect = scopeEl ? scopeEl.getBoundingClientRect() : null;
  const rightBound = scopeRect ? Math.min(viewportW - 8, scopeRect.right) : viewportW - 8;
  const clampedLeft = Math.max(8, Math.min(rect.left, rightBound - menuRect.width));
  return Math.abs(clampedLeft - coords.left) > 0.5 ? clampedLeft : null;
}

/**
 * Custom PK-OS styled dropdown replacing native OS select popups.
 * Renders option menu in a top-level portal (z-[99999]) so parent overflow/scroll containers never clip it.
 */
export const PKDropdown: React.FC<PKDropdownProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select option...',
  compact = false,
  inlineCell = false,
  triggerClassName = '',
  expandToScope = false,
  searchable = false,
  searchPlaceholder
}) => {
  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [coords, setCoords] = useState<DropdownMenuCoords | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const justFocusedRef = useRef(false);

  const updateMenuPosition = useCallback(() => {
    const nextCoords = computeDropdownMenuCoords(containerRef.current, expandToScope);
    if (nextCoords) setCoords(nextCoords);
  }, [expandToScope]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      setIsTyping(false);
      setSearchQuery('');
      return;
    }
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
      setIsTyping(false);
      setSearchQuery('');
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setIsTyping(false);
        setSearchQuery('');
      }
    };
    const handleScrollOrResize = (e: Event) => {
      if (e.target && menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      updateMenuPosition();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updateMenuPosition]);

  const selected = options.find(o => o.value === value);

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!searchable || !isTyping || !q) return options;
    const score = (label: string) => {
      const lower = label.trim().toLowerCase();
      if (lower === q) return 0;
      if (lower.startsWith(q)) return 1;
      if (lower.split(/[\s/\-_(),]+/).some(part => part.startsWith(q))) return 2;
      return 3;
    };
    return options
      .filter(
        opt =>
          opt.label.toLowerCase().includes(q) ||
          (opt.sublabel || '').toLowerCase().includes(q)
      )
      .slice()
      .sort((a, b) => score(a.label) - score(b.label));
  }, [options, searchable, isTyping, searchQuery]);

  useLayoutEffect(() => {
    if (!open || !coords) return;
    const adjustedLeft = clampDropdownMenuLeft(containerRef.current, menuRef.current, coords, expandToScope);
    if (adjustedLeft !== null) {
      setCoords(prev => (prev ? { ...prev, left: adjustedLeft } : prev));
    }
  }, [open, coords, filteredOptions.length, expandToScope]);

  const menuPortal =
    open && coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              width: coords.fitContent ? 'max-content' : `${coords.minWidth}px`,
              minWidth: `${coords.minWidth}px`,
              maxWidth: `${coords.maxWidth}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              maxHeight: `${coords.maxHeight}px`
            }}
            onMouseDown={e => e.stopPropagation()}
            className="z-[99999] rounded-[16px] bg-white border border-[#dcdfe4] shadow-2xl p-1.5 overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
          >
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-[#777b86] text-center">No matching option</div>
            ) : (
              filteredOptions.map(opt => {
                const isSelected = opt.value === value;
                const isDisabled = Boolean(opt.disabled);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      if (isDisabled) return;
                      onChange(opt.value);
                      setIsTyping(false);
                      setSearchQuery('');
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-[12px] text-left flex items-center justify-between gap-2.5 transition ${
                      isDisabled
                        ? 'opacity-45 cursor-not-allowed bg-[#fafafb] text-[#979799]'
                        : isSelected
                        ? 'bg-[#faf3e0] text-[#8a6521] font-semibold cursor-pointer'
                        : 'text-[#17191c] hover:bg-[#fafafb] cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-semibold ${expandToScope ? 'whitespace-normal break-words leading-snug' : 'truncate'}`}>
                        {opt.label}
                      </div>
                      {opt.sublabel && (
                        <div className={`text-[11px] font-mono text-[#777b86] ${expandToScope ? 'whitespace-normal break-words' : 'truncate'}`}>{opt.sublabel}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10px] font-mono font-bold text-[#777b86]">
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#c09748]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )
      : null;

  const displayInputValue = isTyping
    ? searchQuery
    : selected && selected.value !== ''
    ? selected.label
    : '';
  const resolvedPlaceholder = searchPlaceholder || placeholder;

  return (
    <div ref={containerRef} className="relative">
      {searchable ? (
        <div
          className={
            inlineCell
              ? `w-full min-h-10 pl-2.5 pr-1.5 py-1.5 flex items-center justify-between gap-1 transition bg-transparent ${
                  open ? 'bg-[#faf7ed]/60 ring-1 ring-inset ring-[#c09748]' : 'hover:bg-[#faf7ed]/40'
                } ${triggerClassName}`
              : `w-full ${compact ? 'h-8 pl-2.5 pr-2 rounded-[10px]' : 'h-10 pl-3 pr-2 rounded-[14px]'} border flex items-center justify-between gap-1.5 transition shadow-2xs ${
                  open
                    ? 'border-[#c09748] bg-white ring-2 ring-[#c09748]/15'
                    : 'border-[#dcdfe4] bg-[#fafafb] hover:bg-white'
                } ${triggerClassName}`
          }
        >
          <input
            ref={inputRef}
            type="text"
            value={displayInputValue}
            placeholder={resolvedPlaceholder}
            onFocus={e => {
              justFocusedRef.current = true;
              setOpen(true);
              setIsTyping(false);
              setSearchQuery('');
              e.currentTarget.select();
            }}
            onMouseUp={e => {
              if (justFocusedRef.current) {
                e.preventDefault();
                justFocusedRef.current = false;
              }
            }}
            onBlur={e => {
              const nextTarget = e.relatedTarget as Node | null;
              if (nextTarget && (containerRef.current?.contains(nextTarget) || menuRef.current?.contains(nextTarget))) {
                return;
              }
              setIsTyping(false);
              setSearchQuery('');
              setOpen(false);
            }}
            onChange={e => {
              setIsTyping(true);
              setSearchQuery(e.target.value);
              if (!open) setOpen(true);
            }}
            onKeyDown={e => {
              if (e.key === 'Escape' || e.key === 'Tab') {
                setIsTyping(false);
                setSearchQuery('');
                setOpen(false);
              } else if (e.key === 'Enter' && open) {
                e.preventDefault();
                const firstValid = filteredOptions.find(o => !o.disabled);
                if (firstValid && (isTyping || !selected)) {
                  onChange(firstValid.value);
                  setIsTyping(false);
                  setSearchQuery('');
                  setOpen(false);
                  inputRef.current?.blur();
                }
              }
            }}
            style={{ outline: 'none', boxShadow: 'none' }}
            className={`w-full min-w-0 bg-transparent border-0 p-0 focus:outline-none focus-visible:outline-none font-semibold text-[#17191c] placeholder:text-[#777b86] ${
              compact ? 'text-[11px]' : inlineCell ? 'text-xs' : 'text-xs sm:text-[13px]'
            }`}
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              if (open) {
                setIsTyping(false);
                setSearchQuery('');
                setOpen(false);
              } else {
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="p-0.5 text-[#8a6521] shrink-0 cursor-pointer"
          >
            <ChevronDown
              className={`${inlineCell ? 'w-3.5 h-3.5' : 'w-4 h-4'} transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(prev => !prev)}
          className={
            inlineCell
              ? `w-full min-h-10 px-2 py-1.5 text-left flex items-center justify-between gap-1 transition cursor-pointer bg-transparent ${
                  open ? 'bg-[#faf7ed]/60 ring-1 ring-inset ring-[#c09748]' : 'hover:bg-[#faf7ed]/40'
                } ${triggerClassName}`
              : `w-full ${compact ? 'h-8 px-2.5 rounded-[10px]' : 'h-10 px-3 rounded-[14px]'} border text-left flex items-center justify-between gap-2 transition cursor-pointer shadow-2xs ${
                  open
                    ? 'border-[#c09748] bg-white ring-2 ring-[#c09748]/15'
                    : 'border-[#dcdfe4] bg-[#fafafb] hover:bg-white'
                } ${triggerClassName}`
          }
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={`font-semibold text-[#17191c] ${
                inlineCell
                  ? 'text-xs leading-snug whitespace-normal break-words'
                  : compact
                  ? 'truncate text-[11px]'
                  : 'truncate text-xs sm:text-[13px]'
              }`}
            >
              {selected ? selected.label : placeholder}
            </span>
            {selected?.badge && !compact && !inlineCell && (
              <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                {selected.badge}
              </span>
            )}
          </span>
          <ChevronDown
            className={`${inlineCell ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#8a6521] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {menuPortal}
    </div>
  );
};
