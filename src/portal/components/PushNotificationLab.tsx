import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Square,
  Trash2,
} from 'lucide-react';
import { PlantLocation, PortalUserAccount } from '../types/portalTypes';
import { ROLE_PRESETS } from '../utils/portalAuth';
import {
  AdminTestPushResponse,
  evaluateUserEventRoute,
  sendAdminTestPushNotification,
  UserPushSubscriptionSummary,
  WORKFLOW_PUSH_EVENT_CATALOG,
  WorkflowPushEventGroup,
  WorkflowPushEventPreset,
} from '../utils/pushNotifications';
import { PKDropdown, PKDropdownOption } from './PKDropdown';

interface PushNotificationLabProps {
  users: PortalUserAccount[];
  selectedUserId: string;
  onSelectUserId: (userId: string) => void;
  activePlant: PlantLocation;
  subscriptionsByUser: Record<string, UserPushSubscriptionSummary>;
  subSummaryLoading: boolean;
  subSummaryError: string | null;
  needsDeploy: boolean;
  vapidConfigured: boolean;
  onRefreshSubscriptions: () => void;
  onBackToDirectory?: () => void;
}

interface DispatchLogItem {
  id: string;
  timestamp: string;
  eventType: string;
  eventLabel: string;
  deliveryMode: 'direct_target' | 'simulate_workflow';
  targetName: string;
  plant: string;
  result: AdminTestPushResponse;
}

const EVENT_GROUPS: Array<'ALL' | WorkflowPushEventGroup> = [
  'ALL',
  'Gate & Stores',
  'Production',
  'Quality (QA)',
  'Packing & Dispatch',
];

const PLANT_OPTIONS: PKDropdownOption[] = [
  { value: 'USER_PLANT', label: 'Use Staff Assigned Plant' },
  { value: 'Mumbai', label: 'Mumbai Unit' },
  { value: 'Haridwar', label: 'Haridwar Unit' },
  { value: 'Vasai', label: 'Vasai Unit' },
  { value: 'Vapi', label: 'Vapi Unit' },
];

