import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Edit3 } from 'lucide-react';

export interface TypeableDropdownOption<TMeta = unknown> {
  id?: string;
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  highlight?: boolean;
  meta?: TMeta;
}

export interface TypeableDropdownProps<TMeta = unknown> {
  value: string;
  onChange: (val: string) => void;
  options?: string[];
  richOptions?: TypeableDropdownOption<TMeta>[];
  selectedOptionId?: string;
  onSelectOption?: (option: TypeableDropdownOption<TMeta>) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  inputClassName?: string;
  /** Render flat without outer border/radius for inline table cell editing. */
  inlineCell?: boolean;
  expandToScope?: boolean;
  headerLabel?: string;
  emptyText?: string;
}

interface FloatingMenuStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function TypeableDropdown<TMeta = unknown>({
  value,
  onChange,
  options = [],
  richOptions,
  selectedOptionId,
  onSelectOption,
  placeholder = 'Type or select...',
  disabled = false,
  required = false,
  className = '',
  inputClassName = '',
  inlineCell = false,
  expandToScope = false,
  headerLabel = 'All Vendor Materials',
  emptyText = 'No matching catalog item — type custom name'
}: TypeableDropdownProps<TMeta>): React.ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [menuStyle, setMenuStyle] = useState<FloatingMenuStyle | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const normalizedOptions = useMemo<TypeableDropdownOption<TMeta>[]>(() => {
    if (richOptions) return richOptions;
    return options.map(opt => ({ value: opt, label: opt }));
  }, [richOptions, options]);

  const updateMenuPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const scopeEl = expandToScope ? (el.closest('[data-pk-dropdown-scope]') as HTMLElement | null) : null;
    const anchorRect = scopeEl ? scopeEl.getBoundingClientRect() : rect;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const width = Math.min(Math.max(anchorRect.width, rect.width, 220), viewportW - 16);
    const left = Math.max(8, Math.min(anchorRect.left, viewportW - width - 8));
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;

    setMenuStyle({
      left,
      width,
      maxHeight: Math.min(280, Math.max(140, openUpward ? spaceAbove : spaceBelow)),
      ...(openUpward
        ? { bottom: viewportH - rect.top + 6 }
        : { top: rect.bottom + 6 })
    });
  }, [expandToScope]);

  useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
        setIsFiltering(false);
      }
    };
    const handleReposition = () => updateMenuPosition();
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen, updateMenuPosition]);

  const trimmedVal = value.trim().toLowerCase();
  const isExactMatch = normalizedOptions.some(
    opt => opt.label.trim().toLowerCase() === trimmedVal
  );
  const filtered = useMemo(() => {
    if (!isFiltering || trimmedVal.length === 0) return normalizedOptions;
    const scoreOption = (opt: TypeableDropdownOption<TMeta>): number => {
      const label = opt.label.trim().toLowerCase();
      if (label === trimmedVal) return 0;
      if (label.startsWith(trimmedVal)) return 1;
      if (label.split(/[\s/\-_(),]+/).some(w => w.startsWith(trimmedVal))) return 2;
      if (label.includes(trimmedVal)) return 3;
      return 4;
    };
    return normalizedOptions
      .filter(
        opt =>
          opt.label.toLowerCase().includes(trimmedVal) ||
          (opt.sublabel || '').toLowerCase().includes(trimmedVal) ||
          (opt.badge || '').toLowerCase().includes(trimmedVal)
      )
      .slice()
      .sort((a, b) => {
        const diff = scoreOption(a) - scoreOption(b);
        if (diff !== 0) return diff;
        return a.label.length - b.label.length;
      });
  }, [normalizedOptions, isFiltering, trimmedVal]);
  const isCustomValue = trimmedVal.length > 0 && !isExactMatch;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          required={required}
          disabled={disabled}
          value={value}
          onChange={e => {
            onChange(e.target.value);
            setIsFiltering(e.target.value.trim().length > 0);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => {
            if (!disabled) {
              setIsFiltering(false);
              setIsOpen(true);
            }
          }}
          onKeyDown={e => {
            if (e.key === 'Escape' || e.key === 'Tab') {
              setIsOpen(false);
              setIsFiltering(false);
            } else if (e.key === 'Enter' && isOpen && filtered.length > 0 && isFiltering) {
              e.preventDefault();
              const first = filtered[0];
              onChange(first.value);
              onSelectOption?.(first);
              setIsOpen(false);
              setIsFiltering(false);
            }
          }}
          placeholder={placeholder}
          className={
            inlineCell
              ? `w-full h-10 pl-3 pr-7 bg-transparent border-0 rounded-none transition text-xs font-medium ${
                  disabled
                    ? 'text-[#979799] cursor-not-allowed opacity-60'
                    : isOpen
                    ? 'bg-[#faf7ed]/60 ring-1 ring-inset ring-[#c09748] text-[#17191c] focus:outline-none focus-visible:outline-none'
                    : 'text-[#17191c] placeholder:text-[#a3a6af] hover:bg-[#faf7ed]/40 focus:bg-[#faf7ed]/60 focus:ring-1 focus:ring-inset focus:ring-[#c09748] focus:outline-none focus-visible:outline-none'
                } ${inputClassName}`
              : `w-full h-10 pl-2.5 pr-8 rounded-[12px] border transition text-xs font-semibold ${
                  disabled
                    ? 'bg-[#f8f9fa] border-[#ececec] text-[#979799] cursor-not-allowed opacity-60'
                    : isOpen
                    ? 'bg-white border-[#c09748] ring-2 ring-[#c09748]/15 text-[#17191c] focus:outline-none'
                    : 'bg-white border-[#dcdfe4] hover:border-[#c09748]/60 text-[#17191c] focus:border-[#c09748] focus:outline-none'
                } ${inputClassName}`
          }
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              const nextOpen = !isOpen;
              setIsOpen(nextOpen);
              setIsFiltering(false);
              if (nextOpen) inputRef.current?.focus();
            }
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-[#777b86] hover:text-[#8a6521] cursor-pointer disabled:cursor-not-allowed transition"
          tabIndex={-1}
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#c09748]' : ''
            }`}
          />
        </button>
      </div>

      {isOpen && !disabled && menuStyle && createPortal(
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: menuStyle.top,
            bottom: menuStyle.bottom,
            left: menuStyle.left,
            width: menuStyle.width,
            maxHeight: menuStyle.maxHeight
          }}
          onMouseDown={e => e.stopPropagation()}
          className="z-[99999] bg-white border border-[#dcdfe4] rounded-[16px] shadow-2xl p-1.5 overflow-y-auto no-scrollbar"
        >
          <div className="text-[9.5px] font-semibold tracking-wider uppercase text-[#8a6521] px-2.5 py-1 bg-[#faf7ed] border border-[#f4e5be]/70 rounded-[8px] mb-1 flex items-center justify-between gap-2">
            <span className="truncate">{headerLabel}</span>
            <span className="text-[9px] font-normal normal-case text-[#777b86] shrink-0">
              {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {isCustomValue && (
            <div className="px-2.5 py-1.5 mb-1 text-[11px] font-medium text-[#8a6521] bg-[#faf7ed] border border-[#f4e5be] rounded-[8px] flex items-center gap-1.5">
              <Edit3 className="w-3 h-3 text-[#c09748] shrink-0" />
              <span className="truncate">Custom entry: &quot;{value}&quot;</span>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="px-3 py-2.5 text-[11px] text-[#777b86] text-center">
              {emptyText}
            </div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((opt, optIdx) => {
                const isSelected = selectedOptionId
                  ? opt.id === selectedOptionId
                  : value.trim().toLowerCase() === opt.label.trim().toLowerCase();
                return (
                  <button
                    key={opt.id || `${opt.value}__${opt.sublabel || ''}__${optIdx}`}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      onSelectOption?.(opt);
                      setIsOpen(false);
                      setIsFiltering(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-[10px] text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#faf3e0] text-[#8a6521] font-bold'
                        : 'text-[#17191c] hover:bg-[#faf7ed] hover:text-[#8a6521] font-medium'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="text-[10px] text-[#777b86] truncate mt-0.5">{opt.sublabel}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            opt.highlight
                              ? 'bg-[#faf7ed] border-[#f4e5be] text-[#8a6521]'
                              : 'bg-[#f2f2f3] border-[#dcdfe4] text-[#777b86]'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#8a6521] shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
