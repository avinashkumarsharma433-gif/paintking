import {
  InwardFieldDiff,
  InwardMaterialLineItem,
  InwardOriginalSnapshot,
  MaterialInwardRecord,
  PlantLocation,
  PortalUserAccount,
  UserProfile,
  UserRole
} from '../types/portalTypes';

export type QaGateKey = 'IQC' | 'FPA' | 'IPQC' | 'OQC' | 'PDI';

export interface ModuleSubOption {
  id: string;
  subTabKey: string;
  aliasSubTabs?: string[];
  shortLabel: string;
  label: string;
  description: string;
}

export interface QaGateOption {
  id: string;
  gate: QaGateKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const QA_GATE_CATALOG: QaGateOption[] = [
  {
    id: 'qa:iqc',
    gate: 'IQC',
    label: 'Inward Quality (IQC)',
    shortLabel: 'IQC',
    description: 'Raw & substrate inward checks (Stores / IQC)',
  },
  {
    id: 'qa:fpa',
    gate: 'FPA',
    label: 'Golden Part (FPA)',
    shortLabel: 'FPA',
    description: 'First piece approval before bulk run (Production / QA)',
  },
  {
    id: 'qa:ipqc',
    gate: 'IPQC',
    label: 'In-Process (IPQC)',
    shortLabel: 'IPQC',
    description: 'Shift booth film, bake & ΔE patrols (Production / QA)',
  },
  {
    id: 'qa:oqc',
    gate: 'OQC',
    label: 'Outgoing Quality (OQC)',
    shortLabel: 'OQC',
    description: 'Final paint release before packing (Production / QA)',
  },
  {
    id: 'qa:pdi',
    gate: 'PDI',
    label: 'Pre-Dispatch (PDI)',
    shortLabel: 'PDI',
    description: 'Carton & dispatch clearance (Stores / QA)',
  },
];

export const ALL_QA_GATE_IDS = QA_GATE_CATALOG.map(q => q.id);
export const ALL_QA_GATES: QaGateKey[] = QA_GATE_CATALOG.map(q => q.gate);
export const STORE_QA_GATE_IDS = ['qa:iqc', 'qa:pdi'];
export const PRODUCTION_QA_GATE_IDS = ['qa:fpa', 'qa:ipqc', 'qa:oqc'];

export const MODULE_SUB_OPTIONS: Record<string, ModuleSubOption[]> = {
  dashboard: [
    {
      id: 'dashboard:operations',
      subTabKey: 'OPERATIONS',
      aliasSubTabs: ['OPERATIONS', 'PENDING_PRIORITY', 'WORKING', 'COMPLETED'],
      shortLabel: 'Operations',
      label: 'Operations & Priority',
      description: 'Plant KPIs, priority queue, working lots & EOD overview',
    },
    {
      id: 'dashboard:booth_fleet',
      subTabKey: 'BOOTH_FLEET',
      shortLabel: 'Booth & Painter Fleet',
      label: 'Booth & Painter Fleet',
      description: 'Spray booths, coating lines & floor painter SLA metrics',
    },
    {
      id: 'dashboard:final_parties',
      subTabKey: 'FINAL_PARTIES',
      aliasSubTabs: ['FINAL_PARTIES', 'MASTER_DIRECTORY'],
      shortLabel: 'Final Parties',
      label: 'Final Parties',
      description: 'Approved customers, vendors & item codes catalog',
    },
  ],
  gatepass: [
    {
      id: 'gatepass:inward',
      subTabKey: 'INWARD',
      shortLabel: 'Inwards',
      label: 'Inward (RGP / NRGP)',
      description: 'Raw & party inward entries',
    },
    {
      id: 'gatepass:outward',
      subTabKey: 'OUTWARD',
      shortLabel: 'Outwards',
      label: 'Outward (OGP)',
      description: 'FG & returnable outward passes',
    },
  ],
  stores: [
    {
      id: 'stores:inward_grn',
      subTabKey: 'PENDING',
      aliasSubTabs: ['PENDING', 'GRN_REGISTER'],
      shortLabel: 'Inward (GRN)',
      label: 'Inward GRN',
      description: 'Pending GRN intake & completed register',
    },
    {
      id: 'stores:stock_ledger',
      subTabKey: 'TRACKER',
      aliasSubTabs: ['TRACKER', 'STOCK_EXHAUSTED', 'JC_REQUESTS', 'ISSUE_SLIPS', 'ISSUES', 'REQUISITIONS', 'ISSUED_SLIPS'],
      shortLabel: 'Stock Ledger',
      label: 'Stock Ledger',
      description: 'In-stock & exhausted FIFO/FEFO lots, Job Card requests & MIN slips',
    },
    {
      id: 'stores:fg_dispatch',
      subTabKey: 'FG_DISPATCH',
      aliasSubTabs: ['FG_DISPATCH'],
      shortLabel: 'FG Dispatch',
      label: 'FG Dispatch',
      description: 'Packed FG custody & gate release',
    },
  ],
  jobcards: [
    {
      id: 'jobcards:priority_queue',
      subTabKey: 'PRIORITY_QUEUE',
      aliasSubTabs: ['PRIORITY_QUEUE', 'ALL', 'PAINTERS', 'REWORK'],
      shortLabel: 'Master Job Cards',
      label: 'Priority Queue & JCs',
      description: 'Active job cards, splits & rework',
    },
    {
      id: 'jobcards:requisitions',
      subTabKey: 'REQUISITIONS',
      shortLabel: 'Store Demands',
      label: 'Store Demands (MRN)',
      description: 'Material requisitions & floor confirmations',
    },
  ],
  qa: QA_GATE_CATALOG.map(q => ({
    id: q.id,
    subTabKey: q.gate,
    aliasSubTabs:
      q.gate === 'IQC'
        ? ['IQC', 'PENDING', 'COMPLETED', 'UNIVERSAL_IQC']
        : q.gate === 'OQC' || q.gate === 'PDI'
        ? [q.gate, 'UNIVERSAL_QA']
        : [q.gate],
    shortLabel: q.shortLabel,
    label: q.label,
    description: q.description,
  })),
  packing: [
    {
      id: 'packing:oqc_queue',
      subTabKey: 'oqc_queue',
      shortLabel: 'Packing Queue',
      label: 'Packing Queue',
      description: 'OQC-approved lots ready for box packing',
    },
    {
      id: 'packing:fg_labels',
      subTabKey: 'fg_labels',
      aliasSubTabs: ['fg_labels', 'PACKING_SLIPS', 'TRACEABILITY', 'PALLET'],
      shortLabel: 'FG Stock & QR',
      label: 'FG Stock & Box QR',
      description: 'QR sticker reprints & packed inventory',
    },
  ],
  hr_leave: [
    {
      id: 'hr_leave:register',
      subTabKey: 'REGISTER',
      aliasSubTabs: ['REGISTER', 'ROSTER'],
      shortLabel: 'Attendance',
      label: 'Attendance Register',
      description: 'Daily muster roll, logs & manual overrides',
    },
    {
      id: 'hr_leave:directory',
      subTabKey: 'DIRECTORY',
      shortLabel: 'Employees',
      label: 'Employee Master',
      description: 'Live staff profiles, rates & face enrollment',
    },
    {
      id: 'hr_leave:leave',
      subTabKey: 'LEAVE',
      aliasSubTabs: ['LEAVE', 'LEAVE_APP'],
      shortLabel: 'Leaves',
      label: 'Leave Sanctions',
      description: 'PK-HR-LV-01 multi-tier leave workflow',
    },
    {
      id: 'hr_leave:payroll',
      subTabKey: 'PAYROLL',
      shortLabel: 'Payroll',
      label: 'Payroll & OT Wages',
      description: 'Monthly wage sheet & salary slip PDFs',
    },
    {
      id: 'hr_leave:shifts',
      subTabKey: 'SHIFTS',
      shortLabel: 'Holidays',
      label: 'Holiday Calendar',
      description: 'Factory public holidays calendar',
    },
    {
      id: 'hr_leave:terminal',
      subTabKey: 'TERMINAL',
      shortLabel: 'Face Kiosk',
      label: 'Face Terminal',
      description: 'Live camera punch-in / punch-out kiosk',
    },
    {
      id: 'hr_leave:lab',
      subTabKey: 'LAB',
      shortLabel: 'Face Lab',
      label: 'Recognition Lab',
      description: 'Biometric QA telemetry & unknown face logs',
    },
  ],
};

export const ALL_SUB_ACCESS_IDS = Object.values(MODULE_SUB_OPTIONS).flatMap(opts =>
  opts.map(o => o.id)
);

export const getDefaultQaGateIdsForRole = (role: UserRole): string[] => {
  switch (role) {
    case 'STORES':
      return [...STORE_QA_GATE_IDS];
    case 'PRODUCTION':
    case 'OPERATOR':
    case 'DEPT_INCHARGE':
      return [...PRODUCTION_QA_GATE_IDS];
    case 'IQC_INSPECTOR':
      return ['qa:iqc'];
    case 'FPA_IPQC_INSPECTOR':
      return ['qa:fpa', 'qa:ipqc'];
    case 'OQC_PDI_INSPECTOR':
      return ['qa:oqc', 'qa:pdi'];
    default:
      return [...ALL_QA_GATE_IDS];
  }
};

export const getDefaultSubIdsForRole = (role: UserRole, moduleId: string): string[] => {
  if (moduleId === 'qa') return getDefaultQaGateIdsForRole(role);
  if (moduleId === 'hr_leave') {
    if (role === 'SUPER_ADMIN' || role === 'DIRECTOR' || role === 'PLANT_HEAD' || role === 'HR') {
      return (MODULE_SUB_OPTIONS.hr_leave || []).map(o => o.id);
    }
    if (role === 'OPERATOR' || role === 'SECURITY') {
      return ['hr_leave:leave', 'hr_leave:terminal'];
    }
    return ['hr_leave:register', 'hr_leave:leave', 'hr_leave:terminal'];
  }
  return (MODULE_SUB_OPTIONS[moduleId] || []).map(o => o.id);
};

export interface ErpModuleOption {
  id: string;
  label: string;
  description: string;
  docCode: string;
  superAdminOnly?: boolean;
}

export const ERP_MODULE_CATALOG: ErpModuleOption[] = [
  {
    id: 'dashboard',
    label: 'Executive Cockpit',
    description: 'Plant KPI, priority allocation, booth & painter fleet & final parties',
    docCode: 'PK-SYS-DSH-001',
  },
  {
    id: 'gatepass',
    label: 'Inward and Outward',
    description: 'Material Inward (RGP/NRGP) & Outward (OGP) passes',
    docCode: 'PK-ADM-GTP-001',
  },
  {
    id: 'stores',
    label: 'Stores & Inward GRN',
    description: 'Stock batches, FIFO/FEFO, MRN issue & floor returns',
    docCode: 'PK-STR-GRN-001',
  },
  {
    id: 'jobcards',
    label: 'Production & QA',
    description: 'Production scheduling, floor assignments & batch logs',
    docCode: 'PK-PRD-JCR-001',
  },
  {
    id: 'painter_desk',
    label: 'Painter Floor Desk',
    description: 'Booth touch kiosk, start/finish & verification queue',
    docCode: 'PK-PRD-FLR-001',
  },
  {
    id: 'qa',
    label: 'Quality Assurance (QA Hub)',
    description: 'IQC, FPA, IPQC, OQC, PDI, 8D CAPA & MNC Audit',
    docCode: 'PK-QA-001',
  },
  {
    id: 'packing',
    label: 'Packing & Box QR',
    description: 'Carton box splitting, QR labels & traceability',
    docCode: 'PK-STR-PKG-001',
  },
  {
    id: 'billing',
    label: 'Billing & PO Rec',
    description: 'Tax invoices, delivery challans & PO reconciliation',
    docCode: 'PK-ACC-INV-001',
  },
  {
    id: 'hr_leave',
    label: 'Human Resources & Admin',
    description: 'Face attendance terminal, employee master, payroll & leaves',
    docCode: 'PK-HR-LV-01',
  },
  {
    id: 'user_management',
    label: 'Users & Access Control',
    description: 'Create @paintking.in accounts, assign plants & module permissions',
    docCode: 'PK-SYS-USR-001',
    superAdminOnly: true,
  },
];

export const ALL_STANDARD_MODULE_IDS = ERP_MODULE_CATALOG
  .filter(m => !m.superAdminOnly)
  .map(m => m.id);

export const ALL_MODULE_IDS = ERP_MODULE_CATALOG.map(m => m.id);

export const ROLE_PRESETS: Record<UserRole, { label: string; defaultTitle: string; defaultModules: string[] }> = {
  SUPER_ADMIN: {
    label: 'Super Admin (Root Access)',
    defaultTitle: 'System Super Admin & Root Controller',
    defaultModules: [...ALL_MODULE_IDS, ...ALL_QA_GATE_IDS],
  },
  DIRECTOR: {
    label: 'Director',
    defaultTitle: 'Managing / Executive Director',
    defaultModules: [...ALL_STANDARD_MODULE_IDS, ...ALL_QA_GATE_IDS],
  },
  PLANT_HEAD: {
    label: 'Plant Head',
    defaultTitle: 'Plant Head Operations',
    defaultModules: [...ALL_STANDARD_MODULE_IDS, ...ALL_QA_GATE_IDS],
  },
  STORES: {
    label: 'Stores Incharge',
    defaultTitle: 'Stores & Material Inward Incharge',
    defaultModules: ['stores', 'gatepass', 'packing', 'qa', ...STORE_QA_GATE_IDS, 'hr_leave'],
  },
  PRODUCTION: {
    label: 'Production Supervisor',
    defaultTitle: 'Senior Production Supervisor',
    defaultModules: ['jobcards', 'painter_desk', 'packing', 'qa', ...PRODUCTION_QA_GATE_IDS, 'hr_leave'],
  },
  MANAGER_QA: {
    label: 'Manager QA',
    defaultTitle: 'Head of Quality Assurance & Compliance',
    defaultModules: ['qa', ...ALL_QA_GATE_IDS, 'jobcards', 'packing', 'hr_leave'],
  },
  QA_QC: {
    label: 'QA / QC Inspector',
    defaultTitle: 'Quality Control Inspector',
    defaultModules: ['qa', ...ALL_QA_GATE_IDS, 'jobcards', 'packing', 'hr_leave'],
  },
  IQC_INSPECTOR: {
    label: 'IQC Inspector',
    defaultTitle: 'Incoming Quality Inspector',
    defaultModules: ['qa', 'qa:iqc', 'hr_leave'],
  },
  FPA_IPQC_INSPECTOR: {
    label: 'FPA / IPQC Inspector',
    defaultTitle: 'In-Process Quality Inspector',
    defaultModules: ['qa', 'qa:fpa', 'qa:ipqc', 'jobcards', 'hr_leave'],
  },
  OQC_PDI_INSPECTOR: {
    label: 'OQC / PDI Inspector',
    defaultTitle: 'Final Release Quality Inspector',
    defaultModules: ['qa', 'qa:oqc', 'qa:pdi', 'packing', 'hr_leave'],
  },
  BILLING: {
    label: 'Billing & Accounts',
    defaultTitle: 'Billing & Commercial Accounts Desk',
    defaultModules: ['billing', 'hr_leave'],
  },
  SECURITY: {
    label: 'Gate Security',
    defaultTitle: 'Main Gate Security Officer',
    defaultModules: ['gatepass', 'hr_leave'],
  },
  OPERATOR: {
    label: 'Painter / Line Operator',
    defaultTitle: 'Floor Coating Operator',
    defaultModules: ['painter_desk', 'jobcards', 'hr_leave'],
  },
  HR: {
    label: 'HR Administration',
    defaultTitle: 'Human Resources & Plant Administration',
    defaultModules: ['hr_leave'],
  },
  DEPT_INCHARGE: {
    label: 'Department Incharge',
    defaultTitle: 'Department Incharge',
    defaultModules: ['jobcards', 'painter_desk', 'hr_leave'],
  },
};

export const ROLE_DEFAULT_TABS: Record<UserRole, string> = {
  SUPER_ADMIN: 'user_management',
  DIRECTOR: 'dashboard',
  PLANT_HEAD: 'dashboard',
  STORES: 'stores',
  PRODUCTION: 'jobcards',
  QA_QC: 'qa',
  BILLING: 'billing',
  SECURITY: 'gatepass',
  IQC_INSPECTOR: 'qa',
  FPA_IPQC_INSPECTOR: 'qa',
  OQC_PDI_INSPECTOR: 'qa',
  MANAGER_QA: 'qa',
  OPERATOR: 'painter_desk',
  HR: 'hr_leave',
  DEPT_INCHARGE: 'hr_leave',
};

export function normalizePortalEmail(rawInput: string): string {
  const cleaned = rawInput.trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('@')) return cleaned;
  return `${cleaned}@paintking.in`;
}

