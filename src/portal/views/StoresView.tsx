import React, { useState, useEffect, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { GoodsReceiptNote, GRNLineItem } from '../types/portalTypes';
import { 
  Plus, 
  Clock, 
  CheckCircle2, 
  Package, 
  Droplets, 
  Boxes, 
  Download, 
  Search, 
  Eye, 
  Printer, 
  TrendingUp, 
  AlertTriangle,
  Building2,
  Tag,
  CheckCircle,
  FileText,
  Mail,
  Send,
  Settings,
  Check,
  Bell,
  ChevronDown,
  Filter,
  X,
  ArrowRightLeft,
  Sparkles,
  CheckSquare,
  User,
  MapPin,
  Trash2,
  Truck,
  Archive,
  Lock
} from 'lucide-react';
import { CreateGRNModal } from '../components/CreateGRNModal';
import { downloadStandardIQCPdf, downloadStandardGRNPdf, formatDateDDMMYYYY, downloadStandardOqcPdf, downloadStandardPdiPdf, downloadStandardBillingInfoSlipPdf } from '../utils/pdfStandardHeader';
import { BatchLedger, buildStockLedgerGroups, computeGroupFloorDemandMap, matchesStockLedgerGroup } from '../components/BatchLedger';
import { getAllowedSubKeys, isStaffWorkflowMode, matchesPlant, resolveSignerName } from '../utils/portalAuth';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import { calculateBatchShelfLife } from '../utils/stockEngine';
import { MaterialRequisitionNote, PackingSlipRecord } from '../types/portalTypes';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from '../components/ListFilterBar';
import { RecordDetailsModal, RecordDetailTableColumn, RecordDetailTableRow, RecordDetailFooterRow } from '../components/RecordDetailsModal';
import { UnreadRecordDot, useSeenRecords } from '../components/UnreadRecordDot';

export const StoresView: React.FC = () => {
  const { 
    grnList, 
    deleteGRN,
    materialInwardLogs, 
    iqcRecords, 
    jobCards, 
    plantHeadPriorities,
    activePlant,
    materialRequisitions,
    stockBatches,
    currentUser,
    activeSubTab,
    setActiveSubTab,
    packingSlips,
    qualityReleases,
    billingInvoices,
    dispatchFgStockFromPacking,
    openSuperAdminDeleteConfirm
  } = usePortalStore();
  const [showGRNModal, setShowGRNModal] = useState<boolean>(false);
  const [selectedPendingJobForGrn, setSelectedPendingJobForGrn] = useState<any | null>(null);
  const [selectedGrnForView, setSelectedGrnForView] = useState<GoodsReceiptNote | null>(null);
  const [selectedPendingJobForView, setSelectedPendingJobForView] = useState<any | null>(null);

  // Dedicated Tabs for Store Role (3 Clean Lifecycle Modules):
  // 1. PENDING (Inward GRN): Linked Pending GRN + GRN Register
  // 2. TRACKER (Stock Ledger): In Stock (>0, with inline Floor Demands + View Details -> Send to Floor) + Exhausted (0)
  // 3. FG_DISPATCH: Packed FG Box Custody & Final Dispatch (Stores Incharge Control)
  type StoresTabKey = 'PENDING' | 'TRACKER' | 'FG_DISPATCH';
  type LedgerModeKey = 'IN_STOCK' | 'EXHAUSTED';
  const allowedStoreTabs = useMemo(
    () => getAllowedSubKeys(currentUser, 'stores') as StoresTabKey[],
    [currentUser]
  );
  const firstAllowedStoreTab: StoresTabKey = allowedStoreTabs[0] || 'PENDING';

  const [activeTab, setActiveTab] = useState<StoresTabKey>(() => {
    const initialAllowed = getAllowedSubKeys(currentUser, 'stores') as StoresTabKey[];
    const fallback = initialAllowed[0] || 'PENDING';
    if (
      (activeSubTab === 'TRACKER' ||
        activeSubTab === 'STOCK_EXHAUSTED' ||
        activeSubTab === 'JC_REQUESTS' ||
        activeSubTab === 'ISSUE_SLIPS' ||
        activeSubTab === 'ISSUES' ||
        activeSubTab === 'REQUISITIONS' ||
        activeSubTab === 'ISSUED_SLIPS') &&
      initialAllowed.includes('TRACKER')
    ) {
      return 'TRACKER';
    }
    if (activeSubTab === 'FG_DISPATCH' && initialAllowed.includes('FG_DISPATCH')) {
      return 'FG_DISPATCH';
    }
    if ((activeSubTab === 'PENDING' || activeSubTab === 'GRN_REGISTER') && initialAllowed.includes('PENDING')) {
      return 'PENDING';
    }
    return fallback;
  });
  const [grnViewMode, setGrnViewMode] = useState<'PENDING' | 'COMPLETED'>(() =>
    activeSubTab === 'GRN_REGISTER' ? 'COMPLETED' : 'PENDING'
  );
  const [ledgerViewMode, setLedgerViewMode] = useState<LedgerModeKey>(() =>
    activeSubTab === 'STOCK_EXHAUSTED' ? 'EXHAUSTED' : 'IN_STOCK'
  );
  const [fgViewMode, setFgViewMode] = useState<'PENDING_FG' | 'COMPLETED'>('PENDING_FG');

  // Role Permissions
  const isStoreIncharge = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'STORES' || currentUser.role === 'PLANT_HEAD' || currentUser.role === 'DIRECTOR';

  const [selectedFgSlips, setSelectedFgSlips] = useState<Record<string, boolean>>({});
  const [selectedFgSlipForView, setSelectedFgSlipForView] = useState<PackingSlipRecord | null>(null);
  const [lastDispatchedSlipNo, setLastDispatchedSlipNo] = useState<string | null>(null);
  const { isUnread: isStoreRecordUnread, markSeen: markStoreRecordSeen } = useSeenRecords('stores', currentUser);

  const plantFgSlips = useMemo(() => {
    return packingSlips.filter(s => matchesPlant(s.plant, activePlant));
  }, [packingSlips, activePlant]);

  const fgReadyCount = useMemo(() => {
    return plantFgSlips.filter(s => {
      const okQty = s.packedOkQty ?? s.packedQty ?? 0;
      return Math.max(0, okQty - (s.dispatchedQty || 0)) > 0;
    }).length;
  }, [plantFgSlips]);

  // Synchronize when sidebar sub-item is clicked & clamp to permitted sub-tabs
  useEffect(() => {
    if (activeSubTab === 'GRN_REGISTER' && allowedStoreTabs.includes('PENDING')) {
      setActiveTab('PENDING');
      setGrnViewMode('COMPLETED');
    } else if (activeSubTab === 'PENDING' && allowedStoreTabs.includes('PENDING')) {
      setActiveTab('PENDING');
      setGrnViewMode('PENDING');
    } else if (activeSubTab === 'STOCK_EXHAUSTED' && allowedStoreTabs.includes('TRACKER')) {
      setActiveTab('TRACKER');
      setLedgerViewMode('EXHAUSTED');
    } else if (
      (activeSubTab === 'TRACKER' ||
        activeSubTab === 'JC_REQUESTS' ||
        activeSubTab === 'ISSUE_SLIPS' ||
        activeSubTab === 'ISSUES' ||
        activeSubTab === 'REQUISITIONS' ||
        activeSubTab === 'ISSUED_SLIPS') &&
      allowedStoreTabs.includes('TRACKER')
    ) {
      setActiveTab('TRACKER');
      setLedgerViewMode('IN_STOCK');
    } else if (activeSubTab === 'FG_DISPATCH' && allowedStoreTabs.includes('FG_DISPATCH')) {
      setActiveTab('FG_DISPATCH');
    } else if (allowedStoreTabs.length > 0 && !allowedStoreTabs.includes(activeTab)) {
      setActiveTab(firstAllowedStoreTab);
    }
  }, [activeSubTab, allowedStoreTabs, firstAllowedStoreTab, activeTab]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filtersByTab, setFiltersByTab] = useState<Record<StoresTabKey, ListFilterState>>({
    PENDING: { ...DEFAULT_LIST_FILTERS },
    TRACKER: { ...DEFAULT_LIST_FILTERS },
    FG_DISPATCH: { ...DEFAULT_LIST_FILTERS }
  });
  const handleSelectStoreTab = (tab: StoresTabKey) => {
    if (!allowedStoreTabs.includes(tab)) return;
    setActiveTab(tab);
    if (tab === 'PENDING') {
      setActiveSubTab(grnViewMode === 'COMPLETED' ? 'GRN_REGISTER' : 'PENDING');
    } else if (tab === 'TRACKER') {
      setActiveSubTab(ledgerViewMode === 'EXHAUSTED' ? 'STOCK_EXHAUSTED' : 'TRACKER');
    } else {
      setActiveSubTab(tab);
    }
  };
  const activeFilters = filtersByTab[activeTab];
  const activeFilterCount = countActiveFilters(activeFilters);
  const setActiveFilters = (next: ListFilterState) => {
    setFiltersByTab(prev => ({ ...prev, [activeTab]: next }));
  };
  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setActiveFilters({ ...DEFAULT_LIST_FILTERS });
  };

  // Selected Requisition to Issue from Store
  const [selectedMrnToFulfill, setSelectedMrnToFulfill] = useState<any | null>(null);

  // Automated Email Trigger System for Aging Materials (>= 10 Days in Store)
  const [emailThresholdDays, setEmailThresholdDays] = useState<number>(10);
  const [alertRecipients, setAlertRecipients] = useState<string>('purchase@paintking.in, stores@paintking.in, production@paintking.in');
  const [emailTriggersEnabled, setEmailTriggersEnabled] = useState<boolean>(true);
  const [showEmailConfigModal, setShowEmailConfigModal] = useState<boolean>(false);
  const [emailSentToast, setEmailSentToast] = useState<string | null>(null);
  const [sentAlertHistory, setSentAlertHistory] = useState<Array<{ id: string; timestamp: string; recipient: string; itemsCount: number; partCodes: string }>>([]);

  // 1. MATERIAL ISSUE SLIP (MIN - Material Issue Note) SYSTEM
  const [showIssueModal, setShowIssueModal] = useState<boolean>(false);
  const [selectedItemForIssue, setSelectedItemForIssue] = useState<any | null>(null);
  const [issueQtyInput, setIssueQtyInput] = useState<number>(0);
  const [issueTargetJobCard, setIssueTargetJobCard] = useState<string>('');
  const [issuedToPerson, setIssuedToPerson] = useState<string>(currentUser?.name || '');
  const [issueRemarks, setIssueRemarks] = useState<string>('Issued for Coating Production');

  // Local Issue Slips Ledger
  const [customIssuedRecords, setCustomIssuedRecords] = useState<Array<{
    slipNo: string;
    date: string;
    grnNo: string;
    partCode: string;
    customer: string;
    qty: number;
    uom: string;
    issuedTo: string;
    jobCardId: string;
    remarks?: string;
  }>>([]);

  // Pending Jobs: Material Inward lots cleared by IQC that await official Store Intake & GRN
  const pendingJobs = useMemo(() => {
    const receivedReportNos = new Set<string>();
    grnList.forEach(g => {
      if (g.sourceIqcReportNo) {
        receivedReportNos.add(g.sourceIqcReportNo);
      }
      if (g.remarks) {
        const matches = g.remarks.match(/IQC-[A-Za-z0-9_-]+/g);
        if (matches) {
          matches.forEach(m => receivedReportNos.add(m));
        }
      }
    });

    const acceptedIqcJobs = iqcRecords
      .filter(rec => matchesPlant(rec.plant, activePlant))
      .filter(rec => rec.status === 'Accepted' || rec.status === 'Part Accepted')
      .filter(rec => {
        if (receivedReportNos.has(rec.reportNo)) return false;
        if (grnList.some(g => (g.sourceIqcReportNo && g.sourceIqcReportNo === rec.reportNo) || (g.remarks && g.remarks.includes(rec.reportNo)))) {
          return false;
        }
        const recChallan = (rec.invoiceChallanNo || '').trim().toLowerCase();
        const recCust = (rec.vendorCustomer || rec.supplierCustomer || '').trim().toLowerCase();
        const recDate = (rec.inspectionDate || rec.date || '').trim();
        if (
          recChallan &&
          recCust &&
          grnList.some(
            g =>
              (g.invoiceChallanNo || '').trim().toLowerCase() === recChallan &&
              (g.supplierCustomer || '').trim().toLowerCase() === recCust &&
              (g.receivedDate || g.date || '').trim() === recDate &&
              matchesPlant(g.plant, rec.plant)
          )
        ) {
          return false;
        }
        return true;
      })
      .map(rec => {
        const matchedInward = materialInwardLogs.find(inw => 
          (rec.inwardSrNo && inw.srNo === rec.inwardSrNo) ||
          (inw.iqcReportNo && inw.iqcReportNo === rec.reportNo) ||
          (rec.invoiceChallanNo && inw.challanNo === rec.invoiceChallanNo)
        );

        const itemsList = rec.items && rec.items.length > 0 
          ? rec.items 
          : matchedInward?.items && matchedInward.items.length > 0
            ? matchedInward.items
            : [{
                id: '1',
                materialName: rec.partDescription || rec.partComponent || matchedInward?.descriptionOfMaterial || 'Raw Substrate',
                quantity: rec.actualReceived || rec.totalQty || 1000,
                unit: rec.uom || rec.unit || 'Pcs'
              }];

        return {
          source: 'IQC' as const,
          inwardRecord: matchedInward,
          iqcRecord: rec,
          reportNo: rec.reportNo,
          inwardSrNo: rec.inwardSrNo || matchedInward?.srNo || 'INW-GEN',
          vendorCustomer: rec.vendorCustomer || rec.supplierCustomer || matchedInward?.partyName || 'Customer',
          partDescription: rec.partDescription || rec.partComponent || matchedInward?.descriptionOfMaterial || 'Raw Substrate',
          partComponent: rec.partComponent || matchedInward?.items?.[0]?.materialName || 'Component',
          invoiceChallanNo: rec.invoiceChallanNo || matchedInward?.challanNo || 'CH-001',
          invoiceChallanDate: rec.invoiceChallanDate || matchedInward?.challanDate || rec.date,
          receivedDate: rec.inspectionDate || matchedInward?.receivingDate || rec.date,
          vehicleNo: matchedInward?.vehicleNo || 'MH-04-AZ-4412',
          totalQty: rec.actualReceived || rec.totalQty || matchedInward?.totalQuantity || 1000,
          uom: rec.uom || rec.unit || matchedInward?.unit || 'Pcs',
          items: itemsList,
          preparedBy: resolveSignerName(rec.preparedBy || rec.inspector, currentUser?.name),
          verifiedBy: resolveSignerName(rec.verifiedBy, resolveSignerName(rec.preparedBy || rec.inspector, currentUser?.name)),
          generatedTimestamp: rec.generatedTimestamp || rec.date,
          aqlSampleChecked: rec.sampleSize || 50,
          aqlRejectQty: rec.rejectQty || 0
        };
      });

    const inwardPassedJobs = materialInwardLogs
      .filter(inw => matchesPlant(inw.plant, activePlant))
      .filter(inw => {
        const isPassed = inw.iqcStatus === 'Passed' || inw.iqcStatus === 'Accepted' || inw.iqcStatus === 'Part Accepted';
        if (!isPassed) return false;

        const alreadyCovered = acceptedIqcJobs.some(j => 
          (inw.iqcReportNo && j.reportNo === inw.iqcReportNo) ||
          (j.inwardSrNo && j.inwardSrNo === inw.srNo) ||
          (j.invoiceChallanNo && j.invoiceChallanNo === inw.challanNo)
        );
        if (alreadyCovered) return false;

        const repNo = inw.iqcReportNo || `IQC-${inw.srNo}`;
        const hasGrn = (inw.grnNo && grnList.some(g => g.grnNo === inw.grnNo)) ||
          receivedReportNos.has(repNo) ||
          (inw.iqcReportNo && receivedReportNos.has(inw.iqcReportNo));
        return !hasGrn;
      })
      .map(inw => {
        const repNo = inw.iqcReportNo || `IQC-${inw.srNo}`;
        return {
          source: 'INWARD' as const,
          inwardRecord: inw,
          iqcRecord: undefined,
          reportNo: repNo,
          inwardSrNo: inw.srNo,
          vendorCustomer: inw.partyName,
          partDescription: inw.descriptionOfMaterial,
          partComponent: inw.items?.[0]?.materialName || inw.descriptionOfMaterial,
          invoiceChallanNo: inw.challanNo,
          invoiceChallanDate: inw.challanDate || inw.date,
          receivedDate: inw.receivingDate || inw.date,
          vehicleNo: inw.vehicleNo,
          totalQty: inw.totalQuantity || inw.quantity || 1000,
          uom: inw.unit || 'Pcs',
          items: inw.items && inw.items.length > 0 ? inw.items : [{
            id: '1',
            materialName: inw.descriptionOfMaterial,
            quantity: inw.totalQuantity || inw.quantity || 1000,
            unit: inw.unit || 'Pcs'
          }],
          preparedBy: resolveSignerName(inw.securitySignature, currentUser?.name),
          verifiedBy: resolveSignerName(inw.securitySignature, currentUser?.name),
          generatedTimestamp: inw.date,
          aqlSampleChecked: 50,
          aqlRejectQty: 0
        };
      });

    return [...acceptedIqcJobs, ...inwardPassedJobs];
  }, [iqcRecords, materialInwardLogs, grnList, activePlant]);

  // Shelf-Life & Aging Master Rules for ALL Industrial Materials (Chemicals, Paints & Substrates)
  const getShelfLifeConfig = (partCode: string, partDesc: string) => {
    const text = `${partCode} ${partDesc}`.toLowerCase();
    if (text.includes('hardener') || text.includes('hrd') || text.includes('isocyanate')) {
      return { materialType: 'CHEMICAL', shelfLifeDays: 20, warnAtDays: 14, category: '2K PU Hardener' };
    }
    if (text.includes('paint') || text.includes('basecoat') || text.includes('pnt') || text.includes('monza red')) {
      return { materialType: 'CHEMICAL', shelfLifeDays: 30, warnAtDays: 20, category: 'PU Basecoat Paint' };
    }
    if (text.includes('clear') || text.includes('clr') || text.includes('lacquer')) {
      return { materialType: 'CHEMICAL', shelfLifeDays: 45, warnAtDays: 30, category: 'High Gloss Clearcoat' };
    }
    if (text.includes('thinner') || text.includes('thn') || text.includes('solvent')) {
      return { materialType: 'CHEMICAL', shelfLifeDays: 60, warnAtDays: 45, category: 'PU Thinner / Solvent' };
    }
    if (text.includes('primer') || text.includes('activator')) {
      return { materialType: 'CHEMICAL', shelfLifeDays: 30, warnAtDays: 20, category: 'Primer / Dipping Activator' };
    }
    // Substrates & Components (ABS, PC, Nylon, Metal parts) - Industry standard 90-day storage rotation before surface oxidation/dust contamination
    return { materialType: 'SUBSTRATE', shelfLifeDays: 90, warnAtDays: 60, category: 'Raw Substrate / Component (ABS/PC/Metal)' };
  };

  // Helper to compute calendar days elapsed between received date and today
  const calculateDaysInStore = (dateStr: string) => {
    if (!dateStr) return 0;
    const recDate = new Date(dateStr);
    if (isNaN(recDate.getTime())) return 0;
    const today = new Date();
    const diffMs = today.getTime() - recDate.getTime();
    return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  };

  // MATERIAL TRACKER: Live calculation of Inward vs Issued to Floor vs Available Balance
  const materialTrackerList = useMemo(() => {
    return grnList
      .filter(grn => matchesPlant(grn.plant, activePlant))
      .filter(grn => (grn.iqcStatus === 'Accepted' || grn.iqcStatus === 'Passed' || (!grn.iqcStatus && grn.grnNo)) && grn.iqcStatus !== 'Pending' && grn.iqcStatus !== 'Rejected')
      .map(grn => {
      const customer = grn.supplierCustomer;
      const partCode = grn.items?.[0]?.partCode || grn.partCode || 'SUBSTRATE';
      const partDesc =
        grn.items && grn.items.length > 1
          ? `${grn.items[0]?.partDescription || 'Components'} (+${grn.items.length - 1} more)`
          : (grn.items?.[0]?.partDescription || grn.description || 'Raw Components');
      const itemsReceivedSum = (grn.items || []).reduce(
        (sum, it) => sum + Number(it.actualReceivedQty || it.invoicedQty || 0),
        0
      );
      const rawGrnInward = Math.max(itemsReceivedSum, Number(grn.actualReceivedQty || grn.totalQty || 0));
      const receivedDate = grn.receivedDate || grn.date;
      const uom = (partCode.startsWith('PNT') || partCode.startsWith('CHEM') || partDesc.toLowerCase().includes('drum') || partDesc.toLowerCase().includes('paint')) ? 'Litres' : 'Pcs';

      // Universal shelf-life & age calculation for all materials
      const shelfConfig = getShelfLifeConfig(partCode, partDesc);
      const daysInStore = calculateDaysInStore(receivedDate);
      const daysRemaining = Math.max(0, shelfConfig.shelfLifeDays - daysInStore);
      
      let shelfHealth: 'FRESH' | 'AGING_WARNING' | 'EXPIRED' = 'FRESH';
      if (daysInStore >= shelfConfig.shelfLifeDays) {
        shelfHealth = 'EXPIRED';
      } else if (daysInStore >= shelfConfig.warnAtDays) {
        shelfHealth = 'AGING_WARNING';
      } else {
        shelfHealth = 'FRESH';
      }

      // Linked Master Job Cards (for reference count only — NOT subtracted as Store stock!)
      const matchingJobCards = jobCards.filter(jc => 
        (jc.sourceGrnNo && jc.sourceGrnNo === grn.grnNo) ||
        (!jc.sourceGrnNo &&
          jc.customer &&
          jc.customer.trim().toLowerCase() === customer.trim().toLowerCase() &&
          jc.partCode &&
          jc.partCode.trim().toLowerCase() === partCode.trim().toLowerCase())
      );
      const primaryJobCards = matchingJobCards.filter(jc => jc.jobCardType === 'master' || (!jc.jobCardType && !jc.parentJobCardId));
      const linkedJobCardNos = new Set(primaryJobCards.map(jc => jc.jobCardNo));

      // Add custom manual issue slips
      const customIssuedQty = customIssuedRecords
        .filter(r => r.grnNo === grn.grnNo || (r.partCode === partCode && r.customer === customer))
        .reduce((sum, r) => sum + r.qty, 0);

      // Compute LIVE Store balance from actual StockBatches (or actual Store-dispatched MRNs, never Master JC targetQty)
      const grnStockBatches = stockBatches.filter(b => b.grnNo === grn.grnNo);
      let totalInward = rawGrnInward;
      let balanceAvailable = 0;
      let totalIssuedToFloor = 0;

      if (grnStockBatches.length > 0) {
        const batchReceivedSum = grnStockBatches.reduce((sum, b) => sum + Number(b.receivedQty || 0), 0);
        const batchBalanceSum = grnStockBatches.reduce((sum, b) => sum + Number(b.balanceQty || 0), 0);
        totalInward = Math.max(rawGrnInward, batchReceivedSum);
        balanceAvailable = Math.max(0, Math.min(totalInward, batchBalanceSum - customIssuedQty));
        totalIssuedToFloor = Math.max(0, totalInward - balanceAvailable);
      } else {
        const mrnIssuedQty = materialRequisitions
          .filter(
            r =>
              (r.status === 'Dispatched by Store' ||
                r.status === 'Partially Issued' ||
                r.status === 'Received by Production' ||
                r.status === 'Discrepancy Flagged') &&
              ((r.sourceGrnNo && r.sourceGrnNo.split(',').map(s => s.trim()).includes(grn.grnNo)) ||
                (!r.sourceGrnNo && linkedJobCardNos.has(r.jobCardNo)))
          )
          .reduce((sum, r) => sum + Number(r.issuedQty ?? (r.status !== 'Partially Issued' ? r.requestedQty : 0)), 0);

        totalIssuedToFloor = Math.min(totalInward, Math.max(0, mrnIssuedQty + customIssuedQty));
        balanceAvailable = Math.max(0, totalInward - totalIssuedToFloor);
      }
      
      // Dynamic Re-order / Low Stock Trigger: Less than 20% of inward OR less than 50 pcs / 5 Litres
      const isReorderAlert = balanceAvailable > 0 && (balanceAvailable < (totalInward * 0.2) || (uom === 'Litres' ? balanceAvailable <= 5 : balanceAvailable <= 100));
      const isStockOut = balanceAvailable === 0;

      return {
        grnNo: grn.grnNo,
        challanNo: grn.invoiceChallanNo,
        receivedDate,
        customer,
        partCode,
        partDesc,
        uom,
        totalInward,
        totalIssuedToFloor,
        customIssuedQty,
        balanceAvailable,
        issuedCardsCount: primaryJobCards.length,
        isReorderAlert,
        status: isStockOut ? 'Fully Issued' : isReorderAlert ? 'Low Stock (Re-order Alert)' : 'Available in Store',
        rawGrn: grn,
        // Shelf life tracking fields for all materials
        materialType: shelfConfig.materialType,
        materialCategory: shelfConfig.category,
        shelfLifeDays: shelfConfig.shelfLifeDays,
        warnAtDays: shelfConfig.warnAtDays,
        daysInStore,
        daysRemaining,
        shelfHealth
      };
    });
  }, [grnList, jobCards, customIssuedRecords, stockBatches, materialRequisitions, activePlant]);

  // FIFO 1st Priority Lot Calculation: For each part code, the oldest inward lot with available balance > 0
  const fifoPriorityGrnSet = useMemo(() => {
    const prioritySet = new Set<string>();
    const partCodeToOldestLot = new Map<string, { grnNo: string; daysInStore: number }>();

    materialTrackerList.forEach(item => {
      if (item.balanceAvailable > 0) {
        const existing = partCodeToOldestLot.get(item.partCode);
        if (!existing || item.daysInStore > existing.daysInStore) {
          partCodeToOldestLot.set(item.partCode, { grnNo: item.grnNo, daysInStore: item.daysInStore });
        }
      }
    });

    partCodeToOldestLot.forEach(val => prioritySet.add(val.grnNo));
    return prioritySet;
  }, [materialTrackerList]);

  // Count of items needing re-order
  const lowStockReorderCount = useMemo(() => {
    return materialTrackerList.filter(m => m.isReorderAlert).length;
  }, [materialTrackerList]);

  // Batch-wise Shelf-Life Calculation (Using REAL batch expiryDate from stockBatches)
  const batchShelfLifeList = useMemo(() => {
    const batches = stockBatches.filter(b => matchesPlant(b.plant, activePlant));
    return batches.map(b => {
      const life = calculateBatchShelfLife(b);
      return {
        batch: b,
        batchId: b.batchId,
        itemCode: b.itemCode || b.partCode || b.itemName,
        itemName: b.itemName,
        customer: b.customer || 'General Internal Stock',
        supplierBatchNo: b.supplierBatchNo || b.batchId,
        grnNo: b.grnNo,
        category: b.category,
        materialType: b.materialType,
        receivedDate: b.receivedDate,
        expiryDate: b.expiryDate,
        daysInStore: life.daysSinceReceived,
        daysRemaining: life.daysLeft,
        shelfHealth: life.isExpired ? 'EXPIRED' : life.isNearExpiry ? 'AGING_WARNING' : 'FRESH',
        balanceAvailable: Number(b.balanceQty || 0),
        receivedQty: Number(b.receivedQty || 0),
        uom: b.uom || 'Litre',
        status: b.status,
        shelfLifeDays: life.daysLeft !== null ? life.daysSinceReceived + life.daysLeft : 60,
        materialCategory: b.category === 'PARTY_MATERIAL' ? 'Party Substrate' : `${b.materialType.toUpperCase()} Consumable`
      };
    });
  }, [stockBatches, activePlant]);

  const plantGrnList = useMemo(() => {
    return grnList.filter(g => matchesPlant(g.plant, activePlant));
  }, [grnList, activePlant]);

  const plantMaterialRequisitions = useMemo(() => {
    return materialRequisitions.filter(r => matchesPlant(r.plant, activePlant));
  }, [materialRequisitions, activePlant]);

  const isPendingFloorDemand = (status: MaterialRequisitionNote['status']) =>
    status === 'Pending Store Issue' ||
    status === 'Partially Issued' ||
    status === 'DEMAND_RAISED_TO_STORE';

  // Actionable Floor Demands awaiting Store Issue (strictly painter-allocated or manual/store requests)
  const pendingFloorDemands = useMemo(() => {
    return plantMaterialRequisitions.filter(
      r =>
        isPendingFloorDemand(r.status) &&
        !(r.requestOrigin === 'JOB_CARD_LAUNCH' && (!r.painterDemands || r.painterDemands.length === 0))
    );
  }, [plantMaterialRequisitions]);

  // Items qualifying for the Email Trigger (Days in Store >= Threshold Days AND balance > 0 OR Near Expiry/Expired)
  const itemsTriggeringEmail = useMemo(() => {
    return batchShelfLifeList.filter(item => 
      (item.daysInStore >= emailThresholdDays || item.shelfHealth === 'AGING_WARNING' || item.shelfHealth === 'EXPIRED') && 
      item.balanceAvailable > 0
    );
  }, [batchShelfLifeList, emailThresholdDays]);

  // Handler to manually dispatch email notification or test trigger
  const handleSendEmailAlertNow = () => {
    const newLog = {
      id: `EML-ALERT-0${sentAlertHistory.length + 1}`,
      timestamp: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      recipient: alertRecipients,
      itemsCount: itemsTriggeringEmail.length,
      partCodes: itemsTriggeringEmail.map(i => `${i.partCode} (${i.daysInStore}d)`).join(', ') || 'General System Test'
    };
    setSentAlertHistory(prev => [newLog, ...prev]);
    setEmailSentToast(`Email Trigger Dispatched! Alert successfully sent to [${alertRecipients}] for ${itemsTriggeringEmail.length} aging materials (>= ${emailThresholdDays} days).`);
    setTimeout(() => {
      setEmailSentToast(null);
    }, 6000);
  };

  const handleOpenGrnForPending = (job: any) => {
    setSelectedPendingJobForGrn(job);
    setShowGRNModal(true);
  };

  const collectParties = (names: (string | undefined)[]) =>
    Array.from(new Set(names.map(n => (n || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

  const matchesPendingFilters = (j: (typeof pendingJobs)[number], f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (j.vendorCustomer || '').trim() !== f.party) return false;
    if (!matchesDateRange(j.receivedDate || j.invoiceChallanDate, f.fromDate, f.toDate)) return false;
    const iqcRes = j.iqcRecord?.status || 'Accepted';
    if (f.status !== 'ALL' && iqcRes !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      j.vendorCustomer.toLowerCase().includes(q) ||
      j.reportNo.toLowerCase().includes(q) ||
      j.invoiceChallanNo.toLowerCase().includes(q) ||
      (j.partDescription || '').toLowerCase().includes(q)
    );
  };

  const matchesGrnFilters = (g: GoodsReceiptNote, f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (g.supplierCustomer || '').trim() !== f.party) return false;
    if (!matchesDateRange(g.receivedDate || g.date, f.fromDate, f.toDate)) return false;
    const st = g.iqcStatus || 'Accepted';
    if (f.status !== 'ALL' && st !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      g.grnNo.toLowerCase().includes(q) ||
      g.supplierCustomer.toLowerCase().includes(q) ||
      g.invoiceChallanNo.toLowerCase().includes(q) ||
      (g.partCode || '').toLowerCase().includes(q) ||
      (g.description || '').toLowerCase().includes(q)
    );
  };

  const filteredPending = useMemo(
    () => pendingJobs.filter(j => matchesPendingFilters(j, filtersByTab.PENDING, searchQuery)),
    [pendingJobs, filtersByTab.PENDING, searchQuery]
  );

  const filteredGrnList = useMemo(
    () => plantGrnList.filter(g => matchesGrnFilters(g, filtersByTab.PENDING, searchQuery)),
    [plantGrnList, filtersByTab.PENDING, searchQuery]
  );

  const plantStockBatches = useMemo(
    () => stockBatches.filter(b => matchesPlant(b.plant, activePlant)),
    [stockBatches, activePlant]
  );

  const stockLedgerData = useMemo(
    () =>
      buildStockLedgerGroups(
        plantStockBatches,
        grnList,
        materialInwardLogs,
        jobCards,
        materialRequisitions,
        activePlant
      ),
    [plantStockBatches, grnList, materialInwardLogs, jobCards, materialRequisitions, activePlant]
  );

  const activeStockGroups = useMemo(
    () => stockLedgerData.groups.filter(g => g.totalBalance > 0),
    [stockLedgerData.groups]
  );

  const activeDemandMap = useMemo(
    () => computeGroupFloorDemandMap(activeStockGroups, materialRequisitions, activePlant),
    [activeStockGroups, materialRequisitions, activePlant]
  );

  const exhaustedStockGroups = useMemo(
    () => stockLedgerData.groups.filter(g => g.totalBalance <= 0),
    [stockLedgerData.groups]
  );

  const currentStockPool = ledgerViewMode === 'EXHAUSTED' ? exhaustedStockGroups : activeStockGroups;

  const matchesStockWithDemand = (g: (typeof currentStockPool)[number], f: ListFilterState, rawQ: string) => {
    if (f.status === 'HAS_DEMAND') {
      const demand = activeDemandMap.get(g.itemKey);
      if (!demand || demand.totalDemandQty <= 0) return false;
      return matchesStockLedgerGroup(g, { ...f, status: 'ALL' }, rawQ);
    }
    return matchesStockLedgerGroup(g, f, rawQ);
  };

  const filteredStockGroups = useMemo(
    () => currentStockPool.filter(g => matchesStockWithDemand(g, filtersByTab.TRACKER, searchQuery)),
    [currentStockPool, filtersByTab.TRACKER, searchQuery, activeDemandMap]
  );

  const matchesFgFilters = (s: (typeof plantFgSlips)[number], f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (s.customer || '').trim() !== f.party) return false;
    if (!matchesDateRange(s.date, f.fromDate, f.toDate)) return false;
    const okQty = s.packedOkQty ?? s.packedQty ?? 0;
    const dispQty = s.dispatchedQty || 0;
    const bal = Math.max(0, okQty - dispQty);
    if (f.status === 'IN_FG' && bal <= 0) return false;
    if (f.status === 'DISPATCHED' && dispQty <= 0) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      s.customer.toLowerCase().includes(q) ||
      (s.jobCardNo || s.woNo).toLowerCase().includes(q) ||
      s.model.toLowerCase().includes(q) ||
      s.color.toLowerCase().includes(q) ||
      s.slipNo.toLowerCase().includes(q)
    );
  };

  const pendingFgSlips = useMemo(
    () =>
      plantFgSlips.filter(s => {
        const okQty = s.packedOkQty ?? s.packedQty ?? 0;
        const dispQty = s.dispatchedQty || 0;
        const bal = Math.max(0, okQty - dispQty);
        return bal > 0;
      }),
    [plantFgSlips]
  );

  const completedFgSlips = useMemo(
    () =>
      plantFgSlips.filter(s => {
        const okQty = s.packedOkQty ?? s.packedQty ?? 0;
        const dispQty = s.dispatchedQty || 0;
        const bal = Math.max(0, okQty - dispQty);
        return bal <= 0;
      }),
    [plantFgSlips]
  );

  const currentFgPool = fgViewMode === 'COMPLETED' ? completedFgSlips : pendingFgSlips;

  const isFgSlipPdiCleared = (slip: PackingSlipRecord): boolean => {
    const rel = qualityReleases.find(
      r =>
        (slip.oqcReleaseId && r.releaseId === slip.oqcReleaseId) ||
        (slip.jobCardNo && r.jobCardNo === slip.jobCardNo) ||
        (slip.woNo && r.woNo === slip.woNo)
    );
    return rel?.pdiStatus === 'Cleared for Invoicing';
  };

  const filteredFgSlips = useMemo(
    () => currentFgPool.filter(s => matchesFgFilters(s, filtersByTab.FG_DISPATCH, searchQuery)),
    [currentFgPool, filtersByTab.FG_DISPATCH, searchQuery]
  );

  const selectedFgSlipsList = useMemo(
    () => filteredFgSlips.filter(s => Boolean(selectedFgSlips[s.slipNo])),
    [filteredFgSlips, selectedFgSlips]
  );

  const triggerBillingInfoSlipDownload = (targetSlips: typeof plantFgSlips) => {
    if (targetSlips.length === 0) return;
    const pdiRefs: string[] = Array.from(
      new Set<string>(
        targetSlips
          .map(sl => {
            const rel = qualityReleases.find(
              r =>
                (sl.oqcReleaseId && r.releaseId === sl.oqcReleaseId) ||
                (sl.jobCardNo && r.jobCardNo === sl.jobCardNo) ||
                r.woNo === sl.woNo
            );
            return rel?.pdiReportNo || rel?.releaseId || '';
          })
          .filter(v => v.length > 0)
      )
    );
    downloadStandardBillingInfoSlipPdf({
      slips: targetSlips,
      plant: activePlant === 'ALL' ? (targetSlips[0]?.plant || 'Haridwar') : activePlant,
      preparedBy: currentUser?.name || 'Stores Incharge',
      pdiRefs
    });
  };

  const getDraftMatchCount = (draft: ListFilterState): number => {
    if (activeTab === 'TRACKER') {
      return currentStockPool.filter(g => matchesStockWithDemand(g, draft, searchQuery)).length;
    }
    if (activeTab === 'PENDING') {
      return grnViewMode === 'PENDING'
        ? pendingJobs.filter(j => matchesPendingFilters(j, draft, searchQuery)).length
        : plantGrnList.filter(g => matchesGrnFilters(g, draft, searchQuery)).length;
    }
    if (activeTab === 'FG_DISPATCH') return currentFgPool.filter(s => matchesFgFilters(s, draft, searchQuery)).length;
    return 0;
  };

  const tabFilterConfig = useMemo(() => {
    if (activeTab === 'TRACKER') {
      return {
        title: ledgerViewMode === 'EXHAUSTED' ? 'Filter Exhausted Stock Lots' : 'Filter In-Stock Ledger',
        partyOptions: collectParties(
          currentStockPool.filter(g => g.category === 'PARTY_MATERIAL').map(g => g.title)
        ),
        partyLabel: 'Customer / Vendor',
        dateLabel: 'Inward Date Range',
        categoryLabel: 'Ownership',
        categoryOptions: [
          { value: 'PARTY_MATERIAL', label: 'Customer' },
          { value: 'COMPANY_CONSUMABLE', label: 'Vendor' }
        ],
        statusLabel: 'Stock Status',
        statusOptions:
          ledgerViewMode === 'EXHAUSTED'
            ? []
            : [
                { value: 'HAS_DEMAND', label: 'Has Floor Demand (>0)' },
                { value: 'AVAILABLE', label: 'Available Only (>0)' },
                { value: 'NEAR_EXPIRY', label: 'Near Expiry (<30d)' },
                { value: 'EXPIRED', label: 'Expired Batches' },
                { value: 'HOLD', label: 'QC Hold' }
              ]
      };
    }
    if (activeTab === 'PENDING') {
      if (grnViewMode === 'COMPLETED') {
        return {
          title: 'Filter GRN Register',
          partyOptions: collectParties(plantGrnList.map(g => g.supplierCustomer)),
          partyLabel: 'Customer / Vendor',
          dateLabel: 'GRN Date Range',
          categoryLabel: 'Type',
          categoryOptions: [],
          statusLabel: 'IQC Status',
          statusOptions: [
            { value: 'Accepted', label: 'Accepted' },
            { value: 'Part Accepted', label: 'Part Accepted' }
          ]
        };
      }
      return {
        title: 'Filter Pending GRN Lots',
        partyOptions: collectParties(pendingJobs.map(j => j.vendorCustomer)),
        partyLabel: 'Customer / Vendor',
        dateLabel: 'Received Date Range',
        categoryLabel: 'Type',
        categoryOptions: [],
        statusLabel: 'IQC Result',
        statusOptions: [
          { value: 'Accepted', label: 'Accepted' },
          { value: 'Part Accepted', label: 'Part Accepted' }
        ]
      };
    }
    return {
      title: fgViewMode === 'COMPLETED' ? 'Filter Completed FG Dispatches' : 'Filter Pending FG Store Lots',
      partyOptions: collectParties(currentFgPool.map(s => s.customer)),
      partyLabel: 'Customer',
      dateLabel: 'Packing Date Range',
      categoryLabel: 'Type',
      categoryOptions: [],
      statusLabel: 'Dispatch Status',
      statusOptions:
        fgViewMode === 'COMPLETED'
          ? [{ value: 'DISPATCHED', label: 'Dispatched' }]
          : [
              { value: 'IN_FG', label: 'In FG Store' },
              { value: 'DISPATCHED', label: 'Partially Dispatched' }
            ]
    };
  }, [activeTab, grnViewMode, ledgerViewMode, fgViewMode, currentStockPool, currentFgPool, pendingJobs, plantGrnList]);

  // Handlers for Material Issue Slip (MIN) and Return to Store
  const handleOpenIssueModal = (item: any) => {
    setSelectedItemForIssue(item);
    const key = `stores_issue::${item?.grnNo || item?.partCode || 'item'}`;
    const saved = readFormDraft<{
      issueQtyInput: number;
      issueTargetJobCard: string;
      issuedToPerson: string;
      issueRemarks: string;
    }>(key);
    setIssueQtyInput(saved ? saved.issueQtyInput : Math.min(item.balanceAvailable, 100));
    setIssueTargetJobCard(saved ? saved.issueTargetJobCard : (jobCards[0]?.jobCardId || 'JC-2026-001'));
    setIssuedToPerson(saved ? saved.issuedToPerson : (currentUser?.name || ''));
    setIssueRemarks(saved ? saved.issueRemarks : 'Issued for Coating Line batch');
    setShowIssueModal(true);
  };

  useEffect(() => {
    if (!showIssueModal || !selectedItemForIssue) return;
    const key = `stores_issue::${selectedItemForIssue?.grnNo || selectedItemForIssue?.partCode || 'item'}`;
    writeFormDraft(key, {
      issueQtyInput,
      issueTargetJobCard,
      issuedToPerson,
      issueRemarks
    });
  }, [showIssueModal, selectedItemForIssue, issueQtyInput, issueTargetJobCard, issuedToPerson, issueRemarks]);

  const handleConfirmIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForIssue || issueQtyInput <= 0) return;
    if (issueQtyInput > selectedItemForIssue.balanceAvailable) {
      alert(`Warning: Issue quantity (${issueQtyInput}) cannot exceed available store balance (${selectedItemForIssue.balanceAvailable}).`);
      return;
    }

    const nextSlipNumber = `MIN-2026-${String(customIssuedRecords.length + 1).padStart(3, '0')}`;
    const newRecord = {
      slipNo: nextSlipNumber,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      grnNo: selectedItemForIssue.grnNo,
      partCode: selectedItemForIssue.partCode,
      customer: selectedItemForIssue.customer,
      qty: Number(issueQtyInput),
      uom: selectedItemForIssue.uom,
      issuedTo: issuedToPerson,
      jobCardId: issueTargetJobCard,
      remarks: issueRemarks
    };

    setCustomIssuedRecords(prev => [newRecord, ...prev]);
    clearFormDraft(`stores_issue::${selectedItemForIssue?.grnNo || selectedItemForIssue?.partCode || 'item'}`);
    setShowIssueModal(false);
    setEmailSentToast(`✓ Material Issue Note ${nextSlipNumber} created! Issued ${issueQtyInput} ${selectedItemForIssue.uom} to ${issuedToPerson}.`);
    setTimeout(() => setEmailSentToast(null), 5000);
  };

  const getTabTitleSummary = (): string => {
    if (activeTab === 'FG_DISPATCH') {
      const label = fgViewMode === 'COMPLETED' ? 'Completed Lots' : 'Pending FG Lots';
      return filteredFgSlips.length === currentFgPool.length
        ? `${currentFgPool.length} ${label}`
        : `${filteredFgSlips.length} of ${currentFgPool.length} ${label}`;
    }
    return '';
  };

  return (
    <div className="space-y-4">
      {emailSentToast && (
        <div className="p-3.5 px-4 rounded-[14px] bg-[#17191c] text-white shadow-xl flex items-center justify-between gap-3 border border-[#2b2e35] animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
            <span className="text-xs font-medium">{emailSentToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setEmailSentToast(null)}
            className="text-gray-400 hover:text-white text-xs font-bold px-2 py-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Canvas Tabs Strip (4 Clean Unified Lifecycle Modules — Hidden in Staff Top Workflow Bar mode) */}
      {!isStaffWorkflowMode(currentUser) && (
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5">
        {allowedStoreTabs.includes('PENDING') && (
        <button
          type="button"
          onClick={() => handleSelectStoreTab('PENDING')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'PENDING'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <FileText className={`w-3.5 h-3.5 ${activeTab === 'PENDING' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Inward (GRN)</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
              activeTab === 'PENDING' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}
          >
            {pendingJobs.length}
          </span>
        </button>
        )}

        {allowedStoreTabs.includes('TRACKER') && (
        <button
          type="button"
          onClick={() => handleSelectStoreTab('TRACKER')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'TRACKER'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Package className={`w-3.5 h-3.5 ${activeTab === 'TRACKER' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Stock Ledger</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'TRACKER' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {activeStockGroups.length}
          </span>
          {pendingFloorDemands.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {pendingFloorDemands.length} Req
            </span>
          )}
        </button>
        )}

        {allowedStoreTabs.includes('FG_DISPATCH') && (
        <button
          type="button"
          onClick={() => handleSelectStoreTab('FG_DISPATCH')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'FG_DISPATCH'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Truck className={`w-3.5 h-3.5 ${activeTab === 'FG_DISPATCH' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>FG Dispatch</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'FG_DISPATCH' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {fgReadyCount}
          </span>
        </button>
        )}
      </div>
      )}

      {/* Unified Stores Card: Linked Sub-View Switcher / Title + Search + Filters */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
          {/* Left: Inline Linked Mode Switcher (Inward GRN / Unified Stock Ledger) OR Clean Serif Count (FG Dispatch) */}
          <div className="order-1 flex items-center gap-2 min-w-0 w-full lg:w-auto overflow-x-auto no-scrollbar">
            {activeTab === 'PENDING' ? (
              <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setGrnViewMode('PENDING');
                    setActiveSubTab('PENDING');
                  }}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    grnViewMode === 'PENDING'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                      : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                  }`}
                >
                  <Clock className={`w-3.5 h-3.5 ${grnViewMode === 'PENDING' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                  <span>Pending GRN</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      grnViewMode === 'PENDING' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}
                  >
                    {pendingJobs.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGrnViewMode('COMPLETED');
                    setActiveSubTab('GRN_REGISTER');
                  }}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    grnViewMode === 'COMPLETED'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                      : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                  }`}
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 ${grnViewMode === 'COMPLETED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                  <span>GRN Register</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      grnViewMode === 'COMPLETED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}
                  >
                    {plantGrnList.length}
                  </span>
                </button>
              </div>
            ) : activeTab === 'TRACKER' ? (
              <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setLedgerViewMode('IN_STOCK');
                    setActiveSubTab('TRACKER');
                    setFiltersByTab(prev => ({ ...prev, TRACKER: { ...prev.TRACKER, status: 'ALL' } }));
                  }}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    ledgerViewMode === 'IN_STOCK'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                      : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                  }`}
                >
                  <Package className={`w-3.5 h-3.5 ${ledgerViewMode === 'IN_STOCK' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                  <span>In Stock</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      ledgerViewMode === 'IN_STOCK' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}
                  >
                    {activeStockGroups.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLedgerViewMode('EXHAUSTED');
                    setActiveSubTab('STOCK_EXHAUSTED');
                    setFiltersByTab(prev => ({ ...prev, TRACKER: { ...prev.TRACKER, status: 'ALL' } }));
                  }}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    ledgerViewMode === 'EXHAUSTED'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                      : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                  }`}
                >
                  <Archive className={`w-3.5 h-3.5 ${ledgerViewMode === 'EXHAUSTED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                  <span>Exhausted</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      ledgerViewMode === 'EXHAUSTED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}
                  >
                    {exhaustedStockGroups.length}
                  </span>
                </button>
              </div>
            ) : activeTab === 'FG_DISPATCH' ? (
              <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setFgViewMode('PENDING_FG');
                    setFiltersByTab(prev => ({ ...prev, FG_DISPATCH: { ...prev.FG_DISPATCH, status: 'ALL' } }));
                  }}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    fgViewMode === 'PENDING_FG'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                      : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                  }`}
                >
                  <Clock className={`w-3.5 h-3.5 ${fgViewMode === 'PENDING_FG' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                  <span>Pending FG</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      fgViewMode === 'PENDING_FG' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}
                  >
                    {pendingFgSlips.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFgViewMode('COMPLETED');
                    setFiltersByTab(prev => ({ ...prev, FG_DISPATCH: { ...prev.FG_DISPATCH, status: 'ALL' } }));
                  }}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    fgViewMode === 'COMPLETED'
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                      : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                  }`}
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 ${fgViewMode === 'COMPLETED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                  <span>Completed</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      fgViewMode === 'COMPLETED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}
                  >
                    {completedFgSlips.length}
                  </span>
                </button>
              </div>
            ) : (
              <span className="hidden md:inline text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
                {getTabTitleSummary()}
              </span>
            )}
          </div>

          {/* Search + Filters */}
          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 md:max-w-sm md:ml-auto flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="w-3.5 h-3.5 text-[#777b86]" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'TRACKER'
                    ? 'Search lot, party, part, GRN...'
                    : 'Search party, ref, code, GRN...'
                }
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

          {/* Right: Compact h-8 Tab-Specific Action */}
          {activeTab === 'FG_DISPATCH' && selectedFgSlipsList.length > 0 && (
            <div className="order-2 md:order-3 ml-auto md:ml-0 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => triggerBillingInfoSlipDownload(selectedFgSlipsList)}
                className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
              >
                <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                <span>Billing Info ({selectedFgSlipsList.length})</span>
              </button>
            </div>
          )}
        </div>

        {/* Active Filter Summary Chips & Centered Filter Popup */}
        <ActiveFilterChips
          filters={activeFilters}
          onChange={setActiveFilters}
          onOpenFilter={() => setIsFilterOpen(true)}
          categoryOptions={tabFilterConfig.categoryOptions}
          statusOptions={tabFilterConfig.statusOptions}
        />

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

      {/* ====================================================================== */}
      {/* TAB 1: STOCK LEDGER (IN STOCK WITH INLINE FLOOR DEMANDS <-> EXHAUSTED) */}
      {/* ====================================================================== */}
      {activeTab === 'TRACKER' && (
        <BatchLedger
          groups={filteredStockGroups}
          totalCount={currentStockPool.length}
          hasActiveSearchOrFilter={Boolean(searchQuery.trim() || activeFilterCount > 0)}
          onClearFilters={clearCurrentSearchAndFilters}
          isUnreadKey={isStoreRecordUnread}
          onMarkSeenKey={markStoreRecordSeen}
          showFloorDemandColumn={ledgerViewMode === 'IN_STOCK'}
          onDispatchedToFloor={(msg) => {
            setEmailSentToast(msg);
            setTimeout(() => setEmailSentToast(null), 5000);
          }}
          emptyMessage={
            ledgerViewMode === 'EXHAUSTED'
              ? 'Abhi koi completely exhausted lot ya consumable nahi hai.'
              : 'Abhi koi active in-stock material available nahi hai.'
          }
        />
      )}

      {/* ====================================================================== */}
      {/* TAB 2: UNIFIED INWARD GRN (PENDING GRN <-> GRN REGISTER)               */}
      {/* ====================================================================== */}
      {activeTab === 'PENDING' && (
        <>
          {grnViewMode === 'PENDING' && (
            <div className="p-3 sm:p-4 space-y-3">
            {filteredPending.length === 0 ? (
              <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                <div className="w-10 h-10 rounded-full bg-[#faf3e0] text-[#c09748] flex items-center justify-center mx-auto border border-[#f4e5be]">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h4 className="font-serif text-base font-normal text-[#17191c]">
                  {pendingJobs.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                    ? 'No Matching Pending GRN Lots'
                    : 'Sabhi Pending GRN Complete Ho Chuke Hain!'}
                </h4>
                {pendingJobs.length > 0 && (searchQuery.trim() || activeFilterCount > 0) ? (
                  <button
                    type="button"
                    onClick={clearCurrentSearchAndFilters}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                  >
                    Clear Search &amp; Filters
                  </button>
                ) : (
                  <p className="text-xs text-[#777b86] max-w-md mx-auto">
                    IQC se pass huye saare materials ke official GRN ban chuke hain. Complete hote hi records GRN Register me move ho jate hain.
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP VIEW (>=1024px): Clean Zero-Scroll 4 Key Details + View Details */}
                <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-[20%]">IQC REF</th>
                        <th className="py-2.5 px-2.5 w-[14%]">DATE</th>
                        <th className="py-2.5 px-3 w-[30%]">CUSTOMER / VENDOR</th>
                        <th className="py-2.5 px-2.5 w-[15%] text-right">QTY</th>
                        <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {filteredPending.map((job, idx) => {
                        const isUnread = Boolean(job.reportNo) && isStoreRecordUnread(`IQC:${job.reportNo}`);
                        return (
                        <tr key={job.reportNo || idx} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-2 min-w-0">
                              <UnreadRecordDot show={isUnread} />
                              <span className="truncate">{job.reportNo}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {formatDateDDMMYYYY(job.receivedDate || job.invoiceChallanDate)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={job.vendorCustomer}>
                            {job.vendorCustomer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                            {Number(job.totalQty).toLocaleString('en-IN')} {job.uom || 'Pcs'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  markStoreRecordSeen(`IQC:${job.reportNo}`);
                                  setSelectedPendingJobForView(job);
                                }}
                                className="px-2.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                title="View IQC Inspection Details"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span className="hidden xl:inline">Details</span>
                              </button>
                              {isStoreIncharge && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    markStoreRecordSeen(`IQC:${job.reportNo}`);
                                    handleOpenGrnForPending(job);
                                  }}
                                  className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  title="Accept IQC Lot & Create GRN"
                                >
                                  <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                                  <span>Create GRN</span>
                                </button>
                              )}
                              {currentUser.role === 'SUPER_ADMIN' && job.reportNo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'IQC',
                                      key: job.reportNo,
                                      entityLabel: 'Pending IQC Lot',
                                      title: `Delete IQC Report ${job.reportNo}`,
                                      cascadeItems: ['IQC Report', 'Downstream GRN, Stock Batches, Job Cards & QA', 'Resets Gate Inward to Pending IQC']
                                    })
                                  }
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                  title="Super Admin Cascade Delete IQC Lot"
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

                {/* MOBILE & TABLET VIEW (<1024px): Clean 4-Key Responsive Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {filteredPending.map((job, idx) => {
                    const isUnread = Boolean(job.reportNo) && isStoreRecordUnread(`IQC:${job.reportNo}`);
                    return (
                    <div key={job.reportNo || idx} className="bg-[#fafafb] p-3 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} />
                          <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight truncate">
                            {job.reportNo}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(job.receivedDate || job.invoiceChallanDate)}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate" title={job.vendorCustomer}>
                          {job.vendorCustomer}
                        </div>
                        <div className="font-mono font-bold text-[13px] text-[#17191c] shrink-0">
                          {Number(job.totalQty).toLocaleString('en-IN')} {job.uom || 'Pcs'}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            markStoreRecordSeen(`IQC:${job.reportNo}`);
                            setSelectedPendingJobForView(job);
                          }}
                          className="h-8.5 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>Details</span>
                        </button>
                        {isStoreIncharge && (
                          <button
                            type="button"
                            onClick={() => {
                              markStoreRecordSeen(`IQC:${job.reportNo}`);
                              handleOpenGrnForPending(job);
                            }}
                            className="flex-1 h-8.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer shadow-2xs active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                            <span>Create GRN</span>
                          </button>
                        )}
                        {job.iqcRecord && (
                          <button
                            type="button"
                            onClick={() => {
                              markStoreRecordSeen(`IQC:${job.reportNo}`);
                              downloadStandardIQCPdf(job.iqcRecord);
                            }}
                            className="h-8.5 px-3 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                            title="Download IQC Inspection PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                        )}
                        {currentUser.role === 'SUPER_ADMIN' && job.reportNo && (
                          <button
                            type="button"
                            onClick={() =>
                              openSuperAdminDeleteConfirm({
                                entityType: 'IQC',
                                key: job.reportNo,
                                entityLabel: 'Pending IQC Lot',
                                title: `Delete IQC Report ${job.reportNo}`,
                                cascadeItems: ['IQC Report', 'Downstream GRN, Stock Batches, Job Cards & QA', 'Resets Gate Inward to Pending IQC']
                              })
                            }
                            className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                            title="Super Admin Cascade Delete IQC Lot"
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
          )}

          {/* COMPLETED (GRN REGISTER) SUB-VIEW LINKED UNDER INWARD GRN */}
          {grnViewMode === 'COMPLETED' && (
        <div className="p-3 sm:p-4 space-y-3">
          {filteredGrnList.length === 0 ? (
            <div className="bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] p-8 text-center text-xs text-[#777b86] space-y-2">
              <div>
                {plantGrnList.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                  ? 'Active search/filters se koi GRN match nahi hua.'
                  : 'Koi completed GRN record nahi mila.'}
              </div>
              {plantGrnList.length > 0 && (searchQuery.trim() || activeFilterCount > 0) && (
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
            <>
              {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4 Key Details + View Details */}
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[20%]">GRN NO</th>
                      <th className="py-2.5 px-2.5 w-[14%]">DATE</th>
                      <th className="py-2.5 px-3 w-[29%]">CUSTOMER / VENDOR</th>
                      <th className="py-2.5 px-2.5 w-[13%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[24%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredGrnList.map(grn => {
                      const totalReceivedQty =
                        grn.items && grn.items.length > 0
                          ? grn.items.reduce((acc, row) => acc + Number(row.actualReceivedQty || 0), 0)
                          : Number(grn.actualReceivedQty || grn.totalQty || 0);
                      const canDeleteUnlinked =
                        isStoreIncharge &&
                        !jobCards.some(j => j.sourceGrnNo === grn.grnNo) &&
                        !plantHeadPriorities.some(p => p.grnNo === grn.grnNo);
                      const isUnread = Boolean(grn.grnNo) && isStoreRecordUnread(`GRN:${grn.grnNo}`);

                      return (
                        <tr key={grn.grnNo} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-2 min-w-0">
                              <UnreadRecordDot show={isUnread} />
                              <span className="truncate">{grn.grnNo}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {formatDateDDMMYYYY(grn.receivedDate || grn.date)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={grn.supplierCustomer}>
                            {grn.supplierCustomer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                            {totalReceivedQty.toLocaleString('en-IN')} {grn.uom || 'Pcs'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  markStoreRecordSeen(`GRN:${grn.grnNo}`);
                                  setSelectedGrnForView(grn);
                                }}
                                className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                                title="View Official GRN Document"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {(canDeleteUnlinked || currentUser.role === 'SUPER_ADMIN') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (currentUser.role === 'SUPER_ADMIN') {
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'GRN',
                                        key: grn.grnNo,
                                        entityLabel: 'Official GRN',
                                        title: `Delete GRN ${grn.grnNo}`,
                                        cascadeItems: [
                                          'Stock Batches',
                                          'Plant Head Priorities & Job Cards',
                                          'MRNs, QA Gates, Packing, Billing & Outwards',
                                          'Resets Gate Inward to Pending GRN'
                                        ]
                                      });
                                      return;
                                    }
                                    if (window.confirm(`Delete unlinked duplicate GRN ${grn.grnNo} (${grn.supplierCustomer})?`)) {
                                      const res = deleteGRN(grn.grnNo);
                                      if (!res.success && res.error) alert(res.error);
                                    }
                                  }}
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition"
                                  title={currentUser.role === 'SUPER_ADMIN' ? 'Super Admin Cascade Delete GRN' : 'Delete unlinked duplicate GRN'}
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

              {/* MOBILE & TABLET VIEW (<1024px): Ultra-Clean 4-Key Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredGrnList.map(grn => {
                  const totalReceivedQty =
                    grn.items && grn.items.length > 0
                      ? grn.items.reduce((acc, row) => acc + Number(row.actualReceivedQty || 0), 0)
                      : Number(grn.actualReceivedQty || grn.totalQty || 0);
                  const canDeleteUnlinked =
                    isStoreIncharge &&
                    !jobCards.some(j => j.sourceGrnNo === grn.grnNo) &&
                    !plantHeadPriorities.some(p => p.grnNo === grn.grnNo);
                  const isUnread = Boolean(grn.grnNo) && isStoreRecordUnread(`GRN:${grn.grnNo}`);

                  return (
                    <div key={grn.grnNo} className="bg-[#fafafb] p-3 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} />
                          <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight truncate">
                            {grn.grnNo}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(grn.receivedDate || grn.date)}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate" title={grn.supplierCustomer}>
                          {grn.supplierCustomer}
                        </div>
                        <div className="font-mono font-bold text-[13px] text-[#17191c] shrink-0">
                          {totalReceivedQty.toLocaleString('en-IN')} {grn.uom || 'Pcs'}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            markStoreRecordSeen(`GRN:${grn.grnNo}`);
                            setSelectedGrnForView(grn);
                          }}
                          className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadStandardGRNPdf(grn)}
                          className="h-8.5 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                          title="Download Official GRN PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {(canDeleteUnlinked || currentUser.role === 'SUPER_ADMIN') && (
                          <button
                            type="button"
                            onClick={() => {
                              if (currentUser.role === 'SUPER_ADMIN') {
                                openSuperAdminDeleteConfirm({
                                  entityType: 'GRN',
                                  key: grn.grnNo,
                                  entityLabel: 'Official GRN',
                                  title: `Delete GRN ${grn.grnNo}`,
                                  cascadeItems: [
                                    'Stock Batches',
                                    'Plant Head Priorities & Job Cards',
                                    'MRNs, QA Gates, Packing, Billing & Outwards',
                                    'Resets Gate Inward to Pending GRN'
                                  ]
                                });
                                return;
                              }
                              if (window.confirm(`Delete unlinked duplicate GRN ${grn.grnNo} (${grn.supplierCustomer})?`)) {
                                const res = deleteGRN(grn.grnNo);
                                if (!res.success && res.error) alert(res.error);
                              }
                            }}
                            className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0 transition"
                            title={currentUser.role === 'SUPER_ADMIN' ? 'Super Admin Cascade Delete GRN' : 'Delete unlinked duplicate GRN'}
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
          )}
        </>
      )}

      {/* ====================================================================== */}
      {/* TAB 3: FINISHED GOODS (FG) STORE CUSTODY & DISPATCH RELEASE            */}
      {/* ====================================================================== */}
      {activeTab === 'FG_DISPATCH' && (() => {
        const allFilteredSelected =
          filteredFgSlips.length > 0 && filteredFgSlips.every(s => Boolean(selectedFgSlips[s.slipNo]));
        const lastDispatchedSlipObj = lastDispatchedSlipNo
          ? plantFgSlips.find(s => s.slipNo === lastDispatchedSlipNo) || null
          : null;

        return (
          <div className="p-3 sm:p-4 space-y-3">
            {lastDispatchedSlipObj && (
              <div className="px-4 py-2.5 rounded-[16px] bg-[#faf3e0] border border-[#f4e5be] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-[#8a6521] font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
                  <span>
                    Dispatch complete for <strong>{lastDispatchedSlipObj.customer}</strong> ({lastDispatchedSlipObj.model || lastDispatchedSlipObj.partCode}) — download Tally Billing Slip:
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => triggerBillingInfoSlipDownload([lastDispatchedSlipObj])}
                  className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 active:scale-95"
                >
                  <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Billing Info PDF</span>
                </button>
              </div>
            )}

            {filteredFgSlips.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
                <Boxes className="w-8 h-8 text-[#979799] mx-auto" />
                <p className="font-serif text-base text-[#17191c]">
                  {currentFgPool.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                    ? 'No Matching FG Lots'
                    : fgViewMode === 'COMPLETED'
                      ? 'Abhi Koi Completed FG Dispatch Nahi Hai'
                      : 'Koi Pending FG Lots Nahi Hain'}
                </p>
                {currentFgPool.length > 0 && (searchQuery.trim() || activeFilterCount > 0) ? (
                  <button
                    type="button"
                    onClick={clearCurrentSearchAndFilters}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                  >
                    Clear Search &amp; Filters
                  </button>
                ) : (
                  <p>
                    {fgViewMode === 'COMPLETED'
                      ? 'Jab FG boxes poori tarah dispatch ho jayenge, woh yahan Completed me dikhenge.'
                      : 'Packing team jab OQC-passed pieces pack karegi, stock automatic yahan Pending FG custody me aa jayega.'}
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP VIEW (>=1024px): Zero-Scroll Checkbox + 4 Key Details + Actions */}
                <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-2 w-[5%] text-center">
                          <input
                            type="checkbox"
                            checked={allFilteredSelected}
                            onChange={e => {
                              const checked = e.target.checked;
                              setSelectedFgSlips(prev => {
                                const next = { ...prev };
                                filteredFgSlips.forEach(s => {
                                  next[s.slipNo] = checked;
                                });
                                return next;
                              });
                            }}
                            title="Select all rows for consolidated Billing Information Slip"
                            className="w-3.5 h-3.5 rounded accent-[#c09748] cursor-pointer align-middle"
                          />
                        </th>
                        <th className="py-2.5 px-3 w-[17%]">SLIP NO</th>
                        <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                        <th className="py-2.5 px-3 w-[26%]">CUSTOMER</th>
                        <th className="py-2.5 px-2.5 w-[13%] text-right">QTY</th>
                        <th className="py-2.5 px-3 w-[26%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {filteredFgSlips.map(slip => {
                        const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
                        const dispQty = slip.dispatchedQty || 0;
                        const fgBal = Math.max(0, okQty - dispQty);
                        const displayQty = fgBal > 0 ? fgBal : okQty;
                        const isUnread = Boolean(slip.slipNo) && isStoreRecordUnread(`FG:${slip.slipNo}`);
                        const pdiCleared = isFgSlipPdiCleared(slip);

                        return (
                          <tr
                            key={slip.slipNo}
                            className={`hover:bg-[#fafafb] transition-colors ${selectedFgSlips[slip.slipNo] ? 'bg-[#faf7ed]/60' : ''}`}
                          >
                            <td className="py-2.5 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedFgSlips[slip.slipNo])}
                                onChange={e =>
                                  setSelectedFgSlips(prev => ({
                                    ...prev,
                                    [slip.slipNo]: e.target.checked
                                  }))
                                }
                                className="w-3.5 h-3.5 rounded accent-[#c09748] cursor-pointer align-middle"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]" title={slip.slipNo}>
                              <div className="flex items-center gap-2 min-w-0">
                                <UnreadRecordDot show={isUnread} />
                                <span className="truncate">{slip.slipNo}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                              {formatDateDDMMYYYY(slip.date)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={slip.customer}>
                              {slip.customer}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                              {displayQty.toLocaleString('en-IN')} Pcs
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {fgBal > 0 && isStoreIncharge && (
                                  <button
                                    type="button"
                                    disabled={!pdiCleared}
                                    onClick={() => {
                                      if (!pdiCleared) return;
                                      markStoreRecordSeen(`FG:${slip.slipNo}`);
                                      const res = dispatchFgStockFromPacking(slip.slipNo, fgBal);
                                      if (!res.success) {
                                        setEmailSentToast(res.error || 'PDI clearance zaroori hai.');
                                        setTimeout(() => setEmailSentToast(null), 5000);
                                        return;
                                      }
                                      setLastDispatchedSlipNo(slip.slipNo);
                                      setEmailSentToast(`✓ ${fgBal} Pcs FG Dispatched (${slip.model}). Queued for Security Outward & Tally Billing Slip ready!`);
                                      setTimeout(() => setEmailSentToast(null), 5000);
                                    }}
                                    className={
                                      pdiCleared
                                        ? 'px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] lg:text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 whitespace-nowrap'
                                        : 'px-2.5 lg:px-3 py-1.5 rounded-full bg-[#fafafb] text-[#777b86] border border-[#dcdfe4] text-[11px] lg:text-xs font-semibold inline-flex items-center gap-1 opacity-75 cursor-not-allowed whitespace-nowrap'
                                    }
                                    title={
                                      pdiCleared
                                        ? 'Dispatch FG from Store & Ready for Gate Out'
                                        : 'PDI Pending — QA -> PDI clear hone ke baad hi FG Dispatch unlock hoga'
                                    }
                                  >
                                    {pdiCleared ? (
                                      <Truck className="w-3.5 h-3.5 text-[#8a6521]" />
                                    ) : (
                                      <Lock className="w-3.5 h-3.5 text-[#777b86]" />
                                    )}
                                    <span>{pdiCleared ? 'Dispatch' : 'PDI Pending'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    markStoreRecordSeen(`FG:${slip.slipNo}`);
                                    setSelectedFgSlipForView(slip);
                                  }}
                                  className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                                  title="View FG boxes, PDI/OQC PDF & Tally Billing Info"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>View Details</span>
                                </button>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'PACKING_SLIP',
                                        key: slip.slipNo,
                                        entityLabel: 'FG Packing Slip',
                                        title: `Delete FG Slip ${slip.slipNo}`,
                                        cascadeItems: ['Packing Slip', 'Linked Billing Invoice & Outwards']
                                      })
                                    }
                                    className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                    title="Super Admin Cascade Delete FG Slip"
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

                {/* MOBILE & TABLET VIEW (<1024px): Clean 4-Key Card Layout */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {filteredFgSlips.map(slip => {
                    const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
                    const dispQty = slip.dispatchedQty || 0;
                    const fgBal = Math.max(0, okQty - dispQty);
                    const displayQty = fgBal > 0 ? fgBal : okQty;
                    const isUnread = Boolean(slip.slipNo) && isStoreRecordUnread(`FG:${slip.slipNo}`);
                    const pdiCleared = isFgSlipPdiCleared(slip);

                    return (
                      <div key={slip.slipNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedFgSlips[slip.slipNo])}
                              onChange={e =>
                                setSelectedFgSlips(prev => ({
                                  ...prev,
                                  [slip.slipNo]: e.target.checked
                                }))
                              }
                              className="w-3.5 h-3.5 rounded accent-[#c09748] shrink-0"
                            />
                            <UnreadRecordDot show={isUnread} />
                            <span className="font-mono font-bold text-xs text-[#c09748] truncate">{slip.slipNo}</span>
                          </label>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                            {formatDateDDMMYYYY(slip.date)}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-sm text-[#17191c] leading-snug truncate">
                            {slip.customer}
                          </div>
                          <div className="font-mono font-bold text-sm text-[#17191c] shrink-0">
                            {displayQty.toLocaleString('en-IN')} Pcs
                          </div>
                        </div>

                        <div className="pt-1 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              markStoreRecordSeen(`FG:${slip.slipNo}`);
                              setSelectedFgSlipForView(slip);
                            }}
                            className="px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                          {fgBal > 0 && isStoreIncharge ? (
                            <button
                              type="button"
                              disabled={!pdiCleared}
                              onClick={() => {
                                if (!pdiCleared) return;
                                markStoreRecordSeen(`FG:${slip.slipNo}`);
                                const res = dispatchFgStockFromPacking(slip.slipNo, fgBal);
                                if (!res.success) {
                                  setEmailSentToast(res.error || 'PDI clearance zaroori hai.');
                                  setTimeout(() => setEmailSentToast(null), 5000);
                                  return;
                                }
                                setLastDispatchedSlipNo(slip.slipNo);
                                setEmailSentToast(`✓ ${fgBal} Pcs FG Dispatched by Store (${slip.model}).`);
                                setTimeout(() => setEmailSentToast(null), 5000);
                              }}
                              className={
                                pdiCleared
                                  ? 'px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95'
                                  : 'px-3.5 py-1.5 rounded-full bg-[#fafafb] text-[#777b86] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1.5 opacity-75 cursor-not-allowed'
                              }
                            >
                              {pdiCleared ? (
                                <Truck className="w-3.5 h-3.5 text-[#8a6521]" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-[#777b86]" />
                              )}
                              <span>{pdiCleared ? 'Dispatch' : 'PDI Pending'}</span>
                            </button>
                          ) : dispQty > 0 ? (
                            <button
                              type="button"
                              onClick={() => triggerBillingInfoSlipDownload([slip])}
                              className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Billing Info</span>
                            </button>
                          ) : null}
                          {currentUser.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: 'PACKING_SLIP',
                                  key: slip.slipNo,
                                  entityLabel: 'FG Packing Slip',
                                  title: `Delete FG Slip ${slip.slipNo}`,
                                  cascadeItems: ['Packing Slip', 'Linked Billing Invoice & Outwards']
                                })
                              }
                              className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                              title="Super Admin Cascade Delete FG Slip"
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
      </div>

      {/* Modals */}
      <CreateGRNModal
        isOpen={showGRNModal}
        onClose={() => {
          setShowGRNModal(false);
          setSelectedPendingJobForGrn(null);
        }}
        pendingJob={selectedPendingJobForGrn}
      />

      {/* Email Trigger Configuration & History Modal */}
      {showEmailConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-2xl w-full border border-[#ececec] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-[#ececec] flex items-center justify-between bg-[#fafafb]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#faf7ed] border border-[#f4e5be] flex items-center justify-center">
                  <Mail className="w-5 h-5 text-[#8a6521]" />
                </div>
                <div>
                  <h3 className="font-serif font-normal text-xl text-[#17191c]">
                    Automated Material Aging Email Trigger
                  </h3>
                  <p className="text-xs text-[#777b86]">
                    Set automated threshold rules to notify Purchase, Stores, & Production when material is aging.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEmailConfigModal(false)}
                className="w-8 h-8 rounded-full bg-white border border-[#ececec] text-[#777b86] hover:text-[#17191c] flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 text-xs text-[#17191c]">
              {/* Trigger Switch & Days Setting */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-[18px] bg-[#fafafb] border border-[#ececec]">
                <div>
                  <label className="font-bold text-[#17191c] block mb-1">
                    Email Notification Threshold (Days in Store)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={emailThresholdDays}
                      onChange={e => setEmailThresholdDays(Number(e.target.value) || 1)}
                      className="w-24 px-3 py-2 rounded-[14px] bg-white border border-[#ececec] font-mono font-bold text-center text-sm focus:outline-none focus:border-[#c09748]"
                    />
                    <span className="text-xs text-[#777b86]">Days (Default: 10 Days)</span>
                  </div>
                  <span className="text-[10px] text-[#777b86] mt-1 block">
                    Material ko company me inward huye itne din hote hi alert trigger hoga.
                  </span>
                </div>

                <div>
                  <label className="font-bold text-[#17191c] block mb-1">
                    Automated Service Status
                  </label>
                  <button
                    type="button"
                    onClick={() => setEmailTriggersEnabled(!emailTriggersEnabled)}
                    className={`w-full py-2 px-3 rounded-[14px] font-bold text-xs flex items-center justify-between border cursor-pointer transition ${
                      emailTriggersEnabled
                        ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                        : 'bg-gray-100 border-gray-300 text-gray-700'
                    }`}
                  >
                    <span>{emailTriggersEnabled ? '✓ Automated Dispatch ACTIVE' : '✕ Automation PAUSED'}</span>
                    <span className={`w-3 h-3 rounded-full ${emailTriggersEnabled ? 'bg-[#c09748] animate-ping' : 'bg-gray-400'}`} />
                  </button>
                  <span className="text-[10px] text-[#777b86] mt-1 block">
                    Daily 09:00 AM auto-cron trigger scan enabled.
                  </span>
                </div>
              </div>

              {/* Recipient Mailing List */}
              <div className="space-y-1.5">
                <label className="font-bold text-[#17191c] block">
                  Alert Recipients (Comma Separated Emails)
                </label>
                <input
                  type="text"
                  value={alertRecipients}
                  onChange={e => setAlertRecipients(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-white border border-[#ececec] text-xs font-mono focus:outline-none focus:border-[#c09748]"
                  placeholder="stores@paintking.in, purchase@paintking.in, production@paintking.in"
                />
                <div className="flex items-center gap-2 text-[10px] text-[#777b86]">
                  <span>Roles notified:</span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 font-mono">Store Manager</span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 font-mono">Production Head</span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 font-mono">Purchase Lead</span>
                </div>
              </div>

              {/* Live Preview of Qualifying Lots */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#17191c] uppercase text-[10px] tracking-wider font-mono">
                    Currently Qualifying Materials (&ge; {emailThresholdDays} Days In Store):
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono font-bold text-[10px]">
                    {itemsTriggeringEmail.length} Lots
                  </span>
                </div>

                <div className="max-h-36 overflow-y-auto border border-[#ececec] rounded-[16px] p-2 space-y-1.5 bg-[#fafafb]">
                  {itemsTriggeringEmail.map((it, idx) => (
                    <div key={idx} className="p-2 bg-white rounded-[10px] border border-[#ececec] flex items-center justify-between">
                      <div>
                        <span className="font-mono font-bold text-[#c09748]">{it.partCode}</span>
                        <span className="text-[#777b86] ml-2">({it.customer})</span>
                        <div className="text-[10px] text-[#777b86]">{it.partDesc}</div>
                      </div>
                      <div className="text-right font-mono">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                          {it.daysInStore} Days in Store
                        </span>
                        <div className="text-[10px] text-[#8a6521] font-semibold mt-0.5">
                          Bal: {it.balanceAvailable} {it.uom}
                        </div>
                      </div>
                    </div>
                  ))}
                  {itemsTriggeringEmail.length === 0 && (
                    <div className="p-4 text-center text-[#777b86]">
                      Koi bhi material {emailThresholdDays} din se zyada store me nahi pada hai. All fresh!
                    </div>
                  )}
                </div>
              </div>

              {/* Email Trigger History Log */}
              <div className="space-y-1.5">
                <span className="font-bold text-[#17191c] uppercase text-[10px] tracking-wider font-mono">
                  Recent Email Dispatch Logs:
                </span>
                <div className="border border-[#ececec] rounded-[14px] overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#fafafb] text-[#777b86] border-b border-[#ececec]">
                      <tr>
                        <th className="p-2">Log ID</th>
                        <th className="p-2">Dispatched Time</th>
                        <th className="p-2">Items Flagged</th>
                        <th className="p-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec]">
                      {sentAlertHistory.map((h, i) => (
                        <tr key={i}>
                          <td className="p-2 font-mono font-bold text-[#c09748]">{h.id}</td>
                          <td className="p-2 font-mono text-[#777b86]">{h.timestamp}</td>
                          <td className="p-2 truncate max-w-xs">{h.partCodes}</td>
                          <td className="p-2 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                              ✓ Delivered
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <span className="text-[11px] text-[#777b86]">
                Rule: Auto-sends alert when Days In Company &ge; {emailThresholdDays}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmailConfigModal(false)}
                  className="px-4 py-2 rounded-full border border-[#ececec] bg-white text-[#17191c] text-xs font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSendEmailAlertNow();
                    setShowEmailConfigModal(false);
                  }}
                  className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition active:scale-95"
                >
                  <Send className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Send Immediate Test Alert</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 1: MATERIAL ISSUE SLIP (MIN - ISSUE TO SHOP FLOOR)               */}
      {/* ====================================================================== */}
      {showIssueModal && selectedItemForIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-[24px] border border-[#ececec] shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#17191c] flex items-center justify-center text-[#c09748]">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-[#17191c]">
                    Issue Material to Shop Floor (MIN Slip)
                  </h3>
                  <p className="text-[11px] text-[#777b86]">
                    Generate official Material Issue Note for production line
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="w-8 h-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleConfirmIssue} className="p-5 space-y-4 text-xs">
              {/* Part Details Box */}
              <div className="p-3 bg-[#faf7ed] border border-[#f4e5be] rounded-[16px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#8a6521] uppercase text-[10px] tracking-wider font-mono">
                    Part & Lot Overview
                  </span>
                  <span className="font-mono font-bold text-[#8a6521]">
                    GRN: {selectedItemForIssue.grnNo}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#17191c]">{selectedItemForIssue.customer}</div>
                <div className="font-mono font-bold text-[#c09748]">{selectedItemForIssue.partCode} - {selectedItemForIssue.partDesc}</div>
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#f4e5be]/70 text-[#8a6521]">
                  <span>Available Store Balance:</span>
                  <span className="font-bold font-mono text-sm">{selectedItemForIssue.balanceAvailable} {selectedItemForIssue.uom}</span>
                </div>
              </div>

              {/* Quantity Input */}
              <div className="space-y-1">
                <label className="font-bold text-[#17191c] flex items-center justify-between">
                  <span>Issue Quantity ({selectedItemForIssue.uom}) *</span>
                  <button
                    type="button"
                    onClick={() => setIssueQtyInput(selectedItemForIssue.balanceAvailable)}
                    className="text-[10px] text-[#c09748] hover:underline font-semibold cursor-pointer"
                  >
                    Issue All ({selectedItemForIssue.balanceAvailable})
                  </button>
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedItemForIssue.balanceAvailable}
                  value={issueQtyInput}
                  onChange={e => setIssueQtyInput(Number(e.target.value))}
                  required
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-white border border-[#ececec] text-sm font-mono font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                />
              </div>

              {/* Job Card Selection */}
              <div className="space-y-1">
                <label className="font-bold text-[#17191c] block">
                  Target Job Card / Work Order
                </label>
                <select
                  value={issueTargetJobCard}
                  onChange={e => setIssueTargetJobCard(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-white border border-[#ececec] text-xs font-mono focus:outline-none focus:border-[#c09748]"
                >
                  {jobCards.map(jc => (
                    <option key={jc.jobCardId} value={jc.jobCardId}>
                      {jc.jobCardId} - {jc.partCode || 'Part'} (Target: {jc.targetQty || 0} pcs)
                    </option>
                  ))}
                  <option value="GENERAL_PRODUCTION">Line Setup / General Batch</option>
                </select>
              </div>

              {/* Issued To Person */}
              <div className="space-y-1">
                <label className="font-bold text-[#17191c] block">
                  Issued To (Floor Incharge / Painter / Supervisor)
                </label>
                <input
                  type="text"
                  value={issuedToPerson}
                  onChange={e => setIssuedToPerson(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 rounded-[14px] bg-white border border-[#ececec] text-xs focus:outline-none focus:border-[#c09748]"
                  placeholder="e.g. Ramesh Kumar (Line 1 Supervisor)"
                />
              </div>

              {/* Remarks */}
              <div className="space-y-1">
                <label className="font-bold text-[#17191c] block">
                  Issue Remarks / Process Notes
                </label>
                <input
                  type="text"
                  value={issueRemarks}
                  onChange={e => setIssueRemarks(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-[14px] bg-white border border-[#ececec] text-xs focus:outline-none focus:border-[#c09748]"
                  placeholder="e.g. Issued for Primer & Basecoat Application"
                />
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#ececec]">
                <button
                  type="button"
                  onClick={() => setShowIssueModal(false)}
                  className="px-4 py-2 rounded-full border border-[#ececec] text-[#777b86] font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer transition active:scale-95"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Confirm Issue & Generate MIN</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PENDING IQC LOT VIEW DETAILS MODAL — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedPendingJobForView && (() => {
        const rawItems = selectedPendingJobForView.items || [];
        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR NO.', align: 'center', widthClass: 'w-14', mono: true, emphasis: 'muted' },
          { key: 'desc', label: 'MATERIAL DESCRIPTION', align: 'left' },
          { key: 'challan', label: 'CHALLAN QTY', align: 'center', widthClass: 'w-28', mono: true },
          { key: 'verified', label: 'IQC VERIFIED', align: 'center', widthClass: 'w-28', mono: true, emphasis: 'gold' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];

        const rows: RecordDetailTableRow[] =
          rawItems.length > 0
            ? rawItems.map((item: any, idx: number) => {
                const itQty = item.actualQty || item.quantity || selectedPendingJobForView.totalQty;
                const itChallan = item.challanQty || itQty;
                const itUnit = item.unit || selectedPendingJobForView.uom || 'Pcs';
                const itemName = item.materialName || selectedPendingJobForView.partDescription;
                const itemCode = (item.partCode || item.itemCode || '').trim();
                return {
                  id: item.id || String(idx + 1),
                  cells: {
                    sr: idx + 1,
                    desc: itemName,
                    challan: Number(itChallan).toLocaleString('en-IN'),
                    verified: Number(itQty).toLocaleString('en-IN'),
                    unit: itUnit
                  },
                  mobileTitle: itemName,
                  mobileSubcode: `${itemCode ? `${itemCode} • ` : ''}Challan: ${Number(itChallan).toLocaleString('en-IN')} ${itUnit}`,
                  mobileQty: `${Number(itQty).toLocaleString('en-IN')} ${itUnit}`,
                  mobileSubQty: 'IQC Verified'
                };
              })
            : [
                {
                  id: '1',
                  cells: {
                    sr: 1,
                    desc: selectedPendingJobForView.partDescription || 'Raw Substrate',
                    challan: Number(selectedPendingJobForView.totalQty || 0).toLocaleString('en-IN'),
                    verified: Number(selectedPendingJobForView.totalQty || 0).toLocaleString('en-IN'),
                    unit: selectedPendingJobForView.uom || 'Pcs'
                  },
                  mobileTitle: selectedPendingJobForView.partDescription || 'Raw Substrate',
                  mobileSubcode: `${selectedPendingJobForView.partCode ? `${selectedPendingJobForView.partCode} • ` : ''}Challan: ${Number(selectedPendingJobForView.totalQty || 0).toLocaleString('en-IN')} ${selectedPendingJobForView.uom || 'Pcs'}`,
                  mobileQty: `${Number(selectedPendingJobForView.totalQty || 0).toLocaleString('en-IN')} ${selectedPendingJobForView.uom || 'Pcs'}`,
                  mobileSubQty: 'IQC Verified'
                }
              ];

        const footerSummaryRows: RecordDetailFooterRow[] = [
          {
            label: 'Verified Total Quantity',
            qty: Number(selectedPendingJobForView.totalQty || 0).toLocaleString('en-IN'),
            unit: selectedPendingJobForView.uom || 'Pcs',
            highlighted: true
          }
        ];

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPendingJobForView(null)}
            title="IQC Cleared Lot Details"
            refNo={selectedPendingJobForView.reportNo}
            statusBadge={{ label: 'IQC Passed', tone: 'gold' }}
            heroSlots={[
              { label: 'Inward Ref', value: selectedPendingJobForView.inwardSrNo, mono: true },
              { label: 'Challan No.', value: selectedPendingJobForView.invoiceChallanNo, mono: true },
              { label: 'Challan Date', value: formatDateDDMMYYYY(selectedPendingJobForView.invoiceChallanDate), mono: true },
              { label: 'Received Date', value: formatDateDDMMYYYY(selectedPendingJobForView.receivedDate), mono: true }
            ]}
            metadataFields={[
              {
                label: selectedPendingJobForView.iqcRecord?.materialCategory === 'Internal Company' ? 'Vendor Name' : 'Customer Name',
                value: selectedPendingJobForView.vendorCustomer
              },
              { label: 'Vehicle No.', value: selectedPendingJobForView.vehicleNo || '-', mono: true },
              { label: '20% AQL Sample', value: `${selectedPendingJobForView.aqlSampleChecked || 50} Sampled • ${selectedPendingJobForView.aqlRejectQty || 0} Defect`, mono: true },
              {
                label: 'Lot Scope',
                value: rows.length > 1 ? `${rows.length} Line Items` : (selectedPendingJobForView.partDescription || 'Raw Substrate')
              }
            ]}
            tableTitle={`Physical Verification (${rows.length} Item${rows.length === 1 ? '' : 's'})`}
            columns={columns}
            rows={rows}
            footerSummaryRows={footerSummaryRows}
            signoffs={[
              { label: 'IQC Inspector', value: selectedPendingJobForView.preparedBy },
              { label: 'Production Approval', value: selectedPendingJobForView.verifiedBy }
            ]}
            actions={[
              ...(isStoreIncharge
                ? [
                    {
                      label: 'Accept & Create GRN',
                      icon: <Plus className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        const job = selectedPendingJobForView;
                        setSelectedPendingJobForView(null);
                        handleOpenGrnForPending(job);
                      }
                    }
                  ]
                : []),
              ...(selectedPendingJobForView.iqcRecord
                ? [
                    {
                      label: 'IQC PDF',
                      icon: <Download className="w-3.5 h-3.5" />,
                      variant: 'primary' as const,
                      onClick: () => downloadStandardIQCPdf(selectedPendingJobForView.iqcRecord)
                    }
                  ]
                : []),
              ...(currentUser.role === 'SUPER_ADMIN' && selectedPendingJobForView.reportNo
                ? [
                    {
                      label: 'Delete IQC Lot',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'IQC',
                          key: selectedPendingJobForView.reportNo,
                          entityLabel: 'IQC Cleared Lot',
                          title: `Delete IQC Report ${selectedPendingJobForView.reportNo}`,
                          cascadeItems: ['IQC Report', 'Resets Gate Inward to Pending IQC'],
                          onAfterDelete: () => setSelectedPendingJobForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {/* FG DISPATCH LOT VIEW DETAILS MODAL — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedFgSlipForView && (() => {
        const slip = selectedFgSlipForView;
        const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
        const dispQty = slip.dispatchedQty || 0;
        const fgBal = Math.max(0, okQty - dispQty);
        const linkedRel = qualityReleases.find(
          r =>
            (slip.oqcReleaseId && r.releaseId === slip.oqcReleaseId) ||
            (slip.jobCardNo && r.jobCardNo === slip.jobCardNo) ||
            r.woNo === slip.woNo
        );
        const pdiCleared = linkedRel?.pdiStatus === 'Cleared for Invoicing';
        const linkedInv = billingInvoices.find(
          inv => (slip.woNo && inv.woNo === slip.woNo) || (slip.jobCardNo && inv.woNo === slip.jobCardNo)
        );

        const statusBadge =
          fgBal > 0
            ? { label: dispQty > 0 ? 'Partial FG' : 'In FG Store', tone: 'gold' as const }
            : slip.gateOutwardPassNo
              ? { label: 'Gate Cleared', tone: 'gold' as const }
              : { label: 'Dispatched', tone: 'neutral' as const };

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
          { key: 'model', label: 'MODEL / PART NAME', align: 'left' },
          { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-28', mono: true },
          { key: 'boxes', label: 'BOX NO.', align: 'left', widthClass: 'w-28', mono: true },
          { key: 'packed', label: 'PACKED OK', align: 'right', widthClass: 'w-24', mono: true },
          { key: 'dispatched', label: 'DISPATCHED', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' },
          { key: 'balance', label: 'FG BALANCE', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' }
        ];

        const rows: RecordDetailTableRow[] = [
          {
            id: slip.slipNo,
            cells: {
              sr: 1,
              model: slip.model || slip.partDescription || slip.partCode,
              code: slip.partCode || '-',
              boxes: slip.boxNo || '-',
              packed: okQty.toLocaleString('en-IN'),
              dispatched: dispQty.toLocaleString('en-IN'),
              balance: fgBal.toLocaleString('en-IN')
            },
            mobileTitle: slip.model || slip.partDescription || slip.partCode,
            mobileSubcode: `${slip.partCode || '-'} • Box: ${slip.boxNo || '-'} • Packed: ${okQty.toLocaleString('en-IN')} Pcs`,
            mobileQty: `${fgBal.toLocaleString('en-IN')} Pcs FG`
          }
        ];

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedFgSlipForView(null)}
            title="FG Dispatch Lot Details"
            refNo={slip.slipNo}
            statusBadge={statusBadge}
            heroSlots={[
              { label: 'Job Card / WO', value: slip.jobCardNo || slip.woNo || '-', mono: true, tone: 'gold' },
              { label: 'Packing Date', value: formatDateDDMMYYYY(slip.date), mono: true },
              { label: 'PDI Status', value: pdiCleared ? 'Cleared' : 'Awaiting PDI', tone: pdiCleared ? 'gold' : 'amber' },
              { label: 'Gate Out Pass', value: slip.gateOutwardPassNo || (dispQty > 0 ? 'Pending Gate' : 'In FG Store'), mono: Boolean(slip.gateOutwardPassNo) }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: slip.customer },
              { label: 'Total Boxes', value: slip.totalBoxes ? `${slip.totalBoxes} Boxes` : '-' },
              { label: 'Tally / Invoice', value: linkedInv ? linkedInv.invoiceNo : dispQty > 0 ? 'Billing Ready' : 'Not Billed', mono: Boolean(linkedInv) }
            ]}
            tableTitle="Packed FG Lot Breakdown (1)"
            tableTotalLabel={`Packed: ${okQty.toLocaleString('en-IN')} Pcs`}
            columns={columns}
            rows={rows}
            footerSummaryRows={[
              {
                label: 'Available FG Balance',
                qty: fgBal.toLocaleString('en-IN'),
                unit: 'Pcs',
                highlighted: true
              }
            ]}
            signoffs={[
              { label: 'Packed By', value: slip.packedBy || 'Packing Desk' },
              { label: 'OQC Verification', value: slip.qcVerified ? 'Approved' : 'Pending QC' }
            ]}
            remarks={
              fgBal > 0 && !pdiCleared
                ? 'QA -> PDI clearance (Cleared for Invoicing) complete hone ke baad hi Stores se Dispatch FG aur Security Gate Outward unlock honge.'
                : undefined
            }
            remarksLabel="PDI Gate Lock"
            actions={[
              ...(fgBal > 0 && isStoreIncharge
                ? [
                    {
                      label: pdiCleared ? 'Dispatch FG' : 'Awaiting PDI Clearance',
                      icon: pdiCleared ? <Truck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      disabled: !pdiCleared,
                      title: pdiCleared
                        ? 'Dispatch FG stock to Billing & Security Gate Outward'
                        : 'QA -> PDI clear hone ke baad hi Dispatch FG unlock hoga',
                      onClick: () => {
                        if (!pdiCleared) return;
                        const res = dispatchFgStockFromPacking(slip.slipNo, fgBal);
                        if (!res.success) {
                          setEmailSentToast(res.error || 'PDI clearance zaroori hai.');
                          setTimeout(() => setEmailSentToast(null), 5000);
                          return;
                        }
                        setLastDispatchedSlipNo(slip.slipNo);
                        setSelectedFgSlipForView(null);
                        setEmailSentToast(`✓ ${fgBal} Pcs FG Dispatched (${slip.model}). Queued for Security Outward & Tally Billing Slip ready!`);
                        setTimeout(() => setEmailSentToast(null), 5000);
                      }
                    }
                  ]
                : []),
              ...(dispQty > 0
                ? [
                    {
                      label: 'Billing Info PDF',
                      icon: <FileText className="w-3.5 h-3.5" />,
                      variant: fgBal === 0 ? ('gold' as const) : ('primary' as const),
                      onClick: () => triggerBillingInfoSlipDownload([slip])
                    }
                  ]
                : []),
              ...(linkedRel
                ? [
                    {
                      label: 'OQC PDF',
                      icon: <Download className="w-3.5 h-3.5" />,
                      variant: 'primary' as const,
                      onClick: () => downloadStandardOqcPdf(linkedRel)
                    }
                  ]
                : []),
              ...(linkedRel && pdiCleared
                ? [
                    {
                      label: 'PDI PDF',
                      icon: <Printer className="w-3.5 h-3.5" />,
                      variant: 'primary' as const,
                      onClick: () => downloadStandardPdiPdf(linkedRel)
                    }
                  ]
                : []),
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete FG Slip',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'PACKING_SLIP',
                          key: slip.slipNo,
                          entityLabel: 'FG Packing Slip',
                          title: `Delete FG Slip ${slip.slipNo}`,
                          cascadeItems: ['Packing Slip', 'Linked Billing Invoice & Outwards'],
                          onAfterDelete: () => setSelectedFgSlipForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}
      {/* OFFICIAL GRN DOCUMENT VIEW DETAILS MODAL — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedGrnForView && (() => {
        const grn = selectedGrnForView;
        const defaultQty = Number(grn.actualReceivedQty ?? grn.totalQty ?? 0);
        const defaultInvoiced = Number(grn.invoicedQty ?? defaultQty);
        const rawItems: GRNLineItem[] =
          grn.items && grn.items.length > 0
            ? grn.items
            : [
                {
                  id: '1',
                  partCode: grn.partCode || 'SUBSTRATE',
                  partDescription: grn.description || 'Material Consignment',
                  invoicedQty: defaultInvoiced,
                  actualReceivedQty: defaultQty,
                  shortExcessQty: defaultQty - defaultInvoiced,
                  okByIqcQty: defaultQty,
                  rejectionQty: 0,
                  remark: 'IQC Passed',
                  uom: grn.uom || 'Pcs'
                }
              ];

        const totalActual = rawItems.reduce((acc, it) => acc + Number(it.actualReceivedQty ?? 0), 0);
        const totalOk = rawItems.reduce(
          (acc, it) => acc + Number(it.okByIqcQty !== undefined ? it.okByIqcQty : it.actualReceivedQty ?? 0),
          0
        );
        const totalRej = rawItems.reduce((acc, it) => acc + Number(it.rejectionQty ?? 0), 0);
        const primaryUnit = rawItems[0]?.uom || grn.uom || 'Pcs';

        const statusBadge =
          grn.iqcStatus === 'Rejected'
            ? { label: 'IQC Rejected', tone: 'rose' as const }
            : grn.iqcStatus === 'Hold'
              ? { label: 'IQC On Hold', tone: 'amber' as const }
              : grn.iqcStatus === 'Part Accepted'
                ? { label: 'Part Accepted', tone: 'amber' as const }
                : { label: 'Store Received', tone: 'gold' as const };

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
          { key: 'desc', label: 'MATERIAL / PART DESCRIPTION', align: 'left' },
          { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-28', mono: true },
          { key: 'invoiced', label: 'INVOICED', align: 'right', widthClass: 'w-24', mono: true },
          { key: 'received', label: 'RECEIVED OK', align: 'right', widthClass: 'w-28', mono: true, emphasis: 'gold' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];

        const rows: RecordDetailTableRow[] = rawItems.map((it, idx) => {
          const inv = Number(it.invoicedQty ?? 0);
          const act = Number(it.actualReceivedQty ?? 0);
          const ok = it.okByIqcQty !== undefined ? Number(it.okByIqcQty) : act;
          const rej = Number(it.rejectionQty ?? 0);
          const diff = it.shortExcessQty !== undefined ? Number(it.shortExcessQty) : act - inv;
          const unit = it.uom || grn.uom || 'Pcs';
          const code = (it.partCode || '').trim();
          const subParts = [
            code || 'Substrate',
            it.supplierBatchNo || '',
            `Invoiced: ${inv.toLocaleString('en-IN')}`,
            diff !== 0 ? `Var: ${diff > 0 ? `+${diff}` : diff}` : ''
          ].filter(Boolean);

          return {
            id: it.id || String(idx + 1),
            cells: {
              sr: idx + 1,
              desc: it.partDescription || grn.description || '-',
              code: code || '-',
              invoiced: inv.toLocaleString('en-IN'),
              received: act.toLocaleString('en-IN'),
              unit
            },
            mobileTitle: it.partDescription || grn.description || 'Material Item',
            mobileSubcode: subParts.join(' • '),
            mobileQty: `${act.toLocaleString('en-IN')} ${unit}`,
            mobileSubQty:
              rej > 0
                ? `OK: ${ok.toLocaleString('en-IN')} • Rej: ${rej.toLocaleString('en-IN')}`
                : `IQC OK: ${ok.toLocaleString('en-IN')} ${unit}`
          };
        });

        const footerSummaryRows: RecordDetailFooterRow[] = [
          {
            label: 'Total Store Intake',
            qty: totalActual.toLocaleString('en-IN'),
            unit: primaryUnit,
            highlighted: true
          }
        ];

        const vehicleInfo =
          grn.transporter && grn.transporter !== 'Direct'
            ? `${grn.vehicleNo || '-'} • ${grn.transporter}`
            : grn.vehicleNo || 'Direct Gate Delivery';

        const linkedIqc = grn.sourceIqcReportNo
          ? iqcRecords.find(r => r.reportNo === grn.sourceIqcReportNo)
          : undefined;

        const badges = [
          ...(grn.monthlyLotNo ? [{ label: `Lot ${grn.monthlyLotNo}`, tone: 'gold' as const }] : []),
          ...(grn.totalBoxes ? [{ label: `${grn.totalBoxes} Boxes`, tone: 'neutral' as const }] : []),
          { label: `${grn.plant || activePlant} Unit`, tone: 'neutral' as const },
          ...(totalRej > 0 ? [{ label: `${totalRej} Rej`, tone: 'rose' as const }] : [])
        ];

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedGrnForView(null)}
            title="Goods Received Note (GRN)"
            refNo={grn.grnNo}
            statusBadge={statusBadge}
            badges={badges}
            heroSlots={[
              { label: 'GRN Date', value: formatDateDDMMYYYY(grn.date), mono: true },
              { label: 'Challan / DC No.', value: grn.invoiceChallanNo || '-', mono: true, tone: 'gold' },
              { label: 'Challan Date', value: formatDateDDMMYYYY(grn.invoiceDate || grn.date), mono: true },
              { label: 'Inward Date', value: formatDateDDMMYYYY(grn.receivedDate || grn.date), mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              {
                label: linkedIqc?.materialCategory === 'Internal Company' ? 'Vendor Name' : 'Customer Name',
                value: grn.supplierCustomer || '-'
              },
              { label: 'Vehicle / Transport', value: vehicleInfo, mono: true },
              { label: 'IQC Inspection Ref', value: grn.sourceIqcReportNo || `OK: ${totalOk.toLocaleString('en-IN')} ${primaryUnit}`, mono: true }
            ]}
            tableTitle={`Material Intake Breakdown (${rows.length})`}
            tableTotalLabel={`${rows.length} Item${rows.length === 1 ? '' : 's'}`}
            columns={columns}
            rows={rows}
            footerSummaryRows={footerSummaryRows}
            signoffs={[
              { label: 'Store Incharge (Receiver)', value: resolveSignerName(grn.storeIncharge, currentUser?.name) },
              { label: 'Quality Approved (IQC)', value: resolveSignerName(grn.qualityApprovedBy, resolveSignerName(grn.storeIncharge, currentUser?.name)) },
              ...(grn.approvedBy && resolveSignerName(grn.approvedBy, '', '') ? [{ label: 'Approved By', value: resolveSignerName(grn.approvedBy) }] : [])
            ]}
            remarks={grn.remarks}
            actions={[
              {
                label: 'Download GRN PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => downloadStandardGRNPdf(grn)
              },
              ...(linkedIqc
                ? [
                    {
                      label: 'IQC PDF',
                      icon: <FileText className="w-3.5 h-3.5" />,
                      variant: 'primary' as const,
                      onClick: () => downloadStandardIQCPdf(linkedIqc)
                    }
                  ]
                : []),
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete GRN',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'GRN',
                          key: grn.grnNo,
                          entityLabel: 'Official GRN',
                          title: `Delete GRN ${grn.grnNo}`,
                          cascadeItems: [
                            'Stock Batches',
                            'Plant Head Priorities & Job Cards',
                            'MRNs, QA Gates, Packing, Billing & Outwards',
                            'Resets Gate Inward to Pending GRN'
                          ],
                          onAfterDelete: () => setSelectedGrnForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}
    </div>
  );
};
