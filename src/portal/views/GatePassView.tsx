import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { formatMaterialOwnership, getAllowedSubKeys, getInwardCorrectionAccess, isHigherAuthorityRole, PORTAL_UNIT_OPTIONS } from '../utils/portalAuth';
import { downloadStandardGateInwardPdf, downloadStandardGateOutwardPdf, formatUnitBreakdown, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { usePortalStore } from '../context/PortalStoreContext';
import {
  GatePassRecord,
  MaterialInwardRecord,
  MaterialOutwardRecord,
  InwardMaterialLineItem,
  CHEMICAL_TYPE_OPTIONS,
  MATERIAL_TYPE_OPTIONS,
  getMaterialTypeLabel,
  StockMaterialType,
  FinalisedVendor,
  FinalisedVendorMaterial,
  FinalisedCustomer,
  FinalisedPartyKind,
  PlantLocation,
  getLocalIsoDate
} from '../types/portalTypes';
import { 
  ArrowDownLeft, 
  ArrowUpRight, 
  Plus, 
  Truck, 
  Search, 
  CheckCircle2, 
  ChevronRight, 
  ArrowLeft, 
  Check, 
  Save, 
  Sparkles,
  AlertCircle,
  X,
  Trash2,
  ChevronDown,
  Eye,
  Download,
  Printer,
  Mail,
  Building2,
  Layers,
  Lock,
  Unlock,
  Edit
} from 'lucide-react';
import { UniversalJobModal } from '../components/UniversalJobModal';
import { PaintkingDatePicker } from '../components/PaintkingDatePicker';
import { CenteredSelectModal } from '../components/CenteredSelectModal';
import { ScrollRemainingToast } from '../components/ScrollRemainingToast';
import { UniversalEmailModal } from '../components/UniversalEmailModal';
import { RecordDetailsModal, RecordDetailAction, RecordDetailTableColumn, RecordDetailTableRow, RecordDetailFooterRow } from '../components/RecordDetailsModal';
import { UnreadRecordDot, useSeenRecords } from '../components/UnreadRecordDot';
import { PKDropdown } from '../components/PKDropdown';
import { InwardCorrectionHistoryPanel } from '../components/InwardCorrectionHistoryPanel';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from '../components/ListFilterBar';
import { composeGatePassEmailDraft, composeGateOutwardEmailDraft, EmailDispatchPayload } from '../utils/emailDispatchEngine';
import { matchesPlant } from '../utils/portalAuth';

const formatIndianVehicleNumber = (raw: string, prevValue = ''): string => {
  const isDeleting = prevValue.length > 0 && raw.length < prevValue.length;
  // If user pressed Backspace on an auto-added trailing hyphen, also drop the char right before it cleanly
  const source =
    isDeleting && prevValue.endsWith('-') && raw === prevValue.slice(0, -1)
      ? raw.slice(0, -1)
      : raw;
  const stripped = source.replace(/[^a-zA-Z0-9]/g, '');
  let accepted = '';

  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    const slot = accepted.length;
    if (slot >= 10) break;
    if (slot < 2 || (slot >= 4 && slot < 6)) {
      if (/[a-zA-Z]/.test(ch)) {
        accepted += ch.toUpperCase();
      } else {
        break;
      }
    } else {
      if (/[0-9]/.test(ch)) {
        accepted += ch;
      } else {
        break;
      }
    }
  }

  const g1 = accepted.slice(0, 2);
  const g2 = accepted.slice(2, 4);
  const g3 = accepted.slice(4, 6);
  const g4 = accepted.slice(6, 10);
  const formatted = [g1, g2, g3, g4].filter(Boolean).join('-');

  if (!isDeleting && (accepted.length === 2 || accepted.length === 4 || accepted.length === 6)) {
    return `${formatted}-`;
  }
  return formatted;
};

const INDIAN_TRANSPORTERS: Array<{ name: string; tag: string }> = [
  { name: 'Direct / Self Delivery', tag: 'Self' },
  { name: 'Customer Own Vehicle', tag: 'Customer' },
  { name: 'VRL Logistics', tag: 'Pan-India' },
  { name: 'TCI Express', tag: 'Express' },
  { name: 'TCI Freight (Transport Corporation of India)', tag: 'Pan-India' },
  { name: 'Allcargo Gati (Gati Ltd)', tag: 'Pan-India' },
  { name: 'Safexpress', tag: 'Express' },
  { name: 'Blue Dart Express', tag: 'Courier' },
  { name: 'Delhivery', tag: 'Courier' },
  { name: 'Rivigo Logistics', tag: 'Pan-India' },
  { name: 'Mahindra Logistics', tag: 'Enterprise' },
  { name: 'Om Logistics', tag: 'Pan-India' },
  { name: 'DTDC Express', tag: 'Courier' },
  { name: 'Trackon Courier', tag: 'Courier' },
  { name: 'Associated Road Carriers (ARC)', tag: 'Pan-India' },
  { name: 'Jaipur Golden Transport Co.', tag: 'Pan-India' },
  { name: 'Patel Integrated Logistics', tag: 'Pan-India' },
  { name: 'Nitco Roadways', tag: 'Pan-India' },
  { name: 'Shree Maruti Courier', tag: 'Courier' },
  { name: 'Navata Road Transport', tag: 'South' },
  { name: 'KPN Parcel Service', tag: 'South' },
  { name: 'ABT Parcel Service', tag: 'South' },
  { name: 'SRS Parcel & Logistics', tag: 'South' },
  { name: 'ARC Parcel Service', tag: 'Parcel' },
  { name: 'Inland World Logistics', tag: 'Pan-India' },
  { name: 'Premier Road Carriers (PRC)', tag: 'Pan-India' },
  { name: 'North Eastern Carrying Corporation (NECC)', tag: 'Pan-India' },
  { name: 'Western Carriers (India)', tag: 'Pan-India' },
  { name: 'Agarwal Packers & Movers', tag: 'Pan-India' },
  { name: 'BlackBuck Logistics', tag: 'Freight' },
  { name: 'Porter Enterprise', tag: 'Intracity' },
  { name: 'CONCOR (Container Corporation of India)', tag: 'Rail/ICD' },
  { name: 'DHL Express India', tag: 'Global' },
  { name: 'FedEx India', tag: 'Global' },
  { name: 'Ecom Express', tag: 'Express' },
  { name: 'Xpressbees', tag: 'Express' },
  { name: 'Shadowfax', tag: 'Express' },
  { name: 'Deccan Cargo & Express Logistics', tag: 'West/South' },
  { name: 'Baroda Roadways', tag: 'West' },
  { name: 'Bombay Goods Carriers', tag: 'West' },
  { name: 'Mahalaxmi Transport', tag: 'West' },
  { name: 'Gujarat Freight Co. (GFC Roadways)', tag: 'West' },
  { name: 'Hindustan Cargo & Transport', tag: 'Pan-India' },
  { name: 'Eastern Roadways', tag: 'East' },
  { name: 'Shatabdi Roadways', tag: 'North/West' },
  { name: 'Kallada Cargo & Parcel', tag: 'South' },
  { name: 'Shree Anjani Courier', tag: 'Courier' },
  { name: 'Shree Tirupati Courier', tag: 'Courier' },
  { name: 'The Professional Couriers', tag: 'Courier' },
  { name: 'Maruti Nandan Logistics', tag: 'West/North' },
  { name: 'Kalpana Cargo Movers', tag: 'Pan-India' },
  { name: 'Pushpak Express', tag: 'Courier' },
  { name: 'India Post Speed Post / Parcel', tag: 'Govt' }
];

const naIfEmpty = (val?: string | null): string => {
  const trimmed = (val ?? '').trim();
  return trimmed ? trimmed : 'N/A';
};

const getCatalogMaterialKey = (m: FinalisedVendorMaterial, idx: number): string =>
  `${m.id || 'mat'}::${m.materialName.trim()}::${m.itemCode?.trim() || ''}::${idx}`;

const toCatalogSuggestOptions = (
  materials: FinalisedVendorMaterial[],
  fallbackSublabel?: string
): SmartSuggestOption[] =>
  materials.map((m, idx) => ({
    value: getCatalogMaterialKey(m, idx),
    label: m.materialName,
    sublabel: m.itemCode ? `Code: ${m.itemCode}` : fallbackSublabel,
    badge: m.defaultUnit
  }));

const resolveCatalogMaterialSelection = (
  materials: FinalisedVendorMaterial[],
  opt: SmartSuggestOption
): FinalisedVendorMaterial | undefined =>
  materials.find((m, idx) => getCatalogMaterialKey(m, idx) === opt.value) ||
  materials.find(m => m.materialName === opt.label);

interface SmartSuggestOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface SmartSuggestInputProps {
  value: string;
  onChange: (val: string) => void;
  onSelectOption: (opt: SmartSuggestOption) => void;
  options: SmartSuggestOption[];
  placeholder?: string;
  required?: boolean;
  className?: string;
  emptyHint?: string;
}

const SmartSuggestInput: React.FC<SmartSuggestInputProps> = ({
  value,
  onChange,
  onSelectOption,
  options,
  placeholder,
  required,
  className = '',
  emptyHint
}) => {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuStyle, setMenuStyle] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const query = value.trim().toLowerCase();

  const filtered = query
    ? options.filter(
        o =>
          o.label.toLowerCase().includes(query) ||
          (o.sublabel && o.sublabel.toLowerCase().includes(query))
      )
    : options.slice(0, 60);

  const showDropdown = open && (filtered.length > 0 || (Boolean(emptyHint) && query.length > 0));

  useEffect(() => {
    if (!showDropdown) return;

    const updatePosition = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 12;
      const gap = 6;
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, Math.min(224, (openAbove ? spaceAbove : spaceBelow) - gap));
      setMenuStyle({
        left: rect.left,
        width: rect.width,
        maxHeight,
        ...(openAbove
          ? { bottom: window.innerHeight - rect.top + gap }
          : { top: rect.bottom + gap })
      });
    };

    const handleOutsidePointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !inputRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('pointerdown', handleOutsidePointer, true);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('pointerdown', handleOutsidePointer, true);
    };
  }, [showDropdown, value, filtered.length]);

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        required={required}
        value={value}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
        }}
        onBlur={e => {
          const next = e.relatedTarget as Node | null;
          if (next && menuRef.current?.contains(next)) return;
          setTimeout(() => {
            if (document.activeElement !== inputRef.current) {
              setOpen(false);
            }
          }, 160);
        }}
        onChange={e => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={className}
      />
      {showDropdown &&
        menuStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: `${menuStyle.left}px`,
              width: `${menuStyle.width}px`,
              ...(menuStyle.top !== undefined ? { top: `${menuStyle.top}px` } : {}),
              ...(menuStyle.bottom !== undefined ? { bottom: `${menuStyle.bottom}px` } : {}),
              maxHeight: `${menuStyle.maxHeight}px`
            }}
            className={`z-[9999] bg-white rounded-[16px] border border-[#f4e5be] shadow-2xl overflow-y-auto divide-y divide-[#f2f2f3] ${
              filtered.length === 0 ? 'pointer-events-none' : ''
            }`}
          >
            {filtered.length > 0 ? (
              filtered.map((opt, idx) => (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => {
                    onSelectOption(opt);
                    setOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-[#faf7ed] transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#17191c] truncate">{opt.label}</div>
                    {opt.sublabel && (
                      <div className="text-[10.5px] text-[#777b86] font-mono truncate">{opt.sublabel}</div>
                    )}
                  </div>
                  {opt.badge && (
                    <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                      {opt.badge}
                    </span>
                  )}
                </button>
              ))
            ) : emptyHint ? (
              <div className="px-3.5 py-2.5 text-[11px] text-[#777b86]">{emptyHint}</div>
            ) : null}
          </div>,
          document.body
        )}
    </div>
  );
};