export function getAllowedSubKeys(
  user: { role: UserRole; allowedModules?: string[] },
  moduleId: string
): string[] {
  const catalog = MODULE_SUB_OPTIONS[moduleId];
  if (!catalog) return [];

  if (user.role === 'SUPER_ADMIN') {
    return catalog.map(o => o.subTabKey);
  }

  const rawModules =
    Array.isArray(user.allowedModules) && user.allowedModules.length > 0
      ? user.allowedModules
      : ROLE_PRESETS[user.role]?.defaultModules || [];
  const modules = Array.from(
    new Set(rawModules.map(m => (m === 'stores:stock_issues' ? 'stores:stock_ledger' : m)))
  );

  const moduleSubIdSet = new Set(catalog.map(o => o.id));
  const explicitIds = modules.filter(m => moduleSubIdSet.has(m));
  if (explicitIds.length > 0) {
    return catalog.filter(o => explicitIds.includes(o.id)).map(o => o.subTabKey);
  }

  if (!modules.includes(moduleId)) {
    return [];
  }

  // Legacy fallback: parent module granted without granular '<moduleId>:*' tokens
  const defaultIds = getDefaultSubIdsForRole(user.role, moduleId);
  return catalog.filter(o => defaultIds.includes(o.id)).map(o => o.subTabKey);
}

