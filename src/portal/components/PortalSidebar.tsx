import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePortalStore } from '../context/PortalStoreContext';
import { canAccessModuleSubTab, canAccessPortalTab, MODULE_SUB_OPTIONS } from '../utils/portalAuth';
import { usePwaInstallPrompt } from '../utils/usePwaInstallPrompt';
import { PlantLocation } from '../types/portalTypes';
import { supabase } from '../lib/supabaseClient';
import {
  LayoutDashboard,
  Briefcase,
  ReceiptText,
  Boxes,
  PackageCheck,
  ShieldCheck,
  X,
  UserCheck,
  Users,
  Wrench,
  Code2,
  ChevronRight,
  ChevronsUpDown,
  Paintbrush,
  Building2,
  Lock,
  Check,
  KeyRound,
  LogOut,
  ArrowLeft,
  Smartphone,
  type LucideIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export type PortalTab =
  | 'dashboard'
  | 'jobcards'
  | 'painter_desk'
  | 'billing'
  | 'stores'
  | 'qa'
  | 'packing'
  | 'gatepass'
  | 'hr_leave'
  | 'calibration'
  | 'user_management';

export const TAB_LABELS: Record<PortalTab, string> = {
  dashboard: 'Executive Cockpit',
  jobcards: 'Job Cards & Batches',
  painter_desk: 'Painter Floor Desk (Kiosk)',
  billing: 'Billing & PO Rec',
  stores: 'Stores & Inward GRN',
  qa: 'Incoming Quality Control (IQC)',
  packing: 'Packing & Box QR',
  gatepass: 'Gate Security & Inward',
  hr_leave: 'HR Suite & Attendance',
  calibration: 'Equipment Calibration',
  user_management: 'Users & Access Control'
};

interface SubMenuItem {
  label: string;
  subTab: string;
  allowedRoles?: string[];
}

interface NavModuleItem {
  id: PortalTab;
  label: string;
  icon: LucideIcon;
  badge: string | null;
  badgeColor?: string;
  roles: string[];
  subItems: SubMenuItem[];
}

interface DevModuleItem {
  id: PortalTab;
  label: string;
  icon: LucideIcon;
  badge: string;
  defaultSubTab?: string;
  subItems?: SubMenuItem[];
}

interface PortalSidebarProps {
  activeTab: PortalTab;
  onSelectTab: (tab: PortalTab) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onBackToWebsite: () => void;
}

const PLANT_SWITCH_OPTIONS: Array<{ value: PlantLocation; label: string }> = [
  { value: 'Mumbai', label: 'Mumbai Unit' },
  { value: 'Haridwar', label: 'Haridwar Unit' },
  { value: 'Vasai', label: 'Vasai Unit' },
  { value: 'Vapi', label: 'Vapi Unit' }
];

interface SidebarBodyProps {
  activeTab: PortalTab;
  visibleItems: NavModuleItem[];
  visibleDevItems: DevModuleItem[];
  expandedSections: Record<string, boolean>;
  isDevSectionActive: boolean;
  isDevExpanded: boolean;
  toggleSection: (id: string) => void;
  handleTabClick: (item: NavModuleItem) => void;
  handleSubItemClick: (id: PortalTab, subTabKey: string) => void;
  filterSubItemsByRole: (items: SubMenuItem[], parentTabId?: PortalTab) => SubMenuItem[];
  onBackToWebsite: () => void;
  onOpenPasswordModal: () => void;
  showCloseButton?: boolean;
  onCloseMobile?: () => void;
}

const SidebarBody: React.FC<SidebarBodyProps> = React.memo(({
  activeTab,
  visibleItems,
  visibleDevItems,
  expandedSections,
  isDevSectionActive,
  isDevExpanded,
  toggleSection,
  handleTabClick,
  handleSubItemClick,
  filterSubItemsByRole,
  onBackToWebsite,
  onOpenPasswordModal,
  showCloseButton = false,
  onCloseMobile
}) => {
  const {
    currentUser,
    activePlant,
    setActivePlant,
    canSwitchPlant,
    isPlantDayClosed,
    openOverrunCount,
    activeSubTab,
    logoutUser
  } = usePortalStore();

  const [plantMenuOpen, setPlantMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const plantDropdownRef = useRef<HTMLDivElement>(null);
  const accountDropdownRef = useRef<HTMLDivElement>(null);
  const { canInstall, isStandalone, showIosHint, triggerInstall } = usePwaInstallPrompt();

  useEffect(() => {
    if (!plantMenuOpen && !accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (plantMenuOpen && plantDropdownRef.current && !plantDropdownRef.current.contains(e.target as Node)) {
        setPlantMenuOpen(false);
      }
      if (accountMenuOpen && accountDropdownRef.current && !accountDropdownRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlantMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [plantMenuOpen, accountMenuOpen]);

  const activePlantLabel =
    PLANT_SWITCH_OPTIONS.find(p => p.value === activePlant)?.label ||
    (activePlant && activePlant !== 'ALL' ? `${activePlant} Unit` : 'Mumbai Unit');

  return (
    <>
      {/* 1. Brand Logo + Single-Line Plant Switcher */}
      <div className="px-3.5 pt-3.5 pb-3 border-b border-[#ececec] bg-white space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <img src="/logo.svg" alt="PaintKing" className="h-6 w-auto object-contain" />
          {showCloseButton && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] cursor-pointer transition"
              aria-label="Close navigation drawer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Clean Single-Line Plant Selector Dropdown */}
        {canSwitchPlant ? (
          <div className="relative" ref={plantDropdownRef}>
            <button
              type="button"
              onClick={() => setPlantMenuOpen(prev => !prev)}
              aria-expanded={plantMenuOpen}
              className={`w-full h-9 px-3 rounded-[12px] border text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                plantMenuOpen
                  ? 'bg-white border-[#c09748] ring-2 ring-[#c09748]/15 text-[#17191c]'
                  : 'bg-[#fafafb] hover:bg-[#f2f2f3] border-[#ececec] text-[#17191c]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                <span className="truncate">{activePlantLabel}</span>
              </span>
              <ChevronsUpDown className="w-3.5 h-3.5 text-[#777b86] shrink-0" />
            </button>

            {plantMenuOpen && (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white rounded-[14px] border border-[#dcdfe4] shadow-xl p-1 space-y-0.5 z-50">
                {PLANT_SWITCH_OPTIONS.map(opt => {
                  const isSelected = activePlant === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setActivePlant(opt.value);
                        setPlantMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-[10px] text-xs text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#faf3e0] text-[#8a6521] font-bold'
                          : 'text-[#17191c] hover:bg-[#f2f2f3]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#8a6521] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="w-full h-9 px-3 rounded-[12px] border border-[#ececec] bg-[#fafafb] text-xs font-semibold text-[#17191c] flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <Building2 className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
              <span className="truncate">{activePlant} Unit</span>
            </span>
            <Lock className="w-3 h-3 text-[#777b86] shrink-0" />
          </div>
        )}
      </div>

      {/* 2. Scrollable Streamlined Navigation Links */}
      <nav className="p-2.5 space-y-0.5 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
        {visibleItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const allowedSubItems = filterSubItemsByRole(item.subItems, item.id);
          const hasSubMenu = allowedSubItems.length > 1;
          const isExpanded = hasSubMenu && !!expandedSections[item.id];

          return (
            <div key={item.id}>
              <div
                onClick={() => handleTabClick(item)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-full transition select-none cursor-pointer border ${
                  isActive
                    ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521] shadow-2xs'
                    : 'bg-transparent border-transparent text-[#17191c] hover:bg-[#fafafb]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition ${
                      isActive ? 'text-[#8a6521]' : 'text-[#777b86]'
                    }`}
                  />
                  <span
                    className={`text-[12.5px] truncate ${
                      isActive ? 'font-bold text-[#8a6521]' : 'font-medium text-[#17191c]'
                    }`}
                  >
                    {item.label}
                  </span>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-mono font-bold shrink-0 ${
                        item.badgeColor || 'bg-[#f2f2f3] text-[#777b86]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>

                {hasSubMenu && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      toggleSection(item.id);
                    }}
                    className="lg:hidden p-1 rounded-full hover:bg-black/5 text-[#777b86] hover:text-[#17191c] transition shrink-0 cursor-pointer"
                    aria-label="Toggle sub-options"
                  >
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isExpanded ? 'rotate-90 text-[#8a6521]' : ''
                      }`}
                    />
                  </button>
                )}
              </div>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: 'easeInOut' }}
                    className="lg:hidden overflow-hidden"
                  >
                    <div className="ml-4 pl-2.5 my-1 border-l border-[#ececec] space-y-0.5">
                      {allowedSubItems.map((sub, sIdx) => {
                        const isSubActive =
                          isActive &&
                          (activeSubTab === sub.subTab ||
                            (!activeSubTab && sIdx === 0) ||
                            (item.id === 'stores' && sub.subTab === 'PENDING' && activeSubTab === 'GRN_REGISTER') ||
                            (item.id === 'stores' && sub.subTab === 'TRACKER' && activeSubTab === 'STOCK_EXHAUSTED') ||
                            (item.id === 'stores' && sub.subTab === 'REQUISITIONS' && activeSubTab === 'ISSUED_SLIPS') ||
                            (item.id === 'packing' && sub.subTab === 'fg_labels' && (activeSubTab === 'PACKING_SLIPS' || activeSubTab === 'TRACEABILITY' || activeSubTab === 'PALLET')) ||
                            (item.id === 'qa' && !activeSubTab && sub.subTab === 'IQC'));
                        return (
                          <button
                            key={sub.subTab}
                            type="button"
                            onClick={() => handleSubItemClick(item.id, sub.subTab)}
                            className={`w-full text-left py-1.5 px-3 rounded-full text-[11.5px] flex items-center gap-2 transition cursor-pointer ${
                              isSubActive
                                ? 'bg-[#faf7ed] text-[#8a6521] font-semibold'
                                : 'text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isSubActive ? 'bg-[#c09748]' : 'bg-[#dcdfe4]'
                              }`}
                            />
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}

        {/* Work-in-Progress Draft Modules */}
        {visibleDevItems.length > 0 && (
          <div className="pt-2 mt-2 border-t border-dashed border-[#ececec]">
            <button
              type="button"
              onClick={() => toggleSection('__development__')}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-full transition cursor-pointer border ${
                isDevSectionActive
                  ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                  : 'border-transparent text-[#777b86] hover:bg-[#fafafb] hover:text-[#17191c]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Code2 className={`w-4 h-4 shrink-0 ${isDevSectionActive ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span className="text-[12.5px] font-semibold truncate">Development</span>
                <span className="px-1.5 py-0.2 rounded-full text-[9.5px] font-mono font-bold bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] shrink-0">
                  Draft • {visibleDevItems.length}
                </span>
              </div>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                  isDevExpanded ? 'rotate-90 text-[#8a6521]' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {isDevExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: 'easeInOut' }}
                  className="overflow-hidden"
                >
                  <div className="ml-4 pl-2.5 my-1 border-l border-dashed border-[#ececec] space-y-1">
                    {visibleDevItems.map(dev => {
                      const DevIcon = dev.icon;
                      const isDevItemActive = activeTab === dev.id;
                      const devSubItems = dev.subItems ? filterSubItemsByRole(dev.subItems) : [];

                      return (
                        <div key={dev.id} className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => handleSubItemClick(dev.id, dev.defaultSubTab || '')}
                            className={`w-full text-left px-3 py-1.5 rounded-full flex items-center justify-between gap-2 transition cursor-pointer text-[11.5px] ${
                              isDevItemActive
                                ? 'bg-[#faf3e0] text-[#8a6521] font-bold border border-[#f4e5be]'
                                : 'text-[#17191c] hover:bg-[#fafafb] border border-transparent font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <DevIcon className={`w-3.5 h-3.5 shrink-0 ${isDevItemActive ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                              <span className="truncate">{dev.label}</span>
                            </div>
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono font-semibold bg-[#f2f2f3] text-[#777b86] shrink-0">
                              {dev.badge}
                            </span>
                          </button>

                          {isDevItemActive && devSubItems.length > 0 && (
                            <div className="ml-3 pl-2 border-l border-[#ececec] space-y-0.5">
                              {devSubItems.map((sub, sIdx) => {
                                const isSubActive = activeSubTab === sub.subTab || (!activeSubTab && sIdx === 0);
                                return (
                                  <button
                                    key={sub.subTab}
                                    type="button"
                                    onClick={() => handleSubItemClick(dev.id, sub.subTab)}
                                    className={`w-full text-left py-1 px-2.5 rounded-full text-[11px] transition cursor-pointer truncate ${
                                      isSubActive
                                        ? 'bg-[#faf7ed] text-[#8a6521] font-semibold'
                                        : 'text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb]'
                                    }`}
                                  >
                                    {sub.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </nav>

      {/* 3. Pinned Bottom: Exceptions (Only when triggered) + Account Menu + Back to Website */}
      <div className="p-2.5 border-t border-[#ececec] bg-[#fafafb] space-y-1.5 shrink-0 relative" ref={accountDropdownRef}>
        {(isPlantDayClosed || openOverrunCount > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1">
            {isPlantDayClosed && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-semibold">
                <Lock className="w-2.5 h-2.5 text-rose-600" />
                <span>EOD Locked</span>
              </span>
            )}
            {openOverrunCount > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold">
                {openOverrunCount} Color Over-run
              </span>
            )}
          </div>
        )}

        {/* Upward Account Popover */}
        <AnimatePresence>
          {accountMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-2.5 right-2.5 bottom-[calc(100%+6px)] bg-white rounded-[18px] border border-[#dcdfe4] shadow-[0_14px_36px_rgba(0,0,0,0.12)] p-3 space-y-2.5 z-50"
            >
              <div className="pb-2 border-b border-[#f2f2f3] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#17191c] truncate">{currentUser.name}</span>
                  <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shrink-0">
                    {currentUser.role}
                  </span>
                </div>
                {currentUser.email && (
                  <div className="text-[11px] font-mono text-[#777b86] truncate">{currentUser.email}</div>
                )}
                <div className="text-[11px] text-[#777b86] truncate">{currentUser.roleTitle}</div>
                <div className="flex items-center gap-1.5 pt-0.5 text-[10px] font-mono text-[#8a6521]">
                  <ShieldCheck className="w-3 h-3 text-[#c09748] shrink-0" />
                  <span className="truncate">
                    Assigned:{' '}
                    <strong>
                      {currentUser.assignedPlant === 'ALL'
                        ? 'All Plants'
                        : currentUser.assignedPlant || activePlant}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onCloseMobile?.();
                    onOpenPasswordModal();
                  }}
                  className="w-full px-3 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Change Password</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    logoutUser();
                  }}
                  className="w-full px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* User Profile Row */}
        <button
          type="button"
          onClick={() => setAccountMenuOpen(prev => !prev)}
          aria-expanded={accountMenuOpen}
          className={`w-full px-2.5 py-2 rounded-[12px] border flex items-center justify-between gap-2 transition cursor-pointer text-left ${
            accountMenuOpen
              ? 'bg-white border-[#c09748] shadow-2xs'
              : 'bg-white/70 hover:bg-white border-[#ececec]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-7 h-7 rounded-full object-cover ring-1.5 ring-[#c09748]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 border-2 border-white rounded-full" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs font-semibold text-[#17191c] truncate">{currentUser.name}</div>
              <div className="text-[10px] text-[#777b86] truncate">{currentUser.roleTitle}</div>
            </div>
          </div>

          <ChevronsUpDown className="w-3.5 h-3.5 text-[#777b86] shrink-0" />
        </button>

        {canInstall && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="w-full px-3 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
              <span>Install ERP App</span>
            </button>
            {showIosHint && (
              <div className="px-2.5 py-1.5 rounded-[12px] bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10.5px] leading-snug text-center">
                Tap Safari <strong>Share</strong> → <strong>Add to Home Screen</strong>
              </div>
            )}
          </div>
        )}

        {/* Back to Public Website Link (hidden inside installed standalone ERP app) */}
        {!isStandalone && (
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              onBackToWebsite();
            }}
            className="w-full px-2.5 py-1.5 rounded-[10px] text-[11.5px] font-medium text-[#777b86] hover:text-[#17191c] hover:bg-white transition flex items-center gap-2 cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Main Website</span>
          </button>
        )}
      </div>
    </>
  );
});

export const PortalSidebar: React.FC<PortalSidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen = false,
  onCloseMobile,
  onBackToWebsite
}) => {
  const {
    currentUser,
    openOverrunCount,
    setActiveSubTab
  } = usePortalStore();

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    [activeTab]: true
  });

  // Change Password Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwStatus, setPwStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isUpdatingPw, setIsUpdatingPw] = useState(false);

  const toggleSection = (id: string) => {
    setExpandedSections(prev => (prev[id] ? {} : { [id]: true }));
  };

  const navItems: NavModuleItem[] = [
    {
      id: 'dashboard',
      label: 'Executive Cockpit',
      icon: LayoutDashboard,
      badge: null,
      roles: ['DIRECTOR', 'PLANT_HEAD'],
      subItems: [{ label: 'Operations', subTab: 'OPERATIONS' }]
    },
    {
      id: 'jobcards',
      label: 'Job Cards & Batches',
      icon: Briefcase,
      badge: openOverrunCount > 0 ? 'Over-run' : null,
      badgeColor: 'bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521]',
      roles: ['DIRECTOR', 'PLANT_HEAD', 'PRODUCTION', 'QA_QC', 'MANAGER_QA', 'OPERATOR', 'DEPT_INCHARGE'],
      subItems: [
        { label: 'Priority Queue & JCs', subTab: 'PRIORITY_QUEUE' },
        { label: 'Store Demands (MRN)', subTab: 'REQUISITIONS' },
        { label: 'Booth Fleet', subTab: 'BOOTH_FLEET' }
      ]
    },
    {
      id: 'stores',
      label: 'Stores & Inward GRN',
      icon: Boxes,
      badge: null,
      roles: ['DIRECTOR', 'PLANT_HEAD', 'STORES'],
      subItems: [
        { label: 'Inward GRN', subTab: 'PENDING' },
        { label: 'Stock Ledger', subTab: 'TRACKER' },
        { label: 'Stock & Issues', subTab: 'REQUISITIONS' },
        { label: 'FG Dispatch', subTab: 'FG_DISPATCH' }
      ]
    },
    {
      id: 'qa',
      label: 'Quality Assurance (QA)',
      icon: ShieldCheck,
      badge: null,
      roles: ['DIRECTOR', 'PLANT_HEAD', 'QA_QC', 'MANAGER_QA', 'IQC_INSPECTOR', 'FPA_IPQC_INSPECTOR', 'OQC_PDI_INSPECTOR'],
      subItems: [
        { label: 'Inward Quality (IQC)', subTab: 'IQC' },
        { label: 'Golden Part (FPA)', subTab: 'FPA' },
        { label: 'In-Process (IPQC)', subTab: 'IPQC' },
        { label: 'Outgoing Quality (OQC)', subTab: 'OQC' },
        { label: 'Pre-Dispatch (PDI)', subTab: 'PDI' }
      ]
    },
    {
      id: 'packing',
      label: 'Packing & Box QR',
      icon: PackageCheck,
      badge: null,
      roles: ['DIRECTOR', 'PLANT_HEAD', 'STORES', 'PRODUCTION', 'QA_QC', 'MANAGER_QA', 'OQC_PDI_INSPECTOR'],
      subItems: [
        { label: 'Packing Queue', subTab: 'oqc_queue' },
        { label: 'FG Stock & Box QR', subTab: 'fg_labels' }
      ]
    },
    {
      id: 'gatepass',
      label: 'Gate Pass Security',
      icon: ShieldCheck,
      badge: null,
      roles: ['DIRECTOR', 'PLANT_HEAD', 'SECURITY', 'STORES'],
      subItems: [
        { label: 'Inward (RGP / NRGP)', subTab: 'INWARD' },
        { label: 'Outward (OGP)', subTab: 'OUTWARD' },
        { label: 'Vehicle Log', subTab: 'GATE_PASS' },
        { label: 'Vendors & Customers', subTab: 'MASTER_DIRECTORY' }
      ]
    },
    {
      id: 'user_management',
      label: 'Users & Access',
      icon: Users,
      badge: null,
      roles: ['SUPER_ADMIN'],
      subItems: [{ label: 'Staff & Modules', subTab: 'DIRECTORY' }]
    }
  ];

  const visibleItems = navItems.filter(item => canAccessPortalTab(currentUser, item.id));

  const devItems: DevModuleItem[] = [
    {
      id: 'painter_desk',
      label: 'Painter Floor Desk',
      icon: Paintbrush,
      badge: 'Draft',
      defaultSubTab: 'PENDING',
      subItems: [
        { label: 'Pending Work', subTab: 'PENDING' },
        { label: 'Completed Work', subTab: 'COMPLETED' }
      ]
    },
    {
      id: 'billing',
      label: 'Billing & PO Rec',
      icon: ReceiptText,
      badge: 'Draft',
      defaultSubTab: 'TAX_INVOICE',
      subItems: [
        { label: 'Tax Invoices', subTab: 'TAX_INVOICE' },
        { label: 'Delivery Challans', subTab: 'DELIVERY_CHALLAN' },
        { label: 'PDI Clearance', subTab: 'PDI_CLEARED' },
        { label: 'PO Reconciliation', subTab: 'PO_RECON' }
      ]
    },
    {
      id: 'hr_leave',
      label: 'HR & Admin',
      icon: UserCheck,
      badge: 'Draft',
      defaultSubTab: 'TERMINAL',
      subItems: [
        { label: 'Face Terminal', subTab: 'TERMINAL' },
        { label: 'Attendance Register', subTab: 'REGISTER', allowedRoles: ['DIRECTOR', 'PLANT_HEAD', 'HR', 'DEPT_INCHARGE', 'PRODUCTION', 'STORES', 'QA_QC', 'MANAGER_QA', 'IQC_INSPECTOR', 'FPA_IPQC_INSPECTOR', 'OQC_PDI_INSPECTOR', 'BILLING'] },
        { label: 'Employee Master', subTab: 'DIRECTORY', allowedRoles: ['DIRECTOR', 'PLANT_HEAD', 'HR'] },
        { label: 'Leave Sanctions', subTab: 'LEAVE', allowedRoles: ['DIRECTOR', 'PLANT_HEAD', 'HR', 'DEPT_INCHARGE', 'PRODUCTION', 'STORES', 'QA_QC', 'MANAGER_QA', 'IQC_INSPECTOR', 'FPA_IPQC_INSPECTOR', 'OQC_PDI_INSPECTOR', 'BILLING', 'SECURITY', 'OPERATOR'] },
        { label: 'Recognition Lab', subTab: 'LAB', allowedRoles: ['DIRECTOR', 'PLANT_HEAD', 'HR'] },
        { label: 'Payroll & OT', subTab: 'PAYROLL', allowedRoles: ['DIRECTOR', 'PLANT_HEAD', 'HR'] },
        { label: 'Shift Rules', subTab: 'SHIFTS', allowedRoles: ['DIRECTOR', 'PLANT_HEAD', 'HR'] }
      ]
    },
    {
      id: 'calibration',
      label: 'Calibration',
      icon: Wrench,
      badge: 'Draft',
      defaultSubTab: 'EQUIPMENT_REG'
    }
  ];

  const visibleDevItems =
    currentUser.role === 'SUPER_ADMIN'
      ? devItems.filter(item => canAccessPortalTab(currentUser, item.id))
      : [];
  const isDevSectionActive = visibleDevItems.some(d => d.id === activeTab);
  const isDevExpanded = Boolean(expandedSections['__development__']);

  useEffect(() => {
    setExpandedSections(isDevSectionActive ? { __development__: true } : { [activeTab]: true });
  }, [activeTab, isDevSectionActive]);

  const filterSubItemsByRole = (items: SubMenuItem[], parentTabId?: PortalTab) =>
    items.filter(sub => {
      if (parentTabId && parentTabId in MODULE_SUB_OPTIONS) {
        return canAccessModuleSubTab(currentUser, parentTabId, sub.subTab);
      }
      return (
        !sub.allowedRoles ||
        currentUser.role === 'SUPER_ADMIN' ||
        currentUser.role === 'DIRECTOR' ||
        currentUser.role === 'PLANT_HEAD' ||
        sub.allowedRoles.includes(currentUser.role)
      );
    });

  const handleTabClick = (item: NavModuleItem) => {
    onSelectTab(item.id);
    const allowedSubs = filterSubItemsByRole(item.subItems, item.id);
    if (allowedSubs.length > 0) {
      setActiveSubTab(allowedSubs[0].subTab);
    }
    setExpandedSections({ [item.id]: true });
    onCloseMobile?.();
  };

  const handleSubItemClick = (id: PortalTab, subTabKey: string) => {
    onSelectTab(id);
    setActiveSubTab(subTabKey);
    const isDevTarget = devItems.some(d => d.id === id);
    setExpandedSections(isDevTarget ? { __development__: true } : { [id]: true });
    onCloseMobile?.();
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    if (newPassword.length < 8) {
      setPwStatus({ type: 'error', text: 'Password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwStatus({ type: 'error', text: 'Passwords do not match.' });
      return;
    }

    setIsUpdatingPw(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPwStatus({ type: 'error', text: error.message });
      } else {
        setPwStatus({ type: 'success', text: 'Password updated successfully.' });
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setShowPasswordModal(false);
          setPwStatus(null);
        }, 1200);
      }
    } finally {
      setIsUpdatingPw(false);
    }
  };

  const sharedBodyProps = {
    activeTab,
    visibleItems,
    visibleDevItems,
    expandedSections,
    isDevSectionActive,
    isDevExpanded,
    toggleSection,
    handleTabClick,
    handleSubItemClick,
    filterSubItemsByRole,
    onBackToWebsite,
    onOpenPasswordModal: () => setShowPasswordModal(true),
    onCloseMobile
  };

  return (
    <>
      {/* Desktop Permanent Left Sidebar (Full Screen Height, No Top Header Needed) */}
      <aside className="hidden lg:flex lg:w-64 xl:w-[272px] bg-white border-r border-[#ececec] flex-col shrink-0 h-full">
        <SidebarBody {...sharedBodyProps} />
      </aside>

      {/* Mobile Slide-out Drawer (Always-mounted GPU layer for instant 60fps slide-in/out animation) */}
      <div
        onClick={onCloseMobile}
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 bg-black/45 z-50 lg:hidden transition-[opacity,visibility] duration-300 ease-out ${
          mobileOpen ? 'opacity-100 visible pointer-events-auto cursor-pointer' : 'opacity-0 invisible pointer-events-none'
        }`}
      />

      <aside
        aria-hidden={!mobileOpen}
        style={{ transform: mobileOpen ? 'translate3d(0, 0, 0)' : 'translate3d(-100%, 0, 0)' }}
        className={`fixed inset-y-0 left-0 w-[280px] sm:w-[300px] max-w-[85vw] bg-white border-r border-[#ececec] flex flex-col z-50 shadow-2xl lg:hidden overflow-hidden will-change-transform transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
      >
        <SidebarBody {...sharedBodyProps} showCloseButton />
      </aside>

      {/* Change Password Modal */}
      {showPasswordModal &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-[#17191c]/45 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-[24px] border border-[#ececec] shadow-2xl w-full max-w-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-serif font-normal text-[#17191c]">Change Password</h3>
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="p-1.5 rounded-full hover:bg-[#f2f2f3] text-[#777b86] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pwStatus && (
                <div
                  className={`p-3 rounded-[16px] text-xs border ${
                    pwStatus.type === 'error'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {pwStatus.text}
                </div>
              )}

              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-[#777b86] mb-1">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] text-xs focus:bg-white focus:border-[#c09748] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-[#777b86] mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] text-xs focus:bg-white focus:border-[#c09748] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingPw}
                    className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer transition active:scale-95"
                  >
                    {isUpdatingPw ? 'Saving...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
