import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { usePortalStore } from '../context/PortalStoreContext';
import { PlantLocation, PortalUserAccount, UserRole } from '../types/portalTypes';
import { fetchAllPortalUsers, invokeAdminUsersFunction } from '../lib/supabaseClient';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import {
  fetchPushSubscriptionCounts,
  fetchPushSubscriptionStatus,
  sendAdminTestPushToUser,
} from '../utils/pushNotifications';
import {
  ALL_STANDARD_MODULE_IDS,
  ALL_SUB_ACCESS_IDS,
  ERP_MODULE_CATALOG,
  getAllowedSubKeys,
  getDefaultSubIdsForRole,
  MODULE_SUB_OPTIONS,
  normalizePortalEmail,
  PRODUCTION_QA_GATE_IDS,
  ROLE_PRESETS,
  STORE_QA_GATE_IDS,
} from '../utils/portalAuth';
import { PKDropdown, PKDropdownOption } from '../components/PKDropdown';
import { compressStaffAvatar } from '../utils/imageCompression';
import { RecordDetailsModal, RecordDetailTableColumn, RecordDetailTableRow } from '../components/RecordDetailsModal';
import { AttendanceRecord, Employee } from '../types/hrAttendanceTypes';
import {
  buildSuggestedLoginHandle,
  EmployeePresenceStatus,
  getIstDateKey,
  linkHrEmployeeToPortalUser,
  loadHrAttendanceFromSupabase,
  loadHrEmployeesFromSupabase,
  normalizePortalPlant,
  resolveEmployeePresenceToday,
} from '../services/hrSupabaseService';

const CONCRETE_PLANTS: Array<{ value: PlantLocation; label: string; sublabel: string }> = [
  { value: 'Mumbai', label: 'Mumbai Unit', sublabel: 'Head Office & Spray Unit' },
  { value: 'Haridwar', label: 'Haridwar Unit', sublabel: 'Northern OEM Facility' },
  { value: 'Vasai', label: 'Vasai Unit', sublabel: 'Surface Coating Plant' },
  { value: 'Vapi', label: 'Vapi Unit', sublabel: 'Industrial Finishing Plant' },
];

const ROLE_OPTIONS = Object.entries(ROLE_PRESETS) as Array<
  [UserRole, { label: string; defaultTitle: string; defaultModules: string[] }]
>;

const VALID_CATALOG_IDS = new Set(ERP_MODULE_CATALOG.map(m => m.id));
const VALID_SUB_ACCESS_SET = new Set(ALL_SUB_ACCESS_IDS);
const MODULE_LABEL_MAP = new Map(ERP_MODULE_CATALOG.map(m => [m.id, m.label]));

const cleanModuleIds = (modules: string[]): string[] =>
  Array.from(new Set(modules.filter(id => VALID_CATALOG_IDS.has(id))));

const cleanPermissionsForState = (modules: string[], role: UserRole): string[] => {
  const topLevel = cleanModuleIds(modules);
  const explicitSubs = Array.from(new Set(modules.filter(id => VALID_SUB_ACCESS_SET.has(id))));
  const resultSubs = [...explicitSubs];

  for (const [moduleId, subOptions] of Object.entries(MODULE_SUB_OPTIONS)) {
    const moduleSubIds = new Set(subOptions.map(s => s.id));
    const selectedForModule = explicitSubs.filter(id => moduleSubIds.has(id));
    if (selectedForModule.length > 0 && !topLevel.includes(moduleId)) {
      topLevel.push(moduleId);
    } else if (topLevel.includes(moduleId) && selectedForModule.length === 0) {
      resultSubs.push(...getDefaultSubIdsForRole(role, moduleId));
    }
  }

  return Array.from(new Set([...topLevel, ...resultSubs]));
};

const getPlantDisplayLabel = (plant: PlantLocation | 'ALL'): string => {
  if (plant === 'ALL') return 'Multi-Unit Access';
  return CONCRETE_PLANTS.find(p => p.value === plant)?.label ?? `${plant} Unit`;
};

const getNameInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const generateSecurePassword = (): string => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 0; i < 6; i += 1) {
    chars.push(pick(all));
  }
  return chars
    .map(value => {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return { value, sort: arr[0] };
    })
    .sort((a, b) => a.sort - b.sort)
    .map(item => item.value)
    .join('');
};

type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'ABSENT_TODAY';

const VIEW_MODULE_COLUMNS: RecordDetailTableColumn[] = [
  { key: 'sr', label: 'SR NO.', widthClass: 'w-16', mono: true },
  { key: 'docCode', label: 'DOC CODE', widthClass: 'w-28', mono: true, emphasis: 'gold' },
  { key: 'module', label: 'ERP MODULE' },
  { key: 'scope', label: 'ACCESS SCOPE', emphasis: 'muted' },
];