export function canAccessModuleSubTab(
  user: { role: UserRole; allowedModules?: string[] },
  moduleId: string,
  subTabKey: string
): boolean {
  const catalog = MODULE_SUB_OPTIONS[moduleId];
  if (!catalog) return true;
  if (user.role === 'SUPER_ADMIN') return true;

  const allowedKeys = getAllowedSubKeys(user, moduleId);
  if (allowedKeys.includes(subTabKey)) return true;

  return catalog.some(
    opt => allowedKeys.includes(opt.subTabKey) && opt.aliasSubTabs?.includes(subTabKey)
  );
}

export function getAllowedQaGates(user: { role: UserRole; allowedModules?: string[] }): QaGateKey[] {
  return getAllowedSubKeys(user, 'qa') as QaGateKey[];
}

export function canAccessQaGate(
  user: { role: UserRole; allowedModules?: string[] },
  gate: QaGateKey
): boolean {
  return canAccessModuleSubTab(user, 'qa', gate);
}

export function isTerminalOnlyKioskUser(
  user?: { role: UserRole; allowedModules?: string[] } | null
): boolean {
  if (!user || user.role === 'SUPER_ADMIN') return false;
  if (!Array.isArray(user.allowedModules) || user.allowedModules.length === 0) return false;
  const cleaned = user.allowedModules.map(m => m.trim()).filter(Boolean);
  const hasTerminalSub = cleaned.includes('hr_leave:terminal');
  if (!hasTerminalSub) return false;
  return cleaned.every(m => m === 'hr_leave:terminal' || m === 'hr_leave');
}

