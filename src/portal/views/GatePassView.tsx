import React, { useState, useEffect, useRef } from 'react';
import { downloadStandardGateInwardPdf, downloadStandardGateOutwardPdf, formatUnitBreakdown, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { usePortalStore } from '../context/PortalStoreContext';
import {
  GatePassRecord,
  MaterialInwardRecord,
  MaterialOutwardRecord,
  InwardMaterialLineItem,
  MATERIAL_TYPE_OPTIONS,
  StockMaterialType,
  FinalisedVendor,
  FinalisedVendorMaterial,
  PlantLocation,
  getLocalIsoDate
} from '../types/portalTypes';
import { 
  ArrowDownLeft, 
  ArrowUpRight, 
  Plus, 
  ShieldCheck, 
  Truck, 
  Search, 
  Clock, 
  CheckCircle2, 
  BadgeCheck, 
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
  FileText,
  Mail,
  Building2,
  Calendar,
  PackageCheck,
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
import { composeGatePassEmailDraft, composeGateOutwardEmailDraft, EmailDispatchPayload } from '../utils/emailDispatchEngine';
import { matchesPlant } from '../utils/portalAuth';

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
  const query = value.trim().toLowerCase();

  const filtered = query
    ? options.filter(
        o =>
          o.label.toLowerCase().includes(query) ||
          (o.sublabel && o.sublabel.toLowerCase().includes(query))
      )
    : options.slice(0, 12);

  return (
    <div className="relative">
      <input
        type="text"
        required={required}
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onChange={e => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={className}
      />
      {open && (filtered.length > 0 || (emptyHint && query.length > 0)) && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-[16px] border border-[#f4e5be] shadow-xl max-h-56 overflow-y-auto divide-y divide-[#f2f2f3]">
          {filtered.length > 0 ? (
            filtered.map((opt, idx) => (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onMouseDown={e => {
                  e.preventDefault();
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
        </div>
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
    learnedParties,
    addFinalisedVendor,
    updateFinalisedVendor,
    deleteFinalisedVendor,
    updateLearnedParty,
    deleteLearnedParty,
    billingInvoices,
    packingSlips,
    qualityReleases,
    recordInvoicePayment,
    markInvoiceDispatched,
    activePlant,
    canSwitchPlant,
    currentUser,
    activeSubTab,
    setActiveSubTab
  } = usePortalStore();

  const [activeTab, setActiveTab] = useState<'INWARD' | 'OUTWARD' | 'GATE_PASS' | 'MASTER_DIRECTORY'>('INWARD');

  useEffect(() => {
    if (
      activeSubTab === 'INWARD' ||
      activeSubTab === 'OUTWARD' ||
      activeSubTab === 'GATE_PASS' ||
      activeSubTab === 'MASTER_DIRECTORY'
    ) {
      setActiveTab(activeSubTab);
    }
  }, [activeSubTab]);
  const [showInwardModal, setShowInwardModal] = useState<boolean>(false);
  const [showOutwardModal, setShowOutwardModal] = useState<boolean>(false);
  const [showUniversalModal, setShowUniversalModal] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [submittedToast, setSubmittedToast] = useState<string | null>(null);

  // Selected Inward Record for "View Details" Popup
  const [selectedInward, setSelectedInward] = useState<MaterialInwardRecord | null>(null);

  // Selected Outward Record for "View Details" Popup
  const [selectedOutward, setSelectedOutward] = useState<MaterialOutwardRecord | null>(null);

  // Payment Verification Modal State (For New Clients requiring advance payment before dispatch)
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<any | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState<string>('');
  const [paymentModeInput, setPaymentModeInput] = useState<string>('NEFT / RTGS Online Transfer');

  // Pending Invoices waiting for Outward Dispatch (strictly plant-filtered)
  const pendingDispatchInvoices = billingInvoices.filter(
    inv => matchesPlant(inv.plant, activePlant) && inv.status !== 'Dispatched'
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

  const handleStep1Next = () => {
    if (!inwardHeader.challanNo.trim() || !inwardHeader.vehicleNo.trim() || !inwardHeader.partyName.trim()) {
      setFormError('Kripya Challan No, Vehicle No aur Party / Vendor Name bharein!');
      return;
    }
    if (inwardHeader.materialCategory === 'Internal Company') {
      const vendorMatch = finalisedVendors.find(
        v => v.vendorName.trim().toLowerCase() === inwardHeader.partyName.trim().toLowerCase()
      );
      if (finalisedVendors.length === 0) {
        setFormError('Pehle "Vendors & Parties" me Finalised Company Vendor aur uske materials add karein.');
        return;
      }
      if (!vendorMatch) {
        setFormError('Internal Company Inward ke liye sirf saved Finalised Vendor list me se Vendor select karein.');
        return;
      }
      if (vendorMatch.materials.length === 0) {
        setFormError(`Vendor "${vendorMatch.vendorName}" ke catalog me kam se kam 1 material add karein.`);
        return;
      }
    }
    setFormError(null);
    setInwardStep(2);
  };

  // Finalised Vendor Catalog Modal State
  const [showVendorModal, setShowVendorModal] = useState<boolean>(false);
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [vendorFormName, setVendorFormName] = useState<string>('');
  const [vendorFormContact, setVendorFormContact] = useState<string>('');
  const [vendorFormPhone, setVendorFormPhone] = useState<string>('');
  const [vendorFormGst, setVendorFormGst] = useState<string>('');
  const [vendorFormMaterials, setVendorFormMaterials] = useState<FinalisedVendorMaterial[]>([
    { id: 'vm_init_1', materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
  ]);
  const [vendorFormError, setVendorFormError] = useState<string | null>(null);

  const openNewVendorModal = () => {
    setEditingVendorId(null);
    setVendorFormName('');
    setVendorFormContact('');
    setVendorFormPhone('');
    setVendorFormGst('');
    setVendorFormMaterials([
      { id: `vm_${Date.now()}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
    ]);
    setVendorFormError(null);
    setShowVendorModal(true);
  };

  const openEditVendorModal = (vendor: FinalisedVendor) => {
    setEditingVendorId(vendor.id);
    setVendorFormName(vendor.vendorName);
    setVendorFormContact(vendor.contactPerson || '');
    setVendorFormPhone(vendor.phone || '');
    setVendorFormGst(vendor.gstNo || '');
    setVendorFormMaterials(
      vendor.materials.length > 0
        ? vendor.materials.map(m => ({ ...m }))
        : [{ id: `vm_${Date.now()}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }]
    );
    setVendorFormError(null);
    setShowVendorModal(true);
  };

  const handleSaveVendorCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    setVendorFormError(null);
    if (!vendorFormName.trim()) {
      setVendorFormError('Vendor Name bharna zaroori hai.');
      return;
    }
    const validMats = vendorFormMaterials.filter(m => m.materialName.trim());
    if (validMats.length === 0) {
      setVendorFormError('Kam se kam 1 approved material add karein.');
      return;
    }

    if (editingVendorId) {
      updateFinalisedVendor(editingVendorId, {
        vendorName: vendorFormName.trim(),
        contactPerson: vendorFormContact.trim() || undefined,
        phone: vendorFormPhone.trim() || undefined,
        gstNo: vendorFormGst.trim() || undefined,
        materials: validMats
      });
      setSubmittedToast(`✓ Vendor "${vendorFormName.trim()}" aur ${validMats.length} materials update ho gaye!`);
    } else {
      const res = addFinalisedVendor({
        vendorName: vendorFormName.trim(),
        contactPerson: vendorFormContact.trim() || undefined,
        phone: vendorFormPhone.trim() || undefined,
        gstNo: vendorFormGst.trim() || undefined,
        plant: 'ALL',
        materials: validMats
      });
      if (!res.success) {
        setVendorFormError(res.error || 'Vendor save nahi ho saka.');
        return;
      }
      if (showInwardModal && inwardHeader.materialCategory === 'Internal Company') {
        setInwardHeader(prev => ({ ...prev, partyName: res.vendor!.vendorName }));
      }
      setSubmittedToast(`✓ Finalised Vendor "${res.vendor!.vendorName}" catalog save ho gaya!`);
    }
    setShowVendorModal(false);
  };

  const matchedFinalisedVendor =
    inwardHeader.materialCategory === 'Internal Company'
      ? finalisedVendors.find(
          v => v.vendorName.trim().toLowerCase() === inwardHeader.partyName.trim().toLowerCase()
        )
      : undefined;

  const matchedLearnedParty =
    inwardHeader.materialCategory === 'Party Material'
      ? learnedParties.find(
          p => p.partyName.trim().toLowerCase() === inwardHeader.partyName.trim().toLowerCase()
        )
      : undefined;

  const handleInwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inwardHeader.partyName.trim()) {
      setFormError('Kripya Party Name bharein!');
      return;
    }

    // Check all item rows
    const emptyRow = inwardItems.find(i => !i.materialName.trim());
    if (emptyRow) {
      setFormError('Kripya sabhi rows ka Description of Material bharein!');
      return;
    }

    // For Internal Company Material, validate Finalised Vendor, Vendor Catalog Material & Supplier Batch No
    if (inwardHeader.materialCategory === 'Internal Company') {
      if (!matchedFinalisedVendor) {
        setFormError('Internal Company Material ke liye Finalised Vendor list me se Vendor select karein.');
        return;
      }
      const unapprovedMat = inwardItems.find(
        it =>
          !matchedFinalisedVendor.materials.some(
            vm => vm.materialName.trim().toLowerCase() === it.materialName.trim().toLowerCase()
          )
      );
      if (unapprovedMat) {
        setFormError(`"${unapprovedMat.materialName || 'Empty item'}" vendor "${matchedFinalisedVendor.vendorName}" ke approved catalog me se select karein.`);
        return;
      }
      const missingBatch = inwardItems.find(i => !i.batchNo?.trim());
      if (missingBatch) {
        setFormError('Company Material ke liye sabhi rows me Supplier Batch No bharna zaroori hai!');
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

    const totalQty = inwardItems.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0);
    const summaryDescription = inwardItems.length === 1
      ? (inwardItems[0].itemCode ? `[${inwardItems[0].itemCode.trim()}] ` : '') + inwardItems[0].materialName
      : inwardItems.map(i => `${i.itemCode ? `[${i.itemCode.trim()}] ` : ''}${i.materialName} (${i.quantity} ${i.unit})`).join(', ');

    // Check if single unit or mixed units
    const distinctUnits = Array.from(new Set(inwardItems.map(i => (i.unit || 'Pcs').trim())));
    const primaryUnit = distinctUnits.length === 1 ? (distinctUnits[0] as any) : 'Mixed';

    // Automatic Live In-Time captured on registration
    const liveInTime = getCurrentFormattedTime();

    const newInward: MaterialInwardRecord = {
      srNo: newSrNo,
      date: new Date().toISOString().split('T')[0], // Creation Date preserved!
      challanNo: inwardHeader.challanNo.trim() || `CH-${Math.floor(1000 + Math.random() * 9000)}`,
      challanDate: inwardHeader.challanDate || new Date().toISOString().split('T')[0],
      receivingDate: inwardHeader.receivingDate || new Date().toISOString().split('T')[0],
      grnNo: 'Pending Store GRN', // GRN is generated later by Stores after IQC!
      inTime: liveInTime, // Creation live In-Time preserved!
      vehicleNo: inwardHeader.vehicleNo.trim(),
      partyName: inwardHeader.partyName.trim(),
      descriptionOfMaterial: summaryDescription,
      quantity: totalQty,
      unit: primaryUnit,
      items: inwardItems.map(i => ({
        id: i.id,
        itemCode: i.itemCode?.trim() || undefined,
        materialName: i.materialName.trim(),
        materialType: i.materialType || (inwardHeader.materialCategory === 'Internal Company' ? 'paint' : 'substrate'),
        quantity: Number(i.quantity) || 1,
        unit: i.unit,
        batchNo: i.batchNo?.trim() || undefined,
        expiryDate: i.expiryDate || undefined,
        category: inwardHeader.materialCategory === 'Internal Company' ? 'COMPANY_CONSUMABLE' : 'PARTY_MATERIAL',
        rawSubstrate: i.rawSubstrate?.trim() || undefined
      })),
      totalQuantity: totalQty,
      materialCategory: inwardHeader.materialCategory,
      transporter: inwardHeader.transporter.trim() || 'Direct Delivery',
      driverName: inwardHeader.driverName.trim() || undefined,
      driverPhone: inwardHeader.driverPhone.trim() || undefined,
      ewayBillNo: inwardHeader.ewayBillNo.trim() || undefined,
      poNumber: inwardHeader.poNumber.trim() || undefined,
      totalBoxes: inwardHeader.totalBoxes.trim() || undefined,
      receivedBy: inwardHeader.receivedBy,
      securitySignature: inwardHeader.securitySignature,
      remarks: inwardHeader.remarks || 'Gate entry logged by Security. Awaiting Store receipt.',
      plant: (activePlant === 'ALL' ? 'Haridwar' : activePlant) as PlantLocation,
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

  const filteredInward = plantInwards.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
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
  });

  const filteredOutward = plantOutwards.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.gatePassNo?.toLowerCase().includes(q) ||
      item.partyName?.toLowerCase().includes(q) ||
      item.vehicleNo?.toLowerCase().includes(q) ||
      item.invoiceRef?.toLowerCase().includes(q) ||
      item.descriptionOfMaterial?.toLowerCase().includes(q) ||
      item.transporter?.toLowerCase().includes(q)
    );
  });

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

      {/* SaaS Contextual Header & Workbench Banner (Clean Editorial Header - No Action Buttons) */}
      <div className="bg-white rounded-[18px] border border-[#ececec] p-4 sm:p-5 shadow-xs flex items-center justify-between gap-4">
        <div className="space-y-1.5">
          {/* Breadcrumb Path & Meta Pills */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-[11px]">
            <span className="font-semibold text-[#17191c]">Gate Security</span>
            <span className="text-gray-300">/</span>
            <span className="text-[#777b86]">
              {activeTab === 'INWARD' ? 'Material Inward' : activeTab === 'OUTWARD' ? 'Material Outward' : activeTab === 'MASTER_DIRECTORY' ? 'Vendor & Party Master' : 'Vehicle Passes'}
            </span>
            <span className="text-gray-300">•</span>
            <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-mono font-bold text-[10px]">
              {activePlant} Unit
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#fafafb] text-[#777b86] border border-[#ececec] font-mono text-[10px] truncate max-w-[140px] sm:max-w-none">
              {currentUser.name}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <h1 className="text-lg sm:text-2xl font-serif text-[#17191c] font-normal tracking-tight leading-tight">
              {activeTab === 'INWARD' && 'Material Inward Intake Desk'}
              {activeTab === 'OUTWARD' && 'Material Outward Dispatch Desk'}
              {activeTab === 'GATE_PASS' && 'Vehicle Movement & Gate Barrier'}
              {activeTab === 'MASTER_DIRECTORY' && 'Finalised Vendors & Party Directory'}
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold shrink-0">
              Live QMS
            </span>
          </div>
        </div>
      </div>

      {/* Segmented View Switcher & Search Bar (Mobile Responsive) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-white p-2 sm:p-2.5 rounded-[16px] border border-[#ececec]">
        {/* Segmented View Switcher Buttons (Styled like IQC Dashboard) */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0">
          <button
            onClick={() => {
              setActiveTab('INWARD');
              setActiveSubTab('INWARD');
            }}
            className={`px-3.5 sm:px-4 py-2 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              activeTab === 'INWARD'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
            }`}
          >
            <ArrowDownLeft className={`w-3.5 h-3.5 ${activeTab === 'INWARD' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Inwards</span>
            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'INWARD' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}>
              {plantInwards.length}
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('OUTWARD');
              setActiveSubTab('OUTWARD');
            }}
            className={`px-3.5 sm:px-4 py-2 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              activeTab === 'OUTWARD'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
            }`}
          >
            <ArrowUpRight className={`w-3.5 h-3.5 ${activeTab === 'OUTWARD' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Outwards</span>
            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
              pendingStoreDispatchedFgGroups.length > 0
                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                : activeTab === 'OUTWARD'
                ? 'bg-[#f4e5be] text-[#8a6521]'
                : 'bg-[#f2f2f3] text-[#777b86]'
            }`}>
              {pendingStoreDispatchedFgGroups.length > 0
                ? `${pendingStoreDispatchedFgGroups.length} Ready • ${plantOutwards.length}`
                : plantOutwards.length}
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('GATE_PASS');
              setActiveSubTab('GATE_PASS');
            }}
            className={`px-3.5 sm:px-4 py-2 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              activeTab === 'GATE_PASS'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
            }`}
          >
            <Truck className={`w-3.5 h-3.5 ${activeTab === 'GATE_PASS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Vehicles</span>
            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'GATE_PASS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}>
              {plantGatePasses.length}
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('MASTER_DIRECTORY');
              setActiveSubTab('MASTER_DIRECTORY');
            }}
            className={`px-3.5 sm:px-4 py-2 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              activeTab === 'MASTER_DIRECTORY'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
            }`}
          >
            <Building2 className={`w-3.5 h-3.5 ${activeTab === 'MASTER_DIRECTORY' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>Vendors &amp; Parties</span>
            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'MASTER_DIRECTORY' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}>
              {finalisedVendors.length + learnedParties.length}
            </span>
          </button>
        </div>

        {/* Inline Compact Search */}
        <div className="relative flex-1 sm:max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="w-3.5 h-3.5 text-[#777b86]" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search Challan, Party, Vehicle, Material..."
            style={{ paddingLeft: '32px' }}
            className="w-full h-8.5 pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus:border-[#17191c] focus:bg-white transition"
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
      </div>

      {/* -------------------------------------------------------------------------- */}
      {/* TAB 1: SUBMITTED INWARDS (CONCISE 4 KEY COLUMNS + VIEW DETAILS & PDF)      */}
      {/* -------------------------------------------------------------------------- */}
      {activeTab === 'INWARD' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-serif font-normal text-[#17191c]">
                  Submitted Inwards Register ({filteredInward.length} records)
                </h2>
                <span className="text-[11px] text-[#777b86]">
                  Key Summary View • Click &quot;View Details&quot; for complete 12-field verification slip & printable PDF.
                </span>
              </div>
              <button
                onClick={openNewInwardModal}
                className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 text-[#c09748]" />
                <span>+ New Inward Entry</span>
              </button>
            </div>

            <div className="relative">
              {/* DESKTOP VIEW: Clean 4-Column Table */}
              <div ref={inwardTableRef} className="hidden sm:block overflow-x-auto max-h-[520px] overflow-y-auto no-scrollbar border border-[#ececec] rounded-[16px]">
                <table className="w-full text-left text-xs overflow-hidden">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2 px-3 whitespace-nowrap">1. INWARD REF & DATE</th>
                      <th className="py-2 px-3">2. SUPPLIER / PARTY</th>
                      <th className="py-2 px-3">3. MATERIAL & QUANTITY</th>
                      <th className="py-2 px-3 whitespace-nowrap">4. STATUS</th>
                      <th className="py-2 px-3 text-right whitespace-nowrap">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredInward.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-[#777b86]">
                          Koi inward record nahi mila. &quot;+ New Inward Entry&quot; button par click karke naya entry log karein.
                        </td>
                      </tr>
                    ) : (
                      filteredInward.map((item, idx) => {
                        const breakdown = formatUnitBreakdown(
                          item.items && item.items.length > 0
                            ? item.items
                            : [{ quantity: item.quantity || 1, unit: item.unit || 'Pcs' }]
                        );
                        return (
                          <tr key={item.srNo || idx} className="hover:bg-[#fafafb] transition-colors">
                            {/* 1. Inward Ref & Date */}
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-xs sm:text-[13px] text-[#c09748]">{item.srNo}</div>
                              <div className="text-[11px] text-[#777b86] mt-0.5">
                                {formatDateDDMMYYYY(item.date)}
                              </div>
                            </td>

                            {/* 2. Supplier / Party */}
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-xs sm:text-[13px] text-[#17191c] line-clamp-1" title={item.partyName}>
                                {item.partyName}
                              </div>
                              <div className="text-[11px] text-[#777b86] mt-0.5 font-mono">
                                {item.vehicleNo} • Ch: {item.challanNo}
                              </div>
                            </td>

                            {/* 3. Material & Quantity */}
                            <td className="py-2.5 px-3">
                              <div className="font-normal text-xs sm:text-[13px] text-[#17191c] max-w-xs truncate" title={item.descriptionOfMaterial}>
                                {item.descriptionOfMaterial}
                              </div>
                              <div className="font-mono font-bold text-xs sm:text-[13px] text-[#17191c] mt-0.5">
                                {breakdown.displayTotal}
                                {item.items && item.items.length > 1 && (
                                  <span className="text-[11px] text-[#777b86] font-normal font-sans ml-1.5">
                                    ({item.items.length} items)
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* 4. Status */}
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {item.grnNo && !item.grnNo.includes('Pending') ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-semibold inline-flex items-center gap-1">
                                  <BadgeCheck className="w-3 h-3 text-emerald-600" />
                                  <span>{item.grnNo}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  <span>Pending Store GRN</span>
                                </span>
                              )}
                            </td>

                            {/* 5. Action */}
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedInward(item)}
                                  className="px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95 shrink-0"
                                  title="View Full Verification Slip"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Details</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => downloadInwardPDF(item)}
                                  className="w-7 h-7 rounded-full border border-[#dcdfe4] bg-white hover:bg-[#17191c] hover:text-white hover:border-[#17191c] text-[#777b86] transition cursor-pointer flex items-center justify-center shadow-2xs shrink-0"
                                  title="Download PDF Pass"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* MOBILE VIEW (<640px): Ultra-Clean Responsive Cards */}
              <div className="sm:hidden space-y-2.5">
                {filteredInward.length === 0 ? (
                  <div className="p-6 text-center text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec]">
                    Koi inward record nahi mila.
                  </div>
                ) : (
                  filteredInward.map((item, idx) => {
                    const breakdown = formatUnitBreakdown(
                      item.items && item.items.length > 0
                        ? item.items
                        : [{ quantity: item.quantity || 1, unit: item.unit || 'Pcs' }]
                    );
                    return (
                      <div key={item.srNo || idx} className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                        {/* 1. Header: Ref No + Status Badge */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight shrink-0">
                            {item.srNo}
                          </span>
                          {item.grnNo && !item.grnNo.includes('Pending') ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold shrink-0">
                              {item.grnNo}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium shrink-0">
                              Pending Store GRN
                            </span>
                          )}
                        </div>

                        {/* 2. Core Body: Party Name, Date, Vehicle/Challan, Material & Total Qty */}
                        <div className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-xs text-[#17191c] truncate" title={item.partyName}>
                              {item.partyName}
                            </div>
                            <div className="text-[10.5px] text-[#777b86] shrink-0 font-medium">
                              {formatDateDDMMYYYY(item.date)}
                            </div>
                          </div>

                          <div className="text-[10.5px] font-mono text-[#777b86] truncate">
                            {item.vehicleNo} • Ch: {item.challanNo}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="text-[#777b86] truncate max-w-[65%]" title={item.descriptionOfMaterial}>
                              {item.descriptionOfMaterial}
                            </div>
                            <div className="font-mono font-bold text-xs text-[#17191c] shrink-0">
                              {breakdown.displayTotal}
                            </div>
                          </div>
                        </div>

                        {/* 3. Actions Footer */}
                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedInward(item)}
                            className="flex-1 h-9 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadInwardPDF(item)}
                            className="h-9 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                            title="Download PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Floating scroll indicator toast on desktop table */}
              <ScrollRemainingToast
                containerRef={inwardTableRef}
                totalCount={filteredInward.length}
                label="MORE INWARD RECORDS BELOW"
                position="bottom"
                className="hidden sm:flex"
              />
            </div>
        </div>
      </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* TAB 2: MATERIAL OUTWARD REGISTER (CONCISE 4 KEY COLUMNS + MOBILE CARDS)    */}
      {/* -------------------------------------------------------------------------- */}
      {activeTab === 'OUTWARD' && (
        <div className="space-y-4">

          {/* SECTION 0: STORES DISPATCHED FG QUEUE (1-CLICK SECURITY OUTWARD PASS) */}
          <div className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f2f2f3] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${pendingStoreDispatchedFgGroups.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-[#c09748]'}`} />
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
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${group.pdiCleared ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-white text-[#8a6521] border-[#f4e5be]'}`}>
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
                        <span className="font-bold text-emerald-700">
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
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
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
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold flex items-center gap-1 font-mono">
                              <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                              DISPATCH CLEARED
                            </span>
                          )}
                        </div>

                        {/* Customer & Qty */}
                        <div>
                          <div className="font-bold text-xs text-[#17191c] truncate">{inv.customer}</div>
                          <div className="text-[11px] text-[#777b86] flex items-center justify-between mt-0.5">
                            <span>WO: <strong className="font-mono text-[#17191c]">{inv.woNo}</strong></span>
                            <span className="font-mono font-bold text-emerald-800">{inv.totalBilledQty} pcs</span>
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
                            <div className="text-[10px] text-emerald-700 leading-snug font-medium pt-1 border-t border-emerald-100">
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
          <div className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-serif font-normal text-[#17191c]">
                  Material Outward Register ({filteredOutward.length} records)
                </h2>
                <span className="text-[11px] text-[#777b86]">
                  Key Summary View • Click &quot;View Details&quot; for complete gate pass verification slip & printable PDF.
                </span>
              </div>
              <button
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
                className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 text-[#c09748]" />
                <span>+ New Outward Gate Pass</span>
              </button>
            </div>

            <div className="relative">
              {/* DESKTOP VIEW: Clean 4-Column Table */}
              <div ref={outwardTableRef} className="hidden sm:block overflow-x-auto max-h-[520px] overflow-y-auto no-scrollbar border border-[#ececec] rounded-[16px]">
                <table className="w-full text-left text-xs overflow-hidden">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2 px-3 whitespace-nowrap">1. OUTWARD REF & DATE</th>
                      <th className="py-2 px-3">2. CUSTOMER / PARTY</th>
                      <th className="py-2 px-3">3. MATERIAL & QUANTITY</th>
                      <th className="py-2 px-3 whitespace-nowrap">4. STATUS</th>
                      <th className="py-2 px-3 text-right whitespace-nowrap">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredOutward.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-[#777b86]">
                          Koi outward record nahi mila. &quot;+ New Outward Gate Pass&quot; button par click karke naya dispatch log karein.
                        </td>
                      </tr>
                    ) : (
                      filteredOutward.map((item, idx) => (
                        <tr key={item.srNo || idx} className="hover:bg-[#fafafb] transition-colors">
                          {/* 1. Outward Ref & Date */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-xs sm:text-[13px] text-[#c09748]">{item.gatePassNo || item.srNo}</div>
                            <div className="text-[11px] text-[#777b86] mt-0.5">
                              {formatDateDDMMYYYY(item.date)} {item.outTime && `• ${item.outTime}`}
                            </div>
                          </td>

                          {/* 2. Customer / Party */}
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-xs sm:text-[13px] text-[#17191c] line-clamp-1" title={item.partyName}>
                              {item.partyName}
                            </div>
                            <div className="text-[11px] text-[#777b86] mt-0.5 font-mono">
                              {item.vehicleNo} • {item.transporter || 'Direct Dispatch'}
                            </div>
                          </td>

                          {/* 3. Material & Quantity */}
                          <td className="py-2.5 px-3">
                            <div className="font-normal text-xs sm:text-[13px] text-[#17191c] max-w-xs truncate" title={item.descriptionOfMaterial}>
                              {item.descriptionOfMaterial}
                            </div>
                            <div className="font-mono font-bold text-xs sm:text-[13px] text-[#17191c] mt-0.5">
                              {item.quantity} {item.unit || 'Pcs'}
                            </div>
                          </td>

                          {/* 4. Status */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-semibold inline-flex items-center gap-1">
                              <BadgeCheck className="w-3 h-3 text-emerald-600" />
                              <span>Dispatched</span>
                            </span>
                          </td>

                          {/* 5. Action */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedOutward(item)}
                                className="px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95 shrink-0"
                                title="View Full Verification Slip"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Details</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => downloadOutwardPDF(item)}
                                className="w-7 h-7 rounded-full border border-[#dcdfe4] bg-white hover:bg-[#17191c] hover:text-white hover:border-[#17191c] text-[#777b86] transition cursor-pointer flex items-center justify-center shadow-2xs shrink-0"
                                title="Download PDF Pass"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* MOBILE VIEW (<640px): Ultra-Clean Responsive Cards (Identical to Inward cards) */}
              <div className="sm:hidden space-y-2.5">
                {filteredOutward.length === 0 ? (
                  <div className="p-6 text-center text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec]">
                    Koi outward record nahi mila.
                  </div>
                ) : (
                  filteredOutward.map((item, idx) => (
                    <div key={item.srNo || idx} className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                      {/* 1. Header: Gate Pass No + Dispatched Status Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight shrink-0">
                          {item.gatePassNo || item.srNo}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold shrink-0">
                          Dispatched
                        </span>
                      </div>

                      {/* 2. Core Body: Party Name, Date, Vehicle/Transporter, Material & Total Qty */}
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-xs text-[#17191c] truncate" title={item.partyName}>
                            {item.partyName}
                          </div>
                          <div className="text-[10.5px] text-[#777b86] shrink-0 font-medium">
                            {formatDateDDMMYYYY(item.date)}
                          </div>
                        </div>

                        <div className="text-[10.5px] font-mono text-[#777b86] truncate">
                          {item.vehicleNo} • {item.transporter || 'Direct Dispatch'}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="text-[#777b86] truncate max-w-[65%]" title={item.descriptionOfMaterial}>
                            {item.descriptionOfMaterial}
                          </div>
                          <div className="font-mono font-bold text-xs text-[#17191c] shrink-0">
                            {item.quantity} {item.unit || 'Pcs'}
                          </div>
                        </div>
                      </div>

                      {/* 3. Actions Footer */}
                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedOutward(item)}
                          className="flex-1 h-9 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadOutwardPDF(item)}
                          className="h-9 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>
                  ))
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
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="bg-white p-3 sm:p-5 rounded-[18px] sm:rounded-[20px] border border-[#ececec] shadow-xs">
              <div className="text-[10.5px] sm:text-xs text-[#777b86] leading-tight">Active Passes</div>
              <div className="text-lg sm:text-2xl font-serif font-normal text-[#17191c] mt-1">
                {plantGatePasses.filter(p => p.status === 'Open').length}
              </div>
            </div>
            <div className="bg-white p-3 sm:p-5 rounded-[18px] sm:rounded-[20px] border border-[#ececec] shadow-xs">
              <div className="text-[10.5px] sm:text-xs text-[#777b86] leading-tight">Closed / Exited</div>
              <div className="text-lg sm:text-2xl font-serif font-normal text-emerald-700 mt-1">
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {plantGatePasses.map((gp) => (
              <div key={gp.gatePassNo} className="bg-white rounded-[20px] sm:rounded-[24px] border border-[#ececec] p-4 sm:p-5 shadow-xs space-y-3.5 sm:space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-[#ececec]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-xs text-[#17191c]">{gp.gatePassNo}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                      gp.status === 'Open' 
                        ? 'bg-amber-50 text-amber-800 border border-amber-200' 
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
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

                {gp.status === 'Open' && (
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={() => updateGatePassStatus(gp.gatePassNo, 'Closed')}
                      className="flex items-center justify-center px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-medium transition cursor-pointer shadow-xs w-full sm:w-auto"
                    >
                      Confirm Physical Exit & Close Pass
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* TAB 4: FINALISED VENDORS & AUTO-LEARNED PARTY DIRECTORY                    */}
      {/* -------------------------------------------------------------------------- */}
      {activeTab === 'MASTER_DIRECTORY' && (
        <div className="space-y-5">
          {/* Card 1: Finalised Company Vendors & Approved Materials */}
          <div className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ececec]">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase">
                    Internal Company Stock Master
                  </span>
                  <span className="text-xs font-mono text-[#777b86]">
                    {finalisedVendors.length} Finalised Vendor{finalisedVendors.length === 1 ? '' : 's'}
                  </span>
                </div>
                <h2 className="text-lg font-serif font-normal text-[#17191c] mt-1">
                  Finalised Vendors &amp; Approved Material Catalog
                </h2>
                <p className="text-xs text-[#777b86]">
                  Save approved company vendors and exact material names once. During Internal Company Gate Inward, materials are picked strictly from this list — zero spelling duplicates.
                </p>
              </div>

              <button
                type="button"
                onClick={openNewVendorModal}
                className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs shrink-0 active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                <span>+ Add Finalised Vendor</span>
              </button>
            </div>

            {(() => {
              const q = searchQuery.trim().toLowerCase();
              const visibleVendors = finalisedVendors.filter(
                v =>
                  !q ||
                  v.vendorName.toLowerCase().includes(q) ||
                  v.materials.some(
                    m =>
                      m.materialName.toLowerCase().includes(q) ||
                      (m.itemCode && m.itemCode.toLowerCase().includes(q))
                  )
              );

              if (visibleVendors.length === 0) {
                return (
                  <div className="p-8 text-center bg-[#fafafb] rounded-[18px] border border-dashed border-[#ececec] space-y-2">
                    <Building2 className="w-8 h-8 text-[#979799] mx-auto" />
                    <p className="font-serif text-base text-[#17191c]">
                      {finalisedVendors.length === 0 ? 'No Finalised Vendors Saved Yet' : 'No Matching Vendors Found'}
                    </p>
                    <p className="text-xs text-[#777b86]">
                      Click <strong>&quot;+ Add Finalised Vendor&quot;</strong> to register paint/chemical vendors and their exact approved material catalog.
                    </p>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleVendors.map(vendor => (
                    <div key={vendor.id} className="p-4 rounded-[20px] bg-[#fafafb] border border-[#ececec] space-y-3 hover:border-[#c09748] transition">
                      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#ececec]">
                        <div>
                          <div className="font-serif text-base text-[#17191c]">{vendor.vendorName}</div>
                          <div className="text-[11px] font-mono text-[#777b86] flex flex-wrap gap-2 mt-0.5">
                            <span>{vendor.materials.length} Approved Material{vendor.materials.length === 1 ? '' : 's'}</span>
                            {vendor.contactPerson && <span>• {vendor.contactPerson}</span>}
                            {vendor.phone && <span>• {vendor.phone}</span>}
                            {vendor.gstNo && <span>• GST: {vendor.gstNo}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditVendorModal(vendor)}
                            className="px-3 py-1 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Edit className="w-3 h-3 text-[#c09748]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete Finalised Vendor "${vendor.vendorName}"?`)) {
                                deleteFinalisedVendor(vendor.id);
                              }
                            }}
                            className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                            title="Delete Vendor"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {vendor.materials.map(mat => (
                          <span
                            key={mat.id}
                            className="max-w-full px-2.5 py-1 rounded-full bg-white border border-[#f4e5be] text-[11px] text-[#17191c] inline-flex flex-wrap items-center gap-1.5 shadow-2xs"
                          >
                            <span className="font-semibold break-words">{mat.materialName}</span>
                            {mat.itemCode && <span className="font-mono text-[10px] text-[#8a6521]">[{mat.itemCode}]</span>}
                            <span className="font-mono text-[10px] text-[#777b86]">• {mat.defaultUnit}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Card 2: Auto-Learned Party & Material Memory (Party Material Inwards) */}
          <div className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-bold uppercase">
                    Auto-Saved From Party Inwards
                  </span>
                  <span className="text-xs font-mono text-[#777b86]">
                    {learnedParties.length} Saved Part{learnedParties.length === 1 ? 'y' : 'ies'}
                  </span>
                </div>
                <h2 className="text-lg font-serif font-normal text-[#17191c] mt-1">
                  Learned Party &amp; Substrate Suggestions
                </h2>
                <p className="text-xs text-[#777b86]">
                  Every new Party Material Inward automatically saves the Party Name and its Material Descriptions here so typing 1–2 letters next time auto-suggests exact names.
                </p>
              </div>
            </div>

            {(() => {
              const q = searchQuery.trim().toLowerCase();
              const visibleParties = learnedParties.filter(
                p =>
                  !q ||
                  p.partyName.toLowerCase().includes(q) ||
                  p.materials.some(
                    m =>
                      m.materialName.toLowerCase().includes(q) ||
                      (m.itemCode && m.itemCode.toLowerCase().includes(q))
                  )
              );

              if (visibleParties.length === 0) {
                return (
                  <div className="p-8 text-center bg-[#fafafb] rounded-[18px] border border-dashed border-[#ececec] text-xs text-[#777b86]">
                    {learnedParties.length === 0
                      ? 'Party Material Inwards submit hone ke baad unke Party Names aur Materials yahan automatically save ho jayenge.'
                      : 'No learned parties matching your search.'}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleParties.map(party => (
                    <div key={party.id} className="p-4 rounded-[20px] bg-[#fafafb] border border-[#ececec] space-y-2.5">
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#ececec]">
                        <div>
                          <div className="font-semibold text-sm text-[#17191c]">{party.partyName}</div>
                          <div className="text-[11px] font-mono text-[#777b86]">
                            {party.materials.length} Saved Material{party.materials.length === 1 ? '' : 's'}
                            {party.lastInwardDate ? ` • Last Inward: ${party.lastInwardDate}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Remove saved suggestions for "${party.partyName}"?`)) {
                              deleteLearnedParty(party.id);
                            }
                          }}
                          className="p-1.5 rounded-full text-[#777b86] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                          title="Remove Saved Party"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {party.materials.map((mat, mIdx) => (
                          <span
                            key={`${mat.materialName}-${mIdx}`}
                            className="max-w-full px-2.5 py-1 rounded-full bg-white border border-[#ececec] text-[11px] text-[#17191c] inline-flex flex-wrap items-center gap-1.5"
                          >
                            <span className="font-medium break-words">{mat.materialName}</span>
                            {mat.itemCode && <span className="font-mono text-[10px] text-[#8a6521]">[{mat.itemCode}]</span>}
                            <span className="font-mono text-[10px] text-[#777b86]">• {mat.defaultUnit}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateLearnedParty(party.id, {
                                  materials: party.materials.filter((_, idx) => idx !== mIdx)
                                })
                              }
                              className="text-[#979799] hover:text-rose-600 cursor-pointer ml-0.5"
                              title="Remove this saved material"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* POPUP MODAL: PROFESSIONAL VIEW DETAILS SLIP & PRINT/PDF                    */}
      {/* -------------------------------------------------------------------------- */}
      {selectedInward && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-4xl w-full p-4 sm:p-8 shadow-2xl border border-[#ececec] space-y-5 sm:space-y-6 max-h-[92dvh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="pb-4 border-b border-[#ececec] space-y-2.5">
              {/* Row 1: Title & Close Button */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-lg sm:text-2xl font-serif text-[#17191c] font-normal tracking-tight">
                    Gate Inward Verification Slip
                  </h3>
                  <p className="text-[11px] font-mono text-[#777b86]">
                    Security Gate Material Intake Record • PaintKing Surface Solutions
                  </p>
                </div>

                <button 
                  onClick={() => setSelectedInward(null)}
                  className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-gray-100 text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Row 2: Clean Badge Metadata Strip */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-[10px] sm:text-[11px]">
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                  PK-SEC-INW-001 (Rev 00)
                </span>
                <span className="font-mono font-bold text-[#17191c] bg-[#fafafb] px-2.5 py-0.5 rounded-full border border-[#ececec]">
                  Gate Pass: {selectedInward.srNo}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-bold border ${
                  selectedInward.grnNo && !selectedInward.grnNo.includes('Pending')
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}>
                  {selectedInward.grnNo && !selectedInward.grnNo.includes('Pending')
                    ? `✓ GRN: ${selectedInward.grnNo}`
                    : 'Pending Store GRN'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full font-mono bg-gray-100 text-[#777b86] border border-gray-200 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#777b86]" />
                  <span>{formatDateDDMMYYYY(selectedInward.receivingDate || selectedInward.date)} at {selectedInward.inTime || '10:30 AM'}</span>
                </span>
              </div>
            </div>

            {/* 8 Structured Summary Cards (2-4 Responsive Grid) */}
            {(() => {
              const breakdown = formatUnitBreakdown(
                selectedInward.items && selectedInward.items.length > 0
                  ? selectedInward.items
                  : [{ quantity: selectedInward.quantity || 1, unit: selectedInward.unit || 'Pcs' }]
              );

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Card 1 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Inward Sr No & Time</span>
                      <div className="font-mono font-bold text-sm text-[#c09748]">{selectedInward.srNo}</div>
                      <div className="text-[11px] text-[#777b86]">
                        {formatDateDDMMYYYY(selectedInward.receivingDate || selectedInward.date)} • {selectedInward.inTime || '10:30 AM'}
                      </div>
                    </div>

                    {/* Card 2 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Supplier / Party</span>
                      <div className="font-semibold text-xs text-[#17191c] truncate" title={selectedInward.partyName}>
                        {selectedInward.partyName}
                      </div>
                      <div className="text-[11px] font-mono text-[#777b86]">
                        Challan: <strong className="text-[#17191c]">{selectedInward.challanNo}</strong>
                      </div>
                    </div>

                    {/* Card 3 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Vehicle & Driver</span>
                      <div className="font-mono font-bold text-xs text-[#17191c]">{selectedInward.vehicleNo}</div>
                      <div className="text-[11px] text-[#777b86]">
                        Driver: {selectedInward.driverPhone || 'On File'}
                      </div>
                    </div>

                    {/* Card 4 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Transporter & E-Way</span>
                      <div className="font-medium text-xs text-[#17191c] truncate" title={selectedInward.transporter || 'Direct Delivery'}>
                        {selectedInward.transporter || 'Direct Delivery'}
                      </div>
                      <div className="text-[11px] font-mono text-[#777b86]">
                        E-Way: <span className="font-semibold text-[#17191c]">{selectedInward.ewayBillNo || '-'}</span>
                      </div>
                    </div>

                    {/* Card 5 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Total Recorded Qty</span>
                      <div className="font-mono font-bold text-xs text-emerald-800">{breakdown.displayTotal}</div>
                      <div className="text-[11px] text-[#777b86]">
                        {selectedInward.items?.length || 1} Line Item(s)
                        {selectedInward.totalBoxes ? ` • ${selectedInward.totalBoxes}` : ''}
                        {selectedInward.monthlyLotNo ? ` • Lot No. ${selectedInward.monthlyLotNo}` : ''}
                      </div>
                    </div>

                    {/* Card 6 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Challan Date</span>
                      <div className="font-medium text-xs text-[#17191c]">
                        {formatDateDDMMYYYY(selectedInward.challanDate || selectedInward.date)}
                      </div>
                      <div className="text-[11px] text-[#777b86]">Vendor Dispatched Date</div>
                    </div>

                    {/* Card 7 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">Store GRN Status</span>
                      <div className={`font-mono font-bold text-xs ${selectedInward.grnNo && !selectedInward.grnNo.includes('Pending') ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {selectedInward.grnNo && !selectedInward.grnNo.includes('Pending') ? selectedInward.grnNo : 'Pending Store GRN'}
                      </div>
                      <div className="text-[11px] text-[#777b86]">
                        {selectedInward.grnNo && !selectedInward.grnNo.includes('Pending') ? 'Material Intake in Stores' : 'Awaiting Store Intake'}
                      </div>
                    </div>

                    {/* Card 8 */}
                    <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                      <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block">IQC Quality Status</span>
                      <div className={`font-semibold text-xs ${
                        selectedInward.iqcStatus === 'Accepted'
                          ? 'text-emerald-700'
                          : selectedInward.iqcStatus === 'Hold'
                          ? 'text-amber-700'
                          : selectedInward.iqcStatus === 'Rejected'
                          ? 'text-rose-700'
                          : 'text-[#777b86]'
                      }`}>
                        {selectedInward.iqcStatus ? `${selectedInward.iqcStatus}` : 'Pending IQC'}
                      </div>
                      <div className="text-[11px] text-[#777b86]">
                        {selectedInward.iqcStatus === 'Accepted' ? '✓ Cleared for Production' : 'Quality Intake Audit'}
                      </div>
                    </div>
                  </div>

                  {/* Material Items Breakdown Table */}
                  <div className="space-y-2">
                    {(() => {
                      const hasItemCode = selectedInward.items?.some(it => it.itemCode && it.itemCode.trim().length > 0);
                      const totalColSpan = hasItemCode ? 3 : 2;

                      return (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#17191c] uppercase tracking-wider">
                              Material Line Items Intake ({selectedInward.items?.length || 1} Items)
                            </span>
                            <span className="text-[11px] font-mono font-semibold text-[#17191c] bg-[#fafafb] px-2.5 py-1 rounded-full border border-[#ececec]">
                              Total: {breakdown.displayTotal}
                            </span>
                          </div>

                          {/* Desktop Breakdown Table */}
                          <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead className="bg-[#f2f2f3] text-[#17191c] font-semibold border-b border-[#ececec]">
                                  <tr>
                                    <th className="p-3 w-14 text-center">SR NO.</th>
                                    {hasItemCode && <th className="p-3 w-32 min-w-[120px]">Item / Part Code</th>}
                                    <th className="p-3 min-w-[200px]">Material Description</th>
                                    <th className="p-3 text-center w-28 whitespace-nowrap">Quantity</th>
                                    <th className="p-3 text-center w-20 whitespace-nowrap">Unit</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                                  {selectedInward.items && selectedInward.items.length > 0 ? (
                                    selectedInward.items.map((it, idx) => (
                                      <tr key={it.id || idx} className="hover:bg-[#fafafb] transition">
                                        <td className="p-3 text-center font-mono text-[#777b86] font-semibold">{idx + 1}</td>
                                        {hasItemCode && (
                                          <td className="p-3 font-mono text-xs font-medium text-[#17191c]">
                                            {it.itemCode || '-'}
                                          </td>
                                        )}
                                        <td className="p-3 font-medium text-[#17191c]">
                                          {it.materialName}
                                        </td>
                                        <td className="p-3 text-center font-mono font-bold text-emerald-800">{it.quantity}</td>
                                        <td className="p-3 text-center text-[#777b86]">{it.unit}</td>
                                      </tr>
                                    ))
                                  ) : (
                                    <tr className="hover:bg-[#fafafb] transition">
                                      <td className="p-3 text-center font-mono text-[#777b86] font-semibold">1</td>
                                      {hasItemCode && <td className="p-3 text-center font-mono text-[#777b86]">-</td>}
                                      <td className="p-3 font-medium text-[#17191c]">{selectedInward.descriptionOfMaterial}</td>
                                      <td className="p-3 text-center font-mono font-bold text-emerald-800">{selectedInward.quantity}</td>
                                      <td className="p-3 text-center text-[#777b86]">{selectedInward.unit}</td>
                                    </tr>
                                  )}
                                </tbody>
                                <tfoot className="border-t-2 border-[#ececec] bg-[#fafafb]">
                                  {breakdown.isSingleUnit ? (
                                    <tr className="font-bold">
                                      <td colSpan={totalColSpan} className="p-3 text-right text-[11px] uppercase tracking-wider text-[#17191c]">
                                        Total Quantity Received
                                      </td>
                                      <td className="p-3 text-center font-mono text-sm text-[#17191c]">
                                        {breakdown.totalQty}
                                      </td>
                                      <td className="p-3 text-center font-medium text-[#17191c]">
                                        {breakdown.primaryUnit}
                                      </td>
                                    </tr>
                                  ) : (
                                    <>
                                      {breakdown.multiItemUnitTotals.length > 0 &&
                                        breakdown.multiItemUnitTotals.map(u => (
                                          <tr key={u.unit} className="text-xs">
                                            <td colSpan={totalColSpan} className="p-2.5 text-right font-medium text-[#777b86]">
                                              Sub-Total ({u.unit} • {u.itemCount} items)
                                            </td>
                                            <td className="p-2.5 text-center font-mono font-bold text-[#17191c]">
                                              {u.quantity}
                                            </td>
                                            <td className="p-2.5 text-center text-[#777b86]">
                                              {u.unit}
                                            </td>
                                          </tr>
                                        ))}
                                      <tr className="bg-[#f2f2f3] font-bold">
                                        <td colSpan={totalColSpan} className="p-3 text-right text-[11px] uppercase tracking-wider text-[#17191c]">
                                          Consolidated Total ({selectedInward.items?.length || 1} Line Items)
                                        </td>
                                        <td className="p-3 text-center font-mono text-xs text-[#17191c]">
                                          {selectedInward.items?.length || 1} Items
                                        </td>
                                        <td className="p-3 text-center text-xs text-[#777b86]">
                                          Various
                                        </td>
                                      </tr>
                                    </>
                                  )}
                                </tfoot>
                              </table>
                            </div>
                          </div>

                          {/* Mobile (<640px) Clean Stacked Item Cards */}
                          <div className="sm:hidden space-y-2">
                            {(selectedInward.items && selectedInward.items.length > 0
                              ? selectedInward.items
                              : [{ id: '1', itemCode: '', materialName: selectedInward.descriptionOfMaterial, quantity: selectedInward.quantity || 1, unit: selectedInward.unit || 'Pcs' }]
                            ).map((it, idx) => (
                              <div key={it.id || idx} className="p-3 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-start justify-between gap-2.5">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono text-[10px] font-bold text-[#8a6521] bg-[#faf3e0] px-1.5 py-0.2 rounded-full border border-[#f4e5be]">
                                      #{idx + 1}
                                    </span>
                                    {it.itemCode && (
                                      <span className="font-mono text-[10.5px] font-semibold text-[#777b86]">
                                        {it.itemCode}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs font-medium text-[#17191c] break-words">
                                    {it.materialName}
                                  </div>
                                </div>
                                <div className="font-mono font-bold text-xs text-emerald-800 shrink-0 text-right">
                                  {it.quantity} <span className="font-normal text-[11px] text-[#777b86]">{it.unit}</span>
                                </div>
                              </div>
                            ))}
                            <div className="p-3 rounded-[14px] bg-[#f2f2f3] border border-[#ececec] flex items-center justify-between gap-2 text-xs font-bold text-[#17191c]">
                              <span className="uppercase tracking-wider text-[10.5px]">Total Quantity Received</span>
                              <span className="font-mono">{breakdown.displayTotal}</span>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </>
              );
            })()}

            {/* Custody & Inspection Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-[#777b86] uppercase block">Received By (Store Dept)</span>
                  <div className="font-bold text-xs text-[#17191c] mt-0.5 break-words">{selectedInward.receivedBy || 'Manoj Tiwari (Store Dept)'}</div>
                  <div className="text-[10px] text-emerald-700 font-medium mt-0.5">
                    Physical Store Intake Confirmed
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  ✓ Store Clearance
                </span>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-[#777b86] uppercase block">Security Officer Signature</span>
                  <div className="font-bold text-xs text-[#17191c] mt-0.5 break-words">{selectedInward.securitySignature || 'Ram Singh (Gate Security)'}</div>
                  <div className="text-[10px] text-[#777b86] font-mono mt-0.5">
                    Gate Seal Verified at Intake
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  ✓ Gate Verified
                </span>
              </div>

              <div className="sm:col-span-2 p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block mb-0.5">
                  Physical Verification Remarks
                </span>
                <div className="text-xs text-[#17191c] font-medium">{selectedInward.remarks || 'Boxes intact, physical seal verified at gate barrier.'}</div>
              </div>
            </div>

            {/* Modal Actions Bar (Email, Download PDF, Print, Close) */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#ececec]">
              <div className="text-[11px] text-[#777b86] font-mono text-center sm:text-left hidden lg:block">
                ISO 9001:2015 & IATF 16949 Certified Operational Record
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setEmailModalPayload(composeGatePassEmailDraft(selectedInward))}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 whitespace-nowrap"
                  title="Compose and Email Inward Gate Pass to Party"
                >
                  <Mail className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Email Pass</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadInwardPDF(selectedInward)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Download PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-[#e5e7eb] bg-white text-[#777b86] hover:bg-gray-50 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedInward(null)}
                  className="flex items-center justify-center px-4 py-2 rounded-full border border-[#e5e7eb] bg-white text-[#777b86] hover:bg-gray-50 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* POPUP MODAL: OUTWARD VIEW DETAILS SLIP & PRINT/PDF                         */}
      {/* -------------------------------------------------------------------------- */}
      {selectedOutward && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-3xl w-full p-4 sm:p-8 shadow-2xl border border-[#ececec] space-y-5 sm:space-y-6 max-h-[92dvh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="pb-4 border-b border-[#ececec] space-y-2.5">
              {/* Row 1: Title & Close Button */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-lg sm:text-2xl font-serif text-[#17191c] font-normal tracking-tight">
                    Gate Outward Verification Slip
                  </h3>
                  <p className="text-[11px] font-mono text-[#777b86]">
                    Finished Goods Dispatch & Exit Record • PaintKing Surface Solutions
                  </p>
                </div>

                <button 
                  onClick={() => setSelectedOutward(null)}
                  className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-gray-100 text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Row 2: Clean Badge Metadata Strip */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-[10px] sm:text-[11px]">
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                  PK-SEC-OUT-001 (Rev 00)
                </span>
                <span className="font-mono font-bold text-[#17191c] bg-[#fafafb] px-2.5 py-0.5 rounded-full border border-[#ececec]">
                  Gate Pass: {selectedOutward.gatePassNo || selectedOutward.srNo}
                </span>
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  ✓ Dispatched & Passed
                </span>
                <span className="px-2.5 py-0.5 rounded-full font-mono bg-gray-100 text-[#777b86] border border-gray-200 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#777b86]" />
                  <span>{formatDateDDMMYYYY(selectedOutward.date)} at {selectedOutward.outTime || '04:30 PM'}</span>
                </span>
              </div>
            </div>

            {/* 9 Structured Summary Cards (3 Rows x 3 Columns) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Row 1 */}
              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Outward Sr No.</span>
                <div className="font-mono font-bold text-sm text-[#c09748]">{selectedOutward.srNo}</div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Gate Pass No.</span>
                <div className="font-mono text-xs font-bold text-[#17191c]">{selectedOutward.gatePassNo}</div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Dispatch Date & Time</span>
                <div className="text-xs font-medium text-[#777b86]">{formatDateDDMMYYYY(selectedOutward.date)} {selectedOutward.outTime && `• ${selectedOutward.outTime}`}</div>
              </div>

              {/* Row 2 */}
              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Customer / Party Name</span>
                <div className="text-xs font-medium text-[#777b86] truncate" title={selectedOutward.partyName}>{selectedOutward.partyName}</div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Vehicle Number</span>
                <div className="font-mono text-xs font-medium text-[#777b86]">{selectedOutward.vehicleNo}</div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Transporter / Courier</span>
                <div className="text-xs font-medium text-[#777b86]">{selectedOutward.transporter || 'Direct Dispatch'}</div>
              </div>

              {/* Row 3 */}
              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Total Dispatched Qty</span>
                <div className="font-mono font-bold text-xs text-[#17191c]">{selectedOutward.quantity} {selectedOutward.unit || 'Pcs'}</div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Linked Tax Invoice</span>
                <div className="font-mono text-xs font-medium text-[#777b86]">{(selectedOutward as any).invoiceRef || 'Direct Dispatch'}</div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-semibold text-[#17191c] uppercase tracking-wider block">Operational Plant</span>
                <div className="font-mono text-xs font-medium text-[#777b86]">{selectedOutward.plant || activePlant} Unit</div>
              </div>
            </div>

            {/* Material Items Breakdown (Desktop Table + Mobile Card) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#777b86] uppercase tracking-wider">
                  Finished Goods & Material Breakdown
                </span>
                <span className="text-[11px] font-mono font-semibold text-[#17191c] bg-[#fafafb] px-2.5 py-1 rounded-full border border-[#ececec]">
                  Total: {selectedOutward.quantity} {selectedOutward.unit || 'Pcs'}
                </span>
              </div>

              <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-semibold text-[11px]">
                      <tr className="divide-x divide-[#ececec]">
                        <th className="p-2.5 w-14 text-center">SR NO.</th>
                        <th className="p-2.5">Material Description</th>
                        <th className="p-2.5 text-center w-28">Quantity</th>
                        <th className="p-2.5 text-center w-20">Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c] text-xs">
                      <tr className="divide-x divide-[#ececec]">
                        <td className="p-2.5 text-center font-mono text-[#777b86]">1</td>
                        <td className="p-2.5 font-medium">{selectedOutward.descriptionOfMaterial}</td>
                        <td className="p-2.5 text-center font-mono font-semibold">{selectedOutward.quantity}</td>
                        <td className="p-2.5 text-center text-[#777b86]">{selectedOutward.unit || 'Pcs'}</td>
                      </tr>
                    </tbody>
                    <tfoot className="border-t-2 border-[#ececec] bg-[#fafafb]">
                      <tr className="divide-x divide-[#ececec] font-bold">
                        <td colSpan={2} className="p-2.5 text-right text-[11px] uppercase tracking-wider text-[#17191c]">
                          Total Quantity Dispatched
                        </td>
                        <td className="p-2.5 text-center font-mono text-sm text-[#17191c]">
                          {selectedOutward.quantity}
                        </td>
                        <td className="p-2.5 text-center font-medium text-[#17191c]">
                          {selectedOutward.unit || 'Pcs'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="sm:hidden space-y-2">
                <div className="p-3 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-start justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <span className="font-mono text-[10px] font-bold text-[#8a6521] bg-[#faf3e0] px-1.5 py-0.2 rounded-full border border-[#f4e5be]">
                      #1
                    </span>
                    <div className="text-xs font-medium text-[#17191c] break-words">
                      {selectedOutward.descriptionOfMaterial}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-xs text-emerald-800 shrink-0 text-right">
                    {selectedOutward.quantity} <span className="font-normal text-[11px] text-[#777b86]">{selectedOutward.unit || 'Pcs'}</span>
                  </div>
                </div>
                <div className="p-3 rounded-[14px] bg-[#f2f2f3] border border-[#ececec] flex items-center justify-between gap-2 text-xs font-bold text-[#17191c]">
                  <span className="uppercase tracking-wider text-[10.5px]">Total Quantity Dispatched</span>
                  <span className="font-mono">{selectedOutward.quantity} {selectedOutward.unit || 'Pcs'}</span>
                </div>
              </div>
            </div>

            {/* Custody & Inspection Note */}
            <div className="p-4 rounded-[16px] bg-[#fafafb] border border-[#ececec] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block mb-1">
                  Dispatch Incharge
                </span>
                <div className="font-medium text-[#17191c]">Authorized Dispatch Desk</div>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block mb-1">
                  Security Officer Signature
                </span>
                <div className="font-mono text-[#17191c] flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-600" />
                  <span>{selectedOutward.securitySignature || 'Ram Singh (Gate Security)'}</span>
                </div>
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-[#ececec]">
                <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block mb-0.5">
                  Gate Verification & Remarks
                </span>
                <div className="text-[#777b86]">{selectedOutward.remarks || 'Outward verified at factory gate barrier. Material cleared for physical transit.'}</div>
              </div>
            </div>

            {/* Modal Actions Bar (Download PDF, Print, Close) */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#ececec]">
              <div className="text-[11px] text-[#777b86] font-mono text-center sm:text-left hidden lg:block">
                ISO 9001:2015 & IATF 16949 Certified Operational Record
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setEmailModalPayload(composeGateOutwardEmailDraft(selectedOutward))}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 whitespace-nowrap"
                  title="Compose and Email Outward Gate Pass to Party"
                >
                  <Mail className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Email Pass</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadOutwardPDF(selectedOutward)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Download PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-[#e5e7eb] bg-white text-[#777b86] hover:bg-gray-50 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedOutward(null)}
                  className="flex items-center justify-center px-4 py-2 rounded-full border border-[#e5e7eb] bg-white text-[#777b86] hover:bg-gray-50 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------- */}
      {/* FULL-PAGE DEDICATED MATERIAL INWARD VIEW (JobCardModal 1520px Canvas)      */}
      {/* -------------------------------------------------------------------------- */}
      {showInwardModal && (
        <div className="fixed inset-0 z-50 bg-[#fafafb] overflow-y-auto overflow-x-hidden w-full h-[100dvh] flex flex-col font-sans antialiased text-[#17191c]">
          
          {/* 1. STICKY TOP HEADER (Max width 1520px matching JobCardModal) */}
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#ececec] px-3.5 sm:px-8 lg:px-10 py-3 sm:py-3.5 shadow-2xs">
            <div className="max-w-[1520px] mx-auto w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowInwardModal(false)}
                  className="p-2 sm:px-3 sm:py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] transition cursor-pointer active:scale-95 flex items-center gap-1.5 text-xs font-semibold shrink-0"
                  title="Return to Gate Pass Register"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Back to Gate Pass</span>
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
                      INWARD • PART {inwardStep}/2
                    </span>
                    <span className="text-[10.5px] sm:text-[11px] font-mono text-[#777b86] truncate">
                      {activePlant} • {inwardHeader.materialCategory}
                    </span>
                  </div>
                  <h1 className="text-xs sm:text-base font-serif text-[#17191c] font-normal leading-tight mt-0.5 truncate">
                    {inwardStep === 1 
                      ? 'Part 1: General & Logistics Information' 
                      : `Part 2: Material Line Items (${inwardItems.length} Items)`}
                  </h1>
                </div>
              </div>

              {/* Close Button */}
              <button 
                type="button"
                onClick={() => setShowInwardModal(false)}
                className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                title="Close Form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* 2. STANDARDIZED COMPACT CONNECTED PILL STEPPER */}
          <div className="bg-white border-b border-[#ececec] py-2 px-4">
            <div className="flex items-center justify-center gap-2 sm:gap-3 overflow-x-auto no-scrollbar">
              {[
                { num: 1, label: '1. General & Logistics' },
                { num: 2, label: `2. Material Items (${inwardItems.length})` }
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
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-2 border shrink-0 ${
                        isActive
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs ring-1 ring-[#c09748]/20'
                          : isDone
                          ? 'bg-[#faf7ed] text-[#17191c] border-[#f4e5be]'
                          : 'bg-white text-[#777b86] border-[#e5e7eb] hover:border-gray-400'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono font-bold ${
                        isActive
                          ? 'bg-[#c09748] text-white shadow-2xs'
                          : isDone
                          ? 'bg-[#8a6521] text-white'
                          : 'bg-gray-200 text-[#777b86]'
                      }`}>
                        {isDone ? '✓' : st.num}
                      </span>
                      <span>{st.label}</span>
                    </button>
                    {idx < arr.length - 1 && (
                      <div className="w-6 sm:w-10 h-px bg-[#e5e7eb] shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* 3. MAIN FORM CANVAS (Full 1520px width matching JobCardModal) */}
          <main className="flex-1 max-w-[1520px] mx-auto w-full px-4 sm:px-8 lg:px-10 py-6 space-y-6 pb-24">
            {/* Validation Error Banner */}
            {formError && (
              <div className="p-4 rounded-[20px] bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-3 shadow-2xs animate-in fade-in duration-150">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
                <span className="font-semibold">{formError}</span>
              </div>
            )}

            <form onSubmit={handleInwardSubmit} className="space-y-6">
              {/* ================================================================ */}
              {/* PART 1: GENERAL & LOGISTICS INFORMATION                         */}
              {/* ================================================================ */}
              {inwardStep === 1 && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  
                  {/* Top Live Security Gate Inward Strip */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 rounded-[20px] sm:rounded-[24px] bg-[#faf7ed] border border-[#f4e5be] shadow-2xs">
                    <div className="flex items-center gap-3.5">
                      <div className="w-9 h-9 rounded-full bg-[#f4e5be]/70 flex items-center justify-center shrink-0">
                        <Truck className="w-4 h-4 text-[#8a6521]" />
                      </div>
                      <div className="text-xs">
                        <span className="font-mono uppercase font-bold text-[#8a6521] tracking-wide mr-2">
                          GATE SECURITY INWARD DESK:
                        </span>
                        <span className="text-[#555863]">
                          Log incoming vehicle, verify supplier delivery challan, check package seal, and route for Store verification.
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-2 self-start sm:self-auto">
                      <span className="text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] px-3.5 py-1 rounded-full uppercase tracking-wider shadow-2xs">
                        Plant: {activePlant} • Gate Verification
                      </span>
                    </div>
                  </div>

                  {/* Section 1: Inward Material Category Selection */}
                  <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                    <div className="pb-3 border-b border-[#ececec] flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center font-bold font-mono text-xs shadow-2xs">
                          1
                        </span>
                        <div>
                          <span className="text-[10px] font-bold text-[#c09748] uppercase tracking-wider font-mono block">
                            Point 1: Inward Material Classification
                          </span>
                          <h3 className="text-sm sm:text-base font-serif text-[#17191c] font-normal">
                            Select Material Category
                          </h3>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {/* Option 1: Party Material */}
                      <button
                        type="button"
                        onClick={() => {
                          setInwardHeader({ ...inwardHeader, materialCategory: 'Party Material' });
                          setInwardItems(prev => prev.map(item => ({
                            ...item,
                            materialType: 'substrate',
                            unit: item.unit === 'Litres' ? 'Pcs' : item.unit
                          })));
                        }}
                        className={`p-4 sm:p-4.5 rounded-[18px] border text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
                          inwardHeader.materialCategory === 'Party Material'
                            ? 'border-[#17191c] bg-[#fafafb] ring-2 ring-[#17191c]/15 shadow-2xs'
                            : 'border-[#e5e7eb] bg-white hover:border-gray-300 hover:bg-[#fafafb]/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
                            <Layers className="w-4.5 h-4.5 text-[#8a6521]" />
                          </div>
                          <div className="text-sm sm:text-base font-semibold text-[#17191c] font-sans">
                            Party Material
                          </div>
                        </div>
                        <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          inwardHeader.materialCategory === 'Party Material' ? 'border-[#17191c] bg-[#17191c]' : 'border-gray-300'
                        }`}
                        >
                          {inwardHeader.materialCategory === 'Party Material' && (
                            <div className="w-2 h-2 rounded-full bg-white" />
                          )}
                        </div>
                      </button>

                      {/* Option 2: Internal Company Material */}
                      <button
                        type="button"
                        onClick={() => {
                          setInwardHeader({ ...inwardHeader, materialCategory: 'Internal Company' });
                          setInwardItems(prev => prev.map(item => ({
                            ...item,
                            materialType: item.materialType === 'substrate' ? 'paint' : item.materialType,
                            unit: item.unit === 'Pcs' ? 'Litres' : item.unit
                          })));
                        }}
                        className={`p-4 sm:p-4.5 rounded-[18px] border text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
                          inwardHeader.materialCategory === 'Internal Company'
                            ? 'border-[#17191c] bg-[#fafafb] ring-2 ring-[#17191c]/15 shadow-2xs'
                            : 'border-[#e5e7eb] bg-white hover:border-gray-300 hover:bg-[#fafafb]/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#faf7ed] border border-[#f4e5be] flex items-center justify-center shrink-0">
                            <Sparkles className="w-4.5 h-4.5 text-[#8a6521]" />
                          </div>
                          <div className="text-sm sm:text-base font-semibold text-[#17191c] font-sans">
                            Internal Company Material
                          </div>
                        </div>
                        <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          inwardHeader.materialCategory === 'Internal Company' ? 'border-[#17191c] bg-[#17191c]' : 'border-gray-300'
                        }`}
                        >
                          {inwardHeader.materialCategory === 'Internal Company' && (
                            <div className="w-2 h-2 rounded-full bg-white" />
                          )}
                        </div>
                      </button>
                    </div>
                  </div>


                  {/* Section 2: Supplier Challan & Dispatch Logistics */}
                  <div className="bg-white p-4 sm:p-8 rounded-[24px] border border-[#ececec] shadow-xs space-y-5 sm:space-y-6">
                    <div className="pb-3.5 border-b border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center font-bold font-mono text-xs shadow-2xs">
                          2
                        </span>
                        <div>
                          <span className="text-[11px] font-bold text-[#c09748] uppercase tracking-wider font-mono block">
                            Point 2: Supplier Challan & Vehicle Logistics
                          </span>
                          <h3 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal">
                            Delivery Challan details aur gaadi ke documents confirm karein
                          </h3>
                        </div>
                      </div>
                      <div className="text-xs text-[#777b86]">
                        Fields with <span className="text-rose-500 font-bold">*</span> are required
                      </div>
                    </div>

                    {/* Row 1: Document Reference & Dates (3 columns) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <FileText className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>1. Challan / DC Number</span>
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={inwardHeader.challanNo}
                          onChange={e => {
                            setInwardHeader({ ...inwardHeader, challanNo: e.target.value });
                            if (formError) setFormError(null);
                          }}
                          placeholder="e.g. CH-88219"
                          className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white font-mono font-bold text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <Calendar className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>2. Challan Date</span>
                          <span className="text-[#777b86] font-normal text-[10px]">(on document)</span>
                        </label>
                        <PaintkingDatePicker
                          value={inwardHeader.challanDate}
                          onChange={val => setInwardHeader({ ...inwardHeader, challanDate: val })}
                          placeholder="DD-MM-YYYY"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <Clock className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>3. Receiving Date</span>
                          <span className="text-[#777b86] font-normal text-[10px]">(Gate Inward)</span>
                        </label>
                        <PaintkingDatePicker
                          value={inwardHeader.receivingDate}
                          onChange={val => setInwardHeader({ ...inwardHeader, receivingDate: val })}
                          placeholder="DD-MM-YYYY"
                        />
                      </div>
                    </div>

                    {/* Row 2: Supplier / Party / Vendor, Transporter & Vehicle (3 columns) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                            <Building2 className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>
                              {inwardHeader.materialCategory === 'Internal Company'
                                ? '4. Finalised Company Vendor'
                                : '4. Name of Party / Customer'}
                            </span>
                            <span className="text-rose-500">*</span>
                          </label>
                          {inwardHeader.materialCategory === 'Internal Company' && (
                            <button
                              type="button"
                              onClick={openNewVendorModal}
                              className="text-[10.5px] font-bold text-[#8a6521] hover:underline cursor-pointer"
                            >
                              + Add Vendor
                            </button>
                          )}
                        </div>

                        {inwardHeader.materialCategory === 'Internal Company' ? (
                          <>
                            <SmartSuggestInput
                              required
                              value={inwardHeader.partyName}
                              onChange={val => {
                                setInwardHeader({ ...inwardHeader, partyName: val });
                                if (formError) setFormError(null);
                              }}
                              onSelectOption={opt => {
                                const vendor = finalisedVendors.find(v => v.id === opt.value);
                                setInwardHeader({ ...inwardHeader, partyName: vendor?.vendorName || opt.label });
                                const firstMat = vendor?.materials[0];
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
                              options={finalisedVendors.map(v => ({
                                value: v.id,
                                label: v.vendorName,
                                sublabel: v.materials.map(m => m.materialName).slice(0, 3).join(', '),
                                badge: `${v.materials.length} Items`
                              }))}
                              placeholder="Type 1-2 letters to select Finalised Vendor..."
                              emptyHint="Koi matching Finalised Vendor nahi mila. '+ Add Vendor' se pehle vendor save karein."
                              className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white font-semibold text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                            />
                            {matchedFinalisedVendor ? (
                              <div className="text-[10.5px] font-mono text-emerald-700 font-semibold">
                                ✓ Approved Vendor ({matchedFinalisedVendor.materials.length} catalog materials ready)
                              </div>
                            ) : inwardHeader.partyName.trim() ? (
                              <div className="text-[10.5px] font-mono text-amber-700">
                                Select an exact Finalised Vendor from dropdown above
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <SmartSuggestInput
                              required
                              value={inwardHeader.partyName}
                              onChange={val => {
                                setInwardHeader({ ...inwardHeader, partyName: val });
                                if (formError) setFormError(null);
                              }}
                              onSelectOption={opt => {
                                setInwardHeader({ ...inwardHeader, partyName: opt.label });
                                if (formError) setFormError(null);
                              }}
                              options={learnedParties.map(p => ({
                                value: p.id,
                                label: p.partyName,
                                sublabel: p.materials.map(m => m.materialName).slice(0, 2).join(', ') || 'No materials logged yet',
                                badge: `${p.materials.length} Parts`
                              }))}
                              placeholder="Type 1-2 letters for saved Party, or enter new Party Name..."
                              className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white font-semibold text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                            />
                            {matchedLearnedParty && (
                              <div className="text-[10.5px] font-mono text-emerald-700 font-semibold">
                                ✓ Saved Party ({matchedLearnedParty.materials.length} past material suggestions available)
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <Truck className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>5. Transporter Name</span>
                        </label>
                        <input
                          type="text"
                          value={inwardHeader.transporter}
                          onChange={e => setInwardHeader({ ...inwardHeader, transporter: e.target.value })}
                          placeholder="e.g. VRL Logistics / Direct Delivery"
                          className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <Truck className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>6. Vehicle Number</span>
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={inwardHeader.vehicleNo}
                          onChange={e => {
                            setInwardHeader({ ...inwardHeader, vehicleNo: e.target.value });
                            if (formError) setFormError(null);
                          }}
                          placeholder="e.g. MH-04-AB-1234"
                          className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white font-mono font-bold text-xs text-[#17191c] uppercase focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>
                    </div>

                    {/* Row 3: Box Quantity */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <PackageCheck className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>7. Box Quantity</span>
                          <span className="text-[#777b86] font-normal text-[10px]">(Cartons / Boxes)</span>
                        </label>
                        <input
                          type="text"
                          value={inwardHeader.totalBoxes}
                          onChange={e => setInwardHeader({ ...inwardHeader, totalBoxes: e.target.value })}
                          placeholder="e.g. 12 Boxes"
                          className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white font-mono font-semibold text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Step 1 Action Bar */}
                  <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-xs flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowInwardModal(false)}
                      className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-full border border-[#dcdfe4] text-xs font-semibold text-[#777b86] hover:bg-white hover:text-[#17191c] cursor-pointer transition active:scale-95 flex items-center"
                    >
                      Cancel & Discard
                    </button>

                    <button
                      type="button"
                      onClick={handleStep1Next}
                      className="w-full sm:w-auto justify-center px-6 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-xs transition cursor-pointer flex items-center gap-2 active:scale-95"
                    >
                      <span>Continue to Material Line Items (Part 2)</span>
                      <ChevronRight className="w-4 h-4 text-[#c09748] shrink-0" />
                    </button>
                  </div>
                </div>
              )}

              {/* ================================================================ */}
              {/* PART 2: MATERIAL LINE ITEMS & RECEIVING CONFIRMATION             */}
              {/* ================================================================ */}
              {inwardStep === 2 && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  
                  {/* Top Bar with Mode Banner & Add Row Action */}
                  <div className="bg-white p-4 sm:p-7 rounded-[24px] border border-[#ececec] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center font-bold font-mono text-xs shadow-2xs shrink-0">
                          2
                        </span>
                        <span className="text-[11px] font-bold text-[#c09748] uppercase tracking-wider font-mono">
                          {inwardHeader.materialCategory === 'Party Material' ? 'Party Customer Substrates' : 'Internal Paints & Chemicals'}
                        </span>
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]">
                          {inwardItems.length} {inwardItems.length === 1 ? 'Line Item' : 'Line Items'}
                        </span>
                      </div>
                      <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal">
                        Challan me mention sabhi materials aur unki quantities enter karein
                      </h3>
                      <p className="text-xs text-[#777b86] mt-0.5 break-words">
                        Challan: <strong className="font-mono text-[#17191c]">{inwardHeader.challanNo}</strong> • Party: <strong className="text-[#17191c]">{inwardHeader.partyName}</strong> • Vehicle: <strong className="font-mono text-[#17191c]">{inwardHeader.vehicleNo}</strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddItemRow}
                      className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                    >
                      <Plus className="w-4 h-4 text-[#8a6521]" />
                      <span>+ Add Material Row</span>
                    </button>
                  </div>

                  {/* DUAL MODE: 1. Party Material (Clean Wide 12-Column Table) vs 2. Company Material (Full-Width Cards) */}
                  {inwardHeader.materialCategory === 'Party Material' ? (
                    <div className="bg-white p-4 sm:p-8 rounded-[24px] border border-[#ececec] shadow-xs space-y-4">
                      {/* Desktop Table Header */}
                      <div className="hidden sm:grid sm:grid-cols-12 sm:gap-4 sm:items-center px-4 py-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] text-xs font-bold text-[#777b86] uppercase tracking-wider font-mono">
                        <div className="col-span-1 text-center">#</div>
                        <div className="col-span-3">Item / Part Code (Optional)</div>
                        <div className="col-span-4">Material Description *</div>
                        <div className="col-span-2 text-center">Quantity *</div>
                        <div className="col-span-2">Packaging Unit</div>
                      </div>

                      {/* Line Items List */}
                      <div className="relative">
                        <div 
                          ref={materialListRef}
                          className="space-y-3 sm:max-h-[520px] sm:min-h-[240px] sm:pb-24 sm:overflow-y-auto no-scrollbar p-1"
                        >
                          {inwardItems.map((item, idx) => (
                            <div
                              key={item.id}
                              className="p-3.5 sm:p-0 rounded-[18px] bg-[#fafafb] sm:bg-transparent border border-[#ececec] sm:border-0 sm:grid sm:grid-cols-12 sm:gap-4 sm:items-center space-y-3 sm:space-y-0"
                            >
                              {/* Item # (with Mobile Delete Action on right) */}
                              <div className="sm:col-span-1 flex items-center justify-between sm:justify-center">
                                <div className="flex items-center gap-2">
                                  <span className="w-7 h-7 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center font-bold text-xs font-mono shadow-2xs">
                                    {idx + 1}
                                  </span>
                                  <span className="sm:hidden text-xs font-mono font-bold text-[#17191c]">
                                    Material Row #{idx + 1}
                                  </span>
                                </div>
                                {inwardItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItemRow(item.id)}
                                    className="sm:hidden h-8 w-8 rounded-full text-[#777b86] hover:text-rose-600 hover:bg-rose-50 border border-[#ececec] bg-white flex items-center justify-center transition cursor-pointer"
                                    title="Delete Line Item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              {/* Part Code */}
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-bold text-[#777b86] mb-1 sm:hidden">
                                  Part Code (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={item.itemCode || ''}
                                  onChange={e => handleItemChange(item.id, 'itemCode', e.target.value)}
                                  placeholder="e.g. PK-VENT-01"
                                  className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-white font-mono text-xs text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 transition shadow-2xs"
                                />
                              </div>

                              {/* Material Description (With Auto-Learned Party Suggestions) */}
                              <div className="sm:col-span-4">
                                <label className="block text-[10px] font-bold text-[#777b86] mb-1 sm:hidden">
                                  Material Description *
                                </label>
                                <SmartSuggestInput
                                  required
                                  value={item.materialName}
                                  onChange={val => {
                                    handleItemChange(item.id, 'materialName', val);
                                    if (formError) setFormError(null);
                                  }}
                                  onSelectOption={opt => {
                                    const matMatch = matchedLearnedParty?.materials.find(
                                      m => m.materialName === opt.label
                                    );
                                    setInwardItems(prev =>
                                      prev.map(row =>
                                        row.id === item.id
                                          ? {
                                              ...row,
                                              materialName: opt.label,
                                              itemCode: matMatch?.itemCode || row.itemCode || '',
                                              unit: matMatch?.defaultUnit || row.unit
                                            }
                                          : row
                                      )
                                    );
                                    if (formError) setFormError(null);
                                  }}
                                  options={(matchedLearnedParty?.materials || []).map(m => ({
                                    value: m.materialName,
                                    label: m.materialName,
                                    sublabel: m.itemCode ? `Code: ${m.itemCode}` : 'Previously inwarded from this party',
                                    badge: m.defaultUnit
                                  }))}
                                  placeholder={
                                    matchedLearnedParty && matchedLearnedParty.materials.length > 0
                                      ? 'Type 1-2 letters for past material or enter new...'
                                      : 'e.g. ABS Car AC Vent Bezels'
                                  }
                                  className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-white text-xs font-semibold text-[#17191c] placeholder:text-gray-400 focus:outline-none focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 transition shadow-2xs"
                                />
                              </div>

                              {/* Quantity */}
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-[#777b86] mb-1 sm:hidden">
                                  Quantity *
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  required
                                  value={item.quantity}
                                  onChange={e => handleItemChange(item.id, 'quantity', Number(e.target.value))}
                                  placeholder="100"
                                  className="w-full h-11 px-3 rounded-[16px] border border-[#dcdfe4] bg-white font-mono text-xs text-[#17191c] text-center font-bold focus:outline-none focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 transition shadow-2xs"
                                />
                              </div>

                              {/* Packaging Unit & Delete Action */}
                              <div className="sm:col-span-2 flex items-center gap-2">
                                <div className="flex-1">
                                  <label className="block text-[10px] font-bold text-[#777b86] mb-1 sm:hidden">
                                    Packaging Unit
                                  </label>
                                  <CenteredSelectModal
                                    title="Select Packaging Unit"
                                    value={item.unit}
                                    onChange={val => handleItemChange(item.id, 'unit', val)}
                                    options={['Pcs', 'Boxes', 'Drums', 'Litres', 'Kg', 'Rolls', 'Packets']}
                                    placeholder="Unit"
                                    className="h-11 rounded-[16px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c]"
                                  />
                                </div>

                                {inwardItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItemRow(item.id)}
                                    className="hidden sm:flex h-11 w-11 rounded-[14px] text-[#777b86] hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 items-center justify-center transition cursor-pointer shrink-0"
                                    title="Delete Line Item"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        <ScrollRemainingToast 
                          totalCount={inwardItems.length}
                          containerRef={materialListRef}
                          label="MORE MATERIALS BELOW"
                          position="bottom"
                          className="hidden sm:flex"
                        />
                      </div>

                      {/* Total Quantities Summary Strip */}
                      <div className="pt-3 border-t border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
                        <span className="text-[#777b86]">
                          Total Line Items: <strong className="text-[#17191c]">{inwardItems.length}</strong>
                        </span>
                        <span className="font-bold text-[#8a6521] bg-[#faf3e0] px-3.5 py-1.5 rounded-full border border-[#f4e5be] text-center">
                          Cumulative Substrate Pieces: {inwardItems.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  ) : (
                    /* 2. Company Material Cards Layout (Paints, Thinners, Hardeners & Consumables) */
                    <div className="space-y-4">
                      <div className="relative">
                        <div 
                          ref={materialListRef}
                          className="space-y-4 sm:max-h-[560px] sm:overflow-y-auto no-scrollbar p-1"
                        >
                          {inwardItems.map((item, idx) => (
                            <div
                              key={item.id}
                              className="bg-white rounded-[24px] border border-[#ececec] p-4 sm:p-7 shadow-xs space-y-4 relative hover:border-[#c09748] transition"
                            >
                              {/* Card Header */}
                              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-7 h-7 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center font-bold text-xs font-mono shadow-2xs shrink-0">
                                    {idx + 1}
                                  </span>
                                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                                    <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#17191c] font-mono">
                                      Company Material #{idx + 1}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]">
                                      Batch Tracked (FIFO)
                                    </span>
                                  </div>
                                </div>

                                {inwardItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItemRow(item.id)}
                                    className="text-[#777b86] hover:text-rose-600 hover:bg-rose-50 p-2 rounded-full transition cursor-pointer shrink-0"
                                    title="Delete Item"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>

                              {/* Vendor Approved Material Selector (Strict Catalog Picker) */}
                              {matchedFinalisedVendor && (
                                <div className="p-3.5 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] space-y-1.5">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                    <label className="text-[11px] font-bold text-[#8a6521] uppercase font-mono break-words">
                                      Select Approved Material from {matchedFinalisedVendor.vendorName} *
                                    </label>
                                    <span className="text-[10px] font-mono text-[#777b86]">
                                      Locked to Finalised Catalog (No Typos)
                                    </span>
                                  </div>
                                  <CenteredSelectModal
                                    title={`Select Material from ${matchedFinalisedVendor.vendorName}`}
                                    value={item.materialName}
                                    onChange={selectedName => {
                                      const vm = matchedFinalisedVendor.materials.find(m => m.materialName === selectedName);
                                      if (!vm) return;
                                      setInwardItems(prev =>
                                        prev.map(row =>
                                          row.id === item.id
                                            ? {
                                                ...row,
                                                materialName: vm.materialName,
                                                itemCode: vm.itemCode || '',
                                                materialType: vm.materialType,
                                                unit: vm.defaultUnit
                                              }
                                            : row
                                        )
                                      );
                                      if (formError) setFormError(null);
                                    }}
                                    options={matchedFinalisedVendor.materials.map(vm => ({
                                      value: vm.materialName,
                                      label: `${vm.materialName}${vm.itemCode ? ` [${vm.itemCode}]` : ''} • ${vm.defaultUnit}`
                                    }))}
                                    placeholder="Choose Approved Material..."
                                    className="h-11 rounded-[16px] bg-white border border-[#f4e5be] text-xs font-bold text-[#17191c]"
                                  />
                                </div>
                              )}

                              {/* 5 Dedicated Form Fields in Order: Classification -> Batch No -> Description -> Quantity -> Unit */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5">
                                {/* 1. Classification / Type */}
                                <div className="sm:col-span-1 lg:col-span-3 space-y-2">
                                  <label className="block text-[11px] font-bold text-[#777b86] uppercase font-mono">
                                    Classification / Type <span className="text-rose-500">*</span>
                                  </label>
                                  {matchedFinalisedVendor ? (
                                    <div className="w-full h-11 px-4 rounded-[16px] border border-[#ececec] bg-[#fafafb] text-xs font-semibold text-[#17191c] flex items-center">
                                      {MATERIAL_TYPE_OPTIONS.find(o => o.value === (item.materialType || 'paint'))?.label || item.materialType}
                                    </div>
                                  ) : (
                                    <CenteredSelectModal
                                      title="Select Chemical Classification"
                                      value={item.materialType || 'paint'}
                                      onChange={val => {
                                        const newType = val as StockMaterialType;
                                        handleItemChange(item.id, 'materialType', newType);
                                        if (['paint', 'thinner', 'hardener', 'primer', 'clear_coat', 'activator'].includes(newType) && item.unit === 'Pcs') {
                                          handleItemChange(item.id, 'unit', 'Litres');
                                        }
                                      }}
                                      options={MATERIAL_TYPE_OPTIONS.filter(o => o.value !== 'substrate').map(opt => ({
                                        value: opt.value,
                                        label: opt.label
                                      }))}
                                      placeholder="Select Classification"
                                      className="h-11 rounded-[16px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c]"
                                    />
                                  )}
                                </div>

                                {/* 2. Supplier Batch No (Moved directly after Classification) */}
                                <div className="sm:col-span-1 lg:col-span-2 space-y-2">
                                  <label className="block text-[11px] font-bold text-[#777b86] uppercase font-mono">
                                    Supplier Batch No <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={item.batchNo || ''}
                                    onChange={e => handleItemChange(item.id, 'batchNo', e.target.value)}
                                    placeholder="e.g. BAT-2610-01"
                                    className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-white font-mono text-xs font-bold text-[#17191c] focus:outline-none focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 transition shadow-2xs"
                                  />
                                </div>

                                {/* 3. Chemical / Shade Description */}
                                <div className="sm:col-span-2 lg:col-span-3 space-y-2">
                                  <label className="block text-[11px] font-bold text-[#777b86] uppercase font-mono">
                                    Chemical / Shade Description <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    readOnly={Boolean(matchedFinalisedVendor)}
                                    value={item.materialName}
                                    onChange={e => {
                                      handleItemChange(item.id, 'materialName', e.target.value);
                                      if (formError) setFormError(null);
                                    }}
                                    placeholder="Select from Vendor Catalog above..."
                                    className={`w-full h-11 px-4 rounded-[16px] border text-xs font-semibold text-[#17191c] placeholder:text-gray-400 focus:outline-none transition shadow-2xs ${
                                      matchedFinalisedVendor
                                        ? 'border-[#ececec] bg-[#fafafb] cursor-not-allowed'
                                        : 'border-[#dcdfe4] bg-white focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15'
                                    }`}
                                  />
                                </div>

                                {/* 4. Quantity (Dedicated Title) */}
                                <div className="sm:col-span-1 lg:col-span-2 space-y-2">
                                  <label className="block text-[11px] font-bold text-[#777b86] uppercase font-mono">
                                    Quantity <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="number"
                                    min="0.1"
                                    step="any"
                                    required
                                    value={item.quantity}
                                    onChange={e => handleItemChange(item.id, 'quantity', Number(e.target.value))}
                                    placeholder="100"
                                    className="w-full h-11 px-3.5 rounded-[16px] border border-[#dcdfe4] bg-white font-mono text-xs font-bold text-[#17191c] text-center focus:outline-none focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 transition shadow-2xs"
                                  />
                                </div>

                                {/* 5. Unit (Dedicated Title) */}
                                <div className="sm:col-span-1 lg:col-span-2 space-y-2">
                                  <label className="block text-[11px] font-bold text-[#777b86] uppercase font-mono">
                                    Unit <span className="text-rose-500">*</span>
                                  </label>
                                  <CenteredSelectModal
                                    title="Select Packaging Unit"
                                    value={item.unit}
                                    onChange={val => handleItemChange(item.id, 'unit', val)}
                                    options={['Litres', 'Kg', 'Drums', 'Boxes', 'Pcs', 'Packets']}
                                    placeholder="Unit"
                                    className="h-11 rounded-[16px] bg-white border border-[#dcdfe4] text-xs font-semibold text-[#17191c]"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <ScrollRemainingToast 
                          totalCount={inwardItems.length}
                          containerRef={materialListRef}
                          label="MORE MATERIALS BELOW"
                          position="bottom"
                          className="hidden sm:flex"
                        />
                      </div>
                    </div>
                  )}

                  {/* Section 3: Signatures & Gate Physical Verification Notes */}
                  <div className="bg-white p-4 sm:p-8 rounded-[24px] border border-[#ececec] shadow-xs space-y-5">
                    <div className="pb-3.5 border-b border-[#ececec]">
                      <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#c09748] block">
                        Section 3 • Physical Inspection & Verification
                      </span>
                      <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal mt-0.5">
                        Physical Status Notes & Store Officer Handover
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>Security Officer / Logged By</span>
                        </label>
                        <input
                          type="text"
                          value={inwardHeader.securitySignature}
                          onChange={e => setInwardHeader({ ...inwardHeader, securitySignature: e.target.value })}
                          placeholder="e.g. Ram Singh (Gate Security)"
                          className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                          <PackageCheck className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>Received By (Store Dept)</span>
                        </label>
                        <input
                          type="text"
                          value={inwardHeader.receivedBy}
                          onChange={e => setInwardHeader({ ...inwardHeader, receivedBy: e.target.value })}
                          placeholder="e.g. Manoj Tiwari (Store Dept)"
                          className="w-full h-11 px-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                        <span>Gate Physical Inspection Remarks & Discrepancy Notes</span>
                        <span className="text-[10px] text-[#777b86] font-normal font-sans">Box seal condition, damages, driver comments</span>
                      </label>
                      <textarea
                        rows={3}
                        value={inwardHeader.remarks}
                        onChange={e => setInwardHeader({ ...inwardHeader, remarks: e.target.value })}
                        placeholder="Type remarks, gate physical verification notes, drum seal condition, or any discrepancy details here..."
                        className="w-full p-4 rounded-[16px] border border-[#dcdfe4] bg-[#fafafb] hover:bg-white focus:bg-white text-xs text-[#17191c] placeholder:text-gray-400 focus:border-[#c09748] focus:ring-2 focus:ring-[#c09748]/15 focus:outline-none transition-all shadow-2xs resize-none leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* Step 2 Action Bar */}
                  <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-[#ececec] shadow-xs flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                    <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInwardStep(1)}
                        className="justify-center px-3.5 sm:px-5 py-2.5 rounded-full border border-[#dcdfe4] text-xs font-semibold text-[#777b86] hover:bg-white hover:text-[#17191c] cursor-pointer transition flex items-center gap-1.5 active:scale-95"
                      >
                        <ArrowLeft className="w-4 h-4 shrink-0" />
                        <span className="truncate">Back (Part 1)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowInwardModal(false)}
                        className="justify-center px-3.5 sm:px-5 py-2.5 rounded-full border border-[#dcdfe4] text-xs font-semibold text-[#777b86] hover:bg-white hover:text-[#17191c] cursor-pointer transition flex items-center active:scale-95"
                      >
                        Cancel
                      </button>
                    </div>

                    <button
                      type="submit"
                      className="w-full sm:w-auto justify-center px-6 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-xs transition cursor-pointer flex items-center gap-2 active:scale-95"
                    >
                      <Check className="w-4 h-4 text-[#c09748] shrink-0" />
                      <span>Submit & Generate Inward Pass</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          </main>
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
                  <span className="text-emerald-800">✓ GATE CLEARANCE APPROVED</span>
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
                    required
                    value={outwardForm.vehicleNo}
                    onChange={e => setOutwardForm({ ...outwardForm, vehicleNo: e.target.value })}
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
                  <input
                    type="text"
                    required
                    value={outwardForm.transporter}
                    onChange={e => setOutwardForm({ ...outwardForm, transporter: e.target.value })}
                    placeholder="e.g. VRL LOGISTICS / SAFEEXPRESS"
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
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold uppercase tracking-wider">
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
                <strong className="text-sm font-serif text-emerald-800">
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
                className="w-full sm:w-auto justify-center px-5 py-2.5 sm:py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5 text-white shrink-0" />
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

      {/* FINALISED VENDOR & APPROVED MATERIAL CATALOG MODAL */}
      {showVendorModal && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-3xl w-full p-4 sm:p-7 shadow-2xl border border-[#ececec] space-y-4 sm:space-y-5 max-h-[92dvh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ececec]">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase">
                  Finalised Company Vendor Catalog
                </span>
                <h3 className="font-serif font-normal text-xl text-[#17191c] mt-1">
                  {editingVendorId ? 'Edit Finalised Vendor & Materials' : 'Register Finalised Vendor & Materials'}
                </h3>
                <p className="text-xs text-[#777b86]">
                  Exact vendor names and approved paint/chemical items saved here appear as dropdown selections during Internal Company Inward.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVendorModal(false)}
                className="w-8 h-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {vendorFormError && (
              <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{vendorFormError}</span>
              </div>
            )}

            <form onSubmit={handleSaveVendorCatalog} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-bold text-[#17191c] font-mono uppercase">
                    Vendor Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={vendorFormName}
                    onChange={e => setVendorFormName(e.target.value)}
                    placeholder="e.g. Asian Paints PPG Pvt Ltd"
                    className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">
                    Contact Person (Optional)
                  </label>
                  <input
                    type="text"
                    value={vendorFormContact}
                    onChange={e => setVendorFormContact(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">Phone</label>
                    <input
                      type="text"
                      value={vendorFormPhone}
                      onChange={e => setVendorFormPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                      className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-mono text-[#17191c] focus:border-[#c09748] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">GST No</label>
                    <input
                      type="text"
                      value={vendorFormGst}
                      onChange={e => setVendorFormGst(e.target.value)}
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
                      Approved Materials Purchased from This Vendor *
                    </span>
                    <p className="text-[10.5px] text-[#777b86]">
                      Add exact names (e.g. Black 2K PU Basecoat, PU Thinner 400) so Gate Inward picks strictly from this list.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setVendorFormMaterials(prev => [
                        ...prev,
                        { id: `vm_${Date.now()}_${prev.length}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' }
                      ])
                    }
                    className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Material</span>
                  </button>
                </div>

                <div className="space-y-2 p-1 max-h-64 overflow-y-auto no-scrollbar">
                  {vendorFormMaterials.map((mat, idx) => (
                    <div
                      key={mat.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-[14px] border border-[#ececec]"
                    >
                      <div className="sm:col-span-3">
                        <select
                          value={mat.materialType}
                          onChange={e => {
                            const nextType = e.target.value as StockMaterialType;
                            setVendorFormMaterials(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, materialType: nextType } : r))
                            );
                          }}
                          className="w-full h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-[11px] font-semibold text-[#17191c]"
                        >
                          {MATERIAL_TYPE_OPTIONS.filter(o => o.value !== 'substrate').map(opt => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          required
                          value={mat.materialName}
                          onChange={e =>
                            setVendorFormMaterials(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, materialName: e.target.value } : r))
                            )
                          }
                          placeholder="Exact Material Name *"
                          className="w-full h-9 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-semibold text-[#17191c]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          value={mat.itemCode || ''}
                          onChange={e =>
                            setVendorFormMaterials(prev =>
                              prev.map((r, i) => (i === idx ? { ...r, itemCode: e.target.value } : r))
                            )
                          }
                          placeholder="Code"
                          className="w-full h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] font-mono text-[11px] text-[#17191c]"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center gap-2">
                        <select
                          value={mat.defaultUnit}
                          onChange={e =>
                            setVendorFormMaterials(prev =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, defaultUnit: e.target.value as FinalisedVendorMaterial['defaultUnit'] }
                                  : r
                              )
                            )
                          }
                          className="flex-1 h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] font-mono text-xs text-[#17191c]"
                        >
                          <option value="Litres">Litres</option>
                          <option value="Kg">Kg</option>
                          <option value="Drums">Drums</option>
                          <option value="Boxes">Boxes</option>
                          <option value="Pcs">Pcs</option>
                          <option value="Packets">Packets</option>
                        </select>
                        {vendorFormMaterials.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setVendorFormMaterials(prev => prev.filter((_, i) => i !== idx))}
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
                  onClick={() => setShowVendorModal(false)}
                  className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer flex items-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto justify-center px-5 py-2.5 sm:py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingVendorId ? 'Update Vendor Catalog' : 'Save Finalised Vendor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