export const UserManagementView: React.FC = () => {
  const { currentUser, activePlant } = usePortalStore();

  const [users, setUsers] = useState<PortalUserAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [plantFilter, setPlantFilter] = useState<string>('ALL_FILTER');
  const [roleFilter, setRoleFilter] = useState<string>('ALL_ROLES');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: 'gold' | 'rose' } | null>(null);
  const [showDeployHint, setShowDeployHint] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [busyActionUserId, setBusyActionUserId] = useState<string | null>(null);
  const [pushDeviceCounts, setPushDeviceCounts] = useState<Record<string, number>>({});
  const [testingPushUserId, setTestingPushUserId] = useState<string | null>(null);
  const [hrEmployees, setHrEmployees] = useState<Employee[]>([]);
  const [hrAttendance, setHrAttendance] = useState<AttendanceRecord[]>([]);
  const [selectedHrEmployeeId, setSelectedHrEmployeeId] = useState<string>('');

  // Read-only details modal
  const [selectedUserForView, setSelectedUserForView] = useState<PortalUserAccount | null>(null);

  // Create / Edit modal state
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<PortalUserAccount | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const modalScrollRef = useRef<HTMLFormElement | null>(null);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [loginEmailInput, setLoginEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleInput, setRoleInput] = useState<UserRole>('STORES');
  const [roleTitleInput, setRoleTitleInput] = useState(ROLE_PRESETS.STORES.defaultTitle);
  const [plantInput, setPlantInput] = useState<PlantLocation | 'ALL'>(activePlant || 'Mumbai');
  const [allowedModulesInput, setAllowedModulesInput] = useState<string[]>(
    cleanModuleIds(ROLE_PRESETS.STORES.defaultModules)
  );
  const [isActiveInput, setIsActiveInput] = useState(true);
  const [avatarInput, setAvatarInput] = useState<string | null | undefined>(undefined);
  const [avatarDirty, setAvatarDirty] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);

  const loadUsers = async () => {
    setIsLoading(true);
    setLoadError(null);
    const [res, subStatus, empRes, attRes] = await Promise.all([
      fetchAllPortalUsers(),
      fetchPushSubscriptionStatus(),
      loadHrEmployeesFromSupabase(),
      loadHrAttendanceFromSupabase(),
    ]);
    if (res.error) {
      setLoadError(res.error);
    } else {
      setUsers(res.users);
    }
    if (subStatus.error) {
      showToast(subStatus.error, 'rose');
    }
    setPushDeviceCounts(subStatus.counts);
    setHrEmployees(empRes.employees);
    setHrAttendance(attRes.records);
    setIsLoading(false);
  };

  const handleSendTestPush = async (account: PortalUserAccount) => {
    if (!account.isActive) {
      showToast(`${account.fullName} account suspended hai — pehle Activate karein.`, 'rose');
      return;
    }
    setTestingPushUserId(account.id);
    try {
      const res = await sendAdminTestPushToUser({ targetUserId: account.id });
      if (res.ok) {
        showToast(`✓ Test notification sent to ${account.fullName} (${res.sent} device)!`);
        const freshCounts = await fetchPushSubscriptionCounts();
        setPushDeviceCounts(freshCounts);
      } else if (res.devices === 0 || (res.sent === 0 && !res.error)) {
        showToast(
          `${account.fullName} ke phone par abhi "Enable Alerts → Allow" nahi hua hai.`,
          'rose'
        );
      } else {
        showToast(res.error || `Unable to send alert to ${account.fullName}.`, 'rose');
      }
    } finally {
      setTestingPushUserId(null);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (modalError && modalScrollRef.current) {
      modalScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [modalError]);

  const userModalDraftKey = `user_mgmt::${editingUser?.id || 'new'}`;

  useEffect(() => {
    if (!showUserModal || isSaving) return;
    writeFormDraft(userModalDraftKey, {
      selectedHrEmployeeId,
      fullName,
      loginEmailInput,
      passwordInput,
      roleInput,
      roleTitleInput,
      plantInput,
      allowedModulesInput,
      isActiveInput,
      avatarInput,
      avatarDirty,
    });
  }, [
    showUserModal,
    isSaving,
    userModalDraftKey,
    selectedHrEmployeeId,
    fullName,
    loginEmailInput,
    passwordInput,
    roleInput,
    roleTitleInput,
    plantInput,
    allowedModulesInput,
    isActiveInput,
    avatarInput,
    avatarDirty,
  ]);

  const showToast = (text: string, tone: 'gold' | 'rose' = 'gold') => {
    setToastMsg({ text, tone });
    window.setTimeout(() => setToastMsg(null), 4500);
  };

  const handleCopyEmail = async (account: PortalUserAccount) => {
    try {
      await navigator.clipboard.writeText(account.email);
      setCopiedUserId(account.id);
      window.setTimeout(() => setCopiedUserId(prev => (prev === account.id ? null : prev)), 1800);
    } catch {
      showToast(`Login ID: ${account.email}`);
    }
  };

  const applyUserDraftIfPresent = (draftKey: string, allowEmailOverride: boolean) => {
    const saved = readFormDraft<{
      selectedHrEmployeeId?: string;
      fullName?: string;
      loginEmailInput?: string;
      passwordInput?: string;
      roleInput?: UserRole;
      roleTitleInput?: string;
      plantInput?: PlantLocation | 'ALL';
      allowedModulesInput?: string[];
      isActiveInput?: boolean;
      avatarInput?: string | null;
      avatarDirty?: boolean;
    }>(draftKey);
    if (!saved) return;
    if (typeof saved.selectedHrEmployeeId === 'string') setSelectedHrEmployeeId(saved.selectedHrEmployeeId);
    if (typeof saved.fullName === 'string') setFullName(saved.fullName);
    if (allowEmailOverride && typeof saved.loginEmailInput === 'string') setLoginEmailInput(saved.loginEmailInput);
    if (typeof saved.passwordInput === 'string') setPasswordInput(saved.passwordInput);
    if (saved.roleInput) setRoleInput(saved.roleInput);
    if (typeof saved.roleTitleInput === 'string') setRoleTitleInput(saved.roleTitleInput);
    if (saved.plantInput) setPlantInput(saved.plantInput);
    if (Array.isArray(saved.allowedModulesInput)) setAllowedModulesInput(saved.allowedModulesInput);
    if (typeof saved.isActiveInput === 'boolean') setIsActiveInput(saved.isActiveInput);
    if (saved.avatarInput !== undefined) setAvatarInput(saved.avatarInput);
    if (typeof saved.avatarDirty === 'boolean') setAvatarDirty(saved.avatarDirty);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setModalError(null);
    setSelectedHrEmployeeId('');
    setFullName('');
    setLoginEmailInput('');
    setPasswordInput('');
    setShowPassword(false);
    setRoleInput('STORES');
    setRoleTitleInput(ROLE_PRESETS.STORES.defaultTitle);
    setPlantInput(activePlant || 'Mumbai');
    setAllowedModulesInput(
      cleanPermissionsForState(ROLE_PRESETS.STORES.defaultModules, 'STORES')
    );
    setIsActiveInput(true);
    setAvatarInput(undefined);
    setAvatarDirty(false);
    applyUserDraftIfPresent('user_mgmt::new', true);
    setShowUserModal(true);
  };

  const openEditModal = (account: PortalUserAccount) => {
    setEditingUser(account);
    setModalError(null);
    const matchedEmp = hrEmployees.find(e => e.portalUserId === account.id);
    setSelectedHrEmployeeId(matchedEmp?.id || '');
    setFullName(account.fullName);
    setLoginEmailInput(account.email);
    setPasswordInput('');
    setShowPassword(false);
    setRoleInput(account.role);
    setRoleTitleInput(account.roleTitle);
    setPlantInput(
      account.plant === 'ALL' && account.role !== 'SUPER_ADMIN' && account.role !== 'DIRECTOR'
        ? activePlant || 'Mumbai'
        : account.plant
    );
    setAllowedModulesInput(
      cleanPermissionsForState(account.allowedModules, account.role)
    );
    setIsActiveInput(account.isActive);
    setAvatarInput(account.avatarUrl || undefined);
    setAvatarDirty(false);
    applyUserDraftIfPresent(`user_mgmt::${account.id}`, false);
    setShowUserModal(true);
  };

  const handleSelectHrEmployee = (empId: string) => {
    setSelectedHrEmployeeId(empId);
    if (!empId) return;
    const emp = hrEmployees.find(e => e.id === empId);
    if (!emp) return;

    setFullName(emp.name);
    if (emp.designation) {
      setRoleTitleInput(emp.designation);
    }
    if (roleInput !== 'SUPER_ADMIN' && roleInput !== 'DIRECTOR' && emp.plant) {
      setPlantInput(normalizePortalPlant(emp.plant));
    }
    if (emp.avatarUrl) {
      setAvatarInput(emp.avatarUrl);
      setAvatarDirty(true);
    }
    if (!editingUser && !loginEmailInput.trim()) {
      setLoginEmailInput(buildSuggestedLoginHandle(emp.name));
    }
  };

  const handleAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressStaffAvatar(file);
      setAvatarInput(compressed);
      setAvatarDirty(true);
      setModalError(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleRoleChange = (newRole: UserRole) => {
    setRoleInput(newRole);
    const preset = ROLE_PRESETS[newRole];
    if (preset) {
      setRoleTitleInput(preset.defaultTitle);
      setAllowedModulesInput(cleanPermissionsForState(preset.defaultModules, newRole));
      if (newRole === 'SUPER_ADMIN' || newRole === 'DIRECTOR') {
        setPlantInput('ALL');
      } else if (plantInput === 'ALL') {
        setPlantInput(activePlant || 'Mumbai');
      }
    }
  };

  const toggleModulePermission = (moduleId: string) => {
    if (moduleId === 'user_management' && roleInput !== 'SUPER_ADMIN') {
      return;
    }
    const subOptions = MODULE_SUB_OPTIONS[moduleId];
    if (subOptions && subOptions.length > 0) {
      const subIdSet = new Set(subOptions.map(s => s.id));
      setAllowedModulesInput(prev => {
        if (prev.includes(moduleId)) {
          return prev.filter(m => m !== moduleId && !subIdSet.has(m));
        }
        return Array.from(new Set([...prev, moduleId, ...getDefaultSubIdsForRole(roleInput, moduleId)]));
      });
      return;
    }
    setAllowedModulesInput(prev =>
      prev.includes(moduleId) ? prev.filter(m => m !== moduleId) : [...prev, moduleId]
    );
  };

  const toggleSubPermission = (moduleId: string, subId: string) => {
    if (roleInput === 'SUPER_ADMIN') return;
    const subOptions = MODULE_SUB_OPTIONS[moduleId] || [];
    const subIdSet = new Set(subOptions.map(s => s.id));
    setAllowedModulesInput(prev => {
      const hasSub = prev.includes(subId);
      const next = hasSub ? prev.filter(m => m !== subId) : [...prev, subId];
      const remainingSubs = next.filter(m => subIdSet.has(m));
      const withoutParent = next.filter(m => m !== moduleId);
      return remainingSubs.length > 0 ? Array.from(new Set([...withoutParent, moduleId])) : withoutParent;
    });
  };

  const applyModuleSubPreset = (moduleId: string, subIds: string[]) => {
    if (roleInput === 'SUPER_ADMIN') return;
    const subOptions = MODULE_SUB_OPTIONS[moduleId] || [];
    const subIdSet = new Set(subOptions.map(s => s.id));
    setAllowedModulesInput(prev => {
      const cleared = prev.filter(m => m !== moduleId && !subIdSet.has(m));
      return subIds.length > 0 ? Array.from(new Set([...cleared, moduleId, ...subIds])) : cleared;
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const normalizedEmail = normalizePortalEmail(loginEmailInput);
    if (!editingUser && (!normalizedEmail || !normalizedEmail.endsWith('@paintking.in'))) {
      setModalError('Login ID must end with @paintking.in (e.g. ram.gate@paintking.in).');
      return;
    }
    if (!fullName.trim()) {
      setModalError('Full Name is required.');
      return;
    }
    if (!editingUser && passwordInput.trim().length < 8) {
      setModalError('Initial password must be at least 8 characters.');
      return;
    }
    if (editingUser && passwordInput.trim().length > 0 && passwordInput.trim().length < 8) {
      setModalError('New password must be at least 8 characters.');
      return;
    }
    const topLevelSelected = cleanModuleIds(allowedModulesInput);
    if (topLevelSelected.length === 0) {
      setModalError('Select at least 1 ERP module for this account.');
      return;
    }

    const effectivePlant: PlantLocation | 'ALL' =
      plantInput === 'ALL' && roleInput !== 'SUPER_ADMIN' && roleInput !== 'DIRECTOR'
        ? activePlant || 'Mumbai'
        : plantInput;

    const selectedSubIds = allowedModulesInput.filter(m => VALID_SUB_ACCESS_SET.has(m));
    const finalModules =
      roleInput === 'SUPER_ADMIN'
        ? Array.from(new Set([...topLevelSelected, ...ALL_SUB_ACCESS_IDS, 'user_management']))
        : Array.from(new Set([
            ...topLevelSelected.filter(m => {
              if (m === 'user_management') return false;
              const opts = MODULE_SUB_OPTIONS[m];
              if (!opts) return true;
              const optSet = new Set(opts.map(o => o.id));
              return selectedSubIds.some(sid => optSet.has(sid));
            }),
            ...selectedSubIds,
          ]));

    setIsSaving(true);
    try {
      const res = await invokeAdminUsersFunction(
        editingUser
          ? {
              action: 'update_user',
              userId: editingUser.id,
              fullName: fullName.trim(),
              role: roleInput,
              roleTitle: roleTitleInput.trim() || ROLE_PRESETS[roleInput].defaultTitle,
              plant: effectivePlant,
              allowedModules: finalModules,
              isActive: isActiveInput,
              password: passwordInput.trim() || undefined,
              ...(avatarDirty ? { avatarUrl: avatarInput ?? null } : {}),
            }
          : {
              action: 'create_user',
              email: normalizedEmail,
              password: passwordInput.trim(),
              fullName: fullName.trim(),
              role: roleInput,
              roleTitle: roleTitleInput.trim() || ROLE_PRESETS[roleInput].defaultTitle,
              plant: effectivePlant,
              allowedModules: finalModules,
              isActive: isActiveInput,
              ...(avatarInput ? { avatarUrl: avatarInput } : {}),
            }
      );

      if (!res.success) {
        if (res.edgeFunctionMissing) {
          setShowDeployHint(true);
        }
        setModalError(res.error || 'Failed to save user account.');
        return;
      }

      const returnedUserId =
        editingUser?.id ||
        (res.data && typeof res.data.user === 'object' && res.data.user !== null
          ? String((res.data.user as { id?: unknown }).id || '')
          : '');

      if (returnedUserId) {
        const prevLinkedEmpId = editingUser
          ? hrEmployees.find(e => e.portalUserId === editingUser.id)?.id || ''
          : '';
        if (selectedHrEmployeeId !== prevLinkedEmpId) {
          await linkHrEmployeeToPortalUser(
            selectedHrEmployeeId || undefined,
            returnedUserId,
            hrEmployees
          );
        }
      }

      clearFormDraft(userModalDraftKey);
      setShowUserModal(false);
      showToast(
        editingUser
          ? `Updated permissions & profile for ${fullName.trim()}.`
          : `Created login account ${normalizedEmail}${selectedHrEmployeeId ? ' & linked HR profile' : ''}.`
      );
      await loadUsers();
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (account: PortalUserAccount) => {
    if (account.id === currentUser.id) {
      showToast('You cannot suspend your own active Super Admin session.', 'rose');
      return;
    }
    setBusyActionUserId(account.id);
    try {
      const res = await invokeAdminUsersFunction({
        action: 'update_user',
        userId: account.id,
        isActive: !account.isActive,
      });
      if (!res.success) {
        if (res.edgeFunctionMissing) setShowDeployHint(true);
        showToast(res.error || 'Unable to update status.', 'rose');
        return;
      }
      showToast(`${account.fullName} marked ${!account.isActive ? 'Active' : 'Suspended'}.`);
      await loadUsers();
      setSelectedUserForView(prev =>
        prev && prev.id === account.id ? { ...prev, isActive: !account.isActive } : prev
      );
    } finally {
      setBusyActionUserId(null);
    }
  };

  const handleDeleteUser = async (account: PortalUserAccount) => {
    if (account.id === currentUser.id) {
      showToast('You cannot delete your own active Super Admin account.', 'rose');
      return;
    }
    if (!window.confirm(`Permanently delete login account "${account.email}" (${account.fullName})?`)) {
      return;
    }
    setBusyActionUserId(account.id);
    try {
      const res = await invokeAdminUsersFunction({
        action: 'delete_user',
        userId: account.id,
      });
      if (!res.success) {
        if (res.edgeFunctionMissing) setShowDeployHint(true);
        showToast(res.error || 'Unable to delete account.', 'rose');
        return;
      }
      if (hrEmployees.some(e => e.portalUserId === account.id)) {
        await linkHrEmployeeToPortalUser(undefined, account.id, hrEmployees);
      }
      showToast(`Deleted account ${account.email}.`);
      setSelectedUserForView(prev => (prev && prev.id === account.id ? null : prev));
      await loadUsers();
    } finally {
      setBusyActionUserId(null);
    }
  };

  const hrPresenceByUserId = useMemo(() => {
    const todayKey = getIstDateKey();
    const map: Record<string, EmployeePresenceStatus> = {};
    for (const emp of hrEmployees) {
      if (!emp.portalUserId) continue;
      map[emp.portalUserId] = resolveEmployeePresenceToday(emp, hrAttendance, todayKey);
    }
    return map;
  }, [hrEmployees, hrAttendance]);

  const hrPickerOptions: PKDropdownOption[] = useMemo(() => {
    const eligible = hrEmployees
      .filter(emp => !emp.portalUserId || (editingUser && emp.portalUserId === editingUser.id))
      .sort((a, b) => Number(b.status !== 'INACTIVE') - Number(a.status !== 'INACTIVE') || a.name.localeCompare(b.name));

    return [
      {
        value: '',
        label: 'Manual Entry (Unlinked ERP Login)',
        sublabel: 'Enter staff name, plant & avatar manually without HR link',
      },
      ...eligible.map(emp => ({
        value: emp.id,
        label: emp.name,
        sublabel: `${emp.designation || 'Staff'} • ${emp.plant || 'Mumbai'}`,
        badge: emp.faceEnrolled ? 'FACE ID' : emp.id,
      })),
    ];
  }, [hrEmployees, editingUser]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let suspended = 0;
    let absentToday = 0;
    for (const u of users) {
      if (u.isActive) {
        active += 1;
        const pres = hrPresenceByUserId[u.id];
        if (pres && !pres.isPresentToday) {
          absentToday += 1;
        }
      } else {
        suspended += 1;
      }
    }
    return { all: users.length, active, suspended, absentToday };
  }, [users, hrPresenceByUserId]);

  const plantFilterOptions: PKDropdownOption[] = useMemo(
    () => [
      { value: 'ALL_FILTER', label: 'All Units' },
      ...CONCRETE_PLANTS.map(p => ({ value: p.value, label: p.label })),
      { value: 'ALL', label: 'Multi-Unit Access' },
    ],
    []
  );

  const roleFilterOptions: PKDropdownOption[] = useMemo(
    () => [
      { value: 'ALL_ROLES', label: 'All Roles' },
      ...ROLE_OPTIONS.map(([key, cfg]) => ({
        value: key,
        label: cfg.label,
      })),
    ],
    []
  );

  const modalRoleOptions: PKDropdownOption[] = useMemo(
    () =>
      ROLE_OPTIONS.map(([key, cfg]) => ({
        value: key,
        label: cfg.label,
        sublabel: cfg.defaultTitle,
      })),
    []
  );

  const modalPlantOptions: PKDropdownOption[] = useMemo(() => {
    const base: PKDropdownOption[] = CONCRETE_PLANTS.map(p => ({
      value: p.value,
      label: p.label,
      sublabel: p.sublabel,
    }));
    if (roleInput === 'SUPER_ADMIN' || roleInput === 'DIRECTOR') {
      base.push({
        value: 'ALL',
        label: 'Multi-Unit Switch Access',
        sublabel: 'Director / Super Admin across all plants',
        badge: 'MULTI-UNIT',
      });
    }
    return base;
  }, [roleInput]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter(u => {
      if (statusFilter === 'ACTIVE' && !u.isActive) return false;
      if (statusFilter === 'SUSPENDED' && u.isActive) return false;
      if (statusFilter === 'ABSENT_TODAY') {
        const pres = hrPresenceByUserId[u.id];
        if (!u.isActive || !pres || pres.isPresentToday) return false;
      }
      if (plantFilter !== 'ALL_FILTER' && u.plant !== plantFilter) return false;
      if (roleFilter !== 'ALL_ROLES' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.roleTitle.toLowerCase().includes(q) ||
        u.plant.toLowerCase().includes(q)
      );
    });
  }, [users, statusFilter, plantFilter, roleFilter, searchQuery, hrPresenceByUserId]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'ALL' ||
    plantFilter !== 'ALL_FILTER' ||
    roleFilter !== 'ALL_ROLES';

  const resetAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setPlantFilter('ALL_FILTER');
    setRoleFilter('ALL_ROLES');
  };

  const formatModuleSubSummary = (
    account: PortalUserAccount,
    moduleId: string
  ): { shortNames: string[]; isPartial: boolean } => {
    const subCatalog = MODULE_SUB_OPTIONS[moduleId];
    if (!subCatalog) return { shortNames: [], isPartial: false };
    const allowedKeys = new Set(getAllowedSubKeys(account, moduleId));
    const allowedOpts = subCatalog.filter(o => allowedKeys.has(o.subTabKey));
    return {
      shortNames: allowedOpts.map(o => o.shortLabel),
      isPartial: allowedOpts.length > 0 && allowedOpts.length < subCatalog.length,
    };
  };

  const viewModalRows: RecordDetailTableRow[] = useMemo(() => {
    if (!selectedUserForView) return [];
    const activeCatalog =
      selectedUserForView.role === 'SUPER_ADMIN'
        ? ERP_MODULE_CATALOG
        : ERP_MODULE_CATALOG.filter(m =>
            cleanModuleIds(selectedUserForView.allowedModules).includes(m.id)
          );
    return activeCatalog.map((mod, idx) => {
      const subCatalog = MODULE_SUB_OPTIONS[mod.id];
      let scopeText = mod.description;
      if (subCatalog) {
        const allowedKeys = new Set(getAllowedSubKeys(selectedUserForView, mod.id));
        const names = subCatalog.filter(o => allowedKeys.has(o.subTabKey)).map(o => o.shortLabel);
        scopeText = `Allowed Sections (${names.length}/${subCatalog.length}): ${names.length > 0 ? names.join(', ') : 'None'}`;
      }
      return {
        id: mod.id,
        cells: {
          sr: String(idx + 1).padStart(2, '0'),
          docCode: mod.docCode,
          module: mod.label,
          scope: scopeText,
        },
      };
    });
  }, [selectedUserForView]);

  const summarizeModules = (account: PortalUserAccount): { headline: string; detail: string } => {
    if (account.role === 'SUPER_ADMIN') {
      return {
        headline: `Full Root Access (${ERP_MODULE_CATALOG.length} Modules)`,
        detail: 'Unrestricted access across all plant units & user console',
      };
    }
    const validIds = cleanModuleIds(account.allowedModules);
    if (validIds.length === 0) {
      return { headline: 'No Modules Assigned', detail: 'Click Edit to enable workspace access' };
    }
    const names = validIds.map(id => {
      const baseName = id === 'qa' ? 'QA' : MODULE_LABEL_MAP.get(id) || id;
      const sub = formatModuleSubSummary(account, id);
      if (sub.shortNames.length > 0 && (id === 'qa' || sub.isPartial)) {
        return `${baseName} (${sub.shortNames.join(', ')})`;
      }
      return baseName;
    });
    const preview = names.slice(0, 3).join(', ');
    const remaining = names.length > 3 ? ` +${names.length - 3} more` : '';
    return {
      headline: `${validIds.length} Module${validIds.length === 1 ? '' : 's'} Enabled`,
      detail: `${preview}${remaining}`,
    };
  };

  if (currentUser.role !== 'SUPER_ADMIN') {
    return (
      <div className="bg-white rounded-[20px] border border-[#ececec] p-8 text-center shadow-2xs">
        <ShieldAlert className="w-9 h-9 text-rose-600 mx-auto mb-3" />
        <h2 className="font-serif text-xl text-[#17191c]">Super Admin Access Required</h2>
        <p className="text-sm text-[#777b86] mt-1">
          Only Root Super Admin accounts can manage staff credentials, plant assignments, and module permissions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Pill Strip: Status Switchers & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {(
            [
              { id: 'ALL' as const, label: 'All Staff', count: statusCounts.all },
              { id: 'ACTIVE' as const, label: 'Active', count: statusCounts.active },
              { id: 'SUSPENDED' as const, label: 'Suspended', count: statusCounts.suspended },
              ...(statusCounts.absentToday > 0 || statusFilter === 'ABSENT_TODAY'
                ? [{ id: 'ABSENT_TODAY' as const, label: 'Absent Today', count: statusCounts.absentToday }]
                : []),
            ]
          ).map(tab => {
            const isSelected = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                  isSelected
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-white text-[#777b86] border-[#ececec] hover:text-[#17191c] hover:bg-[#fafafb]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    isSelected ? 'bg-white/90 text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadUsers}
            disabled={isLoading}
            className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be]/80 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Staff Account</span>
          </button>
        </div>
      </div>

      {/* Edge Function Deploy Hint (shown only when backend function is unreachable) */}
      {showDeployHint && (
        <div className="bg-[#faf7ed] border border-[#f4e5be] rounded-[20px] p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#8a6521] shrink-0 mt-0.5" />
          <div className="flex-1 text-xs text-[#6d4f16] space-y-1">
            <p className="font-semibold text-[#17191c]">
              Deploy the Supabase <code className="bg-white/80 px-1.5 py-0.5 rounded">admin-users</code> Edge Function once to save changes
            </p>
            <p className="font-mono text-[11px] bg-white border border-[#f4e5be] px-2.5 py-1 rounded-xl text-[#17191c] inline-block">
              npx supabase functions deploy admin-users --no-verify-jwt
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDeployHint(false)}
            className="p-1 rounded-full hover:bg-[#f4e5be]/60 text-[#8a6521] cursor-pointer"
            aria-label="Dismiss hint"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Feedback Toast */}
      {toastMsg && (
        <div
          className={`rounded-[16px] px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-medium border shadow-2xs ${
            toastMsg.tone === 'rose'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toastMsg.text}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="p-0.5 rounded-full hover:bg-black/5 cursor-pointer"
            aria-label="Close alert"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Directory Container */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs">
        {/* Filter & Search Toolbar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#ececec] bg-[#fafafb]/70 rounded-t-[20px] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg sm:text-xl text-[#17191c] leading-tight">
              {filteredUsers.length} Staff Account{filteredUsers.length === 1 ? '' : 's'}
            </h2>
            <p className="text-[11px] text-[#777b86] mt-0.5">
              @paintking.in Supabase Auth • Plant assignment & ERP module access control
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Search */}
            <div className="relative flex-1 min-w-[200px] sm:flex-none sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#979799] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search name, ID, role..."
                className="w-full h-9 pl-8 pr-7 bg-white border border-[#dcdfe4] rounded-full text-xs text-[#17191c] placeholder-[#979799] focus:outline-none focus:border-[#c09748] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#979799] hover:text-[#17191c] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="w-[155px]">
              <PKDropdown
                compact
                value={plantFilter}
                onChange={setPlantFilter}
                options={plantFilterOptions}
                placeholder="All Units"
              />
            </div>

            <div className="w-[165px]">
              <PKDropdown
                compact
                value={roleFilter}
                onChange={setRoleFilter}
                options={roleFilterOptions}
                placeholder="All Roles"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-3 h-9 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition cursor-pointer active:scale-95"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Loading / Error / Empty / Table States */}
        {isLoading ? (
          <div className="py-14 flex flex-col items-center justify-center text-[#777b86] gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#c09748]" />
            <p className="text-xs font-medium">Loading authorized accounts from Supabase...</p>
          </div>
        ) : loadError ? (
          <div className="p-8 text-center">
            <p className="text-xs text-rose-700 font-medium">{loadError}</p>
            <button
              type="button"
              onClick={loadUsers}
              className="mt-3 px-4 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-[#c09748]/70 mx-auto" />
            <p className="font-serif text-base text-[#17191c]">No matching staff accounts</p>
            <p className="text-xs text-[#777b86]">
              {hasActiveFilters
                ? 'Try clearing your search or changing the plant/role filter.'
                : 'Create your first @paintking.in staff login account above.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 px-4 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop 4-Column Summary Table */}
            <div className="hidden md:block overflow-x-auto rounded-b-[20px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#ececec] bg-[#fafafb]/90 text-[10px] font-bold uppercase tracking-[0.14em] text-[#777b86]">
                    <th className="py-3 px-5">1. Staff & Login ID</th>
                    <th className="py-3 px-4">2. Role & Designation</th>
                    <th className="py-3 px-4">3. Plant & Module Access</th>
                    <th className="py-3 px-5 text-right">4. Status & Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ececec] text-xs">
                  {filteredUsers.map(account => {
                    const isSelf = account.id === currentUser.id;
                    const isBusy = busyActionUserId === account.id;
                    const modSummary = summarizeModules(account);
                    const isAdminTier = account.role === 'SUPER_ADMIN' || account.role === 'DIRECTOR';
                    const presence = hrPresenceByUserId[account.id];

                    return (
                      <tr key={account.id} className="hover:bg-[#fafafb]/75 transition">
                        {/* Col 1: Staff & Login ID */}
                        <td className="py-3.5 px-5 align-middle">
                          <div className="flex items-center gap-3">
                            {account.avatarUrl ? (
                              <img
                                src={account.avatarUrl}
                                alt={account.fullName}
                                className="w-9 h-9 rounded-full object-cover border border-[#f4e5be] shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-serif text-xs font-semibold flex items-center justify-center shrink-0">
                                {getNameInitials(account.fullName)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-[#17191c] text-[13px] truncate">
                                  {account.fullName}
                                </span>
                                {isSelf && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-semibold">
                                    You
                                  </span>
                                )}
                                {presence && (
                                  <span
                                    title={`HR ID: ${presence.employee.id} (${presence.employee.designation || 'Staff'})`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                                      presence.isPresentToday
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                    }`}
                                  >
                                    <Clock className="w-2.5 h-2.5" />
                                    {presence.isPresentToday
                                      ? `In ${presence.inTime || 'Today'}`
                                      : presence.status === 'ON_LEAVE'
                                        ? 'On Leave'
                                        : 'Absent Today'}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[11px] text-[#777b86] font-mono truncate">{account.email}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyEmail(account)}
                                  title="Copy login email"
                                  className="p-0.5 rounded text-[#979799] hover:text-[#8a6521] transition cursor-pointer"
                                >
                                  {copiedUserId === account.id ? (
                                    <Check className="w-3 h-3 text-[#8a6521]" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Col 2: Role & Designation */}
                        <td className="py-3.5 px-4 align-middle">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                              isAdminTier
                                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                : 'bg-[#f2f2f3] text-[#17191c] border-[#dcdfe4]'
                            }`}
                          >
                            {ROLE_PRESETS[account.role]?.label || account.role}
                          </span>
                          <p className="text-[11px] text-[#777b86] mt-1 truncate max-w-[230px]">
                            {account.roleTitle}
                          </p>
                        </td>

                        {/* Col 3: Plant & Module Access */}
                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fafafb] text-[#17191c] border border-[#ececec] text-[10px] font-semibold">
                              <Building2 className="w-3 h-3 text-[#c09748]" />
                              {getPlantDisplayLabel(account.plant)}
                            </span>
                            <span className="text-[11px] font-semibold text-[#17191c]">
                              {modSummary.headline}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#777b86] mt-1 truncate max-w-[280px]">
                            {modSummary.detail}
                          </p>
                        </td>

                        {/* Col 4: Status & Action */}
                        <td className="py-3.5 px-5 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                account.isActive
                                  ? 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  account.isActive ? 'bg-[#c09748]' : 'bg-rose-500'
                                }`}
                              />
                              {account.isActive ? 'Active' : 'Suspended'}
                            </span>

                            <button
                              type="button"
                              disabled={testingPushUserId === account.id || !account.isActive}
                              onClick={() => void handleSendTestPush(account)}
                              title={
                                (pushDeviceCounts[account.id] || 0) > 0
                                  ? `Send Test Alert (${pushDeviceCounts[account.id]} device active)`
                                  : 'No alert device registered yet — click to test'
                              }
                              className={`px-2.5 py-1 rounded-full border text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95 disabled:opacity-50 ${
                                (pushDeviceCounts[account.id] || 0) > 0
                                  ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                                  : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#777b86] border-[#dcdfe4]'
                              }`}
                            >
                              {testingPushUserId === account.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (pushDeviceCounts[account.id] || 0) > 0 ? (
                                <Bell className="w-3.5 h-3.5 text-[#c09748]" />
                              ) : (
                                <BellOff className="w-3.5 h-3.5 text-[#979799]" />
                              )}
                              <span>
                                {(pushDeviceCounts[account.id] || 0) > 0
                                  ? `Test (${pushDeviceCounts[account.id]})`
                                  : 'No Alert'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedUserForView(account)}
                              title="View Access Summary"
                              className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#777b86]" />
                              <span>View</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditModal(account)}
                              title="Edit Permissions & Profile"
                              className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Edit</span>
                            </button>

                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleActive(account)}
                                  title={account.isActive ? 'Suspend Login Access' : 'Reactivate Login Access'}
                                  className="p-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] transition cursor-pointer active:scale-95 disabled:opacity-50"
                                >
                                  {account.isActive ? (
                                    <UserX className="w-3.5 h-3.5" />
                                  ) : (
                                    <UserCheck className="w-3.5 h-3.5 text-[#8a6521]" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteUser(account)}
                                  title="Delete Account"
                                  className="p-1.5 rounded-full bg-[#f2f2f3] hover:bg-rose-50 text-[#777b86] hover:text-rose-700 border border-[#dcdfe4] hover:border-rose-200 transition cursor-pointer active:scale-95 disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Compact Tablet 3-Row Cards */}
            <div className="md:hidden p-3 space-y-2.5">
              {filteredUsers.map(account => {
                const isSelf = account.id === currentUser.id;
                const isBusy = busyActionUserId === account.id;
                const modSummary = summarizeModules(account);
                const isAdminTier = account.role === 'SUPER_ADMIN' || account.role === 'DIRECTOR';
                const presence = hrPresenceByUserId[account.id];

                return (
                  <div
                    key={account.id}
                    className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2.5"
                  >
                    {/* Row 1: Identity & Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {account.avatarUrl ? (
                          <img
                            src={account.avatarUrl}
                            alt={account.fullName}
                            className="w-9 h-9 rounded-full object-cover border border-[#f4e5be] shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-serif text-xs font-semibold flex items-center justify-center shrink-0">
                            {getNameInitials(account.fullName)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-sm text-[#17191c] truncate">
                              {account.fullName}
                            </span>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-semibold">
                                You
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-[#777b86] truncate mt-0.5">
                            {account.email}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                          account.isActive
                            ? 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            account.isActive ? 'bg-[#c09748]' : 'bg-rose-500'
                          }`}
                        />
                        {account.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </div>

                    {/* Row 2: Role, Plant & Modules */}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            isAdminTier
                              ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              : 'bg-white text-[#17191c] border-[#dcdfe4]'
                          }`}
                        >
                          {ROLE_PRESETS[account.role]?.label || account.role}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-[#17191c] border border-[#ececec] text-[10px] font-semibold">
                          <Building2 className="w-3 h-3 text-[#c09748]" />
                          {getPlantDisplayLabel(account.plant)}
                        </span>
                        {presence && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                              presence.isPresentToday
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {presence.isPresentToday
                              ? `In ${presence.inTime || 'Today'}`
                              : presence.status === 'ON_LEAVE'
                                ? 'On Leave'
                                : 'Absent Today'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#777b86]">
                        <span className="font-semibold text-[#17191c]">{modSummary.headline}</span>
                        {' — '}
                        {modSummary.detail}
                      </p>
                    </div>

                    {/* Row 3: Actions */}
                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedUserForView(account)}
                        className="px-3 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#777b86]" />
                        <span>View</span>
                      </button>

                      <button
                        type="button"
                        disabled={testingPushUserId === account.id || !account.isActive}
                        onClick={() => void handleSendTestPush(account)}
                        className={`px-3 py-1 rounded-full border text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95 disabled:opacity-50 ${
                          (pushDeviceCounts[account.id] || 0) > 0
                            ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                            : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#777b86] border-[#dcdfe4]'
                        }`}
                      >
                        {testingPushUserId === account.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (pushDeviceCounts[account.id] || 0) > 0 ? (
                          <Bell className="w-3.5 h-3.5 text-[#c09748]" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5 text-[#979799]" />
                        )}
                        <span>
                          {(pushDeviceCounts[account.id] || 0) > 0
                            ? `Test Alert (${pushDeviceCounts[account.id]})`
                            : 'No Alert Device'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(account)}
                        className="px-3 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be]/80 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(account)}
                            className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95 disabled:opacity-50"
                          >
                            {account.isActive ? (
                              <>
                                <UserX className="w-3.5 h-3.5 text-[#777b86]" />
                                <span>Suspend</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5 text-[#8a6521]" />
                                <span>Activate</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteUser(account)}
                            className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-rose-50 text-rose-700 border border-[#dcdfe4] hover:border-rose-200 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95 disabled:opacity-50 ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Read-Only Access Profile Modal */}
      {selectedUserForView && (
        <RecordDetailsModal
          isOpen={Boolean(selectedUserForView)}
          onClose={() => setSelectedUserForView(null)}
          title="Staff Access Profile"
          refNo={selectedUserForView.email}
          statusBadge={{
            label: selectedUserForView.isActive ? 'Active Account' : 'Suspended',
            tone: selectedUserForView.isActive ? 'gold' : 'rose',
          }}
          badges={[
            {
              label: ROLE_PRESETS[selectedUserForView.role]?.label || selectedUserForView.role,
              tone: 'neutral',
            },
          ]}
          heroSlots={[
            { label: 'Staff Member', value: selectedUserForView.fullName },
            { label: 'Login Email ID', value: selectedUserForView.email, mono: true },
            {
              label: 'Assigned Plant',
              value: getPlantDisplayLabel(selectedUserForView.plant),
              tone: 'gold',
            },
            {
              label: 'Account Status',
              value: selectedUserForView.isActive ? 'Active Login' : 'Suspended',
              tone: selectedUserForView.isActive ? 'gold' : 'rose',
            },
          ]}
          metadataFields={[
            {
              label: 'Role Preset',
              value: ROLE_PRESETS[selectedUserForView.role]?.label || selectedUserForView.role,
            },
            { label: 'Designation Title', value: selectedUserForView.roleTitle },
            {
              label: 'Modules Permitted',
              value:
                selectedUserForView.role === 'SUPER_ADMIN'
                  ? `All ${ERP_MODULE_CATALOG.length} Modules (Root)`
                  : `${cleanModuleIds(selectedUserForView.allowedModules).length} of ${ALL_STANDARD_MODULE_IDS.length} Standard Modules`,
              tone: 'gold',
            },
            {
              label: 'Plant Scope',
              value:
                selectedUserForView.plant === 'ALL'
                  ? 'Director / Super Admin Multi-Unit Switcher'
                  : `${selectedUserForView.plant} Operations Only`,
            },
            {
              label: 'HR Attendance Today',
              value: hrPresenceByUserId[selectedUserForView.id]
                ? hrPresenceByUserId[selectedUserForView.id].isPresentToday
                  ? `Present (${hrPresenceByUserId[selectedUserForView.id].inTime || 'Punched IN'}) • ${hrPresenceByUserId[selectedUserForView.id].employee.id}`
                  : `${hrPresenceByUserId[selectedUserForView.id].status === 'ON_LEAVE' ? 'On Leave' : 'Absent / Not Punched IN'} • ${hrPresenceByUserId[selectedUserForView.id].employee.id}`
                : 'Not linked to HR Employee Directory',
              tone: hrPresenceByUserId[selectedUserForView.id]
                ? hrPresenceByUserId[selectedUserForView.id].isPresentToday
                  ? 'gold'
                  : 'rose'
                : 'neutral',
            },
          ]}
          tableTitle="Authorized ERP Modules"
          tableTotalLabel={`${viewModalRows.length} Module(s)`}
          columns={VIEW_MODULE_COLUMNS}
          rows={viewModalRows}
          actions={[
            {
              label:
                (pushDeviceCounts[selectedUserForView.id] || 0) > 0
                  ? `Send Test Alert (${pushDeviceCounts[selectedUserForView.id]})`
                  : 'Send Test Alert',
              icon: <Bell className="w-3.5 h-3.5" />,
              variant: 'neutral',
              onClick: () => void handleSendTestPush(selectedUserForView),
            },
            {
              label: 'Edit Access',
              icon: <Edit3 className="w-3.5 h-3.5" />,
              variant: 'gold',
              onClick: () => {
                const target = selectedUserForView;
                setSelectedUserForView(null);
                openEditModal(target);
              },
            },
            ...(selectedUserForView.id !== currentUser.id
              ? [
                  {
                    label: selectedUserForView.isActive ? 'Suspend Login' : 'Reactivate Login',
                    icon: selectedUserForView.isActive ? (
                      <UserX className="w-3.5 h-3.5" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5" />
                    ),
                    variant: 'secondary' as const,
                    onClick: () => handleToggleActive(selectedUserForView),
                  },
                ]
              : []),
          ]}
        />
      )}

      {/* Create / Edit Staff Modal (Sticky [X] Close Only + Non-Sticky Header & Scroll Footer) */}
      {showUserModal && (
        <div
          className="fixed inset-0 bg-[#17191c]/45 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-modal-title"
        >
          <div className="relative bg-white rounded-[24px] border border-[#ececec] shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
            {/* Sticky Floating Close Button Only */}
            <button
              type="button"
              onClick={() => setShowUserModal(false)}
              aria-label="Close staff account modal"
              className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 p-2 rounded-full bg-white/95 hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] shadow-xs transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <form
              ref={modalScrollRef}
              onSubmit={handleSaveUser}
              className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5"
            >
              {/* Non-Sticky Modal Header */}
              <div className="pr-10 pb-3 border-b border-[#ececec]">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c09748]">
                  PK-SYS-USR • STAFF ACCESS & CREDENTIALS
                </p>
                <h2 id="staff-modal-title" className="font-serif text-xl sm:text-2xl text-[#17191c] mt-0.5">
                  {editingUser ? `Edit Access — ${editingUser.fullName}` : 'Create New Staff Account'}
                </h2>
              </div>

              {modalError && (
                <div className="bg-rose-50 border border-rose-200 rounded-[16px] p-3 text-xs font-medium text-rose-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Block 1: Account Credentials */}
              <div className="bg-[#fafafb]/75 rounded-[18px] border border-[#ececec] p-4 space-y-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#777b86]">
                  1. Login Identity & Password
                </p>

                {/* HR Employee Link Picker (Auto-fills Name, Designation, Plant & Face Photo) */}
                <div className="p-3 rounded-[14px] bg-[#faf7ed]/80 border border-[#f4e5be] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-[11px] font-semibold text-[#17191c] inline-flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#c09748]" />
                      <span>Select Registered HR Employee (Optional Auto-Fill)</span>
                    </label>
                    {selectedHrEmployeeId && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#f4e5be] text-[10px] font-mono text-[#8a6521] font-semibold">
                        Linked: {selectedHrEmployeeId}
                      </span>
                    )}
                  </div>
                  <PKDropdown
                    value={selectedHrEmployeeId}
                    onChange={handleSelectHrEmployee}
                    options={hrPickerOptions}
                    placeholder="Choose employee registered in HR & Admin..."
                  />
                  <p className="text-[10px] text-[#777b86]">
                    {hrPickerOptions.length <= 1
                      ? 'Abhi koi unlinked employee HR & Admin me nahi hai — pehle HR & Admin me enroll karein ya details niche manual type karein.'
                      : 'Employee select karte hi Name, Plant, Designation & Face Photo auto-fill ho jayenge aur daily attendance ERP se link rahegi.'}
                  </p>
                </div>

                {/* Optional Staff Avatar Uploader (Create & Edit Existing Accounts) */}
                <div className="flex flex-wrap items-center gap-3.5 p-3 rounded-[14px] bg-white border border-[#ececec]">
                  {avatarInput ? (
                    <img
                      src={avatarInput}
                      alt={fullName || 'Staff Avatar'}
                      className="w-13 h-13 rounded-full object-cover border-2 border-[#f4e5be] shrink-0"
                    />
                  ) : (
                    <div className="w-13 h-13 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-serif text-base font-semibold flex items-center justify-center shrink-0">
                      {getNameInitials(fullName || editingUser?.fullName || 'PK')}
                    </div>
                  )}

                  <div className="flex-1 min-w-[180px]">
                    <div className="text-xs font-semibold text-[#17191c]">
                      Profile Photo <span className="text-[10px] font-normal text-[#777b86]">(Optional)</span>
                    </div>
                    <p className="text-[11px] text-[#777b86] mt-0.5">
                      Used on sidebar badge, user directory &amp; future team chat (auto-cropped square).
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={avatarFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarFileSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarFileRef.current?.click()}
                      className="px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be]/80 text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{avatarInput ? 'Change Photo' : 'Attach Photo'}</span>
                    </button>

                    {avatarInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarInput(null);
                          setAvatarDirty(true);
                        }}
                        className="px-2.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-rose-50 text-[#777b86] hover:text-rose-700 border border-[#dcdfe4] hover:border-rose-200 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="e.g. Rajesh Verma"
                      className="w-full h-10 px-3.5 bg-white border border-[#dcdfe4] rounded-[14px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748] transition"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                      Login ID (@paintking.in) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingUser)}
                      value={loginEmailInput}
                      onChange={e => setLoginEmailInput(e.target.value)}
                      placeholder="e.g. rajesh.stores or full @paintking.in"
                      className="w-full h-10 px-3.5 bg-white border border-[#dcdfe4] rounded-[14px] text-xs font-mono text-[#17191c] disabled:bg-[#f2f2f3] disabled:text-[#777b86] focus:outline-none focus:border-[#c09748] transition"
                    />
                    {!editingUser && loginEmailInput.trim() && !loginEmailInput.includes('@') && (
                      <p className="text-[10px] text-[#8a6521] mt-1 font-mono">
                        Will save as: {normalizePortalEmail(loginEmailInput)}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-[11px] font-semibold text-[#17191c]">
                      <KeyRound className="w-3 h-3 inline mr-1 text-[#c09748]" />
                      {editingUser ? 'Reset Password (optional)' : 'Initial Password (min 8 chars)'}
                      {!editingUser && <span className="text-rose-500"> *</span>}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setPasswordInput(generateSecurePassword());
                        setShowPassword(true);
                      }}
                      className="text-[11px] font-semibold text-[#8a6521] bg-[#faf3e0] hover:bg-[#f4e5be]/80 border border-[#f4e5be] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!editingUser}
                      minLength={8}
                      value={passwordInput}
                      onChange={e => setPasswordInput(e.target.value)}
                      placeholder={editingUser ? 'Leave blank to keep existing password' : 'Minimum 8 characters'}
                      className="w-full h-10 pl-3.5 pr-10 bg-white border border-[#dcdfe4] rounded-[14px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748] transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#979799] hover:text-[#17191c] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Block 2: Role Preset & Plant Assignment */}
              <div className="bg-[#fafafb]/75 rounded-[18px] border border-[#ececec] p-4 space-y-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#777b86]">
                  2. Role Preset & Operating Plant
                </p>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                      Role Preset
                    </label>
                    <PKDropdown
                      value={roleInput}
                      onChange={val => handleRoleChange(val as UserRole)}
                      options={modalRoleOptions}
                      placeholder="Select Role Preset"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                      Assigned Operating Plant
                    </label>
                    <PKDropdown
                      value={plantInput}
                      onChange={val => setPlantInput(val as PlantLocation | 'ALL')}
                      options={modalPlantOptions}
                      placeholder="Select Operating Plant"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                      Designation Title
                    </label>
                    <input
                      type="text"
                      value={roleTitleInput}
                      onChange={e => setRoleTitleInput(e.target.value)}
                      placeholder="e.g. Stores & Dispatch Head"
                      className="w-full h-10 px-3.5 bg-white border border-[#dcdfe4] rounded-[14px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748] transition"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                      Login Status
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setIsActiveInput(true)}
                        className={`h-10 rounded-[14px] text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                          isActiveInput
                            ? 'bg-[#faf3e0] border-[#c09748] text-[#8a6521]'
                            : 'bg-white border-[#dcdfe4] text-[#777b86] hover:text-[#17191c]'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Active</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsActiveInput(false)}
                        className={`h-10 rounded-[14px] text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                          !isActiveInput
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : 'bg-white border-[#dcdfe4] text-[#777b86] hover:text-[#17191c]'
                        }`}
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Suspended</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Block 3: Granular ERP Module Access */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#777b86]">
                      3. ERP Module Access Permissions
                    </p>
                    <p className="text-[11px] text-[#777b86] mt-0.5">
                      Choose exact sidebar modules visible to this user.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAllowedModulesInput(
                          cleanPermissionsForState(ROLE_PRESETS[roleInput].defaultModules, roleInput)
                        )
                      }
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] transition cursor-pointer"
                    >
                      Preset
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAllowedModulesInput([...ALL_STANDARD_MODULE_IDS, ...ALL_SUB_ACCESS_IDS])
                      }
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be]/80 text-[#8a6521] border border-[#f4e5be] transition cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllowedModulesInput(['dashboard'])}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white hover:bg-[#fafafb] text-[#777b86] border border-[#dcdfe4] transition cursor-pointer"
                    >
                      Minimal
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                  {ERP_MODULE_CATALOG.map(mod => {
                    const isChecked =
                      roleInput === 'SUPER_ADMIN' ? true : allowedModulesInput.includes(mod.id);
                    const isLocked =
                      (mod.superAdminOnly && roleInput !== 'SUPER_ADMIN') || roleInput === 'SUPER_ADMIN';
                    const subOptions = MODULE_SUB_OPTIONS[mod.id];

                    if (subOptions && subOptions.length > 0) {
                      const activeSubCount =
                        roleInput === 'SUPER_ADMIN'
                          ? subOptions.length
                          : subOptions.filter(s => allowedModulesInput.includes(s.id)).length;
                      const gridColsClass =
                        subOptions.length >= 5
                          ? 'sm:grid-cols-5'
                          : subOptions.length === 4
                          ? 'sm:grid-cols-4'
                          : subOptions.length === 3
                          ? 'sm:grid-cols-3'
                          : 'sm:grid-cols-2';

                      return (
                        <div
                          key={mod.id}
                          className={`sm:col-span-2 rounded-[16px] border p-3 space-y-2.5 transition ${
                            isChecked
                              ? 'bg-[#faf7ed] border-[#c09748]/60 shadow-2xs'
                              : 'bg-white border-[#ececec]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => toggleModulePermission(mod.id)}
                              className={`text-left flex items-start gap-2.5 flex-1 min-w-[200px] ${
                                isLocked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'
                              }`}
                            >
                              <div
                                className={`mt-0.5 w-4 h-4 rounded-[5px] flex items-center justify-center border shrink-0 transition ${
                                  isChecked
                                    ? 'bg-[#c09748] border-[#c09748] text-white'
                                    : 'bg-white border-[#dcdfe4]'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-semibold text-[#17191c]">{mod.label}</span>
                                  <span className="text-[9px] font-mono text-[#979799]">{mod.docCode}</span>
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] font-semibold">
                                    {activeSubCount} / {subOptions.length} Sub-Roles
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#777b86] mt-0.5 leading-snug">
                                  {mod.description} — pick dedicated sections below.
                                </p>
                              </div>
                            </button>

                            {roleInput !== 'SUPER_ADMIN' && (
                              <div className="flex flex-wrap items-center gap-1">
                                {mod.id === 'qa' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => applyModuleSubPreset('qa', STORE_QA_GATE_IDS)}
                                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] transition cursor-pointer"
                                    >
                                      Store (IQC+PDI)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => applyModuleSubPreset('qa', PRODUCTION_QA_GATE_IDS)}
                                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] transition cursor-pointer"
                                    >
                                      Prod (FPA+IPQC+OQC)
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyModuleSubPreset(
                                      mod.id,
                                      subOptions.map(s => s.id)
                                    )
                                  }
                                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] transition cursor-pointer"
                                >
                                  All {subOptions.length}
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Dedicated Sub-Role Toggle Chips */}
                          <div className={`grid grid-cols-2 ${gridColsClass} gap-1.5 pt-1 border-t border-[#f4e5be]/70`}>
                            {subOptions.map(subOpt => {
                              const subChecked =
                                roleInput === 'SUPER_ADMIN' || allowedModulesInput.includes(subOpt.id);
                              return (
                                <button
                                  key={subOpt.id}
                                  type="button"
                                  disabled={roleInput === 'SUPER_ADMIN'}
                                  onClick={() => toggleSubPermission(mod.id, subOpt.id)}
                                  title={subOpt.description}
                                  className={`px-2.5 py-2 rounded-[12px] border text-left transition flex items-center gap-2 ${
                                    subChecked
                                      ? 'bg-white border-[#c09748] text-[#17191c] shadow-2xs'
                                      : 'bg-white/60 border-[#ececec] text-[#777b86] hover:border-[#dcdfe4]'
                                  } ${roleInput === 'SUPER_ADMIN' ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded-[4px] flex items-center justify-center border shrink-0 transition ${
                                      subChecked
                                        ? 'bg-[#c09748] border-[#c09748] text-white'
                                        : 'bg-white border-[#dcdfe4]'
                                    }`}
                                  >
                                    {subChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                  </span>
                                  <div className="min-w-0 leading-tight">
                                    <div className="text-[11px] font-bold text-[#17191c] truncate">
                                      {subOpt.shortLabel}
                                    </div>
                                    <div className="text-[9.5px] text-[#777b86] truncate">
                                      {subOpt.description}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={mod.id}
                        type="button"
                        disabled={isLocked}
                        onClick={() => toggleModulePermission(mod.id)}
                        className={`text-left p-3 rounded-[16px] border transition flex items-start gap-2.5 ${
                          isChecked
                            ? 'bg-[#faf7ed] border-[#c09748]/60 shadow-2xs'
                            : 'bg-white border-[#ececec] hover:border-[#dcdfe4]'
                        } ${isLocked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <div
                          className={`mt-0.5 w-4 h-4 rounded-[5px] flex items-center justify-center border shrink-0 transition ${
                            isChecked
                              ? 'bg-[#c09748] border-[#c09748] text-white'
                              : 'bg-white border-[#dcdfe4]'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-[#17191c]">{mod.label}</span>
                            <span className="text-[9px] font-mono text-[#979799]">{mod.docCode}</span>
                            {mod.superAdminOnly && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-semibold">
                                Root Only
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#777b86] mt-0.5 leading-snug">
                            {mod.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scroll-End Action Footer */}
              <div className="pt-4 border-t border-[#ececec] flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be]/80 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Account...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{editingUser ? 'Save Account Changes' : 'Create Staff Account'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
