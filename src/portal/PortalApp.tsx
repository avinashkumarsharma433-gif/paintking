import React, { Component, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { PortalProvider, usePortalStore, clearLocalPortalCache } from './context/PortalStoreContext';
import { PortalHeader } from './components/PortalHeader';
import { PortalSidebar, PortalTab, TAB_LABELS } from './components/PortalSidebar';
import { StaffWorkflowBar, StaffWorkflowTabs } from './components/StaffWorkflowBar';
import { SuperAdminDeleteModal } from './components/SuperAdminDeleteModal';
import { DashboardView } from './views/DashboardView';
import { JobCardsView } from './views/JobCardsView';
import { BillingView } from './views/BillingView';
import { StoresView } from './views/StoresView';
import { QAView } from './views/QAView';
import { PackingView } from './views/PackingView';
import { GatePassView } from './views/GatePassView';
import { HRSuiteView } from './views/HRSuiteView';
import { CalibrationView } from './views/CalibrationView';
import { PainterWorkspaceView } from './views/PainterWorkspaceView';
import { PortalLoginView } from './views/PortalLoginView';
import { UserManagementView } from './views/UserManagementView';
import { UserProfile } from './types/portalTypes';
import { supabase, fetchMyPortalProfile, fetchRemoteStateKeys, persistRemoteState, recoverIfServerSessionDead } from './lib/supabaseClient';
import {
  canAccessPortalTab,
  findActiveWorkflowTask,
  getDefaultTabForUser,
  getOrderedWorkflowTasksForUser,
  isStaffWorkflowMode,
  isTerminalOnlyKioskUser,
  StaffWorkflowTask
} from './utils/portalAuth';
import {
  dispatchPresenceSelfPushNotification,
  unregisterCurrentDevicePushSubscription,
} from './utils/pushNotifications';
import {
  getIstDateKey,
  loadHrAttendanceFromSupabase,
  loadHrEmployeesFromSupabase,
  resolveEmployeePresenceToday,
} from './services/hrSupabaseService';
import { checkDeviceAtPaintKingOffice } from './services/geofenceService';
import { Clock, X } from 'lucide-react';
import {
  clearLocalDemoDirtyFlag,
  clearLocalPresentationSession,
  getActiveLocalPresentationProfile,
  hasLocalDemoDataToPurge,
  isLocalPresentationSessionActive,
} from './utils/localPresentationAuth';

interface PortalAppProps {
  onBackToWebsite: () => void;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  activeKey: string;
  onReset: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class PortalErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: ErrorBoundaryProps;
  declare state: ErrorBoundaryState;
  declare setState: (update: Partial<ErrorBoundaryState> | ((prevState: ErrorBoundaryState) => Partial<ErrorBoundaryState>)) => void;
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Portal Module Caught Error:', error, errorInfo);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.activeKey !== this.props.activeKey && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleClearCorruptedCache = () => {
    try {
      localStorage.removeItem('pk_hr_employees');
      localStorage.removeItem('pk_hr_attendance_records');
      localStorage.removeItem('pk_hr_leaves');
      localStorage.removeItem('pk_hr_unknown_attempts');
    } catch {
      // ignore
    }
    this.setState({ hasError: false, error: null });
    this.props.onReset();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 sm:p-8 bg-white rounded-[24px] border border-rose-200 shadow-sm max-w-xl mx-auto my-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center mx-auto font-bold text-xl border border-rose-200">
            !
          </div>
          <h2 className="text-xl font-serif font-normal text-[#17191c]">Module Loading Exception Caught</h2>
          <p className="text-xs text-rose-700 font-mono leading-relaxed bg-rose-50 p-2.5 rounded-lg border border-rose-200">
            {this.state.error?.message || 'An unexpected error occurred while rendering this module.'}
          </p>
          {this.state.error?.stack && (
            <div className="text-left bg-neutral-900 text-neutral-300 p-3 rounded-[16px] text-[10px] font-mono overflow-x-auto max-h-48 border border-neutral-700">
              <div className="text-amber-400 font-bold mb-1">Stack Trace:</div>
              <pre className="whitespace-pre-wrap">{this.state.error.stack}</pre>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                this.props.onReset();
              }}
              className="px-5 py-2.5 rounded-full bg-[#c09748] text-[#17191c] font-bold text-xs cursor-pointer shadow-xs hover:bg-[#a97e35] transition"
            >
              Reset Module &amp; Return to Home
            </button>
            <button
              onClick={this.handleClearCorruptedCache}
              className="px-4 py-2.5 rounded-full bg-[#fff1f2] border border-[#fecdd3] text-[#9f1239] font-semibold text-xs cursor-pointer hover:bg-[#ffe4e6] transition"
            >
              Clear HR Storage Cache &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const buildPresenceWarningSig = (dateKey: string, userId: string, empId: string, status: 'ABSENT' | 'ON_LEAVE'): string =>
  `${dateKey}:${userId}:${empId}:${status}`;

const readLocalDismissedPresenceSig = (dateKey: string, userId: string): string | null => {
  try {
    return localStorage.getItem(`pk_presence_dismiss_${dateKey}_${userId}`);
  } catch {
    return null;
  }
};

const writeLocalDismissedPresenceSig = (dateKey: string, userId: string, sig: string): void => {
  try {
    localStorage.setItem(`pk_presence_dismiss_${dateKey}_${userId}`, sig);
  } catch {
    // ignore storage quota errors
  }
};

const PortalInner: React.FC<PortalAppProps> = ({ onBackToWebsite }) => {
  const { currentUser, activeSubTab, setActiveSubTab } = usePortalStore();

  const [activeTab, setActiveTab] = useState<PortalTab>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if ((sp.get('kiosk') === '1' || sp.get('autostart') === '1') && canAccessPortalTab(currentUser, 'hr_leave')) {
        return 'hr_leave';
      }
      const urlTab = sp.get('tab');
      if (urlTab && urlTab in TAB_LABELS && canAccessPortalTab(currentUser, urlTab)) {
        return urlTab as PortalTab;
      }

      const savedTab = localStorage.getItem('pk_portal_active_tab');
      if (savedTab && savedTab in TAB_LABELS && canAccessPortalTab(currentUser, savedTab)) {
        return savedTab as PortalTab;
      }
    } catch {
      // fallback
    }
    return getDefaultTabForUser(currentUser) as PortalTab;
  });

  const isKioskOnlySession = isTerminalOnlyKioskUser(currentUser);
  const staffWorkflowMode = !isKioskOnlySession && isStaffWorkflowMode(currentUser);
  const workflowTasks = useMemo(
    () => (staffWorkflowMode ? getOrderedWorkflowTasksForUser(currentUser) : []),
    [staffWorkflowMode, currentUser]
  );

  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [myPresenceWarning, setMyPresenceWarning] = useState<{ status: 'ABSENT' | 'ON_LEAVE'; empId: string } | null>(null);
  const [dismissedPresenceSig, setDismissedPresenceSig] = useState<string | null>(() =>
    readLocalDismissedPresenceSig(getIstDateKey(), currentUser.id)
  );
  const prevUserIdRef = useRef<string>(currentUser.id);
  const appliedDeepLinkRef = useRef<boolean>(false);

  const todayIstDate = getIstDateKey();
  const activePresenceSig = myPresenceWarning
    ? buildPresenceWarningSig(todayIstDate, currentUser.id, myPresenceWarning.empId, myPresenceWarning.status)
    : null;
  const visiblePresenceWarning =
    myPresenceWarning && activePresenceSig && dismissedPresenceSig !== activePresenceSig
      ? myPresenceWarning
      : null;

  const handleDismissPresenceWarning = useCallback(() => {
    if (!myPresenceWarning) return;
    const dateKey = getIstDateKey();
    const sig = buildPresenceWarningSig(dateKey, currentUser.id, myPresenceWarning.empId, myPresenceWarning.status);
    setDismissedPresenceSig(sig);
    writeLocalDismissedPresenceSig(dateKey, currentUser.id, sig);
    void persistRemoteState(
      `pk_presence_dismiss_${currentUser.id}`,
      { date: dateKey, empId: myPresenceWarning.empId, status: myPresenceWarning.status },
      currentUser.name || currentUser.id
    );
  }, [currentUser.id, currentUser.name, myPresenceWarning]);

  useEffect(() => {
    let cancelled = false;
    const dateKey = getIstDateKey();
    setDismissedPresenceSig(readLocalDismissedPresenceSig(dateKey, currentUser.id));

    if (isLocalPresentationSessionActive()) {
      setMyPresenceWarning(null);
      return;
    }

    const checkMyPunch = async () => {
      const remoteKey = `pk_presence_dismiss_${currentUser.id}`;
      const [empRes, attRes, remoteDismissRes] = await Promise.all([
        loadHrEmployeesFromSupabase(),
        loadHrAttendanceFromSupabase(),
        fetchRemoteStateKeys([remoteKey]),
      ]);
      if (cancelled) return;
      const linked = empRes.employees.find(e => e.portalUserId === currentUser.id && e.status !== 'INACTIVE');
      if (!linked) {
        setMyPresenceWarning(null);
        return;
      }
      const presence = resolveEmployeePresenceToday(linked, attRes.records, dateKey);
      if (presence.isPresentToday) {
        setMyPresenceWarning(null);
        return;
      }

      const nextWarning: { status: 'ABSENT' | 'ON_LEAVE'; empId: string } = {
        status: presence.status === 'ON_LEAVE' ? 'ON_LEAVE' : 'ABSENT',
        empId: linked.id,
      };
      const expectedSig = buildPresenceWarningSig(dateKey, currentUser.id, nextWarning.empId, nextWarning.status);

      const remoteDismiss = remoteDismissRes?.data?.[remoteKey] as
        | { date?: string; empId?: string; status?: string }
        | undefined;
      const isDismissedRemotely =
        remoteDismiss?.date === dateKey &&
        remoteDismiss?.empId === nextWarning.empId &&
        remoteDismiss?.status === nextWarning.status;
      const isDismissedLocally = readLocalDismissedPresenceSig(dateKey, currentUser.id) === expectedSig;

      if (isDismissedRemotely && !isDismissedLocally) {
        writeLocalDismissedPresenceSig(dateKey, currentUser.id, expectedSig);
      }
      if (isDismissedRemotely || isDismissedLocally) {
        setDismissedPresenceSig(expectedSig);
        setMyPresenceWarning(null);
        return;
      }

      // Only ask for / send Face Punch IN alert when live location confirms employee is inside a PaintKing office/plant
      const officeCheck = await checkDeviceAtPaintKingOffice(linked.plant || currentUser.plant);
      if (cancelled) return;
      if (!officeCheck.inOffice) {
        setMyPresenceWarning(null);
        return;
      }

      dispatchPresenceSelfPushNotification({
        userId: currentUser.id,
        empId: nextWarning.empId,
        status: nextWarning.status,
        canOpenHrKiosk: canAccessPortalTab(currentUser, 'hr_leave'),
        dateKey,
        inOfficeVerified: true,
        locationName: officeCheck.locationName,
      });

      setMyPresenceWarning(nextWarning);
    };
    void checkMyPunch();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkMyPunch();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUser, activeTab]);

  useEffect(() => {
    if (appliedDeepLinkRef.current) return;
    appliedDeepLinkRef.current = true;
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlTab = sp.get('tab');
      const urlSubTab = sp.get('subtab');
      if (urlSubTab && (!urlTab || canAccessPortalTab(currentUser, urlTab))) {
        setActiveSubTab(urlSubTab);
      }
    } catch {
      // fallback
    }
  }, [currentUser, setActiveSubTab]);

  useEffect(() => {
    try {
      localStorage.setItem('pk_portal_active_tab', activeTab);
      const url = new URL(window.location.href);
      url.searchParams.set('tab', activeTab);
      url.searchParams.delete('subtab');
      window.history.replaceState(null, '', url.toString());
    } catch {
      // fallback
    }
  }, [activeTab]);

  useEffect(() => {
    if (prevUserIdRef.current !== currentUser.id) {
      prevUserIdRef.current = currentUser.id;
      setActiveTab(getDefaultTabForUser(currentUser) as PortalTab);
      setActiveSubTab(null);
      setMobileNavOpen(false);
    }
  }, [currentUser, setActiveSubTab]);

  useEffect(() => {
    if (!canAccessPortalTab(currentUser, activeTab)) {
      setActiveTab(getDefaultTabForUser(currentUser) as PortalTab);
    }
  }, [currentUser, activeTab]);

  useEffect(() => {
    if (!staffWorkflowMode || workflowTasks.length === 0) return;
    const matched = findActiveWorkflowTask(workflowTasks, activeTab, activeSubTab);
    if (!matched) return;
    if (matched.tab !== activeTab) {
      setActiveTab(matched.tab as PortalTab);
      setActiveSubTab(matched.subTab);
      return;
    }
    if (!activeSubTab) {
      setActiveSubTab(matched.subTab);
    }
  }, [staffWorkflowMode, workflowTasks, activeTab, activeSubTab, setActiveSubTab]);

  const activeWorkflowTask = useMemo(
    () => (staffWorkflowMode ? findActiveWorkflowTask(workflowTasks, activeTab, activeSubTab) : undefined),
    [staffWorkflowMode, workflowTasks, activeTab, activeSubTab]
  );

  const handleSelectWorkflowTask = useCallback(
    (task: StaffWorkflowTask) => {
      setActiveTab(task.tab as PortalTab);
      setActiveSubTab(task.subTab);
      setMobileNavOpen(false);
    },
    [setActiveSubTab]
  );

  const handleNavigateTab = useCallback(
    (t: PortalTab) => {
      setActiveTab(t);
      if (staffWorkflowMode) {
        const firstMatchingTask = workflowTasks.find(item => item.tab === t);
        if (firstMatchingTask) setActiveSubTab(firstMatchingTask.subTab);
      }
      setMobileNavOpen(false);
    },
    [staffWorkflowMode, workflowTasks, setActiveSubTab]
  );

  const activeTabContent = useMemo(() => {
    if (isKioskOnlySession) {
      return <HRSuiteView />;
    }
    const resolvedTab = canAccessPortalTab(currentUser, activeTab)
      ? activeTab
      : (getDefaultTabForUser(currentUser) as PortalTab);
    switch (resolvedTab) {
      case 'dashboard':
        return <DashboardView onNavigateTab={handleNavigateTab} />;
      case 'jobcards':
        return <JobCardsView />;
      case 'painter_desk':
        return <PainterWorkspaceView />;
      case 'billing':
        return <BillingView />;
      case 'stores':
        return <StoresView />;
      case 'qa':
        return <QAView />;
      case 'packing':
        return <PackingView />;
      case 'gatepass':
        return <GatePassView />;
      case 'hr_leave':
        return <HRSuiteView />;
      case 'calibration':
        return <CalibrationView />;
      case 'user_management':
        return <UserManagementView />;
      default:
        return <DashboardView onNavigateTab={handleNavigateTab} />;
    }
  }, [activeTab, currentUser, handleNavigateTab, isKioskOnlySession]);

  if (isKioskOnlySession) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="min-h-dvh w-full bg-[#17191c] text-[#17191c] font-sans antialiased select-none"
      >
        <PortalErrorBoundary
          activeKey="kiosk-terminal"
          onReset={() => window.location.reload()}
        >
          {activeTabContent}
        </PortalErrorBoundary>
      </div>
    );
  }

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col bg-[#fafafb] text-[#17191c] font-sans antialiased selection:bg-[#faf3e0] selection:text-[#8a6521]">
      {!staffWorkflowMode && (
        <PortalHeader
          onToggleMobileNav={() => setMobileNavOpen(prev => !prev)}
          activeTabLabel={TAB_LABELS[activeTab] || 'Operations OS'}
        />
      )}

      <div className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden relative">
        {!staffWorkflowMode && (
          <PortalSidebar
            activeTab={activeTab}
            onSelectTab={(tab) => {
              if (canAccessPortalTab(currentUser, tab)) {
                setActiveTab(tab);
                setMobileNavOpen(false);
              }
            }}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
            onBackToWebsite={onBackToWebsite}
          />
        )}

        <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
          {staffWorkflowMode && (
            <StaffWorkflowBar
              presenceNotification={visiblePresenceWarning}
              onDismissPresence={handleDismissPresenceWarning}
              canOpenHrKiosk={canAccessPortalTab(currentUser, 'hr_leave')}
              onOpenHrKiosk={() => handleNavigateTab('hr_leave')}
            />
          )}

          <main className="flex-1 lg:overflow-y-auto p-3.5 sm:p-6 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-6 max-w-7xl mx-auto w-full">
          {staffWorkflowMode && workflowTasks.length > 0 && (
            <StaffWorkflowTabs
              tasks={workflowTasks}
              activeTask={activeWorkflowTask}
              onSelectTask={handleSelectWorkflowTask}
            />
          )}
          {!staffWorkflowMode && visiblePresenceWarning && (
            <div className="mb-3.5 px-3.5 py-2 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] text-xs text-[#17191c] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                <span className="truncate sm:whitespace-normal">
                  <strong className="font-semibold text-[#8a6521]">
                    {visiblePresenceWarning.status === 'ON_LEAVE' ? 'Marked On Leave Today' : 'Face Punch IN Pending Today'}:
                  </strong>{' '}
                  HR ID {visiblePresenceWarning.empId} par aaj punch record nahi hai — aap kaam continue kar sakte hain, par HR Kiosk me Punch IN zaroor karein.
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {canAccessPortalTab(currentUser, 'hr_leave') && (
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('hr_leave')}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold cursor-pointer"
                  >
                    Open HR Kiosk
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDismissPresenceWarning}
                  aria-label="Dismiss attendance notice"
                  className="p-1 rounded-full hover:bg-[#f4e5be]/60 text-[#777b86] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          <PortalErrorBoundary
            activeKey={activeTab}
            onReset={() => setActiveTab(getDefaultTabForUser(currentUser) as PortalTab)}
          >
            {activeTabContent}
          </PortalErrorBoundary>
          </main>
        </div>
      </div>
      {/* Smooth Spotify-style bottom feather fade ending in solid #ffffff cleanly before OS gesture area */}
      <div
        aria-hidden="true"
        style={{
          height: 'calc(4rem + env(safe-area-inset-bottom))',
          background:
            'linear-gradient(to bottom, rgba(250, 250, 251, 0) 0%, rgba(250, 250, 251, 0.78) 44%, #ffffff 78%, #ffffff 100%)'
        }}
        className="pointer-events-none fixed inset-x-0 -bottom-px z-30 lg:hidden"
      />
      <SuperAdminDeleteModal />
    </div>
  );
};

export const PortalApp: React.FC<PortalAppProps> = ({ onBackToWebsite }) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const authUserRef = useRef<UserProfile | null>(null);
  authUserRef.current = authUser;

  const loadAuthenticatedProfile = async (userId: string, silent = false) => {
    if (!silent) {
      setAuthLoading(true);
    }
    setAuthError(null);
    const res = await fetchMyPortalProfile(userId);
    if (!res.profile) {
      await supabase.auth.signOut({ scope: 'local' });
      setAuthUser(null);
      setAuthError(res.error || 'User profile not found. Contact Super Admin.');
      setAuthLoading(false);
      return;
    }

    if (res.profile.isActive === false) {
      await supabase.auth.signOut({ scope: 'local' });
      clearLocalPortalCache();
      setAuthUser(null);
      setAuthError('Your account has been suspended by the Super Admin.');
      setAuthLoading(false);
      return;
    }

    if (hasLocalDemoDataToPurge()) {
      clearLocalPortalCache();
      clearLocalDemoDirtyFlag();
    }

    setAuthUser(res.profile);
    setAuthLoading(false);
  };

  useEffect(() => {
    let mounted = true;

    const localProfile = getActiveLocalPresentationProfile();
    if (localProfile) {
      setAuthUser(localProfile);
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (isLocalPresentationSessionActive()) return;
      if (data.session?.user) {
        const wasRevoked = await recoverIfServerSessionDead();
        if (!mounted) return;
        if (wasRevoked) {
          clearLocalPortalCache();
          setAuthUser(null);
          setAuthError('Your login session expired or was signed out. Please sign in again.');
          setAuthLoading(false);
          return;
        }
        loadAuthenticatedProfile(data.session.user.id, false);
      } else {
        setAuthUser(null);
        setAuthLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (isLocalPresentationSessionActive()) return;
      if (session?.user) {
        const isSameUser = authUserRef.current?.id === session.user.id;
        loadAuthenticatedProfile(session.user.id, isSameUser || event === 'TOKEN_REFRESHED');
      } else {
        setAuthUser(null);
        setAuthLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    if (isLocalPresentationSessionActive()) {
      // Preserve device-local presentation data across lock/logout so re-signing into demo@paintking.in retains entries
      clearLocalPresentationSession();
      setAuthUser(null);
      return;
    }
    await unregisterCurrentDevicePushSubscription();
    clearLocalPortalCache();
    await supabase.auth.signOut({ scope: 'local' });
    setAuthUser(null);
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#ffffff] flex flex-col items-center justify-center p-6">
        <img
          src="/logo.svg"
          alt="PaintKing"
          style={{ animation: 'pkLogoPulse 1.8s ease-in-out infinite' }}
          className="h-11 w-auto"
        />
        <div className="mt-[18px] w-28 h-[2px] rounded-full bg-[#f2f2f3] overflow-hidden relative">
          <div
            style={{ animation: 'pkBarSlide 1.3s cubic-bezier(0.4, 0, 0.2, 1) infinite' }}
            className="absolute inset-0 w-[45%] rounded-full bg-[#c09748]"
          />
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <PortalLoginView
        onBackToWebsite={onBackToWebsite}
        externalError={authError}
        onLocalPresentationLogin={profile => {
          setAuthError(null);
          setAuthUser(profile);
        }}
      />
    );
  }

  return (
    <PortalProvider authenticatedUser={authUser} onLogout={handleLogout}>
      <PortalInner onBackToWebsite={onBackToWebsite} />
    </PortalProvider>
  );
};
