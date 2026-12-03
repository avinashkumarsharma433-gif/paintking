import React, { useState, useEffect } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { canAccessPortalTab } from '../utils/portalAuth';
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
  Paintbrush,
  Lock,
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
}

const PLANT_SWITCH_OPTIONS: Array<{ value: 'ALL' | 'Haridwar' | 'Vasai' | 'Vapi' | 'Mumbai'; label: string }> = [
  { value: 'ALL', label: 'All Plants' },
  { value: 'Mumbai', label: 'Mumbai' },
  { value: 'Haridwar', label: 'Haridwar' },
  { value: 'Vasai', label: 'Vasai' },
  { value: 'Vapi', label: 'Vapi' }
];

export const PortalSidebar: React.FC<PortalSidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen = false,
  onCloseMobile
}) => {
  const {
    currentUser,
    openOverrunCount,
    balanceReturnSlips,
    activePlant,
    setActivePlant,
    canSwitchPlant,
    isPlantDayClosed,
    activeSubTab,
    setActiveSubTab
  } = usePortalStore();

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    [activeTab]: true
  });

  useEffect(() => {
    setExpandedSections(prev => ({
      ...prev,
      [activeTab]: true
    }));
  }, [activeTab]);

  const toggleSection = (id: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const pendingReturnsCount =
    balanceReturnSlips?.filter(r => r.status === 'Pending Store Verification').length || 0;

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
      badge: pendingReturnsCount > 0 ? `${pendingReturnsCount} Returns` : null,
      badgeColor: 'bg-amber-50 border border-amber-200 text-amber-800',
      roles: ['DIRECTOR', 'PLANT_HEAD', 'STORES'],
      subItems: [
        { label: 'Stock Tracker', subTab: 'TRACKER' },
        { label: 'Production Demands (MRN)', subTab: 'REQUISITIONS' },
        { label: 'Issued Slips (MIN)', subTab: 'ISSUED_SLIPS' },
        { label: 'Pending Inwards', subTab: 'PENDING' },
        { label: 'Floor Returns (RTN)', subTab: 'RETURNS' },
        { label: 'FG Stock & Billing', subTab: 'FG_DISPATCH' }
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
        { label: 'Packing Slips & QR', subTab: 'PACKING_SLIPS' },
        { label: 'Barcode Traceability', subTab: 'TRACEABILITY' },
        { label: 'Lot Palletization', subTab: 'PALLET' }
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
        { label: 'Vendors & Parties', subTab: 'MASTER_DIRECTORY' }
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

  // Work-In-Progress Modules grouped under collapsible "Development" drawer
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

  const visibleDevItems = devItems.filter(item => canAccessPortalTab(currentUser, item.id));
  const isDevSectionActive = visibleDevItems.some(d => d.id === activeTab);
  const isDevExpanded = expandedSections['__development__'] ?? isDevSectionActive;

  const filterSubItemsByRole = (items: SubMenuItem[]) =>
    items.filter(
      sub =>
        !sub.allowedRoles ||
        currentUser.role === 'SUPER_ADMIN' ||
        currentUser.role === 'DIRECTOR' ||
        currentUser.role === 'PLANT_HEAD' ||
        sub.allowedRoles.includes(currentUser.role)
    );

  const handleTabClick = (item: NavModuleItem) => {
    onSelectTab(item.id);
    if (item.subItems.length > 0) {
      setActiveSubTab(item.subItems[0].subTab);
    }
    setExpandedSections(prev => ({
      ...prev,
      [item.id]: true
    }));
    onCloseMobile?.();
  };

  const handleSubItemClick = (id: PortalTab, subTabKey: string) => {
    onSelectTab(id);
    setActiveSubTab(subTabKey);
    setExpandedSections(prev => ({
      ...prev,
      [id]: true
    }));
    onCloseMobile?.();
  };

  const navContent = (
    <>
      {/* Compact Workspace Role & Plant Scope Selector */}
      <div className="px-3.5 py-3 border-b border-[#ececec] bg-[#fafafb] space-y-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#c09748] shrink-0" />
          <span className="text-xs font-semibold text-[#17191c] truncate">
            {currentUser.roleTitle}
          </span>
        </div>

        {canSwitchPlant ? (
          <div className="flex flex-wrap gap-1">
            {PLANT_SWITCH_OPTIONS.map(opt => {
              const isSelected = activePlant === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setActivePlant(opt.value)}
                  className={`px-2.5 py-1 rounded-full text-[11px] transition cursor-pointer active:scale-95 border ${
                    isSelected
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] font-bold shadow-2xs'
                      : 'bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border-[#ececec] font-medium'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-[#777b86]">
            <span>Plant</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-semibold">
              <span>{activePlant}</span>
              <Lock className="w-2.5 h-2.5" />
            </span>
          </div>
        )}
      </div>

      {/* Streamlined Navigation Links */}
      <nav className="p-2.5 space-y-0.5 overflow-y-auto flex-1 custom-scrollbar">
        {visibleItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const allowedSubItems = filterSubItemsByRole(item.subItems);
          const hasSubMenu = allowedSubItems.length > 1;
          const isExpanded = hasSubMenu && !!expandedSections[item.id];

          return (
            <div key={item.id}>
              <div
                onClick={() => handleTabClick(item)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] transition select-none cursor-pointer border ${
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
                    className="p-1 rounded-full hover:bg-black/5 text-[#777b86] hover:text-[#17191c] transition shrink-0 cursor-pointer"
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
                    className="overflow-hidden"
                  >
                    <div className="ml-4 pl-2.5 my-1 border-l border-[#ececec] space-y-0.5">
                      {allowedSubItems.map((sub, sIdx) => {
                        const isSubActive =
                          isActive &&
                          (activeSubTab === sub.subTab ||
                            (!activeSubTab && sIdx === 0) ||
                            (item.id === 'qa' && !activeSubTab && sub.subTab === 'IQC'));
                        return (
                          <button
                            key={sub.subTab}
                            type="button"
                            onClick={() => handleSubItemClick(item.id, sub.subTab)}
                            className={`w-full text-left py-1.5 px-2.5 rounded-[10px] text-[11.5px] flex items-center gap-2 transition cursor-pointer ${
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
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] transition cursor-pointer border ${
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
                            className={`w-full text-left px-2.5 py-1.5 rounded-[10px] flex items-center justify-between gap-2 transition cursor-pointer text-[11.5px] ${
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
                                    className={`w-full text-left py-1 px-2 rounded-lg text-[11px] transition cursor-pointer truncate ${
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

      {/* Quiet Single-Line Status Footer */}
      <div className="px-3.5 py-2.5 border-t border-[#ececec] bg-[#fafafb] flex items-center justify-between text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#17191c]">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isPlantDayClosed ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
          />
          <span>{isPlantDayClosed ? 'EOD Locked' : 'Shift Active'}</span>
        </span>
        <span className="font-mono text-[10.5px] text-[#777b86]">
          {activePlant === 'ALL' ? 'All Plants' : activePlant}
        </span>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Permanent Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 xl:w-[272px] bg-white border-r border-[#ececec] flex-col shrink-0 h-full">
        {navContent}
      </aside>

      {/* Mobile Slide-out Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 lg:hidden cursor-pointer"
            />

            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 280 }}
              className="fixed inset-y-0 left-0 w-[290px] sm:w-[310px] max-w-[86vw] bg-white border-r border-[#ececec] flex flex-col z-50 shadow-2xl lg:hidden overflow-hidden"
            >
              <div className="px-3.5 py-3 border-b border-[#ececec] bg-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img src="/logo.svg" alt="PaintKing" className="h-6 w-auto" />
                  <span className="text-[10px] font-mono font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                    PK-OS
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="p-1.5 rounded-full hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] cursor-pointer transition"
                  aria-label="Close navigation drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {navContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
