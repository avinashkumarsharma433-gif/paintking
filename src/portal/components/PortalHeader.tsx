import React, { useEffect, useRef, useState } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { PlantLocation } from '../types/portalTypes';
import { Building2, Check, ChevronDown, Lock, Menu } from 'lucide-react';

interface PortalHeaderProps {
  onToggleMobileNav: () => void;
  activeTabLabel: string;
}

const MOBILE_PLANT_OPTIONS: Array<{ id: PlantLocation | 'ALL'; label: string }> = [
  { id: 'ALL', label: 'All Plants' },
  { id: 'Mumbai', label: 'Mumbai' },
  { id: 'Haridwar', label: 'Haridwar' },
  { id: 'Vasai', label: 'Vasai' },
  { id: 'Vapi', label: 'Vapi' }
];

export const PortalHeader: React.FC<PortalHeaderProps> = ({
  onToggleMobileNav,
  activeTabLabel
}) => {
  const {
    currentUser,
    canSwitchPlant,
    activePlant,
    setActivePlant,
    isPlantDayClosed,
    openOverrunCount
  } = usePortalStore();

  const [plantMenuOpen, setPlantMenuOpen] = useState(false);
  const plantMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!plantMenuOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (plantMenuRef.current && !plantMenuRef.current.contains(e.target as Node)) {
        setPlantMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlantMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [plantMenuOpen]);

  const activePlantLabel = activePlant === 'ALL' ? 'All Plants' : activePlant;

  return (
    <header className="lg:hidden sticky top-0 z-40 bg-white/95 backdrop-blur-xl text-[#17191c] border-b border-[#ececec] px-3 py-2 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-2 w-full">
        {/* Left: Drawer Trigger + Current Module */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleMobileNav}
            className="flex items-center justify-center w-8 h-8 rounded-full border border-[#ececec] bg-[#fafafb] hover:bg-[#f2f2f3] text-[#17191c] cursor-pointer shrink-0 active:scale-95 transition"
            title="Open navigation drawer"
            aria-label="Open navigation drawer"
          >
            <Menu className="w-4 h-4 text-[#c09748]" />
          </button>

          <span className="text-xs font-semibold text-[#17191c] truncate">
            {activeTabLabel}
          </span>
        </div>

        {/* Right: Compact Plant Dropdown + Exception Indicator + Profile Drawer Shortcut */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isPlantDayClosed && (
            <span
              className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-semibold"
              title="EOD Locked"
            >
              EOD
            </span>
          )}

          {openOverrunCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-bold font-mono"
              title={`${openOverrunCount} Color Over-run`}
            >
              {openOverrunCount}
            </span>
          )}

          {canSwitchPlant ? (
            <div className="relative" ref={plantMenuRef}>
              <button
                type="button"
                onClick={() => setPlantMenuOpen(prev => !prev)}
                className="h-8 px-2.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                <Building2 className="w-3 h-3 text-[#c09748] shrink-0" />
                <span>{activePlantLabel}</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-150 ${
                    plantMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {plantMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] w-40 bg-white rounded-[14px] border border-[#dcdfe4] shadow-xl p-1 space-y-0.5 z-50">
                  {MOBILE_PLANT_OPTIONS.map(opt => {
                    const isSelected = activePlant === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setActivePlant(opt.id);
                          setPlantMenuOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-[10px] text-xs text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#faf3e0] text-[#8a6521] font-bold'
                            : 'text-[#17191c] hover:bg-[#f2f2f3]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#8a6521]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <span className="h-8 px-2.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#777b86] text-[11px] font-semibold inline-flex items-center gap-1">
              <Building2 className="w-3 h-3 text-[#c09748]" />
              <span>{activePlant}</span>
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}

          <button
            type="button"
            onClick={onToggleMobileNav}
            title="Account & Navigation"
            aria-label="Open Account and Navigation"
            className="relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0 active:scale-95 transition"
          >
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-7 h-7 rounded-full object-cover ring-1.5 ring-[#c09748]"
            />
            <span className="absolute bottom-0.5 right-0.5 w-2 h-2 bg-emerald-500 border-2 border-white rounded-full" />
          </button>
        </div>
      </div>
    </header>
  );
};
