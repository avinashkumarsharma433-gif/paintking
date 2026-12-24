import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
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
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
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
  expandToScope = false
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updateMenuPosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const scopeEl = expandToScope ? btn.closest('[data-pk-dropdown-scope]') : null;
    const scopeRect = scopeEl ? scopeEl.getBoundingClientRect() : null;

    let left = rect.left;
    let width = rect.width;

    if (scopeRect && scopeRect.width > rect.width) {
      left = Math.max(8, scopeRect.left);
      width = Math.min(window.innerWidth - 16, scopeRect.width);
    } else {
      left = Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8));
    }

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    if (openUpward) {
      setCoords({
        left,
        width,
        bottom: window.innerHeight - rect.top + 6,
        maxHeight: Math.max(140, Math.min(280, spaceAbove))
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + 6,
        maxHeight: Math.max(140, Math.min(280, spaceBelow))
      });
    }
  }, [expandToScope]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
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
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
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

  const menuPortal =
    open && coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              maxHeight: `${coords.maxHeight}px`
            }}
            className="z-[99999] rounded-[16px] bg-white border border-[#dcdfe4] shadow-2xl p-1.5 overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
          >
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs text-[#777b86] text-center">No options</div>
            ) : (
              options.map(opt => {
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
                      <div className={`text-xs font-semibold ${expandToScope ? 'break-words leading-snug' : 'truncate'}`}>
                        {opt.label}
                      </div>
                      {opt.sublabel && (
                        <div className="text-[11px] font-mono text-[#777b86] truncate">{opt.sublabel}</div>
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

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className={
          inlineCell
            ? `w-full min-h-10 px-3 py-1.5 text-left flex items-center justify-between gap-2 transition cursor-pointer bg-transparent ${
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
          className={`w-4 h-4 text-[#8a6521] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {menuPortal}
    </div>
  );
};