export interface StaffWorkflowTask {
  id: string;
  tab: string;
  subTab: string;
  aliasSubTabs?: string[];
  label: string;
}

/**
 * Canonical factory floor workflow sequence (in exact physical operational order).
 * Non-authority staff accounts see ONLY their assigned permissions ordered strictly
 * along this single sequence in the global top workflow bar.
 */
export const STAFF_WORKFLOW_CATALOG: StaffWorkflowTask[] = [
  { id: 'dashboard:operations', tab: 'dashboard', subTab: 'OPERATIONS', aliasSubTabs: ['OPERATIONS', 'PENDING_PRIORITY', 'WORKING', 'COMPLETED'], label: 'Operations' },
  { id: 'gatepass:inward', tab: 'gatepass', subTab: 'INWARD', label: 'Inwards' },
  { id: 'qa:iqc', tab: 'qa', subTab: 'IQC', aliasSubTabs: ['IQC', 'PENDING', 'COMPLETED', 'UNIVERSAL_IQC'], label: 'Inward (IQC)' },
  { id: 'stores:inward_grn', tab: 'stores', subTab: 'PENDING', aliasSubTabs: ['PENDING', 'GRN_REGISTER'], label: 'Inward (GRN)' },
  { id: 'stores:stock_ledger', tab: 'stores', subTab: 'TRACKER', aliasSubTabs: ['TRACKER', 'STOCK_EXHAUSTED', 'JC_REQUESTS', 'ISSUE_SLIPS', 'ISSUES', 'REQUISITIONS', 'ISSUED_SLIPS'], label: 'Stock Ledger' },
  { id: 'jobcards:priority_queue', tab: 'jobcards', subTab: 'PRIORITY_QUEUE', aliasSubTabs: ['PRIORITY_QUEUE', 'ALL', 'PAINTERS', 'REWORK'], label: 'Master Job Cards' },
  { id: 'jobcards:requisitions', tab: 'jobcards', subTab: 'REQUISITIONS', label: 'Store Demands' },
  { id: 'qa:fpa', tab: 'qa', subTab: 'FPA', label: 'Golden (FPA)' },
  { id: 'qa:ipqc', tab: 'qa', subTab: 'IPQC', label: 'In-Process (IPQC)' },
  { id: 'painter_desk', tab: 'painter_desk', subTab: 'PENDING', aliasSubTabs: ['PENDING', 'COMPLETED'], label: 'Painter Desk' },
  { id: 'qa:oqc', tab: 'qa', subTab: 'OQC', aliasSubTabs: ['OQC', 'UNIVERSAL_QA'], label: 'Outward (OQC)' },
  { id: 'packing:oqc_queue', tab: 'packing', subTab: 'oqc_queue', label: 'Packing Queue' },
  { id: 'packing:fg_labels', tab: 'packing', subTab: 'fg_labels', aliasSubTabs: ['fg_labels', 'PACKING_SLIPS', 'TRACEABILITY', 'PALLET'], label: 'FG Stock & QR' },
  { id: 'qa:pdi', tab: 'qa', subTab: 'PDI', aliasSubTabs: ['PDI', 'UNIVERSAL_QA'], label: 'Dispatch (PDI)' },
  { id: 'stores:fg_dispatch', tab: 'stores', subTab: 'FG_DISPATCH', label: 'FG Dispatch' },
  { id: 'gatepass:outward', tab: 'gatepass', subTab: 'OUTWARD', label: 'Outwards' },
  { id: 'dashboard:booth_fleet', tab: 'dashboard', subTab: 'BOOTH_FLEET', label: 'Booth & Painter Fleet' },
  { id: 'dashboard:final_parties', tab: 'dashboard', subTab: 'FINAL_PARTIES', aliasSubTabs: ['FINAL_PARTIES', 'MASTER_DIRECTORY'], label: 'Final Parties' },
  { id: 'billing', tab: 'billing', subTab: 'LIST', aliasSubTabs: ['LIST', 'TAX_INVOICE', 'DELIVERY_CHALLAN', 'PDI_CLEARED', 'PO_RECON'], label: 'Billing & PO' },
  { id: 'hr_leave:register', tab: 'hr_leave', subTab: 'REGISTER', aliasSubTabs: ['REGISTER', 'ROSTER'], label: 'Attendance' },
  { id: 'hr_leave:directory', tab: 'hr_leave', subTab: 'DIRECTORY', label: 'Employees' },
  { id: 'hr_leave:leave', tab: 'hr_leave', subTab: 'LEAVE', aliasSubTabs: ['LEAVE', 'LEAVE_APP'], label: 'Leaves' },
  { id: 'hr_leave:payroll', tab: 'hr_leave', subTab: 'PAYROLL', label: 'Payroll' },
  { id: 'hr_leave:shifts', tab: 'hr_leave', subTab: 'SHIFTS', label: 'Holidays' },
  { id: 'hr_leave:terminal', tab: 'hr_leave', subTab: 'TERMINAL', label: 'Face Kiosk' },
  { id: 'hr_leave:lab', tab: 'hr_leave', subTab: 'LAB', label: 'Face Lab' },
];