export const PushNotificationLab: React.FC<PushNotificationLabProps> = ({
  users,
  selectedUserId,
  onSelectUserId,
  activePlant,
  subscriptionsByUser,
  subSummaryLoading,
  subSummaryError,
  needsDeploy,
  vapidConfigured,
  onRefreshSubscriptions,
  onBackToDirectory,
}) => {
  const [deliveryMode, setDeliveryMode] = useState<'direct_target' | 'simulate_workflow'>('direct_target');
  const [plantOverride, setPlantOverride] = useState<string>('USER_PLANT');
  const [groupFilter, setGroupFilter] = useState<'ALL' | WorkflowPushEventGroup>('ALL');
  const [onlyProdRouted, setOnlyProdRouted] = useState(false);
  const [prefixTestTag, setPrefixTestTag] = useState(true);
  const [customTitle, setCustomTitle] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [sendingEventType, setSendingEventType] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [lastResultByEvent, setLastResultByEvent] = useState<Record<string, AdminTestPushResponse>>({});
  const [dispatchLog, setDispatchLog] = useState<DispatchLogItem[]>([]);
  const abortBatchRef = useRef(false);

  const activeUsers = useMemo(() => users.filter(u => u.isActive), [users]);

  const selectedUser = useMemo(
    () => activeUsers.find(u => u.id === selectedUserId) || activeUsers[0] || null,
    [activeUsers, selectedUserId]
  );

  const staffOptions: PKDropdownOption[] = useMemo(
    () =>
      activeUsers.map(u => {
        const sub = subscriptionsByUser[u.id];
        const devCount = sub?.deviceCount || 0;
        return {
          value: u.id,
          label: u.fullName,
          sublabel: `${ROLE_PRESETS[u.role]?.label || u.role} • ${u.plant === 'ALL' ? 'All Units' : `${u.plant} Unit`} • ${u.email}`,
          badge: `${devCount} ${devCount === 1 ? 'Device' : 'Devices'}`,
        };
      }),
    [activeUsers, subscriptionsByUser]
  );

  const resolvedPlant = useMemo(() => {
    if (plantOverride !== 'USER_PLANT') return plantOverride;
    if (selectedUser && selectedUser.plant !== 'ALL') return selectedUser.plant;
    return activePlant || 'Mumbai';
  }, [plantOverride, selectedUser, activePlant]);

  const selectedUserSub = selectedUser ? subscriptionsByUser[selectedUser.id] : undefined;
  const selectedDeviceCount = selectedUserSub?.deviceCount || 0;

  const filteredEvents = useMemo(() => {
    return WORKFLOW_PUSH_EVENT_CATALOG.filter(evt => {
      if (groupFilter !== 'ALL' && evt.group !== groupFilter) return false;
      if (onlyProdRouted && selectedUser) {
        return evaluateUserEventRoute(selectedUser, evt, resolvedPlant).wouldRoute;
      }
      return true;
    });
  }, [groupFilter, onlyProdRouted, selectedUser, resolvedPlant]);

  const routedCountForUser = useMemo(() => {
    if (!selectedUser) return 0;
    return WORKFLOW_PUSH_EVENT_CATALOG.filter(
      evt => evaluateUserEventRoute(selectedUser, evt, resolvedPlant).wouldRoute
    ).length;
  }, [selectedUser, resolvedPlant]);

  const runSingleEventTest = async (
    evt: WorkflowPushEventPreset,
    useCustomMessage: boolean
  ): Promise<AdminTestPushResponse | null> => {
    if (!selectedUser) return null;
    const baseTitle = useCustomMessage && customTitle.trim() ? customTitle.trim() : evt.defaultTitle;
    const baseBody = useCustomMessage && customBody.trim() ? customBody.trim() : evt.defaultBody;
    const title = prefixTestTag ? `[TEST] ${baseTitle}` : baseTitle;

    const result = await sendAdminTestPushNotification({
      targetUserId: selectedUser.id,
      deliveryMode,
      eventType: evt.eventType,
      plant: resolvedPlant,
      title,
      body: `${baseBody} • ${resolvedPlant} Unit`,
      targetTab: evt.targetTab,
      targetSubTab: evt.targetSubTab,
      nextModuleId: evt.nextModuleId,
      nextSubTabId: evt.nextSubTabId,
      inwardToGrnGuard: evt.inwardToGrnGuard,
      tag: `pk-test-${evt.eventType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });

    setLastResultByEvent(prev => ({ ...prev, [evt.eventType]: result }));
    setDispatchLog(prev => [
      {
        id: `${evt.eventType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        eventType: evt.eventType,
        eventLabel: evt.label,
        deliveryMode,
        targetName: selectedUser.fullName,
        plant: resolvedPlant,
        result,
      },
      ...prev.slice(0, 39),
    ]);

    return result;
  };

  const handleSendSingle = async (evt: WorkflowPushEventPreset) => {
    if (sendingEventType || batchProgress || !selectedUser) return;
    setSendingEventType(evt.eventType);
    try {
      await runSingleEventTest(evt, true);
    } finally {
      setSendingEventType(null);
    }
  };

  const handleRunAllEvents = async () => {
    if (!selectedUser || filteredEvents.length === 0 || batchProgress || sendingEventType) return;
    abortBatchRef.current = false;
    setBatchProgress({ current: 0, total: filteredEvents.length });

    try {
      for (let i = 0; i < filteredEvents.length; i += 1) {
        if (abortBatchRef.current) break;
        const evt = filteredEvents[i];
        setSendingEventType(evt.eventType);
        setBatchProgress({ current: i + 1, total: filteredEvents.length });
        await runSingleEventTest(evt, false);
        if (i < filteredEvents.length - 1 && !abortBatchRef.current) {
          await new Promise(resolve => window.setTimeout(resolve, 650));
        }
      }
    } finally {
      setSendingEventType(null);
      setBatchProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Deploy / VAPID Configuration Hints */}
      {needsDeploy && (
        <div className="bg-[#faf7ed] border border-[#f4e5be] rounded-[20px] p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#8a6521] shrink-0 mt-0.5" />
          <div className="flex-1 text-xs text-[#6d4f16] space-y-1.5">
            <p className="font-semibold text-[#17191c]">
              Deploy the updated <code className="bg-white/80 px-1.5 py-0.5 rounded">push-notify</code> Edge Function once to enable targeted Super Admin event testing
            </p>
            <p className="font-mono text-[11px] bg-white border border-[#f4e5be] px-2.5 py-1 rounded-xl text-[#17191c] inline-block">
              npx supabase functions deploy push-notify --no-verify-jwt
            </p>
          </div>
        </div>
      )}

      {!needsDeploy && !vapidConfigured && (
        <div className="bg-rose-50 border border-rose-200 rounded-[20px] p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-800 space-y-1">
            <p className="font-semibold">VAPID server secrets missing in Supabase</p>
            <p>
              Set <code className="font-mono bg-white px-1 rounded">VAPID_PUBLIC_KEY</code> and{' '}
              <code className="font-mono bg-white px-1 rounded">VAPID_PRIVATE_KEY</code> in Supabase Edge Function Secrets to send live push alerts.
            </p>
          </div>
        </div>
      )}

      {subSummaryError && !needsDeploy && (
        <div className="bg-rose-50 border border-rose-200 rounded-[16px] px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{subSummaryError}</span>
          <button
            type="button"
            onClick={onRefreshSubscriptions}
            className="px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-800 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Target Staff + Delivery Mode Card */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ececec]">
          <div>
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#c09748]" />
              <h2 className="font-serif text-lg sm:text-xl text-[#17191c]">
                Push Notification Test Lab
              </h2>
            </div>
            <p className="text-[11.5px] text-[#777b86] mt-0.5">
              Select any active staff profile (e.g. Store Incharge) and test every workflow alert directly or via live routing rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBackToDirectory && (
              <button
                type="button"
                onClick={onBackToDirectory}
                className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Staff Directory</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshSubscriptions}
              disabled={subSummaryLoading}
              className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${subSummaryLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Devices</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Staff Selector */}
          <div className="lg:col-span-5 space-y-1.5">
            <label className="block text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#777b86]">
              Target Staff Account
            </label>
            <PKDropdown
              value={selectedUser?.id || ''}
              onChange={onSelectUserId}
              options={staffOptions}
              placeholder="Select active staff member..."
            />
            {selectedUser && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10.5px] font-semibold">
                  {ROLE_PRESETS[selectedUser.role]?.label || selectedUser.role}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10.5px] font-semibold">
                  {selectedUser.plant === 'ALL' ? 'Multi-Unit' : `${selectedUser.plant} Unit`}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] text-[#17191c] text-[10.5px] font-mono">
                  {routedCountForUser}/{WORKFLOW_PUSH_EVENT_CATALOG.length} Auto-Routed Events
                </span>
              </div>
            )}
          </div>

          {/* Plant Context */}
          <div className="lg:col-span-3 space-y-1.5">
            <label className="block text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#777b86]">
              Event Plant Context
            </label>
            <PKDropdown
              value={plantOverride}
              onChange={setPlantOverride}
              options={PLANT_OPTIONS}
            />
            <p className="text-[10.5px] text-[#777b86]">
              Testing as: <span className="font-semibold text-[#17191c]">{resolvedPlant} Unit</span>
            </p>
          </div>

          {/* Subscribed Devices Box */}
          <div className="lg:col-span-4">
            <label className="block text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#777b86] mb-1.5">
              Registered Push Devices
            </label>
            {selectedUser && (
              <div
                className={`rounded-[16px] border p-3 ${
                  selectedDeviceCount > 0
                    ? 'bg-[#faf7ed] border-[#f4e5be]'
                    : 'bg-rose-50/70 border-rose-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Smartphone
                      className={`w-4 h-4 ${
                        selectedDeviceCount > 0 ? 'text-[#8a6521]' : 'text-rose-600'
                      }`}
                    />
                    <span className="text-xs font-bold text-[#17191c]">
                      {subSummaryLoading
                        ? 'Checking devices...'
                        : `${selectedDeviceCount} Active ${selectedDeviceCount === 1 ? 'Device' : 'Devices'}`}
                    </span>
                  </div>
                  {selectedUserSub?.lastUpdatedAt && (
                    <span className="text-[10px] font-mono text-[#777b86]">
                      {new Date(selectedUserSub.lastUpdatedAt).toLocaleDateString('en-IN')}
                    </span>
                  )}
                </div>

                {selectedDeviceCount > 0 ? (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {selectedUserSub?.devices.map(dev => (
                      <span
                        key={dev}
                        className="px-2 py-0.5 rounded-full bg-white border border-[#f4e5be] text-[10px] font-mono text-[#8a6521]"
                      >
                        {dev}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-800 mt-1.5 leading-snug">
                    {selectedUser.fullName} has not enabled alerts yet. Log in as{' '}
                    <span className="font-mono font-semibold">{selectedUser.email}</span> on her phone/browser and tap{' '}
                    <span className="font-semibold">Enable Alerts</span> first.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Delivery Mode + Custom Overrides */}
        <div className="pt-3 border-t border-[#ececec] grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5 space-y-1.5">
            <span className="block text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#777b86]">
              Test Delivery Mode
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDeliveryMode('direct_target')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 ${
                  deliveryMode === 'direct_target'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:text-[#17191c]'
                }`}
              >
                Direct to {selectedUser ? selectedUser.fullName.split(' ')[0] : 'Staff'} (All Events)
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('simulate_workflow')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 ${
                  deliveryMode === 'simulate_workflow'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:text-[#17191c]'
                }`}
              >
                Simulate Real Workflow Routing
              </button>
            </div>
          </div>

          <div className="lg:col-span-3">
            <input
              type="text"
              value={customTitle}
              onChange={e => setCustomTitle(e.target.value)}
              placeholder="Optional custom title (single test)..."
              className="w-full h-9 px-3.5 bg-[#fafafb] border border-[#dcdfe4] rounded-[16px] text-xs text-[#17191c] placeholder-[#979799] focus:outline-none focus:border-[#c09748] focus:bg-white transition"
            />
          </div>

          <div className="lg:col-span-3">
            <input
              type="text"
              value={customBody}
              onChange={e => setCustomBody(e.target.value)}
              placeholder="Optional custom body..."
              className="w-full h-9 px-3.5 bg-[#fafafb] border border-[#dcdfe4] rounded-[16px] text-xs text-[#17191c] placeholder-[#979799] focus:outline-none focus:border-[#c09748] focus:bg-white transition"
            />
          </div>

          <div className="lg:col-span-1 flex lg:justify-end">
            <button
              type="button"
              onClick={() => setPrefixTestTag(prev => !prev)}
              title="Toggle [TEST] prefix in notification title"
              className={`h-9 px-3 rounded-full border text-[11px] font-mono font-bold transition cursor-pointer shrink-0 ${
                prefixTestTag
                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                  : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
              }`}
            >
              [TEST] {prefixTestTag ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* All 16 ERP Workflow Events */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#ececec] bg-[#fafafb]/70 rounded-t-[20px] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {EVENT_GROUPS.map(group => {
              const isSelected = groupFilter === group;
              const count =
                group === 'ALL'
                  ? WORKFLOW_PUSH_EVENT_CATALOG.length
                  : WORKFLOW_PUSH_EVENT_CATALOG.filter(e => e.group === group).length;
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => setGroupFilter(group)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                    isSelected
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                      : 'bg-white text-[#777b86] border-[#ececec] hover:text-[#17191c]'
                  }`}
                >
                  <span>{group === 'ALL' ? 'All Events' : group}</span>
                  <span className="px-1.5 rounded-full text-[10px] font-mono bg-[#f2f2f3] text-[#777b86]">
                    {count}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setOnlyProdRouted(prev => !prev)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer active:scale-95 ${
                onlyProdRouted
                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                  : 'bg-white text-[#777b86] border-[#ececec] hover:text-[#17191c]'
              }`}
            >
              Auto-Routed Only
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {batchProgress ? (
              <button
                type="button"
                onClick={() => {
                  abortBatchRef.current = true;
                }}
                className="px-4 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <Square className="w-3.5 h-3.5" />
                <span>
                  Stop Batch ({batchProgress.current}/{batchProgress.total})
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!selectedUser || filteredEvents.length === 0 || Boolean(sendingEventType)}
                onClick={handleRunAllEvents}
                className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be]/80 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Send All {filteredEvents.length} Events</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredEvents.map(evt => {
            const routePreview = selectedUser
              ? evaluateUserEventRoute(selectedUser, evt, resolvedPlant)
              : { wouldRoute: false, reason: 'No user selected' };
            const isSending = sendingEventType === evt.eventType;
            const lastRes = lastResultByEvent[evt.eventType];

            return (
              <div
                key={evt.eventType}
                className="rounded-[18px] border border-[#ececec] bg-[#fafafb] p-3.5 flex flex-col justify-between gap-3 hover:border-[#f4e5be] transition"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#dcdfe4] text-[10px] font-mono font-bold text-[#17191c]">
                        #{String(evt.stageOrder).padStart(2, '0')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10px] font-semibold text-[#777b86]">
                        {evt.group}
                      </span>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                        routePreview.wouldRoute
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                      }`}
                    >
                      {routePreview.wouldRoute ? 'Auto-Routed' : 'Direct Test'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xs sm:text-[13px] font-bold text-[#17191c]">{evt.label}</h3>
                    <p className="text-[11px] text-[#777b86] mt-0.5 leading-snug">{evt.description}</p>
                  </div>

                  <div className="rounded-[12px] bg-white border border-[#ececec] p-2.5 space-y-1">
                    <div className="text-[11px] font-semibold text-[#17191c] truncate">
                      {prefixTestTag ? `[TEST] ${evt.defaultTitle}` : evt.defaultTitle}
                    </div>
                    <div className="text-[10.5px] text-[#777b86] truncate">
                      {evt.defaultBody} • {resolvedPlant} Unit
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#f2f2f3] text-[10px] font-mono text-[#8a6521]">
                      <span>
                        Opens: {evt.targetTab}
                        {evt.targetSubTab ? ` / ${evt.targetSubTab}` : ''}
                      </span>
                      <span className="truncate text-[#777b86]">{routePreview.reason}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="min-w-0 text-[10.5px] font-mono">
                    {lastRes ? (
                      lastRes.ok ? (
                        <span className="text-[#8a6521] font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Sent {lastRes.sent}/{lastRes.devices} device
                        </span>
                      ) : (
                        <span className="text-rose-700 truncate block">
                          {lastRes.error ||
                            (lastRes.devices === 0
                              ? `${lastRes.recipients} recipient(s), 0 devices`
                              : `0/${lastRes.devices} delivered`)}
                        </span>
                      )
                    ) : (
                      <span className="text-[#979799]">{evt.eventType}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!selectedUser || Boolean(sendingEventType) || Boolean(batchProgress)}
                    onClick={() => handleSendSingle(evt)}
                    className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95 shrink-0 disabled:opacity-50"
                  >
                    {isSending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8a6521]" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5 text-[#8a6521]" />
                        <span>Send Test</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Test Dispatch Log */}
      {dispatchLog.length > 0 && (
        <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-[#ececec] bg-[#fafafb]/70 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-base text-[#17191c]">
                Test Dispatch Log ({dispatchLog.length})
              </h3>
              <p className="text-[11px] text-[#777b86]">
                Real-time delivery diagnostics returned by push-notify
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDispatchLog([]);
                setLastResultByEvent({});
              }}
              className="px-3 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>

          <div className="divide-y divide-[#ececec] max-h-80 overflow-y-auto">
            {dispatchLog.map(item => (
              <div
                key={item.id}
                className="px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[10.5px] text-[#777b86]">{item.timestamp}</span>
                    <span className="font-semibold text-[#17191c]">{item.eventLabel}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[10px] font-mono text-[#777b86]">
                      {item.deliveryMode === 'direct_target' ? `Direct -> ${item.targetName}` : 'Workflow Sim'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#777b86] mt-0.5">
                    {item.result.routingReason || 'Direct dispatch'}
                    {item.result.recipientNames.length > 0 && (
                      <span> • Recipients: {item.result.recipientNames.join(', ')}</span>
                    )}
                    {item.result.failures && item.result.failures.length > 0 && (
                      <span className="text-rose-700">
                        {' '}
                        • Error: {item.result.failures.map(f => `${f.statusCode || ''} ${f.message}`).join('; ')}
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border shrink-0 self-start sm:self-center ${
                    item.result.ok
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {item.result.ok
                    ? `SENT ${item.result.sent}/${item.result.devices}`
                    : item.result.error || `0/${item.result.devices} SENT`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
