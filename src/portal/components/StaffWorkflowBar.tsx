import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { StaffWorkflowTask } from '../utils/portalAuth';
import { usePortalStore } from '../context/PortalStoreContext';
import { usePwaInstallPrompt } from '../utils/usePwaInstallPrompt';
import { usePushNotifications } from '../utils/pushNotifications';
import { PlantLocation } from '../types/portalTypes';
import { isLocalPresentationSessionActive } from '../utils/localPresentationAuth';
import {
  Activity,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  BellRing,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  Clock,
  DollarSign,
  FileText,
  Flag,
  Layers,
  Lock,
  Package,
  PackageCheck,
  Paintbrush,
  QrCode,
  ReceiptText,
  RefreshCw,
  ScanFace,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
  Users,
  X,
  type LucideIcon
} from 'lucide-react';

interface StaffWorkflowTabsProps {
  tasks: StaffWorkflowTask[];
  activeTask?: StaffWorkflowTask;
  onSelectTask: (task: StaffWorkflowTask) => void;
}

export interface StaffPresenceNotification {
  status: 'ABSENT' | 'ON_LEAVE';
  empId: string;
}

interface StaffWorkflowBarProps {
  presenceNotification?: StaffPresenceNotification | null;
  onDismissPresence?: () => void;
  canOpenHrKiosk?: boolean;
  onOpenHrKiosk?: () => void;
}

const PLANT_SWITCH_OPTIONS: Array<{ value: PlantLocation; label: string }> = [
  { value: 'Mumbai', label: 'Mumbai Unit' },
  { value: 'Haridwar', label: 'Haridwar Unit' },
  { value: 'Vasai', label: 'Vasai Unit' },
  { value: 'Vapi', label: 'Vapi Unit' }
];

const TASK_ICON_MAP: Record<string, LucideIcon> = {
  'dashboard:operations': Layers,
  'gatepass:inward': ArrowDownLeft,
  'qa:iqc': ShieldCheck,
  'stores:inward_grn': FileText,
  'stores:stock_ledger': Package,
  'jobcards:priority_queue': Flag,
  'jobcards:requisitions': ArrowRightLeft,
  'qa:fpa': Sparkles,
  'qa:ipqc': Clock,
  'painter_desk': Paintbrush,
  'qa:oqc': CheckCircle2,
  'packing:oqc_queue': PackageCheck,
  'packing:fg_labels': QrCode,
  'qa:pdi': Truck,
  'stores:fg_dispatch': Truck,
  'gatepass:outward': ArrowUpRight,
  'dashboard:booth_fleet': Settings,
  'dashboard:final_parties': Building2,
  'billing': ReceiptText,
  'hr_leave:register': CalendarCheck,
  'hr_leave:directory': Users,
  'hr_leave:leave': FileText,
  'hr_leave:payroll': DollarSign,
  'hr_leave:shifts': Calendar,
  'hr_leave:terminal': ScanFace,
  'hr_leave:lab': Activity,
};