export function isStaffWorkflowMode(
  user?: { role: UserRole; allowedModules?: string[] } | null
): boolean {
  if (!user) return false;
  if (isHigherAuthorityRole(user.role)) return false;
  if (isTerminalOnlyKioskUser(user)) return false;
  return true;
}

export function getOrderedWorkflowTasksForUser(user: UserProfile): StaffWorkflowTask[] {
  return STAFF_WORKFLOW_CATALOG.filter(task => {
    if (!canAccessPortalTab(user, task.tab)) return false;
    if (task.tab in MODULE_SUB_OPTIONS) {
      return canAccessModuleSubTab(user, task.tab, task.subTab);
    }
    return true;
  });
}

export function findActiveWorkflowTask(
  tasks: StaffWorkflowTask[],
  activeTab: string,
  activeSubTab: string | null
): StaffWorkflowTask | undefined {
  if (activeSubTab) {
    const exact = tasks.find(
      t =>
        t.tab === activeTab &&
        (t.subTab === activeSubTab || t.aliasSubTabs?.includes(activeSubTab))
    );
    if (exact) return exact;
  }
  return tasks.find(t => t.tab === activeTab) || tasks[0];
}

export function canAccessPortalTab(user: UserProfile, tab: string): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (tab === 'user_management' || tab === 'calibration') return false;

  const subPrefix = `${tab}:`;
  if (Array.isArray(user.allowedModules) && user.allowedModules.length > 0) {
    return (
      user.allowedModules.includes(tab) ||
      user.allowedModules.some(m => m.startsWith(subPrefix))
    );
  }

  const preset = ROLE_PRESETS[user.role];
  return preset
    ? preset.defaultModules.includes(tab) || preset.defaultModules.some(m => m.startsWith(subPrefix))
    : false;
}

export function getDefaultTabForUser(user: UserProfile): string {
  if (isStaffWorkflowMode(user)) {
    const firstWorkflow = getOrderedWorkflowTasksForUser(user)[0];
    if (firstWorkflow) return firstWorkflow.tab;
  }

  const roleDefault = ROLE_DEFAULT_TABS[user.role] || 'hr_leave';
  if (canAccessPortalTab(user, roleDefault)) return roleDefault;

  if (Array.isArray(user.allowedModules)) {
    const normalized = Array.from(
      new Set(user.allowedModules.map(m => (m.includes(':') ? m.split(':')[0] : m)))
    );
    const firstAllowed = normalized.find(m => canAccessPortalTab(user, m));
    if (firstAllowed) return firstAllowed;
  }

  return 'hr_leave';
}

