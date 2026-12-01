import React, { useState, useEffect, useMemo } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { GoodsReceiptNote, RequisitionLineItem, groupPainterDemandsByPainter } from '../types/portalTypes';
import { 
  Plus, 
  Clock, 
  CheckCircle2, 
  Package, 
  Droplets, 
  Boxes, 
  ShieldCheck, 
  Download, 
  Search, 
  Eye, 
  Printer, 
  Layers, 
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
  CornerDownLeft,
  ShieldAlert,
  Sparkles,
  CheckSquare,
  User,
  MapPin,
  RotateCcw,
  Trash2,
  Truck
} from 'lucide-react';
import { CreateGRNModal } from '../components/CreateGRNModal';
import { downloadStandardIQCPdf, downloadStandardGRNPdf, formatDateDDMMYYYY, downloadStandardMINPdf, downloadStandardOqcPdf, downloadStandardPdiPdf, downloadStandardBillingInfoSlipPdf } from '../utils/pdfStandardHeader';
import { OfficialGRNDocument } from '../components/OfficialGRNDocument';
import { BatchLedger, buildStockLedgerGroups, matchesStockLedgerGroup } from '../components/BatchLedger';
import { IssueWizardModal } from '../components/IssueWizardModal';
import { BalanceReturnModal } from '../components/BalanceReturnModal';
import { matchesPlant } from '../utils/portalAuth';
import { FifoCompliancePanel } from '../components/FifoCompliancePanel';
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
    issueMaterialRequisition,
    stockBatches,
    fifoOverrideLogs,
    balanceReturnSlips,
    acceptBalanceReturnSlip,
    supervisorSignOffBalanceReturn,
    plantShiftConfig,
    executePlantClosingReconciliation,
    currentUser,
    activeSubTab,
    setActiveSubTab,
    packingSlips,
    qualityReleases,
    billingInvoices,
    dispatchFgStockFromPacking
  } = usePortalStore();
  const [showGRNModal, setShowGRNModal] = useState<boolean>(false);
  const [selectedPendingJobForGrn, setSelectedPendingJobForGrn] = useState<any | null>(null);
  const [selectedGrnForView, setSelectedGrnForView] = useState<GoodsReceiptNote | null>(null);
  const [selectedPendingJobForView, setSelectedPendingJobForView] = useState<any | null>(null);

  // Dedicated Tabs for Store Role:
  // 1. TRACKER: Batch-wise Inventory Ledger (FEFO/FIFO sorted, days left, balance)
  // 2. REQUISITIONS: Production Floor Material Demands (MRN Requests awaiting Issue)
  // 3. ISSUED_SLIPS: Material Issue Slips (MIN) & Floor Dispatch History (with FIFO OK / Override badges & PDF)
  // 4. RETURNS: Production Balance Return Slips (Discrepancy reconciliation & restock)
  // 5. PENDING: IQC Passed Inwards awaiting Store acceptance
  // 6. GRN_REGISTER: Official GRN Documents (DOC NO: 00) & PDF Prints
  // 7. FIFO_COMPLIANCE: Plant FIFO/FEFO Audit, Override Logs & Deviation Tracking
  // 8. FG_DISPATCH: Packed FG Box Custody & Final Dispatch (Stores Incharge Control)
  const [activeTab, setActiveTab] = useState<'TRACKER' | 'REQUISITIONS' | 'ISSUED_SLIPS' | 'RETURNS' | 'FG_DISPATCH' | 'PENDING' | 'GRN_REGISTER' | 'FIFO_COMPLIANCE'>('TRACKER');

  // Role Permissions
  const isStoreIncharge = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'STORES' || currentUser.role === 'PLANT_HEAD' || currentUser.role === 'DIRECTOR';
  const canViewCompliance = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'PLANT_HEAD' || currentUser.role === 'DIRECTOR' || currentUser.role === 'STORES';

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

  // New Modals State
  const [showIssueWizard, setShowIssueWizard] = useState<boolean>(false);
  const [selectedMrnForWizard, setSelectedMrnForWizard] = useState<MaterialRequisitionNote | null>(null);
  const [selectedMrnForView, setSelectedMrnForView] = useState<MaterialRequisitionNote | null>(null);
  const [showReturnModal, setShowReturnModal] = useState<boolean>(false);
  const [selectedJobForReturn, setSelectedJobForReturn] = useState<string | undefined>(undefined);
  const [returnSubFilter, setReturnSubFilter] = useState<'ALL' | 'AUTO_CUTOFF' | 'PENDING' | 'ACCEPTED'>('ALL');

  // Synchronize when sidebar sub-item is clicked
  useEffect(() => {
    if (activeSubTab === 'TRACKER' || activeSubTab === 'REQUISITIONS' || activeSubTab === 'ISSUED_SLIPS' || activeSubTab === 'PENDING' || activeSubTab === 'GRN_REGISTER' || activeSubTab === 'RETURNS' || activeSubTab === 'FG_DISPATCH') {
      setActiveTab(activeSubTab);
    }
  }, [activeSubTab]);
  type StoresTabKey = 'TRACKER' | 'REQUISITIONS' | 'ISSUED_SLIPS' | 'RETURNS' | 'FG_DISPATCH' | 'PENDING' | 'GRN_REGISTER' | 'FIFO_COMPLIANCE';
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filtersByTab, setFiltersByTab] = useState<Record<StoresTabKey, ListFilterState>>({
    TRACKER: { ...DEFAULT_LIST_FILTERS },
    REQUISITIONS: { ...DEFAULT_LIST_FILTERS },
    ISSUED_SLIPS: { ...DEFAULT_LIST_FILTERS },
    RETURNS: { ...DEFAULT_LIST_FILTERS },
    FG_DISPATCH: { ...DEFAULT_LIST_FILTERS },
    PENDING: { ...DEFAULT_LIST_FILTERS },
    GRN_REGISTER: { ...DEFAULT_LIST_FILTERS },
    FIFO_COMPLIANCE: { ...DEFAULT_LIST_FILTERS }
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
  const [issuedToPerson, setIssuedToPerson] = useState<string>('Ramesh Kumar (Line 1 Supervisor)');
  const [issueRemarks, setIssueRemarks] = useState<string>('Issued for Coating Production');
  const [selectedIssueSlipForPrint, setSelectedIssueSlipForPrint] = useState<any | null>(null);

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
          preparedBy: rec.preparedBy || rec.inspector || 'Manoj Tiwari (IQC Inspector)',
          verifiedBy: rec.verifiedBy || 'Sanjay Rawat (Production Manager)',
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

        const hasGrn = (inw.grnNo && grnList.some(g => g.grnNo === inw.grnNo)) ||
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
          preparedBy: 'Manoj Tiwari (IQC Inspector)',
          verifiedBy: 'Sanjay Rawat (Production Manager)',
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

  const plantBalanceReturnSlips = useMemo(() => {
    return balanceReturnSlips.filter(s => matchesPlant(s.plant, activePlant));
  }, [balanceReturnSlips, activePlant]);

  const plantMaterialRequisitions = useMemo(() => {
    return materialRequisitions.filter(r => matchesPlant(r.plant, activePlant));
  }, [materialRequisitions, activePlant]);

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

  const handleDownloadMinPdf = (slip: (typeof allIssuedSlips)[number]) => {
    const mrnForPdf: MaterialRequisitionNote = slip.rawMrn || {
      mrnNo: `MRN-${slip.slipNo.replace('MIN-', '')}`,
      jobCardNo: slip.jobCardId,
      date: slip.date,
      plant: activePlant,
      customer: slip.customer,
      partCode: slip.partCode,
      partDescription: slip.partDescription || slip.partCode,
      requestedQty: slip.qty,
      issuedQty: slip.qty,
      uom: slip.uom,
      status: 'Dispatched by Store',
      urgency: 'Normal',
      requestedBy: slip.issuedTo,
      issuedSlipNo: slip.slipNo,
      sourceGrnNo: slip.grnNo,
      fifoStatus: slip.hasOverride ? 'FIFO Override' : 'FIFO Compliant',
      issuedBatchLines: slip.batchLines || [],
      issuedMaterials: slip.materials || []
    };
    downloadStandardMINPdf(mrnForPdf);
  };

  // Unified List of Issued MIN Slips (Dispatched MRNs + Legacy Slips — unfiltered base for stable tab counts)
  const allIssuedSlips = useMemo(() => {
    // 1. From plantMaterialRequisitions that are dispatched or partially issued
    const mrnIssued = plantMaterialRequisitions
      .filter(r => r.issuedSlipNo || r.status === 'Dispatched by Store' || r.status === 'Partially Issued')
      .map(r => {
        const slipNo = r.issuedSlipNo || `MIN-2026-${r.mrnNo.replace('MRN-', '')}`;
        const hasOverride = r.fifoStatus === 'FIFO Override' || fifoOverrideLogs.some(l => l.minNo === slipNo || l.mrnNo === r.mrnNo);
        
        const resolvedBatchLines = (r.batchLines && r.batchLines.length > 0)
          ? r.batchLines
          : (r.issuedBatchLines || []);

        const resolvedIssuedTo =
          (r.painterDemands && r.painterDemands.length > 0)
            ? r.painterDemands.map(pd => pd.painterName.split('(')[0].trim()).join(', ')
            : (r.issuedTo || r.requestedBy || 'Line Supervisor');

        return {
          slipNo,
          date: r.storeIssuedTimestamp || r.issuedDate || `${r.date} ${r.time}`,
          filterDate: r.issuedDate || r.date,
          grnNo: r.sourceGrnNo || r.issuedMaterials?.[0]?.grnNo || 'Direct Store Issue',
          partCode: r.partCode,
          partDescription: r.partDescription,
          customer: r.customer,
          qty: r.issuedQty || r.requestedQty,
          uom: r.uom,
          issuedTo: resolvedIssuedTo,
          jobCardId: r.jobCardNo,
          remarks: r.storeRemarks || r.issueRemarks || r.productionRemarks || 'Issued for coating line',
          batchLines: resolvedBatchLines,
          requisitionLines: r.requisitionLines || [],
          materials: r.issuedMaterials || [],
          hasOverride,
          overrideReasonCode: r.overrideReasonCode,
          overrideRemark: r.overrideRemark,
          rawMrn: r
        };
      });

    // 2. Custom issued records
    const legacyIssued = customIssuedRecords
      .filter(c => !mrnIssued.some(m => m.slipNo === c.slipNo))
      .map(c => {
        const hasOverride = fifoOverrideLogs.some(l => l.minNo === c.slipNo);
        return {
          ...c,
          filterDate: c.date,
          partDescription: c.partCode,
          batchLines: [],
          requisitionLines: [],
          materials: [],
          hasOverride,
          overrideReasonCode: undefined,
          overrideRemark: undefined,
          rawMrn: null
        };
      });

    return [...mrnIssued, ...legacyIssued];
  }, [plantMaterialRequisitions, customIssuedRecords, fifoOverrideLogs]);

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

  const matchesRequisitionFilters = (r: MaterialRequisitionNote, f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (r.customer || '').trim() !== f.party) return false;
    if (!matchesDateRange(r.date, f.fromDate, f.toDate)) return false;
    if (f.status !== 'ALL' && r.status !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      r.mrnNo.toLowerCase().includes(q) ||
      r.jobCardNo.toLowerCase().includes(q) ||
      r.customer.toLowerCase().includes(q) ||
      (r.partCode || '').toLowerCase().includes(q) ||
      (r.partDescription || '').toLowerCase().includes(q)
    );
  };

  const matchesIssuedSlipFilters = (s: (typeof allIssuedSlips)[number], f: ListFilterState, rawQ: string) => {
    if (f.party !== 'ALL' && (s.customer || '').trim() !== f.party) return false;
    if (!matchesDateRange(s.filterDate, f.fromDate, f.toDate)) return false;
    if (f.status === 'FIFO_OK' && s.hasOverride) return false;
    if (f.status === 'FIFO_OVERRIDE' && !s.hasOverride) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      s.slipNo.toLowerCase().includes(q) ||
      s.customer.toLowerCase().includes(q) ||
      (s.partCode || '').toLowerCase().includes(q) ||
      s.jobCardId.toLowerCase().includes(q) ||
      s.grnNo.toLowerCase().includes(q)
    );
  };

  const matchesReturnFilters = (slip: (typeof plantBalanceReturnSlips)[number], f: ListFilterState, rawQ: string) => {
    const linkedJc = jobCards.find(j => j.jobCardId === slip.jobCardNo);
    const partyName = (linkedJc?.customer || slip.returnedBy || '').trim();
    if (f.party !== 'ALL' && partyName !== f.party) return false;
    if (!matchesDateRange(slip.date, f.fromDate, f.toDate)) return false;
    const isAuto = Boolean(slip.isAutoGenerated || slip.generationType === 'PLANT_CLOSING_AUTO');
    if (f.category === 'AUTO_CUTOFF' && !isAuto) return false;
    if (f.category === 'MANUAL' && isAuto) return false;
    if (f.status === 'PENDING' && slip.status !== 'Pending Store Verification') return false;
    if (f.status === 'ACCEPTED' && slip.status !== 'Accepted' && slip.status !== 'Closed with Supervisor Sign-off') return false;
    if (f.status === 'DISCREPANT' && slip.status !== 'Discrepancy Flagged') return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      slip.rtnNo.toLowerCase().includes(q) ||
      slip.jobCardNo.toLowerCase().includes(q) ||
      (slip.minNo || '').toLowerCase().includes(q) ||
      partyName.toLowerCase().includes(q) ||
      slip.lines.some(l => l.itemName.toLowerCase().includes(q))
    );
  };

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

  const filteredPending = useMemo(
    () => pendingJobs.filter(j => matchesPendingFilters(j, filtersByTab.PENDING, searchQuery)),
    [pendingJobs, filtersByTab.PENDING, searchQuery]
  );

  const filteredGrnList = useMemo(
    () => plantGrnList.filter(g => matchesGrnFilters(g, filtersByTab.GRN_REGISTER, searchQuery)),
    [plantGrnList, filtersByTab.GRN_REGISTER, searchQuery]
  );

  const filteredRequisitions = useMemo(
    () => plantMaterialRequisitions.filter(r => matchesRequisitionFilters(r, filtersByTab.REQUISITIONS, searchQuery)),
    [plantMaterialRequisitions, filtersByTab.REQUISITIONS, searchQuery]
  );

  const filteredIssuedSlips = useMemo(
    () => allIssuedSlips.filter(s => matchesIssuedSlipFilters(s, filtersByTab.ISSUED_SLIPS, searchQuery)),
    [allIssuedSlips, filtersByTab.ISSUED_SLIPS, searchQuery]
  );

  const filteredReturnSlips = useMemo(
    () => plantBalanceReturnSlips.filter(s => matchesReturnFilters(s, filtersByTab.RETURNS, searchQuery)),
    [plantBalanceReturnSlips, filtersByTab.RETURNS, searchQuery, jobCards]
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

  const filteredStockGroups = useMemo(
    () => stockLedgerData.groups.filter(g => matchesStockLedgerGroup(g, filtersByTab.TRACKER, searchQuery)),
    [stockLedgerData.groups, filtersByTab.TRACKER, searchQuery]
  );

  const filteredFgSlips = useMemo(
    () => plantFgSlips.filter(s => matchesFgFilters(s, filtersByTab.FG_DISPATCH, searchQuery)),
    [plantFgSlips, filtersByTab.FG_DISPATCH, searchQuery]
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
    if (activeTab === 'TRACKER') return stockLedgerData.groups.filter(g => matchesStockLedgerGroup(g, draft, searchQuery)).length;
    if (activeTab === 'PENDING') return pendingJobs.filter(j => matchesPendingFilters(j, draft, searchQuery)).length;
    if (activeTab === 'GRN_REGISTER') return plantGrnList.filter(g => matchesGrnFilters(g, draft, searchQuery)).length;
    if (activeTab === 'REQUISITIONS') return plantMaterialRequisitions.filter(r => matchesRequisitionFilters(r, draft, searchQuery)).length;
    if (activeTab === 'ISSUED_SLIPS') return allIssuedSlips.filter(s => matchesIssuedSlipFilters(s, draft, searchQuery)).length;
    if (activeTab === 'RETURNS') return plantBalanceReturnSlips.filter(s => matchesReturnFilters(s, draft, searchQuery)).length;
    if (activeTab === 'FG_DISPATCH') return plantFgSlips.filter(s => matchesFgFilters(s, draft, searchQuery)).length;
    return 0;
  };

  const tabFilterConfig = useMemo(() => {
    if (activeTab === 'TRACKER') {
      return {
        title: 'Filter Stock Ledger',
        partyOptions: stockLedgerData.partyOptions,
        partyLabel: 'Party / Customer',
        dateLabel: 'Inward Date Range',
        categoryLabel: 'Material Category',
        categoryOptions: [
          { value: 'PARTY_MATERIAL', label: 'Party Material (Substrates)' },
          { value: 'COMPANY_CONSUMABLE', label: 'Company Consumables' }
        ],
        statusLabel: 'Stock Status',
        statusOptions: [
          { value: 'AVAILABLE', label: 'Available Only (>0)' },
          { value: 'NEAR_EXPIRY', label: 'Near Expiry (<30d)' },
          { value: 'EXPIRED', label: 'Expired Batches' },
          { value: 'HOLD', label: 'QC Hold' },
          { value: 'EXHAUSTED', label: 'Exhausted (0 Bal)' }
        ]
      };
    }
    if (activeTab === 'PENDING') {
      return {
        title: 'Filter Pending IQC Lots',
        partyOptions: collectParties(pendingJobs.map(j => j.vendorCustomer)),
        partyLabel: 'Party / Supplier',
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
    if (activeTab === 'GRN_REGISTER') {
      return {
        title: 'Filter GRN Register',
        partyOptions: collectParties(plantGrnList.map(g => g.supplierCustomer)),
        partyLabel: 'Party / Supplier',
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
    if (activeTab === 'REQUISITIONS') {
      return {
        title: 'Filter Floor Demands (MRN)',
        partyOptions: collectParties(plantMaterialRequisitions.map(r => r.customer)),
        partyLabel: 'Customer / Party',
        dateLabel: 'Requisition Date Range',
        categoryLabel: 'Type',
        categoryOptions: [],
        statusLabel: 'Issue Status',
        statusOptions: [
          { value: 'Pending Store Issue', label: 'Pending Store Issue' },
          { value: 'Partially Issued', label: 'Partially Issued' },
          { value: 'Dispatched by Store', label: 'Dispatched' },
          { value: 'Received by Production', label: 'Received' }
        ]
      };
    }
    if (activeTab === 'ISSUED_SLIPS') {
      return {
        title: 'Filter Material Issue Slips',
        partyOptions: collectParties(allIssuedSlips.map(s => s.customer)),
        partyLabel: 'Customer / Party',
        dateLabel: 'Issue Date Range',
        categoryLabel: 'Type',
        categoryOptions: [],
        statusLabel: 'FIFO Compliance',
        statusOptions: [
          { value: 'FIFO_OK', label: 'FIFO OK' },
          { value: 'FIFO_OVERRIDE', label: 'FIFO Override' }
        ]
      };
    }
    if (activeTab === 'RETURNS') {
      return {
        title: 'Filter Return Slips (RTN)',
        partyOptions: collectParties(
          plantBalanceReturnSlips.map(s => jobCards.find(j => j.jobCardId === s.jobCardNo)?.customer || s.returnedBy)
        ),
        partyLabel: 'Customer / Returned By',
        dateLabel: 'Return Date Range',
        categoryLabel: 'Source',
        categoryOptions: [
          { value: 'AUTO_CUTOFF', label: 'Auto 20:45 Cutoff' },
          { value: 'MANUAL', label: 'Manual Return' }
        ],
        statusLabel: 'Store Verification',
        statusOptions: [
          { value: 'PENDING', label: 'Pending Verification' },
          { value: 'ACCEPTED', label: 'Restocked' },
          { value: 'DISCREPANT', label: 'Discrepancy' }
        ]
      };
    }
    return {
      title: 'Filter FG Store Lots',
      partyOptions: collectParties(plantFgSlips.map(s => s.customer)),
      partyLabel: 'Customer / Party',
      dateLabel: 'Packing Date Range',
      categoryLabel: 'Type',
      categoryOptions: [],
      statusLabel: 'Dispatch Status',
      statusOptions: [
        { value: 'IN_FG', label: 'In FG Store' },
        { value: 'DISPATCHED', label: 'Dispatched' }
      ]
    };
  }, [activeTab, stockLedgerData.partyOptions, pendingJobs, plantGrnList, plantMaterialRequisitions, allIssuedSlips, plantBalanceReturnSlips, plantFgSlips, jobCards]);

  // Handlers for Material Issue Slip (MIN) and Return to Store
  const handleOpenIssueModal = (item: any) => {
    setSelectedItemForIssue(item);
    setIssueQtyInput(Math.min(item.balanceAvailable, 100));
    setIssueTargetJobCard(jobCards[0]?.jobCardId || 'JC-2026-001');
    setIssuedToPerson('Ramesh Kumar (Line 1 Supervisor)');
    setIssueRemarks('Issued for Coating Line batch');
    setShowIssueModal(true);
  };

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
    setShowIssueModal(false);
    setSelectedIssueSlipForPrint(newRecord);
    setEmailSentToast(`✓ Material Issue Note ${nextSlipNumber} created! Issued ${issueQtyInput} ${selectedItemForIssue.uom} to ${issuedToPerson}.`);
    setTimeout(() => setEmailSentToast(null), 5000);
  };

  const showSearchAndFilters = activeTab !== 'FIFO_COMPLIANCE';

  const getTabTitleSummary = (): string => {
    if (activeTab === 'PENDING') {
      return filteredPending.length === pendingJobs.length
        ? `${pendingJobs.length} Pending IQC`
        : `${filteredPending.length} of ${pendingJobs.length} Pending IQC`;
    }
    if (activeTab === 'TRACKER') {
      return filteredStockGroups.length === stockLedgerData.groups.length
        ? `${stockLedgerData.groups.length} Stock Lots`
        : `${filteredStockGroups.length} of ${stockLedgerData.groups.length} Stock Lots`;
    }
    if (activeTab === 'REQUISITIONS') {
      return filteredRequisitions.length === plantMaterialRequisitions.length
        ? `${plantMaterialRequisitions.length} Floor Demands`
        : `${filteredRequisitions.length} of ${plantMaterialRequisitions.length} Floor Demands`;
    }
    if (activeTab === 'ISSUED_SLIPS') {
      return filteredIssuedSlips.length === allIssuedSlips.length
        ? `${allIssuedSlips.length} Issue Slips`
        : `${filteredIssuedSlips.length} of ${allIssuedSlips.length} Issue Slips`;
    }
    if (activeTab === 'GRN_REGISTER') {
      return filteredGrnList.length === plantGrnList.length
        ? `${plantGrnList.length} GRNs`
        : `${filteredGrnList.length} of ${plantGrnList.length} GRNs`;
    }
    if (activeTab === 'RETURNS') {
      return filteredReturnSlips.length === plantBalanceReturnSlips.length
        ? `${plantBalanceReturnSlips.length} Returns`
        : `${filteredReturnSlips.length} of ${plantBalanceReturnSlips.length} Returns`;
    }
    if (activeTab === 'FG_DISPATCH') {
      return filteredFgSlips.length === plantFgSlips.length
        ? `${plantFgSlips.length} FG Lots`
        : `${filteredFgSlips.length} of ${plantFgSlips.length} FG Lots`;
    }
    return 'FIFO Compliance';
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

      {/* Canvas Tabs Strip (All 8 Persistent Tabs — Uniform h-8 Pills, Zero Search Collision) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5">
        <button
          type="button"
          onClick={() => setActiveTab('PENDING')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'PENDING'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Clock className={`w-3.5 h-3.5 ${activeTab === 'PENDING' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Pending IQC</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'PENDING' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {pendingJobs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('TRACKER')}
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
            {stockLedgerData.groups.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('REQUISITIONS')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'REQUISITIONS'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <ArrowRightLeft className={`w-3.5 h-3.5 ${activeTab === 'REQUISITIONS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Floor Demands</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'REQUISITIONS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantMaterialRequisitions.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ISSUED_SLIPS')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'ISSUED_SLIPS'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Layers className={`w-3.5 h-3.5 ${activeTab === 'ISSUED_SLIPS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Issue Slips</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'ISSUED_SLIPS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {allIssuedSlips.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('GRN_REGISTER')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'GRN_REGISTER'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <FileText className={`w-3.5 h-3.5 ${activeTab === 'GRN_REGISTER' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>GRN Register</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'GRN_REGISTER' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantGrnList.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('RETURNS')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            activeTab === 'RETURNS'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <RotateCcw className={`w-3.5 h-3.5 ${activeTab === 'RETURNS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Returns</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeTab === 'RETURNS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {plantBalanceReturnSlips.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('FG_DISPATCH')}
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

        {canViewCompliance && (
          <button
            type="button"
            onClick={() => setActiveTab('FIFO_COMPLIANCE')}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
              activeTab === 'FIFO_COMPLIANCE'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
            }`}
          >
            <ShieldCheck className={`w-3.5 h-3.5 ${activeTab === 'FIFO_COMPLIANCE' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
            <span>FIFO Audit</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
              activeTab === 'FIFO_COMPLIANCE' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}>
              {fifoOverrideLogs.length > 0 ? fifoOverrideLogs.length : 'OK'}
            </span>
          </button>
        )}
      </div>

      {/* Unified Stores Card: Count + Search + Filters + Primary CTA Toolbar */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
          {/* Left: Clean Serif Record Count / View Label */}
          <div className="order-1 flex items-center gap-2 shrink-0">
            <span className="text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
              {getTabTitleSummary()}
            </span>
          </div>

          {/* Search + Filters */}
          {showSearchAndFilters && (
            <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 md:max-w-sm md:ml-auto flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="w-3.5 h-3.5 text-[#777b86]" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search party, ref, code, GRN..."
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
          )}

          {/* Right: Compact h-8 Tab-Specific Action */}
          {(activeTab === 'RETURNS' || (activeTab === 'FG_DISPATCH' && selectedFgSlipsList.length > 0)) && (
            <div className="order-2 md:order-3 flex items-center gap-1.5 shrink-0">
              {activeTab === 'RETURNS' ? (
                <button
                  type="button"
                  disabled={!isStoreIncharge}
                  title={!isStoreIncharge ? 'Store Incharge persona required to accept returns' : undefined}
                  onClick={() => setShowReturnModal(true)}
                  className={`h-8 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition active:scale-95 ${
                    isStoreIncharge
                      ? 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] cursor-pointer'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Process Return (RTN)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => triggerBillingInfoSlipDownload(selectedFgSlipsList)}
                  className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                >
                  <Download className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>Billing Info ({selectedFgSlipsList.length})</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Active Filter Summary Chips & Centered Filter Popup */}
        {showSearchAndFilters && (
          <>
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
          </>
        )}

      {/* ====================================================================== */}
      {/* TAB 1: MATERIAL STOCK TRACKER (CLEAN, FOCUSED STOCK LEDGER)            */}
      {/* ====================================================================== */}
      {activeTab === 'TRACKER' && (
        <BatchLedger
          groups={filteredStockGroups}
          totalCount={stockLedgerData.groups.length}
          hasActiveSearchOrFilter={Boolean(searchQuery.trim() || activeFilterCount > 0)}
          onClearFilters={clearCurrentSearchAndFilters}
          isUnreadKey={isStoreRecordUnread}
          onMarkSeenKey={markStoreRecordSeen}
        />
      )}

      {/* Dead legacy tracker block removed */}

      {/* ====================================================================== */}
      {/* TAB 2: PRODUCTION MATERIAL REQUISITIONS (MRN DEMANDS AWAITING ISSUE)   */}
      {/* ====================================================================== */}
      {activeTab === 'REQUISITIONS' && (
        <div className="p-3 sm:p-4 space-y-3">
          {filteredRequisitions.length === 0 ? (
            <div className="bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] p-8 text-center text-xs text-[#777b86] space-y-2">
              <div>
                {plantMaterialRequisitions.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                  ? 'Active search/filters se koi floor demand match nahi hui.'
                  : 'Koi material requisition nahi hai.'}
              </div>
              {plantMaterialRequisitions.length > 0 && (searchQuery.trim() || activeFilterCount > 0) && (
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
              {/* TABLET & DESKTOP VIEW (>=640px): Clean Zero-Scroll 4 Key Details + Actions */}
              <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[19%]">MRN NO</th>
                      <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                      <th className="py-2.5 px-3 w-[27%]">PARTY NAME</th>
                      <th className="py-2.5 px-2.5 w-[14%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[27%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredRequisitions.map((req, idx) => {
                      const canIssue = req.status === 'Pending Store Issue' || req.status === 'Partially Issued';
                      const isUnread = Boolean(req.mrnNo) && isStoreRecordUnread(`MRN:${req.mrnNo}`);
                      const displayQty =
                        req.status === 'Partially Issued'
                          ? Math.max(0, Number(req.pendingQty ?? (Number(req.requestedQty || 0) - Number(req.issuedQty || 0))))
                          : Number(req.requestedQty || 0);

                      return (
                        <tr key={req.mrnNo || idx} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]" title={req.mrnNo}>
                            <div className="flex items-center gap-2 min-w-0">
                              <UnreadRecordDot show={isUnread} />
                              <span className="truncate">{req.mrnNo}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {formatDateDDMMYYYY(req.date)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={req.customer}>
                            {req.customer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                            {displayQty.toLocaleString('en-IN')} {req.uom}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canIssue && (
                                <button
                                  type="button"
                                  disabled={!isStoreIncharge}
                                  onClick={() => {
                                    markStoreRecordSeen(`MRN:${req.mrnNo}`);
                                    setSelectedMrnForWizard(req);
                                    setShowIssueWizard(true);
                                  }}
                                  className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 disabled:cursor-not-allowed text-[#8a6521] border border-[#f4e5be] text-[11px] lg:text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 whitespace-nowrap"
                                  title={!isStoreIncharge ? 'Store Incharge persona required to issue stock' : req.status === 'Partially Issued' ? 'Transfer Balance to Floor' : 'Review & Transfer to Floor'}
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#8a6521]" />
                                  <span>{req.status === 'Partially Issued' ? 'Issue Bal' : 'Issue'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  markStoreRecordSeen(`MRN:${req.mrnNo}`);
                                  setSelectedMrnForView(req);
                                }}
                                className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                                title="View full floor demand, painter breakdown & status"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE VIEW (<640px): Clean 4-Key Card Layout */}
              <div className="sm:hidden space-y-2.5">
                {filteredRequisitions.map((req, idx) => {
                  const canIssue = req.status === 'Pending Store Issue' || req.status === 'Partially Issued';
                  const isUnread = Boolean(req.mrnNo) && isStoreRecordUnread(`MRN:${req.mrnNo}`);
                  const displayQty =
                    req.status === 'Partially Issued'
                      ? Math.max(0, Number(req.pendingQty ?? (Number(req.requestedQty || 0) - Number(req.issuedQty || 0))))
                      : Number(req.requestedQty || 0);

                  return (
                    <div key={req.mrnNo || idx} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} />
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">
                            {req.mrnNo}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {formatDateDDMMYYYY(req.date)}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-sm text-[#17191c] leading-snug truncate">
                          {req.customer}
                        </div>
                        <div className="font-mono font-bold text-sm text-[#17191c] shrink-0">
                          {displayQty.toLocaleString('en-IN')} {req.uom}
                        </div>
                      </div>

                      <div className="pt-1 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            markStoreRecordSeen(`MRN:${req.mrnNo}`);
                            setSelectedMrnForView(req);
                          }}
                          className="px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                        {canIssue && (
                          <button
                            type="button"
                            disabled={!isStoreIncharge}
                            onClick={() => {
                              markStoreRecordSeen(`MRN:${req.mrnNo}`);
                              setSelectedMrnForWizard(req);
                              setShowIssueWizard(true);
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 disabled:cursor-not-allowed text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5 text-[#8a6521]" />
                            <span>{req.status === 'Partially Issued' ? 'Issue Bal' : 'Issue'}</span>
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

      {/* ====================================================================== */}
      {/* TAB 3: MATERIAL ISSUE SLIPS (MIN) & FLOOR DISPATCH REGISTER            */}
      {/* ====================================================================== */}
      {activeTab === 'ISSUED_SLIPS' && (
        <div className="p-3 sm:p-4 space-y-3">
          {/* TABLET & DESKTOP VIEW (>=640px): Clean Zero-Scroll 4 Key Details + View Details */}
          <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 w-[20%]">MIN SLIP NO</th>
                  <th className="py-2.5 px-2.5 w-[15%]">DATE</th>
                  <th className="py-2.5 px-3 w-[31%]">PARTY NAME</th>
                  <th className="py-2.5 px-2.5 w-[16%] text-right">QTY</th>
                  <th className="py-2.5 px-3 w-[18%] text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                {filteredIssuedSlips.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#777b86]">
                      {allIssuedSlips.length > 0 && (searchQuery.trim() || activeFilterCount > 0) ? (
                        <div className="space-y-2">
                          <div>Active search/filters se koi MIN slip match nahi hui.</div>
                          <button
                            type="button"
                            onClick={clearCurrentSearchAndFilters}
                            className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                          >
                            Clear Search &amp; Filters
                          </button>
                        </div>
                      ) : (
                        'Abhi tak koi material floor par issue nahi kiya gaya hai.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredIssuedSlips.map((slip, idx) => {
                    const isUnread = Boolean(slip.slipNo) && isStoreRecordUnread(`MIN:${slip.slipNo}`);
                    return (
                    <tr key={slip.slipNo || idx} className="hover:bg-[#fafafb] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                        <div className="flex items-center gap-2 min-w-0">
                          <UnreadRecordDot show={isUnread} />
                          <span className="truncate">{slip.slipNo}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                        {formatDateDDMMYYYY(slip.filterDate || slip.date)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={slip.customer}>
                        {slip.customer}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                        {Number(slip.qty || 0).toLocaleString('en-IN')} {slip.uom}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            markStoreRecordSeen(`MIN:${slip.slipNo}`);
                            setSelectedIssueSlipForPrint(slip);
                          }}
                          className="px-2.5 lg:px-3.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                          title="View MIN Slip & Download PDF"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* MOBILE VIEW (<640px): Ultra-Clean 4-Key Cards */}
          <div className="sm:hidden space-y-2.5">
            {filteredIssuedSlips.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-2">
                <div>
                  {allIssuedSlips.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                    ? 'Active search/filters se koi MIN slip match nahi hui.'
                    : 'Abhi tak koi material floor par issue nahi kiya gaya hai.'}
                </div>
                {allIssuedSlips.length > 0 && (searchQuery.trim() || activeFilterCount > 0) && (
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
              filteredIssuedSlips.map((slip, idx) => {
                const isUnread = Boolean(slip.slipNo) && isStoreRecordUnread(`MIN:${slip.slipNo}`);
                return (
                <div key={slip.slipNo || idx} className="bg-[#fafafb] p-3 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <UnreadRecordDot show={isUnread} />
                      <span className="font-mono font-bold text-xs text-[#c09748] tracking-tight truncate">
                        {slip.slipNo}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                      {formatDateDDMMYYYY(slip.filterDate || slip.date)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-semibold text-[13px] text-[#17191c] truncate" title={slip.customer}>
                      {slip.customer}
                    </div>
                    <div className="font-mono font-bold text-[13px] text-[#17191c] shrink-0">
                      {Number(slip.qty || 0).toLocaleString('en-IN')} {slip.uom}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        markStoreRecordSeen(`MIN:${slip.slipNo}`);
                        setSelectedIssueSlipForPrint(slip);
                      }}
                      className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                      <span>View Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadMinPdf(slip)}
                      className="h-8.5 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-gray-100 text-[#17191c] text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer shrink-0 active:scale-95"
                      title="Download Standard MIN PDF"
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
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 2: PENDING INWARDS (IQC PASSED • AWAITING STORE INTAKE & GRN)       */}
      {/* ====================================================================== */}
      {activeTab === 'PENDING' && (
        <div className="p-3 sm:p-4 space-y-3">
            {filteredPending.length === 0 ? (
              <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h4 className="font-serif text-base font-normal text-[#17191c]">
                  {pendingJobs.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                    ? 'No Matching Pending IQC Lots'
                    : 'Sabhi IQC Material Process Ho Chuke Hain!'}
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
                    IQC se pass huye saare materials ke official GRN ban chuke hain. Gate Security aur IQC me naya inward test hone par yaha pending jobs turant dikhenge.
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* TABLET & DESKTOP VIEW (>=640px): Clean Zero-Scroll 4 Key Details + Actions */}
                <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-[19%]">IQC REF</th>
                        <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                        <th className="py-2.5 px-3 w-[27%]">PARTY NAME</th>
                        <th className="py-2.5 px-2.5 w-[14%] text-right">QTY</th>
                        <th className="py-2.5 px-3 w-[27%] text-right">ACTION</th>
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
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={!isStoreIncharge}
                                onClick={() => {
                                  markStoreRecordSeen(`IQC:${job.reportNo}`);
                                  handleOpenGrnForPending(job);
                                }}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 disabled:cursor-not-allowed text-[#8a6521] border border-[#f4e5be] text-[11px] lg:text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 whitespace-nowrap"
                                title={isStoreIncharge ? 'Accept Lot & Create Official GRN' : 'Stores Incharge role required'}
                              >
                                <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                                <span>Accept &amp; GRN</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  markStoreRecordSeen(`IQC:${job.reportNo}`);
                                  setSelectedPendingJobForView(job);
                                }}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] lg:text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 whitespace-nowrap"
                                title="View IQC Inspection Details"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span className="hidden lg:inline">View Details</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE VIEW (<640px): Clean 4-Key Responsive Cards */}
                <div className="sm:hidden space-y-2.5">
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
                          disabled={!isStoreIncharge}
                          onClick={() => {
                            markStoreRecordSeen(`IQC:${job.reportNo}`);
                            handleOpenGrnForPending(job);
                          }}
                          className="flex-1 h-8.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 disabled:cursor-not-allowed text-[#8a6521] border border-[#f4e5be] text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer shadow-2xs active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
                          <span>Accept &amp; GRN</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            markStoreRecordSeen(`IQC:${job.reportNo}`);
                            setSelectedPendingJobForView(job);
                          }}
                          className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                      </div>
                    </div>
                  );
                  })}
                </div>
              </>
            )}
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 3: OFFICIAL GRN REGISTER (4 KEY COLUMNS + VIEW DETAILS)            */}
      {/* ====================================================================== */}
      {activeTab === 'GRN_REGISTER' && (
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
              {/* TABLET & DESKTOP VIEW (>=640px): Zero-Scroll 4 Key Details + View Details */}
              <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[21%]">GRN NO</th>
                      <th className="py-2.5 px-2.5 w-[15%]">DATE</th>
                      <th className="py-2.5 px-3 w-[30%]">PARTY NAME</th>
                      <th className="py-2.5 px-2.5 w-[14%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[20%] text-right">ACTION</th>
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
                              {canDeleteUnlinked && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Delete unlinked duplicate GRN ${grn.grnNo} (${grn.supplierCustomer})?`)) {
                                      const res = deleteGRN(grn.grnNo);
                                      if (!res.success && res.error) alert(res.error);
                                    }
                                  }}
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition"
                                  title="Delete unlinked duplicate GRN"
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

              {/* MOBILE VIEW (<640px): Ultra-Clean 4-Key Cards */}
              <div className="sm:hidden space-y-2.5">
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
                        {canDeleteUnlinked && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete unlinked duplicate GRN ${grn.grnNo} (${grn.supplierCustomer})?`)) {
                                const res = deleteGRN(grn.grnNo);
                                if (!res.success && res.error) alert(res.error);
                              }
                            }}
                            className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0 transition"
                            title="Delete unlinked duplicate GRN"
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

      {/* ====================================================================== */}
      {/* TAB 7: PRODUCTION BALANCE RETURN SLIPS (RTN) & RECONCILIATION          */}
      {/* ====================================================================== */}
      {activeTab === 'RETURNS' && (
        <div className="p-3 sm:p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-[#ececec]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]">
                  Floor Cutoff: 20:45 (8:45 PM)
                </span>
                <span className="text-xs text-[#777b86]">
                  15-min floor transit window • Closing 21:00
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const res = executePlantClosingReconciliation();
                  if (res.reconciledCount > 0) {
                    setEmailSentToast(`✓ 20:45 Cutoff: Generated ${res.reconciledCount} Auto-Return Slips for unconsumed floor materials!`);
                  } else {
                    setEmailSentToast(`All active Job Cards are fully balanced or already have return slips generated.`);
                  }
                  setTimeout(() => setEmailSentToast(null), 5000);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#c09748]" />
                <span>Reconcile 20:45 Cutoff Now</span>
              </button>
            </div>

            {/* Sub-Filter Tabs (Calm Champagne Pill Standard) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setReturnSubFilter('ALL')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shrink-0 border ${
                  returnSubFilter === 'ALL'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border-[#ececec]'
                }`}
              >
                <span>All Slips</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  returnSubFilter === 'ALL' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                }`}>{plantBalanceReturnSlips.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setReturnSubFilter('AUTO_CUTOFF')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shrink-0 border ${
                  returnSubFilter === 'AUTO_CUTOFF'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border-[#ececec]'
                }`}
              >
                <span>Auto 20:45 Cutoff</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  returnSubFilter === 'AUTO_CUTOFF' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                }`}>
                  {plantBalanceReturnSlips.filter(s => s.isAutoGenerated || s.generationType === 'PLANT_CLOSING_AUTO').length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReturnSubFilter('PENDING')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shrink-0 border ${
                  returnSubFilter === 'PENDING'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border-[#ececec]'
                }`}
              >
                <span>Pending Verification</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  returnSubFilter === 'PENDING' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                }`}>
                  {plantBalanceReturnSlips.filter(s => s.status === 'Pending Store Verification').length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReturnSubFilter('ACCEPTED')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shrink-0 border ${
                  returnSubFilter === 'ACCEPTED'
                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                    : 'bg-[#fafafb] text-[#777b86] hover:text-[#17191c] border-[#ececec]'
                }`}
              >
                <span>Restocked to Batch</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  returnSubFilter === 'ACCEPTED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                }`}>
                  {plantBalanceReturnSlips.filter(s => s.status === 'Accepted' || s.status === 'Closed with Supervisor Sign-off').length}
                </span>
              </button>
            </div>

            {/* Desktop Table of Balance Return Slips */}
            <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[16px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#fafafb] text-[#777b86] font-bold uppercase text-[11px] tracking-wider border-b border-[#ececec]">
                    <th className="py-2 px-3 whitespace-nowrap">RTN Slip No & Date</th>
                    <th className="py-2 px-3 whitespace-nowrap">Job Card & MIN Reference</th>
                    <th className="py-2 px-3">Returned Materials & Physical Count</th>
                    <th className="py-2 px-3 text-center whitespace-nowrap">Status & Reconciliation</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Store Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                  {filteredReturnSlips
                    .filter(slip => {
                      if (returnSubFilter === 'AUTO_CUTOFF') return slip.isAutoGenerated || slip.generationType === 'PLANT_CLOSING_AUTO';
                      if (returnSubFilter === 'PENDING') return slip.status === 'Pending Store Verification';
                      if (returnSubFilter === 'ACCEPTED') return slip.status === 'Accepted' || slip.status === 'Closed with Supervisor Sign-off';
                      return true;
                    })
                    .map((slip, idx) => {
                    const isPending = slip.status === 'Pending Store Verification';
                    const isDiscrepant = slip.status === 'Discrepancy Flagged';
                    const isAccepted = slip.status === 'Accepted' || slip.status === 'Closed with Supervisor Sign-off';
                    const isAuto = slip.isAutoGenerated || slip.generationType === 'PLANT_CLOSING_AUTO';
                    const isUnread = !isAccepted && Boolean(slip.rtnNo) && isStoreRecordUnread(`RTN:${slip.rtnNo}`);

                    return (
                      <tr key={idx} className="hover:bg-[#fafafb] transition">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-xs sm:text-[13px] text-[#c09748] flex items-center gap-1.5">
                            <UnreadRecordDot show={isUnread} title="Pending return slip" />
                            <span>{slip.rtnNo}</span>
                          </div>
                          <div className="text-[11px] text-[#777b86]">{slip.date} {slip.time}</div>
                          <div className="text-[11px] font-mono text-gray-400">{slip.plant} Plant</div>
                          {isAuto && (
                            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                              <span>Auto 20:45 Cutoff</span>
                              <span className="inline-block w-1 h-1 rounded-full bg-[#c09748] shrink-0" />
                              <span>15m Window</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-xs sm:text-[13px] text-[#17191c]">{slip.jobCardNo}</div>
                          <div className="text-[11px] text-[#8a6521] font-mono">MIN: {slip.minNo}</div>
                          <div className="text-[11px] text-[#777b86]">{slip.returnedBy}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="space-y-1.5">
                            {slip.lines.map((line, lIdx) => (
                              <div key={lIdx} className="p-2 rounded-[10px] bg-[#fafafb] border border-[#ececec] text-[11px]">
                                <div className="flex justify-between font-medium text-[#17191c]">
                                  <span>{line.itemName}</span>
                                  <span className="font-mono font-bold text-[#8a6521]">
                                    Count: {line.storeCountedQty} {line.uom}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-[#777b86] mt-0.5">
                                  <span>Batch: <strong className="font-mono text-[#17191c]">{line.supplierBatchNo || line.batchId}</strong></span>
                                  <span className="inline-block w-1 h-1 rounded-full bg-gray-300 shrink-0" />
                                  <span>Claimed: {line.returnedQtyClaimed}</span>
                                  {line.variance !== 0 && (
                                    <span className="text-rose-700 font-bold font-mono">
                                      Var: {line.variance > 0 ? `+${line.variance}` : line.variance} {line.uom}
                                    </span>
                                  )}
                                  <span className="px-1.5 py-0.2 rounded text-[9px] bg-white border border-[#ececec]">
                                    {line.condition}
                                  </span>
                                </div>
                                {isAuto && (
                                  <div className="flex items-center gap-1.5 text-[10px] font-mono mt-1.5 pt-1 border-t border-[#ececec] text-[#777b86]">
                                    <span className="px-1.5 py-0.2 rounded bg-gray-100 text-gray-700">Issued: {line.issuedQty} {line.uom}</span>
                                    <span>➔</span>
                                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-800">Processed: {line.processedQty} {line.uom}</span>
                                    <span>➔</span>
                                    <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 font-bold">Return: {line.returnedQtyClaimed} {line.uom}</span>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            isAccepted
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                              : isDiscrepant
                                ? 'bg-rose-50 text-rose-900 border-rose-300'
                                : 'bg-amber-50 text-amber-900 border-amber-300 animate-pulse'
                          }`}>
                            {slip.status}
                          </span>
                          {slip.supervisorSignOff && (
                            <div className="text-[9px] font-mono text-blue-700 mt-1">
                              ✓ {typeof slip.supervisorSignOff === 'object'
                                ? `Signed by ${slip.supervisorSignOff.signedBy || 'Supervisor'}`
                                : slip.supervisorSignOff}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {isPending && isStoreIncharge && (
                            <button
                              type="button"
                              onClick={() => {
                                markStoreRecordSeen(`RTN:${slip.rtnNo}`);
                                acceptBalanceReturnSlip(slip.rtnNo, currentUser.name, 'Store counted and restocked to batch');
                                setEmailSentToast(`✓ RTN ${slip.rtnNo} verified & restocked into exact batch balances!`);
                                setTimeout(() => setEmailSentToast(null), 5000);
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Verify & Restock</span>
                            </button>
                          )}
                          {isDiscrepant && canViewCompliance && (
                            <button
                              type="button"
                              onClick={() => {
                                markStoreRecordSeen(`RTN:${slip.rtnNo}`);
                                supervisorSignOffBalanceReturn(slip.rtnNo, currentUser.name, 'Discrepancy reconciled and approved by supervisor');
                                setEmailSentToast(`✓ RTN ${slip.rtnNo} discrepancy signed off!`);
                                setTimeout(() => setEmailSentToast(null), 5000);
                              }}
                              className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ShieldAlert className="w-3 h-3 text-rose-700" />
                              <span>Supervisor Sign-Off</span>
                            </button>
                          )}
                          {isAccepted && (
                            <span className="text-[11px] text-emerald-700 font-mono font-bold">
                              ✓ Restocked
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {plantBalanceReturnSlips.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[#777b86]">
                        Koi balance return record nahi mila.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile View for Balance Return Slips */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {filteredReturnSlips
                .filter(slip => {
                  if (returnSubFilter === 'AUTO_CUTOFF') return slip.isAutoGenerated || slip.generationType === 'PLANT_CLOSING_AUTO';
                  if (returnSubFilter === 'PENDING') return slip.status === 'Pending Store Verification';
                  if (returnSubFilter === 'ACCEPTED') return slip.status === 'Accepted' || slip.status === 'Closed with Supervisor Sign-off';
                  return true;
                })
                .map((slip, idx) => {
                const isAuto = slip.isAutoGenerated || slip.generationType === 'PLANT_CLOSING_AUTO';
                const isAccepted = slip.status === 'Accepted' || slip.status === 'Closed with Supervisor Sign-off';
                const isUnread = !isAccepted && Boolean(slip.rtnNo) && isStoreRecordUnread(`RTN:${slip.rtnNo}`);

                return (
                  <div key={idx} className="p-4 rounded-[18px] border border-[#ececec] bg-white shadow-2xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2 border-b border-[#f2f2f3] pb-2">
                      <div>
                        <div className="font-mono font-bold text-xs text-[#c09748] flex items-center gap-1.5">
                          <UnreadRecordDot show={isUnread} title="Pending return slip" />
                          <span>{slip.rtnNo}</span>
                        </div>
                        <div className="font-bold text-sm text-[#17191c]">{slip.jobCardNo}</div>
                        <div className="text-[11px] text-[#777b86]">MIN: {slip.minNo}</div>
                        {isAuto && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                            <span>Auto 20:45 Cutoff</span>
                            <span className="inline-block w-1 h-1 rounded-full bg-[#c09748] shrink-0" />
                            <span>15m Window</span>
                          </span>
                        )}
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${
                        slip.status === 'Accepted'
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                          : slip.status === 'Discrepancy Flagged'
                            ? 'bg-rose-50 text-rose-900 border-rose-300'
                            : 'bg-amber-50 text-amber-900 border-amber-300'
                      }`}>
                        {slip.status}
                      </span>
                    </div>

                    <div className="text-xs space-y-2 bg-[#fafafb] p-3 rounded-[14px]">
                      {slip.lines.map((line, lIdx) => (
                        <div key={lIdx} className="border-b border-gray-100 last:border-0 pb-1.5 space-y-1">
                          <div className="flex justify-between items-start">
                            <div>
                              <span className="font-medium text-[#17191c] block">{line.itemName}</span>
                              <span className="text-[10px] text-[#777b86] font-mono">Batch: {line.supplierBatchNo || line.batchId}</span>
                            </div>
                            <div className="text-right font-mono">
                              <span className="font-bold text-[#8a6521] block">{line.storeCountedQty} {line.uom}</span>
                              <span className="text-[9px] text-[#777b86]">{line.condition}</span>
                            </div>
                          </div>
                          {isAuto && (
                            <div className="flex items-center gap-1.5 text-[9px] font-mono text-[#777b86] pt-1">
                              <span className="px-1.5 py-0.2 rounded bg-gray-100 text-gray-700">Issued: {line.issuedQty}</span>
                              <span>➔</span>
                              <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-800">Processed: {line.processedQty}</span>
                              <span>➔</span>
                              <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 font-bold">Return: {line.returnedQtyClaimed}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {slip.status === 'Pending Store Verification' && isStoreIncharge && (
                      <button
                        type="button"
                        onClick={() => {
                          markStoreRecordSeen(`RTN:${slip.rtnNo}`);
                          acceptBalanceReturnSlip(slip.rtnNo, currentUser.name, 'Store counted and restocked to batch');
                          setEmailSentToast(`✓ RTN ${slip.rtnNo} verified & restocked!`);
                          setTimeout(() => setEmailSentToast(null), 5000);
                        }}
                        className="w-full py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-95 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Verify & Restock to Batch</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 8: FIFO / FEFO COMPLIANCE DASHBOARD & AUDIT OVERRIDE LOGS          */}
      {/* ====================================================================== */}
      {activeTab === 'FIFO_COMPLIANCE' && (
        <div className="p-3 sm:p-4">
          <FifoCompliancePanel />
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 9: FINISHED GOODS (FG) STORE CUSTODY & DISPATCH RELEASE            */}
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
              <div className="px-4 py-2.5 rounded-[16px] bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-emerald-900 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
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
                  {plantFgSlips.length > 0 && (searchQuery.trim() || activeFilterCount > 0)
                    ? 'No Matching FG Lots'
                    : 'Koi FG Boxes Record Nahi Hai'}
                </p>
                {plantFgSlips.length > 0 && (searchQuery.trim() || activeFilterCount > 0) ? (
                  <button
                    type="button"
                    onClick={clearCurrentSearchAndFilters}
                    className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                  >
                    Clear Search &amp; Filters
                  </button>
                ) : (
                  <p>Packing team jab OQC-passed pieces pack karegi, stock automatic yahan FG custody me aa jayega.</p>
                )}
              </div>
            ) : (
              <>
                {/* TABLET & DESKTOP VIEW (>=640px): Zero-Scroll Checkbox + 4 Key Details + Actions */}
                <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden">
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
                        <th className="py-2.5 px-3 w-[26%]">PARTY NAME</th>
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
                                    onClick={() => {
                                      markStoreRecordSeen(`FG:${slip.slipNo}`);
                                      dispatchFgStockFromPacking(slip.slipNo, fgBal);
                                      setLastDispatchedSlipNo(slip.slipNo);
                                      setEmailSentToast(`✓ ${fgBal} Pcs FG Dispatched (${slip.model}). Queued for Security Outward & Tally Billing Slip ready!`);
                                      setTimeout(() => setEmailSentToast(null), 5000);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] lg:text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 whitespace-nowrap"
                                    title="Dispatch FG from Store & Ready for Gate Out"
                                  >
                                    <Truck className="w-3.5 h-3.5 text-[#8a6521]" />
                                    <span>Dispatch</span>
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
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE VIEW (<640px): Clean 4-Key Card Layout */}
                <div className="sm:hidden space-y-2.5">
                  {filteredFgSlips.map(slip => {
                    const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
                    const dispQty = slip.dispatchedQty || 0;
                    const fgBal = Math.max(0, okQty - dispQty);
                    const displayQty = fgBal > 0 ? fgBal : okQty;
                    const isUnread = Boolean(slip.slipNo) && isStoreRecordUnread(`FG:${slip.slipNo}`);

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
                              onClick={() => {
                                markStoreRecordSeen(`FG:${slip.slipNo}`);
                                dispatchFgStockFromPacking(slip.slipNo, fgBal);
                                setLastDispatchedSlipNo(slip.slipNo);
                                setEmailSentToast(`✓ ${fgBal} Pcs FG Dispatched by Store (${slip.model}).`);
                                setTimeout(() => setEmailSentToast(null), 5000);
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                            >
                              <Truck className="w-3.5 h-3.5 text-[#8a6521]" />
                              <span>Dispatch</span>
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

      {selectedGrnForView && (
        <OfficialGRNDocument
          grn={selectedGrnForView}
          isModal={true}
          onClose={() => setSelectedGrnForView(null)}
        />
      )}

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
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-gray-100 border-gray-300 text-gray-700'
                    }`}
                  >
                    <span>{emailTriggersEnabled ? '✓ Automated Dispatch ACTIVE' : '✕ Automation PAUSED'}</span>
                    <span className={`w-3 h-3 rounded-full ${emailTriggersEnabled ? 'bg-emerald-500 animate-ping' : 'bg-gray-400'}`} />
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
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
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
                  className="px-5 py-2 rounded-full bg-[#17191c] hover:bg-black text-[#c09748] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Send className="w-3.5 h-3.5 text-[#c09748]" />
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
                  className="px-5 py-2 rounded-full bg-[#17191c] hover:bg-black text-[#c09748] font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Confirm Issue & Generate MIN</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 2: RETURN TO STORE (LEFTOVER / UNUSED STOCK RESTOCK)              */}
      {/* ====================================================================== */}
      <BalanceReturnModal
        isOpen={showReturnModal}
        onClose={() => {
          setShowReturnModal(false);
          setSelectedJobForReturn(undefined);
        }}
        preselectedJobCardNo={selectedJobForReturn}
        onSuccess={(rtnNo) => {
          setShowReturnModal(false);
          setSelectedJobForReturn(undefined);
          setEmailSentToast(`✓ Balance Return Slip ${rtnNo} processed & restocked to batch!`);
          setTimeout(() => setEmailSentToast(null), 5000);
        }}
      />

      {/* ISSUE WIZARD MODAL (FIFO/FEFO ENFORCED MULTI-BATCH ISSUE) */}
      <IssueWizardModal
        isOpen={showIssueWizard}
        mrn={selectedMrnForWizard}
        onClose={() => {
          setShowIssueWizard(false);
          setSelectedMrnForWizard(null);
        }}
        onSuccess={(minNo) => {
          setShowIssueWizard(false);
          setSelectedMrnForWizard(null);
          setEmailSentToast(`✓ Material Issue Note ${minNo} generated & dispatched!`);
          setTimeout(() => setEmailSentToast(null), 5000);
        }}
      />
      {/* MODAL 3: MATERIAL ISSUE NOTE (MIN) — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedIssueSlipForPrint && (() => {
        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR NO.', align: 'center', widthClass: 'w-14', mono: true, emphasis: 'muted' },
          { key: 'desc', label: 'ITEM DESCRIPTION', align: 'left' },
          { key: 'batch', label: 'BATCH NO.', align: 'left', widthClass: 'w-32', mono: true },
          { key: 'qty', label: 'ISSUED QTY', align: 'center', widthClass: 'w-28', mono: true, emphasis: 'emerald' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];

        const rawReqLines = selectedIssueSlipForPrint.requisitionLines || [];
        const rawBatchLines = selectedIssueSlipForPrint.batchLines || [];

        const rows: RecordDetailTableRow[] =
          rawReqLines.length > 0
            ? rawReqLines.map((rl: any, idx: number) => ({
                id: rl.id || String(idx + 1),
                cells: {
                  sr: idx + 1,
                  desc: rl.itemName,
                  batch:
                    rl.issuedLines && rl.issuedLines.length > 0
                      ? rl.issuedLines.map((il: any) => il.supplierBatchNo || il.batchId).join(', ')
                      : 'Direct Issue',
                  qty: Number(rl.issuedQty ?? rl.requestedQty ?? 0).toLocaleString('en-IN'),
                  unit: rl.uom || selectedIssueSlipForPrint.uom
                }
              }))
            : rawBatchLines.length > 0
              ? rawBatchLines.map((line: any, idx: number) => ({
                  id: String(idx + 1),
                  cells: {
                    sr: idx + 1,
                    desc: selectedIssueSlipForPrint.partDescription || selectedIssueSlipForPrint.partCode,
                    batch: line.supplierBatchNo || line.batchId || '-',
                    qty: Number(line.issuedQty || 0).toLocaleString('en-IN'),
                    unit: line.uom || selectedIssueSlipForPrint.uom
                  }
                }))
              : [
                  {
                    id: '1',
                    cells: {
                      sr: 1,
                      desc: selectedIssueSlipForPrint.partDescription || selectedIssueSlipForPrint.partCode,
                      batch: selectedIssueSlipForPrint.grnNo,
                      qty: Number(selectedIssueSlipForPrint.qty || 0).toLocaleString('en-IN'),
                      unit: selectedIssueSlipForPrint.uom
                    }
                  }
                ];

        const footerSummaryRows: RecordDetailFooterRow[] = [
          {
            label: 'Total Issued Quantity',
            qty: Number(selectedIssueSlipForPrint.qty || 0).toLocaleString('en-IN'),
            unit: selectedIssueSlipForPrint.uom,
            highlighted: true
          }
        ];

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedIssueSlipForPrint(null)}
            title="Material Issue Note (MIN)"
            refNo={selectedIssueSlipForPrint.slipNo}
            statusBadge={{
              label: selectedIssueSlipForPrint.hasOverride ? 'FIFO Override' : 'FIFO Compliant',
              tone: selectedIssueSlipForPrint.hasOverride ? 'amber' : 'emerald'
            }}
            heroSlots={[
              { label: 'Issue Date', value: formatDateDDMMYYYY(selectedIssueSlipForPrint.filterDate || selectedIssueSlipForPrint.date), mono: true },
              { label: 'Job Card', value: selectedIssueSlipForPrint.jobCardId, mono: true },
              { label: 'Source GRN', value: selectedIssueSlipForPrint.grnNo, mono: true },
              { label: 'Issued To', value: selectedIssueSlipForPrint.issuedTo }
            ]}
            metadataFields={[
              { label: 'Customer / Party', value: selectedIssueSlipForPrint.customer },
              { label: 'Part Code', value: selectedIssueSlipForPrint.partCode || '-', mono: true },
              { label: 'Part Description', value: selectedIssueSlipForPrint.partDescription || '-' }
            ]}
            tableTitle={`Issued Items Breakdown (${rows.length})`}
            columns={columns}
            rows={rows}
            footerSummaryRows={footerSummaryRows}
            signoffs={[
              { label: 'Store Incharge', value: currentUser.name },
              { label: 'Received By (Floor)', value: selectedIssueSlipForPrint.issuedTo }
            ]}
            remarks={selectedIssueSlipForPrint.overrideRemark || selectedIssueSlipForPrint.remarks}
            actions={[
              {
                label: 'Download PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => handleDownloadMinPdf(selectedIssueSlipForPrint)
              },
              {
                label: 'Print Slip',
                icon: <Printer className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => window.print()
              }
            ]}
          />
        );
      })()}

      {/* PENDING IQC LOT VIEW DETAILS MODAL — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedPendingJobForView && (() => {
        const rawItems = selectedPendingJobForView.items || [];
        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR NO.', align: 'center', widthClass: 'w-14', mono: true, emphasis: 'muted' },
          { key: 'desc', label: 'MATERIAL DESCRIPTION', align: 'left' },
          { key: 'challan', label: 'CHALLAN QTY', align: 'center', widthClass: 'w-28', mono: true },
          { key: 'verified', label: 'IQC VERIFIED', align: 'center', widthClass: 'w-28', mono: true, emphasis: 'emerald' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];

        const rows: RecordDetailTableRow[] =
          rawItems.length > 0
            ? rawItems.map((item: any, idx: number) => {
                const itQty = item.actualQty || item.quantity || selectedPendingJobForView.totalQty;
                return {
                  id: item.id || String(idx + 1),
                  cells: {
                    sr: idx + 1,
                    desc: item.materialName || selectedPendingJobForView.partDescription,
                    challan: Number(item.challanQty || itQty).toLocaleString('en-IN'),
                    verified: Number(itQty).toLocaleString('en-IN'),
                    unit: item.unit || selectedPendingJobForView.uom || 'Pcs'
                  }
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
                  }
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
            statusBadge={{ label: 'IQC Passed', tone: 'emerald' }}
            heroSlots={[
              { label: 'Inward Ref', value: selectedPendingJobForView.inwardSrNo, mono: true },
              { label: 'Challan No.', value: selectedPendingJobForView.invoiceChallanNo, mono: true },
              { label: 'Challan Date', value: formatDateDDMMYYYY(selectedPendingJobForView.invoiceChallanDate), mono: true },
              { label: 'Received Date', value: formatDateDDMMYYYY(selectedPendingJobForView.receivedDate), mono: true }
            ]}
            metadataFields={[
              { label: 'Supplier / Party', value: selectedPendingJobForView.vendorCustomer },
              { label: 'Vehicle No.', value: selectedPendingJobForView.vehicleNo || '-', mono: true },
              { label: '20% AQL Sample', value: `${selectedPendingJobForView.aqlSampleChecked || 50} Sampled • ${selectedPendingJobForView.aqlRejectQty || 0} Defect`, mono: true },
              { label: 'Material Summary', value: selectedPendingJobForView.partDescription || 'Raw Substrate' }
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
                : [])
            ]}
          />
        );
      })()}

      {/* FLOOR DEMAND (MRN) VIEW DETAILS MODAL — UNIVERSAL PK-OS DETAILS MODAL */}
      {selectedMrnForView && (() => {
        const req = selectedMrnForView;
        const canIssue = req.status === 'Pending Store Issue' || req.status === 'Partially Issued';
        const isAutoGeneratedRemarks = req.productionRemarks?.startsWith('Auto-generated from Job Card creation');

        const statusBadge = req.status === 'Discrepancy Flagged'
          ? { label: req.status, tone: 'rose' as const }
          : req.status === 'Received by Production'
          ? { label: req.status, tone: 'emerald' as const }
          : req.status === 'Dispatched by Store'
          ? { label: req.status, tone: 'blue' as const }
          : { label: req.status, tone: 'amber' as const };

        const mergedLines: Array<{
          itemName: string;
          rawCategory: RequisitionLineItem['category'];
          partCode: string;
          requestedQty: number;
          issuedQty: number;
          uom: string;
        }> = [];
        (req.requisitionLines || []).forEach((l: RequisitionLineItem) => {
          if (l.category === 'COMPANY_CONSUMABLE') {
            const existing = mergedLines.find(
              x =>
                x.rawCategory === 'COMPANY_CONSUMABLE' &&
                x.itemName.trim().toLowerCase() === String(l.itemName || '').trim().toLowerCase() &&
                x.uom === l.uom
            );
            if (existing) {
              existing.requestedQty = Number((existing.requestedQty + Number(l.requestedQty || 0)).toFixed(2));
              existing.issuedQty = Number((existing.issuedQty + Number(l.issuedQty || 0)).toFixed(2));
              return;
            }
          }
          mergedLines.push({
            itemName: l.itemName,
            rawCategory: l.category,
            partCode: (l.partCode || l.itemCode || '').trim(),
            requestedQty: Number(l.requestedQty || 0),
            issuedQty: Number(l.issuedQty || 0),
            uom: l.uom || req.uom
          });
        });

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
          { key: 'item', label: 'MATERIAL DESCRIPTION', align: 'left' },
          { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-32', mono: true },
          { key: 'req', label: 'DEMANDED', align: 'right', widthClass: 'w-24', mono: true },
          { key: 'iss', label: 'ISSUED', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'emerald' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];

        const rows: RecordDetailTableRow[] =
          mergedLines.length > 0
            ? mergedLines.map((line, i) => ({
                id: String(i + 1),
                cells: {
                  sr: i + 1,
                  item: line.itemName,
                  code: line.partCode || '-',
                  req: line.requestedQty.toLocaleString('en-IN'),
                  iss: line.issuedQty.toLocaleString('en-IN'),
                  unit: line.uom
                },
                mobileTitle: line.itemName,
                mobileSubcode: `${line.partCode ? `${line.partCode} • ` : ''}Issued: ${line.issuedQty.toLocaleString('en-IN')} ${line.uom}`,
                mobileQty: `${line.requestedQty.toLocaleString('en-IN')} ${line.uom}`
              }))
            : [
                {
                  id: '1',
                  cells: {
                    sr: 1,
                    item: req.partDescription || 'Coating Line Material',
                    code: req.partCode || '-',
                    req: Number(req.requestedQty || 0).toLocaleString('en-IN'),
                    iss: Number(req.issuedQty || 0).toLocaleString('en-IN'),
                    unit: req.uom
                  },
                  mobileTitle: req.partDescription || 'Coating Line Material',
                  mobileSubcode: `${req.partCode ? `${req.partCode} • ` : ''}Issued: ${Number(req.issuedQty || 0).toLocaleString('en-IN')} ${req.uom}`,
                  mobileQty: `${Number(req.requestedQty || 0).toLocaleString('en-IN')} ${req.uom}`
                }
              ];

        const displayTotalQty =
          req.status === 'Partially Issued'
            ? Math.max(0, Number(req.pendingQty ?? (Number(req.requestedQty || 0) - Number(req.issuedQty || 0))))
            : Number(req.requestedQty || 0);

        const groupedPainters =
          req.painterDemands && req.painterDemands.length > 0
            ? groupPainterDemandsByPainter(req.painterDemands)
            : [];

        const shortPriority = req.urgency?.includes('High')
          ? 'High'
          : req.urgency?.includes('Urgent')
            ? 'Urgent'
            : 'Normal';
        const priorityTone = req.urgency?.includes('High')
          ? ('rose' as const)
          : req.urgency?.includes('Urgent')
            ? ('amber' as const)
            : ('default' as const);

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedMrnForView(null)}
            title="Floor Material Demand (MRN)"
            refNo={req.mrnNo}
            statusBadge={statusBadge}
            heroSlots={[
              { label: 'Job Card No.', value: req.jobCardNo, mono: true, tone: 'gold' },
              { label: 'Store MIN Slip', value: req.issuedSlipNo || 'Pending Issue', mono: true, tone: req.issuedSlipNo ? 'default' : 'amber' },
              { label: 'Demand Date', value: formatDateDDMMYYYY(req.date), mono: true },
              { label: 'Demand Time', value: req.time || '-', mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer / Party', value: req.customer },
              { label: 'Priority', value: shortPriority, tone: priorityTone },
              { label: 'Plant Unit', value: req.plant }
            ]}
            tableTitle={`Demanded Materials (${rows.length})`}
            columns={columns}
            rows={rows}
            footerSummaryRows={[
              {
                label: req.status === 'Partially Issued' ? 'Pending Floor Balance' : 'Total Demanded Quantity',
                qty: displayTotalQty.toLocaleString('en-IN'),
                unit: req.uom,
                highlighted: true
              }
            ]}
            signoffs={[
              { label: 'Raised By (Production)', value: req.requestedBy },
              ...(req.storeInchargeName ? [{ label: 'Issued By (Store)', value: req.storeInchargeName }] : [])
            ]}
            remarks={!isAutoGeneratedRemarks ? req.productionRemarks : undefined}
            actions={
              canIssue && isStoreIncharge
                ? [
                    {
                      label: req.status === 'Partially Issued' ? 'Transfer Balance to Floor' : 'Review & Transfer to Floor',
                      icon: <ArrowRightLeft className="w-3.5 h-3.5" />,
                      variant: 'gold',
                      onClick: () => {
                        setSelectedMrnForView(null);
                        setSelectedMrnForWizard(req);
                        setShowIssueWizard(true);
                      }
                    }
                  ]
                : []
            }
          >
            {groupedPainters.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                    Painter-Wise Allocation ({groupedPainters.length} Painter{groupedPainters.length > 1 ? 's' : ''})
                  </span>
                </div>
                <div className="border border-[#ececec] rounded-[16px] divide-y divide-[#ececec] bg-[#fafafb]">
                  {groupedPainters.map(gp => (
                    <div key={gp.painterKey} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-[#17191c]">
                        <strong>{gp.painterName}</strong>
                        <span className="text-[#777b86] font-mono ml-1.5">({gp.boothLabel})</span>
                        {gp.partyBreakdownLabel && (
                          <span className="text-[#777b86] ml-2">
                            • <strong className="text-[#8a6521]">{gp.partyBreakdownLabel}</strong>
                          </span>
                        )}
                      </div>
                      {gp.companyMaterials.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {gp.companyMaterials.map((cm, cmi) => (
                            <span key={cmi} className="px-2 py-0.5 rounded-full bg-white border border-[#dcdfe4] text-[10px] font-mono text-[#17191c]">
                              {cm.materialName}: <strong className="text-[#8a6521]">{cm.qty} {cm.uom}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </RecordDetailsModal>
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
              ? { label: 'Gate Cleared', tone: 'emerald' as const }
              : { label: 'Dispatched', tone: 'blue' as const };

        const columns: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR', align: 'center', widthClass: 'w-12', mono: true, emphasis: 'muted' },
          { key: 'model', label: 'MODEL / PART NAME', align: 'left' },
          { key: 'code', label: 'PART CODE', align: 'left', widthClass: 'w-28', mono: true },
          { key: 'boxes', label: 'BOX NO.', align: 'left', widthClass: 'w-28', mono: true },
          { key: 'packed', label: 'PACKED OK', align: 'right', widthClass: 'w-24', mono: true },
          { key: 'dispatched', label: 'DISPATCHED', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'gold' },
          { key: 'balance', label: 'FG BALANCE', align: 'right', widthClass: 'w-24', mono: true, emphasis: 'emerald' }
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
              { label: 'PDI Status', value: pdiCleared ? 'Cleared' : 'Awaiting PDI', tone: pdiCleared ? 'emerald' : 'amber' },
              { label: 'Gate Out Pass', value: slip.gateOutwardPassNo || (dispQty > 0 ? 'Pending Gate' : 'In FG Store'), mono: Boolean(slip.gateOutwardPassNo) }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer / Party', value: slip.customer },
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
            actions={[
              ...(fgBal > 0 && isStoreIncharge
                ? [
                    {
                      label: 'Dispatch FG',
                      icon: <Truck className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        dispatchFgStockFromPacking(slip.slipNo, fgBal);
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
                : [])
            ]}
          />
        );
      })()}
    </div>
  );
};