export const GatePassView: React.FC = () => {
  const { 
    gatePasses, 
    createGatePass,
    updateGatePassStatus, 
    materialInwardLogs, 
    materialOutwardLogs, 
    addMaterialInwardRecord, 
    addMaterialOutwardRecord,
    finalisedVendors,
    finalisedCustomers,
    learnedParties,
    addFinalisedVendor,
    updateFinalisedVendor,
    deleteFinalisedVendor,
    addFinalisedCustomer,
    updateFinalisedCustomer,
    deleteFinalisedCustomer,
    billingInvoices,
    packingSlips,
    qualityReleases,
    correctMaterialInward,
    recordInvoicePayment,
    markInvoiceDispatched,
    activePlant,
    canSwitchPlant,
    currentUser,
    activeSubTab,
    setActiveSubTab,
    openSuperAdminDeleteConfirm
  } = usePortalStore();

  type GateTabKey = 'INWARD' | 'OUTWARD' | 'GATE_PASS' | 'MASTER_DIRECTORY';
  const allowedGateTabs = useMemo(
    () => getAllowedSubKeys(currentUser, 'gatepass') as GateTabKey[],
    [currentUser]
  );
  const firstAllowedGateTab: GateTabKey = allowedGateTabs[0] || 'INWARD';

  const [activeTab, setActiveTab] = useState<GateTabKey>(() => {
    const initialAllowed = getAllowedSubKeys(currentUser, 'gatepass') as GateTabKey[];
    const fallback = initialAllowed[0] || 'INWARD';
    if (
      (activeSubTab === 'INWARD' ||
        activeSubTab === 'OUTWARD' ||
        activeSubTab === 'GATE_PASS' ||
        activeSubTab === 'MASTER_DIRECTORY') &&
      initialAllowed.includes(activeSubTab)
    ) {
      return activeSubTab;
    }
    return fallback;
  });

  useEffect(() => {
    if (
      (activeSubTab === 'INWARD' ||
        activeSubTab === 'OUTWARD' ||
        activeSubTab === 'GATE_PASS' ||
        activeSubTab === 'MASTER_DIRECTORY') &&
      allowedGateTabs.includes(activeSubTab)
    ) {
      setActiveTab(activeSubTab);
    } else if (allowedGateTabs.length > 0 && !allowedGateTabs.includes(activeTab)) {
      setActiveTab(firstAllowedGateTab);
    }
  }, [activeSubTab, allowedGateTabs, firstAllowedGateTab, activeTab]);
  const [showInwardModal, setShowInwardModal] = useState<boolean>(false);
  const [showOutwardModal, setShowOutwardModal] = useState<boolean>(false);
  const [showUniversalModal, setShowUniversalModal] = useState<boolean>(false);
  const [finalPartiesTab, setFinalPartiesTab] = useState<'CUSTOMER' | 'VENDOR'>('CUSTOMER');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filtersByTab, setFiltersByTab] = useState<
    Record<'INWARD' | 'OUTWARD' | 'GATE_PASS' | 'MASTER_DIRECTORY', ListFilterState>
  >({
    INWARD: { ...DEFAULT_LIST_FILTERS },
    OUTWARD: { ...DEFAULT_LIST_FILTERS },
    GATE_PASS: { ...DEFAULT_LIST_FILTERS },
    MASTER_DIRECTORY: { ...DEFAULT_LIST_FILTERS }
  });
  const activeFilters = filtersByTab[activeTab];
  const activeFilterCount = countActiveFilters(activeFilters);
  const setActiveFilters = (next: ListFilterState) => {
    setFiltersByTab(prev => ({ ...prev, [activeTab]: next }));
  };
  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setActiveFilters({ ...DEFAULT_LIST_FILTERS });
  };
  const [submittedToast, setSubmittedToast] = useState<string | null>(null);

  // Selected Inward, Outward & Directory Records for "View Details" Popups
  const [selectedInward, setSelectedInward] = useState<MaterialInwardRecord | null>(null);
  const [selectedOutward, setSelectedOutward] = useState<MaterialOutwardRecord | null>(null);
  const [selectedDirectoryEntry, setSelectedDirectoryEntry] = useState<{
    kind: FinalisedPartyKind;
    id: string;
    name: string;
    plant?: PlantLocation | 'ALL';
    contactPerson?: string;
    phone?: string;
    gstNo?: string;
    materials: FinalisedVendorMaterial[];
    updatedAt?: string;
  } | null>(null);
  const [editInwardOpen, setEditInwardOpen] = useState<boolean>(false);
  const [editInwardDraft, setEditInwardDraft] = useState<{
    partyName: string;
    materialCategory: 'Party Material' | 'Internal Company';
    challanNo: string;
    challanDate: string;
    receivingDate: string;
    vehicleNo: string;
    transporter: string;
    totalBoxes: string;
    remarks: string;
    items: InwardMaterialLineItem[];
    reason: string;
  } | null>(null);
  const [editInwardFeedback, setEditInwardFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Per-user Unread Dot state across Inwards, Outwards & Vehicle Gate Passes
  const { isUnread: isGateRecordUnread, markSeen: markGateRecordSeen } = useSeenRecords('gatepass', currentUser);

  const openInwardDetails = (item: MaterialInwardRecord) => {
    markGateRecordSeen(`INW:${item.srNo}`);
    setSelectedInward(item);
    setEditInwardOpen(false);
    setEditInwardDraft(null);
    setEditInwardFeedback(null);
  };

  const openOutwardDetails = (item: MaterialOutwardRecord) => {
    markGateRecordSeen(`OUT:${item.gatePassNo || item.srNo}`);
    setSelectedOutward(item);
  };

  // Payment Verification Modal State (For New Clients requiring advance payment before dispatch)
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<any | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState<string>('');
  const [paymentModeInput, setPaymentModeInput] = useState<string>('NEFT / RTGS Online Transfer');

  // Pending Invoices waiting for Outward Dispatch (strictly plant-filtered)
  const pendingDispatchInvoices = billingInvoices.filter(
    inv => matchesPlant(inv.plant, activePlant) && inv.status !== 'Dispatched'
  );

  // Unit-scoped Finalised Vendors (shows matching plant + legacy 'ALL' entries)
  const matchesVendorPlant = (vendorPlant?: string | null, selectedPlant?: string | null) =>
    !vendorPlant || vendorPlant === 'ALL' || matchesPlant(vendorPlant, selectedPlant);

  const isHigherAuthority = isHigherAuthorityRole(currentUser?.role);

  const plantFinalisedVendors = React.useMemo(
    () => finalisedVendors.filter(v => matchesVendorPlant(v.plant, activePlant)),
    [finalisedVendors, activePlant]
  );

  const plantFinalisedCustomers = React.useMemo(
    () => finalisedCustomers.filter(c => matchesVendorPlant(c.plant, activePlant)),
    [finalisedCustomers, activePlant]
  );

  // Stores-Dispatched FG Lots awaiting Security Outward Gate Pass (No Billing Dependency — Works directly with Tally workflow)
  const pendingStoreDispatchedFgGroups = React.useMemo(() => {
    const dispatchedSlips = packingSlips.filter(
      s => matchesPlant(s.plant, activePlant) && (s.dispatchedQty || 0) > 0 && !s.gateOutwardPassNo
    );
    const groupMap = new Map<
      string,
      {
        groupKey: string;
        customer: string;
        orderRef: string;
        plant: string;
        slips: typeof dispatchedSlips;
        totalDispatchedQty: number;
        totalBoxes: number;
        pdiCleared: boolean;
        modelsSummary: string;
      }
    >();

    dispatchedSlips.forEach(slip => {
      const orderRef = slip.jobCardNo || slip.woNo || slip.slipNo;
      const key = `${(slip.customer || '').trim().toLowerCase()}__${orderRef.trim().toLowerCase()}`;
      const existing = groupMap.get(key);
      if (existing) {
        existing.slips.push(slip);
        existing.totalDispatchedQty += Number(slip.dispatchedQty || 0);
        existing.totalBoxes += Number(slip.totalBoxes || 1);
      } else {
        const rel = qualityReleases.find(
          r =>
            (slip.oqcReleaseId && r.releaseId === slip.oqcReleaseId) ||
            (slip.jobCardNo && r.jobCardNo === slip.jobCardNo) ||
            r.woNo === slip.woNo
        );
        groupMap.set(key, {
          groupKey: key,
          customer: slip.customer,
          orderRef,
          plant: slip.plant,
          slips: [slip],
          totalDispatchedQty: Number(slip.dispatchedQty || 0),
          totalBoxes: Number(slip.totalBoxes || 1),
          pdiCleared: rel?.pdiStatus === 'Cleared for Invoicing',
          modelsSummary: ''
        });
      }
    });

    return Array.from(groupMap.values()).map(g => ({
      ...g,
      modelsSummary: g.slips
        .map(s => `${s.partDescription || s.model || s.partCode}${s.color ? ` (${s.color})` : ''}: ${s.dispatchedQty} Pcs`)
        .join(' + ')
    }));
  }, [packingSlips, qualityReleases, activePlant]);

  const handleOpenOutwardForFgGroup = (group: (typeof pendingStoreDispatchedFgGroups)[number]) => {
    const currentYear = new Date().getFullYear();
    const slipNos = group.slips.map(s => s.slipNo);
    const boxRange = group.slips.map(s => s.boxNo).filter(Boolean).join(', ');
    setOutwardForm({
      vehicleNo: '',
      gatePassNo: `GTP-OUT-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`,
      partyName: group.customer,
      descriptionOfMaterial: `${group.modelsSummary} [${group.totalBoxes} Boxes]`,
      quantity: group.totalDispatchedQty,
      unit: 'Pcs',
      transporter: 'Dedicated Customer Dispatch',
      invoiceRef: '',
      woNo: group.orderRef,
      packingSlipNos: slipNos,
      boxRangeLabel: boxRange,
      totalBoxes: group.totalBoxes,
      remarks: `Stores Dispatched FG (${slipNos.join(', ')}) • ${group.totalBoxes} Box(es) (${boxRange || 'Labeled'}) • ${group.pdiCleared ? 'PDI Cleared' : 'OQC Cleared'}`
    });
    setShowOutwardModal(true);
  };

  const handleOpenOutwardForInvoice = (inv: any) => {
    const currentYear = new Date().getFullYear();
    const isNewClient = inv.clientType === 'NEW_CLIENT_ADVANCE' || inv.customer.toLowerCase().includes('1st-time') || inv.customer.toLowerCase().includes('new client');
    const remarks = isNewClient
      ? `100% Payment verified (Ref: ${inv.paymentRef || 'Verified'}). Gate clearance approved.`
      : `Corporate credit approved (Net 30 Days). Gate clearance approved.`;

    setOutwardForm({
      vehicleNo: inv.vehicleNo || 'MH-04-AB-4021',
      gatePassNo: `GTP-OUT-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`,
      partyName: inv.customer,
      descriptionOfMaterial: `${inv.lineItems?.[0]?.colorName || 'Surface Coated Parts'} (WO: ${inv.woNo})`,
      quantity: inv.totalBilledQty || inv.totalOrderedQty || 100,
      unit: 'Pcs' as const,
      transporter: 'VRL Dedicated Freight Logistics',
      invoiceRef: inv.invoiceNo,
      woNo: inv.woNo || '',
      packingSlipNos: [],
      boxRangeLabel: '',
      totalBoxes: 0,
      remarks
    });
    setShowOutwardModal(true);
  };

  // Email Dispatch Modal State
  const [emailModalPayload, setEmailModalPayload] = useState<EmailDispatchPayload | null>(null);

  // Scroll Container Refs for "N MORE ITEMS BELOW" Toast Indicator
  const inwardTableRef = useRef<HTMLDivElement>(null);
  const outwardTableRef = useRef<HTMLDivElement>(null);
  const materialListRef = useRef<HTMLDivElement>(null);

  // Multi-step Inward Wizard State (Step 1 -> Step 2)
  const [inwardStep, setInwardStep] = useState<1 | 2>(1);
  const [formError, setFormError] = useState<string | null>(null);

  // Current formatted time (e.g. "01:30 PM")
  const getCurrentFormattedTime = () => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  // Step 1 Form State (with comprehensive optional fields)
  const [inwardHeader, setInwardHeader] = useState({
    challanNo: '',
    challanDate: new Date().toISOString().split('T')[0],
    receivingDate: new Date().toISOString().split('T')[0],
    vehicleNo: '',
    transporter: 'VRL LOGISTICS',
    partyName: '',
    driverName: '',
    driverPhone: '',
    ewayBillNo: '',
    poNumber: '',
    totalBoxes: '',
    materialCategory: 'Party Material' as 'Party Material' | 'Internal Company',
    receivedBy: 'Manoj Tiwari (Store Dept)',
    securitySignature: currentUser?.name ? `${currentUser.name} (Gate Security)` : 'Ram Singh (Gate Security)',
    remarks: 'Boxes intact, physical seal verified at gate.'
  });

  // Step 2 Dynamic Material Items List (5. Description, 6. Quantity, 7. Unit)
  const [inwardItems, setInwardItems] = useState<InwardMaterialLineItem[]>([
    { id: 'item_1', itemCode: '', materialName: '', quantity: 100, unit: 'Pcs', batchNo: '', rawSubstrate: '' }
  ]);

  // Auto-dismiss toast
  useEffect(() => {
    if (submittedToast) {
      const timer = setTimeout(() => setSubmittedToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [submittedToast]);

  // Outward Form State
  const [outwardForm, setOutwardForm] = useState({
    vehicleNo: '',
    gatePassNo: `GTP-OUT-${Date.now().toString().slice(-4)}`,
    partyName: '',
    descriptionOfMaterial: '',
    quantity: 100,
    unit: 'Pcs' as const,
    transporter: 'VRL LOGISTICS',
    invoiceRef: '',
    woNo: '',
    packingSlipNos: [] as string[],
    boxRangeLabel: '',
    totalBoxes: 0,
    remarks: 'Outward verified at Gate. Dispatched to Customer.'
  });

  const openNewInwardModal = () => {
    setFormError(null);
    setInwardStep(1);
    setInwardHeader({
      challanNo: '',
      challanDate: new Date().toISOString().split('T')[0],
      receivingDate: new Date().toISOString().split('T')[0],
      vehicleNo: '',
      transporter: '',
      partyName: '',
      driverName: '',
      driverPhone: '',
      ewayBillNo: '',
      poNumber: '',
      totalBoxes: '',
      materialCategory: 'Party Material',
      receivedBy: 'Manoj Tiwari (Store Dept)',
      securitySignature: currentUser?.name ? `${currentUser.name} (Gate Security)` : 'Ram Singh (Gate Security)',
      remarks: 'Boxes intact, physical seal verified at gate.'
    });
    setInwardItems([
      { id: `item_${Date.now()}`, itemCode: '', materialName: '', materialType: 'substrate', quantity: 100, unit: 'Pcs', batchNo: '', expiryDate: '', rawSubstrate: '' }
    ]);
    setShowInwardModal(true);
  };

  const handleSwitchInwardCategory = (nextCategory: 'Party Material' | 'Internal Company') => {
    if (inwardHeader.materialCategory === nextCategory) return;
    setFormError(null);
    setInwardHeader(prev => ({
      ...prev,
      materialCategory: nextCategory,
      partyName: ''
    }));
    setInwardItems([
      {
        id: `item_${Date.now()}`,
        itemCode: '',
        materialName: '',
        materialType: nextCategory === 'Internal Company' ? 'paint' : 'substrate',
        quantity: 100,
        unit: nextCategory === 'Internal Company' ? 'Litres' : 'Pcs',
        batchNo: '',
        expiryDate: '',
        rawSubstrate: ''
      }
    ]);
  };

  const handleAddItemRow = () => {
    const isCompany = inwardHeader.materialCategory === 'Internal Company';
    setInwardItems(prev => [
      ...prev,
      {
        id: `item_${Date.now()}_${prev.length + 1}`,
        itemCode: '',
        materialName: '',
        materialType: isCompany ? 'paint' : 'substrate',
        quantity: 100,
        unit: isCompany ? 'Litres' : 'Pcs',
        batchNo: '',
        expiryDate: '',
        rawSubstrate: ''
      }
    ]);
  };

  const handleRemoveItemRow = (id: string) => {
    if (inwardItems.length <= 1) return;
    setInwardItems(prev => prev.filter(item => item.id !== id));
  };

  const handleItemChange = (id: string, field: keyof InwardMaterialLineItem, value: any) => {
    setInwardItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const findInwardPartyInCatalog = (
    category: 'Party Material' | 'Internal Company',
    partyName: string
  ): { partyName: string; materials: FinalisedVendorMaterial[]; kind: FinalisedPartyKind } | undefined => {
    const target = (partyName || '').trim().toLowerCase();
    if (!target) return undefined;
    if (category === 'Internal Company') {
      const v = plantFinalisedVendors.find(x => (x.vendorName || '').trim().toLowerCase() === target);
      return v ? { partyName: v.vendorName, materials: Array.isArray(v.materials) ? v.materials : [], kind: 'VENDOR' } : undefined;
    }
    const c = plantFinalisedCustomers.find(x => (x.customerName || '').trim().toLowerCase() === target);
    if (c) return { partyName: c.customerName, materials: Array.isArray(c.materials) ? c.materials : [], kind: 'CUSTOMER' };
    const lp = learnedParties.find(p => (p.partyName || '').trim().toLowerCase() === target);
    if (lp) {
      return {
        partyName: lp.partyName,
        kind: 'CUSTOMER',
        materials: (Array.isArray(lp.materials) ? lp.materials : []).map((m, idx) => ({
          id: `lp_mat_${idx}`,
          materialName: m.materialName,
          itemCode: m.itemCode,
          materialType: 'substrate' as const,
          defaultUnit: m.defaultUnit || 'Pcs'
        }))
      };
    }
    return undefined;
  };

  // Merge Finalised Customers + past walk-in Customers for inline search suggestions
  const customerSuggestOptions: SmartSuggestOption[] = React.useMemo(() => {
    const seen = new Set<string>();
    const opts: SmartSuggestOption[] = [];
    plantFinalisedCustomers.forEach(c => {
      const name = (c.customerName || '').trim();
      const k = name.toLowerCase();
      const mats = Array.isArray(c.materials) ? c.materials : [];
      if (k && !seen.has(k)) {
        seen.add(k);
        opts.push({
          value: c.id,
          label: name,
          sublabel: mats.map(m => m.materialName).filter(Boolean).slice(0, 3).join(', ') || 'Approved customer',
          badge: `${mats.length} Parts`
        });
      }
    });
    learnedParties.forEach(p => {
      const name = (p.partyName || '').trim();
      const k = name.toLowerCase();
      const mats = Array.isArray(p.materials) ? p.materials : [];
      if (k && !seen.has(k)) {
        seen.add(k);
        opts.push({
          value: p.id,
          label: name,
          sublabel: mats.map(m => m.materialName).filter(Boolean).slice(0, 2).join(', ') || 'Saved customer',
          badge: `${mats.length} Past`
        });
      }
    });
    return opts;
  }, [plantFinalisedCustomers, learnedParties]);

  // Pan-India transporters merged dynamically with previously used transporters in gate logs
  const transporterSuggestOptions: SmartSuggestOption[] = React.useMemo(() => {
    const seen = new Set<string>();
    const opts: SmartSuggestOption[] = [];
    INDIAN_TRANSPORTERS.forEach(t => {
      const k = t.name.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        opts.push({ value: t.name, label: t.name, badge: t.tag });
      }
    });
    [...materialInwardLogs, ...materialOutwardLogs].forEach(rec => {
      const name = (rec.transporter || '').trim();
      if (!name || name.toUpperCase() === 'N/A') return;
      const k = name.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        opts.push({ value: name, label: name, sublabel: 'Recent carrier', badge: 'Recent' });
      }
    });
    return opts;
  }, [materialInwardLogs, materialOutwardLogs]);

  const handleStep1Next = (e?: React.SyntheticEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!inwardHeader.partyName.trim()) {
      setFormError(
        inwardHeader.materialCategory === 'Internal Company'
          ? 'Kripya Vendor Name bharein!'
          : 'Kripya Customer Name bharein!'
      );
      materialListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (inwardHeader.materialCategory === 'Internal Company') {
      if (!inwardHeader.challanNo.trim() || !inwardHeader.vehicleNo.trim()) {
        setFormError('Kripya Challan No aur Vehicle No bharein!');
        materialListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (plantFinalisedVendors.length === 0) {
        setFormError('Is plant ke liye koi Finalised Vendor registered nahi hai. Kripya Plant Head / Director / Super Admin se contact karein.');
        materialListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const matched = findInwardPartyInCatalog('Internal Company', inwardHeader.partyName);
      if (!matched) {
        setFormError('Vendor Inward ke liye sirf Finalised Vendor list me se Vendor select karein.');
        materialListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    setFormError(null);
    setInwardStep(2);
    materialListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Shared Finalised Customer & Vendor Catalog Modal State (Higher Authority Only)
  const [showPartyCatalogModal, setShowPartyCatalogModal] = useState<boolean>(false);
  const [partyCatalogKind, setPartyCatalogKind] = useState<FinalisedPartyKind>('VENDOR');
  const [editingPartyCatalogId, setEditingPartyCatalogId] = useState<string | null>(null);
  const [partyFormName, setPartyFormName] = useState<string>('');
  const [partyFormContact, setPartyFormContact] = useState<string>('');
  const [partyFormPhone, setPartyFormPhone] = useState<string>('');
  const [partyFormGst, setPartyFormGst] = useState<string>('');
  const [partyFormMaterials, setPartyFormMaterials] = useState<FinalisedVendorMaterial[]>([
    { id: 'pm_init_1', materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
  ]);
  const [partyFormError, setPartyFormError] = useState<string | null>(null);

  const openNewPartyCatalogModal = (kind: FinalisedPartyKind) => {
    if (!isHigherAuthority) return;
    setPartyCatalogKind(kind);
    setEditingPartyCatalogId(null);
    setPartyFormName('');
    setPartyFormContact('');
    setPartyFormPhone('');
    setPartyFormGst('');
    setPartyFormMaterials([
      kind === 'CUSTOMER'
        ? { id: `cm_${Date.now()}`, materialName: '', itemCode: '', materialType: 'substrate', defaultUnit: 'Pcs' }
        : { id: `vm_${Date.now()}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
    ]);
    setPartyFormError(null);
    setShowPartyCatalogModal(true);
  };

  const openEditPartyCatalogModal = (
    kind: FinalisedPartyKind,
    entry: {
      id: string;
      name: string;
      contactPerson?: string;
      phone?: string;
      gstNo?: string;
      materials: FinalisedVendorMaterial[];
    }
  ) => {
    if (!isHigherAuthority) return;
    setPartyCatalogKind(kind);
    setEditingPartyCatalogId(entry.id);
    setPartyFormName(entry.name);
    setPartyFormContact(entry.contactPerson || '');
    setPartyFormPhone(entry.phone || '');
    setPartyFormGst(entry.gstNo || '');
    setPartyFormMaterials(
      entry.materials.length > 0
        ? entry.materials.map(m => ({
            ...m,
            materialType:
              kind === 'VENDOR' && !CHEMICAL_TYPE_OPTIONS.some(o => o.value === m.materialType)
                ? 'paint'
                : m.materialType
          }))
        : [
            kind === 'CUSTOMER'
              ? { id: `cm_${Date.now()}`, materialName: '', itemCode: '', materialType: 'substrate', defaultUnit: 'Pcs' }
              : { id: `vm_${Date.now()}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
          ]
    );
    setPartyFormError(null);
    setShowPartyCatalogModal(true);
  };

  const handleSavePartyCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHigherAuthority) {
      setPartyFormError('Sirf Plant Head / Director / Super Admin hi catalog modify kar sakte hain.');
      return;
    }
    setPartyFormError(null);
    const label = partyCatalogKind === 'VENDOR' ? 'Vendor' : 'Customer';
    if (!partyFormName.trim()) {
      setPartyFormError(`${label} Name bharna zaroori hai.`);
      return;
    }
    const validMats = partyFormMaterials.filter(m => m.materialName.trim());
    if (validMats.length === 0) {
      setPartyFormError('Kam se kam 1 approved material add karein.');
      return;
    }

    const commonMeta = {
      contactPerson: partyFormContact.trim() || undefined,
      phone: partyFormPhone.trim() || undefined,
      gstNo: partyFormGst.trim() || undefined,
      materials: validMats
    };

    if (editingPartyCatalogId) {
      if (partyCatalogKind === 'VENDOR') {
        updateFinalisedVendor(editingPartyCatalogId, { vendorName: partyFormName.trim(), ...commonMeta });
      } else {
        updateFinalisedCustomer(editingPartyCatalogId, { customerName: partyFormName.trim(), ...commonMeta });
      }
      setSubmittedToast(`✓ Finalised ${label} "${partyFormName.trim()}" aur ${validMats.length} materials update ho gaye!`);
    } else {
      const plantScope = activePlant && String(activePlant) !== 'ALL' ? (activePlant as PlantLocation) : 'ALL';
      const savedName = partyFormName.trim();
      if (partyCatalogKind === 'VENDOR') {
        const res = addFinalisedVendor({ vendorName: savedName, plant: plantScope, ...commonMeta });
        if (!res.success || !res.vendor) {
          setPartyFormError(res.error || 'Vendor save nahi ho saka.');
          return;
        }
        if (showInwardModal && inwardHeader.materialCategory === 'Internal Company') {
          setInwardHeader(prev => ({ ...prev, partyName: res.vendor!.vendorName }));
        }
      } else {
        const res = addFinalisedCustomer({ customerName: savedName, plant: plantScope, ...commonMeta });
        if (!res.success || !res.customer) {
          setPartyFormError(res.error || 'Customer save nahi ho saka.');
          return;
        }
        if (showInwardModal && inwardHeader.materialCategory === 'Party Material') {
          setInwardHeader(prev => ({ ...prev, partyName: res.customer!.customerName }));
        }
      }
      setSubmittedToast(`✓ Finalised ${label} "${savedName}" catalog save ho gaya!`);
    }
    setShowPartyCatalogModal(false);
  };

  const matchedInwardCatalogParty = findInwardPartyInCatalog(
    inwardHeader.materialCategory,
    inwardHeader.partyName
  );

  const handleInwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inwardStep !== 2) {
      handleStep1Next();
      return;
    }
    if (!activePlant || String(activePlant) === 'ALL') {
      setFormError('Kripya Material Inward entry karne se pehle ek specific Plant (Mumbai / Haridwar / Vasai / Vapi) select karein!');
      return;
    }
    if (!inwardHeader.partyName.trim()) {
      setFormError(
        inwardHeader.materialCategory === 'Internal Company'
          ? 'Kripya Vendor Name bharein!'
          : 'Kripya Customer Name bharein!'
      );
      return;
    }

    // Check all item rows
    const emptyRow = inwardItems.find(i => !i.materialName.trim());
    if (emptyRow) {
      setFormError('Kripya sabhi rows ka Description of Material bharein!');
      return;
    }

    // For Vendor Inwards validate Finalised Vendor, Catalog Material (if configured) & Batch No.
    // Customer Inwards allow both Master Catalog customers and typed one-time/walk-in customers.
    if (inwardHeader.materialCategory === 'Internal Company') {
      if (!matchedInwardCatalogParty) {
        setFormError('Vendor Material ke liye Finalised Vendor list me se Vendor select karein.');
        return;
      }
      if (matchedInwardCatalogParty.materials.length > 0) {
        const unapprovedMat = inwardItems.find(
          it =>
            !matchedInwardCatalogParty.materials.some(
              vm => vm.materialName.trim().toLowerCase() === it.materialName.trim().toLowerCase()
            )
        );
        if (unapprovedMat) {
          setFormError(
            `"${unapprovedMat.materialName || 'Empty item'}" sirf "${matchedInwardCatalogParty.partyName}" ke approved catalog me se select karein.`
          );
          return;
        }
      }
      const missingBatch = inwardItems.find(i => !i.batchNo?.trim());
      if (missingBatch) {
        setFormError('Vendor Material ke liye sabhi rows me Batch / Lot No bharna zaroori hai!');
        return;
      }
    }

    // Validate quantities
    const invalidQty = inwardItems.find(i => Number(i.quantity) <= 0 || isNaN(Number(i.quantity)));
    if (invalidQty) {
      setFormError('Kripya sabhi rows me valid quantity (greater than 0) bharein!');
      return;
    }

    const currentYear = new Date().getFullYear();
    const newSrNo = `INW-${currentYear}-${Math.floor(100 + Math.random() * 900)}`;

    const isVendorInward = inwardHeader.materialCategory === 'Internal Company';
    const totalQty = inwardItems.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0);
    const formatCodePrefix = (code?: string) => {
      const trimmed = (code || '').trim();
      return trimmed && trimmed.toUpperCase() !== 'N/A' ? `[${trimmed}] ` : '';
    };
    const summaryDescription = inwardItems.length === 1
      ? `${formatCodePrefix(isVendorInward ? inwardItems[0].batchNo : inwardItems[0].itemCode)}${inwardItems[0].materialName.trim()}`
      : inwardItems
          .map(
            i =>
              `${formatCodePrefix(isVendorInward ? i.batchNo : i.itemCode)}${i.materialName.trim()} (${i.quantity} ${i.unit})`
          )
          .join(', ');

    // Check if single unit or mixed units
    const distinctUnits = Array.from(new Set(inwardItems.map(i => (i.unit || 'Pcs').trim())));
    const primaryUnit = distinctUnits.length === 1 ? (distinctUnits[0] as any) : 'Mixed';

    // Automatic Live In-Time captured on registration
    const liveInTime = getCurrentFormattedTime();

    const newInward: MaterialInwardRecord = {
      srNo: newSrNo,
      date: new Date().toISOString().split('T')[0], // Creation Date preserved!
      challanNo: naIfEmpty(inwardHeader.challanNo),
      challanDate: inwardHeader.challanDate || new Date().toISOString().split('T')[0],
      receivingDate: inwardHeader.receivingDate || new Date().toISOString().split('T')[0],
      grnNo: 'Pending Store GRN', // GRN is generated later by Stores after IQC!
      inTime: liveInTime, // Creation live In-Time preserved!
      vehicleNo: naIfEmpty(inwardHeader.vehicleNo),
      partyName: inwardHeader.partyName.trim(),
      descriptionOfMaterial: summaryDescription,
      quantity: totalQty,
      unit: primaryUnit,
      items: inwardItems.map(i => {
        const vendorBatch = naIfEmpty(i.batchNo);
        return {
          id: i.id,
          itemCode: isVendorInward ? vendorBatch : naIfEmpty(i.itemCode),
          materialName: i.materialName.trim(),
          materialType: i.materialType || (isVendorInward ? 'paint' : 'substrate'),
          quantity: Number(i.quantity) || 1,
          unit: i.unit,
          batchNo: isVendorInward ? vendorBatch : 'N/A',
          expiryDate: naIfEmpty(i.expiryDate),
          category: isVendorInward ? 'COMPANY_CONSUMABLE' : 'PARTY_MATERIAL',
          rawSubstrate: i.rawSubstrate?.trim() || undefined
        };
      }),
      totalQuantity: totalQty,
      materialCategory: inwardHeader.materialCategory,
      transporter: naIfEmpty(inwardHeader.transporter),
      driverName: naIfEmpty(inwardHeader.driverName),
      driverPhone: naIfEmpty(inwardHeader.driverPhone),
      ewayBillNo: naIfEmpty(inwardHeader.ewayBillNo),
      poNumber: naIfEmpty(inwardHeader.poNumber),
      totalBoxes: naIfEmpty(inwardHeader.totalBoxes),
      receivedBy: naIfEmpty(inwardHeader.receivedBy),
      securitySignature: naIfEmpty(inwardHeader.securitySignature),
      remarks: naIfEmpty(inwardHeader.remarks),
      plant: activePlant as PlantLocation,
      status: 'Received at Gate'
    };

    addMaterialInwardRecord(newInward);
    setShowInwardModal(false);
    setActiveTab('INWARD');
    setSubmittedToast(`Inward Entry ${newSrNo} (Challan: ${newInward.challanNo}) safalta se register ho gaya!`);
  };

  const handleOutwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!outwardForm.partyName || !outwardForm.descriptionOfMaterial) return;

    const currentYear = new Date().getFullYear();
    const todayLocal = getLocalIsoDate();
    const matchedSlipPlant = outwardForm.packingSlipNos.length > 0
      ? packingSlips.find(s => outwardForm.packingSlipNos.includes(s.slipNo))?.plant
      : undefined;
    const matchedInvPlant = outwardForm.invoiceRef
      ? billingInvoices.find(i => i.invoiceNo === outwardForm.invoiceRef)?.plant
      : undefined;
    const resolvedOutPlant: PlantLocation = (
      (matchedSlipPlant && matchedSlipPlant !== 'ALL' ? matchedSlipPlant : undefined) ||
      (matchedInvPlant && matchedInvPlant !== 'ALL' ? matchedInvPlant : undefined) ||
      (activePlant === 'ALL' ? 'Haridwar' : activePlant)
    ) as PlantLocation;

    const newOutward: MaterialOutwardRecord = {
      srNo: `OUT-${currentYear}-${Math.floor(100 + Math.random() * 900)}`,
      date: todayLocal,
      vehicleNo: outwardForm.vehicleNo || 'DL-01-EE-7741',
      gatePassNo: outwardForm.gatePassNo,
      outTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
      partyName: outwardForm.partyName,
      descriptionOfMaterial: outwardForm.descriptionOfMaterial,
      quantity: Number(outwardForm.quantity) || 1,
      unit: outwardForm.unit,
      transporter: outwardForm.transporter,
      securitySignature: currentUser?.name ? `${currentUser.name} (Gate Security)` : 'Ram Singh (Gate Security)',
      remarks: outwardForm.remarks || 'Outward verified at Gate. Dispatched to Customer.',
      plant: resolvedOutPlant,
      invoiceRef: outwardForm.invoiceRef || undefined,
      woNo: outwardForm.woNo || undefined,
      boxCount: outwardForm.totalBoxes || undefined,
      totalBoxes: outwardForm.totalBoxes || undefined,
      boxRangeLabel: outwardForm.boxRangeLabel || undefined,
      packingSlipNos: outwardForm.packingSlipNos.length > 0 ? outwardForm.packingSlipNos : undefined
    };

    addMaterialOutwardRecord(newOutward);

    // Also register in central vehicle GatePass registry for physical exit tracking
    const newGatePass: GatePassRecord = {
      gatePassNo: outwardForm.gatePassNo,
      date: todayLocal,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
      plant: resolvedOutPlant,
      type: 'Outward',
      movementType: 'Finished Goods',
      partyName: outwardForm.partyName,
      vehicleNo: outwardForm.vehicleNo || 'DL-01-EE-7741',
      itemDescription: outwardForm.descriptionOfMaterial,
      qty: Number(outwardForm.quantity) || 1,
      referenceDoc: outwardForm.invoiceRef || outwardForm.woNo || outwardForm.packingSlipNos[0] || 'FG-DISPATCH',
      status: 'Open',
      securityOfficer: currentUser?.name || 'Ram Singh (Gate Security)'
    };
    createGatePass(newGatePass);

    // Advance Work Order and Mark Invoice Dispatched
    if (outwardForm.invoiceRef) {
      markInvoiceDispatched(outwardForm.invoiceRef, outwardForm.gatePassNo);
    }

    setShowOutwardModal(false);
    downloadOutwardPDF(newOutward);
    setSubmittedToast(`Outward Entry Pass ${newOutward.gatePassNo} safalta se record ho gaya aur vehicle dispatch clear ho gaya!`);
  };

  // Standardized PDF Generator for Gate Inward Pass
  const downloadInwardPDF = (item: MaterialInwardRecord) => {
    downloadStandardGateInwardPdf(item);
  };

  // Standardized PDF Generator for Gate Outward Pass
  const downloadOutwardPDF = (item: MaterialOutwardRecord) => {
    downloadStandardGateOutwardPdf(item);
  };

  // Plant-filtered lists (Strict plant isolation guard + search query)
  const plantInwards = React.useMemo(() => {
    return materialInwardLogs.filter(item => matchesPlant(item.plant, activePlant));
  }, [materialInwardLogs, activePlant]);

  const plantOutwards = React.useMemo(() => {
    return materialOutwardLogs.filter(item => matchesPlant(item.plant, activePlant));
  }, [materialOutwardLogs, activePlant]);

  const plantGatePasses = React.useMemo(() => {
    return gatePasses.filter(item => matchesPlant(item.plant, activePlant));
  }, [gatePasses, activePlant]);

  const collectUniqueParties = (names: (string | undefined)[]) =>
    Array.from(
      new Set(
        names
          .map(n => (n || '').trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));

  const inwardParties = React.useMemo(
    () => collectUniqueParties(plantInwards.map(i => i.partyName)),
    [plantInwards]
  );

  const outwardParties = React.useMemo(
    () => collectUniqueParties(plantOutwards.map(o => o.partyName)),
    [plantOutwards]
  );

  const gatePassParties = React.useMemo(
    () => collectUniqueParties(plantGatePasses.map(g => g.partyName)),
    [plantGatePasses]
  );

  const matchesInwardFilters = (item: MaterialInwardRecord, f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (item.partyName || '').trim() !== f.party) return false;
    if (!matchesDateRange(item.date, f.fromDate, f.toDate)) return false;
    if (f.category !== 'ALL' && item.materialCategory !== f.category) return false;
    if (f.status === 'PENDING_GRN' && item.grnNo && !item.grnNo.includes('Pending')) return false;
    if (f.status === 'GRN_DONE' && (!item.grnNo || item.grnNo.includes('Pending'))) return false;

    const q = rawQ.toLowerCase().trim();
    if (!q) return true;
    return (
      item.srNo?.toLowerCase().includes(q) ||
      item.partyName?.toLowerCase().includes(q) ||
      item.vehicleNo?.toLowerCase().includes(q) ||
      item.challanNo?.toLowerCase().includes(q) ||
      item.grnNo?.toLowerCase().includes(q) ||
      item.descriptionOfMaterial?.toLowerCase().includes(q) ||
      item.driverName?.toLowerCase().includes(q) ||
      item.transporter?.toLowerCase().includes(q) ||
      item.items?.some(i => i.materialName?.toLowerCase().includes(q) || i.itemCode?.toLowerCase().includes(q))
    );
  };

  const matchesOutwardFilters = (item: MaterialOutwardRecord, f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (item.partyName || '').trim() !== f.party) return false;
    if (!matchesDateRange(item.date, f.fromDate, f.toDate)) return false;

    const q = rawQ.toLowerCase().trim();
    if (!q) return true;
    return (
      item.gatePassNo?.toLowerCase().includes(q) ||
      item.partyName?.toLowerCase().includes(q) ||
      item.vehicleNo?.toLowerCase().includes(q) ||
      item.invoiceRef?.toLowerCase().includes(q) ||
      item.descriptionOfMaterial?.toLowerCase().includes(q) ||
      item.transporter?.toLowerCase().includes(q)
    );
  };

  const matchesGatePassFilters = (gp: GatePassRecord, f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (gp.partyName || '').trim() !== f.party) return false;
    if (!matchesDateRange(gp.date, f.fromDate, f.toDate)) return false;
    if (f.category !== 'ALL' && gp.movementType !== f.category) return false;
    if (f.status !== 'ALL' && gp.status !== f.status) return false;

    const q = rawQ.toLowerCase().trim();
    if (!q) return true;
    return (
      gp.gatePassNo?.toLowerCase().includes(q) ||
      gp.partyName?.toLowerCase().includes(q) ||
      gp.vehicleNo?.toLowerCase().includes(q) ||
      gp.itemDescription?.toLowerCase().includes(q) ||
      gp.referenceDoc?.toLowerCase().includes(q) ||
      gp.securityOfficer?.toLowerCase().includes(q) ||
      gp.movementType?.toLowerCase().includes(q)
    );
  };

  const matchesCatalogPartyFilters = (
    name: string,
    materials: FinalisedVendorMaterial[],
    updatedAt: string | undefined,
    excludeCategory: 'FINALISED' | 'LEARNED',
    f: ListFilterState,
    rawQ: string
  ) => {
    if (f.category === excludeCategory) return false;
    if (f.party !== 'ALL' && name.trim() !== f.party) return false;
    if (!matchesDateRange(updatedAt, f.fromDate, f.toDate)) return false;

    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      name.toLowerCase().includes(q) ||
      materials.some(
        m =>
          m.materialName.toLowerCase().includes(q) ||
          (m.itemCode && m.itemCode.toLowerCase().includes(q))
      )
    );
  };

  const filteredInward = React.useMemo(
    () => plantInwards.filter(item => matchesInwardFilters(item, filtersByTab.INWARD, searchQuery)),
    [plantInwards, filtersByTab.INWARD, searchQuery]
  );

  const filteredOutward = React.useMemo(
    () => plantOutwards.filter(item => matchesOutwardFilters(item, filtersByTab.OUTWARD, searchQuery)),
    [plantOutwards, filtersByTab.OUTWARD, searchQuery]
  );

  const filteredGatePasses = React.useMemo(
    () => plantGatePasses.filter(gp => matchesGatePassFilters(gp, filtersByTab.GATE_PASS, searchQuery)),
    [plantGatePasses, filtersByTab.GATE_PASS, searchQuery]
  );

  const filteredFinalisedVendors = React.useMemo(
    () =>
      plantFinalisedVendors.filter(v =>
        matchesCatalogPartyFilters(v.vendorName, v.materials, v.updatedAt, 'LEARNED', filtersByTab.MASTER_DIRECTORY, searchQuery)
      ),
    [plantFinalisedVendors, filtersByTab.MASTER_DIRECTORY, searchQuery]
  );

  const filteredFinalisedCustomers = React.useMemo(
    () =>
      plantFinalisedCustomers.filter(c =>
        matchesCatalogPartyFilters(c.customerName, c.materials, c.updatedAt, 'FINALISED', filtersByTab.MASTER_DIRECTORY, searchQuery)
      ),
    [plantFinalisedCustomers, filtersByTab.MASTER_DIRECTORY, searchQuery]
  );

  const getDraftMatchCount = (draft: ListFilterState): number => {
    if (activeTab === 'INWARD') {
      return plantInwards.filter(item => matchesInwardFilters(item, draft, searchQuery)).length;
    }
    if (activeTab === 'OUTWARD') {
      return plantOutwards.filter(item => matchesOutwardFilters(item, draft, searchQuery)).length;
    }
    if (activeTab === 'GATE_PASS') {
      return plantGatePasses.filter(gp => matchesGatePassFilters(gp, draft, searchQuery)).length;
    }
    if (finalPartiesTab === 'CUSTOMER') {
      return plantFinalisedCustomers.filter(c =>
        matchesCatalogPartyFilters(c.customerName, c.materials, c.updatedAt, 'FINALISED', draft, searchQuery)
      ).length;
    }
    return plantFinalisedVendors.filter(v =>
      matchesCatalogPartyFilters(v.vendorName, v.materials, v.updatedAt, 'LEARNED', draft, searchQuery)
    ).length;
  };

  const tabFilterConfig = React.useMemo(() => {
    if (activeTab === 'INWARD') {
      return {
        title: 'Filter Material Inwards',
        partyOptions: inwardParties,
        partyLabel: 'Customer / Vendor',
        dateLabel: 'Inward Date Range',
        categoryLabel: 'Inward Type',
        categoryOptions: [
          { value: 'Party Material', label: 'Customer' },
          { value: 'Internal Company', label: 'Vendor' }
        ],
        statusLabel: 'GRN Status',
        statusOptions: [
          { value: 'PENDING_GRN', label: 'Pending GRN' },
          { value: 'GRN_DONE', label: 'GRN Created' }
        ]
      };
    }
    if (activeTab === 'OUTWARD') {
      return {
        title: 'Filter Material Outwards',
        partyOptions: outwardParties,
        partyLabel: 'Customer',
        dateLabel: 'Outward Date Range',
        categoryLabel: 'Type',
        categoryOptions: [],
        statusLabel: 'Status',
        statusOptions: []
      };
    }
    if (activeTab === 'GATE_PASS') {
      return {
        title: 'Filter Vehicle Passes',
        partyOptions: gatePassParties,
        partyLabel: 'Customer / Visitor',
        dateLabel: 'Gate Pass Date Range',
        categoryLabel: 'Movement Type',
        categoryOptions: [
          { value: 'Customer Material', label: 'Customer Material' },
          { value: 'Finished Goods', label: 'Finished Goods' },
          { value: 'Returnable', label: 'Returnable' },
          { value: 'Scrap', label: 'Scrap' },
          { value: 'Tool/Sample', label: 'Tool / Sample' }
        ],
        statusLabel: 'Pass Status',
        statusOptions: [
          { value: 'Open', label: 'Open' },
          { value: 'Closed', label: 'Closed' }
        ]
      };
    }
    return {
      title: finalPartiesTab === 'CUSTOMER' ? 'Filter Final Customers' : 'Filter Final Vendors',
      partyOptions:
        finalPartiesTab === 'CUSTOMER'
          ? collectUniqueParties(plantFinalisedCustomers.map(c => c.customerName))
          : collectUniqueParties(plantFinalisedVendors.map(v => v.vendorName)),
      partyLabel: finalPartiesTab === 'CUSTOMER' ? 'Customer' : 'Vendor',
      dateLabel: 'Updated Date Range',
      categoryLabel: 'Category',
      categoryOptions: [],
      statusLabel: 'Status',
      statusOptions: []
    };
  }, [activeTab, finalPartiesTab, inwardParties, outwardParties, gatePassParties, plantFinalisedCustomers, plantFinalisedVendors]);

  return (
    <div className="space-y-4">
      {/* Toast Notification (Critical Success Notification) */}
      {submittedToast && (
        <div className="p-3.5 px-4 rounded-[14px] bg-[#17191c] text-white shadow-xl flex items-center justify-between gap-3 border border-[#2b2e35] animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
            <span className="text-xs font-medium">{submittedToast}</span>
          </div>
          <button 
            onClick={() => setSubmittedToast(null)}
            className="text-gray-400 hover:text-white text-xs font-bold px-2 py-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Canvas Tabs Strip (Matched h-8 pill height across entire workspace — Filtered by Sub-Access) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5">
        {allowedGateTabs.includes('INWARD') && (
        <button
          onClick={() => {
            setActiveTab('INWARD');
            setActiveSubTab('INWARD');
          }}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'INWARD'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <ArrowDownLeft className={`w-3.5 h-3.5 ${activeTab === 'INWARD' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Inwards</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'INWARD' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantInwards.length}
          </span>
        </button>
        )}

        {allowedGateTabs.includes('OUTWARD') && (
        <button
          onClick={() => {
            setActiveTab('OUTWARD');
            setActiveSubTab('OUTWARD');
          }}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'OUTWARD'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <ArrowUpRight className={`w-3.5 h-3.5 ${activeTab === 'OUTWARD' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Outwards</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'OUTWARD' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantOutwards.length}
          </span>
        </button>
        )}

        {allowedGateTabs.includes('GATE_PASS') && (
        <button
          onClick={() => {
            setActiveTab('GATE_PASS');
            setActiveSubTab('GATE_PASS');
          }}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'GATE_PASS'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Truck className={`w-3.5 h-3.5 ${activeTab === 'GATE_PASS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Vehicles</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'GATE_PASS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantGatePasses.length}
          </span>
        </button>
        )}

        {allowedGateTabs.includes('MASTER_DIRECTORY') && (
        <button
          onClick={() => {
            setActiveTab('MASTER_DIRECTORY');
            setActiveSubTab('MASTER_DIRECTORY');
          }}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'MASTER_DIRECTORY'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Building2 className={`w-3.5 h-3.5 ${activeTab === 'MASTER_DIRECTORY' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Final Parties</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'MASTER_DIRECTORY' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantFinalisedVendors.length + plantFinalisedCustomers.length}
          </span>
        </button>
        )}
      </div>

      {/* Unified Register Card: Count / Sub-tabs + Search + Filters + Primary CTA Toolbar */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
          {/* Left: Clear Serif Record Count OR Final Parties Customer/Vendor 2-Pill Tabs */}
          <div className="order-1 flex items-center gap-2 shrink-0">
            {activeTab === 'MASTER_DIRECTORY' ? (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                  {(
                    [
                      { id: 'CUSTOMER' as const, label: 'Customer', count: plantFinalisedCustomers.length },
                      { id: 'VENDOR' as const, label: 'Vendor', count: plantFinalisedVendors.length }
                    ] as const
                  ).map(tab => {
                    const active = finalPartiesTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setFinalPartiesTab(tab.id);
                          setFiltersByTab(prev => ({
                            ...prev,
                            MASTER_DIRECTORY: { ...DEFAULT_LIST_FILTERS }
                          }));
                        }}
                        className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                            : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                            active ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {!isHigherAuthority && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fafafb] border border-[#ececec] text-[10px] font-medium text-[#777b86]"
                    title="Only Plant Head / Director / Super Admin can add or edit parties"
                  >
                    <Lock className="w-3 h-3 text-[#c09748]" />
                    <span>Read-Only</span>
                  </span>
                )}
              </div>
            ) : (
              <span className="text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
                {activeTab === 'INWARD' &&
                  (filteredInward.length === plantInwards.length
                    ? `${plantInwards.length} Inwards`
                    : `${filteredInward.length} of ${plantInwards.length} Inwards`)}
                {activeTab === 'OUTWARD' &&
                  (filteredOutward.length === plantOutwards.length
                    ? `${plantOutwards.length} Outwards`
                    : `${filteredOutward.length} of ${plantOutwards.length} Outwards`)}
                {activeTab === 'GATE_PASS' &&
                  (filteredGatePasses.length === plantGatePasses.length
                    ? `${plantGatePasses.length} Vehicle Passes`
                    : `${filteredGatePasses.length} of ${plantGatePasses.length} Vehicle Passes`)}
              </span>
            )}
          </div>

          {/* Search + Filters (Row 2 on Mobile, Right Group on Tablet/Desktop before CTA) */}
          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 md:max-w-sm md:ml-auto flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="w-3.5 h-3.5 text-[#777b86]" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'MASTER_DIRECTORY' ? 'Search party, contact, material...' : 'Search ref, party, vehicle...'}
                style={{ paddingLeft: '32px' }}
                className="w-full h-8 pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748] focus:bg-white transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <FilterToggleButton
              isOpen={isFilterOpen}
              onToggle={() => setIsFilterOpen(prev => !prev)}
              activeCount={activeFilterCount}
            />
          </div>

          {/* Primary CTA (Row 1 right on Mobile beside Count, after Filters on Tablet/Desktop) */}
          {activeTab === 'INWARD' && (
            <button
              type="button"
              onClick={openNewInwardModal}
              className="order-2 md:order-3 h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs shrink-0 active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
              <span>New Inward Entry</span>
            </button>
          )}

          {activeTab === 'OUTWARD' && (
            <button
              type="button"
              onClick={() => {
                const currentYear = new Date().getFullYear();
                setOutwardForm({
                  vehicleNo: '',
                  gatePassNo: `GTP-OUT-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`,
                  partyName: '',
                  descriptionOfMaterial: '',
                  quantity: 100,
                  unit: 'Pcs',
                  transporter: 'VRL LOGISTICS',
                  invoiceRef: '',
                  woNo: '',
                  packingSlipNos: [],
                  boxRangeLabel: '',
                  totalBoxes: 0,
                  remarks: 'Outward verified at Gate. Dispatched to Customer.'
                });
                setShowOutwardModal(true);
              }}
              className="order-2 md:order-3 h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs shrink-0 active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
              <span>New Outward Pass</span>
            </button>
          )}

          {activeTab === 'MASTER_DIRECTORY' && isHigherAuthority && (
            <button
              type="button"
              onClick={() => openNewPartyCatalogModal(finalPartiesTab)}
              className="order-2 md:order-3 h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs shrink-0 active:scale-95"
              title={finalPartiesTab === 'CUSTOMER' ? 'Add Finalised Customer' : 'Add Finalised Vendor'}
            >
              <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
              <span>{finalPartiesTab === 'CUSTOMER' ? 'Add Customer' : 'Add Vendor'}</span>
            </button>
          )}
        </div>

        {/* Active Filter Summary Chips (Click chip to edit in popup, X to remove) */}
        <ActiveFilterChips
          filters={activeFilters}
          onChange={setActiveFilters}
          onOpenFilter={() => setIsFilterOpen(true)}
          categoryOptions={tabFilterConfig.categoryOptions}
          statusOptions={tabFilterConfig.statusOptions}
        />

        {/* Centered Filter Popup Modal (Select -> Apply) */}
        <ListFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filters={activeFilters}
          onApply={setActiveFilters}
          title={tabFilterConfig.title}
          partyOptions={tabFilterConfig.partyOptions}
          partyLabel={tabFilterConfig.partyLabel}
          dateLabel={tabFilterConfig.dateLabel}
          categoryLabel={tabFilterConfig.categoryLabel}
          categoryOptions={tabFilterConfig.categoryOptions}
          statusLabel={tabFilterConfig.statusLabel}
          statusOptions={tabFilterConfig.statusOptions}
          getMatchCount={getDraftMatchCount}
        />

        {/* -------------------------------------------------------------------------- */}
        {/* TAB 1: SUBMITTED INWARDS (CONCISE 4 KEY COLUMNS + VIEW DETAILS)            */}
        {/* -------------------------------------------------------------------------- */}
        {activeTab === 'INWARD' && (
          <div className="p-3 sm:p-4 space-y-3">
            <div className="relative">
              <div ref={inwardTableRef} className="hidden lg:block max-h-[calc(100dvh-210px)] overflow-y-auto no-scrollbar border border-[#ececec] rounded-[16px]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[20%]">INWARD NO</th>
                      <th className="py-2.5 px-2.5 w-[14%]">DATE</th>
                      <th className="py-2.5 px-3 w-[29%]">CUSTOMER / VENDOR</th>
                      <th className="py-2.5 px-2.5 w-[15%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[22%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredInward.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-[#777b86]">
                          {plantInwards.length > 0 && (searchQuery.trim() || activeFilterCount > 0) ? (
                            <div className="space-y-2">
                              <div>Active search/filters se koi inward record match nahi hua.</div>
                              <button
                                type="button"
                                onClick={clearCurrentSearchAndFilters}
                                className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                              >
                                Clear Search &amp; Filters
                              </button>
                            </div>
                          ) : (
                            'Koi inward record nahi mila. "+ New Inward Entry" button par click karke naya entry log karein.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredInward.map((item, idx) => {
                        const isUnread = Boolean(item.srNo) && isGateRecordUnread(`INW:${item.srNo}`);
                        const breakdown = formatUnitBreakdown(
                          item.items && item.items.length > 0
                            ? item.items
                            : [{ quantity: item.quantity || 1, unit: item.unit || 'Pcs' }]
                        );
                        return (
                          <tr key={item.srNo || idx} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                              <div className="flex items-center gap-2 min-w-0">
                                <UnreadRecordDot show={isUnread} />
                                <span className="truncate">{item.srNo}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                              {formatDateDDMMYYYY(item.date)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={item.partyName}>
                              {item.partyName}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                              {breakdown.displayTotal}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openInwardDetails(item)}
                                  className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                                  title="View Full Verification Slip"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>View Details</span>
                                </button>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'INWARD',
                                        key: item.srNo,
                                        entityLabel: 'Gate Inward Entry',
                                        title: `Delete Gate Inward ${item.srNo}`,
                                        cascadeItems: [
                                          'Linked IQC Reports',
                                          'GRNs & Stock Batches',
                                          'Priorities & Job Cards',
                                          'MRNs, FPA, IPQC, OQC & PDI',
                                          'Packing Slips, Invoices & Outwards'
                                        ]
                                      })
                                    }
                                    className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                    title="Super Admin Cascade Delete Inward"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* MOBILE & TABLET VIEW (<1024px): Ultra-Clean Responsive Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredInward.length === 0 ? (
                  <div className="md:col-span-2 p-6 text-center text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-2">
                    <div>
                      {plantInwards.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                        ? 'Active search/filters se koi inward record match nahi hua.'
                        : 'Koi inward record nahi mila.'}
                    </div>
                    {plantInwards.length > 0 && (searchQuery.trim() || activeFilterCount > 0) && (
                      <button
                        type="button"
                        onClick={clearCurrentSearchAndFilters}
                        className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                      >
                        Clear Search &amp; Filters
                      </button>
                    )}
                  </div>
                ) : (
                  filteredInward.map((item, idx) => {
                    const isUnread = Boolean(item.srNo) && isGateRecordUnread(`INW:${item.srNo}`);
                    const breakdown = formatUnitBreakdown(
                      item.items && item.items.length > 0
                        ? item.items
                        : [{ quantity: item.quantity || 1, unit: item.unit || 'Pcs' }]
                    );
                    return (
                      <div key={item.srNo || idx} className="bg-[#fafafb] p-3 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                        {/* 4 Key Details: 1. Inward No, 2. Date, 3. Party Name, 4. Total Qty */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UnreadRecordDot show={isUnread} />
                            <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight truncate">
                              {item.srNo}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                            {formatDateDDMMYYYY(item.date)}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-[13px] text-[#17191c] truncate" title={item.partyName}>
                            {item.partyName}
                          </div>
                          <div className="font-mono font-bold text-[13px] text-[#17191c] shrink-0">
                            {breakdown.displayTotal}
                          </div>
                        </div>

                        {/* Actions Footer */}
                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openInwardDetails(item)}
                            className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadInwardPDF(item)}
                            className="h-8.5 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                            title="Download PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: 'INWARD',
                                  key: item.srNo,
                                  entityLabel: 'Gate Inward Entry',
                                  title: `Delete Gate Inward ${item.srNo}`,
                                  cascadeItems: [
                                    'Linked IQC Reports',
                                    'GRNs & Stock Batches',
                                    'Priorities & Job Cards',
                                    'MRNs, FPA, IPQC, OQC & PDI',
                                    'Packing Slips, Invoices & Outwards'
                                  ]
                                })
                              }
                              className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                              title="Super Admin Cascade Delete Inward"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <ScrollRemainingToast
                containerRef={inwardTableRef}
                totalCount={filteredInward.length}
                label="MORE INWARD RECORDS BELOW"
                position="bottom"
                className="hidden sm:flex"
              />
            </div>
          </div>
        )}

      {/* -------------------------------------------------------------------------- */}
      {/* TAB 2: MATERIAL OUTWARD REGISTER (CONCISE 4 KEY COLUMNS + MOBILE CARDS)    */}
      {/* -------------------------------------------------------------------------- */}
      {activeTab === 'OUTWARD' && (
        <div className="p-3 sm:p-4 space-y-4">

          {/* SECTION 0: STORES DISPATCHED FG QUEUE (1-CLICK SECURITY OUTWARD PASS) */}
          <div className="rounded-[18px] border border-[#ececec] bg-[#fafafb] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f2f2f3] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${pendingStoreDispatchedFgGroups.length > 0 ? 'bg-[#c09748] animate-pulse' : 'bg-[#a3a6af]'}`} />
                  <h2 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">
                    Stores Dispatched FG Lots — Ready for Gate Outward ({pendingStoreDispatchedFgGroups.length})
                  </h2>
                </div>
                <p className="text-[11px] text-[#777b86] mt-0.5">
                  Stores Incharge jab FG Stock se Dispatch karta hai, boxes &amp; quantities automatic yahan Security Gate Exit pass ke liye aati hain.
                </p>
              </div>
            </div>

            {pendingStoreDispatchedFgGroups.length === 0 ? (
              <div className="p-4 rounded-[16px] bg-[#fafafb] border border-dashed border-[#ececec] text-center text-xs text-[#777b86]">
                Abhi koi Store-dispatched FG truckload Security Outward pass ke liye pending nahi hai.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingStoreDispatchedFgGroups.map(group => (
                  <div
                    key={group.groupKey}
                    className="p-4 rounded-[20px] border border-[#f4e5be] bg-[#faf7ed]/60 hover:border-[#c09748] transition flex flex-col justify-between gap-3 shadow-2xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="font-mono text-[10px] font-bold text-[#8a6521] bg-[#faf3e0] px-2.5 py-0.5 rounded-full border border-[#f4e5be]">
                          {group.orderRef}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${group.pdiCleared ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' : 'bg-white text-[#777b86] border-[#ececec]'}`}>
                          {group.pdiCleared ? '✓ PDI Cleared' : 'OQC Cleared'}
                        </span>
                      </div>

                      <div>
                        <div className="font-bold text-xs text-[#17191c] truncate">{group.customer}</div>
                        <div className="text-[11px] text-[#777b86] line-clamp-2 mt-0.5">{group.modelsSummary}</div>
                      </div>

                      <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] flex items-center justify-between font-mono text-[11px]">
                        <span className="text-[#777b86]">
                          Boxes: <strong className="text-[#17191c]">{group.totalBoxes}</strong>
                        </span>
                        <span className="font-bold text-[#8a6521]">
                          {group.totalDispatchedQty.toLocaleString('en-IN')} Pcs
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenOutwardForFgGroup(group)}
                      className="w-full py-2 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Issue Outward Gate Pass →</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          {/* SECTION A: READY FOR OUTWARD DISPATCH QUEUE (LINKED TO INVOICES & ADVANCE PAYMENT GATING) */}
          <div className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f2f2f3] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#c09748] animate-pulse" />
                  <h2 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">
                    Ready for Outward Gate Clearance ({pendingDispatchInvoices.length} Invoiced Orders)
                  </h2>
                </div>
                <p className="text-[11px] text-[#777b86] mt-0.5">
                  Commercial invoices generated by Billing Desk ➔ Verify payment compliance & issue Gate Outward Pass.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-semibold">
                  Rule: 100% Payment Mandatory for New Clients
                </span>
              </div>
            </div>

            {pendingDispatchInvoices.length === 0 ? (
              <div className="p-4 rounded-[16px] bg-[#fafafb] border border-dashed border-[#ececec] text-center text-xs text-[#777b86]">
                All generated tax invoices have been cleared and dispatched through the security gate.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingDispatchInvoices.map(inv => {
                  const isNewClient = inv.clientType === 'NEW_CLIENT_ADVANCE' || inv.customer.toLowerCase().includes('1st-time') || inv.customer.toLowerCase().includes('new client');
                  const isPaymentCleared = inv.paymentStatus === 'Paid / Advance Verified' || (!isNewClient && inv.clientType !== 'NEW_CLIENT_ADVANCE');

                  return (
                    <div 
                      key={inv.invoiceNo}
                      className={`p-4 rounded-[20px] border transition flex flex-col justify-between gap-3 shadow-2xs ${
                        !isPaymentCleared 
                          ? 'bg-rose-50/40 border-rose-200' 
                          : 'bg-[#fafafb] border-[#ececec] hover:border-[#c09748]/50'
                      }`}
                    >
                      <div className="space-y-2">
                        {/* Top Badge */}
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-[#8a6521] bg-[#faf3e0] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                            {inv.invoiceNo}
                          </span>
                          {!isPaymentCleared ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold flex items-center gap-1 font-mono">
                              <Lock className="w-3 h-3 text-rose-700" />
                              PAYMENT BLOCKED
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-bold flex items-center gap-1 font-mono">
                              <CheckCircle2 className="w-3 h-3 text-[#c09748]" />
                              DISPATCH CLEARED
                            </span>
                          )}
                        </div>

                        {/* Customer & Qty */}
                        <div>
                          <div className="font-bold text-xs text-[#17191c] truncate">{inv.customer}</div>
                          <div className="text-[11px] text-[#777b86] flex items-center justify-between mt-0.5">
                            <span>WO: <strong className="font-mono text-[#17191c]">{inv.woNo}</strong></span>
                            <span className="font-mono font-bold text-[#8a6521]">{inv.totalBilledQty} pcs</span>
                          </div>
                        </div>

                        {/* Financial Amount & Policy Notice */}
                        <div className="p-2.5 rounded-[12px] bg-white border border-[#ececec] text-[11px] space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-[#777b86]">Invoice Total:</span>
                            <strong className="font-serif text-[#17191c]">₹{inv.grandTotal.toLocaleString('en-IN')}</strong>
                          </div>
                          {!isPaymentCleared ? (
                            <div className="text-[10px] text-rose-700 leading-snug font-medium pt-1 border-t border-rose-100">
                              ⚠️ <strong>New Client Policy:</strong> 100% advance payment required. Material exit is on hold at gate barrier.
                            </div>
                          ) : (
                            <div className="text-[10px] text-[#8a6521] leading-snug font-medium pt-1 border-t border-[#f4e5be]">
                              ✓ {isNewClient ? `Payment Verified (${inv.paymentRef || 'NEFT'})` : 'Regular OEM Credit (Net 30 Days)'}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Action */}
                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        {!isPaymentCleared ? (
                          <div className="w-full flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModalInvoice(inv);
                                setPaymentRefInput('');
                                setShowPaymentModal(true);
                              }}
                              className="flex-1 min-w-[140px] py-2 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                              title="Accounts or Director authorization to record payment and unlock gate pass"
                            >
                              <Unlock className="w-3.5 h-3.5 text-[#c09748]" />
                              <span>Verify Payment</span>
                            </button>
                            <span className="text-[10px] font-mono text-rose-700 font-bold px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 shrink-0">
                              Gate Locked
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenOutwardForInvoice(inv)}
                            className="w-full py-2 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Issue Outward Gate Pass →</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="space-y-3">
            <div className="relative">
              {/* DESKTOP VIEW (>=1024px): Dynamic viewport height down to bottom edge + View Details */}
              <div ref={outwardTableRef} className="hidden lg:block max-h-[calc(100dvh-225px)] overflow-y-auto no-scrollbar border border-[#ececec] rounded-[16px]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[20%]">PASS NO</th>
                      <th className="py-2.5 px-2.5 w-[14%]">DATE</th>
                      <th className="py-2.5 px-3 w-[29%]">CUSTOMER</th>
                      <th className="py-2.5 px-2.5 w-[15%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[22%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredOutward.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-[#777b86]">
                          {plantOutwards.length > 0 && (searchQuery.trim() || activeFilterCount > 0) ? (
                            <div className="space-y-2">
                              <div>Active search/filters se koi outward record match nahi hua.</div>
                              <button
                                type="button"
                                onClick={clearCurrentSearchAndFilters}
                                className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                              >
                                Clear Search &amp; Filters
                              </button>
                            </div>
                          ) : (
                            'Koi outward record nahi mila. "+ New Outward Gate Pass" button par click karke naya dispatch log karein.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredOutward.map((item, idx) => {
                        const outKey = `OUT:${item.gatePassNo || item.srNo}`;
                        const isUnread = isGateRecordUnread(outKey);
                        return (
                          <tr key={item.srNo || idx} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                              <div className="flex items-center gap-2 min-w-0">
                                <UnreadRecordDot show={isUnread} />
                                <span className="truncate">{item.gatePassNo || item.srNo}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                              {formatDateDDMMYYYY(item.date)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={item.partyName}>
                              {item.partyName}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                              {Number(item.quantity || 0).toLocaleString('en-IN')} {item.unit || 'Pcs'}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openOutwardDetails(item)}
                                  className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                                  title="View Full Verification Slip"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>View Details</span>
                                </button>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'OUTWARD',
                                        key: item.srNo,
                                        entityLabel: 'Material Outward Pass',
                                        title: `Delete Outward ${item.gatePassNo || item.srNo}`,
                                        cascadeItems: ['Material Outward Log Only']
                                      })
                                    }
                                    className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                    title="Super Admin Delete Outward"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* MOBILE & TABLET VIEW (<1024px): Ultra-Clean Responsive Cards (Identical to Inward cards) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredOutward.length === 0 ? (
                  <div className="md:col-span-2 p-6 text-center text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-2">
                    <div>
                      {plantOutwards.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                        ? 'Active search/filters se koi outward record match nahi hua.'
                        : 'Koi outward record nahi mila.'}
                    </div>
                    {plantOutwards.length > 0 && (searchQuery.trim() || activeFilterCount > 0) && (
                      <button
                        type="button"
                        onClick={clearCurrentSearchAndFilters}
                        className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                      >
                        Clear Search &amp; Filters
                      </button>
                    )}
                  </div>
                ) : (
                  filteredOutward.map((item, idx) => {
                    const outKey = `OUT:${item.gatePassNo || item.srNo}`;
                    const isUnread = isGateRecordUnread(outKey);
                    return (
                    <div key={item.srNo || idx} className="bg-[#fafafb] p-3 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                      {/* 4 Key Details: 1. Gate Pass No, 2. Date, 3. Party Name, 4. Total Qty */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} />
                          <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight truncate">
                            {item.gatePassNo || item.srNo}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(item.date)}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate" title={item.partyName}>
                          {item.partyName}
                        </div>
                        <div className="font-mono font-bold text-[13px] text-[#17191c] shrink-0">
                          {Number(item.quantity || 0).toLocaleString('en-IN')} {item.unit || 'Pcs'}
                        </div>
                      </div>

                      {/* Actions Footer */}
                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openOutwardDetails(item)}
                          className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadOutwardPDF(item)}
                          className="h-8.5 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {currentUser.role === 'SUPER_ADMIN' && (
                          <button
                            type="button"
                            onClick={() =>
                              openSuperAdminDeleteConfirm({
                                entityType: 'OUTWARD',
                                key: item.srNo,
                                entityLabel: 'Material Outward Pass',
                                title: `Delete Outward ${item.gatePassNo || item.srNo}`,
                                cascadeItems: ['Material Outward Log Only']
                              })
                            }
                            className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                            title="Super Admin Delete Outward"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                  })
                )}
              </div>

              {/* Floating scroll indicator toast on desktop table */}
              <ScrollRemainingToast
                containerRef={outwardTableRef}
                totalCount={filteredOutward.length}
                label="MORE OUTWARD RECORDS BELOW"
                position="bottom"
                className="hidden sm:flex"
              />
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* TAB 3: VEHICLE GATE PASSES                                                 */}
      {/* -------------------------------------------------------------------------- */}
      {activeTab === 'GATE_PASS' && (
        <div className="p-3 sm:p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="bg-[#fafafb] p-3 sm:p-4 rounded-[16px] border border-[#ececec]">
              <div className="text-[10.5px] sm:text-xs text-[#777b86] leading-tight">Active Passes</div>
              <div className="text-lg sm:text-2xl font-serif font-normal text-[#17191c] mt-1">
                {plantGatePasses.filter(p => p.status === 'Open').length}
              </div>
            </div>
            <div className="bg-white p-3 sm:p-5 rounded-[18px] sm:rounded-[20px] border border-[#ececec] shadow-xs">
              <div className="text-[10.5px] sm:text-xs text-[#777b86] leading-tight">Closed / Exited</div>
              <div className="text-lg sm:text-2xl font-serif font-normal text-[#17191c] mt-1">
                {plantGatePasses.filter(p => p.status === 'Closed').length}
              </div>
            </div>
            <div className="bg-white p-3 sm:p-5 rounded-[18px] sm:rounded-[20px] border border-[#ececec] shadow-xs">
              <div className="text-[10.5px] sm:text-xs text-[#777b86] leading-tight">Total Vehicles</div>
              <div className="text-lg sm:text-2xl font-serif font-normal text-[#c09748] mt-1">
                {plantGatePasses.length}
              </div>
            </div>
          </div>

          {filteredGatePasses.length === 0 ? (
            <div className="p-8 text-center text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-2">
              <div className="text-xs">
                {plantGatePasses.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                  ? 'Active search/filters se koi vehicle gate pass match nahi hua.'
                  : 'Is plant me abhi koi vehicle gate pass nahi hai.'}
              </div>
              {plantGatePasses.length > 0 && (searchQuery.trim() || activeFilterCount > 0) && (
                <button
                  type="button"
                  onClick={clearCurrentSearchAndFilters}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                >
                  Clear Search &amp; Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
              {filteredGatePasses.map((gp) => (
              <div key={gp.gatePassNo} className="bg-white rounded-[20px] sm:rounded-[24px] border border-[#ececec] p-4 sm:p-5 shadow-xs space-y-3.5 sm:space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-[#ececec]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <UnreadRecordDot show={gp.status === 'Open' && isGateRecordUnread(`PASS:${gp.gatePassNo}`)} title="Active open vehicle pass" />
                    <span className="font-mono font-semibold text-xs text-[#17191c]">{gp.gatePassNo}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                      gp.status === 'Open' 
                        ? 'bg-amber-50 text-amber-800 border border-amber-200' 
                        : 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                    }`}>
                      {gp.status}
                    </span>
                  </div>
                  <span className="text-xs text-[#777b86]">{gp.date}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="text-[#777b86] block text-[11px]">Vehicle No</span>
                    <span className="font-mono font-semibold text-[#17191c] break-words">{gp.vehicleNo}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[#777b86] block text-[11px]">Party / Driver</span>
                    <span className="font-normal text-[#17191c] break-words">{gp.driverName ? `${gp.driverName}${gp.driverPhone ? ` (${gp.driverPhone})` : ''}` : gp.partyName}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[#777b86] block text-[11px]">Purpose / Movement</span>
                    <span className="font-normal text-[#17191c] break-words">{gp.purpose || gp.movementType}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[#777b86] block text-[11px]">Material Item</span>
                    <span className="font-normal text-[#17191c] line-clamp-2 break-words">{gp.materialDescription || gp.itemDescription}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#ececec] flex items-center justify-between">
                  <div>
                    <div className="font-serif font-normal text-xl text-[#17191c]">{gp.qty} pcs</div>
                    <div className="text-[11px] text-[#777b86]">Officer: <strong className="text-[#17191c] font-medium">{gp.securityOfficer}</strong></div>
                  </div>
                </div>

                {gp.status === 'Open' ? (
                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                    {currentUser.role === 'SUPER_ADMIN' && (
                      <button
                        type="button"
                        onClick={() =>
                          openSuperAdminDeleteConfirm({
                            entityType: 'GATE_PASS',
                            key: gp.gatePassNo,
                            entityLabel: 'Vehicle Gate Pass',
                            title: `Delete Gate Pass ${gp.gatePassNo}`,
                            cascadeItems: ['Vehicle Gate Pass', 'Linked Material Outwards']
                          })
                        }
                        className="px-3.5 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        markGateRecordSeen(`PASS:${gp.gatePassNo}`);
                        updateGatePassStatus(gp.gatePassNo, 'Closed');
                      }}
                      className="flex items-center justify-center px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-medium transition cursor-pointer shadow-xs w-full sm:w-auto"
                    >
                      Confirm Physical Exit & Close Pass
                    </button>
                  </div>
                ) : currentUser.role === 'SUPER_ADMIN' ? (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'GATE_PASS',
                          key: gp.gatePassNo,
                          entityLabel: 'Vehicle Gate Pass',
                          title: `Delete Gate Pass ${gp.gatePassNo}`,
                          cascadeItems: ['Vehicle Gate Pass', 'Linked Material Outwards']
                        })
                      }
                      className="px-3.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Pass</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* TAB 4: FINAL PARTIES (CLEAN CUSTOMER / VENDOR 2-TAB 4-COLUMN LIST)         */}
      {/* -------------------------------------------------------------------------- */}
      {activeTab === 'MASTER_DIRECTORY' && (() => {
        const activeList =
          finalPartiesTab === 'CUSTOMER'
            ? filteredFinalisedCustomers.map(c => ({
                id: c.id,
                name: c.customerName,
                plant: c.plant,
                contactPerson: c.contactPerson,
                phone: c.phone,
                gstNo: c.gstNo,
                materials: c.materials,
                updatedAt: c.updatedAt
              }))
            : filteredFinalisedVendors.map(v => ({
                id: v.id,
                name: v.vendorName,
                plant: v.plant,
                contactPerson: v.contactPerson,
                phone: v.phone,
                gstNo: v.gstNo,
                materials: v.materials,
                updatedAt: v.updatedAt
              }));
        const totalForTab =
          finalPartiesTab === 'CUSTOMER' ? plantFinalisedCustomers.length : plantFinalisedVendors.length;
        const kindLabel = finalPartiesTab === 'CUSTOMER' ? 'Customer' : 'Vendor';

        return (
          <div className="p-3 sm:p-4 space-y-3">
            {activeList.length === 0 ? (
              <div className="p-8 text-center bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
                <Building2 className="w-8 h-8 text-[#979799] mx-auto" />
                <p className="font-serif text-base text-[#17191c]">
                  {totalForTab === 0 ? `No Final ${kindLabel}s Added Yet` : `No Matching ${kindLabel}s Found`}
                </p>
                {totalForTab > 0 ? (
                  <button
                    type="button"
                    onClick={clearCurrentSearchAndFilters}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                  >
                    Clear Search &amp; Filters
                  </button>
                ) : isHigherAuthority ? (
                  <button
                    type="button"
                    onClick={() => openNewPartyCatalogModal(finalPartiesTab)}
                    className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add {kindLabel}</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                {/* DESKTOP TABLE VIEW (4 Main Details + View Details & Super Admin Delete) */}
                <div className="hidden lg:block max-h-[calc(100dvh-210px)] overflow-y-auto no-scrollbar border border-[#ececec] rounded-[16px]">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3.5 w-[31%]">
                          {finalPartiesTab === 'CUSTOMER' ? 'CUSTOMER NAME' : 'VENDOR NAME'}
                        </th>
                        <th className="py-2.5 px-3 w-[22%]">CONTACT / PHONE</th>
                        <th className="py-2.5 px-3 w-[18%]">APPROVED ITEMS</th>
                        <th className="py-2.5 px-3 w-[13%]">UPDATED</th>
                        <th className="py-2.5 px-3.5 w-[16%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {activeList.map(entry => {
                        const contactText = entry.contactPerson || entry.phone || 'Direct / Standard';
                        return (
                          <tr key={entry.id} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-[13px] text-[#17191c] truncate" title={entry.name}>
                                  {entry.name}
                                </span>
                                {entry.plant && entry.plant !== 'ALL' && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                                    {entry.plant}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-xs text-[#777b86] truncate" title={contactText}>
                              {contactText}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-mono font-bold">
                                {entry.materials.length} Material{entry.materials.length === 1 ? '' : 's'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[#777b86] whitespace-nowrap">
                              {entry.updatedAt ? formatDateDDMMYYYY(entry.updatedAt) : '-'}
                            </td>
                            <td className="py-2.5 px-3.5 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDirectoryEntry({ kind: finalPartiesTab, ...entry })}
                                  className="px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>View Details</span>
                                </button>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Delete Final ${kindLabel} "${entry.name}"?`)) {
                                        if (finalPartiesTab === 'VENDOR') deleteFinalisedVendor(entry.id);
                                        else deleteFinalisedCustomer(entry.id);
                                      }
                                    }}
                                    className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                    title={`Super Admin Delete ${kindLabel}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE & TABLET VIEW (<1024px): Clean 3-Row Responsive Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 lg:hidden">
                  {activeList.map(entry => {
                    const contactText = entry.contactPerson || entry.phone || 'Direct / Standard';
                    return (
                      <div key={entry.id} className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-[13px] text-[#17191c] truncate" title={entry.name}>
                              {entry.name}
                            </span>
                            {entry.plant && entry.plant !== 'ALL' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                                {entry.plant}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                            {entry.updatedAt ? formatDateDDMMYYYY(entry.updatedAt) : '-'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#777b86] truncate">{contactText}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10.5px] font-mono font-bold shrink-0">
                            {entry.materials.length} Material{entry.materials.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedDirectoryEntry({ kind: finalPartiesTab, ...entry })}
                            className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete Final ${kindLabel} "${entry.name}"?`)) {
                                  if (finalPartiesTab === 'VENDOR') deleteFinalisedVendor(entry.id);
                                  else deleteFinalisedCustomer(entry.id);
                                }
                              }}
                              className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                              title={`Super Admin Delete ${kindLabel}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* PLANNED VIEW DETAILS MODAL FOR MASTER CUSTOMER / VENDOR CATALOG */}
      {selectedDirectoryEntry && (() => {
        const isCustCatalog = selectedDirectoryEntry.kind === 'CUSTOMER';
        const dirColumns: RecordDetailTableColumn[] = [
          { key: 'idx', label: '#', align: 'center', widthClass: 'w-12', mono: true },
          { key: 'materialName', label: isCustCatalog ? 'Material / Part Name' : 'Chemical / Material Name' },
          ...(isCustCatalog ? [{ key: 'itemCode', label: 'Item Code', mono: true }] : []),
          { key: 'materialType', label: isCustCatalog ? 'Classification' : 'Chemical Type', emphasis: 'muted' },
          { key: 'defaultUnit', label: 'Default Unit', align: 'right', mono: true, emphasis: 'gold' }
        ];
        const dirRows: RecordDetailTableRow[] = selectedDirectoryEntry.materials.map((mat, idx) => {
          const typeLabel = getMaterialTypeLabel(mat.materialType);
          return {
            id: mat.id || `${mat.materialName}-${idx}`,
            cells: {
              idx: idx + 1,
              materialName: mat.materialName,
              itemCode: mat.itemCode || '-',
              materialType: typeLabel,
              defaultUnit: mat.defaultUnit
            },
            mobileTitle: mat.materialName,
            mobileSubcode: `${isCustCatalog && mat.itemCode ? `Code: ${mat.itemCode} • ` : ''}${typeLabel}`,
            mobileQty: mat.defaultUnit
          };
        });

        const dirActions: RecordDetailAction[] = [];
        if (isHigherAuthority) {
          dirActions.push({
            label: 'Edit Catalog',
            icon: <Edit className="w-3.5 h-3.5" />,
            variant: 'gold',
            onClick: () => {
              const target = selectedDirectoryEntry;
              setSelectedDirectoryEntry(null);
              openEditPartyCatalogModal(target.kind, target);
            }
          });
        }
        if (currentUser.role === 'SUPER_ADMIN') {
          dirActions.push({
            label: `Delete ${selectedDirectoryEntry.kind === 'VENDOR' ? 'Vendor' : 'Customer'}`,
            icon: <Trash2 className="w-3.5 h-3.5" />,
            variant: 'danger',
            onClick: () => {
              const kindName = selectedDirectoryEntry.kind === 'VENDOR' ? 'Vendor' : 'Customer';
              if (window.confirm(`Delete Finalised ${kindName} "${selectedDirectoryEntry.name}"?`)) {
                if (selectedDirectoryEntry.kind === 'VENDOR') deleteFinalisedVendor(selectedDirectoryEntry.id);
                else deleteFinalisedCustomer(selectedDirectoryEntry.id);
                setSelectedDirectoryEntry(null);
              }
            }
          });
        }

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedDirectoryEntry(null)}
            refNo={selectedDirectoryEntry.id}
            title={
              selectedDirectoryEntry.kind === 'CUSTOMER'
                ? 'Approved Customer Catalog'
                : 'Approved Vendor Catalog'
            }
            statusBadge={{
              label: `${selectedDirectoryEntry.materials.length} Approved Material${selectedDirectoryEntry.materials.length === 1 ? '' : 's'}`,
              tone: 'gold'
            }}
            badges={[
              {
                label:
                  selectedDirectoryEntry.plant && selectedDirectoryEntry.plant !== 'ALL'
                    ? `${selectedDirectoryEntry.plant} Unit`
                    : 'All Units',
                tone: 'neutral'
              },
              {
                label: selectedDirectoryEntry.kind === 'CUSTOMER' ? 'Customer Material' : 'Vendor Material',
                tone: 'neutral'
              }
            ]}
            heroSlots={[
              {
                label: selectedDirectoryEntry.kind === 'CUSTOMER' ? 'Customer Name' : 'Vendor Name',
                value: selectedDirectoryEntry.name
              },
              {
                label: 'Plant Scope',
                value:
                  selectedDirectoryEntry.plant && selectedDirectoryEntry.plant !== 'ALL'
                    ? selectedDirectoryEntry.plant
                    : 'All Plants',
                tone: 'gold'
              },
              {
                label: 'GST No.',
                value: selectedDirectoryEntry.gstNo || '-',
                mono: true
              },
              {
                label: 'Last Updated',
                value: selectedDirectoryEntry.updatedAt ? formatDateDDMMYYYY(selectedDirectoryEntry.updatedAt) : '-',
                mono: true
              }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Contact Person', value: selectedDirectoryEntry.contactPerson || 'Not Specified' },
              { label: 'Phone Number', value: selectedDirectoryEntry.phone || 'Not Specified', mono: true },
              {
                label: 'Approved Items',
                value: `${selectedDirectoryEntry.materials.length} Material(s)`,
                tone: 'gold',
                mono: true
              }
            ]}
            tableTitle={`Approved Materials (${selectedDirectoryEntry.materials.length})`}
            columns={dirColumns}
            rows={dirRows}
            actions={dirActions}
          />
        );
      })()}
      </div>

      {/* -------------------------------------------------------------------------- */}
      {/* POPUP MODAL: INWARD VIEW DETAILS (UNIVERSAL PK-OS DETAILS TEMPLATE)        */}
      {/* -------------------------------------------------------------------------- */}
      {selectedInward && (() => {
        const breakdown = formatUnitBreakdown(
          selectedInward.items && selectedInward.items.length > 0
            ? selectedInward.items
            : [{ quantity: selectedInward.quantity || 1, unit: selectedInward.unit || 'Pcs' }]
        );
        const hasGrn = Boolean(selectedInward.grnNo && !selectedInward.grnNo.includes('Pending'));
        const isVendorView = selectedInward.materialCategory === 'Internal Company';
        const rawItems: InwardMaterialLineItem[] =
          selectedInward.items && selectedInward.items.length > 0
            ? selectedInward.items
            : [
                {
                  id: '1',
                  itemCode: '',
                  materialName: selectedInward.descriptionOfMaterial || '',
                  quantity: selectedInward.quantity || 1,
                  unit: (selectedInward.unit && selectedInward.unit !== 'Mixed' ? selectedInward.unit : 'Pcs') as InwardMaterialLineItem['unit']
                }
              ];
        const cleanVal = (v?: string) => {
          const t = (v || '').trim();
          return t && t.toUpperCase() !== 'N/A' ? t : '';
        };
        const hasValidCustomerCode = !isVendorView && rawItems.some(it => Boolean(cleanVal(it.itemCode)));
        const hasValidVendorBatch = isVendorView && rawItems.some(it => Boolean(cleanVal(it.batchNo) || cleanVal(it.itemCode)));
        const iqcCompleted = Boolean(selectedInward.iqcStatus && selectedInward.iqcStatus !== 'Pending');
        const inwardAccess = getInwardCorrectionAccess(currentUser.role, {
          stage: 'GATE_INWARD',
          iqcCompleted,
          hasGrn,
          gateCorrectionUsed: selectedInward.gateCorrectionUsed,
          gateCorrectionCount: selectedInward.gateCorrectionCount,
          iqcCorrectionCount: selectedInward.iqcCorrectionCount
        });

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR NO.', align: 'center', widthClass: 'w-14', mono: true, emphasis: 'muted' },
          ...(hasValidCustomerCode ? [{ key: 'code', label: 'ITEM CODE', align: 'left' as const, widthClass: 'w-32', mono: true }] : []),
          ...(hasValidVendorBatch ? [{ key: 'batch', label: 'BATCH NO.', align: 'left' as const, widthClass: 'w-32', mono: true }] : []),
          { key: 'desc', label: 'MATERIAL DESCRIPTION', align: 'left' },
          { key: 'qty', label: 'QUANTITY', align: 'center', widthClass: 'w-28', mono: true, emphasis: 'gold' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' },
        ];

        const rows: RecordDetailTableRow[] = rawItems.map((it, idx) => {
          const itemCodeText = cleanVal(it.itemCode) || '-';
          const batchText = cleanVal(it.batchNo) || cleanVal(it.itemCode) || '-';
          return {
            id: it.id || String(idx + 1),
            cells: {
              sr: idx + 1,
              code: itemCodeText,
              batch: batchText,
              desc: it.materialName,
              qty: Number(it.quantity || 0).toLocaleString('en-IN'),
              unit: it.unit,
            },
            mobileTitle: it.materialName,
            mobileSubcode: isVendorView
              ? (batchText !== '-' ? `Batch: ${batchText}` : undefined)
              : (itemCodeText !== '-' ? `Item Code: ${itemCodeText}` : undefined),
            mobileQty: `${Number(it.quantity || 0).toLocaleString('en-IN')} ${it.unit}`,
          };
        });

        const footerSummaryRows: RecordDetailFooterRow[] = breakdown.isSingleUnit
          ? [{ label: 'Total Quantity Received', qty: breakdown.totalQty.toLocaleString('en-IN'), unit: breakdown.primaryUnit, highlighted: true }]
          : [
              ...breakdown.multiItemUnitTotals.map(u => ({
                label: `Sub-Total (${u.unit} • ${u.itemCount} items)`,
                qty: u.quantity.toLocaleString('en-IN'),
                unit: u.unit,
              })),
              {
                label: `Consolidated Total (${rawItems.length} Line Items)`,
                qty: `${rawItems.length} Items`,
                unit: 'Various',
                highlighted: true,
              },
            ];

        const latestCorrection =
          selectedInward.correctionHistory && selectedInward.correctionHistory.length > 0
            ? selectedInward.correctionHistory[selectedInward.correctionHistory.length - 1]
            : undefined;

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedInward(null)}
            refNo={selectedInward.srNo}
            title="Gate Inward Verification Slip"
            statusBadge={{
              label: hasGrn ? `GRN: ${selectedInward.grnNo}` : 'Pending GRN',
              tone: hasGrn ? 'gold' : 'amber',
            }}
            badges={[
              { label: `${selectedInward.plant} Unit`, tone: 'neutral' },
              { label: formatMaterialOwnership(selectedInward.materialCategory), tone: 'neutral' },
              ...(latestCorrection
                ? [
                    {
                      label:
                        latestCorrection.stage === 'IQC Inspection'
                          ? `Updated by IQC Team (${latestCorrection.correctedBy})`
                          : `Gate Corrected (${latestCorrection.correctedBy})`,
                      tone: 'gold' as const
                    }
                  ]
                : [])
            ]}
            heroSlots={[
              { label: selectedInward.materialCategory === 'Internal Company' ? 'Vendor Name' : 'Customer Name', value: selectedInward.partyName },
              { label: 'Challan No.', value: selectedInward.challanNo || '-', tone: 'gold', mono: true },
              { label: 'Challan Date', value: formatDateDDMMYYYY(selectedInward.challanDate || selectedInward.date), mono: true },
              { label: 'Received Date', value: formatDateDDMMYYYY(selectedInward.receivingDate || selectedInward.date), mono: true },
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              {
                label: 'Gate In Time',
                value: selectedInward.inTime || '10:30 AM',
                mono: true,
              },
              {
                label: 'Vehicle No.',
                value: selectedInward.vehicleNo || '-',
                mono: true,
              },
              {
                label: 'Transporter',
                value: selectedInward.transporter || 'N/A',
              },
              {
                label: 'Total Boxes',
                value:
                  selectedInward.totalBoxes && selectedInward.totalBoxes !== 'N/A'
                    ? `${selectedInward.totalBoxes} Boxes`
                    : selectedInward.totalBoxes === 'N/A'
                      ? 'N/A'
                      : `${rawItems.length} Item(s)`,
                mono: true,
              },
              {
                label: 'Monthly Lot',
                value: selectedInward.monthlyLotNo ? `Lot ${selectedInward.monthlyLotNo}` : '-',
                mono: true,
              },
              {
                label: 'IQC Status',
                value: selectedInward.iqcStatus || 'Pending IQC',
                tone:
                  selectedInward.iqcStatus === 'Accepted'
                    ? 'gold'
                    : selectedInward.iqcStatus === 'Hold'
                      ? 'amber'
                      : selectedInward.iqcStatus === 'Rejected'
                        ? 'rose'
                        : 'default',
              },
            ]}
            tableTitle={`Material Line Items (${rawItems.length} ${rawItems.length === 1 ? 'Item' : 'Items'})`}
            columns={columns}
            rows={rows}
            footerSummaryRows={footerSummaryRows}
            signoffs={[
              {
                label: 'Received By (Store)',
                value: selectedInward.receivedBy || 'Manoj Tiwari (Store Dept)',
              },
              {
                label: 'Verified By (Security)',
                value: selectedInward.securitySignature || 'Ram Singh (Gate Security)',
              },
            ]}
            remarksLabel="Remarks"
            remarks={selectedInward.remarks || 'Boxes intact, physical seal verified at gate barrier.'}
            actions={[
              {
                label: 'Email Pass',
                icon: <Mail className="w-3.5 h-3.5 text-[#c09748]" />,
                onClick: () => setEmailModalPayload(composeGatePassEmailDraft(selectedInward)),
                variant: 'gold',
                title: 'Compose and Email Inward Gate Pass to Party',
              },
              {
                label: 'Download PDF',
                icon: <Download className="w-3.5 h-3.5 text-[#c09748]" />,
                onClick: () => downloadInwardPDF(selectedInward),
                variant: 'primary',
              },
              {
                label: 'Print',
                icon: <Printer className="w-3.5 h-3.5" />,
                onClick: () => window.print(),
                variant: 'secondary',
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete Inward',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      title: 'Super Admin Cascade Delete',
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'INWARD',
                          key: selectedInward.srNo,
                          entityLabel: 'Gate Inward Entry',
                          title: `Delete Gate Inward ${selectedInward.srNo}`,
                          cascadeItems: [
                            'Linked IQC Reports',
                            'GRNs & Stock Batches',
                            'Priorities & Job Cards',
                            'MRNs, FPA, IPQC, OQC & PDI',
                            'Packing Slips, Invoices & Outwards'
                          ],
                          onAfterDelete: () => setSelectedInward(null)
                        })
                    }
                  ]
                : []),
            ]}
          >
            <div className="space-y-3">
              {!iqcCompleted && !hasGrn && (
              <div className="bg-[#fafafb] border border-[#ececec] rounded-[16px] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    {inwardAccess.allowed ? (
                      <Edit className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#777b86] shrink-0" />
                    )}
                    <span className="text-xs font-bold text-[#17191c]">
                      {inwardAccess.allowed
                        ? 'Wrong Entry? 1-Time Gate Inward Fix'
                        : 'Gate Inward Correction Locked'}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                      {inwardAccess.allowed
                        ? `${inwardAccess.remainingCount}/${inwardAccess.maxCount} Gate Edit Left (Pre-IQC)`
                        : `${inwardAccess.usedCount}/${inwardAccess.maxCount} Gate Used${iqcCompleted ? ' • IQC Done' : ''}`}
                    </span>
                  </div>
                  {inwardAccess.allowed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditInwardFeedback(null);
                        if (!editInwardOpen) {
                          setEditInwardDraft({
                            partyName: selectedInward.partyName || '',
                            materialCategory: selectedInward.materialCategory || 'Party Material',
                            challanNo: selectedInward.challanNo || '',
                            challanDate: selectedInward.challanDate || '',
                            receivingDate: selectedInward.receivingDate || selectedInward.date || '',
                            vehicleNo: selectedInward.vehicleNo || '',
                            transporter: selectedInward.transporter || '',
                            totalBoxes: selectedInward.totalBoxes || '',
                            remarks: selectedInward.remarks || '',
                            items: rawItems.map(it => ({ ...it })),
                            reason: ''
                          });
                        }
                        setEditInwardOpen(prev => !prev);
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer"
                    >
                      {editInwardOpen
                        ? 'Cancel Edit'
                        : `Edit Inward (${inwardAccess.remainingCount}/${inwardAccess.maxCount} Left)`}
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#777b86]">
                      {inwardAccess.reasonIfLocked}
                    </span>
                  )}
                </div>

                {editInwardFeedback && (
                  <div
                    className={`text-[11px] px-3 py-2 rounded-[12px] border ${
                      editInwardFeedback.ok
                        ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {editInwardFeedback.msg}
                  </div>
                )}

                {editInwardOpen && editInwardDraft && inwardAccess.allowed && (
                  <div className="pt-3 border-t border-[#ececec] space-y-3">
                    {inwardAccess.isOneTimeGateFix && (
                      <div className="px-3 py-2 rounded-[12px] bg-[#faf3e0]/70 border border-[#f4e5be] text-[11px] text-[#8a6521]">
                        Gate Security ko sirf <strong>1 baar</strong> galti theek karne ka chance milta hai (jab tak IQC Pending hai). Save karne ke baad aage koi change IQC / QA Inspector hi karega.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-4 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Ownership *
                        </label>
                        <div className="grid grid-cols-2 p-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] h-9">
                          {(
                            [
                              { value: 'Party Material', label: 'Customer' },
                              { value: 'Internal Company', label: 'Vendor' }
                            ] as const
                          ).map(opt => {
                            const active = editInwardDraft.materialCategory === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  setEditInwardDraft(prev => {
                                    if (!prev || prev.materialCategory === opt.value) return prev;
                                    return {
                                      ...prev,
                                      materialCategory: opt.value,
                                      partyName: '',
                                      items: prev.items.map(it => ({ ...it, materialName: '', itemCode: '' }))
                                    };
                                  })
                                }
                                className={`rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                  active ? 'bg-white text-[#17191c] shadow-2xs' : 'text-[#777b86]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          {editInwardDraft.materialCategory === 'Internal Company' ? 'Vendor Name *' : 'Customer Name *'}
                        </label>
                        <SmartSuggestInput
                          key={`edit-inward-party-${editInwardDraft.materialCategory}`}
                          value={editInwardDraft.partyName}
                          onChange={val =>
                            setEditInwardDraft(prev => (prev ? { ...prev, partyName: val } : null))
                          }
                          onSelectOption={opt =>
                            setEditInwardDraft(prev => (prev ? { ...prev, partyName: opt.label } : null))
                          }
                          options={
                            editInwardDraft.materialCategory === 'Internal Company'
                              ? plantFinalisedVendors.map(v => ({
                                  value: v.id,
                                  label: v.vendorName,
                                  sublabel: v.materials.map(m => m.materialName).slice(0, 3).join(', '),
                                  badge: `${v.materials.length} Items`
                                }))
                              : customerSuggestOptions
                          }
                          placeholder={
                            editInwardDraft.materialCategory === 'Internal Company'
                              ? 'Search & select approved vendor...'
                              : 'Search or type Customer Name...'
                          }
                          className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Challan / Invoice No *
                        </label>
                        <input
                          type="text"
                          value={editInwardDraft.challanNo}
                          onChange={e =>
                            setEditInwardDraft(prev => (prev ? { ...prev, challanNo: e.target.value } : null))
                          }
                          className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Challan Date
                        </label>
                        <PaintkingDatePicker
                          value={editInwardDraft.challanDate}
                          onChange={val =>
                            setEditInwardDraft(prev => (prev ? { ...prev, challanDate: val } : null))
                          }
                          placeholder="DD-MM-YYYY"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Receiving Date
                        </label>
                        <PaintkingDatePicker
                          value={editInwardDraft.receivingDate}
                          onChange={val =>
                            setEditInwardDraft(prev => (prev ? { ...prev, receivingDate: val } : null))
                          }
                          placeholder="DD-MM-YYYY"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Vehicle No *
                        </label>
                        <input
                          type="text"
                          maxLength={13}
                          value={editInwardDraft.vehicleNo}
                          onChange={e =>
                            setEditInwardDraft(prev =>
                              prev ? { ...prev, vehicleNo: formatIndianVehicleNumber(e.target.value, prev.vehicleNo) } : null
                            )
                          }
                          placeholder="MH-04-AB-1234"
                          className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-mono uppercase text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Transporter
                        </label>
                        <SmartSuggestInput
                          value={editInwardDraft.transporter}
                          onChange={val =>
                            setEditInwardDraft(prev => (prev ? { ...prev, transporter: val } : null))
                          }
                          onSelectOption={opt =>
                            setEditInwardDraft(prev => (prev ? { ...prev, transporter: opt.label } : null))
                          }
                          options={transporterSuggestOptions}
                          placeholder="Search Indian Transporter / Courier..."
                          emptyHint="Custom transporter — type name directly."
                          className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Boxes / Cartons
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={editInwardDraft.totalBoxes}
                          onChange={e =>
                            setEditInwardDraft(prev =>
                              prev ? { ...prev, totalBoxes: e.target.value.replace(/\D/g, '') } : null
                            )
                          }
                          placeholder="e.g. 5"
                          className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#777b86]">
                          Material Line Items ({editInwardDraft.items.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditInwardDraft(prev =>
                              prev
                                ? {
                                    ...prev,
                                    items: [
                                      ...prev.items,
                                      {
                                        id: String(Date.now()),
                                        itemCode: '',
                                        materialName: '',
                                        quantity: 1,
                                        unit: 'Pcs',
                                        batchNo: ''
                                      }
                                    ]
                                  }
                                : null
                            )
                          }
                          className="px-2.5 py-1 rounded-full bg-white hover:bg-[#f2f2f3] border border-[#dcdfe4] text-[10.5px] font-semibold text-[#17191c] flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add Item
                        </button>
                      </div>

                      <div className="space-y-2 p-1">
                        {(() => {
                          const isVendorEdit = editInwardDraft.materialCategory === 'Internal Company';
                          const editCatalogParty = findInwardPartyInCatalog(
                            editInwardDraft.materialCategory,
                            editInwardDraft.partyName
                          );
                          const editCatalogMaterials = editCatalogParty?.materials || [];
                          return editInwardDraft.items.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-[14px] border border-[#ececec]"
                            >
                              <div className="sm:col-span-4">
                                <SmartSuggestInput
                                  required
                                  value={item.materialName}
                                  onChange={val =>
                                    setEditInwardDraft(prev =>
                                      prev
                                        ? {
                                            ...prev,
                                            items: prev.items.map((it, i) =>
                                              i === idx ? { ...it, materialName: val } : it
                                            )
                                          }
                                        : null
                                    )
                                  }
                                  onSelectOption={opt => {
                                    const mat = resolveCatalogMaterialSelection(editCatalogMaterials, opt);
                                    setEditInwardDraft(prev =>
                                      prev
                                        ? {
                                            ...prev,
                                            items: prev.items.map((it, i) =>
                                              i === idx
                                                ? {
                                                    ...it,
                                                    materialName: mat?.materialName || opt.label,
                                                    itemCode: isVendorEdit
                                                      ? it.batchNo || ''
                                                      : mat
                                                        ? mat.itemCode || ''
                                                        : it.itemCode || '',
                                                    materialType: mat?.materialType || it.materialType,
                                                    unit: mat?.defaultUnit || it.unit
                                                  }
                                                : it
                                            )
                                          }
                                        : null
                                    );
                                  }}
                                  options={toCatalogSuggestOptions(editCatalogMaterials)}
                                  placeholder={isVendorEdit ? 'Search or type Chemical *' : 'Search or type Material *'}
                                  className="w-full h-8.5 px-2.5 bg-[#fafafb] border border-[#e5e7eb] rounded-[10px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                {isVendorEdit ? (
                                  <input
                                    type="text"
                                    required
                                    value={item.batchNo || ''}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setEditInwardDraft(prev =>
                                        prev
                                          ? {
                                              ...prev,
                                              items: prev.items.map((it, i) =>
                                                i === idx ? { ...it, batchNo: val, itemCode: val } : it
                                              )
                                            }
                                          : null
                                      );
                                    }}
                                    placeholder="Batch No *"
                                    className="w-full h-8.5 px-2.5 bg-[#fafafb] border border-[#e5e7eb] rounded-[10px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                  />
                                ) : (
                                  <input
                                    type="text"
                                    value={item.itemCode || ''}
                                    onChange={e =>
                                      setEditInwardDraft(prev =>
                                        prev
                                          ? {
                                              ...prev,
                                              items: prev.items.map((it, i) =>
                                                i === idx ? { ...it, itemCode: e.target.value } : it
                                              )
                                            }
                                          : null
                                      )
                                    }
                                    placeholder="Item Code"
                                    className="w-full h-8.5 px-2.5 bg-[#fafafb] border border-[#e5e7eb] rounded-[10px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                  />
                                )}
                              </div>
                            <div className="sm:col-span-2">
                              <input
                                type="number"
                                min={1}
                                value={item.quantity || ''}
                                onChange={e =>
                                  setEditInwardDraft(prev =>
                                    prev
                                      ? {
                                          ...prev,
                                          items: prev.items.map((it, i) =>
                                            i === idx ? { ...it, quantity: Number(e.target.value) || 0 } : it
                                          )
                                        }
                                      : null
                                  )
                                }
                                placeholder="Qty *"
                                className="w-full h-8.5 px-2.5 bg-[#fafafb] border border-[#e5e7eb] rounded-[10px] text-xs font-mono font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <PKDropdown
                                compact
                                value={item.unit || 'Pcs'}
                                onChange={val =>
                                  setEditInwardDraft(prev =>
                                    prev
                                      ? {
                                          ...prev,
                                          items: prev.items.map((it, i) =>
                                            i === idx ? { ...it, unit: val as InwardMaterialLineItem['unit'] } : it
                                          )
                                        }
                                      : null
                                  )
                                }
                                options={PORTAL_UNIT_OPTIONS.map(u => ({ value: u, label: u }))}
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                disabled={editInwardDraft.items.length <= 1}
                                onClick={() =>
                                  setEditInwardDraft(prev =>
                                    prev
                                      ? { ...prev, items: prev.items.filter((_, i) => i !== idx) }
                                      : null
                                  )
                                }
                                title="Remove line item"
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[#979799] hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ));
                        })()}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-1">
                      <div className="sm:col-span-9 space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">
                          Correction Reason (Audit Log) *
                        </label>
                        <input
                          type="text"
                          value={editInwardDraft.reason}
                          onChange={e =>
                            setEditInwardDraft(prev => (prev ? { ...prev, reason: e.target.value } : null))
                          }
                          placeholder="e.g. Typing mistake at gate: Qty 499->500, Unit Litres->Pcs"
                          className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (!editInwardDraft.partyName.trim() || !editInwardDraft.challanNo.trim() || !editInwardDraft.vehicleNo.trim()) {
                              setEditInwardFeedback({
                                ok: false,
                                msg: 'Customer/Vendor Name, Challan No, and Vehicle No are required.'
                              });
                              return;
                            }
                            if (editInwardDraft.materialCategory === 'Internal Company') {
                              const editVendor = findInwardPartyInCatalog('Internal Company', editInwardDraft.partyName);
                              if (!editVendor) {
                                setEditInwardFeedback({
                                  ok: false,
                                  msg: 'Select a valid Finalised Vendor from Master Directory.'
                                });
                                return;
                              }
                              if (editVendor.materials.length > 0) {
                                const invalidEditMat = editInwardDraft.items.find(
                                  it =>
                                    !editVendor.materials.some(
                                      vm => vm.materialName.trim().toLowerCase() === it.materialName.trim().toLowerCase()
                                    )
                                );
                                if (invalidEditMat) {
                                  setEditInwardFeedback({
                                    ok: false,
                                    msg: `Material "${invalidEditMat.materialName || 'Empty'}" must be selected from ${editVendor.partyName}'s approved catalog.`
                                  });
                                  return;
                                }
                              }
                            }
                            const res = correctMaterialInward({
                              inwardSrNo: selectedInward.srNo,
                              partyName: editInwardDraft.partyName,
                              materialCategory: editInwardDraft.materialCategory,
                              challanNo: naIfEmpty(editInwardDraft.challanNo),
                              challanDate: editInwardDraft.challanDate,
                              receivingDate: editInwardDraft.receivingDate,
                              vehicleNo: naIfEmpty(editInwardDraft.vehicleNo),
                              transporter: naIfEmpty(editInwardDraft.transporter),
                              totalBoxes: naIfEmpty(editInwardDraft.totalBoxes),
                              remarks: naIfEmpty(editInwardDraft.remarks),
                              items: editInwardDraft.items.map(it => {
                                const isVendorEditSave = editInwardDraft.materialCategory === 'Internal Company';
                                const vendorBatchVal = naIfEmpty(it.batchNo);
                                return {
                                  ...it,
                                  itemCode: isVendorEditSave ? vendorBatchVal : naIfEmpty(it.itemCode),
                                  batchNo: isVendorEditSave ? vendorBatchVal : 'N/A'
                                };
                              }),
                              reason: editInwardDraft.reason
                            });
                            if (!res.success || !res.updatedInward) {
                              setEditInwardFeedback({
                                ok: false,
                                msg: res.error || 'Could not save Inward correction.'
                              });
                              return;
                            }
                            setSelectedInward(res.updatedInward);
                            setEditInwardOpen(false);
                            setEditInwardDraft(null);
                            setEditInwardFeedback({
                              ok: true,
                              msg: inwardAccess.isOneTimeGateFix
                                ? 'Inward updated & 1-time Gate correction logged. Further changes go through IQC.'
                                : 'Inward corrected & synced with full timestamped audit trail.'
                            });
                          }}
                          className="w-full h-9 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer"
                        >
                          Save Correction
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              )}

              <InwardCorrectionHistoryPanel
                originalSnapshot={selectedInward.originalSnapshot}
                correctionHistory={selectedInward.correctionHistory}
              />
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* -------------------------------------------------------------------------- */}
      {/* POPUP MODAL: OUTWARD VIEW DETAILS (UNIVERSAL PK-OS DETAILS TEMPLATE)       */}
      {/* -------------------------------------------------------------------------- */}
      {selectedOutward && (
        <RecordDetailsModal
          isOpen={true}
          onClose={() => setSelectedOutward(null)}
          refNo={selectedOutward.gatePassNo || selectedOutward.srNo}
          title="Gate Outward Verification Slip"
          statusBadge={{ label: '✓ Dispatched', tone: 'gold' }}
          heroSlots={[
            { label: 'Customer Name', value: selectedOutward.partyName },
            { label: 'Gate Pass No.', value: selectedOutward.gatePassNo || selectedOutward.srNo, tone: 'gold', mono: true },
            { label: 'Dispatch Date', value: formatDateDDMMYYYY(selectedOutward.date), mono: true },
          ]}
          metadataColsClass="grid-cols-2 sm:grid-cols-3"
          metadataFields={[
            { label: 'Outward Sr No.', value: selectedOutward.srNo, mono: true },
            { label: 'Gate Exit Time', value: selectedOutward.outTime || '04:30 PM', mono: true },
            { label: 'Vehicle No.', value: selectedOutward.vehicleNo, mono: true },
            { label: 'Transporter', value: selectedOutward.transporter || 'Direct Dispatch' },
            { label: 'Tax Invoice Ref', value: selectedOutward.invoiceRef || 'Direct Dispatch', mono: true },
            { label: 'Plant Unit', value: `${selectedOutward.plant || activePlant} Unit`, mono: true },
          ]}
          tableTitle="Finished Goods & Material Breakdown"
          columns={[
            { key: 'sr', label: 'SR NO.', align: 'center', widthClass: 'w-14', mono: true, emphasis: 'muted' },
            { key: 'desc', label: 'MATERIAL DESCRIPTION', align: 'left' },
            { key: 'qty', label: 'QUANTITY', align: 'center', widthClass: 'w-28', mono: true, emphasis: 'gold' },
            { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' },
          ]}
          rows={[
            {
              id: selectedOutward.srNo || '1',
              cells: {
                sr: 1,
                desc: selectedOutward.descriptionOfMaterial,
                qty: Number(selectedOutward.quantity || 0).toLocaleString('en-IN'),
                unit: selectedOutward.unit || 'Pcs',
              },
              mobileTitle: selectedOutward.descriptionOfMaterial,
              mobileQty: `${Number(selectedOutward.quantity || 0).toLocaleString('en-IN')} ${selectedOutward.unit || 'Pcs'}`,
            },
          ]}
          footerSummaryRows={[
            {
              label: 'Total Quantity Dispatched',
              qty: Number(selectedOutward.quantity || 0).toLocaleString('en-IN'),
              unit: selectedOutward.unit || 'Pcs',
              highlighted: true,
            },
          ]}
          signoffs={[
            {
              label: 'Dispatch Incharge',
              value: 'Authorized Dispatch Desk',
            },
            {
              label: 'Verified By (Security)',
              value: selectedOutward.securitySignature || 'Ram Singh (Gate Security)',
            },
          ]}
          remarksLabel="Remarks"
          remarks={selectedOutward.remarks || 'Outward verified at factory gate barrier. Material cleared for physical transit.'}
          actions={[
            {
              label: 'Email Pass',
              icon: <Mail className="w-3.5 h-3.5 text-[#c09748]" />,
              onClick: () => setEmailModalPayload(composeGateOutwardEmailDraft(selectedOutward)),
              variant: 'gold',
              title: 'Compose and Email Outward Gate Pass to Party',
            },
            {
              label: 'Download PDF',
              icon: <Download className="w-3.5 h-3.5 text-[#c09748]" />,
              onClick: () => downloadOutwardPDF(selectedOutward),
              variant: 'primary',
            },
            {
              label: 'Print',
              icon: <Printer className="w-3.5 h-3.5" />,
              onClick: () => window.print(),
              variant: 'secondary',
            },
            ...(currentUser.role === 'SUPER_ADMIN'
              ? [
                  {
                    label: 'Delete Outward',
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    variant: 'danger' as const,
                    title: 'Super Admin Delete Outward',
                    onClick: () =>
                      openSuperAdminDeleteConfirm({
                        entityType: 'OUTWARD',
                        key: selectedOutward.srNo,
                        entityLabel: 'Material Outward Pass',
                        title: `Delete Outward ${selectedOutward.gatePassNo || selectedOutward.srNo}`,
                        cascadeItems: ['Material Outward Log Only'],
                        onAfterDelete: () => setSelectedOutward(null)
                      })
                  }
                ]
              : []),
          ]}
        />
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* POPUP MODAL: NEW MATERIAL INWARD ENTRY (CENTERED DESKTOP / FULLSCREEN MOB) */}
      {/* -------------------------------------------------------------------------- */}
      {showInwardModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5">
          <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150">
            
            {/* 1. COMPACT POPUP HEADER + CONNECTED PILL STEPPER */}
            <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3.5 bg-white space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase tracking-wider">
                      {activePlant} Unit
                    </span>
                    <span className="text-[11px] font-mono text-[#777b86]">
                      {formatMaterialOwnership(inwardHeader.materialCategory)}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal tracking-tight mt-0.5">
                    New Material Inward Entry
                  </h3>
                </div>

                <button 
                  type="button"
                  onClick={() => setShowInwardModal(false)}
                  className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                  title="Close Form"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Connected Pill Stepper */}
              <div className="flex items-center gap-2">
                {[
                  { num: 1, label: '1. Challan & Vehicle' },
                  { num: 2, label: `2. Materials (${inwardItems.length})` }
                ].map((st, idx, arr) => {
                  const isActive = inwardStep === st.num;
                  const isDone = inwardStep > st.num;
                  return (
                    <React.Fragment key={st.num}>
                      <button
                        type="button"
                        onClick={() => {
                          if (st.num === 1) setInwardStep(1);
                          else handleStep1Next();
                        }}
                        className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border ${
                          isActive
                            ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                            : isDone
                            ? 'bg-[#faf7ed] text-[#17191c] border-[#f4e5be]'
                            : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:border-gray-300'
                        }`}
                      >
                        <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                          isActive
                            ? 'bg-[#c09748] text-white'
                            : isDone
                            ? 'bg-[#8a6521] text-white'
                            : 'bg-gray-200 text-[#777b86]'
                        }`}>
                          {isDone ? '✓' : st.num}
                        </span>
                        <span className="truncate">{st.label}</span>
                      </button>
                      {idx < arr.length - 1 && (
                        <div className="w-4 sm:w-8 h-px bg-[#dcdfe4] shrink-0" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* 2. SCROLLABLE FORM BODY + STICKY FOOTER */}
            <form onSubmit={handleInwardSubmit} className="flex-1 flex flex-col min-h-0">
              <div ref={materialListRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
                {formError && (
                  <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5 animate-in fade-in duration-150">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span className="font-semibold">{formError}</span>
                  </div>
                )}

                {/* ================================================================ */}
                {/* STEP 1: SIMPLE UNIFIED CHALLAN & VEHICLE FORM                   */}
                {/* ================================================================ */}
                {inwardStep === 1 && (
                  <div className="space-y-4 text-xs animate-in fade-in duration-150">
                    {/* Compact 2-Pill Material Category Switch */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#f2f2f3] border border-[#ececec]">
                      <button
                        type="button"
                        onClick={() => handleSwitchInwardCategory('Party Material')}
                        className={`py-2 px-3 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                          inwardHeader.materialCategory === 'Party Material'
                            ? 'bg-white text-[#17191c] shadow-2xs border border-[#dcdfe4]'
                            : 'text-[#777b86] hover:text-[#17191c]'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                        <span className="truncate">Customer</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwitchInwardCategory('Internal Company')}
                        className={`py-2 px-3 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                          inwardHeader.materialCategory === 'Internal Company'
                            ? 'bg-white text-[#17191c] shadow-2xs border border-[#dcdfe4]'
                            : 'text-[#777b86] hover:text-[#17191c]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                        <span className="truncate">Vendor</span>
                      </button>
                    </div>

                    {/* Clean 2-Column Field Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Customer / Vendor Name (Inline Searchable Input — No Separate Popup) */}
                      <div className="sm:col-span-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-[#17191c]">
                            {inwardHeader.materialCategory === 'Internal Company'
                              ? 'Vendor Name'
                              : 'Customer Name'}{' '}
                            <span className="text-rose-500">*</span>
                          </label>
                          {isHigherAuthority && (
                            <button
                              type="button"
                              onClick={() =>
                                openNewPartyCatalogModal(
                                  inwardHeader.materialCategory === 'Internal Company' ? 'VENDOR' : 'CUSTOMER'
                                )
                              }
                              className="text-[11px] font-bold text-[#8a6521] hover:underline cursor-pointer"
                            >
                              {inwardHeader.materialCategory === 'Internal Company' ? '+ Add Vendor' : '+ Add Customer'}
                            </button>
                          )}
                        </div>

                        {inwardHeader.materialCategory === 'Internal Company' ? (
                          <>
                            <SmartSuggestInput
                              key="inward-vendor-party"
                              required
                              value={inwardHeader.partyName}
                              onChange={val => {
                                setInwardHeader(prev => ({ ...prev, partyName: val }));
                                if (formError) setFormError(null);
                              }}
                              onSelectOption={opt => {
                                const vendor = plantFinalisedVendors.find(v => v.id === opt.value || v.vendorName === opt.label);
                                setInwardHeader(prev => ({ ...prev, partyName: vendor?.vendorName || opt.label }));
                                const firstMat = vendor?.materials[0];
                                if (firstMat) {
                                  setInwardItems([
                                    {
                                      id: `item_${Date.now()}`,
                                      itemCode: '',
                                      materialName: firstMat.materialName,
                                      materialType: firstMat.materialType,
                                      quantity: 100,
                                      unit: firstMat.defaultUnit,
                                      batchNo: '',
                                      expiryDate: '',
                                      rawSubstrate: ''
                                    }
                                  ]);
                                }
                                if (formError) setFormError(null);
                              }}
                              options={plantFinalisedVendors.map(v => ({
                                value: v.id,
                                label: v.vendorName,
                                sublabel: v.materials.map(m => m.materialName).slice(0, 3).join(', '),
                                badge: `${v.materials.length} Items`
                              }))}
                              placeholder="Search & select approved vendor..."
                              emptyHint="Koi matching Finalised Vendor nahi mila — Higher Authority se register karwayein."
                              className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white font-semibold text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none transition"
                            />
                            {matchedInwardCatalogParty ? (
                              <div className="text-[10.5px] font-mono text-[#8a6521] font-semibold">
                                {matchedInwardCatalogParty.materials.length > 0
                                  ? `✓ ${matchedInwardCatalogParty.materials.length} catalog materials ready`
                                  : '✓ Vendor verified (enter materials in Step 2)'}
                              </div>
                            ) : inwardHeader.partyName.trim() ? (
                              <div className="text-[10.5px] font-mono text-amber-700">
                                Select an exact vendor from dropdown
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <SmartSuggestInput
                              key="inward-customer-party"
                              required
                              value={inwardHeader.partyName}
                              onChange={val => {
                                setInwardHeader(prev => ({ ...prev, partyName: val }));
                                if (formError) setFormError(null);
                              }}
                              onSelectOption={opt => {
                                const cust = findInwardPartyInCatalog('Party Material', opt.label);
                                setInwardHeader(prev => ({ ...prev, partyName: cust?.partyName || opt.label }));
                                const firstMat = cust?.materials[0];
                                if (firstMat) {
                                  setInwardItems([
                                    {
                                      id: `item_${Date.now()}`,
                                      itemCode: firstMat.itemCode || '',
                                      materialName: firstMat.materialName,
                                      materialType: firstMat.materialType,
                                      quantity: 100,
                                      unit: firstMat.defaultUnit,
                                      batchNo: '',
                                      expiryDate: '',
                                      rawSubstrate: ''
                                    }
                                  ]);
                                }
                                if (formError) setFormError(null);
                              }}
                              options={customerSuggestOptions}
                              placeholder="Search or type Customer Name (walk-in allowed)..."
                              emptyHint="New / one-time customer — type full name & continue."
                              className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white font-semibold text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none transition"
                            />
                            {matchedInwardCatalogParty && (
                              <div className="text-[10.5px] font-mono text-[#8a6521] font-semibold">
                                ✓ {matchedInwardCatalogParty.materials.length} saved material suggestions ready
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Challan No & Vehicle No (2-Col even on mobile for crisp compact fit) */}
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 sm:col-span-2">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#17191c] block">
                            Challan / DC No {inwardHeader.materialCategory === 'Internal Company' && <span className="text-rose-500">*</span>}
                          </label>
                          <input
                            type="text"
                            required={inwardHeader.materialCategory === 'Internal Company'}
                            value={inwardHeader.challanNo}
                            onChange={e => {
                              setInwardHeader({ ...inwardHeader, challanNo: e.target.value });
                              if (formError) setFormError(null);
                            }}
                            placeholder="e.g. CH-88219 (blank = N/A)"
                            className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white font-mono font-bold text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none transition"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#17191c] block">
                            Vehicle Number {inwardHeader.materialCategory === 'Internal Company' && <span className="text-rose-500">*</span>}
                          </label>
                          <input
                            type="text"
                            maxLength={13}
                            required={inwardHeader.materialCategory === 'Internal Company'}
                            value={inwardHeader.vehicleNo}
                            onChange={e => {
                              setInwardHeader(prev => ({
                                ...prev,
                                vehicleNo: formatIndianVehicleNumber(e.target.value, prev.vehicleNo)
                              }));
                              if (formError) setFormError(null);
                            }}
                            placeholder="MH-04-AB-1234"
                            className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white font-mono font-bold text-xs text-[#17191c] uppercase focus:border-[#c09748] focus:outline-none transition"
                          />
                        </div>
                      </div>

                      {/* Challan Date & Receiving Date */}
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 sm:col-span-2">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#777b86] block">
                            Challan Date
                          </label>
                          <PaintkingDatePicker
                            value={inwardHeader.challanDate}
                            onChange={val => setInwardHeader({ ...inwardHeader, challanDate: val })}
                            placeholder="DD-MM-YYYY"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#777b86] block">
                            Receiving Date
                          </label>
                          <PaintkingDatePicker
                            value={inwardHeader.receivingDate}
                            onChange={val => setInwardHeader({ ...inwardHeader, receivingDate: val })}
                            placeholder="DD-MM-YYYY"
                          />
                        </div>
                      </div>

                      {/* Transporter & Total Boxes */}
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 sm:col-span-2">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#777b86] block">
                            Transporter
                          </label>
                          <SmartSuggestInput
                            key="inward-transporter"
                            value={inwardHeader.transporter}
                            onChange={val => setInwardHeader(prev => ({ ...prev, transporter: val }))}
                            onSelectOption={opt => setInwardHeader(prev => ({ ...prev, transporter: opt.label }))}
                            options={transporterSuggestOptions}
                            placeholder="Search Transporter (e.g. VRL, TCI)"
                            emptyHint="Custom transporter — type name or leave blank for N/A."
                            className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none transition"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#777b86] block">
                            Boxes / Cartons
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={inwardHeader.totalBoxes}
                            onChange={e => setInwardHeader({ ...inwardHeader, totalBoxes: e.target.value.replace(/\D/g, '') })}
                            placeholder="e.g. 12 (blank = N/A)"
                            className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white font-mono text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none transition"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ================================================================ */}
                {/* STEP 2: SIMPLE MATERIAL ROWS & HANDOVER                         */}
                {/* ================================================================ */}
                {inwardStep === 2 && (
                  <div className="space-y-4 text-xs animate-in fade-in duration-150">
                    {/* Compact Summary Bar + Add Row */}
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                      <div className="min-w-0 text-[11px] truncate">
                        <strong className="text-[#17191c]">{inwardHeader.partyName}</strong>
                        <span className="text-[#777b86] font-mono"> • Ch: {naIfEmpty(inwardHeader.challanNo)} • {naIfEmpty(inwardHeader.vehicleNo)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddItemRow}
                        className="px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Add Row</span>
                      </button>
                    </div>

                    {/* Dynamic Material Rows (Safe p-1 container + explicit 12th delete col on desktop) */}
                    {inwardHeader.materialCategory === 'Party Material' ? (
                      <div className="space-y-2.5 p-1">
                        <div className="hidden sm:grid sm:grid-cols-12 sm:gap-2.5 px-2.5 text-[10.5px] font-semibold text-[#777b86] uppercase tracking-wider">
                          <div className="col-span-5">Material Description *</div>
                          <div className="col-span-3">Item Code (Opt)</div>
                          <div className="col-span-2 text-center">Qty *</div>
                          <div className="col-span-1">Unit</div>
                          <div className="col-span-1 text-right"></div>
                        </div>

                        {inwardItems.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-3 sm:p-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2.5 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-2.5 sm:items-center"
                          >
                            {/* Mobile Mini Row Header */}
                            <div className="sm:hidden flex items-center justify-between">
                              <span className="text-[11px] font-mono font-bold text-[#8a6521]">
                                Item #{idx + 1}
                              </span>
                              {inwardItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItemRow(item.id)}
                                  className="h-7 w-7 rounded-full text-[#777b86] hover:text-rose-600 hover:bg-rose-50 bg-white border border-[#ececec] flex items-center justify-center cursor-pointer"
                                  title="Delete Row"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Col 1-5: Material Description (Inline Searchable + Free-Type for One-Time Customers) */}
                            <div className="sm:col-span-5">
                              <SmartSuggestInput
                                required
                                value={item.materialName}
                                onChange={val => {
                                  handleItemChange(item.id, 'materialName', val);
                                  if (formError) setFormError(null);
                                }}
                                onSelectOption={opt => {
                                  const matMatch = resolveCatalogMaterialSelection(
                                    matchedInwardCatalogParty?.materials || [],
                                    opt
                                  );
                                  setInwardItems(prev =>
                                    prev.map(row =>
                                      row.id === item.id
                                        ? {
                                            ...row,
                                            materialName: matMatch?.materialName || opt.label,
                                            itemCode: matMatch ? matMatch.itemCode || '' : row.itemCode || '',
                                            materialType: matMatch?.materialType || row.materialType,
                                            unit: matMatch?.defaultUnit || row.unit
                                          }
                                        : row
                                    )
                                  );
                                  if (formError) setFormError(null);
                                }}
                                options={toCatalogSuggestOptions(matchedInwardCatalogParty?.materials || [], 'Saved item')}
                                placeholder="Search or type Material Description *"
                                className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] bg-white text-xs font-semibold text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#c09748]"
                              />
                            </div>

                            {/* Col 6-8: Item Code */}
                            <div className="sm:col-span-3">
                              <input
                                type="text"
                                value={item.itemCode || ''}
                                onChange={e => handleItemChange(item.id, 'itemCode', e.target.value)}
                                placeholder="Item Code (Optional)"
                                className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] bg-white font-mono text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#c09748]"
                              />
                            </div>

                            {/* Mobile 2-Col Qty + Unit / Desktop Cols 9-11 */}
                            <div className="grid grid-cols-2 gap-2 sm:contents">
                              <div className="sm:col-span-2">
                                <input
                                  type="number"
                                  min="1"
                                  required
                                  value={item.quantity}
                                  onChange={e => handleItemChange(item.id, 'quantity', Number(e.target.value))}
                                  placeholder="Qty *"
                                  className="w-full h-10 px-2.5 rounded-[12px] border border-[#dcdfe4] bg-white font-mono text-xs text-[#17191c] text-center font-bold focus:outline-none focus:border-[#c09748]"
                                />
                              </div>

                              <div className="sm:col-span-1">
                                <CenteredSelectModal
                                  title="Select Packaging Unit"
                                  value={item.unit}
                                  onChange={val => handleItemChange(item.id, 'unit', val)}
                                  options={['Pcs', 'Boxes', 'Drums', 'Litres', 'Kg', 'Rolls', 'Packets']}
                                  placeholder="Unit"
                                  className="h-10 rounded-[12px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c]"
                                />
                              </div>
                            </div>

                            {/* Col 12: Explicit Desktop Delete Column */}
                            <div className="hidden sm:flex sm:col-span-1 justify-end">
                              {inwardItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItemRow(item.id)}
                                  className="h-9 w-9 rounded-full text-[#777b86] hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition cursor-pointer"
                                  title="Delete Row"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* Company Material Compact Cards */
                      <div className="space-y-3 p-1">
                        {inwardItems.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-mono font-bold text-[#8a6521]">
                                Material #{idx + 1} • FIFO Batch
                              </span>
                              {inwardItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItemRow(item.id)}
                                  className="h-7 w-7 rounded-full text-[#777b86] hover:text-rose-600 hover:bg-rose-50 bg-white border border-[#ececec] flex items-center justify-center cursor-pointer shrink-0"
                                  title="Delete Item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <CenteredSelectModal
                                title="Select Chemical Type"
                                value={
                                  CHEMICAL_TYPE_OPTIONS.some(o => o.value === item.materialType)
                                    ? item.materialType || 'paint'
                                    : 'paint'
                                }
                                onChange={val => {
                                  const newType = val as StockMaterialType;
                                  handleItemChange(item.id, 'materialType', newType);
                                  if (item.unit === 'Pcs') {
                                    handleItemChange(item.id, 'unit', 'Litres');
                                  }
                                }}
                                options={CHEMICAL_TYPE_OPTIONS.map(opt => ({
                                  value: opt.value,
                                  label: opt.label
                                }))}
                                placeholder="Chemical Type *"
                                className="h-10 rounded-[12px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c]"
                              />
                              {matchedInwardCatalogParty && matchedInwardCatalogParty.materials.length > 0 ? (
                                <SmartSuggestInput
                                  required
                                  value={item.materialName}
                                  onChange={val => {
                                    handleItemChange(item.id, 'materialName', val);
                                    if (formError) setFormError(null);
                                  }}
                                  onSelectOption={opt => {
                                    const vm = resolveCatalogMaterialSelection(
                                      matchedInwardCatalogParty.materials,
                                      opt
                                    );
                                    if (!vm) return;
                                    setInwardItems(prev =>
                                      prev.map(row =>
                                        row.id === item.id
                                          ? {
                                              ...row,
                                              materialName: vm.materialName,
                                              itemCode: '',
                                              materialType: vm.materialType,
                                              unit: vm.defaultUnit
                                            }
                                          : row
                                      )
                                    );
                                    if (formError) setFormError(null);
                                  }}
                                  options={toCatalogSuggestOptions(matchedInwardCatalogParty.materials, 'Approved catalog item')}
                                  placeholder="Search & choose Vendor Chemical *"
                                  emptyHint="Is vendor ke approved catalog me matching chemical nahi mila."
                                  className="w-full h-10 px-3 rounded-[12px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                />
                              ) : (
                                <input
                                  type="text"
                                  required
                                  value={item.materialName}
                                  onChange={e => {
                                    handleItemChange(item.id, 'materialName', e.target.value);
                                    if (formError) setFormError(null);
                                  }}
                                  placeholder="Chemical / Shade Name *"
                                  className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] bg-white text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                />
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <input
                                type="text"
                                required
                                value={item.batchNo || ''}
                                onChange={e => handleItemChange(item.id, 'batchNo', e.target.value)}
                                placeholder="Batch No *"
                                className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] bg-white font-mono text-xs font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                              />
                              <div className="grid grid-cols-2 gap-2.5 sm:col-span-2">
                                <input
                                  type="number"
                                  min="0.1"
                                  step="any"
                                  required
                                  value={item.quantity}
                                  onChange={e => handleItemChange(item.id, 'quantity', Number(e.target.value))}
                                  placeholder="Qty *"
                                  className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] bg-white font-mono text-xs font-bold text-[#17191c] text-center focus:outline-none focus:border-[#c09748]"
                                />
                                <CenteredSelectModal
                                  title="Select Packaging Unit"
                                  value={item.unit}
                                  onChange={val => handleItemChange(item.id, 'unit', val)}
                                  options={['Litres', 'Kg', 'Drums', 'Boxes', 'Pcs', 'Packets']}
                                  placeholder="Unit"
                                  className="h-10 rounded-[12px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c]"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Compact Handover & Remarks */}
                    <div className="pt-3 border-t border-[#ececec] space-y-3">
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                        <div className="space-y-1">
                          <label className="text-[10.5px] font-semibold text-[#777b86] block">
                            Security Officer
                          </label>
                          <input
                            type="text"
                            value={inwardHeader.securitySignature}
                            onChange={e => setInwardHeader({ ...inwardHeader, securitySignature: e.target.value })}
                            placeholder="Gate Security"
                            className="w-full h-9.5 px-3 rounded-[12px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10.5px] font-semibold text-[#777b86] block">
                            Store Receiver
                          </label>
                          <input
                            type="text"
                            value={inwardHeader.receivedBy}
                            onChange={e => setInwardHeader({ ...inwardHeader, receivedBy: e.target.value })}
                            placeholder="Store Dept"
                            className="w-full h-9.5 px-3 rounded-[12px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10.5px] font-semibold text-[#777b86] block">
                          Gate Verification Remarks (Optional)
                        </label>
                        <input
                          type="text"
                          value={inwardHeader.remarks}
                          onChange={e => setInwardHeader({ ...inwardHeader, remarks: e.target.value })}
                          placeholder="e.g. Boxes intact, physical seal verified at gate."
                          className="w-full h-9.5 px-3 rounded-[12px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. CLEAN STICKY POPUP FOOTER */}
              <div className="shrink-0 border-t border-[#ececec] bg-white px-4 sm:px-6 py-3 flex items-center justify-between gap-2.5">
                {inwardStep === 1 ? (
                  <>
                    <button
                      key="inward-step1-cancel"
                      type="button"
                      onClick={() => setShowInwardModal(false)}
                      className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition active:scale-95"
                    >
                      Cancel
                    </button>
                    <button
                      key="inward-step1-next"
                      type="button"
                      onClick={handleStep1Next}
                      className="px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                    >
                      <span>Next: Materials</span>
                      <ChevronRight className="w-4 h-4 text-[#c09748]" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      key="inward-step2-back"
                      type="button"
                      onClick={() => setInwardStep(1)}
                      className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition flex items-center gap-1.5 active:scale-95"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                    <button
                      key="inward-step2-submit"
                      type="submit"
                      className="px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                    >
                      <Check className="w-4 h-4 text-[#c09748]" />
                      <span>Submit Inward Pass</span>
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* MODAL 2: MATERIAL OUTWARD FORM                                             */}
      {/* -------------------------------------------------------------------------- */}
      {showOutwardModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-xl w-full p-4 sm:p-7 shadow-2xl border border-[#ececec] space-y-4 sm:space-y-5 max-h-[92dvh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#777b86] text-[10px] font-mono uppercase font-semibold tracking-wider">
                  Security Outward Desk
                </span>
                <h3 className="text-xl sm:text-2xl font-serif text-[#17191c] font-normal tracking-tight mt-1">
                  New Outward Gate Pass
                </h3>
              </div>
              <button 
                onClick={() => setShowOutwardModal(false)}
                className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-gray-100 text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {outwardForm.invoiceRef && (
              <div className="p-3.5 rounded-[16px] bg-[#faf3e0] border border-[#f4e5be] text-xs space-y-1">
                <div className="flex items-center justify-between gap-1.5 flex-wrap font-mono text-[10px] text-[#8a6521] font-bold">
                  <span>LINKED COMMERCIAL INVOICE: {outwardForm.invoiceRef}</span>
                  <span className="text-[#17191c]">✓ GATE CLEARANCE APPROVED</span>
                </div>
                <div className="text-[11px] text-[#17191c]">
                  {outwardForm.remarks}
                </div>
              </div>
            )}

            <form onSubmit={handleOutwardSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    1. Name of Party (Customer) <span className="text-[#17191c]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={outwardForm.partyName}
                    onChange={e => setOutwardForm({ ...outwardForm, partyName: e.target.value })}
                    placeholder="e.g. ROOP POLYMERS LTD"
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    2. Description of Material <span className="text-[#17191c]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={outwardForm.descriptionOfMaterial}
                    onChange={e => setOutwardForm({ ...outwardForm, descriptionOfMaterial: e.target.value })}
                    placeholder="e.g. Finished Coated AC Vent Bezels"
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    3. Vehicle Number <span className="text-[#17191c]">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={13}
                    required
                    value={outwardForm.vehicleNo}
                    onChange={e =>
                      setOutwardForm(prev => ({
                        ...prev,
                        vehicleNo: formatIndianVehicleNumber(e.target.value, prev.vehicleNo)
                      }))
                    }
                    placeholder="e.g. DL-01-EE-7741"
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white font-mono text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    4. Gate Pass No <span className="text-[#17191c]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={outwardForm.gatePassNo}
                    onChange={e => setOutwardForm({ ...outwardForm, gatePassNo: e.target.value })}
                    placeholder="e.g. GTP-OUT-2026-0513"
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white font-mono text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    5. Quantity <span className="text-[#17191c]">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={outwardForm.quantity}
                    onChange={e => setOutwardForm({ ...outwardForm, quantity: Number(e.target.value) })}
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white font-mono font-semibold text-xs text-[#17191c] focus:outline-none focus:border-[#17191c] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    6. Unit of Measure
                  </label>
                  <div className="relative">
                    <select
                      value={outwardForm.unit}
                      onChange={e => setOutwardForm({ ...outwardForm, unit: e.target.value as any })}
                      className="w-full h-10 appearance-none pl-3.5 pr-8 rounded-[12px] border border-[#e5e7eb] bg-white text-xs font-medium text-[#17191c] focus:outline-none focus:border-[#17191c] transition-colors cursor-pointer"
                    >
                      <option value="Pcs">Pcs (Finished Parts)</option>
                      <option value="Boxes">Master Corrugated Boxes</option>
                      <option value="Litres">Litres</option>
                      <option value="Drums">Drums</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#777b86] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    Linked Tax Invoice / Tally Ref (Optional)
                  </label>
                  <input
                    type="text"
                    list="pk-outward-invoice-options"
                    value={outwardForm.invoiceRef}
                    onChange={e => setOutwardForm({ ...outwardForm, invoiceRef: e.target.value })}
                    placeholder="e.g. 640-26/27 (Tally) or PK-TAX-..."
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white text-xs font-mono font-medium text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors"
                  />
                  <datalist id="pk-outward-invoice-options">
                    {billingInvoices.map(inv => (
                      <option key={inv.invoiceNo} value={inv.invoiceNo}>
                        {inv.customer} (WO: {inv.woNo})
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                    7. Transporter / Courier <span className="text-[#17191c]">*</span>
                  </label>
                  <SmartSuggestInput
                    key="outward-transporter"
                    required
                    value={outwardForm.transporter}
                    onChange={val => setOutwardForm(prev => ({ ...prev, transporter: val }))}
                    onSelectOption={opt => setOutwardForm(prev => ({ ...prev, transporter: opt.label }))}
                    options={transporterSuggestOptions}
                    placeholder="Search Indian Transporter / Courier..."
                    emptyHint="Custom transporter — type name directly."
                    className="w-full h-10 px-3.5 rounded-[12px] border border-[#e5e7eb] bg-white text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#777b86] uppercase tracking-wider mb-1.5">
                  8. Security Remarks & Verification Note
                </label>
                <textarea
                  rows={2}
                  value={outwardForm.remarks}
                  onChange={e => setOutwardForm({ ...outwardForm, remarks: e.target.value })}
                  placeholder="e.g. Physical box count match. Delivery Challan & E-Way bill verified."
                  className="w-full p-3 rounded-[12px] border border-[#e5e7eb] bg-white text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#17191c] transition-colors"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-[#ececec]">
                <button
                  type="button"
                  onClick={() => setShowOutwardModal(false)}
                  className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-full border border-[#e5e7eb] bg-white text-[#777b86] hover:bg-gray-50 text-xs font-medium transition cursor-pointer flex items-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto justify-center px-6 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-xs transition cursor-pointer flex items-center gap-2 active:scale-95"
                >
                  <Save className="w-4 h-4 text-[#c09748]" />
                  <span>Log Outward Entry</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* PAYMENT VERIFICATION MODAL FOR NEW / 1ST-TIME CLIENTS              */}
      {/* ------------------------------------------------------------------ */}
      {showPaymentModal && paymentModalInvoice && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-md w-full p-5 sm:p-6 shadow-2xl border border-[#ececec] space-y-4">
            <div className="flex items-start justify-between border-b border-[#ececec] pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                  ACCOUNTS & COMMERCIAL DESK
                </span>
                <h3 className="text-base font-serif text-[#17191c] mt-1">
                  Verify 100% Payment & Unlock Dispatch
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-[#17191c] font-bold flex items-center justify-center cursor-pointer transition"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#777b86] shrink-0">Client:</span>
                <strong className="text-[#17191c] text-right truncate">{paymentModalInvoice.customer}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#777b86] shrink-0">Tax Invoice No:</span>
                <strong className="font-mono text-[#8a6521] text-right truncate">{paymentModalInvoice.invoiceNo}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#777b86] shrink-0">Total Payable:</span>
                <strong className="text-sm font-serif text-[#17191c]">
                  ₹{paymentModalInvoice.grandTotal?.toLocaleString('en-IN') || '0'}
                </strong>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#777b86] mb-1">
                  Payment Mode
                </label>
                <select
                  value={paymentModeInput}
                  onChange={e => setPaymentModeInput(e.target.value)}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none cursor-pointer"
                >
                  <option value="NEFT / RTGS Online Bank Transfer">NEFT / RTGS Online Bank Transfer</option>
                  <option value="IMPS / UPI Instant Transfer">IMPS / UPI Instant Transfer</option>
                  <option value="Cheque Cleared in HDFC Bank">Cheque Cleared in HDFC Bank</option>
                  <option value="Cash Receipt at Billing Counter">Cash Receipt at Billing Counter</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-[#777b86] mb-1">
                  Bank Reference / UTR Number / Transaction ID *
                </label>
                <input
                  type="text"
                  required
                  value={paymentRefInput}
                  onChange={e => setPaymentRefInput(e.target.value)}
                  placeholder="e.g. UTR #HDFC0029312984 / CHQ #881203"
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] bg-white text-xs font-mono font-bold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#ececec] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="w-full sm:w-auto justify-center px-4 py-2 rounded-full border border-[#ececec] bg-white text-[#777b86] text-xs font-semibold hover:bg-gray-50 transition cursor-pointer flex items-center"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const ref = paymentRefInput.trim() || `UTR-${Date.now().toString().slice(-6)}`;
                  recordInvoicePayment(paymentModalInvoice.invoiceNo, ref);
                  setShowPaymentModal(false);
                  setSubmittedToast(`Payment UTR ${ref} successfully recorded! Gate Pass unlocked.`);
                }}
                className="w-full sm:w-auto justify-center px-5 py-2.5 sm:py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
                <span>Confirm Payment & Unlock Gate</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showUniversalModal && (
        <UniversalJobModal
          isOpen={showUniversalModal}
          onClose={() => setShowUniversalModal(false)}
        />
      )}

      {/* UNIVERSAL EMAIL DISPATCH MODAL */}
      <UniversalEmailModal
        isOpen={!!emailModalPayload}
        onClose={() => setEmailModalPayload(null)}
        payload={emailModalPayload}
        onSendSuccess={(sentTo) => {
          setSubmittedToast(`Gate Pass successfully emailed to ${sentTo}`);
          setTimeout(() => setSubmittedToast(null), 5000);
        }}
        onViewPdfAttachment={() => {
          if (emailModalPayload?.documentType === 'INWARD_PASS' && selectedInward) {
            downloadInwardPDF(selectedInward);
          } else if (emailModalPayload?.documentType === 'OUTWARD_PASS' && selectedOutward) {
            downloadOutwardPDF(selectedOutward);
          }
        }}
      />

      {/* SHARED FINALISED CUSTOMER & VENDOR CATALOG MODAL (Higher Authority Only) */}
      {showPartyCatalogModal && isHigherAuthority && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-3xl w-full p-4 sm:p-7 shadow-2xl border border-[#ececec] space-y-4 sm:space-y-5 max-h-[92dvh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase">
                  {partyCatalogKind === 'VENDOR' ? 'Finalised Vendor Catalog' : 'Finalised Customer Catalog'}
                </span>
                <h3 className="font-serif font-normal text-xl text-[#17191c] mt-1">
                  {editingPartyCatalogId
                    ? `Edit Finalised ${partyCatalogKind === 'VENDOR' ? 'Vendor' : 'Customer'} & Materials`
                    : `Register Finalised ${partyCatalogKind === 'VENDOR' ? 'Vendor' : 'Customer'} & Materials`}
                </h3>
                <p className="text-xs text-[#777b86]">
                  {partyCatalogKind === 'VENDOR'
                    ? 'Exact vendor names and approved paint/chemical items saved here appear strictly as selectable options during Vendor Inward.'
                    : 'Exact customer names and approved substrate/part descriptions saved here appear strictly as selectable options during Customer Inward.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPartyCatalogModal(false)}
                className="w-8 h-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {partyFormError && (
              <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{partyFormError}</span>
              </div>
            )}

            <form onSubmit={handleSavePartyCatalog} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-bold text-[#17191c] font-mono uppercase">
                    {partyCatalogKind === 'VENDOR' ? 'Vendor Company Name *' : 'Customer Company Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={partyFormName}
                    onChange={e => setPartyFormName(e.target.value)}
                    placeholder={
                      partyCatalogKind === 'VENDOR'
                        ? 'e.g. Asian Paints PPG Pvt Ltd'
                        : 'e.g. Bajaj Auto Components Pvt Ltd'
                    }
                    className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">
                    Contact Person (Optional)
                  </label>
                  <input
                    type="text"
                    value={partyFormContact}
                    onChange={e => setPartyFormContact(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">Phone</label>
                    <input
                      type="text"
                      value={partyFormPhone}
                      onChange={e => setPartyFormPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                      className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-mono text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">GST No</label>
                    <input
                      type="text"
                      value={partyFormGst}
                      onChange={e => setPartyFormGst(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-mono uppercase text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 rounded-[18px] bg-[#faf7ed]/70 border border-[#f4e5be] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]">
                  <div>
                    <span className="text-[11px] font-bold text-[#8a6521] font-mono uppercase">
                      {partyCatalogKind === 'VENDOR'
                        ? 'Approved Materials Purchased from This Vendor *'
                        : 'Approved Materials / Parts Supplied by This Customer *'}
                    </span>
                    <p className="text-[10.5px] text-[#777b86]">
                      {partyCatalogKind === 'VENDOR'
                        ? 'Add exact names (e.g. Black 2K PU Basecoat, PU Thinner 400) so Gate Inward picks strictly from this list.'
                        : 'Add exact substrate/part names and item codes so Gate Inward picks strictly from this list.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPartyFormMaterials(prev => [
                        ...prev,
                        partyCatalogKind === 'CUSTOMER'
                          ? { id: `cm_${Date.now()}_${prev.length}`, materialName: '', itemCode: '', materialType: 'substrate', defaultUnit: 'Pcs' }
                          : { id: `vm_${Date.now()}_${prev.length}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
                      ])
                    }
                    className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Material</span>
                  </button>
                </div>

                <div className="space-y-2 p-1 max-h-64 overflow-y-auto no-scrollbar">
                  {partyFormMaterials.map((mat, idx) => (
                    <div
                      key={mat.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-[14px] border border-[#ececec]"
                    >
                      <div className="sm:col-span-3">
                        <select
                          value={mat.materialType}
                          onChange={e => {
                            const nextType = e.target.value as StockMaterialType;
                            setPartyFormMaterials(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, materialType: nextType } : r))
                            );
                          }}
                          className="w-full h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-[11px] font-semibold text-[#17191c]"
                        >
                          {(partyCatalogKind === 'CUSTOMER'
                            ? MATERIAL_TYPE_OPTIONS
                            : CHEMICAL_TYPE_OPTIONS
                          ).map(opt => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className={partyCatalogKind === 'CUSTOMER' ? 'sm:col-span-4' : 'sm:col-span-6'}>
                        <input
                          type="text"
                          required
                          value={mat.materialName}
                          onChange={e =>
                            setPartyFormMaterials(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, materialName: e.target.value } : r))
                            )
                          }
                          placeholder={partyCatalogKind === 'CUSTOMER' ? 'Exact Material Name *' : 'Exact Chemical Name *'}
                          className="w-full h-9 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-semibold text-[#17191c]"
                        />
                      </div>
                      {partyCatalogKind === 'CUSTOMER' && (
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            value={mat.itemCode || ''}
                            onChange={e =>
                              setPartyFormMaterials(prev =>
                                prev.map((r, i) => (i === idx ? { ...r, itemCode: e.target.value } : r))
                              )
                            }
                            placeholder="Item Code"
                            className="w-full h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] font-mono text-[11px] text-[#17191c]"
                          />
                        </div>
                      )}
                      <div className="sm:col-span-3 flex items-center gap-2">
                        <select
                          value={mat.defaultUnit}
                          onChange={e =>
                            setPartyFormMaterials(prev =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, defaultUnit: e.target.value as FinalisedVendorMaterial['defaultUnit'] }
                                  : r
                              )
                            )
                          }
                          className="flex-1 h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] font-mono text-xs text-[#17191c]"
                        >
                          <option value="Pcs">Pcs</option>
                          <option value="Boxes">Boxes</option>
                          <option value="Litres">Litres</option>
                          <option value="Kg">Kg</option>
                          <option value="Drums">Drums</option>
                          <option value="Rolls">Rolls</option>
                          <option value="Packets">Packets</option>
                        </select>
                        {partyFormMaterials.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setPartyFormMaterials(prev => prev.filter((_, i) => i !== idx))}
                            className="w-9 h-9 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                            title="Remove Row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-[#ececec]">
                <button
                  type="button"
                  onClick={() => setShowPartyCatalogModal(false)}
                  className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer flex items-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto justify-center px-5 py-2.5 sm:py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {editingPartyCatalogId
                      ? `Update ${partyCatalogKind === 'VENDOR' ? 'Vendor' : 'Customer'} Catalog`
                      : `Save Finalised ${partyCatalogKind === 'VENDOR' ? 'Vendor' : 'Customer'}`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