export function mapDbRowToPortalAccount(row: Record<string, unknown>): PortalUserAccount {
  const rawPlant = String(row.plant || 'Haridwar');
  const plant: PlantLocation | 'ALL' =
    rawPlant === 'ALL' || rawPlant === 'Haridwar' || rawPlant === 'Vasai' || rawPlant === 'Vapi' || rawPlant === 'Mumbai'
      ? rawPlant
      : 'Haridwar';

  const rawRole = String(row.role || 'OPERATOR') as UserRole;
  const role: UserRole = rawRole in ROLE_PRESETS ? rawRole : 'OPERATOR';

  const modules = Array.isArray(row.allowed_modules)
    ? Array.from(new Set(row.allowed_modules.map(m => (String(m) === 'stores:stock_issues' ? 'stores:stock_ledger' : String(m)))))
    : ROLE_PRESETS[role].defaultModules;

  return {
    id: String(row.id || ''),
    email: String(row.email || ''),
    fullName: String(row.full_name || 'PaintKing Staff'),
    role,
    roleTitle: String(row.role_title || ROLE_PRESETS[role].defaultTitle),
    plant,
    allowedModules: modules,
    isActive: row.is_active !== false,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function mapAccountToUserProfile(account: PortalUserAccount): UserProfile {
  const effectivePlant: PlantLocation = account.plant === 'ALL' ? 'Haridwar' : account.plant;
  const initials = encodeURIComponent(account.fullName || 'PK');
  return {
    id: account.id,
    name: account.fullName,
    email: account.email,
    role: account.role,
    roleTitle: account.roleTitle,
    plant: effectivePlant,
    assignedPlant: account.plant,
    allowedModules: account.allowedModules,
    isActive: account.isActive,
    avatar:
      account.avatarUrl ||
      `https://ui-avatars.com/api/?name=${initials}&background=faf3e0&color=8a6521&bold=true`,
  };
}

/**
 * Strict Plant Isolation Guard
 * When activePlant is 'ALL' (Super Admin / Director), all records match.
 * Otherwise, records must belong to the active plant.
 */
export function matchesPlant(itemPlant: string | undefined | null, activePlant: string | undefined | null): boolean {
  if (!activePlant || activePlant === 'ALL') return true;
  if (!itemPlant) return false;
  const itemNorm = itemPlant.trim().toLowerCase();
  const activeNorm = activePlant.trim().toLowerCase();
  return itemNorm === activeNorm || itemNorm.startsWith(activeNorm) || itemNorm.includes(activeNorm);
}

/**
 * Canonical ERP Material Ownership Label:
 * Strictly displays 'Customer' or 'Vendor' across all UI, filters, modals, and PDFs.
 */
export function formatMaterialOwnership(category?: string | null): 'Customer' | 'Vendor' {
  return category === 'Internal Company' ||
    category === 'COMPANY_CONSUMABLE' ||
    category === 'Vendor'
    ? 'Vendor'
    : 'Customer';
}

export const PORTAL_UNIT_OPTIONS = [
  'Pcs',
  'Boxes',
  'Drums',
  'Litres',
  'Kg',
  'Rolls',
  'Packets',
] as const;

export const MAX_GATE_INWARD_EDITS = 1;
export const MAX_IQC_CORRECTIONS = 1;

export interface InwardCorrectionAccess {
  allowed: boolean;
  isOneTimeGateFix: boolean;
  usedCount: number;
  maxCount: number;
  remainingCount: number;
  reasonIfLocked?: string;
}

/**
 * Strict Stage-Limited Gate Inward & IQC Correction Policy:
 * - Gate Inward screen: strictly MAX 1 edit per shipment (only before IQC & GRN) across ALL roles.
 * - IQC screen: strictly MAX 1 Gate-correction pass per shipment (only before GRN).
 * - GRN / Stores staff: 0 Inward editing access.
 */
export function getInwardCorrectionAccess(
  role: UserRole,
  options: {
    stage?: 'GATE_INWARD' | 'IQC';
    iqcCompleted: boolean;
    hasGrn: boolean;
    gateCorrectionUsed?: boolean;
    gateCorrectionCount?: number;
    iqcCorrectionCount?: number;
  }
): InwardCorrectionAccess {
  const stage = options.stage || 'GATE_INWARD';
  const gateUsed = Math.max(options.gateCorrectionCount || 0, options.gateCorrectionUsed ? 1 : 0);
  const iqcUsed = options.iqcCorrectionCount || 0;

  if (options.hasGrn) {
    return {
      allowed: false,
      isOneTimeGateFix: stage === 'GATE_INWARD',
      usedCount: stage === 'GATE_INWARD' ? gateUsed : iqcUsed,
      maxCount: stage === 'GATE_INWARD' ? MAX_GATE_INWARD_EDITS : MAX_IQC_CORRECTIONS,
      remainingCount: 0,
      reasonIfLocked: 'GRN already issued — Inward & IQC details are permanently locked.'
    };
  }

  if (stage === 'IQC') {
    const canActIqc =
      role === 'IQC_INSPECTOR' ||
      role === 'QA_QC' ||
      role === 'MANAGER_QA' ||
      role === 'PLANT_HEAD' ||
      role === 'DIRECTOR' ||
      role === 'SUPER_ADMIN';
    if (!canActIqc) {
      return {
        allowed: false,
        isOneTimeGateFix: false,
        usedCount: iqcUsed,
        maxCount: MAX_IQC_CORRECTIONS,
        remainingCount: 0,
        reasonIfLocked: 'Only IQC / QA Inspector can correct Gate data during IQC.'
      };
    }
    if (iqcUsed >= MAX_IQC_CORRECTIONS) {
      return {
        allowed: false,
        isOneTimeGateFix: false,
        usedCount: iqcUsed,
        maxCount: MAX_IQC_CORRECTIONS,
        remainingCount: 0,
        reasonIfLocked: `IQC correction limit reached (${iqcUsed}/${MAX_IQC_CORRECTIONS} used). No further Gate data changes allowed.`
      };
    }
    return {
      allowed: true,
      isOneTimeGateFix: false,
      usedCount: iqcUsed,
      maxCount: MAX_IQC_CORRECTIONS,
      remainingCount: MAX_IQC_CORRECTIONS - iqcUsed
    };
  }

  if (options.iqcCompleted) {
    return {
      allowed: false,
      isOneTimeGateFix: true,
      usedCount: gateUsed,
      maxCount: MAX_GATE_INWARD_EDITS,
      remainingCount: 0,
      reasonIfLocked: 'IQC completed — Gate Inward edit is locked.'
    };
  }

  const canActGate =
    role === 'SECURITY' ||
    role === 'PLANT_HEAD' ||
    role === 'DIRECTOR' ||
    role === 'SUPER_ADMIN';
  if (!canActGate) {
    return {
      allowed: false,
      isOneTimeGateFix: true,
      usedCount: gateUsed,
      maxCount: MAX_GATE_INWARD_EDITS,
      remainingCount: 0,
      reasonIfLocked: 'Gate Inward edits are restricted to Gate Security (1-time before IQC) or IQC Inspector in QA Hub.'
    };
  }

  if (gateUsed >= MAX_GATE_INWARD_EDITS) {
    return {
      allowed: false,
      isOneTimeGateFix: true,
      usedCount: gateUsed,
      maxCount: MAX_GATE_INWARD_EDITS,
      remainingCount: 0,
      reasonIfLocked: `Gate Inward edit limit reached (${gateUsed}/${MAX_GATE_INWARD_EDITS} used). Report immediately to IQC Inspector for any further fix.`
    };
  }

  return {
    allowed: true,
    isOneTimeGateFix: true,
    usedCount: gateUsed,
    maxCount: MAX_GATE_INWARD_EDITS,
    remainingCount: MAX_GATE_INWARD_EDITS - gateUsed
  };
}

export function formatAuditTimestamp(date: Date = new Date()): string {
  const datePart = date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timePart = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
  return `${datePart}, ${timePart}`;
}

export function createOriginalInwardSnapshot(inward: MaterialInwardRecord): InwardOriginalSnapshot {
  const fallbackItems: InwardMaterialLineItem[] =
    inward.items && inward.items.length > 0
      ? inward.items.map(it => ({ ...it }))
      : [
          {
            id: '1',
            itemCode: '',
            materialName: inward.descriptionOfMaterial || 'Raw Material',
            quantity: Number(inward.totalQuantity || inward.quantity || 0),
            unit: (inward.unit && inward.unit !== 'Mixed' ? inward.unit : 'Pcs') as InwardMaterialLineItem['unit']
          }
        ];

  return {
    capturedAt: inward.receivingDate || inward.date || new Date().toISOString(),
    capturedBy: inward.securitySignature || inward.receivedBy || 'Gate Security',
    partyName: inward.partyName,
    materialCategory: inward.materialCategory,
    challanNo: inward.challanNo,
    challanDate: inward.challanDate,
    receivingDate: inward.receivingDate,
    vehicleNo: inward.vehicleNo,
    transporter: inward.transporter,
    totalBoxes: inward.totalBoxes,
    totalQuantity: Number(inward.totalQuantity || inward.quantity || 0),
    unit: inward.unit,
    items: fallbackItems
  };
}

export function buildInwardFieldDiffs(
  prev: MaterialInwardRecord,
  next: {
    partyName: string;
    materialCategory: 'Party Material' | 'Internal Company';
    challanNo: string;
    challanDate?: string;
    receivingDate?: string;
    vehicleNo: string;
    transporter?: string;
    totalBoxes?: string;
    items: InwardMaterialLineItem[];
  }
): InwardFieldDiff[] {
  const diffs: InwardFieldDiff[] = [];
  const pushDiff = (field: string, fromVal?: string | number, toVal?: string | number) => {
    const f = String(fromVal ?? '').trim() || '-';
    const t = String(toVal ?? '').trim() || '-';
    if (f !== t) diffs.push({ field, from: f, to: t });
  };

  pushDiff('Ownership', formatMaterialOwnership(prev.materialCategory), formatMaterialOwnership(next.materialCategory));
  pushDiff('Customer / Vendor', prev.partyName, next.partyName);
  pushDiff('Challan / Invoice No', prev.challanNo, next.challanNo);
  pushDiff('Challan Date', prev.challanDate, next.challanDate);
  pushDiff('Receiving Date', prev.receivingDate, next.receivingDate);
  pushDiff('Vehicle No', prev.vehicleNo, next.vehicleNo);
  pushDiff('Transporter', prev.transporter, next.transporter);
  pushDiff('Total Boxes', prev.totalBoxes, next.totalBoxes);

  const prevItems: InwardMaterialLineItem[] =
    prev.items && prev.items.length > 0
      ? prev.items
      : [
          {
            id: '1',
            itemCode: '',
            materialName: prev.descriptionOfMaterial || 'Raw Material',
            quantity: Number(prev.totalQuantity || prev.quantity || 0),
            unit: (prev.unit && prev.unit !== 'Mixed' ? prev.unit : 'Pcs') as InwardMaterialLineItem['unit']
          }
        ];

  const usedPrevIds = new Set<string>();
  next.items.forEach((nItem, idx) => {
    const matchedPrev =
      prevItems.find(p => p.id && nItem.id && p.id === nItem.id && !usedPrevIds.has(p.id)) ||
      (prevItems[idx] && !usedPrevIds.has(prevItems[idx].id || String(idx)) ? prevItems[idx] : undefined);

    if (!matchedPrev) {
      diffs.push({
        field: `Added Item #${idx + 1}`,
        from: 'None',
        to: `${nItem.materialName} (${nItem.quantity} ${nItem.unit})`
      });
      return;
    }

    usedPrevIds.add(matchedPrev.id || String(idx));
    const labelPrefix = next.items.length > 1 ? `Item #${idx + 1} ` : '';
    pushDiff(`${labelPrefix}Material Name`, matchedPrev.materialName, nItem.materialName);
    pushDiff(`${labelPrefix}Item / Part Code`, matchedPrev.itemCode, nItem.itemCode);
    pushDiff(`${labelPrefix}Challan Qty`, Number(matchedPrev.quantity || 0), Number(nItem.quantity || 0));
    pushDiff(`${labelPrefix}Unit (UOM)`, matchedPrev.unit, nItem.unit);
    pushDiff(`${labelPrefix}Batch / Lot No`, matchedPrev.batchNo, nItem.batchNo);
  });

  prevItems.forEach((pItem, idx) => {
    const key = pItem.id || String(idx);
    if (!usedPrevIds.has(key) && !next.items.some(n => n.id && pItem.id && n.id === pItem.id)) {
      diffs.push({
        field: `Removed Item`,
        from: `${pItem.materialName} (${pItem.quantity} ${pItem.unit})`,
        to: 'Removed'
      });
    }
  });

  return diffs;
}

export const HIGHER_AUTHORITY_ROLES: ReadonlyArray<UserRole> = [
  'SUPER_ADMIN',
  'DIRECTOR',
  'PLANT_HEAD',
];

export function isHigherAuthorityRole(role?: UserRole | null): boolean {
  return Boolean(role && HIGHER_AUTHORITY_ROLES.includes(role));
}

const LEGACY_PLACEHOLDER_SIGNERS = new Set([
  'sanjay rawat (production manager)',
  'sanjay rawat',
  'manoj tiwari (iqc inspector)',
  'manoj tiwari (stores)',
  'manoj tiwari (store dept)',
  'manoj tiwari (store incharge)',
  'manoj tiwari (quality engineer)',
  'manoj tiwari stores',
  'manoj tiwari',
  'vikram patel (production incharge)',
  'vikram patel (production manager)',
  'vikram patel (line supervisor)',
  'vikram patel',
  'rajesh nair (head qa & compliance)',
  'rajesh nair (head qa)',
  'rajesh nair',
  'amit verma (qa lead)',
  'amit verma',
  'satish sharma (plant head)',
  'satish sharma',
  'deepak joshi',
  'ram singh (gate security)',
  'ram singh security',
  'ram singh',
  'ramesh kumar (line 1 supervisor)',
  'ramesh kumar (p1)',
  'ramesh kumar',
  'ramesh sharma',
  'suresh verma (p2)',
  'vikram singh (pu spray tech)',
]);

/**
 * Resolves a real recorded operator/approver name, stripping legacy demo placeholders
 * so reports and sign-off cards always display the logged-in user who performed the work.
 */
export function resolveSignerName(
  recordedName?: string | null,
  fallbackName?: string | null,
  emptyLabel: string = '-'
): string {
  const cleanRecorded = (recordedName || '').trim();
  if (cleanRecorded && !LEGACY_PLACEHOLDER_SIGNERS.has(cleanRecorded.toLowerCase())) {
    return cleanRecorded;
  }
  const cleanFallback = (fallbackName || '').trim();
  if (cleanFallback && !LEGACY_PLACEHOLDER_SIGNERS.has(cleanFallback.toLowerCase())) {
    return cleanFallback;
  }
  return emptyLabel;
}

/**
 * Strips any trailing or inline painter badge/code in parentheses
 * (e.g. "Shiva (04)" -> "Shiva", "Ramesh Kumar (P1)" -> "Ramesh Kumar")
 * while keeping the person's full clean name intact.
 */
export function stripPainterBadge(name?: string | null, fallback: string = '-'): string {
  const clean = (name || '').trim();
  if (!clean) return fallback;
  const stripped = clean.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return stripped || clean;
}

/**
 * Formats a list of person names using first name only, appending surname
 * ("First Surname" or full name on exact clash) when 2+ people share a first name.
 */
export function buildCompactDisplayNameMap(
  items: ReadonlyArray<{ id: string; name?: string | null }>
): Map<string, string> {
  const cleaned = items.map(item => {
    const full = stripPainterBadge(item.name, (item.name || '').trim());
    const parts = full.split(/\s+/).filter(Boolean);
    const first = parts[0] || '';
    const last = parts.length > 1 ? parts[parts.length - 1] : '';
    const firstSurname = last ? `${first} ${last}` : first;
    return {
      id: item.id,
      full,
      first,
      firstKey: first.toLowerCase(),
      firstSurname,
      fsKey: firstSurname.toLowerCase()
    };
  });

  const firstCounts = new Map<string, number>();
  const fsCounts = new Map<string, number>();
  cleaned.forEach(entry => {
    if (entry.firstKey) firstCounts.set(entry.firstKey, (firstCounts.get(entry.firstKey) || 0) + 1);
    if (entry.fsKey) fsCounts.set(entry.fsKey, (fsCounts.get(entry.fsKey) || 0) + 1);
  });

  const result = new Map<string, string>();
  cleaned.forEach(entry => {
    if ((firstCounts.get(entry.firstKey) || 0) <= 1) {
      result.set(entry.id, entry.first || entry.full);
    } else if ((fsCounts.get(entry.fsKey) || 0) <= 1) {
      result.set(entry.id, entry.firstSurname || entry.full);
    } else {
      result.set(entry.id, entry.full);
    }
  });
  return result;
}

let cachedCompactCacheKey = '';
let cachedPainterNameMap = new Map<string, string>();
let cachedHelperNameMap = new Map<string, string>();

function getProductionCompactMaps(): { painterMap: Map<string, string>; helperMap: Map<string, string> } {
  if (typeof localStorage === 'undefined') {
    return { painterMap: new Map(), helperMap: new Map() };
  }
  let rawHr = '';
  let rawPtrs = '';
  try {
    rawHr = localStorage.getItem('pk_hr_employees') || '';
    rawPtrs = localStorage.getItem('pk_painters') || '';
  } catch {
    return { painterMap: new Map(), helperMap: new Map() };
  }
  const cacheKey = `${rawHr}__${rawPtrs}`;
  if (cacheKey === cachedCompactCacheKey) {
    return { painterMap: cachedPainterNameMap, helperMap: cachedHelperNameMap };
  }

  const painterPool = new Map<string, string>();
  const helperPool = new Map<string, string>();

  try {
    if (rawHr) {
      const emps = JSON.parse(rawHr) as Array<{ name?: string; designation?: string; status?: string }>;
      if (Array.isArray(emps)) {
        emps.forEach(emp => {
          if (!emp || !emp.name || emp.status === 'INACTIVE') return;
          const full = stripPainterBadge(emp.name, '');
          if (!full) return;
          const desig = (emp.designation || '').trim();
          if (/\bhelpers?\b/i.test(desig)) {
            helperPool.set(full.toLowerCase(), full);
          } else if (/\bpainters?\b/i.test(desig)) {
            painterPool.set(full.toLowerCase(), full);
          }
        });
      }
    }
    if (rawPtrs && painterPool.size === 0) {
      const ptrs = JSON.parse(rawPtrs) as Array<{ name?: string; status?: string }>;
      if (Array.isArray(ptrs)) {
        ptrs.forEach(p => {
          if (!p || !p.name || p.status === 'Inactive') return;
          const full = stripPainterBadge(p.name, '');
          if (full) painterPool.set(full.toLowerCase(), full);
        });
      }
    }
  } catch {
    // ignore storage parse error
  }

  const toNameMap = (pool: Map<string, string>) => {
    const items = Array.from(pool.values()).map((name, idx) => ({ id: String(idx), name }));
    const shortMap = buildCompactDisplayNameMap(items);
    const byFullLower = new Map<string, string>();
    items.forEach((it, idx) => {
      byFullLower.set(it.name.toLowerCase(), shortMap.get(String(idx)) || it.name);
    });
    return byFullLower;
  };

  cachedCompactCacheKey = cacheKey;
  cachedPainterNameMap = toNameMap(painterPool);
  cachedHelperNameMap = toNameMap(helperPool);
  return { painterMap: cachedPainterNameMap, helperMap: cachedHelperNameMap };
}

function resolveCompactProductionName(
  name: string | null | undefined,
  role: 'PAINTER' | 'HELPER',
  fallback: string = '-'
): string {
  const full = stripPainterBadge(name, '');
  if (!full) return fallback;
  const { painterMap, helperMap } = getProductionCompactMaps();
  const targetMap = role === 'HELPER' ? helperMap : painterMap;
  const hit = targetMap.get(full.toLowerCase());
  if (hit) return hit;
  const parts = full.split(/\s+/).filter(Boolean);
  const first = parts[0] || full;
  if (parts.length > 1) {
    const firstLower = first.toLowerCase();
    for (const existingShort of targetMap.values()) {
      if (existingShort.split(/\s+/)[0]?.toLowerCase() === firstLower) {
        return `${first} ${parts[parts.length - 1]}`;
      }
    }
  }
  return first;
}

/**
 * Displays Painter name across Production UI using First Name only, appending Surname
 * when 2+ HR Painters share the same first name.
 */
export function formatPainterName(name?: string | null, fallback: string = '-'): string {
  return resolveCompactProductionName(name, 'PAINTER', fallback);
}

/**
 * Displays Helper name across Production UI using First Name only, appending Surname
 * when 2+ HR Helpers share the same first name.
 */
export function formatHelperName(name?: string | null, fallback: string = '-'): string {
  return resolveCompactProductionName(name, 'HELPER', fallback);
}