export const StaffWorkflowTabs: React.FC<StaffWorkflowTabsProps> = ({
  tasks,
  activeTask,
  onSelectTask
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  if (tasks.length === 0) return null;

  const handleHorizontalWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      onWheel={handleHorizontalWheel}
      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 mb-4"
    >
      {tasks.map(task => {
        const Icon = TASK_ICON_MAP[task.id] || Layers;
        const isActive = activeTask?.id === task.id;
        return (
          <button
            key={task.id}
            type="button"
            onClick={() => onSelectTask(task)}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 active:scale-95 ${
              isActive
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span className="whitespace-nowrap">{task.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export const StaffWorkflowBar: React.FC<StaffWorkflowBarProps> = ({
  presenceNotification = null,
  onDismissPresence,
  canOpenHrKiosk = false,
  onOpenHrKiosk
}) => {
  const {
    currentUser,
    activePlant,
    setActivePlant,
    canSwitchPlant,
    isPlantDayClosed,
    openOverrunCount,
    logoutUser,
    isRealtimeConnected,
    lastCloudSyncAt,
    isForceSyncing,
    forceCloudResync
  } = usePortalStore();

  const [profileOpen, setProfileOpen] = useState(false);
  const [plantMenuOpen, setPlantMenuOpen] = useState(false);
  const profileAreaRef = useRef<HTMLDivElement>(null);
  const secretLogoutTapCountRef = useRef<number>(0);
  const secretLogoutTimerRef = useRef<number | null>(null);

  const { canInstall, showIosHint, triggerInstall } = usePwaInstallPrompt();
  const {
    supported: pushSupported,
    isGranted: pushGranted,
    isSubscribing: pushSubscribing,
    pushMessage,
    enableNotifications
  } = usePushNotifications(currentUser);

  const firstName = (currentUser.name || 'Team').trim().split(/\s+/)[0] || 'Team';
  const activePlantLabel =
    PLANT_SWITCH_OPTIONS.find(p => p.value === activePlant)?.label ||
    (activePlant && activePlant !== 'ALL' ? `${activePlant} Unit` : 'Mumbai Unit');

  const notificationCount =
    (presenceNotification ? 1 : 0) +
    (isPlantDayClosed ? 1 : 0) +
    (openOverrunCount > 0 ? 1 : 0);

  useEffect(() => {
    return () => {
      if (secretLogoutTimerRef.current !== null) {
        window.clearTimeout(secretLogoutTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!profileOpen) {
      setPlantMenuOpen(false);
      return;
    }
    const onMouseDown = (e: MouseEvent) => {
      if (window.innerWidth >= 640 && profileAreaRef.current && !profileAreaRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen]);

  const handleSecretProfileTap = () => {
    if (secretLogoutTimerRef.current !== null) {
      window.clearTimeout(secretLogoutTimerRef.current);
    }
    secretLogoutTapCountRef.current += 1;
    if (secretLogoutTapCountRef.current >= 5) {
      secretLogoutTapCountRef.current = 0;
      setProfileOpen(false);
      logoutUser();
      return;
    }
    secretLogoutTimerRef.current = window.setTimeout(() => {
      secretLogoutTapCountRef.current = 0;
      secretLogoutTimerRef.current = null;
    }, 2000);
  };

  const hasFooterControls = true;

  const renderProfileDetailsContent = (isMobileFullScreen: boolean) => (
    <div className="flex flex-col">
      {/* 1. Flat Modern Identity Header (Horizontal Avatar + Greeting + Clean Metadata) */}
      <div
        onClick={handleSecretProfileTap}
        className={`select-none bg-white ${isMobileFullScreen ? 'px-5 py-5' : 'px-4 py-4'}`}
      >
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className={`${
                isMobileFullScreen ? 'w-14 h-14' : 'w-12 h-12'
              } rounded-full object-cover ring-1 ring-[#dcdfe4]`}
            />
            <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-[#c09748] truncate">
              Welcome, {firstName}
            </div>
            <h3
              className={`font-serif font-normal text-[#17191c] tracking-tight truncate leading-tight ${
                isMobileFullScreen ? 'text-xl' : 'text-[17px]'
              }`}
            >
              {currentUser.name}
            </h3>
            {currentUser.email && (
              <p className="text-[11px] text-[#777b86] truncate mt-0.5">{currentUser.email}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          <span className="px-2.5 py-0.5 rounded-full bg-[#faf7ed] border border-[#f4e5be] text-[10.5px] font-semibold text-[#8a6521] max-w-full truncate">
            {currentUser.roleTitle}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[10.5px] font-mono font-medium text-[#777b86]">
            {activePlantLabel}
          </span>
        </div>
      </div>

      {/* 2. Flat Edge-to-Edge Notifications Section */}
      <div
        className={`border-t border-[#ececec] bg-[#fafafb] space-y-2.5 ${
          isMobileFullScreen ? 'px-5 py-4 flex-1' : 'px-4 py-3.5'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#777b86]">
            Notifications
          </span>
          {notificationCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[10px] font-mono font-bold text-[#8a6521]">
              {notificationCount}
            </span>
          )}
        </div>

        {notificationCount === 0 ? (
          <div className="py-2 text-xs text-[#777b86]">All caught up — no pending alerts.</div>
        ) : (
          <div className="space-y-2">
            {presenceNotification && (
              <div className="rounded-[14px] bg-white border border-[#ececec] p-3 space-y-2 shadow-2xs">
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#faf3e0] text-[#8a6521] flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-3.5 h-3.5 text-[#c09748]" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-semibold text-[#17191c]">
                      {presenceNotification.status === 'ON_LEAVE'
                        ? 'Marked On Leave Today'
                        : 'Face Punch IN Pending'}
                    </div>
                    <p className="text-[11px] text-[#777b86] leading-relaxed">
                      HR ID <span className="font-mono text-[#17191c]">{presenceNotification.empId}</span> par aaj punch record nahi hai — aap kaam continue kar sakte hain, par HR Kiosk me Punch IN zaroor karein.
                    </p>
                  </div>
                  {onDismissPresence && (
                    <button
                      type="button"
                      onClick={onDismissPresence}
                      aria-label="Dismiss attendance notice"
                      className="p-1 rounded-full hover:bg-[#f2f2f3] text-[#979799] hover:text-[#17191c] cursor-pointer shrink-0 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {canOpenHrKiosk && onOpenHrKiosk && (
                  <div className="pl-9">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenHrKiosk();
                      }}
                      className="h-7 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                    >
                      <span>Open HR Kiosk</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {(isPlantDayClosed || openOverrunCount > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {isPlantDayClosed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                    <Lock className="w-3 h-3 text-rose-600" />
                    <span>EOD Locked</span>
                  </span>
                )}
                {openOverrunCount > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] text-[11px] font-mono font-bold">
                    {openOverrunCount} Color Over-run
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Optional Plant Switcher / Push Alerts / App Install Controls */}
      {hasFooterControls && (
        <div
          className={`border-t border-[#ececec] bg-white space-y-2 ${
            isMobileFullScreen ? 'px-5 py-4' : 'px-4 py-3'
          }`}
        >
          {canSwitchPlant && (
            <div className="relative">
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
                <div className="mt-1.5 bg-white rounded-[14px] border border-[#dcdfe4] shadow-lg p-1 space-y-0.5">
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
          )}

          {pushSupported && !pushGranted && (
            <div className="space-y-1">
              <button
                type="button"
                disabled={pushSubscribing}
                onClick={() => void enableNotifications()}
                className="w-full px-3 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-60"
              >
                <BellRing className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                <span>{pushSubscribing ? 'Enabling...' : 'Enable Alerts'}</span>
              </button>
              {pushMessage && (
                <div className="text-[10.5px] font-mono text-center text-[#8a6521] px-1">
                  {pushMessage}
                </div>
              )}
            </div>
          )}

          {canInstall && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="w-full px-3 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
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

          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#fafafb] border border-[#ececec] text-[11px] text-[#777b86]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isLocalPresentationSessionActive()
                    ? 'bg-amber-500'
                    : isRealtimeConnected
                      ? 'bg-emerald-500'
                      : 'bg-[#c09748]'
                }`}
              />
              <span className="truncate font-mono">
                {isLocalPresentationSessionActive()
                  ? 'Local Presentation Mode (Device Only)'
                  : isForceSyncing
                    ? 'Syncing cloud...'
                    : isRealtimeConnected
                      ? 'Device Vault • Live'
                      : 'Device Vault • Cached'}
                {!isLocalPresentationSessionActive() && lastCloudSyncAt && !isForceSyncing
                  ? ` (${new Date(lastCloudSyncAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              disabled={isForceSyncing}
              onClick={() => void forceCloudResync()}
              className="h-7 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isForceSyncing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <header
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        className="sticky top-0 z-40 bg-white/95 backdrop-blur-xl border-b border-[#ececec] px-3.5 sm:px-6 pb-2 min-h-[58px] flex items-center justify-between gap-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]"
      >
        <img src="/logo.svg" alt="PaintKing" className="h-8 sm:h-9 w-auto object-contain" />

        {/* Right: Profile Icon Button + Tablet/Desktop Anchored Popover */}
        <div className="relative shrink-0" ref={profileAreaRef}>
          <button
            type="button"
            onClick={() => setProfileOpen(prev => !prev)}
            aria-expanded={profileOpen}
            aria-label="Open profile details"
            className={`relative p-0.5 rounded-full border transition cursor-pointer active:scale-95 ${
              profileOpen
                ? 'border-[#c09748] ring-2 ring-[#c09748]/20 bg-[#faf3e0]'
                : 'border-[#dcdfe4] hover:border-[#c09748] bg-white'
            }`}
          >
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover"
            />
            {notificationCount > 0 && (
              <span
                title={`${notificationCount} notification${notificationCount === 1 ? '' : 's'}`}
                className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold border-2 border-white flex items-center justify-center shadow-xs"
              >
                {notificationCount}
              </span>
            )}
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
          </button>

          {/* Tablet & Desktop Popover (clean flush modern layout, zero double borders) */}
          {profileOpen && (
            <div className="hidden sm:block absolute right-0 top-[calc(100%+10px)] w-[340px] max-h-[calc(100dvh-84px)] overflow-y-auto no-scrollbar bg-white rounded-[22px] border border-[#e5e7eb] shadow-[0_20px_50px_rgba(23,25,28,0.12)] z-50">
              {renderProfileDetailsContent(false)}
            </div>
          )}
        </div>
      </header>

      {/* Mobile Full-Screen Profile Details Sheet (< 640px) via Portal outside backdrop-blur header */}
      {profileOpen &&
        createPortal(
          <div className="sm:hidden fixed inset-0 z-[80] bg-white flex flex-col">
            <div
              style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
              className="px-4 pb-3 border-b border-[#ececec] flex items-center justify-between gap-3 shrink-0"
            >
              <img src="/logo.svg" alt="PaintKing" className="h-8 w-auto object-contain" />
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
                className="w-9 h-9 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] flex items-center justify-center cursor-pointer active:scale-95 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
              className="flex-1 overflow-y-auto bg-[#fafafb] flex flex-col"
            >
              {renderProfileDetailsContent(true)}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
