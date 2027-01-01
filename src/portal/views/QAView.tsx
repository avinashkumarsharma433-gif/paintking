import React, { useState, useEffect, useMemo, useRef } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { 
  CheckCircle2, 
  Plus, 
  Gauge, 
  Activity, 
  Layers, 
  X,
  Sparkles,
  Search,
  Check,
  AlertTriangle,
  Download,
  Eye,
  FileText,
  Package,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  Printer,
  ShieldCheck,
  Clock,
  Truck,
  ChevronRight,
  Trash2,
  Mail,
  Pencil
} from 'lucide-react';
import { 
  IQCInspectionRecord, 
  IQCAspectItem, 
  IQCVerifiedItem, 
  InwardMaterialLineItem,
  IPQCRecord, 
  FPARecord,
  FinalQualityRelease, 
  MaterialInwardRecord, 
  JobCard,
  resolveJobCardInwardParts,
  computeIqcSamplingSummary,
  formatIqcPercent,
  getProcessStageOrderRank
} from '../types/portalTypes';
import { CustomSelect } from '../components/CustomSelect';
import { PKDropdown } from '../components/PKDropdown';
import { PaintkingDatePicker } from '../components/PaintkingDatePicker';
import { InwardCorrectionHistoryPanel } from '../components/InwardCorrectionHistoryPanel';
import { downloadStandardIQCPdf, downloadStandardIPQCPdf, downloadStandardFPAPdf, downloadStandardOqcPdf, downloadStandardPdiPdf, formatDateDDMMYYYY, formatUnitBreakdown, resolveJobCardTraceability } from '../utils/pdfStandardHeader';
import { QCBusinessDetailsCard, buildProductionQcBusinessProps } from '../components/QCBusinessDetailsCard';
import { UniversalEmailModal } from '../components/UniversalEmailModal';
import { IPQCModal, getDefaultActiveSlotKey, TIME_SLOTS } from '../components/IPQCModal';
import { FPAModal } from '../components/FPAModal';
import { OQCModal } from '../components/OQCModal';
import { PDIModal } from '../components/PDIModal';
import { DefectPhotoReasonRow, DefectEvidenceGallery, defectPhotoMapToItems } from '../components/DefectPhotoReasonRow';
import { composeIqcEmailDraft, EmailDispatchPayload } from '../utils/emailDispatchEngine';
import { buildInwardFieldDiffs, formatMaterialOwnership, formatPainterName, getAllowedQaGates, getInwardCorrectionAccess, isStaffWorkflowMode, matchesPlant, PORTAL_UNIT_OPTIONS, resolveSignerName } from '../utils/portalAuth';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from '../components/ListFilterBar';
import { UnreadRecordDot, useSeenRecords } from '../components/UnreadRecordDot';
import {
  RecordDetailsModal,
  RecordDetailTableColumn,
  RecordDetailTableRow,
  RecordDetailFooterRow
} from '../components/RecordDetailsModal';

export const QAView: React.FC = () => {
  const { 
    fpaRecords, 
    createFPARecord, 
    ipqcRecords, 
    addIPQCRecord,
    iqcRecords,
    addIQCRecord,
    submitMasterIQCReport,
    correctMaterialInward,
    openSuperAdminDeleteConfirm,
    qualityReleases,
    addOQCRelease,
    approveOqcSignOff,
    recordQcOqcBatch,
    submitPdiClearance,
    jobCards,
    painterAssignments,
    assignmentMaterialLogs,
    stockBatches,
    paintMixing,
    grnList,
    universalJobs,
    materialInwardLogs,
    submitPreSprayIQC,
    submitFinalQA,
    materialRequisitions,
    activePlant,
    currentUser,
    activeSubTab: globalSubTab,
    setActiveSubTab: setGlobalSubTab
  } = usePortalStore();

  const allowedQaGates = useMemo(() => getAllowedQaGates(currentUser), [currentUser]);
  const firstAllowedQaGate = allowedQaGates[0] || 'IQC';

  const isQaSubTabPermitted = (tab: string): boolean => {
    if (tab === 'UNIVERSAL_IQC') return allowedQaGates.includes('IQC');
    if (tab === 'UNIVERSAL_QA') return allowedQaGates.includes('OQC') || allowedQaGates.includes('PDI');
    return (allowedQaGates as string[]).includes(tab);
  };

  const [activeSubTab, setActiveSubTab] = useState<'IQC' | 'FPA' | 'IPQC' | 'OQC' | 'PDI' | 'UNIVERSAL_IQC' | 'UNIVERSAL_QA'>(() => {
    const initialGates = getAllowedQaGates(currentUser);
    const defaultGate = initialGates[0] || 'IQC';
    if (
      (globalSubTab === 'FPA' ||
        globalSubTab === 'IPQC' ||
        globalSubTab === 'OQC' ||
        globalSubTab === 'PDI') &&
      initialGates.includes(globalSubTab)
    ) {
      return globalSubTab;
    }
    if (globalSubTab === 'UNIVERSAL_IQC' && initialGates.includes('IQC')) return 'UNIVERSAL_IQC';
    if (globalSubTab === 'UNIVERSAL_QA' && (initialGates.includes('OQC') || initialGates.includes('PDI'))) {
      return 'UNIVERSAL_QA';
    }
    if ((globalSubTab === 'IQC' || globalSubTab === 'PENDING' || globalSubTab === 'COMPLETED') && initialGates.includes('IQC')) {
      return 'IQC';
    }
    if (currentUser.role === 'FPA_IPQC_INSPECTOR' && initialGates.includes('FPA')) return 'FPA';
    if (currentUser.role === 'OQC_PDI_INSPECTOR' && initialGates.includes('OQC')) return 'OQC';
    return defaultGate;
  });
  const [iqcViewTab, setIqcViewTab] = useState<'PENDING' | 'COMPLETED'>(() =>
    globalSubTab === 'COMPLETED' ? 'COMPLETED' : 'PENDING'
  );

  useEffect(() => {
    if ((globalSubTab === 'PENDING' || globalSubTab === 'COMPLETED') && allowedQaGates.includes('IQC')) {
      setIqcViewTab(globalSubTab);
      setActiveSubTab('IQC');
    } else if (globalSubTab === 'IQC' && allowedQaGates.includes('IQC')) {
      setIqcViewTab('PENDING');
      setActiveSubTab('IQC');
    } else if (
      (globalSubTab === 'FPA' ||
        globalSubTab === 'IPQC' ||
        globalSubTab === 'OQC' ||
        globalSubTab === 'PDI' ||
        globalSubTab === 'UNIVERSAL_IQC' ||
        globalSubTab === 'UNIVERSAL_QA') &&
      isQaSubTabPermitted(globalSubTab)
    ) {
      setActiveSubTab(globalSubTab);
    } else if (allowedQaGates.length > 0 && !isQaSubTabPermitted(activeSubTab)) {
      setActiveSubTab(firstAllowedQaGate);
    }
  }, [globalSubTab, allowedQaGates, firstAllowedQaGate]);

  type QaTabKey = 'IQC' | 'FPA' | 'IPQC' | 'OQC' | 'PDI';
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filtersByTab, setFiltersByTab] = useState<Record<QaTabKey, ListFilterState>>({
    IQC: { ...DEFAULT_LIST_FILTERS },
    FPA: { ...DEFAULT_LIST_FILTERS },
    IPQC: { ...DEFAULT_LIST_FILTERS },
    OQC: { ...DEFAULT_LIST_FILTERS },
    PDI: { ...DEFAULT_LIST_FILTERS }
  });
  const activeFilterKey: QaTabKey =
    activeSubTab === 'UNIVERSAL_IQC' || activeSubTab === 'UNIVERSAL_QA' ? 'IQC' : activeSubTab;
  const activeFilters = filtersByTab[activeFilterKey];
  const activeFilterCount = countActiveFilters(activeFilters);
  const setActiveFilters = (next: ListFilterState) => {
    setFiltersByTab(prev => ({ ...prev, [activeFilterKey]: next }));
  };
  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setActiveFilters({ ...DEFAULT_LIST_FILTERS });
  };

  const [fpaViewTab, setFpaViewTab] = useState<'PENDING' | 'COMPLETED'>('PENDING');
  const [ipqcViewTab, setIpqcViewTab] = useState<'PENDING' | 'COMPLETED'>('PENDING');
  const [oqcViewTab, setOqcViewTab] = useState<'PENDING' | 'COMPLETED'>('PENDING');
  const [oqcEdits, setOqcEdits] = useState<
    Record<string, { okQty: number; reworkQty: number; scrapQty: number; defectReason: string }>
  >(() => readFormDraft<{ oqcEdits?: Record<string, { okQty: number; reworkQty: number; scrapQty: number; defectReason: string }> }>('qa_batch_oqc::state')?.oqcEdits || {});
  const [oqcVisualChecks, setOqcVisualChecks] = useState<Record<string, Record<string, 'Pass' | 'Fail'>>>({});
  const [oqcBatchDefectPhotosByJc, setOqcBatchDefectPhotosByJc] = useState<
    Record<string, Record<string, { reason?: string; photoUrl?: string }>>
  >(() => readFormDraft<{ oqcBatchDefectPhotosByJc?: Record<string, Record<string, { reason?: string; photoUrl?: string }>> }>('qa_batch_oqc::state')?.oqcBatchDefectPhotosByJc || {});
  const [uploadingDefectKeys, setUploadingDefectKeys] = useState<Record<string, boolean>>({});
  const isAnyDefectUploading = Object.values(uploadingDefectKeys).some(Boolean);
  const [oqcManualDeltaByJc, setOqcManualDeltaByJc] = useState<
    Record<
      string,
      {
        enabled: boolean;
        masterL: string;
        masterA: string;
        masterB: string;
        L: string;
        a: string;
        b: string;
        deltaE: string;
      }
    >
  >(() => readFormDraft<{ oqcManualDeltaByJc?: Record<string, { enabled: boolean; masterL: string; masterA: string; masterB: string; L: string; a: string; b: string; deltaE: string }> }>('qa_batch_oqc::state')?.oqcManualDeltaByJc || {});
  const [selectedOqcRowKeys, setSelectedOqcRowKeys] = useState<Record<string, boolean>>(
    () => readFormDraft<{ selectedOqcRowKeys?: Record<string, boolean> }>('qa_batch_oqc::state')?.selectedOqcRowKeys || {}
  );
  const [activeOqcGroupJcNo, setActiveOqcGroupJcNo] = useState<string | null>(null);
  const [oqcBatchStep, setOqcBatchStep] = useState<1 | 2>(1);
  const [oqcToastMsg, setOqcToastMsg] = useState<string | null>(null);

  useEffect(() => {
    writeFormDraft('qa_batch_oqc::state', {
      oqcEdits,
      oqcBatchDefectPhotosByJc,
      oqcManualDeltaByJc,
      selectedOqcRowKeys,
    });
  }, [oqcEdits, oqcBatchDefectPhotosByJc, oqcManualDeltaByJc, selectedOqcRowKeys]);

  const [pdiViewTab, setPdiViewTab] = useState<'PENDING' | 'COMPLETED'>('PENDING');

  const matchesQaCommonFilter = (
    party: string | undefined,
    date: string | undefined,
    statusVal: string | undefined,
    f: ListFilterState
  ) => {
    if (f.party !== 'ALL' && (party || '').trim() !== f.party) return false;
    if (!matchesDateRange(date, f.fromDate, f.toDate)) return false;
    if (f.status !== 'ALL' && (statusVal || '').trim() !== f.status) return false;
    return true;
  };

  const pendingInwards = materialInwardLogs.filter(inw => matchesPlant(inw.plant, activePlant) && (!inw.iqcStatus || inw.iqcStatus === 'Pending'));
  const completedInwards = materialInwardLogs.filter(inw => matchesPlant(inw.plant, activePlant) && (inw.iqcStatus && inw.iqcStatus !== 'Pending'));

  const matchesPendingInwardFilters = (inw: MaterialInwardRecord, f: ListFilterState, rawQ: string) => {
    if (!matchesQaCommonFilter(inw.partyName, inw.receivingDate || inw.date, inw.iqcStatus || 'Pending', f)) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      inw.srNo?.toLowerCase().includes(q) ||
      inw.partyName?.toLowerCase().includes(q) ||
      inw.challanNo?.toLowerCase().includes(q) ||
      inw.vehicleNo?.toLowerCase().includes(q) ||
      inw.descriptionOfMaterial?.toLowerCase().includes(q)
    );
  };

  const matchesIqcRecordFilters = (rec: IQCInspectionRecord, f: ListFilterState, rawQ: string) => {
    const vendor = rec.vendorCustomer || rec.supplierCustomer || '';
    if (!matchesQaCommonFilter(vendor, rec.date, rec.status, f)) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      rec.reportNo?.toLowerCase().includes(q) ||
      vendor.toLowerCase().includes(q) ||
      rec.invoiceChallanNo?.toLowerCase().includes(q) ||
      (rec.partComponent || rec.partCode || '').toLowerCase().includes(q) ||
      (rec.partDescription || '').toLowerCase().includes(q) ||
      (rec.batchNo || '').toLowerCase().includes(q)
    );
  };

  const filteredPendingInwards = pendingInwards.filter(inw =>
    matchesPendingInwardFilters(inw, filtersByTab.IQC, searchQuery)
  );

  const filteredIqcRecords = iqcRecords
    .filter(rec => matchesPlant(rec.plant, activePlant))
    .filter(rec => matchesIqcRecordFilters(rec, filtersByTab.IQC, searchQuery));

  useEffect(() => {
    if (!globalSubTab && !isQaSubTabPermitted(activeSubTab)) {
      setActiveSubTab(firstAllowedQaGate);
    }
  }, [globalSubTab, allowedQaGates, firstAllowedQaGate, activeSubTab]);

  // Modal Visibility States
  const [showUniversalIqcModal, setShowUniversalIqcModal] = useState<boolean>(false);
  const [showUniversalQaModal, setShowUniversalQaModal] = useState<boolean>(false);
  const [selectedUniversalJobId, setSelectedUniversalJobId] = useState<string>('');

  // Form states for Universal Pre-Spray IQC
  const [uniIqcForm, setUniIqcForm] = useState({
    jobId: '',
    approvedPcs: 0,
    rejectedPcs: 0,
    notes: 'Pre-spray substrate inspected. Surface clean, zero cracks or sink marks.'
  });

  // Form states for Universal Final QA Gate
  const [uniQaForm, setUniQaForm] = useState({
    jobId: '',
    deltaE: 0.38,
    adhesionPass: true,
    finalPassedQty: 0,
    notes: 'Spectrophotometer ΔE ≤ 0.70 and ASTM 5B Cross-Cut Adhesion 100% compliant. Cleared for billing.'
  });

  const [showFpaModal, setShowFpaModal] = useState<boolean>(false);
  const [selectedJcForFpa, setSelectedJcForFpa] = useState<JobCard | null>(null);
  const [selectedJcForIpqc, setSelectedJcForIpqc] = useState<JobCard | null>(null);

  const pendingFpaJobs = React.useMemo(() => {
    return jobCards.filter(j => {
      if (!matchesPlant(j.plant, activePlant)) return false;
      const isClosed = j.status === 'Completed' || j.status === 'Closed' || j.status === 'Target Met';
      if (isClosed) return false;
      const alreadyApproved = fpaRecords.some(f => f.jobCardNo === j.jobCardNo && f.overallResult === 'Approved');
      if (alreadyApproved) return false;

      // Filter out job cards where store has NOT issued any material yet (Strict Gate 2 Requirement)
      const matchingReq = materialRequisitions.find(r => r.jobCardNo === j.jobCardNo);
      const isMaterialIssued = Boolean(
        (matchingReq && (matchingReq.issuedSlipNo || matchingReq.status === 'Dispatched by Store' || matchingReq.status === 'Partially Issued' || (matchingReq.issuedBatchLines && matchingReq.issuedBatchLines.length > 0))) ||
        j.linkedMinNo ||
        j.paintBatch ||
        (j.issuedMaterials && j.issuedMaterials.some(m => m.batchNo || (m.batchLines && m.batchLines.length > 0)))
      );

      return isMaterialIssued;
    });
  }, [jobCards, fpaRecords, materialRequisitions, activePlant]);
  const fpaPendingCount = pendingFpaJobs.length;

  // Gate 3: Active floor line audits (Strictly Open/In-Process Job Cards)
  const activeIpqcJobs = React.useMemo(() => {
    return jobCards.filter(j => {
      if (!matchesPlant(j.plant, activePlant)) return false;
      const isClosed = j.status === 'Completed' || j.status === 'Closed' || j.status === 'Target Met';
      return !isClosed;
    });
  }, [jobCards, activePlant]);

  const OQC_VISUAL_PARAM_NAMES = [
    'Damage',
    'Scratch',
    'Sink Mark',
    'Short fill',
    'Bubble',
    'Pin Mark',
    'Dust Spot',
    'Over Paint',
    'Paint Missing',
    'Colour',
    'Overall Finishing'
  ] as const;

  const OQC_DEFECT_REASONS = [
    'Dust Spot / Air Lint',
    'Scratch / Handling Scuff',
    'Paint Missing / Thin Coat',
    'Over Paint / Run / Sagging',
    'Bubble / Pinhole',
    'Shade Variation vs Master',
    'Mould / Substrate Damage (Scrap)'
  ];

  // Expand every Production-completed Model ready for QC Manager OQC (Haridwar direct + Mumbai reported)
  const readyOqcModelRows = React.useMemo(() => {
    const plantReleases = qualityReleases.filter(r => matchesPlant(r.plant, activePlant));
    const rows: Array<{
      rowKey: string;
      jobCardNo: string;
      woNo: string;
      customer: string;
      assignmentId?: string;
      partCode: string;
      partDescription: string;
      color: string;
      painter: string;
      paintBatch: string;
      prodOkQty: number;
      alreadyOqcQty: number;
      readyForOqcQty: number;
      jobCardRef: JobCard;
    }> = [];

    jobCards
      .filter(jc => matchesPlant(jc.plant, activePlant))
      .forEach(jc => {
        const jcAssignments = painterAssignments.filter(
          a => a.masterJobCardNo === jc.jobCardNo || a.masterJobCardId === jc.jobCardNo
        );

        const getAlreadyCheckedForPart = (asgId?: string, pCode?: string, shade?: string) => {
          let total = 0;
          plantReleases.forEach(r => {
            if (r.jobCardNo !== jc.jobCardNo && r.woNo !== jc.woNo && r.woNo !== jc.jobCardNo) return;
            if (r.oqcCheckedItems && r.oqcCheckedItems.length > 0) {
              r.oqcCheckedItems.forEach(it => {
                const matchAsg = asgId && it.assignmentId ? it.assignmentId === asgId : it.partCode === pCode && (!shade || it.color === shade);
                if (matchAsg) total += (it.passedOkQty || 0) + (it.scrapQty || 0);
              });
            } else if (r.partCode === pCode && (!shade || r.color === shade)) {
              total += (r.passedQty || 0) + (r.rejectedQty || 0);
            }
          });
          return total;
        };

        if (jcAssignments.length > 0) {
          // Only the final assigned coating stage per model+shade enters OQC (prevents 2x/3x counting across Primer -> Basecoat -> Top Coat)
          const byModelShade = new Map<string, typeof jcAssignments>();
          jcAssignments.forEach(asg => {
            const pCodeKey = (asg.partCode || jc.partCode || 'PART').trim().toLowerCase();
            const pDescKey = (asg.partDescription || jc.partDescription || '').trim().toLowerCase();
            const shadeKey = (asg.colorShade || jc.color || 'Standard Shade').trim().toLowerCase();
            const mKey = `${pCodeKey}__${pDescKey}__${shadeKey}`;
            const list = byModelShade.get(mKey) || [];
            list.push(asg);
            byModelShade.set(mKey, list);
          });

          const finalStageAssignments: typeof jcAssignments = [];
          byModelShade.forEach(list => {
            const activeList = list.some(a => a.status !== 'Expired')
              ? list.filter(a => a.status !== 'Expired' || Number(a.actualCompletedQty || 0) > 0)
              : list;
            const recognizedRanks = activeList
              .map(a => getProcessStageOrderRank(a.processStage))
              .filter(r => r < 99);
            if (recognizedRanks.length === 0) {
              finalStageAssignments.push(...activeList);
              return;
            }
            const maxRank = Math.max(...recognizedRanks);
            finalStageAssignments.push(
              ...activeList.filter(a => getProcessStageOrderRank(a.processStage) === maxRank)
            );
          });

          finalStageAssignments.forEach(asg => {
            const prodOkQty = asg.actualCompletedQty || 0;
            const pCode = asg.partCode || jc.partCode || 'PART';
            const shade = asg.colorShade || jc.color || 'Standard Shade';
            const alreadyOqcQty = getAlreadyCheckedForPart(asg.id, pCode, shade);
            const readyForOqcQty = Math.max(0, prodOkQty - alreadyOqcQty);
            if (readyForOqcQty > 0) {
              rows.push({
                rowKey: `OQC:ASG:${asg.id}`,
                jobCardNo: jc.jobCardNo,
                woNo: jc.woNo || jc.jobCardNo,
                customer: jc.customer,
                assignmentId: asg.id,
                partCode: pCode,
                partDescription: asg.partDescription || jc.partDescription || pCode,
                color: shade,
                painter: formatPainterName(asg.painterName),
                paintBatch:
                  ipqcRecords.find(ip => ip.jobCardNo === jc.jobCardNo || ip.woNo === jc.woNo)?.paintBatchNumber ||
                  fpaRecords.find(f => f.jobCardNo === jc.jobCardNo || f.woNo === jc.woNo)?.paintBatch ||
                  'BAT-STD',
                prodOkQty,
                alreadyOqcQty,
                readyForOqcQty,
                jobCardRef: jc
              });
            }
          });
        } else if ((jc.goodQty || 0) > 0) {
          const parts = resolveJobCardInwardParts(jc, materialInwardLogs);
          const list = parts.length > 0 ? parts : [{ partCode: jc.partCode || 'PART', partDescription: jc.partDescription || 'Painted Component', targetQty: jc.goodQty || 0 }];
          list.forEach((p, idx) => {
            const partOk = list.length === 1 ? (jc.goodQty || 0) : Math.min(jc.goodQty || 0, p.targetQty);
            const alreadyOqcQty = getAlreadyCheckedForPart(undefined, p.partCode, jc.color);
            const readyForOqcQty = Math.max(0, partOk - alreadyOqcQty);
            if (readyForOqcQty > 0) {
              rows.push({
                rowKey: `OQC:JC:${jc.jobCardNo}:${idx}:${p.partCode}`,
                jobCardNo: jc.jobCardNo,
                woNo: jc.woNo || jc.jobCardNo,
                customer: jc.customer,
                partCode: p.partCode,
                partDescription: p.partDescription,
                color: jc.color || 'Standard Shade',
                painter: formatPainterName(jc.assignedPainterName || jc.painterName, 'Production Floor'),
                paintBatch: 'BAT-STD',
                prodOkQty: partOk,
                alreadyOqcQty,
                readyForOqcQty,
                jobCardRef: jc
              });
            }
          });
        }
      });

    return rows;
  }, [jobCards, painterAssignments, qualityReleases, materialInwardLogs, ipqcRecords, fpaRecords, activePlant]);

  const matchesReadyOqcRowFilters = (
    r: (typeof readyOqcModelRows)[number],
    f: ListFilterState,
    rawQ: string
  ) => {
    if (!matchesQaCommonFilter(r.customer, r.jobCardRef.createdAt || r.jobCardRef.deadlineDate, r.jobCardRef.status, f)) {
      return false;
    }
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      r.jobCardNo.toLowerCase().includes(q) ||
      r.customer.toLowerCase().includes(q) ||
      r.partDescription.toLowerCase().includes(q) ||
      r.partCode.toLowerCase().includes(q) ||
      r.color.toLowerCase().includes(q)
    );
  };

  const filteredReadyOqcModelRows = React.useMemo(
    () => readyOqcModelRows.filter(r => matchesReadyOqcRowFilters(r, filtersByTab.OQC, searchQuery)),
    [readyOqcModelRows, filtersByTab.OQC, searchQuery]
  );

  const groupedReadyOqcByJobCard = React.useMemo(() => {
    const map = new Map<
      string,
      {
        jobCardNo: string;
        woNo: string;
        customer: string;
        jobCardRef: JobCard;
        rows: typeof filteredReadyOqcModelRows;
        totalReady: number;
      }
    >();
    filteredReadyOqcModelRows.forEach(r => {
      const existing = map.get(r.jobCardNo);
      if (existing) {
        existing.rows.push(r);
        existing.totalReady += r.readyForOqcQty;
      } else {
        map.set(r.jobCardNo, {
          jobCardNo: r.jobCardNo,
          woNo: r.woNo,
          customer: r.customer,
          jobCardRef: r.jobCardRef,
          rows: [r],
          totalReady: r.readyForOqcQty
        });
      }
    });
    return Array.from(map.values());
  }, [filteredReadyOqcModelRows]);

  const getOqcRowEdit = (r: { rowKey: string; readyForOqcQty: number }) => {
    return (
      oqcEdits[r.rowKey] || {
        okQty: r.readyForOqcQty,
        reworkQty: 0,
        scrapQty: 0,
        defectReason: OQC_DEFECT_REASONS[0]
      }
    );
  };

  const updateOqcRowCounts = (
    r: { rowKey: string; readyForOqcQty: number },
    field: 'ok' | 'rework' | 'scrap',
    rawVal: number
  ) => {
    const val = Math.max(0, isNaN(rawVal) ? 0 : rawVal);
    const maxCap = r.readyForOqcQty;
    const prev = getOqcRowEdit(r);
    let okQty = prev.okQty;
    let reworkQty = prev.reworkQty;
    let scrapQty = prev.scrapQty;
    if (field === 'ok') {
      okQty = Math.min(maxCap, val);
      const rem = Math.max(0, maxCap - okQty);
      scrapQty = Math.min(prev.scrapQty, rem);
      reworkQty = Math.max(0, rem - scrapQty);
    } else if (field === 'rework') {
      const maxRw = Math.max(0, maxCap - prev.scrapQty);
      reworkQty = Math.min(maxRw, val);
      okQty = Math.max(0, maxCap - reworkQty - prev.scrapQty);
    } else {
      const maxSc = Math.max(0, maxCap - prev.reworkQty);
      scrapQty = Math.min(maxSc, val);
      okQty = Math.max(0, maxCap - prev.reworkQty - scrapQty);
    }
    setOqcEdits(curr => ({
      ...curr,
      [r.rowKey]: { okQty, reworkQty, scrapQty, defectReason: prev.defectReason }
    }));
  };

  const pendingOqcJobs = React.useMemo(() => {
    return jobCards.filter(j => {
      if (!matchesPlant(j.plant, activePlant)) return false;
      const hasGoodOutput = (j.goodQty || 0) > 0;
      const isAlreadyOqc = qualityReleases.some(r => (r.woNo === j.jobCardNo || r.woNo === j.woNo || r.releaseId.includes(j.jobCardNo)) && r.oqcStatus === 'Accepted');
      return hasGoodOutput && !isAlreadyOqc;
    });
  }, [jobCards, qualityReleases, activePlant]);
  const oqcPendingCount = readyOqcModelRows.length > 0 ? readyOqcModelRows.length : pendingOqcJobs.length;

  const pendingPdiReleases = React.useMemo(() => {
    return qualityReleases.filter(r => matchesPlant(r.plant, activePlant) && r.oqcStatus === 'Accepted' && r.pdiStatus !== 'Cleared for Invoicing');
  }, [qualityReleases, activePlant]);
  const pdiPendingCount = pendingPdiReleases.length;

  const clearedPdiReleases = React.useMemo(() => {
    return qualityReleases.filter(r => matchesPlant(r.plant, activePlant) && r.pdiStatus === 'Cleared for Invoicing');
  }, [qualityReleases, activePlant]);

  const matchesJobCardGateFilter = (j: JobCard, f: ListFilterState, rawQ: string) => {
    if (!matchesQaCommonFilter(j.customer, j.createdAt || j.deadlineDate, j.status, f)) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      j.jobCardNo.toLowerCase().includes(q) ||
      (j.customer || '').toLowerCase().includes(q) ||
      (j.partDescription || j.partCode || '').toLowerCase().includes(q) ||
      (j.color || '').toLowerCase().includes(q) ||
      (j.woNo || '').toLowerCase().includes(q) ||
      (j.boothNo || '').toLowerCase().includes(q)
    );
  };

  const matchesFpaReportFilter = (r: FPARecord, f: ListFilterState, rawQ: string) => {
    if (!matchesQaCommonFilter(r.customer, r.date, r.overallResult, f)) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      r.reportNo.toLowerCase().includes(q) ||
      (r.customer || '').toLowerCase().includes(q) ||
      (r.partCode || '').toLowerCase().includes(q) ||
      (r.jobCardNo || '').toLowerCase().includes(q) ||
      (r.color || '').toLowerCase().includes(q) ||
      (r.painter || '').toLowerCase().includes(q)
    );
  };

  const matchesQualityReleaseFilter = (
    r: FinalQualityRelease,
    f: ListFilterState,
    rawQ: string,
    statusVal: string | undefined
  ) => {
    if (!matchesQaCommonFilter(r.customer, r.date, statusVal, f)) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      r.releaseId.toLowerCase().includes(q) ||
      (r.customer || '').toLowerCase().includes(q) ||
      (r.woNo || '').toLowerCase().includes(q) ||
      (r.partCode || '').toLowerCase().includes(q) ||
      (r.color || '').toLowerCase().includes(q)
    );
  };

  const filteredPendingFpaJobs = pendingFpaJobs.filter(j =>
    matchesJobCardGateFilter(j, filtersByTab.FPA, searchQuery)
  );

  const filteredFpaRecords = fpaRecords
    .filter(r => matchesPlant(r.plant, activePlant))
    .filter(r => matchesFpaReportFilter(r, filtersByTab.FPA, searchQuery));

  const filteredActiveIpqcJobs = activeIpqcJobs.filter(j =>
    matchesJobCardGateFilter(j, filtersByTab.IPQC, searchQuery)
  );

  // Group completed IPQC reports by Job Card
  const groupedIpqcJobCards = React.useMemo(() => {
    const map = new Map<string, {
      jobCardNo: string;
      customer: string;
      woNo?: string;
      partDescription?: string;
      partCode?: string;
      color?: string;
      booth?: string;
      painter?: string;
      reports: IPQCRecord[];
      latestDate?: string;
    }>();

    // First populate from existing IPQC records
    ipqcRecords
      .filter(rec => matchesPlant(rec.plant, activePlant))
      .forEach(rec => {
      const jcKey = rec.jobCardNo || rec.woNo || rec.reportNo;
      if (!map.has(jcKey)) {
        map.set(jcKey, {
          jobCardNo: rec.jobCardNo || rec.woNo || 'JC-DIRECT',
          customer: rec.customer || 'OEM Client',
          woNo: rec.woNo || rec.workOrderNo || '',
          partDescription: rec.partDescription || '',
          partCode: rec.partCode || '',
          color: rec.color || '',
          booth: rec.booth || 'Booth #1',
          painter: rec.painter || 'Painter',
          reports: [],
          latestDate: rec.date
        });
      }
      const entry = map.get(jcKey)!;
      entry.reports.push(rec);
      if (rec.date && (!entry.latestDate || rec.date > entry.latestDate)) {
        entry.latestDate = rec.date;
      }
    });

    return Array.from(map.values());
  }, [ipqcRecords, activePlant]);

  const matchesGroupedIpqcFilter = (
    item: (typeof groupedIpqcJobCards)[number],
    f: ListFilterState,
    rawQ: string
  ) => {
    const latestStatus = item.reports[0]?.status;
    if (!matchesQaCommonFilter(item.customer, item.latestDate, latestStatus, f)) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      item.jobCardNo.toLowerCase().includes(q) ||
      (item.customer || '').toLowerCase().includes(q) ||
      (item.woNo || '').toLowerCase().includes(q) ||
      (item.partCode || '').toLowerCase().includes(q) ||
      (item.partDescription || '').toLowerCase().includes(q) ||
      (item.color || '').toLowerCase().includes(q) ||
      item.reports.some(r => r.reportNo.toLowerCase().includes(q) || (r.checkTime || '').toLowerCase().includes(q))
    );
  };

  const filteredGroupedIpqcJobCards = groupedIpqcJobCards.filter(item =>
    matchesGroupedIpqcFilter(item, filtersByTab.IPQC, searchQuery)
  );

  const filteredIpqcRecords = ipqcRecords
    .filter(r => matchesPlant(r.plant, activePlant))
    .filter(r => {
      if (!matchesQaCommonFilter(r.customer, r.date, r.status, filtersByTab.IPQC)) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.reportNo.toLowerCase().includes(q) ||
        (r.customer || '').toLowerCase().includes(q) ||
        (r.partCode || r.partDescription || '').toLowerCase().includes(q) ||
        (r.color || '').toLowerCase().includes(q) ||
        (r.painter || '').toLowerCase().includes(q)
      );
    });

  const filteredPendingOqcJobs = pendingOqcJobs.filter(j =>
    matchesJobCardGateFilter(j, filtersByTab.OQC, searchQuery)
  );

  const filteredQualityReleases = qualityReleases
    .filter(r => matchesPlant(r.plant, activePlant))
    .filter(r => matchesQualityReleaseFilter(r, filtersByTab.OQC, searchQuery, r.oqcStatus));

  const filteredPendingPdiReleases = pendingPdiReleases.filter(r =>
    matchesQualityReleaseFilter(r, filtersByTab.PDI, searchQuery, r.pdiStatus || 'Pending PDI Inspection')
  );

  const filteredClearedPdiReleases = clearedPdiReleases.filter(r =>
    matchesQualityReleaseFilter(r, filtersByTab.PDI, searchQuery, r.pdiStatus)
  );

  const collectParties = (names: (string | undefined)[]) =>
    Array.from(new Set(names.map(n => (n || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

  const getDraftMatchCount = (draft: ListFilterState): number => {
    if (activeSubTab === 'IQC') {
      return iqcViewTab === 'PENDING'
        ? pendingInwards.filter(inw => matchesPendingInwardFilters(inw, draft, searchQuery)).length
        : iqcRecords.filter(r => matchesPlant(r.plant, activePlant) && matchesIqcRecordFilters(r, draft, searchQuery)).length;
    }
    if (activeSubTab === 'FPA') {
      return fpaViewTab === 'PENDING'
        ? pendingFpaJobs.filter(j => matchesJobCardGateFilter(j, draft, searchQuery)).length
        : fpaRecords.filter(r => matchesPlant(r.plant, activePlant) && matchesFpaReportFilter(r, draft, searchQuery)).length;
    }
    if (activeSubTab === 'IPQC') {
      return ipqcViewTab === 'PENDING'
        ? activeIpqcJobs.filter(j => matchesJobCardGateFilter(j, draft, searchQuery)).length
        : groupedIpqcJobCards.filter(item => matchesGroupedIpqcFilter(item, draft, searchQuery)).length;
    }
    if (activeSubTab === 'OQC') {
      return oqcViewTab === 'PENDING'
        ? readyOqcModelRows.filter(r => matchesReadyOqcRowFilters(r, draft, searchQuery)).length
        : qualityReleases.filter(r => matchesPlant(r.plant, activePlant) && matchesQualityReleaseFilter(r, draft, searchQuery, r.oqcStatus)).length;
    }
    if (activeSubTab === 'PDI') {
      return pdiViewTab === 'PENDING'
        ? pendingPdiReleases.filter(r => matchesQualityReleaseFilter(r, draft, searchQuery, r.pdiStatus || 'Pending PDI Inspection')).length
        : clearedPdiReleases.filter(r => matchesQualityReleaseFilter(r, draft, searchQuery, r.pdiStatus)).length;
    }
    return 0;
  };

  const tabFilterConfig = useMemo(() => {
    if (activeSubTab === 'IQC') {
      const partyList = iqcViewTab === 'PENDING'
        ? pendingInwards.map(inw => inw.partyName)
        : iqcRecords.filter(r => matchesPlant(r.plant, activePlant)).map(r => r.vendorCustomer || r.supplierCustomer);
      return {
        title: iqcViewTab === 'PENDING' ? 'Filter Pending Inward Lots (IQC)' : 'Filter Completed IQC Reports',
        partyOptions: collectParties(partyList),
        partyLabel: 'Customer / Vendor',
        dateLabel: iqcViewTab === 'PENDING' ? 'Receiving Date Range' : 'Inspection Date Range',
        statusLabel: 'Inspection Status',
        statusOptions: iqcViewTab === 'PENDING'
          ? [{ value: 'Pending', label: 'Pending IQC' }]
          : [
              { value: 'Accepted', label: 'Accepted' },
              { value: 'Shortage Flagged', label: 'Shortage Flagged' },
              { value: 'Hold / Under Review', label: 'Hold / Under Review' },
              { value: 'Rejected', label: 'Rejected' }
            ]
      };
    }
    if (activeSubTab === 'FPA') {
      const partyList = fpaViewTab === 'PENDING'
        ? pendingFpaJobs.map(j => j.customer)
        : fpaRecords.filter(r => matchesPlant(r.plant, activePlant)).map(r => r.customer);
      return {
        title: fpaViewTab === 'PENDING' ? 'Filter Pending Golden Parts (FPA)' : 'Filter Completed FPA Reports',
        partyOptions: collectParties(partyList),
        partyLabel: 'Customer',
        dateLabel: 'Date Range',
        statusLabel: 'Gate 1 Result',
        statusOptions: fpaViewTab === 'PENDING'
          ? [
              { value: 'Open', label: 'Open' },
              { value: 'In Process', label: 'In Process' }
            ]
          : [
              { value: 'Approved', label: 'Approved' },
              { value: 'Hold', label: 'Hold' },
              { value: 'Rejected', label: 'Rejected' }
            ]
      };
    }
    if (activeSubTab === 'IPQC') {
      const partyList = ipqcViewTab === 'PENDING'
        ? activeIpqcJobs.map(j => j.customer)
        : groupedIpqcJobCards.map(g => g.customer);
      return {
        title: ipqcViewTab === 'PENDING' ? 'Filter Active Line Audits (IPQC)' : 'Filter Completed IPQC Job Cards',
        partyOptions: collectParties(partyList),
        partyLabel: 'Customer',
        dateLabel: 'Audit Date Range',
        statusLabel: 'Status',
        statusOptions: []
      };
    }
    if (activeSubTab === 'OQC') {
      const partyList = oqcViewTab === 'PENDING'
        ? readyOqcModelRows.map(r => r.customer)
        : qualityReleases.filter(r => matchesPlant(r.plant, activePlant)).map(r => r.customer);
      return {
        title: oqcViewTab === 'PENDING' ? 'Filter Ready OQC Lots' : 'Filter Certified OQC Reports',
        partyOptions: collectParties(partyList),
        partyLabel: 'Customer',
        dateLabel: 'Inspection Date Range',
        statusLabel: 'OQC Release Status',
        statusOptions: oqcViewTab === 'PENDING'
          ? []
          : [
              { value: 'Accepted', label: 'Accepted' },
              { value: 'Hold', label: 'Hold' },
              { value: 'Rejected', label: 'Rejected' }
            ]
      };
    }
    return {
      title: pdiViewTab === 'PENDING' ? 'Filter Ready PDI Consignments' : 'Filter Cleared PDI Certificates',
      partyOptions: collectParties(
        (pdiViewTab === 'PENDING' ? pendingPdiReleases : clearedPdiReleases).map(r => r.customer)
      ),
      partyLabel: 'Customer',
      dateLabel: 'Dispatch Date Range',
      statusLabel: 'PDI Status',
      statusOptions: []
    };
  }, [
    activeSubTab,
    iqcViewTab,
    fpaViewTab,
    ipqcViewTab,
    oqcViewTab,
    pdiViewTab,
    pendingInwards,
    iqcRecords,
    pendingFpaJobs,
    fpaRecords,
    activeIpqcJobs,
    groupedIpqcJobCards,
    readyOqcModelRows,
    qualityReleases,
    pendingPdiReleases,
    clearedPdiReleases,
    activePlant
  ]);

  const getQaTabTitleSummary = () => {
    if (activeSubTab === 'IQC') {
      return iqcViewTab === 'PENDING'
        ? `${filteredPendingInwards.length} Pending IQC Lot${filteredPendingInwards.length === 1 ? '' : 's'}`
        : `${filteredIqcRecords.length} IQC Report${filteredIqcRecords.length === 1 ? '' : 's'}`;
    }
    if (activeSubTab === 'FPA') {
      return fpaViewTab === 'PENDING'
        ? `${filteredPendingFpaJobs.length} Pending FPA Job${filteredPendingFpaJobs.length === 1 ? '' : 's'}`
        : `${filteredFpaRecords.length} FPA Report${filteredFpaRecords.length === 1 ? '' : 's'}`;
    }
    if (activeSubTab === 'IPQC') {
      return ipqcViewTab === 'PENDING'
        ? `${filteredActiveIpqcJobs.length} Active Line${filteredActiveIpqcJobs.length === 1 ? '' : 's'}`
        : `${filteredGroupedIpqcJobCards.length} Audited Job${filteredGroupedIpqcJobCards.length === 1 ? '' : 's'}`;
    }
    if (activeSubTab === 'OQC') {
      return oqcViewTab === 'PENDING'
        ? `${filteredReadyOqcModelRows.length} Ready OQC Lot${filteredReadyOqcModelRows.length === 1 ? '' : 's'}`
        : `${filteredQualityReleases.length} OQC Report${filteredQualityReleases.length === 1 ? '' : 's'}`;
    }
    if (activeSubTab === 'PDI') {
      return pdiViewTab === 'PENDING'
        ? `${filteredPendingPdiReleases.length} Pending PDI Lot${filteredPendingPdiReleases.length === 1 ? '' : 's'}`
        : `${filteredClearedPdiReleases.length} Cleared PDI Cert${filteredClearedPdiReleases.length === 1 ? '' : 's'}`;
    }
    return '';
  };

  const getQaSearchPlaceholder = () => {
    if (activeSubTab === 'IQC') {
      return iqcViewTab === 'PENDING' ? 'Search challan, party, material...' : 'Search IQC report, vendor, part...';
    }
    if (activeSubTab === 'FPA') {
      return fpaViewTab === 'PENDING' ? 'Search pending golden part, JC...' : 'Search FPA report, customer, part...';
    }
    if (activeSubTab === 'IPQC') {
      return ipqcViewTab === 'PENDING' ? 'Search active line, JC, customer...' : 'Search IPQC report, shift, part...';
    }
    if (activeSubTab === 'OQC') {
      return oqcViewTab === 'PENDING' ? 'Search party, model, colour, JC...' : 'Search OQC report, customer, WO...';
    }
    if (activeSubTab === 'PDI') {
      return pdiViewTab === 'PENDING' ? 'Search release ID, customer...' : 'Search cleared PDI, customer, WO...';
    }
    return 'Search quality records...';
  };

  const [showIpqcModal, setShowIpqcModal] = useState<boolean>(false);
  const [selectedJcForCompletedIpqcModal, setSelectedJcForCompletedIpqcModal] = useState<{
    jobCardNo: string;
    customer: string;
    woNo?: string;
    partDescription?: string;
    partCode?: string;
    color?: string;
    reports: IPQCRecord[];
  } | null>(null);
  const { isUnread: isQaRecordUnread, markSeen: markQaRecordSeen } = useSeenRecords('qa', currentUser);
  const [selectedPendingInwardForView, setSelectedPendingInwardForView] = useState<MaterialInwardRecord | null>(null);
  const [selectedFpaJobForView, setSelectedFpaJobForView] = useState<JobCard | null>(null);
  const [selectedReportToView, setSelectedReportToView] = useState<IPQCRecord | null>(null);
  const [selectedFpaToView, setSelectedFpaToView] = useState<FPARecord | null>(null);
  const [selectedOqcToView, setSelectedOqcToView] = useState<FinalQualityRelease | null>(null);
  const [selectedPdiJobForView, setSelectedPdiJobForView] = useState<FinalQualityRelease | null>(null);
  const [selectedPdiToView, setSelectedPdiToView] = useState<FinalQualityRelease | null>(null);
  const [selectedJcForOqc, setSelectedJcForOqc] = useState<JobCard | null>(null);
  const [selectedReleaseForPdi, setSelectedReleaseForPdi] = useState<FinalQualityRelease | null>(null);
  const [showIqcModal, setShowIqcModal] = useState<boolean>(false);
  const [showOqcModal, setShowOqcModal] = useState<boolean>(false);
  const [showPdiModal, setShowPdiModal] = useState<boolean>(false);

  // Auto-Fill Source List from active Job Cards / GRNs
  const availableOrders = jobCards;

  // Legacy IQC Defect Checklist Form State
  const [iqcForm, setIqcForm] = useState({
    supplierCustomer: '',
    partCode: '',
    batchNo: '',
    totalQty: 0,
    damage: 'Pass',
    scratch: 'Pass',
    sinkMark: 'Pass',
    shortFill: 'Pass',
    bubble: 'Pass',
    pinMark: 'Pass',
    dustSpot: 'Pass',
    overPaint: 'Pass',
    paintMissing: 'Pass',
    colour: 'Pass',
    overallFinishing: 'Pass'
  });

  // 1. FPA Golden Gate Form State
  const [fpaForm, setFpaForm] = useState({
    woNo: '',
    jobCardNo: '',
    customer: '',
    partCode: '',
    color: '',
    paintBatch: '',
    painter: '',
    booth: '',
    viscositySec: 15,
    sample1: 'Pass' as const,
    sample2: 'Pass' as const,
    sample3: 'Pass' as const,
    sample4: 'Pass' as const,
    sample5: 'Pass' as const,
    L: 42.10,
    a: 54.20,
    b: 28.15,
    deltaE: 0.38,
    deltaToleranceLimit: 0.70,
    adhesionPercent: 100,
    crossCutTest: 'Pass' as const,
    tapeTest: 'Pass' as const,
    conductivity: 'Pass' as const,
    qcEngineer: currentUser.name,
    managerQAApproval: true,
    remarks: 'Visual and adhesion parameters 100% compliant.'
  });

  // 2. Master IQC Form & Workflow States (Matching PaintKing Excel Sheet & Inward Queue)
  const [selectedInwardForIqc, setSelectedInwardForIqc] = useState<MaterialInwardRecord | null>(null);
  const [selectedIqcReportForView, setSelectedIqcReportForView] = useState<IQCInspectionRecord | null>(null);
  const [showMasterIqcModal, setShowMasterIqcModal] = useState<boolean>(false);
  const iqcScrollBodyRef = useRef<HTMLDivElement | null>(null);
  const batchOqcScrollBodyRef = useRef<HTMLDivElement | null>(null);
  const [iqcToast, setIqcToast] = useState<string | null>(null);

  useEffect(() => {
    batchOqcScrollBodyRef.current?.scrollTo({ top: 0 });
  }, [oqcBatchStep]);
  const [emailModalPayload, setEmailModalPayload] = useState<EmailDispatchPayload | null>(null);

  // Lock background page & <main> scroll whenever Master IQC or OQC Batch modal is open
  useEffect(() => {
    if (!showMasterIqcModal && !activeOqcGroupJcNo) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const mainEl = document.querySelector('main');
    const prevMainOverflow = mainEl ? mainEl.style.overflowY : '';
    const prevMainOverscroll = mainEl ? mainEl.style.overscrollBehavior : '';

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    if (mainEl) {
      mainEl.style.overflowY = 'hidden';
      mainEl.style.overscrollBehavior = 'none';
    }

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      if (mainEl) {
        mainEl.style.overflowY = prevMainOverflow;
        mainEl.style.overscrollBehavior = prevMainOverscroll;
      }
    };
  }, [showMasterIqcModal, activeOqcGroupJcNo]);

  // Default 7 Core Aspects matching PaintKing's Excel Inspection Format
  const defaultCoreAspects: IQCAspectItem[] = [
    {
      srNo: 1,
      aspect: 'Packing (Box Condition)',
      methodOfMeasurement: 'Visual (Cartons Should be Proper Condition)',
      impact: 'Major',
      result: 'Pass',
      observation: 'Cartons intact, proper strapping, dry'
    },
    {
      srNo: 2,
      aspect: 'Traceability (Batch No)',
      methodOfMeasurement: 'Visual identification / lot label',
      impact: 'Critical',
      result: 'Pass',
      observation: 'Batch identification sticker legible'
    },
    {
      srNo: 3,
      aspect: 'Quantity',
      methodOfMeasurement: 'Weight / Physical count',
      impact: 'Major',
      result: 'Pass',
      observation: 'Physical count matches invoice/challan'
    },
    {
      srNo: 4,
      aspect: 'Physical Inspection',
      methodOfMeasurement: 'No Damages / Silver Line / Lock Damages / Bend / Flash',
      impact: 'Critical',
      result: 'Pass',
      observation: 'No scratches, flash, or molding defects'
    },
    {
      srNo: 5,
      aspect: 'Conductivity',
      methodOfMeasurement: 'As per Vendor Report / Surface Resistivity',
      impact: 'Major',
      result: 'Pass',
      observation: 'Vendor report / COA verified'
    },
    {
      srNo: 6,
      aspect: 'Adhesion',
      methodOfMeasurement: 'Cross Cut and then Tape test',
      impact: 'Critical',
      result: 'Pass',
      observation: 'Cross-cut & 3M tape test on sample substrate'
    },
    {
      srNo: 7,
      aspect: 'Delta Value (Spectrophotometer)',
      methodOfMeasurement: 'Spectrophotometer CIELAB (Target Delta E <= 1.00 for raw substrate)',
      impact: 'Major',
      result: 'Pass',
      observation: 'Colorimetry within OEM standard tolerance (Delta E <= 1.00)'
    }
  ];

  // Wizard Step for Master IQC Modal (1: Quality Aspects & Date, 2: Manual Sampling, Exact Qty & CAPA)
  const [iqcModalStep, setIqcModalStep] = useState<1 | 2>(1);
  const [iqcFormError, setIqcFormError] = useState<string | null>(null);

  useEffect(() => {
    if (iqcFormError) {
      iqcScrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [iqcFormError]);
  const [editingAspectKey, setEditingAspectKey] = useState<{ srNo: number; field: 'aspect' | 'method' } | null>(null);
  const [showCapaFields, setShowCapaFields] = useState(false);
  const [editGateInIqcOpen, setEditGateInIqcOpen] = useState(false);
  const [editingIqcItemIds, setEditingIqcItemIds] = useState<Record<string, boolean>>({});
  const [iqcGateEditFeedback, setIqcGateEditFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [masterIqcForm, setMasterIqcForm] = useState({
    reportNo: 'IQC-NEW',
    inwardSrNo: '',
    vendorCustomer: '',
    partComponent: '',
    partDescription: '',
    invoiceChallanNo: '',
    invoiceChallanDate: new Date().toISOString().split('T')[0],
    receivingDate: new Date().toISOString().split('T')[0],
    vehicleNo: '',
    transporter: '',
    totalBoxes: '',
    gateCorrectionReason: '',
    inspectionDate: new Date().toISOString().split('T')[0],
    batchNo: '',
    invQuantity: 0,
    uom: 'Pcs',
    actualReceived: 0,
    shortageQty: 0,
    boxCondition: 'Intact & Clean' as 'Intact & Clean' | 'Damaged / Crushed' | 'Wet / Moisture' | 'Repacked',
    hasDiscrepancy: false,
    discrepancyReportedToProductionManager: false,
    productionManagerNote: '',
    deltaEValue: 0.42,
    verifiedItems: [] as IQCVerifiedItem[],
    aspects: defaultCoreAspects,
    sampleSize: 0,
    passQty: 0,
    rejectQty: 0,
    rejectionPercent: 0,
    rejectionDetail: 'Nil - All parts pass visual and physical checks',
    rootCause: 'N/A - Compliant material',
    correctiveAction: 'N/A',
    preventiveAction: 'Standard storage and handling maintained',
    remarks: 'Material meets all quality specs. Approved for production issue.',
    status: 'Accepted' as 'Accepted' | 'Rejected' | 'Hold',
    materialCategory: 'Party Material' as 'Party Material' | 'Internal Company',
    preparedBy: currentUser.name || '',
    verifiedBy: currentUser.name || '',
    generatedAt: '',
    generatedTimestamp: ''
  });

  const openMasterIqcForInward = (inward: MaterialInwardRecord) => {
    setSelectedInwardForIqc(inward);
    setIqcModalStep(1);
    setIqcFormError(null);
    setEditingAspectKey(null);
    setUploadingDefectKeys({});
    setShowCapaFields(false);
    setEditGateInIqcOpen(false);
    setEditingIqcItemIds({});
    setIqcGateEditFeedback(null);

    const cleanMaterialName = (name: string) => {
      if (!name) return '';
      return name.replace(/^\[.*?\]\s*/g, '').replace(/\[.*?\]/g, '').replace(/\(\d+\s*[a-zA-Z]*\)/g, '').trim();
    };

    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const randNum = Math.floor(10 + Math.random() * 90);
    const repNo = `IQC-${dateStr}-${randNum}`;
    const invQty = inward.totalQuantity || inward.quantity || 1000;

    const desc = cleanMaterialName(inward.descriptionOfMaterial || inward.items?.[0]?.materialName || 'Raw Substrates');
    const itemCodesSummary = Array.from(
      new Set((inward.items || []).map(it => (it.itemCode || '').trim()).filter(Boolean))
    ).join(', ');
    const compName =
      itemCodesSummary ||
      (inward.items && inward.items.length > 1
        ? `${inward.items.length} Line Items`
        : cleanMaterialName(inward.items?.[0]?.materialName || inward.descriptionOfMaterial || 'SUBSTRATE-01'));
    const cleanChallan = inward.challanNo ? inward.challanNo.replace(/[^a-zA-Z0-9]/g, '').slice(-6) : '99824';

    // Populate verified items list directly from Security Inward Line Items (manual sample entry)
    const rawItems = (inward.items && inward.items.length > 0)
      ? inward.items
      : [{
          id: '1',
          itemCode: '',
          materialName: cleanMaterialName(inward.descriptionOfMaterial || 'Raw Substrates'),
          quantity: invQty,
          unit: inward.unit || 'Pcs'
        }];

    const initialVerifiedItems: IQCVerifiedItem[] = rawItems.map((item, idx) => {
      const itQty = Number(item.quantity) || 1;
      return {
        id: item.id || String(idx + 1),
        itemCode: (item.itemCode || '').trim() || undefined,
        materialName: cleanMaterialName(item.materialName),
        challanQty: itQty,
        actualQty: itQty,
        unit: item.unit || 'Pcs',
        batchNo: item.batchNo || undefined,
        isReceived: true,
        condition: 'Intact & Clean' as const,
        shortageQty: 0,
        notes: '',
        sampleSize: 0,
        passQty: 0,
        rejectQty: 0,
        rejectionPercent: 0,
        defectDetail: ''
      };
    });

    const nextMasterIqcForm = {
      reportNo: repNo,
      inwardSrNo: inward.srNo,
      vendorCustomer: inward.partyName || 'Vendor',
      partComponent: compName,
      partDescription: desc,
      invoiceChallanNo: inward.challanNo || 'CH-001',
      invoiceChallanDate: inward.challanDate || inward.date || new Date().toISOString().split('T')[0],
      receivingDate: inward.receivingDate || inward.date || new Date().toISOString().split('T')[0],
      vehicleNo: inward.vehicleNo || '',
      transporter: inward.transporter || '',
      totalBoxes: inward.totalBoxes || '',
      gateCorrectionReason: '',
      inspectionDate: new Date().toISOString().split('T')[0],
      batchNo: inward.monthlyLotNo ? `${inward.monthlyLotNo} Lot` : `B-${cleanChallan}-${dateStr.slice(-4)}`,
      invQuantity: invQty,
      uom: inward.unit || inward.items?.[0]?.unit || 'Pcs',
      actualReceived: invQty,
      shortageQty: 0,
      boxCondition: 'Intact & Clean' as const,
      hasDiscrepancy: false,
      discrepancyReportedToProductionManager: false,
      productionManagerNote: '',
      deltaEValue: 0.42,
      verifiedItems: initialVerifiedItems,
      aspects: defaultCoreAspects.map(a => ({ ...a })),
      sampleSize: 0,
      passQty: 0,
      rejectQty: 0,
      rejectionPercent: 0,
      rejectionDetail: '',
      rootCause: '',
      correctiveAction: '',
      preventiveAction: '',
      remarks: '',
      status: 'Accepted' as const,
      materialCategory: (inward.materialCategory || 'Party Material') as 'Party Material' | 'Internal Company',
      preparedBy: currentUser.name || '',
      verifiedBy: currentUser.name || '',
      generatedAt: '',
      generatedTimestamp: ''
    };

    const savedDraft = readFormDraft<{
      iqcModalStep?: 1 | 2;
      showCapaFields?: boolean;
      editGateInIqcOpen?: boolean;
      masterIqcForm?: typeof nextMasterIqcForm;
    }>(`qa_master_iqc::${inward.srNo}`);

    if (savedDraft) {
      if (savedDraft.iqcModalStep === 1 || savedDraft.iqcModalStep === 2) setIqcModalStep(savedDraft.iqcModalStep);
      if (typeof savedDraft.showCapaFields === 'boolean') setShowCapaFields(savedDraft.showCapaFields);
      if (typeof savedDraft.editGateInIqcOpen === 'boolean') setEditGateInIqcOpen(savedDraft.editGateInIqcOpen);
      setMasterIqcForm(savedDraft.masterIqcForm ? { ...nextMasterIqcForm, ...savedDraft.masterIqcForm, inwardSrNo: inward.srNo } : nextMasterIqcForm);
    } else {
      setMasterIqcForm(nextMasterIqcForm);
    }

    setShowMasterIqcModal(true);
  };

  useEffect(() => {
    if (!showMasterIqcModal || !masterIqcForm.inwardSrNo) return;
    writeFormDraft(`qa_master_iqc::${masterIqcForm.inwardSrNo}`, {
      iqcModalStep,
      showCapaFields,
      editGateInIqcOpen,
      masterIqcForm,
    });
  }, [showMasterIqcModal, iqcModalStep, showCapaFields, editGateInIqcOpen, masterIqcForm]);

  useEffect(() => {
    if (!showUniversalIqcModal) return;
    writeFormDraft('qa_uni_iqc::active', uniIqcForm);
  }, [showUniversalIqcModal, uniIqcForm]);

  useEffect(() => {
    if (!showUniversalQaModal) return;
    writeFormDraft('qa_uni_qa::active', uniQaForm);
  }, [showUniversalQaModal, uniQaForm]);

  useEffect(() => {
    if (!showIqcModal) return;
    writeFormDraft('qa_legacy_iqc::active', iqcForm);
  }, [showIqcModal, iqcForm]);

  const openMasterIqcForNewReport = () => {
    // Hard gate: IQC report can ONLY be initiated against a real Pending Gate Inward shipment
    const defaultInward = pendingInwards[0];
    if (defaultInward) {
      openMasterIqcForInward(defaultInward);
    } else {
      setIqcToast('Koi pending Gate Inward shipment nahi hai. Pehle Inward / Gate Pass me entry register karein.');
      setTimeout(() => setIqcToast(null), 5000);
    }
  };

  // Recalculates total actual received, shortage, and discrepancies across all security items
  // Updates actual received qty in Step 2 (Sampling), syncing shortage/discrepancy while preserving manual sample size
  const handleItemActualQtyChange = (itemId: string, newQty: number) => {
    setMasterIqcForm(prev => {
      const updatedItems = prev.verifiedItems.map(it => {
        if (it.id !== itemId) return it;
        const maxQty = Number(it.challanQty) || 0;
        const rawActual = Number.isFinite(newQty) ? Math.floor(newQty) : 0;
        const actual = Math.max(0, Math.min(maxQty, rawActual));
        const shortage = Math.max(0, maxQty - actual);
        const currentSample = Number(it.sampleSize) || 0;
        const nextSample = actual > 0 ? Math.min(currentSample, actual) : 0;
        const nextReject = nextSample > 0 ? Math.min(it.rejectQty || 0, nextSample) : 0;
        const nextPass = Math.max(0, nextSample - nextReject);
        const nextPct = nextSample > 0 ? Number(((nextReject / nextSample) * 100).toFixed(2)) : 0;
        return {
          ...it,
          actualQty: actual,
          shortageQty: shortage,
          isReceived: true,
          sampleSize: nextSample,
          passQty: nextPass,
          rejectQty: nextReject,
          rejectionPercent: nextPct
        };
      });

      const totalActual = updatedItems.reduce((acc, it) => acc + (Number(it.actualQty) || 0), 0);
      const totalShortage = updatedItems.reduce((acc, it) => acc + (Number(it.shortageQty) || 0), 0);
      const totalSample = updatedItems.reduce((acc, it) => acc + (it.sampleSize || 0), 0);
      const totalReject = updatedItems.reduce((acc, it) => acc + (it.rejectQty || 0), 0);
      const totalPass = Math.max(0, totalSample - totalReject);
      const overallRate = totalSample > 0 ? Number(((totalReject / totalSample) * 100).toFixed(2)) : 0;
      const anyItemOverLimit = updatedItems.some(it => (it.sampleSize || 0) > 0 && (it.rejectionPercent || 0) >= 1.0);
      const isBatchRejected = (totalSample > 0 && overallRate >= 1.0) || anyItemOverLimit;
      const hasDiscrepancy = totalShortage > 0 || updatedItems.some(it => !it.isReceived);

      const updatedAspects = prev.aspects.map(asp => {
        if (asp.srNo !== 3) return asp;
        if (totalShortage === 0 && asp.result === 'N/A') return asp;
        return {
          ...asp,
          result: totalShortage > 0 ? `Short (${totalShortage} ${prev.uom})` : 'Pass',
          observation: totalShortage > 0
            ? `Shortage of ${totalShortage} ${prev.uom} found upon physical count`
            : 'Physical count matches invoice/challan'
        };
      });

      return {
        ...prev,
        verifiedItems: updatedItems,
        actualReceived: totalActual,
        shortageQty: totalShortage,
        hasDiscrepancy,
        discrepancyReportedToProductionManager: hasDiscrepancy,
        sampleSize: totalSample,
        passQty: totalPass,
        rejectQty: totalReject,
        rejectionPercent: overallRate,
        status: isBatchRejected ? 'Rejected' : hasDiscrepancy ? 'Hold' : 'Accepted',
        aspects: updatedAspects
      };
    });
  };

  const handleIqcItemMetaChange = (
    itemId: string,
    patch: Partial<Pick<IQCVerifiedItem, 'materialName' | 'itemCode' | 'challanQty' | 'unit' | 'batchNo'>>
  ) => {
    setMasterIqcForm(prev => {
      const updatedItems = prev.verifiedItems.map(it => {
        if (it.id !== itemId) return it;
        const nextChallanQty =
          patch.challanQty !== undefined ? Math.max(0, Math.floor(Number(patch.challanQty) || 0)) : it.challanQty;
        const wasMatched = it.actualQty === it.challanQty;
        const nextActual =
          patch.challanQty !== undefined
            ? wasMatched
              ? nextChallanQty
              : Math.min(it.actualQty, nextChallanQty)
            : it.actualQty;
        const nextShortage = Math.max(0, nextChallanQty - nextActual);
        const nextSample = nextActual > 0 ? Math.min(it.sampleSize || 0, nextActual) : 0;
        const nextReject = nextSample > 0 ? Math.min(it.rejectQty || 0, nextSample) : 0;
        const nextPass = Math.max(0, nextSample - nextReject);
        const nextPct = nextSample > 0 ? Number(((nextReject / nextSample) * 100).toFixed(2)) : 0;

        return {
          ...it,
          ...patch,
          challanQty: nextChallanQty,
          actualQty: nextActual,
          shortageQty: nextShortage,
          sampleSize: nextSample,
          passQty: nextPass,
          rejectQty: nextReject,
          rejectionPercent: nextPct
        };
      });

      const totalInv = updatedItems.reduce((acc, it) => acc + (Number(it.challanQty) || 0), 0);
      const totalActual = updatedItems.reduce((acc, it) => acc + (Number(it.actualQty) || 0), 0);
      const totalShortage = updatedItems.reduce((acc, it) => acc + (Number(it.shortageQty) || 0), 0);
      const distinctUnits = Array.from(new Set(updatedItems.map(i => i.unit).filter(Boolean)));
      const nextUom = distinctUnits.length === 1 ? distinctUnits[0] : prev.uom;
      const itemCodesSummary = Array.from(new Set(updatedItems.map(i => (i.itemCode || '').trim()).filter(Boolean))).join(', ');
      const descSummary = updatedItems.map(i => `${i.materialName} (${i.challanQty} ${i.unit})`).join(', ');
      const hasDiscrepancy = totalShortage > 0 || updatedItems.some(it => !it.isReceived);

      return {
        ...prev,
        verifiedItems: updatedItems,
        invQuantity: totalInv,
        actualReceived: totalActual,
        shortageQty: totalShortage,
        hasDiscrepancy,
        uom: nextUom,
        partComponent: itemCodesSummary || prev.partComponent,
        partDescription: descSummary || prev.partDescription
      };
    });
  };

  const handleItemUnitChange = (itemId: string, newUnit: string) => {
    handleIqcItemMetaChange(itemId, { unit: newUnit });
  };

  const handleCancelIqcGateEdit = () => {
    setEditGateInIqcOpen(false);
    setEditingIqcItemIds({});
    setIqcGateEditFeedback(null);
    if (!selectedInwardForIqc) return;
    const rawItems =
      selectedInwardForIqc.items && selectedInwardForIqc.items.length > 0
        ? selectedInwardForIqc.items
        : [
            {
              id: '1',
              itemCode: '',
              materialName: selectedInwardForIqc.descriptionOfMaterial || 'Raw Substrates',
              quantity: selectedInwardForIqc.totalQuantity || selectedInwardForIqc.quantity || 1,
              unit: selectedInwardForIqc.unit || 'Pcs'
            }
          ];
    setMasterIqcForm(prev => {
      const restoredItems = prev.verifiedItems.map((vi, idx) => {
        const src = rawItems.find(r => r.id && vi.id && r.id === vi.id) || rawItems[idx];
        if (!src) return vi;
        const cQty = Number(src.quantity) || vi.challanQty;
        const aQty = Math.min(vi.actualQty, cQty);
        return {
          ...vi,
          itemCode: src.itemCode || undefined,
          materialName: src.materialName,
          challanQty: cQty,
          actualQty: aQty,
          unit: src.unit || 'Pcs',
          batchNo: src.batchNo || undefined,
          shortageQty: Math.max(0, cQty - aQty)
        };
      });
      const totalInv = restoredItems.reduce((s, it) => s + (Number(it.challanQty) || 0), 0);
      const totalActual = restoredItems.reduce((s, it) => s + (Number(it.actualQty) || 0), 0);
      const totalShort = restoredItems.reduce((s, it) => s + (Number(it.shortageQty) || 0), 0);
      const distinctUnits = Array.from(new Set(restoredItems.map(i => i.unit).filter(Boolean)));
      return {
        ...prev,
        vendorCustomer: selectedInwardForIqc.partyName || prev.vendorCustomer,
        materialCategory: selectedInwardForIqc.materialCategory || prev.materialCategory,
        invoiceChallanNo: selectedInwardForIqc.challanNo || prev.invoiceChallanNo,
        invoiceChallanDate: selectedInwardForIqc.challanDate || selectedInwardForIqc.date || prev.invoiceChallanDate,
        receivingDate: selectedInwardForIqc.receivingDate || selectedInwardForIqc.date || prev.receivingDate,
        vehicleNo: selectedInwardForIqc.vehicleNo || '',
        transporter: selectedInwardForIqc.transporter || '',
        totalBoxes: selectedInwardForIqc.totalBoxes || '',
        gateCorrectionReason: '',
        verifiedItems: restoredItems,
        invQuantity: totalInv,
        actualReceived: totalActual,
        shortageQty: totalShort,
        uom: distinctUnits.length === 1 ? distinctUnits[0] : prev.uom
      };
    });
  };

  const handleSaveIqcGateCorrection = () => {
    if (!selectedInwardForIqc) return;
    if (!masterIqcForm.vendorCustomer.trim() || !masterIqcForm.invoiceChallanNo.trim()) {
      setIqcGateEditFeedback({ ok: false, msg: 'Customer/Vendor Name aur Challan No zaroori hai.' });
      return;
    }
    const res = correctMaterialInward({
      targetStage: 'IQC',
      inwardSrNo: selectedInwardForIqc.srNo,
      partyName: masterIqcForm.vendorCustomer,
      materialCategory: masterIqcForm.materialCategory,
      challanNo: masterIqcForm.invoiceChallanNo,
      challanDate: masterIqcForm.invoiceChallanDate,
      receivingDate: masterIqcForm.receivingDate,
      vehicleNo: masterIqcForm.vehicleNo || selectedInwardForIqc.vehicleNo || 'N/A',
      transporter: masterIqcForm.transporter,
      totalBoxes: masterIqcForm.totalBoxes,
      items: masterIqcForm.verifiedItems.map(vi => ({
        id: vi.id,
        itemCode: vi.itemCode,
        materialName: vi.materialName,
        quantity: vi.challanQty,
        unit: (vi.unit || 'Pcs') as InwardMaterialLineItem['unit'],
        batchNo: vi.batchNo
      })),
      reason: masterIqcForm.gateCorrectionReason
    });

    if (!res.success || !res.updatedInward) {
      setIqcGateEditFeedback({ ok: false, msg: res.error || 'Could not save Gate correction.' });
      return;
    }

    setSelectedInwardForIqc(res.updatedInward);
    setEditGateInIqcOpen(false);
    setEditingIqcItemIds({});
    setMasterIqcForm(prev => ({
      ...prev,
      vendorCustomer: res.updatedInward!.partyName,
      materialCategory: res.updatedInward!.materialCategory,
      invoiceChallanNo: res.updatedInward!.challanNo,
      invoiceChallanDate: res.updatedInward!.challanDate || prev.invoiceChallanDate,
      receivingDate: res.updatedInward!.receivingDate || prev.receivingDate,
      vehicleNo: res.updatedInward!.vehicleNo,
      transporter: res.updatedInward!.transporter || '',
      totalBoxes: res.updatedInward!.totalBoxes || '',
      gateCorrectionReason: ''
    }));
    setIqcGateEditFeedback({
      ok: true,
      msg: 'IQC Gate correction saved, synced to Gate Inward, logged in Audit History, and locked (1/1 Used).'
    });
  };

  const toggleAspectResult = (srNo: number, res: 'Pass' | 'Fail' | 'N/A') => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => a.srNo === srNo ? { ...a, result: res } : a)
    }));
  };

  // Allows adding custom aspects with full editability
  const handleAddCustomAspect = (preset?: { aspect: string; methodOfMeasurement: string; impact: 'Critical' | 'Major' | 'Minor' }) => {
    const nextSrNo = masterIqcForm.aspects.length + 1;
    const name = preset?.aspect || 'Custom Inspection Aspect';
    const method = preset?.methodOfMeasurement || 'Visual / Instrument Gauge Check';
    const impact = preset?.impact || 'Major';

    const newAsp: IQCAspectItem = {
      srNo: nextSrNo,
      aspect: name,
      methodOfMeasurement: method,
      impact: impact,
      result: 'Pass',
      observation: 'Compliant with specified quality tolerances'
    };

    setMasterIqcForm(prev => ({
      ...prev,
      aspects: [...prev.aspects, newAsp]
    }));
    if (!preset) {
      setEditingAspectKey({ srNo: nextSrNo, field: 'aspect' });
    }
  };

  const handleMarkAllAspectsCompliant = () => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => ({
        ...a,
        result: 'Pass',
        observation: a.observation || 'Compliant with PaintKing standard'
      }))
    }));
  };

  const handleUpdateAspectName = (srNo: number, name: string) => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => a.srNo === srNo ? { ...a, aspect: name } : a)
    }));
  };

  const handleUpdateAspectMethod = (srNo: number, method: string) => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => a.srNo === srNo ? { ...a, methodOfMeasurement: method } : a)
    }));
  };

  const handleUpdateAspectImpact = (srNo: number, impact: 'Critical' | 'Major' | 'Minor') => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => a.srNo === srNo ? { ...a, impact } : a)
    }));
  };

  const handleUpdateAspectObservation = (srNo: number, obs: string) => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => a.srNo === srNo ? { ...a, observation: obs } : a)
    }));
  };

  const handleUpdateAspectDefectPhoto = (srNo: number, url?: string) => {
    setMasterIqcForm(prev => ({
      ...prev,
      aspects: prev.aspects.map(a => (a.srNo === srNo ? { ...a, defectPhotoUrl: url } : a))
    }));
  };

  // Manual Sampling & Dynamic 1% Rejection Rate Calculation (preserves user disposition while flagging suggestions)
  const handleItemSamplingChange = (itemId: string, sample: number, reject: number, defectDetail?: string) => {
    setMasterIqcForm(prev => {
      const updatedItems = prev.verifiedItems.map(it => {
        if (it.id === itemId) {
          const inward = Number(it.actualQty ?? it.challanQty ?? 0);
          const maxAllowed = inward > 0 ? inward : 999999;
          const s = Math.max(0, Math.min(maxAllowed, Number.isFinite(sample) ? Math.floor(sample) : 0));
          const r = s > 0 ? Math.max(0, Math.min(s, Number.isFinite(reject) ? Math.floor(reject) : 0)) : 0;
          const p = Math.max(0, s - r);
          const pct = s > 0 ? Number(((r / s) * 100).toFixed(2)) : 0;
          const chkPct = inward > 0 ? Number(((s / inward) * 100).toFixed(2)) : 0;
          return {
            ...it,
            sampleSize: s,
            samplingPercentage: chkPct,
            passQty: p,
            rejectQty: r,
            rejectionPercent: pct,
            defectDetail: defectDetail !== undefined ? defectDetail : (it.defectDetail || '')
          };
        }
        return it;
      });

      const totalSample = updatedItems.reduce((acc, it) => acc + (it.sampleSize || 0), 0);
      const totalReject = updatedItems.reduce((acc, it) => acc + (it.rejectQty || 0), 0);
      const totalPass = Math.max(0, totalSample - totalReject);
      const overallRate = totalSample > 0 ? Number(((totalReject / totalSample) * 100).toFixed(2)) : 0;
      const anyItemOverLimit = updatedItems.some(it => (it.sampleSize || 0) > 0 && (it.rejectionPercent || 0) >= 1.0);
      const isBatchRejected = (totalSample > 0 && overallRate >= 1.0) || anyItemOverLimit;
      const countsChanged = prev.sampleSize !== totalSample || prev.rejectQty !== totalReject;
      const defectSummary = updatedItems
        .filter(it => (it.rejectQty || 0) > 0)
        .map(it => `${it.materialName}: ${it.defectDetail || `${it.rejectQty} rejects`}`)
        .join('; ') || 'Nil - All parts pass visual and physical checks';

      return {
        ...prev,
        verifiedItems: updatedItems,
        sampleSize: totalSample,
        passQty: totalPass,
        rejectQty: totalReject,
        rejectionPercent: overallRate,
        rejectionDetail: defectSummary,
        status: countsChanged
          ? (isBatchRejected ? 'Rejected' : prev.hasDiscrepancy ? 'Hold' : 'Accepted')
          : prev.status
      };
    });
  };

  const handleMasterIqcSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (iqcModalStep !== 2) {
      setIqcFormError(null);
      setIqcModalStep(2);
      return;
    }

    const hasMissingSample = masterIqcForm.verifiedItems.some(it => (it.actualQty || 0) > 0 && (it.sampleSize || 0) <= 0);
    if (hasMissingSample) {
      setIqcFormError('Har item ka Sample Size manually enter karein (kam se kam 1).');
      return;
    }

    const now = new Date();
    const generatedDate = now.toISOString().split('T')[0];
    const generatedTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    const generatedTimestamp = `${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}, ${generatedTime}`;

    const normalizedItems = masterIqcForm.verifiedItems.map(it => {
      const inward = Math.max(0, Number(it.actualQty ?? it.challanQty ?? 0) || 0);
      const s = Math.max(0, Number(it.sampleSize) || 0);
      const chkPct = inward > 0 ? Number(((s / inward) * 100).toFixed(2)) : 0;
      return {
        ...it,
        samplingPercentage: chkPct,
        defectDetail: it.defectDetail?.trim() || ((it.rejectQty || 0) > 0 ? `${it.rejectQty} pcs rejected during sampling` : 'Nil - All parts pass visual & physical checks')
      };
    });
    const samplingSummary = computeIqcSamplingSummary(normalizedItems, {
      invQuantity: masterIqcForm.invQuantity,
      actualReceived: masterIqcForm.actualReceived,
      uom: masterIqcForm.uom,
      sampleSize: masterIqcForm.sampleSize,
      passQty: masterIqcForm.passQty,
      rejectQty: masterIqcForm.rejectQty
    });
    const defaultRemarks =
      masterIqcForm.status === 'Rejected'
        ? `Batch rejected (${masterIqcForm.rejectionPercent}% defects ≥ 1.0% limit). Return to Vendor.`
        : masterIqcForm.status === 'Hold'
          ? 'Lot placed on Hold pending verification / shortage resolution.'
          : 'Material meets all quality specs. Approved for Stores GRN.';

    const recordToSave: IQCInspectionRecord = {
      reportNo: masterIqcForm.reportNo,
      inwardSrNo: masterIqcForm.inwardSrNo,
      date: masterIqcForm.invoiceChallanDate,
      inspectionDate: generatedDate,
      inspectionTime: generatedTime,
      generatedAt: now.toISOString(),
      generatedTimestamp: generatedTimestamp,
      plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
      vendorCustomer: masterIqcForm.vendorCustomer,
      supplierCustomer: masterIqcForm.vendorCustomer,
      partComponent: masterIqcForm.partComponent,
      partCode: masterIqcForm.partComponent,
      partDescription: masterIqcForm.partDescription,
      invoiceChallanNo: masterIqcForm.invoiceChallanNo,
      invoiceChallanDate: masterIqcForm.invoiceChallanDate,
      receivingDate: masterIqcForm.receivingDate,
      vehicleNo: masterIqcForm.vehicleNo,
      transporter: masterIqcForm.transporter,
      totalBoxes: masterIqcForm.totalBoxes,
      batchNo: masterIqcForm.batchNo,
      invQuantity: masterIqcForm.invQuantity,
      totalQty: masterIqcForm.invQuantity,
      uom: masterIqcForm.uom,
      unit: masterIqcForm.uom,
      actualReceived: masterIqcForm.actualReceived,
      shortageQty: masterIqcForm.shortageQty,
      boxCondition: masterIqcForm.boxCondition,
      materialCategory: masterIqcForm.materialCategory,
      hasDiscrepancy: masterIqcForm.hasDiscrepancy,
      discrepancyReportedToProductionManager: masterIqcForm.discrepancyReportedToProductionManager,
      productionManagerNote: masterIqcForm.gateCorrectionReason.trim() || masterIqcForm.productionManagerNote,
      items: normalizedItems,
      aspects: masterIqcForm.aspects,
      sampleSize: masterIqcForm.sampleSize,
      samplePercentage: samplingSummary.overallSamplingPct,
      sampledQty: masterIqcForm.sampleSize,
      passQty: masterIqcForm.passQty,
      rejectQty: masterIqcForm.rejectQty,
      rejectionPercent: masterIqcForm.rejectionPercent,
      rejectionDetail: masterIqcForm.rejectionDetail || 'Nil - All parts pass visual and physical checks',
      rootCause: masterIqcForm.rootCause.trim() || (masterIqcForm.status === 'Accepted' ? 'N/A - Compliant material' : 'Pending vendor root cause analysis'),
      correctiveAction: masterIqcForm.correctiveAction.trim() || (masterIqcForm.status === 'Accepted' ? 'N/A' : 'Vendor sorting / replacement initiated'),
      preventiveAction: masterIqcForm.preventiveAction.trim() || (masterIqcForm.status === 'Accepted' ? 'Standard storage and handling maintained' : 'Pre-dispatch inspection tightened at vendor end'),
      remarks: masterIqcForm.remarks.trim() || defaultRemarks,
      deltaEValue: masterIqcForm.deltaEValue,
      status: masterIqcForm.status,
      preparedBy: masterIqcForm.preparedBy,
      verifiedBy: masterIqcForm.verifiedBy,
      damage: masterIqcForm.aspects.find(a => a.srNo === 1)?.result.startsWith('Fail') ? 'Fail' : 'Pass',
      scratch: masterIqcForm.aspects.find(a => a.srNo === 4)?.result.startsWith('Fail') ? 'Fail' : 'Pass',
      sinkMark: 'Pass',
      shortFill: 'Pass',
      bubble: 'Pass',
      pinMark: 'Pass',
      dustSpot: 'Pass',
      overPaint: 'Pass',
      paintMissing: 'Pass',
      colour: 'Pass',
      overallFinishing: 'Pass',
      inspector: masterIqcForm.preparedBy
    };

    submitMasterIQCReport(recordToSave);
    if (masterIqcForm.inwardSrNo) clearFormDraft(`qa_master_iqc::${masterIqcForm.inwardSrNo}`);
    setShowMasterIqcModal(false);
    setIqcToast(`Master IQC Inspection Report ${recordToSave.reportNo} (${generatedTimestamp}) safalta se generate ho gaya!`);
  };

  // 3. IPQC 3-Hourly Form State (Image 1: In-Process Inspection)
  const [ipqcForm, setIpqcForm] = useState({
    woNo: '',
    partCode: '',
    color: '',
    painter: '',
    booth: '',
    shift: 'Day 12H' as const,
    checkTime: '03:00 PM',
    bubble: 'Pass' as 'Pass' | 'Fail',
    dustSpot: 'Pass' as 'Pass' | 'Fail',
    overPaint: 'Pass' as 'Pass' | 'Fail',
    paintMissing: 'Pass' as 'Pass' | 'Fail',
    L: 42.10,
    a: 54.20,
    b: 28.15,
    deltaE: 0.42,
    overallFinishing: 'Pass' as 'Pass' | 'Fail',
    adhesionTest: 'Pass' as 'Pass' | 'Fail'
  });

  // 4. OQC Form State (Gate 4: Outgoing Technical Quality Clearance)
  const [oqcForm, setOqcForm] = useState({
    woNo: '',
    customer: '',
    partCode: '',
    color: '',
    offeredQty: 0,
    sampledQty: 0,
    passedQty: 0,
    rejectedQty: 0,
    dftMicrons: 45,
    glossGU: 88,
    physicalInspection: 'Pass' as 'Pass' | 'Fail',
    conductivity: 'Pass' as 'Pass' | 'Fail' | 'N/A',
    adhesion: 'Pass' as 'Pass' | 'Fail',
    deltaE: 0.45,
    plantHeadSign: ''
  });

  // 5. PDI Form State (Gate 5: Pre-Dispatch Inspection & Packaging Clearance)
  const [pdiForm, setPdiForm] = useState({
    releaseId: '',
    woNo: '',
    customer: '',
    partCode: '',
    color: '',
    totalPackedQty: 0,
    totalBoxes: 0,
    sampledBoxes: 0,
    packingBoxCondition: 'Pass' as 'Pass' | 'Fail',
    traceabilityBatchNo: 'Pass' as 'Pass' | 'Fail',
    quantityMatch: 'Pass' as 'Pass' | 'Fail',
    dunnageProtection: 'Pass' as 'Pass' | 'Fail',
    coaIncluded: 'Pass' as 'Pass' | 'Fail',
    vehicleReadiness: 'Pass' as 'Pass' | 'Fail' | 'N/A',
    plantHeadSign: currentUser.name || ''
  });

  // Auto-Fill Selectors
  const selectOrderForIqc = (jcNo: string) => {
    const found = availableOrders.find(o => o.jobCardNo === jcNo || o.woNo === jcNo);
    if (found) {
      setIqcForm(prev => ({
        ...prev,
        supplierCustomer: found.customer,
        partCode: found.partCode,
        batchNo: `B-${found.partCode}-2026`,
        totalQty: found.targetQty || 1000
      }));
    }
  };

  const selectOrderForIpqc = (jcNo: string) => {
    const found = availableOrders.find(o => o.jobCardNo === jcNo || o.woNo === jcNo);
    if (found) {
      setIpqcForm(prev => ({
        ...prev,
        woNo: found.woNo,
        partCode: found.partCode,
        color: found.color,
        painter: found.painterName || '',
        booth: found.boothNo || 'Booth #2'
      }));
    }
  };

  const selectOrderForOqc = (jcNo: string) => {
    const found = availableOrders.find(o => o.jobCardNo === jcNo || o.woNo === jcNo);
    if (found) {
      setOqcForm(prev => ({
        ...prev,
        woNo: found.woNo,
        customer: found.customer,
        partCode: found.partCode,
        color: found.color,
        offeredQty: found.sprayedQty || found.targetQty || 300,
        passedQty: found.sprayedQty || found.targetQty || 300
      }));
    }
  };

  const selectReleaseForPdi = (relId: string) => {
    const found = qualityReleases.find(r => r.releaseId === relId || r.woNo === relId);
    if (found) {
      setPdiForm({
        releaseId: found.releaseId,
        woNo: found.woNo,
        customer: found.customer,
        partCode: found.partCode,
        color: found.color,
        totalPackedQty: found.passedQty,
        totalBoxes: found.totalBoxes || Math.ceil(found.passedQty / 50),
        sampledBoxes: found.sampledBoxes || Math.max(1, Math.ceil((found.totalBoxes || 6) * 0.2)),
        packingBoxCondition: 'Pass',
        traceabilityBatchNo: 'Pass',
        quantityMatch: 'Pass',
        dunnageProtection: 'Pass',
        coaIncluded: 'Pass',
        vehicleReadiness: 'Pass',
        plantHeadSign: currentUser.name || ''
      });
    }
  };

  const selectOrderForFpa = (jcNo: string) => {
    const found = availableOrders.find(o => o.jobCardNo === jcNo || o.woNo === jcNo);
    if (found) {
      setFpaForm(prev => ({
        ...prev,
        woNo: found.woNo,
        jobCardNo: found.jobCardNo,
        customer: found.customer,
        partCode: found.partCode,
        color: found.color,
        painter: found.painterName || '',
        booth: found.boothNo || 'Booth #2',
        paintBatch: found.paintBatch || 'BAT-PPG-2609-R4'
      }));
    }
  };

  // 1-Tap "Set All Pass" Presets
  const setAllIqcPass = () => {
    setIqcForm(prev => ({
      ...prev,
      damage: 'Pass', scratch: 'Pass', sinkMark: 'Pass', shortFill: 'Pass',
      bubble: 'Pass', pinMark: 'Pass', dustSpot: 'Pass', overPaint: 'Pass',
      paintMissing: 'Pass', colour: 'Pass', overallFinishing: 'Pass'
    }));
  };

  const setAllIpqcPass = () => {
    setIpqcForm(prev => ({
      ...prev,
      bubble: 'Pass', dustSpot: 'Pass', overPaint: 'Pass',
      paintMissing: 'Pass', overallFinishing: 'Pass', adhesionTest: 'Pass', deltaE: 0.40
    }));
  };

  const setAllOqcPass = () => {
    setOqcForm(prev => ({
      ...prev,
      physicalInspection: 'Pass',
      adhesion: 'Pass',
      conductivity: 'Pass',
      deltaE: 0.42,
      dftMicrons: 45,
      glossGU: 88
    }));
  };

  const setAllPdiPass = () => {
    setPdiForm(prev => ({
      ...prev,
      packingBoxCondition: 'Pass',
      traceabilityBatchNo: 'Pass',
      quantityMatch: 'Pass',
      dunnageProtection: 'Pass',
      coaIncluded: 'Pass',
      vehicleReadiness: 'Pass'
    }));
  };

  // Handlers
  const handleFpaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tolerance = fpaForm.deltaToleranceLimit !== undefined ? fpaForm.deltaToleranceLimit : 0.70;
    const isPass = fpaForm.deltaE <= tolerance && fpaForm.adhesionPercent === 100;
    createFPARecord({
      ...fpaForm,
      deltaToleranceLimit: tolerance,
      overallResult: isPass ? 'Approved' : 'Hold',
      plant: activePlant,
      date: new Date().toISOString().split('T')[0]
    });
    setShowFpaModal(false);
  };

  const handleIqcSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasFailures = [
      iqcForm.damage, iqcForm.scratch, iqcForm.sinkMark, iqcForm.shortFill,
      iqcForm.bubble, iqcForm.pinMark, iqcForm.dustSpot, iqcForm.overPaint,
      iqcForm.paintMissing, iqcForm.colour, iqcForm.overallFinishing
    ].some(val => val === 'Fail');

    const newRecord: IQCInspectionRecord = {
      ...iqcForm,
      reportNo: `IQC-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString().split('T')[0],
      plant: activePlant,
      status: hasFailures ? 'Hold' : 'Accepted',
      inspector: currentUser.name
    };
    addIQCRecord(newRecord);
    clearFormDraft('qa_legacy_iqc::active');
    setShowIqcModal(false);
  };

  const handleIpqcSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasFailures = [
      ipqcForm.bubble, ipqcForm.dustSpot, ipqcForm.overPaint,
      ipqcForm.paintMissing, ipqcForm.overallFinishing, ipqcForm.adhesionTest
    ].some(v => v === 'Fail') || ipqcForm.deltaE > 0.70;

    const newRecord: IPQCRecord = {
      ...ipqcForm,
      reportNo: `IPQ-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString().split('T')[0],
      plant: activePlant,
      result: hasFailures ? 'Hold' : 'Pass',
      inspector: currentUser.name
    };
    addIPQCRecord(newRecord);
    setShowIpqcModal(false);
  };

  const handleOqcSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasFailures = [
      oqcForm.physicalInspection,
      oqcForm.adhesion
    ].some(v => v === 'Fail') || oqcForm.deltaE > 0.70;

    const newRecord: FinalQualityRelease = {
      releaseId: `REL-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString().split('T')[0],
      plant: activePlant,
      woNo: oqcForm.woNo,
      customer: oqcForm.customer,
      partCode: oqcForm.partCode,
      color: oqcForm.color,
      offeredQty: oqcForm.offeredQty,
      sampledQty: oqcForm.sampledQty,
      passedQty: oqcForm.passedQty,
      rejectedQty: oqcForm.rejectedQty,
      dftMicrons: oqcForm.dftMicrons,
      glossGU: oqcForm.glossGU,
      physicalInspection: oqcForm.physicalInspection,
      conductivity: oqcForm.conductivity,
      adhesion: oqcForm.adhesion,
      deltaE: oqcForm.deltaE,
      oqcStatus: hasFailures ? 'Hold' : 'Accepted',
      oqcDate: new Date().toISOString().split('T')[0],
      oqcInspector: currentUser.name,
      packingBoxCondition: 'Pass',
      traceabilityBatchNo: 'Pass',
      quantityMatch: 'Pass',
      dunnageProtection: 'Pass',
      coaIncluded: 'Pass',
      vehicleReadiness: 'Pass',
      pdiStatus: 'Hold',
      inspector: currentUser.name,
      plantHeadSign: oqcForm.plantHeadSign
    };
    addOQCRelease(newRecord);
    setShowOqcModal(false);
  };

  const handlePdiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasFailures = [
      pdiForm.packingBoxCondition,
      pdiForm.traceabilityBatchNo,
      pdiForm.quantityMatch,
      pdiForm.dunnageProtection,
      pdiForm.coaIncluded
    ].some(v => v === 'Fail');

    submitPdiClearance(pdiForm.releaseId || pdiForm.woNo, {
      totalBoxes: pdiForm.totalBoxes,
      sampledBoxes: pdiForm.sampledBoxes,
      packingBoxCondition: pdiForm.packingBoxCondition,
      traceabilityBatchNo: pdiForm.traceabilityBatchNo,
      quantityMatch: pdiForm.quantityMatch,
      dunnageProtection: pdiForm.dunnageProtection,
      coaIncluded: pdiForm.coaIncluded,
      vehicleReadiness: pdiForm.vehicleReadiness,
      pdiStatus: hasFailures ? 'Hold' : 'Cleared for Invoicing',
      pdiDate: new Date().toISOString().split('T')[0],
      pdiInspector: currentUser.name
    });

    setShowPdiModal(false);
  };

  const handleUniIqcSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniIqcForm.jobId) return;
    submitPreSprayIQC(uniIqcForm.jobId, uniIqcForm.approvedPcs, uniIqcForm.rejectedPcs, uniIqcForm.notes);
    clearFormDraft('qa_uni_iqc::active');
    setShowUniversalIqcModal(false);
  };

  const handleUniQaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniQaForm.jobId) return;
    submitFinalQA(uniQaForm.jobId, uniQaForm.deltaE, uniQaForm.adhesionPass, uniQaForm.finalPassedQty, uniQaForm.notes);
    clearFormDraft('qa_uni_qa::active');
    setShowUniversalQaModal(false);
  };

  const isDeltaEPass = fpaForm.deltaE <= (fpaForm.deltaToleranceLimit !== undefined ? fpaForm.deltaToleranceLimit : 0.70);

  const activeGateSubInfo = (() => {
    if (activeSubTab === 'IQC') {
      return {
        current: iqcViewTab,
        onChange: (next: 'PENDING' | 'COMPLETED') => {
          setIqcViewTab(next);
          setGlobalSubTab(next);
        },
        pendingCount: pendingInwards.length,
        completedCount: iqcRecords.filter(r => matchesPlant(r.plant, activePlant)).length,
        pendingLabel: 'Pending Inward',
        completedLabel: 'IQC Reports'
      };
    }
    if (activeSubTab === 'FPA') {
      return {
        current: fpaViewTab,
        onChange: setFpaViewTab,
        pendingCount: pendingFpaJobs.length,
        completedCount: fpaRecords.filter(r => matchesPlant(r.plant, activePlant)).length,
        pendingLabel: 'Pending Golden',
        completedLabel: 'FPA Reports'
      };
    }
    if (activeSubTab === 'IPQC') {
      return {
        current: ipqcViewTab,
        onChange: setIpqcViewTab,
        pendingCount: activeIpqcJobs.length,
        completedCount: groupedIpqcJobCards.length,
        pendingLabel: 'Active Lines',
        completedLabel: 'Audit Logs'
      };
    }
    if (activeSubTab === 'OQC') {
      return {
        current: oqcViewTab,
        onChange: setOqcViewTab,
        pendingCount: readyOqcModelRows.length,
        completedCount: qualityReleases.filter(r => matchesPlant(r.plant, activePlant)).length,
        pendingLabel: 'Ready Lots',
        completedLabel: 'OQC Reports'
      };
    }
    if (activeSubTab === 'PDI') {
      return {
        current: pdiViewTab,
        onChange: setPdiViewTab,
        pendingCount: pendingPdiReleases.length,
        completedCount: clearedPdiReleases.length,
        pendingLabel: 'Ready for PDI',
        completedLabel: 'Cleared Certs'
      };
    }
    return null;
  })();

  const handleSelectQaTab = (tab: QaTabKey) => {
    if (!allowedQaGates.includes(tab)) return;
    setActiveSubTab(tab);
    setGlobalSubTab(tab);
    setSearchQuery('');
    setIsFilterOpen(false);
  };

  const renderIqcMaterialLineItemsTable = (
    items: Array<{
      id?: string;
      itemCode?: string;
      materialName: string;
      challanQty: number;
      actualQty?: number;
      unit: string;
      condition?: string;
      isReceived?: boolean;
      shortageQty?: number;
    }>,
    options?: { showVerification?: boolean; title?: string; totalLabel?: string }
  ) => {
    if (!items || items.length === 0) return null;
    const showVerification = Boolean(options?.showVerification);
    const headingText =
      options?.title ||
      `Material Line Items (${items.length} ${items.length === 1 ? 'Item' : 'Items'})`;
    const totalSummaryText = options?.totalLabel || 'Total Quantity Received';
    const breakdown = formatUnitBreakdown(
      items.map(it => ({
        quantity: Number(showVerification ? (it.actualQty ?? it.challanQty) : it.challanQty) || 0,
        unit: it.unit || 'Pcs'
      }))
    );

    return (
      <div className="space-y-2">
        <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
          {headingText}
        </span>

        {/* Unified Desktop & Mobile Table (Horizontal scroll on compact screens) */}
        <div className="border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className={`w-full text-left text-xs border-collapse ${showVerification ? 'min-w-[660px]' : 'min-w-[560px]'}`}>
              <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                <tr className="divide-x divide-[#ececec]">
                  <th className="py-2.5 px-3 text-center w-14 whitespace-nowrap">SR NO.</th>
                  <th className="py-2.5 px-3 text-left w-32 whitespace-nowrap">ITEM / PART CODE</th>
                  <th className="py-2.5 px-3 text-left whitespace-nowrap">MATERIAL DESCRIPTION</th>
                  {showVerification && (
                    <th className="py-2.5 px-3 text-center w-24 whitespace-nowrap">CHALLAN</th>
                  )}
                  <th className="py-2.5 px-3 text-center w-28 whitespace-nowrap">
                    {showVerification ? 'RECEIVED' : 'QUANTITY'}
                  </th>
                  <th className="py-2.5 px-3 text-center w-20 whitespace-nowrap">UNIT</th>
                  {showVerification && (
                    <th className="py-2.5 px-3 text-center w-28 whitespace-nowrap">STATUS</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                {items.map((it, idx) => {
                  const qtyVal = Number(showVerification ? (it.actualQty ?? it.challanQty) : it.challanQty) || 0;
                  const statusLabel = (it.shortageQty || 0) > 0
                    ? `-${it.shortageQty} Short`
                    : it.isReceived === false
                      ? 'Not Recv'
                      : 'Verified';
                  const isShort = (it.shortageQty || 0) > 0 || it.isReceived === false;
                  return (
                    <tr key={it.id || idx} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition">
                      <td className="py-2.5 px-3 text-center font-mono text-[#777b86] whitespace-nowrap">{idx + 1}</td>
                      <td className="py-2.5 px-3 text-left font-mono font-semibold text-[#17191c] whitespace-nowrap">
                        {(it.itemCode || '').trim() || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-left font-medium text-[#17191c]">
                        {it.materialName}
                      </td>
                      {showVerification && (
                        <td className="py-2.5 px-3 text-center font-mono text-[#777b86] whitespace-nowrap">
                          {Number(it.challanQty || 0).toLocaleString('en-IN')}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#8a6521] whitespace-nowrap">
                        {qtyVal.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#777b86] whitespace-nowrap">
                        {it.unit || 'Pcs'}
                      </td>
                      {showVerification && (
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                            isShort
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          }`}>
                            {statusLabel}
                          </span>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-[#dcdfe4] bg-[#fafafb]">
                {breakdown.isSingleUnit ? (
                  <tr className="divide-x divide-[#ececec] bg-[#f2f2f3] font-bold">
                    <td
                      colSpan={showVerification ? 4 : 3}
                      className="py-2.5 px-3 text-right text-[11px] uppercase tracking-wider text-[#17191c] whitespace-nowrap"
                    >
                      {totalSummaryText}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-xs text-[#17191c] whitespace-nowrap">
                      {breakdown.totalQty.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 text-center text-xs text-[#777b86] whitespace-nowrap">
                      {breakdown.primaryUnit}
                    </td>
                    {showVerification && <td className="py-2.5 px-3" />}
                  </tr>
                ) : (
                  <>
                    {breakdown.multiItemUnitTotals.map(u => (
                      <tr key={u.unit} className="divide-x divide-[#ececec] font-semibold">
                        <td
                          colSpan={showVerification ? 4 : 3}
                          className="py-2 px-3 text-right text-[11px] uppercase tracking-wider text-[#17191c] whitespace-nowrap"
                        >
                          Sub-Total ({u.unit} • {u.itemCount} items)
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-xs text-[#17191c] whitespace-nowrap">
                          {u.quantity.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 px-3 text-center text-xs text-[#777b86] whitespace-nowrap">{u.unit}</td>
                        {showVerification && <td className="py-2 px-3" />}
                      </tr>
                    ))}
                    <tr className="divide-x divide-[#ececec] bg-[#f2f2f3] font-bold">
                      <td
                        colSpan={showVerification ? 4 : 3}
                        className="py-2.5 px-3 text-right text-[11px] uppercase tracking-wider text-[#17191c] whitespace-nowrap"
                      >
                        Consolidated Total ({items.length} Line Items)
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs text-[#17191c] whitespace-nowrap">
                        {items.length} Items
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs text-[#777b86] whitespace-nowrap">Various</td>
                      {showVerification && <td className="py-2.5 px-3" />}
                    </tr>
                  </>
                )}
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderIqcSamplingBreakdownTable = (
    report: IQCInspectionRecord,
    linkedInward?: MaterialInwardRecord
  ) => {
    const mergedItems =
      report.items && report.items.length > 0
        ? report.items.map((it, idx) => ({
            ...it,
            itemCode: it.itemCode || linkedInward?.items?.[idx]?.itemCode || ''
          }))
        : undefined;

    const summary = computeIqcSamplingSummary(mergedItems, {
      partDescription: report.partDescription,
      partComponent: report.partComponent,
      partCode: report.partCode || linkedInward?.items?.[0]?.itemCode || '',
      invQuantity: report.invQuantity,
      totalQty: report.totalQty,
      actualReceived: report.actualReceived,
      shortageQty: report.shortageQty,
      uom: report.uom,
      unit: report.unit,
      sampleSize: report.sampleSize,
      sampledQty: report.sampledQty,
      passQty: report.passQty,
      rejectQty: report.rejectQty,
      rejectionDetail: report.rejectionDetail
    });

    if (summary.items.length === 0) return null;

    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
            Sampling Breakdown &amp; Inward Coverage ({summary.items.length}{' '}
            {summary.items.length === 1 ? 'Model' : 'Models'})
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10.5px] font-mono font-bold">
            Checked {summary.totalSampledQty.toLocaleString('en-IN')} /{' '}
            {summary.totalInwardQty.toLocaleString('en-IN')} {summary.primaryUom} (
            {formatIqcPercent(summary.overallSamplingPct)})
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[660px]">
              <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
                <tr className="divide-x divide-[#ececec]">
                  <th className="py-2.5 px-3 text-center w-12 whitespace-nowrap">#</th>
                  <th className="py-2.5 px-3 text-left whitespace-nowrap">MODEL / MATERIAL</th>
                  <th className="py-2.5 px-3 text-center w-28 whitespace-nowrap">INWARD QTY</th>
                  <th className="py-2.5 px-3 text-center w-36 whitespace-nowrap">SAMPLED (CHK %)</th>
                  <th className="py-2.5 px-3 text-center w-32 whitespace-nowrap">PASS / REJECT</th>
                  <th className="py-2.5 px-3 text-left whitespace-nowrap">OBSERVATION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                {summary.items.map((it, idx) => (
                  <tr key={it.id || idx} className="divide-x divide-[#ececec] hover:bg-[#fafafb] transition">
                    <td className="py-2.5 px-3 text-center font-mono text-[#777b86] whitespace-nowrap">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 text-left">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(it.itemCode || '').trim() && (
                          <span className="px-1.5 py-0.5 rounded bg-[#f2f2f3] text-[#17191c] font-mono text-[10px] font-bold border border-[#dcdfe4] shrink-0">
                            {it.itemCode}
                          </span>
                        )}
                        <span className="font-medium text-[#17191c]">{it.materialName}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-[#17191c] whitespace-nowrap">
                      {it.inwardQty.toLocaleString('en-IN')} {it.unit}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                      <span className="font-bold text-[#8a6521]">
                        {it.sampleSize.toLocaleString('en-IN')} {it.unit}
                      </span>{' '}
                      <span className="text-[10.5px] text-[#777b86]">
                        ({formatIqcPercent(it.samplingPercentage)})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap font-mono text-[11px]">
                      <span className="text-emerald-700 font-bold">{it.passQty}</span>
                      <span className="text-[#979799] mx-1">/</span>
                      <span className={it.rejectQty > 0 ? 'text-rose-700 font-bold' : 'text-[#777b86]'}>
                        {it.rejectQty} Rej
                      </span>
                      {it.rejectQty > 0 && (
                        <span className="ml-1 text-[10px] text-rose-700">
                          ({formatIqcPercent(it.rejectionPercent)})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-left text-[11px] text-[#777b86]">
                      {it.defectDetail}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-[#dcdfe4] bg-[#f2f2f3] font-bold">
                <tr className="divide-x divide-[#ececec] text-[#17191c]">
                  <td colSpan={2} className="py-2.5 px-3 text-right text-[11px] uppercase tracking-wider whitespace-nowrap">
                    Total Checked ({summary.items.length} {summary.items.length === 1 ? 'Model' : 'Models'})
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs whitespace-nowrap">
                    {summary.totalInwardQty.toLocaleString('en-IN')} {summary.primaryUom}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs text-[#8a6521] whitespace-nowrap">
                    {summary.totalSampledQty.toLocaleString('en-IN')} {summary.primaryUom} (
                    {formatIqcPercent(summary.overallSamplingPct)})
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-[11px] whitespace-nowrap">
                    <span className="text-emerald-700">{summary.totalPassQty} Pass</span>
                    <span className="text-[#979799] mx-1">•</span>
                    <span className={summary.totalRejectQty > 0 ? 'text-rose-700' : 'text-[#777b86]'}>
                      {summary.totalRejectQty} Rej ({formatIqcPercent(summary.overallRejectionPct)})
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-left text-[11px] font-normal text-[#777b86]">
                    {summary.totalRejectQty === 0
                      ? '100% sampled lots compliant'
                      : `${summary.totalRejectQty} rejected in sample`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Mobile Cards (<640px) */}
        <div className="sm:hidden space-y-2">
          {summary.items.map((it, idx) => (
            <div key={it.id || idx} className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#17191c] truncate">
                    {idx + 1}. {it.materialName}
                  </div>
                  {(it.itemCode || '').trim() && (
                    <div className="text-[10.5px] font-mono text-[#777b86] mt-0.5">{it.itemCode}</div>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold shrink-0">
                  {formatIqcPercent(it.samplingPercentage)} Chk
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono pt-1 border-t border-[#ececec]">
                <span className="text-[#777b86]">
                  Sample:{' '}
                  <strong className="text-[#17191c]">
                    {it.sampleSize.toLocaleString('en-IN')} / {it.inwardQty.toLocaleString('en-IN')} {it.unit}
                  </strong>
                </span>
                <span>
                  <strong className="text-emerald-700">{it.passQty} OK</strong>
                  <span className="text-[#979799] mx-1">•</span>
                  <strong className={it.rejectQty > 0 ? 'text-rose-700' : 'text-[#777b86]'}>
                    {it.rejectQty} Rej
                  </strong>
                </span>
              </div>
              {it.defectDetail && (
                <div className="text-[11px] text-[#777b86]">{it.defectDetail}</div>
              )}
            </div>
          ))}
          <div className="rounded-[14px] bg-[#f2f2f3] border border-[#dcdfe4] px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="font-bold text-[#17191c]">
              TOTAL ({summary.items.length} Models)
            </span>
            <span className="font-bold text-[#8a6521]">
              {summary.totalSampledQty.toLocaleString('en-IN')} / {summary.totalInwardQty.toLocaleString('en-IN')}{' '}
              {summary.primaryUom} ({formatIqcPercent(summary.overallSamplingPct)})
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderIqcAspectsBreakdown = (aspects?: IQCAspectItem[]) => {
    const list = aspects || [];
    if (list.length === 0) return null;

    const passCount = list.filter(a => String(a.result).toLowerCase().includes('pass')).length;
    const naCount = list.filter(a => {
      const r = String(a.result).toLowerCase();
      return r === 'n/a' || r === 'na';
    }).length;
    const failCount = Math.max(0, list.length - passCount - naCount);

    const getResultBadgeClass = (rawResult: string) => {
      const lower = rawResult.toLowerCase();
      if (lower.includes('pass')) {
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      }
      if (lower === 'n/a' || lower === 'na') {
        return 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]';
      }
      return 'bg-rose-50 text-rose-700 border-rose-200';
    };

    const getImpactBadgeClass = (impact: string) =>
      impact === 'Critical'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]';

    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
            {list.length} Core Quality Parameters &amp; Inspection Aspects
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono font-bold">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {passCount} Pass
            </span>
            {failCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                {failCount} Fail
              </span>
            )}
            {naCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#f2f2f3] text-[#777b86] border border-[#dcdfe4]">
                {naCount} N/A
              </span>
            )}
          </div>
        </div>

        {/* Desktop Editorial Table (Fixed proportional widths, clean text wrapping, no horizontal overflow) */}
        <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
          <table className="w-full table-fixed text-left text-xs border-collapse">
            <thead className="bg-[#f2f2f3] text-[#17191c] font-bold border-b border-[#ececec] text-[10.5px] uppercase tracking-wider">
              <tr className="divide-x divide-[#ececec]">
                <th className="py-2.5 px-2.5 text-center w-10">#</th>
                <th className="py-2.5 px-3 text-left w-[35%]">PARAMETER &amp; METHOD</th>
                <th className="py-2.5 px-2.5 text-center w-24">IMPACT</th>
                <th className="py-2.5 px-2.5 text-center w-24">RESULT</th>
                <th className="py-2.5 px-3 text-left">OBSERVATION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ececec] text-[#17191c]">
              {list.map((asp, idx) => {
                const resStr = String(asp.result || '-');
                const lower = resStr.toLowerCase();
                const isFail = !lower.includes('pass') && lower !== 'n/a' && lower !== 'na';
                return (
                  <tr
                    key={`${asp.srNo}-${idx}`}
                    className={`divide-x divide-[#ececec] align-top transition ${
                      isFail ? 'bg-rose-50/35 hover:bg-rose-50/55' : 'hover:bg-[#fafafb]'
                    }`}
                  >
                    <td className="py-3 px-2.5 text-center font-mono text-[#777b86]">
                      {asp.srNo}
                    </td>
                    <td className="py-3 px-3 min-w-0">
                      <div className="font-semibold text-[#17191c] leading-snug break-words">
                        {asp.aspect}
                      </div>
                      {asp.methodOfMeasurement && (
                        <div className="text-[11px] text-[#777b86] leading-snug mt-0.5 break-words">
                          {asp.methodOfMeasurement}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2.5 text-center">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${getImpactBadgeClass(
                          asp.impact
                        )}`}
                      >
                        {asp.impact}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 text-center">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border whitespace-nowrap ${getResultBadgeClass(
                          resStr
                        )}`}
                      >
                        {resStr}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[11.5px] text-[#17191c] leading-relaxed break-words whitespace-normal">
                      {asp.observation || '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (<640px) */}
        <div className="sm:hidden space-y-2">
          {list.map((asp, idx) => {
            const resStr = String(asp.result || '-');
            const lower = resStr.toLowerCase();
            const isFail = !lower.includes('pass') && lower !== 'n/a' && lower !== 'na';
            return (
              <div
                key={`${asp.srNo}-${idx}`}
                className={`rounded-[16px] border p-3 space-y-1.5 ${
                  isFail ? 'bg-rose-50/40 border-rose-200' : 'bg-[#fafafb] border-[#ececec]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-[#17191c] leading-snug min-w-0">
                    <span className="font-mono text-[#777b86] mr-1">{asp.srNo}.</span>
                    {asp.aspect}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0 ${getResultBadgeClass(
                      resStr
                    )}`}
                  >
                    {resStr}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#777b86]">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${getImpactBadgeClass(
                      asp.impact
                    )}`}
                  >
                    {asp.impact}
                  </span>
                  {asp.methodOfMeasurement && (
                    <span className="leading-snug">{asp.methodOfMeasurement}</span>
                  )}
                </div>
                {asp.observation && (
                  <div className="text-[11.5px] text-[#17191c] pt-1 border-t border-[#ececec] leading-relaxed break-words">
                    {asp.observation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Master Quality Gates Canvas Tabs — Hidden in Staff Top Workflow Bar mode */}
      {!isStaffWorkflowMode(currentUser) && (
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {allowedQaGates.includes('IQC') && (
        <button
          type="button"
          onClick={() => handleSelectQaTab('IQC')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'IQC'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Package className={`w-3.5 h-3.5 ${activeSubTab === 'IQC' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Inward (IQC)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            pendingInwards.length > 0
              ? 'bg-amber-100 text-amber-900'
              : activeSubTab === 'IQC' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {pendingInwards.length > 0 ? `${pendingInwards.length} Due` : iqcRecords.filter(r => matchesPlant(r.plant, activePlant)).length}
          </span>
        </button>
        )}

        {allowedQaGates.includes('FPA') && (
        <button
          type="button"
          onClick={() => handleSelectQaTab('FPA')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'FPA'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Sparkles className={`w-3.5 h-3.5 ${activeSubTab === 'FPA' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Golden (FPA)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            fpaPendingCount > 0
              ? 'bg-amber-100 text-amber-900'
              : activeSubTab === 'FPA' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {fpaPendingCount > 0 ? `${fpaPendingCount} Due` : fpaRecords.filter(r => matchesPlant(r.plant, activePlant)).length}
          </span>
        </button>
        )}

        {allowedQaGates.includes('IPQC') && (
        <button
          type="button"
          onClick={() => handleSelectQaTab('IPQC')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'IPQC'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Clock className={`w-3.5 h-3.5 ${activeSubTab === 'IPQC' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>In-Process (IPQC)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            activeSubTab === 'IPQC' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {ipqcRecords.filter(r => matchesPlant(r.plant, activePlant)).length}
          </span>
        </button>
        )}

        {allowedQaGates.includes('OQC') && (
        <button
          type="button"
          onClick={() => handleSelectQaTab('OQC')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'OQC'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <CheckCircle2 className={`w-3.5 h-3.5 ${activeSubTab === 'OQC' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Outward (OQC)</span>
          {(() => {
            const totalApproved = qualityReleases.filter(
              r => matchesPlant(r.plant, activePlant) && r.oqcStatus === 'Accepted'
            ).length;
            return (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                readyOqcModelRows.length > 0
                  ? 'bg-amber-100 text-amber-900'
                  : activeSubTab === 'OQC' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
              }`}>
                {readyOqcModelRows.length > 0 ? `${readyOqcModelRows.length} Due` : totalApproved}
              </span>
            );
          })()}
        </button>
        )}

        {allowedQaGates.includes('PDI') && (
        <button
          type="button"
          onClick={() => handleSelectQaTab('PDI')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'PDI'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Truck className={`w-3.5 h-3.5 ${activeSubTab === 'PDI' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Dispatch (PDI)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
            pdiPendingCount > 0
              ? 'bg-amber-100 text-amber-900'
              : activeSubTab === 'PDI' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
          }`}>
            {pdiPendingCount > 0 ? `${pdiPendingCount} Due` : clearedPdiReleases.length}
          </span>
        </button>
        )}
      </div>
      )}

      {allowedQaGates.length === 0 ? (
        <div className="bg-white rounded-[20px] border border-[#ececec] p-8 text-center shadow-2xs">
          <ShieldAlert className="w-8 h-8 text-[#c09748] mx-auto mb-2" />
          <h3 className="font-serif text-lg text-[#17191c]">No QC Gates Assigned</h3>
          <p className="text-xs text-[#777b86] mt-1">
            Contact Super Admin to enable IQC, FPA, IPQC, OQC, or PDI gate access for your account.
          </p>
        </div>
      ) : (
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
          {/* Unified QA Gate Container (IQC, FPA, IPQC, OQC, PDI) */}
          {/* Unified Toolbar: Inline Gate Switcher (or Serif Summary fallback) + Compact Search + Filter Trigger */}
          <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
            <div className="order-1 flex items-center gap-2 min-w-0 w-full lg:w-auto overflow-x-auto no-scrollbar shrink-0">
              {activeGateSubInfo ? (
                <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => activeGateSubInfo.onChange('PENDING')}
                    className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      activeGateSubInfo.current === 'PENDING'
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                        : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                    }`}
                  >
                    <Clock className={`w-3.5 h-3.5 ${activeGateSubInfo.current === 'PENDING' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                    <span>{activeGateSubInfo.pendingLabel}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      activeGateSubInfo.current === 'PENDING' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}>
                      {activeGateSubInfo.pendingCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => activeGateSubInfo.onChange('COMPLETED')}
                    className={`flex-1 sm:flex-none h-7 px-3.5 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      activeGateSubInfo.current === 'COMPLETED'
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                        : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                    }`}
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 ${activeGateSubInfo.current === 'COMPLETED' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                    <span>{activeGateSubInfo.completedLabel}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      activeGateSubInfo.current === 'COMPLETED' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-white text-[#777b86]'
                    }`}>
                      {activeGateSubInfo.completedCount}
                    </span>
                  </button>
                </div>
              ) : (
                <span className="hidden md:inline text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
                  {getQaTabTitleSummary()}
                </span>
              )}
            </div>

            <div className="order-2 w-full lg:w-auto lg:flex-1 flex items-center lg:justify-end gap-1.5 sm:gap-2 min-w-0">
              <div className="relative flex-1 min-w-0 lg:max-w-[280px]">
                <div className="absolute inset-y-0 left-0 pl-2.5 sm:pl-3 flex items-center pointer-events-none">
                  <Search className="w-3.5 h-3.5 text-[#777b86]" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={getQaSearchPlaceholder()}
                  style={{ paddingLeft: '28px' }}
                  className="w-full h-8 pr-7 sm:pr-8 rounded-full bg-[#fafafb] border border-[#dcdfe4] text-xs text-[#17191c] placeholder:text-[#a3a6af] focus:outline-none focus-visible:outline-none focus:border-[#c09748] focus:bg-white transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-2.5 sm:pr-3 flex items-center text-[#777b86] hover:text-[#17191c] cursor-pointer"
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
          </div>

          <ActiveFilterChips
            filters={activeFilters}
            onChange={setActiveFilters}
            onOpenFilter={() => setIsFilterOpen(true)}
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
            statusLabel={tabFilterConfig.statusLabel}
            statusOptions={tabFilterConfig.statusOptions}
            getMatchCount={getDraftMatchCount}
          />

      {/* IQC SECTION HEADER & SUB-TABS */}
      {activeSubTab === 'IQC' && (
        <div className="p-3 sm:p-4 space-y-4">

      {/* TAB 0A: PENDING MATERIAL INWARDS (AWAITING IQC INSPECTION) */}
      {iqcViewTab === 'PENDING' && (
        <div className="space-y-3">
          {filteredPendingInwards.length === 0 ? (
            <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
              <ShieldCheck className="w-8 h-8 text-[#c09748] mx-auto" />
              <h4 className="font-serif text-base text-[#17191c]">All Inwards Cleared</h4>
              <p className="text-xs text-[#777b86]">No inward shipments matching the current filter or search criteria.</p>
              {(searchQuery.trim() || activeFilterCount > 0) && (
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
              {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[20%]">INWARD REF</th>
                      <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                      <th className="py-2.5 px-3 w-[30%]">CUSTOMER / VENDOR</th>
                      <th className="py-2.5 px-2.5 w-[13%] text-right">QTY</th>
                      <th className="py-2.5 px-3 w-[24%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredPendingInwards.map(inw => {
                      const isUnread = Boolean(inw.srNo) && isQaRecordUnread(`IQC_INW:${inw.srNo}`);
                      return (
                        <tr key={inw.srNo} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New inward shipment awaiting IQC" />
                              <span className="truncate">{inw.srNo}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {inw.date ? formatDateDDMMYYYY(inw.date) : '-'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={inw.partyName}>
                            {inw.partyName}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                            {Number(inw.quantity || inw.totalQuantity || 0).toLocaleString('en-IN')} {inw.unit || 'Pcs'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`IQC_INW:${inw.srNo}`);
                                  setSelectedPendingInwardForView(inw);
                                }}
                                className="px-2.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span className="hidden xl:inline">Details</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`IQC_INW:${inw.srNo}`);
                                  openMasterIqcForInward(inw);
                                }}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-[#8a6521]" />
                                <span>Inspect</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'INWARD',
                                      key: inw.srNo,
                                      entityLabel: 'Gate Inward Entry',
                                      title: `Delete Gate Inward ${inw.srNo}`,
                                      cascadeItems: ['Linked IQC Reports', 'GRNs & Stock Batches', 'Priorities, Job Cards & Downstream Steps']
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
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredPendingInwards.map(inw => {
                  const isUnread = Boolean(inw.srNo) && isQaRecordUnread(`IQC_INW:${inw.srNo}`);
                  return (
                    <div key={inw.srNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                      {/* Row 1: Inward Ref + Date */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} title="New inward shipment" />
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">{inw.srNo}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {inw.date ? formatDateDDMMYYYY(inw.date) : '-'}
                        </span>
                      </div>

                      {/* Row 2: Party + Challan */}
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{inw.partyName}</div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">{inw.challanNo || '-'}</span>
                      </div>

                      {/* Row 3: Material + Qty */}
                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span className="text-[#777b86] truncate">{inw.descriptionOfMaterial || inw.materialCategory || 'Substrate'}</span>
                        <span className="font-mono font-bold text-[#17191c] shrink-0">
                          {Number(inw.quantity || inw.totalQuantity || 0).toLocaleString('en-IN')} {inw.unit || 'Pcs'}
                        </span>
                      </div>

                      {/* Row 4: Status + Details & Inspect */}
                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[11px] text-amber-800">Awaiting IQC</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              markQaRecordSeen(`IQC_INW:${inw.srNo}`);
                              setSelectedPendingInwardForView(inw);
                            }}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              markQaRecordSeen(`IQC_INW:${inw.srNo}`);
                              openMasterIqcForInward(inw);
                            }}
                            className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#8a6521]" />
                            <span>Inspect</span>
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: 'INWARD',
                                  key: inw.srNo,
                                  entityLabel: 'Gate Inward Entry',
                                  title: `Delete Gate Inward ${inw.srNo}`,
                                  cascadeItems: ['Linked IQC Reports', 'GRNs & Stock Batches', 'Priorities, Job Cards & Downstream Steps']
                                })
                              }
                              className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer active:scale-95"
                              title="Super Admin Cascade Delete Inward"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 0B: COMPLETED IQC MASTER REPORTS */}
      {iqcViewTab === 'COMPLETED' && (
        <div className="space-y-3">
          {filteredIqcRecords.length === 0 ? (
            <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
              <FileText className="w-8 h-8 text-[#979799] mx-auto" />
              <h4 className="font-serif text-base text-[#17191c]">No IQC Reports Found</h4>
              <p className="text-xs text-[#777b86]">No completed IQC reports match your current filter or search criteria.</p>
              {(searchQuery.trim() || activeFilterCount > 0) && (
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
              {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[20%]">REPORT NO</th>
                      <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                      <th className="py-2.5 px-3 w-[32%]">VENDOR / CUSTOMER</th>
                      <th className="py-2.5 px-2.5 w-[14%] text-right">VERIFIED QTY</th>
                      <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {filteredIqcRecords.map(rec => {
                      const isUnread = Boolean(rec.reportNo) && isQaRecordUnread(`IQC_REP:${rec.reportNo}`);
                      const isAccepted = rec.status === 'Accepted' || rec.status === 'Passed';
                      const isRejected = rec.status === 'Rejected';
                      const accQty = rec.acceptedQuantity ?? rec.invQuantity ?? rec.totalQty ?? 0;
                      const unit = rec.uom || rec.unit || 'Pcs';

                      return (
                        <tr key={rec.reportNo} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New IQC report" />
                              <span className="truncate">{rec.reportNo}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                            {rec.inspectionDate || rec.date ? formatDateDDMMYYYY(rec.inspectionDate || rec.date) : '-'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={rec.vendorCustomer || rec.supplierCustomer}>
                            {rec.vendorCustomer || rec.supplierCustomer}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap">
                            <span className={isRejected ? 'text-rose-700' : isAccepted ? 'text-[#8a6521]' : 'text-amber-800'}>
                              {Number(accQty).toLocaleString('en-IN')} {unit}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`IQC_REP:${rec.reportNo}`);
                                  setSelectedIqcReportForView(rec);
                                }}
                                className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'IQC',
                                      key: rec.reportNo,
                                      entityLabel: 'IQC Inspection Report',
                                      title: `Delete IQC Report ${rec.reportNo}`,
                                      cascadeItems: [
                                        'Linked GRNs & Stock Batches',
                                        'Priorities & Job Cards',
                                        'FPA, IPQC, OQC, PDI & Packing',
                                        'Resets Gate Inward to Pending IQC'
                                      ]
                                    })
                                  }
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                  title="Super Admin Cascade Delete IQC Report"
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

              {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {filteredIqcRecords.map(rec => {
                  const isUnread = Boolean(rec.reportNo) && isQaRecordUnread(`IQC_REP:${rec.reportNo}`);
                  const isAccepted = rec.status === 'Accepted' || rec.status === 'Passed';
                  const isRejected = rec.status === 'Rejected';
                  const accQty = rec.acceptedQuantity ?? rec.invQuantity ?? rec.totalQty ?? 0;
                  const invQty = rec.invQuantity ?? rec.totalQty ?? 0;
                  const unit = rec.uom || rec.unit || 'Pcs';

                  return (
                    <div key={rec.reportNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UnreadRecordDot show={isUnread} title="New IQC report" />
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">{rec.reportNo}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                          {rec.inspectionDate || rec.date ? formatDateDDMMYYYY(rec.inspectionDate || rec.date) : '-'}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">
                          {rec.vendorCustomer || rec.supplierCustomer}
                        </div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0">{rec.invoiceChallanNo || '-'}</span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span className="text-[#777b86] truncate">{rec.partDescription || rec.partComponent || rec.partCode}</span>
                        <span className="font-mono font-bold text-[#17191c] shrink-0">
                          {Number(accQty).toLocaleString('en-IN')} / {Number(invQty).toLocaleString('en-IN')} {unit}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <span className={`font-mono font-bold text-[11px] ${isRejected ? 'text-rose-700' : isAccepted ? 'text-[#8a6521]' : 'text-amber-800'}`}>
                          {rec.status}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              markQaRecordSeen(`IQC_REP:${rec.reportNo}`);
                              setSelectedIqcReportForView(rec);
                            }}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: 'IQC',
                                  key: rec.reportNo,
                                  entityLabel: 'IQC Inspection Report',
                                  title: `Delete IQC Report ${rec.reportNo}`,
                                  cascadeItems: [
                                    'Linked GRNs & Stock Batches',
                                    'Priorities & Job Cards',
                                    'FPA, IPQC, OQC, PDI & Packing',
                                    'Resets Gate Inward to Pending IQC'
                                  ]
                                })
                              }
                              className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer active:scale-95"
                              title="Super Admin Cascade Delete IQC Report"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      </div>
    )}

      {/* TAB 0A: PRE-SPRAY SUBSTRATE IQC (UNIVERSAL JOB ID) */}
      {activeSubTab === 'UNIVERSAL_IQC' && (
        <div className="p-3 sm:p-4 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ececec]">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-mono font-bold">
                  PRE-SPRAY SUBSTRATE GATE
                </span>
                <h3 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">
                  Pre-Spray IQC Inspection Desk (Raw Substrate Checks)
                </h3>
              </div>
              <p className="text-xs text-[#777b86] mt-1">
                Substrate is inspected BEFORE entering the spray booth. Approved Pcs advance to Spray Booth. Rejected Raw Pcs are isolated.
              </p>
            </div>

            <button
              onClick={() => {
                if (universalJobs.length > 0) {
                  const job = universalJobs[0];
                  const savedUni = readFormDraft<typeof uniIqcForm>('qa_uni_iqc::active');
                  setUniIqcForm(savedUni && savedUni.jobId === job.jobId ? savedUni : {
                    jobId: job.jobId,
                    approvedPcs: job.totalQuantity,
                    rejectedPcs: 0,
                    notes: 'Pre-spray substrate inspected. Zero cracks, sink marks, or oil contaminants.'
                  });
                  setShowUniversalIqcModal(true);
                }
              }}
              className="px-4 py-2 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-[#17191c] text-xs font-bold shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 text-[#17191c]" />
              <span>+ Record Pre-Spray IQC Inspection</span>
            </button>
          </div>

          {/* List of Universal Jobs with Pre-Spray IQC Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {universalJobs.map(job => {
              const isIqcDone = !!job.preSprayIQC;
              const isIqcPass = job.preSprayIQC?.status === 'Pass';

              return (
                <div 
                  key={job.jobId}
                  className={`p-5 rounded-[20px] border transition space-y-3.5 ${
                    isIqcDone && isIqcPass 
                      ? 'bg-[#faf7ed] border-[#f4e5be]' 
                      : isIqcDone && !isIqcPass 
                      ? 'bg-rose-50/40 border-rose-200' 
                      : 'bg-white border-[#ececec] hover:border-[#c09748]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#ececec]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#c09748] px-2.5 py-0.5 rounded-full bg-[#faf7ed] border border-[#f4e5be]">
                          {job.jobId}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          job.materialCategory === 'Party Material' ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]' : 'bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4]'
                        }`}>
                          {formatMaterialOwnership(job.materialCategory)}
                        </span>
                      </div>
                      <h4 className="font-serif font-normal text-base text-[#17191c] mt-1">{job.partyName}</h4>
                      <p className="text-xs text-[#777b86]">{job.materialDescription}</p>
                    </div>

                    <span className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                      isIqcDone && isIqcPass
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                        : isIqcDone && !isIqcPass
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4]'
                    }`}>
                      {isIqcDone ? `IQC ${job.preSprayIQC?.status}` : 'Pending Pre-Spray IQC'}
                    </span>
                  </div>

                  {/* Quantity & Stage Details */}
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs">
                    <div>
                      <span className="text-[#777b86] text-[11px] font-bold uppercase block">Total Inward Qty</span>
                      <strong className="text-[#17191c] font-mono">{job.totalQuantity} {job.unit}</strong>
                    </div>
                    <div>
                      <span className="text-[#777b86] text-[11px] font-bold uppercase block">IQC Approved Pcs</span>
                      <strong className="text-[#8a6521] font-mono">
                        {job.preSprayIQC ? `${job.preSprayIQC.approvedPcs} ${job.unit}` : 'Pending'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#777b86] text-[11px] font-bold uppercase block">Current Stage</span>
                      <strong className="text-[#c09748] font-semibold text-[11px] truncate block">{job.stage}</strong>
                    </div>
                  </div>

                  {job.preSprayIQC && (
                    <div className="text-[11px] text-[#777b86] bg-white p-2.5 rounded-[12px] border border-[#ececec]">
                      <span className="font-semibold text-[#17191c]">Inspector: </span>{job.preSprayIQC.inspectedBy} on {job.preSprayIQC.inspectionDate}
                      <p className="mt-0.5 italic">"{job.preSprayIQC.notes}"</p>
                    </div>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      onClick={() => {
                        const savedUni = readFormDraft<typeof uniIqcForm>('qa_uni_iqc::active');
                        setUniIqcForm(savedUni && savedUni.jobId === job.jobId ? savedUni : {
                          jobId: job.jobId,
                          approvedPcs: job.preSprayIQC?.approvedPcs || job.totalQuantity,
                          rejectedPcs: job.preSprayIQC?.rejectedPcs || 0,
                          notes: job.preSprayIQC?.notes || 'Pre-spray substrate inspected. Surface clean, zero cracks or sink marks.'
                        });
                        setShowUniversalIqcModal(true);
                      }}
                      className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#c09748]" />
                      <span>{isIqcDone ? 'Re-Inspect Pre-Spray IQC' : 'Perform Pre-Spray IQC Inspection'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 0B: STRICT FINAL QA GATEKEEPER (UNIVERSAL JOB ID) */}
      {activeSubTab === 'UNIVERSAL_QA' && (
        <div className="p-3 sm:p-4 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ececec]">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-mono font-bold">
                  STRICT FINAL QA GATE
                </span>
                <h3 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">
                  Final QA Gatekeeper & Invoicing Release Desk
                </h3>
              </div>
              <p className="text-xs text-[#777b86] mt-1">
                Mandatory Stage Gate: Spectrophotometer ΔE ≤ 0.70 & ASTM 5B Adhesion 100%. Unapproved jobs stay locked!
              </p>
            </div>

            <button
              onClick={() => {
                if (universalJobs.length > 0) {
                  const job = universalJobs[0];
                  const savedQa = readFormDraft<typeof uniQaForm>('qa_uni_qa::active');
                  setUniQaForm(savedQa && savedQa.jobId === job.jobId ? savedQa : {
                    jobId: job.jobId,
                    deltaE: 0.38,
                    adhesionPass: true,
                    finalPassedQty: job.preSprayIQC?.approvedPcs || job.totalQuantity,
                    notes: 'Spectrophotometer ΔE ≤ 0.70 and ASTM 5B Cross-Cut Adhesion 100% compliant. Cleared for billing.'
                  });
                  setShowUniversalQaModal(true);
                }
              }}
              className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Gauge className="w-4 h-4 text-[#c09748]" />
              <span>+ Record Final QA Gatekeeper Sign-Off</span>
            </button>
          </div>

          {/* List of Universal Jobs with Final QA Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {universalJobs.map(job => {
              const isQaDone = !!job.finalQA;
              const isQaApproved = job.finalQA?.overallStatus === 'Approved';

              return (
                <div 
                  key={job.jobId}
                  className={`p-5 rounded-[20px] border transition space-y-3.5 ${
                    isQaDone && isQaApproved 
                      ? 'bg-[#faf7ed] border-[#f4e5be]' 
                      : isQaDone && !isQaApproved 
                      ? 'bg-rose-50/40 border-rose-300' 
                      : 'bg-white border-[#ececec] hover:border-[#c09748]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#ececec]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#c09748] px-2.5 py-0.5 rounded-full bg-[#faf7ed] border border-[#f4e5be]">
                          {job.jobId}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] text-[11px] font-mono font-bold">
                          Stage: {job.stage}
                        </span>
                      </div>
                      <h4 className="font-serif font-normal text-base text-[#17191c] mt-1">{job.partyName}</h4>
                      <p className="text-xs text-[#777b86]">{job.materialDescription}</p>
                    </div>

                    <span className={`px-3.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                      isQaDone && isQaApproved
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                        : isQaDone && !isQaApproved
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {isQaDone ? `QA Gate: ${job.finalQA?.overallStatus}` : 'QA Locked'}
                    </span>
                  </div>

                  {/* Spectrophotometer & Adhesion metrics */}
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-xs">
                    <div>
                      <span className="text-[#777b86] text-[11px] font-bold uppercase block">Spectrophoto ΔE</span>
                      <strong className={`font-mono ${job.finalQA && job.finalQA.deltaE <= 0.70 ? 'text-[#8a6521]' : 'text-[#17191c]'}`}>
                        {job.finalQA ? `${job.finalQA.deltaE} (≤0.70 Pass)` : 'Not Tested'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#777b86] text-[11px] font-bold uppercase block">Adhesion Grid</span>
                      <strong className={`font-semibold ${job.finalQA?.adhesionTest === 'Pass' ? 'text-[#8a6521]' : 'text-[#17191c]'}`}>
                        {job.finalQA ? `${job.finalQA.adhesionTest} (100%)` : 'Not Tested'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#777b86] text-[11px] font-bold uppercase block">Final Passed Qty</span>
                      <strong className="text-[#8a6521] font-mono">
                        {job.finalQA ? `${job.finalQA.passedQty} ${job.unit}` : 'Pending'}
                      </strong>
                    </div>
                  </div>

                  {job.finalQA && (
                    <div className="text-[11px] text-[#777b86] bg-white p-2.5 rounded-[12px] border border-[#ececec]">
                      <span className="font-semibold text-[#17191c]">QA Sign-Off By: </span>{job.finalQA.inspectedBy} on {job.finalQA.inspectionDate}
                      <p className="mt-0.5 italic">"{job.finalQA.notes}"</p>
                    </div>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      onClick={() => {
                        setUniQaForm({
                          jobId: job.jobId,
                          deltaE: job.finalQA?.deltaE || 0.38,
                          adhesionPass: job.finalQA?.adhesionTest === 'Pass',
                          finalPassedQty: job.finalQA?.passedQty || job.preSprayIQC?.approvedPcs || job.totalQuantity,
                          notes: job.finalQA?.notes || 'Spectrophotometer ΔE ≤ 0.70 and ASTM 5B Cross-Cut Adhesion 100% compliant. Cleared for billing.'
                        });
                        setShowUniversalQaModal(true);
                      }}
                      className="px-4 py-2 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-[#17191c] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                    >
                      <Gauge className="w-3.5 h-3.5 text-[#17191c]" />
                      <span>{isQaDone ? 'Update QA Gate Sign-Off' : 'Perform Final QA Gatekeeper Sign-Off'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 1: FIRST PART APPROVAL (FPA / GATE 1) */}
      {activeSubTab === 'FPA' && (
        <div className="p-3 sm:p-4 space-y-4">

          {/* TAB 2A: PENDING FPA GOLDEN PARTS */}
          {fpaViewTab === 'PENDING' && (
            <div className="space-y-3">
              {filteredPendingFpaJobs.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <Sparkles className="w-8 h-8 text-[#c09748] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">All Golden Samples Approved</h4>
                  <p className="text-xs text-[#777b86]">No active job cards matching your current filter or search criteria.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[20%]">JOB CARD NO</th>
                          <th className="py-2.5 px-2.5 w-[15%]">BOOTH / LINE</th>
                          <th className="py-2.5 px-3 w-[27%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[13%] text-right">LOT QTY</th>
                          <th className="py-2.5 px-3 w-[25%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredPendingFpaJobs.map(job => {
                          const isUnread = Boolean(job.jobCardNo) && isQaRecordUnread(`FPA_JOB:${job.jobCardNo}`);
                          return (
                            <tr key={job.jobCardNo} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="New golden part inspection due" />
                                  <span className="truncate">{job.jobCardNo}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 text-[11px] lg:text-xs text-[#777b86] truncate" title={job.boothNo || 'Booth #1'}>
                                {job.boothNo || 'Booth #1'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={job.customer}>
                                {job.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                                {Number(job.targetQty || 0).toLocaleString('en-IN')} Pcs
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`FPA_JOB:${job.jobCardNo}`);
                                      setSelectedFpaJobForView(job);
                                    }}
                                    className="px-2.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span className="hidden xl:inline">Details</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`FPA_JOB:${job.jobCardNo}`);
                                      setSelectedJcForFpa(job);
                                      setShowFpaModal(true);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-[#8a6521]" />
                                    <span>Inspect FPA</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && job.jobCardNo && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'JOB_CARD',
                                          key: job.jobCardNo,
                                          entityLabel: 'Master Job Card',
                                          title: `Delete Job Card ${job.jobCardNo}`,
                                          cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete Job Card"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredPendingFpaJobs.map(job => {
                      const isUnread = Boolean(job.jobCardNo) && isQaRecordUnread(`FPA_JOB:${job.jobCardNo}`);
                      return (
                        <div key={job.jobCardNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New golden part due" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{job.jobCardNo}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0 truncate max-w-[45%]">
                              {job.boothNo || 'Booth #1'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{job.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{job.woNo || '-'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">{job.partDescription || job.partCode} • {job.color}</span>
                            <span className="font-mono font-bold text-[#17191c] shrink-0">
                              {Number(job.targetQty || 0).toLocaleString('en-IN')} Pcs
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[11px] text-amber-800">Golden Sample Due</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`FPA_JOB:${job.jobCardNo}`);
                                  setSelectedFpaJobForView(job);
                                }}
                                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>Details</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`FPA_JOB:${job.jobCardNo}`);
                                  setSelectedJcForFpa(job);
                                  setShowFpaModal(true);
                                }}
                                className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-[#8a6521]" />
                                <span>Inspect FPA</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && job.jobCardNo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'JOB_CARD',
                                      key: job.jobCardNo,
                                      entityLabel: 'Master Job Card',
                                      title: `Delete Job Card ${job.jobCardNo}`,
                                      cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete Job Card"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2B: COMPLETED FPA RECORDS */}
          {fpaViewTab === 'COMPLETED' && (
            <div className="space-y-3">
              {filteredFpaRecords.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <FileText className="w-8 h-8 text-[#979799] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">No FPA Reports Found</h4>
                  <p className="text-xs text-[#777b86]">No first piece approval records match your filter criteria.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[20%]">REPORT NO</th>
                          <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                          <th className="py-2.5 px-3 w-[32%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[14%] text-right">DELTA-E</th>
                          <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredFpaRecords.map(fpa => {
                          const isUnread = Boolean(fpa.reportNo) && isQaRecordUnread(`FPA_REP:${fpa.reportNo}`);
                          const isApproved = fpa.overallResult === 'Approved';
                          return (
                            <tr key={fpa.reportNo} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="New FPA report" />
                                  <span className="truncate">{fpa.reportNo}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                                {fpa.date ? formatDateDDMMYYYY(fpa.date) : '-'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={fpa.customer}>
                                {fpa.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap">
                                <span className={isApproved ? 'text-[#8a6521]' : 'text-rose-700'}>
                                  {fpa.submissionMode === 'PHOTO_UPLOAD'
                                    ? 'Photo Proof'
                                    : fpa.requiresDeltaE !== false && fpa.deltaE !== undefined
                                    ? `ΔE ${fpa.deltaE}`
                                    : `${fpa.adhesionPercent}% 5B`}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`FPA_REP:${fpa.reportNo}`);
                                      setSelectedFpaToView(fpa);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span>View Details</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && fpa.reportNo && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'FPA',
                                          key: fpa.reportNo,
                                          entityLabel: 'FPA Golden Gate',
                                          title: `Delete FPA ${fpa.reportNo}`,
                                          cascadeItems: ['FPA Record', 'Downstream IPQC, OQC, PDI & Packing Slips']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete FPA"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredFpaRecords.map(fpa => {
                      const isUnread = Boolean(fpa.reportNo) && isQaRecordUnread(`FPA_REP:${fpa.reportNo}`);
                      const isApproved = fpa.overallResult === 'Approved';
                      return (
                        <div key={fpa.reportNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New FPA report" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{fpa.reportNo}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                              {fpa.date ? formatDateDDMMYYYY(fpa.date) : '-'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{fpa.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{fpa.jobCardNo}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">{fpa.partCode} • {fpa.color}</span>
                            <span className="font-mono font-bold text-[#17191c] shrink-0">
                              {fpa.submissionMode === 'PHOTO_UPLOAD'
                                ? 'Photo Proof'
                                : `${fpa.requiresDeltaE !== false && fpa.deltaE !== undefined ? `ΔE ${fpa.deltaE} • ` : ''}${fpa.adhesionPercent}%`}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className={`font-mono font-bold text-[11px] ${isApproved ? 'text-[#8a6521]' : 'text-rose-700'}`}>
                              {fpa.overallResult}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`FPA_REP:${fpa.reportNo}`);
                                  setSelectedFpaToView(fpa);
                                }}
                                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && fpa.reportNo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'FPA',
                                      key: fpa.reportNo,
                                      entityLabel: 'FPA Golden Gate',
                                      title: `Delete FPA ${fpa.reportNo}`,
                                      cascadeItems: ['FPA Record', 'Downstream IPQC, OQC, PDI & Packing Slips']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete FPA"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: IN-PROCESS QUALITY CONTROL (IPQC / GATE 3) */}
      {activeSubTab === 'IPQC' && (
        <div className="p-3 sm:p-4 space-y-4">

          {/* TAB 3A: ACTIVE FLOOR LINES (IN-PROCESS AUDITS DUE) */}
          {ipqcViewTab === 'PENDING' && (
            <div className="space-y-3">
              {filteredActiveIpqcJobs.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <CheckCircle2 className="w-8 h-8 text-[#c09748] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">No Active Lines Awaiting Audit</h4>
                  <p className="text-xs text-[#777b86]">No active lines matching your current filter or search criteria.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[20%]">JOB CARD NO</th>
                          <th className="py-2.5 px-2.5 w-[15%]">CURRENT SLOT</th>
                          <th className="py-2.5 px-3 w-[27%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[14%] text-right">OUTPUT</th>
                          <th className="py-2.5 px-3 w-[24%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredActiveIpqcJobs.map(job => {
                          const curSlotKey = getDefaultActiveSlotKey();
                          const curSlotIdx = TIME_SLOTS.findIndex(s => s.key === curSlotKey);
                          const nextSlot = TIME_SLOTS[(curSlotIdx + 1) % TIME_SLOTS.length];
                          const jobIpqc = ipqcRecords.filter(r => r.jobCardNo === job.jobCardNo || r.woNo === job.woNo);
                          const isCurrentSlotLogged = jobIpqc.some(r => {
                            if (r.loggedSlotKey === curSlotKey) return true;
                            const slotObs = r.timeSlots?.[curSlotKey];
                            return !!(slotObs && (slotObs.bubble || slotObs.L));
                          });
                          const latestReport = jobIpqc[0];
                          const isUnread = Boolean(job.jobCardNo) && isQaRecordUnread(`IPQC_JOB:${job.jobCardNo}`);

                          return (
                            <tr key={job.jobCardNo} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="Active IPQC job line" />
                                  <span className="truncate">{job.jobCardNo}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${
                                  isCurrentSlotLogged
                                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {TIME_SLOTS[curSlotIdx]?.label}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={job.customer}>
                                {job.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap">
                                <span className="text-[#8a6521]">{job.goodQty || 0}</span> / {job.targetQty}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`IPQC_JOB:${job.jobCardNo}`);
                                      setSelectedJcForIpqc(job);
                                      setShowIpqcModal(true);
                                    }}
                                    title={isCurrentSlotLogged ? `Audit logged. Next window: ${nextSlot?.label}` : 'Record 3-Hourly IPQC Audit'}
                                    className={`px-2.5 lg:px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 border ${
                                      isCurrentSlotLogged
                                        ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                                        : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                                    }`}
                                  >
                                    {isCurrentSlotLogged ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 text-[#8a6521]" />
                                        <span>View Report</span>
                                      </>
                                    ) : (
                                      <>
                                        <Clock className="w-3.5 h-3.5 text-[#8a6521]" />
                                        <span>Record</span>
                                      </>
                                    )}
                                  </button>
                                  {isCurrentSlotLogged && latestReport && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadStandardIPQCPdf(latestReport, {
                                          jobCards,
                                          painterAssignments,
                                          materialRequisitions,
                                          assignmentMaterialLogs,
                                          stockBatches,
                                          materialInwardLogs,
                                          paintMixing,
                                          activePlant
                                        })
                                      }
                                      className="p-1.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] transition cursor-pointer shadow-2xs"
                                      title="Download Latest IPQC Report PDF"
                                    >
                                      <Download className="w-3.5 h-3.5 text-[#c09748]" />
                                    </button>
                                  )}
                                  {currentUser.role === 'SUPER_ADMIN' && job.jobCardNo && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'JOB_CARD',
                                          key: job.jobCardNo,
                                          entityLabel: 'Master Job Card',
                                          title: `Delete Job Card ${job.jobCardNo}`,
                                          cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete Job Card"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredActiveIpqcJobs.map(job => {
                      const curSlotKey = getDefaultActiveSlotKey();
                      const curSlotIdx = TIME_SLOTS.findIndex(s => s.key === curSlotKey);
                      const jobIpqc = ipqcRecords.filter(r => r.jobCardNo === job.jobCardNo || r.woNo === job.woNo);
                      const isCurrentSlotLogged = jobIpqc.some(r => {
                        if (r.loggedSlotKey === curSlotKey) return true;
                        const slotObs = r.timeSlots?.[curSlotKey];
                        return !!(slotObs && (slotObs.bubble || slotObs.L));
                      });
                      const latestReport = jobIpqc[0];
                      const isUnread = Boolean(job.jobCardNo) && isQaRecordUnread(`IPQC_JOB:${job.jobCardNo}`);

                      return (
                        <div key={job.jobCardNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="Active IPQC job line" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{job.jobCardNo}</span>
                            </div>
                            <span className={`font-mono font-bold text-[11px] shrink-0 ${isCurrentSlotLogged ? 'text-[#8a6521]' : 'text-amber-800'}`}>
                              {TIME_SLOTS[curSlotIdx]?.label}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{job.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{job.boothNo || 'Booth #1'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">{job.partDescription || job.partCode} • {job.color}</span>
                            <span className="font-mono font-bold text-[#17191c] shrink-0">
                              {job.goodQty || 0} / {job.targetQty} Pcs
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className={`font-mono font-bold text-[11px] ${isCurrentSlotLogged ? 'text-[#8a6521]' : 'text-amber-800'}`}>
                              {isCurrentSlotLogged ? 'Slot Logged' : 'Audit Pending'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`IPQC_JOB:${job.jobCardNo}`);
                                  setSelectedJcForIpqc(job);
                                  setShowIpqcModal(true);
                                }}
                                className={`h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 border ${
                                  isCurrentSlotLogged
                                    ? 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
                                    : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                                }`}
                              >
                                {isCurrentSlotLogged ? <Check className="w-3.5 h-3.5 text-[#8a6521]" /> : <Clock className="w-3.5 h-3.5 text-[#8a6521]" />}
                                <span>{isCurrentSlotLogged ? 'View Report' : 'Record Audit'}</span>
                              </button>
                              {isCurrentSlotLogged && latestReport && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadStandardIPQCPdf(latestReport, {
                                      jobCards,
                                      painterAssignments,
                                      materialRequisitions,
                                      assignmentMaterialLogs,
                                      stockBatches,
                                      materialInwardLogs,
                                      paintMixing,
                                      activePlant
                                    })
                                  }
                                  className="h-8 w-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] flex items-center justify-center cursor-pointer"
                                  title="Download Latest IPQC PDF"
                                >
                                  <Download className="w-3.5 h-3.5 text-[#c09748]" />
                                </button>
                              )}
                              {currentUser.role === 'SUPER_ADMIN' && job.jobCardNo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'JOB_CARD',
                                      key: job.jobCardNo,
                                      entityLabel: 'Master Job Card',
                                      title: `Delete Job Card ${job.jobCardNo}`,
                                      cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete Job Card"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3B: COMPLETED IPQC AUDITS */}
          {ipqcViewTab === 'COMPLETED' && (
            <div className="space-y-3">
              {filteredGroupedIpqcJobCards.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <Clock className="w-8 h-8 text-[#979799] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">No IPQC Audits Found</h4>
                  <p className="text-xs text-[#777b86]">No job cards match your filter, or no in-process reports have been created yet.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[20%]">JOB CARD NO</th>
                          <th className="py-2.5 px-2.5 w-[13%]">LATEST DATE</th>
                          <th className="py-2.5 px-3 w-[32%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[14%] text-right">AUDITS</th>
                          <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredGroupedIpqcJobCards.map(item => {
                          const isUnread = Boolean(item.jobCardNo) && isQaRecordUnread(`IPQC_GRP:${item.jobCardNo}`);
                          return (
                            <tr key={item.jobCardNo} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="New IPQC audit logs" />
                                  <span className="truncate">{item.jobCardNo}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                                {item.latestDate ? formatDateDDMMYYYY(item.latestDate) : 'Today'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={item.customer}>
                                {item.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#8a6521] text-right whitespace-nowrap">
                                {item.reports.length} {item.reports.length === 1 ? 'Slot' : 'Slots'}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`IPQC_GRP:${item.jobCardNo}`);
                                      setSelectedJcForCompletedIpqcModal(item);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span>View Details</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && item.reports.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const single = item.reports.length === 1;
                                        openSuperAdminDeleteConfirm(
                                          single
                                            ? {
                                                entityType: 'IPQC',
                                                key: item.reports[0].reportNo,
                                                entityLabel: 'IPQC Report',
                                                title: `Delete IPQC Report ${item.reports[0].reportNo}`,
                                                cascadeItems: ['IPQC Report', 'Downstream OQC / PDI & Packing Slips on Job Card']
                                              }
                                            : {
                                                entityType: 'JOB_CARD',
                                                key: item.jobCardNo,
                                                entityLabel: 'Job Card & All IPQC Slots',
                                                title: `Delete Job Card ${item.jobCardNo} (${item.reports.length} IPQC Slots)`,
                                                cascadeItems: ['Master Job Card & All IPQC Reports', 'Downstream OQC, PDI, Packing & Billing']
                                              }
                                        );
                                      }}
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title={item.reports.length === 1 ? 'Super Admin Delete IPQC Report' : 'Super Admin Cascade Delete Job Card & All IPQC Slots'}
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredGroupedIpqcJobCards.map(item => {
                      const isUnread = Boolean(item.jobCardNo) && isQaRecordUnread(`IPQC_GRP:${item.jobCardNo}`);
                      return (
                        <div key={item.jobCardNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New IPQC audit logs" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{item.jobCardNo}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                              {item.latestDate ? formatDateDDMMYYYY(item.latestDate) : 'Today'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{item.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{item.booth || 'Booth #1'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">{item.partDescription || item.partCode || 'Audited Lot'}</span>
                            <span className="font-mono font-bold text-[#8a6521] shrink-0">
                              {item.reports.length} {item.reports.length === 1 ? 'Slot' : 'Slots'}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#777b86] truncate">{item.painter || 'Floor Painter'}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`IPQC_GRP:${item.jobCardNo}`);
                                  setSelectedJcForCompletedIpqcModal(item);
                                }}
                                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && item.reports.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const single = item.reports.length === 1;
                                    openSuperAdminDeleteConfirm(
                                      single
                                        ? {
                                            entityType: 'IPQC',
                                            key: item.reports[0].reportNo,
                                            entityLabel: 'IPQC Report',
                                            title: `Delete IPQC Report ${item.reports[0].reportNo}`,
                                            cascadeItems: ['IPQC Report', 'Downstream OQC / PDI & Packing Slips on Job Card']
                                          }
                                        : {
                                            entityType: 'JOB_CARD',
                                            key: item.jobCardNo,
                                            entityLabel: 'Job Card & All IPQC Slots',
                                            title: `Delete Job Card ${item.jobCardNo} (${item.reports.length} IPQC Slots)`,
                                            cascadeItems: ['Master Job Card & All IPQC Reports', 'Downstream OQC, PDI, Packing & Billing']
                                          }
                                    );
                                  }}
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title={item.reports.length === 1 ? 'Super Admin Delete IPQC Report' : 'Super Admin Cascade Delete Job Card & All IPQC Slots'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: OUTGOING QUALITY CONTROL (OQC / GATE 4) */}
      {activeSubTab === 'OQC' && (
        <div className="p-3 sm:p-4 space-y-4">
          {oqcToastMsg && (
            <div className="p-3.5 rounded-[16px] bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
                <span>{oqcToastMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setOqcViewTab('COMPLETED')}
                className="px-3 py-1 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] text-[11px] font-bold cursor-pointer"
              >
                View Certified OQC Reports →
              </button>
            </div>
          )}

          {/* TAB 4A: QC MANAGER OQC READY LOTS QUEUE (4-COLUMN TABLE + DEDICATED MODAL) */}
          {oqcViewTab === 'PENDING' && (
            <div className="space-y-3">
              {groupedReadyOqcByJobCard.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <CheckCircle2 className="w-8 h-8 text-[#c09748] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">No Ready Production Lots Pending OQC</h4>
                  <p className="text-xs text-[#777b86]">
                    Production outputs saved via Painter EOD Final OK automatically appear here for OQC release.
                  </p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[19%]">JOB CARD NO</th>
                          <th className="py-2.5 px-2.5 w-[15%]">MODELS</th>
                          <th className="py-2.5 px-3 w-[28%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[15%] text-right">READY QTY</th>
                          <th className="py-2.5 px-3 w-[23%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {groupedReadyOqcByJobCard.map(group => {
                          const isUnread = Boolean(group.jobCardNo) && isQaRecordUnread(`OQC_LOT:${group.jobCardNo}`);
                          return (
                            <tr key={group.jobCardNo} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="Ready OQC lot" />
                                  <span className="truncate">{group.jobCardNo}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                                {group.rows.length} {group.rows.length === 1 ? 'Model' : 'Models'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={group.customer}>
                                {group.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#8a6521] text-right whitespace-nowrap">
                                {group.totalReady.toLocaleString('en-IN')} Pcs
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`OQC_LOT:${group.jobCardNo}`);
                                      setOqcBatchStep(1);
                                      setActiveOqcGroupJcNo(group.jobCardNo);
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span>Inspect / OQC</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && group.jobCardNo && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'JOB_CARD',
                                          key: group.jobCardNo,
                                          entityLabel: 'Master Job Card',
                                          title: `Delete Job Card ${group.jobCardNo}`,
                                          cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete Job Card"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {groupedReadyOqcByJobCard.map(group => {
                      const isUnread = Boolean(group.jobCardNo) && isQaRecordUnread(`OQC_LOT:${group.jobCardNo}`);
                      const firstRow = group.rows[0];
                      return (
                        <div key={group.jobCardNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="Ready OQC lot" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{group.jobCardNo}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                              {group.rows.length} {group.rows.length === 1 ? 'Model' : 'Models'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{group.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{group.woNo || 'Active WO'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">
                              {firstRow ? `${firstRow.partDescription} • ${firstRow.color}` : 'Finished Batch'}
                            </span>
                            <span className="font-mono font-bold text-[#8a6521] shrink-0">
                              {group.totalReady.toLocaleString('en-IN')} Pcs
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#777b86] truncate">Ready for Outgoing QA</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`OQC_LOT:${group.jobCardNo}`);
                                  setOqcBatchStep(1);
                                  setActiveOqcGroupJcNo(group.jobCardNo);
                                }}
                                className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>Inspect / OQC</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && group.jobCardNo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'JOB_CARD',
                                      key: group.jobCardNo,
                                      entityLabel: 'Master Job Card',
                                      title: `Delete Job Card ${group.jobCardNo}`,
                                      cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete Job Card"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* DEDICATED 2-STEP OQC BATCH INSPECTION MODAL */}
              {activeOqcGroupJcNo && (() => {
                const group = groupedReadyOqcByJobCard.find(g => g.jobCardNo === activeOqcGroupJcNo);
                if (!group) return null;

                const ipqcMatch = ipqcRecords.find(ip => ip.jobCardNo === group.jobCardNo || ip.woNo === group.woNo);
                const fpaMatch = fpaRecords.find(f => f.jobCardNo === group.jobCardNo || f.woNo === group.woNo);
                const ipqcHasDelta = Boolean(ipqcMatch && Number(ipqcMatch.deltaE || 0) > 0);
                const defaultVisualMap: Record<string, 'Pass' | 'Fail'> = {};
                OQC_VISUAL_PARAM_NAMES.forEach(n => {
                  defaultVisualMap[n] = oqcVisualChecks[group.jobCardNo]?.[n] || 'Pass';
                });
                const visualFailCount = OQC_VISUAL_PARAM_NAMES.filter(n => defaultVisualMap[n] === 'Fail').length;
                const manualDeltaState = oqcManualDeltaByJc[group.jobCardNo] || {
                  enabled: false,
                  masterL: String(ipqcMatch?.masterL ?? fpaMatch?.masterLab?.masterL ?? fpaMatch?.masterL ?? ''),
                  masterA: String(ipqcMatch?.masterA ?? fpaMatch?.masterLab?.masterA ?? fpaMatch?.masterA ?? ''),
                  masterB: String(ipqcMatch?.masterB ?? fpaMatch?.masterLab?.masterB ?? fpaMatch?.masterB ?? ''),
                  L: '',
                  a: '',
                  b: '',
                  deltaE: ''
                };

                const isRowSelected = (key: string) => selectedOqcRowKeys[key] !== false;
                const selectedRows = group.rows.filter(r => isRowSelected(r.rowKey));
                const sumOk = selectedRows.reduce((s, r) => s + getOqcRowEdit(r).okQty, 0);
                const sumRw = selectedRows.reduce((s, r) => s + getOqcRowEdit(r).reworkQty, 0);
                const sumSc = selectedRows.reduce((s, r) => s + getOqcRowEdit(r).scrapQty, 0);

                const handleToggleAllGroup = () => {
                  const allSelected = selectedRows.length === group.rows.length;
                  setSelectedOqcRowKeys(prev => {
                    const next = { ...prev };
                    group.rows.forEach(r => {
                      next[r.rowKey] = !allSelected;
                    });
                    return next;
                  });
                };

                const submitBatchOqcItems = (rowsToSubmit: typeof group.rows) => {
                  const items = rowsToSubmit
                    .map(r => {
                      const v = getOqcRowEdit(r);
                      return {
                        assignmentId: r.assignmentId,
                        partCode: r.partCode,
                        partDescription: r.partDescription,
                        color: r.color,
                        painter: r.painter,
                        paintBatch: r.paintBatch,
                        offeredQty: v.okQty + v.reworkQty + v.scrapQty,
                        passedOkQty: v.okQty,
                        reworkQty: v.reworkQty,
                        scrapQty: v.scrapQty,
                        defectReason: v.reworkQty + v.scrapQty > 0 ? v.defectReason : undefined
                      };
                    })
                    .filter(it => it.offeredQty > 0);
                  if (items.length === 0) return;

                  const batchDefectPhotos = oqcBatchDefectPhotosByJc[group.jobCardNo];
                  const rel = recordQcOqcBatch({
                    jobCardNo: group.jobCardNo,
                    woNo: group.woNo,
                    customer: group.customer,
                    plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
                    checkedBy: currentUser.name,
                    visualChecks: defaultVisualMap,
                    oqcDefectPhotos:
                      batchDefectPhotos && Object.keys(batchDefectPhotos).length > 0
                        ? batchDefectPhotos
                        : undefined,
                    manualDelta:
                      manualDeltaState.enabled && manualDeltaState.deltaE.trim() !== ''
                        ? manualDeltaState
                        : undefined,
                    items
                  });
                  setOqcBatchDefectPhotosByJc(curr => {
                    if (!curr[group.jobCardNo]) return curr;
                    const next = { ...curr };
                    delete next[group.jobCardNo];
                    return next;
                  });
                  setOqcEdits(curr => {
                    const next = { ...curr };
                    rowsToSubmit.forEach(r => delete next[r.rowKey]);
                    return next;
                  });
                  if (rowsToSubmit.length >= group.rows.length) {
                    setActiveOqcGroupJcNo(null);
                  }
                  setOqcToastMsg(
                    `OQC Report ${rel.reportNo} Created (${items.length} Model${items.length > 1 ? 's' : ''}) — ${rel.passedQty} Pcs OK sent to Packing${rel.rejectedQty > 0 ? ` • ${rel.rejectedQty} returned to Production` : ''}.`
                  );
                  setTimeout(() => setOqcToastMsg(null), 5000);
                };

                const handleBatchOqcSubmit = (e: React.FormEvent) => {
                  e.preventDefault();
                  if (oqcBatchStep !== 2) {
                    setOqcBatchStep(2);
                    return;
                  }
                  if (selectedRows.length === 0) return;
                  submitBatchOqcItems(selectedRows);
                };

                return (
                  <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-none">
                    <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] shadow-2xl border-0 sm:border sm:border-[#ececec] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 relative text-xs">
                      <form onSubmit={handleBatchOqcSubmit} className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
                        {/* Sticky Floating Close Button Only */}
                        <button
                          type="button"
                          onClick={() => setActiveOqcGroupJcNo(null)}
                          className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] shadow-xs flex items-center justify-center cursor-pointer transition active:scale-95"
                          title="Close"
                        >
                          <X className="w-4 h-4" />
                        </button>

                        {/* Full-Height Scrollable Form Body */}
                        <div
                          ref={batchOqcScrollBodyRef}
                          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4"
                        >
                          {/* Non-Sticky Header & Connected 2-Pill Stepper */}
                          <div className="pb-3 border-b border-[#ececec] space-y-2.5 pr-10">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h2 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                                Outgoing Quality Control (OQC)
                              </h2>
                              <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
                                {group.jobCardNo}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                              {[
                                { num: 1 as const, label: 'Visual & ΔE' },
                                { num: 2 as const, label: 'Lot Qty & Release' }
                              ].map(s => {
                                const isActive = oqcBatchStep === s.num;
                                return (
                                  <button
                                    key={s.num}
                                    type="button"
                                    onClick={() => setOqcBatchStep(s.num)}
                                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2 ${
                                      isActive
                                        ? 'bg-white text-[#17191c] border border-[#ececec] shadow-2xs'
                                        : 'text-[#777b86] hover:text-[#17191c]'
                                    }`}
                                  >
                                    <span
                                      className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                        isActive
                                          ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                                          : 'bg-[#f2f2f3] text-[#777b86]'
                                      }`}
                                    >
                                      {s.num}
                                    </span>
                                    <span className="truncate">{s.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          {oqcBatchStep === 1 && (() => {
                            const groupJc = jobCards.find(j => j.jobCardNo === group.jobCardNo);
                            const groupTrace = resolveJobCardTraceability(groupJc, {
                              painterAssignments,
                              materialRequisitions,
                              assignmentMaterialLogs,
                              stockBatches,
                              materialInwardLogs,
                              paintMixing,
                              activePlant
                            });
                            const rowPainters = Array.from(new Set(group.rows.map(r => r.painter).filter(Boolean))).join(', ');
                            const rowParts = Array.from(new Set(group.rows.map(r => r.partCode).filter(Boolean))).join(', ');
                            const rowPartDescs = Array.from(new Set(group.rows.map(r => r.partDescription).filter(Boolean))).join(', ');
                            const rowColors = Array.from(
                              new Set(
                                group.rows
                                  .map(r => r.color)
                                  .filter(c => c && !/multi-colour|painter-wise/i.test(c))
                              )
                            ).join(', ');
                            const rowBatches = Array.from(new Set(group.rows.map(r => r.paintBatch).filter(Boolean))).join(', ');
                            const isMultiModelBatch = group.rows.length > 1;
                            const batchLineItems = group.rows.map((r, idx) => {
                              const editVals = getOqcRowEdit(r);
                              return {
                                id: r.rowKey || String(idx + 1),
                                itemCode: r.partCode || '-',
                                materialName: r.partDescription || r.partCode || 'Coated Part',
                                challanQty: editVals.okQty + editVals.reworkQty + editVals.scrapQty,
                                unit: 'Pcs'
                              };
                            });

                            return (
                            <div className="space-y-4 animate-in fade-in duration-150">
                              <QCBusinessDetailsCard
                                {...buildProductionQcBusinessProps({
                                  date: new Date().toISOString().split('T')[0],
                                  woNo: group.woNo || groupJc?.woNo,
                                  painter: rowPainters || groupTrace.painter || fpaMatch?.painter || ipqcMatch?.painter,
                                  booth: groupTrace.booth || groupJc?.boothNo || fpaMatch?.booth || ipqcMatch?.paintingBooth,
                                  customer: group.customer,
                                  partCode: isMultiModelBatch ? `${group.rows.length} Line Models` : (rowParts || groupJc?.partCode),
                                  partDescription: isMultiModelBatch
                                    ? `${group.totalReady.toLocaleString('en-IN')} Pcs Total`
                                    : (rowPartDescs || groupJc?.partDescription),
                                  family: groupJc?.family || fpaMatch?.family || ipqcMatch?.family,
                                  paintDescription:
                                    groupTrace.paintDescription ||
                                    ipqcMatch?.paintDescription ||
                                    fpaMatch?.paintDescription,
                                  color: rowColors || groupTrace.color || ipqcMatch?.color || fpaMatch?.color,
                                  paintBatch:
                                    rowBatches ||
                                    groupTrace.paintBatch ||
                                    ipqcMatch?.paintBatchNumber ||
                                    ipqcMatch?.paintBatch ||
                                    fpaMatch?.paintBatch,
                                  thinnerBatch:
                                    groupTrace.thinnerBatch ||
                                    ipqcMatch?.thinnerBatchNumber ||
                                    ipqcMatch?.thinnerBatch ||
                                    fpaMatch?.thinnerBatch
                                })}
                              />

                              {isMultiModelBatch &&
                                renderIqcMaterialLineItemsTable(batchLineItems, {
                                  title: `Batch Line Models (${batchLineItems.length} Models)`,
                                  totalLabel: 'Total Lot Quantity'
                                })}

                              {/* Unified 11-Point Visual Checklist */}
                              <div className="rounded-[18px] bg-white border border-[#ececec] overflow-hidden">
                                <div className="px-4 py-2.5 bg-[#fafafb] border-b border-[#f2f2f3] flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                                      11-Point Visual Checklist
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                        visualFailCount === 0
                                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                          : 'bg-rose-50 text-rose-700 border-rose-200'
                                      }`}
                                    >
                                      {visualFailCount === 0 ? '11/11 OK' : `${visualFailCount} Flagged`}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const allPass: Record<string, 'Pass' | 'Fail'> = {};
                                      OQC_VISUAL_PARAM_NAMES.forEach(n => {
                                        allPass[n] = 'Pass';
                                      });
                                      setOqcVisualChecks(prev => ({ ...prev, [group.jobCardNo]: allPass }));
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold transition inline-flex items-center gap-1 cursor-pointer active:scale-95"
                                  >
                                    <Check className="w-3 h-3 text-[#c09748]" />
                                    <span>All 11 OK</span>
                                  </button>
                                </div>

                                <div className="max-h-[370px] sm:max-h-[300px] overflow-y-auto overscroll-auto divide-y divide-[#f2f2f3]">
                                  {OQC_VISUAL_PARAM_NAMES.map((paramName, idx) => {
                                    const isPass = defaultVisualMap[paramName] === 'Pass';
                                    const batchPhotos = oqcBatchDefectPhotosByJc[group.jobCardNo] || {};
                                    const uploadTrackKey = `oqc_vis_${group.jobCardNo}_${paramName}`;
                                    return (
                                      <div
                                        key={paramName}
                                        className={`px-4 py-2.5 transition space-y-2 ${!isPass ? 'bg-rose-50/35' : 'hover:bg-[#fafafb]/60'}`}
                                      >
                                        <div className="flex items-center justify-between gap-3">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <span className="w-5 h-5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-bold flex items-center justify-center shrink-0">
                                              {idx + 1}
                                            </span>
                                            <span className="font-semibold text-xs text-[#17191c] truncate">{paramName}</span>
                                          </div>

                                          <div className="inline-flex items-center p-0.5 rounded-full bg-[#f2f2f3] border border-[#e2e4e9] shrink-0">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setOqcVisualChecks(prev => ({
                                                  ...prev,
                                                  [group.jobCardNo]: { ...defaultVisualMap, [paramName]: 'Pass' }
                                                }))
                                              }
                                              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                                isPass
                                                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                                  : 'text-[#777b86] hover:text-[#17191c]'
                                              }`}
                                            >
                                              OK
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setOqcVisualChecks(prev => ({
                                                  ...prev,
                                                  [group.jobCardNo]: { ...defaultVisualMap, [paramName]: 'Fail' }
                                                }))
                                              }
                                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                                !isPass
                                                  ? 'bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs'
                                                  : 'text-[#777b86] hover:text-rose-700'
                                              }`}
                                            >
                                              NOT OK
                                            </button>
                                          </div>
                                        </div>

                                        {!isPass && (
                                          <div className="sm:pl-7.5">
                                            <DefectPhotoReasonRow
                                              compact
                                              reason={batchPhotos[paramName]?.reason || ''}
                                              onReasonChange={val =>
                                                setOqcBatchDefectPhotosByJc(prev => ({
                                                  ...prev,
                                                  [group.jobCardNo]: {
                                                    ...(prev[group.jobCardNo] || {}),
                                                    [paramName]: { ...(prev[group.jobCardNo]?.[paramName] || {}), reason: val }
                                                  }
                                                }))
                                              }
                                              reasonPlaceholder={`${paramName} NOT OK reason likhein...`}
                                              photoUrl={batchPhotos[paramName]?.photoUrl}
                                              altText={`${paramName} OQC defect proof`}
                                              uploadOptions={{
                                                plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
                                                category: 'oqc',
                                                referenceNo: group.jobCardNo,
                                                proofType: `visual_${idx + 1}`,
                                                customer: group.customer,
                                                woNo: group.woNo,
                                                tags: ['oqc', 'visual_fail']
                                              }}
                                              onPhotoUploaded={url =>
                                                setOqcBatchDefectPhotosByJc(prev => ({
                                                  ...prev,
                                                  [group.jobCardNo]: {
                                                    ...(prev[group.jobCardNo] || {}),
                                                    [paramName]: { ...(prev[group.jobCardNo]?.[paramName] || {}), photoUrl: url }
                                                  }
                                                }))
                                              }
                                              onPhotoRemoved={() =>
                                                setOqcBatchDefectPhotosByJc(prev => ({
                                                  ...prev,
                                                  [group.jobCardNo]: {
                                                    ...(prev[group.jobCardNo] || {}),
                                                    [paramName]: { ...(prev[group.jobCardNo]?.[paramName] || {}), photoUrl: undefined }
                                                  }
                                                }))
                                              }
                                              onUploadingChange={uploading =>
                                                setUploadingDefectKeys(prev => ({ ...prev, [uploadTrackKey]: uploading }))
                                              }
                                            />
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Optional Spectrometer ΔE Card */}
                              {!manualDeltaState.enabled ? (
                                <div className="px-4 py-3 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs text-[#777b86]">
                                    Spectrometer ΔE:{' '}
                                    {ipqcHasDelta ? (
                                      <strong className="text-[#8a6521] font-mono">
                                        Auto from IPQC ({Number(ipqcMatch?.deltaE || 0).toFixed(2)})
                                      </strong>
                                    ) : (
                                      <strong className="text-[#17191c]">Optional / Omitted</strong>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOqcManualDeltaByJc(prev => ({
                                        ...prev,
                                        [group.jobCardNo]: { ...manualDeltaState, enabled: true }
                                      }))
                                    }
                                    className="px-3 py-1 rounded-full bg-white hover:bg-[#faf3e0] text-[#17191c] hover:text-[#8a6521] border border-[#dcdfe4] hover:border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer"
                                  >
                                    {ipqcHasDelta ? 'Override ΔE' : '+ Add ΔE Check'}
                                  </button>
                                </div>
                              ) : (
                                <div className="p-4 rounded-[18px] bg-[#faf7ed]/60 border border-[#f4e5be] space-y-3">
                                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]/70">
                                    <span className="text-[10px] font-bold text-[#8a6521] uppercase tracking-wider font-mono">
                                      Spectrometer Color Delta (ΔE)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOqcManualDeltaByJc(prev => ({
                                          ...prev,
                                          [group.jobCardNo]: { ...manualDeltaState, enabled: false }
                                        }))
                                      }
                                      className="px-2.5 py-1 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-[10px] font-semibold transition cursor-pointer"
                                    >
                                      Skip ΔE
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2">
                                    <div>
                                      <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Master L</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={manualDeltaState.masterL}
                                        placeholder="42.00"
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, masterL: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Master a</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={manualDeltaState.masterA}
                                        placeholder="54.00"
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, masterA: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-semibold text-[#777b86] block mb-0.5">Master b</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={manualDeltaState.masterB}
                                        placeholder="28.00"
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, masterB: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div>
                                      <label className="text-[10px] font-semibold text-[#17191c] block mb-0.5">Sample L</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="42.15"
                                        value={manualDeltaState.L}
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, L: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-semibold text-[#17191c] block mb-0.5">Sample a</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="54.28"
                                        value={manualDeltaState.a}
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, a: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-semibold text-[#17191c] block mb-0.5">Sample b</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="28.12"
                                        value={manualDeltaState.b}
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, b: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#ececec] bg-white font-mono font-bold text-xs outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-bold text-[#8a6521] block mb-0.5">ΔE *</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.38"
                                        value={manualDeltaState.deltaE}
                                        onChange={e =>
                                          setOqcManualDeltaByJc(p => ({
                                            ...p,
                                            [group.jobCardNo]: { ...manualDeltaState, deltaE: e.target.value }
                                          }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-[10px] border border-[#f4e5be] bg-white font-mono font-bold text-xs text-[#8a6521] outline-none focus:border-[#c09748]"
                                      />
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                            );
                          })()}

                          {oqcBatchStep === 2 && (
                            <div className="space-y-3.5 animate-in fade-in duration-150">
                              <div className="flex items-center justify-between gap-2 px-1">
                                <span className="text-[11px] font-semibold text-[#777b86]">
                                  Selected Models:{' '}
                                  <strong className="text-[#17191c] font-mono">
                                    {selectedRows.length}/{group.rows.length}
                                  </strong>{' '}
                                  • OK → Packing: <strong className="text-[#8a6521] font-mono">{sumOk} Pcs</strong>
                                  {sumRw + sumSc > 0 && (
                                    <span className="text-rose-700 font-mono">
                                      {' '}• {sumRw} RW / {sumSc} Rej
                                    </span>
                                  )}
                                </span>
                                {group.rows.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={handleToggleAllGroup}
                                    className="text-[11px] font-semibold text-[#8a6521] hover:underline cursor-pointer"
                                  >
                                    {selectedRows.length === group.rows.length ? 'Unselect All' : 'Select All'}
                                  </button>
                                )}
                              </div>

                              {group.rows.map((r, rIdx) => {
                                const v = getOqcRowEdit(r);
                                const checked = isRowSelected(r.rowKey);
                                const hasDefects = v.reworkQty > 0 || v.scrapQty > 0;

                                return (
                                  <div
                                    key={r.rowKey}
                                    className={`rounded-[18px] border p-4 space-y-3 transition ${
                                      checked ? 'bg-white border-[#ececec]' : 'bg-[#fafafb] border-[#ececec] opacity-65'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#f2f2f3]">
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        {group.rows.length > 1 ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSelectedOqcRowKeys(prev => ({ ...prev, [r.rowKey]: !checked }))
                                            }
                                            className={`w-5 h-5 rounded-md border inline-flex items-center justify-center transition cursor-pointer shrink-0 ${
                                              checked
                                                ? 'bg-[#faf3e0] border-[#c09748] text-[#8a6521]'
                                                : 'bg-white border-[#dcdfe4]'
                                            }`}
                                          >
                                            {checked && <Check className="w-3.5 h-3.5" />}
                                          </button>
                                        ) : (
                                          <span className="w-6 h-6 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[11px] font-bold flex items-center justify-center shrink-0">
                                            {rIdx + 1}
                                          </span>
                                        )}
                                        <div className="min-w-0">
                                          <div className="font-semibold text-xs text-[#17191c] truncate">{r.partDescription}</div>
                                          <div className="text-[11px] text-[#777b86] truncate">
                                            {r.partCode} • <strong className="text-[#8a6521]">{r.color}</strong> • {r.painter.split('(')[0].trim()}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10.5px] font-mono font-bold shrink-0">
                                          Prod: {r.readyForOqcQty} Pcs
                                        </span>
                                        {group.rows.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() => submitBatchOqcItems([r])}
                                            className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#faf3e0] text-[#17191c] hover:text-[#8a6521] border border-[#dcdfe4] hover:border-[#f4e5be] text-[10.5px] font-semibold transition cursor-pointer active:scale-95"
                                            title="Create a dedicated OQC report for this single model"
                                          >
                                            1-Model OQC
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2.5">
                                      <div>
                                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                                          Passed OK *
                                        </label>
                                        <input
                                          type="number"
                                          min={0}
                                          max={r.readyForOqcQty}
                                          value={v.okQty}
                                          onChange={e => updateOqcRowCounts(r, 'ok', Number(e.target.value))}
                                          className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#f4e5be] focus:bg-white focus:border-[#c09748] font-mono text-xs font-bold text-[#8a6521] outline-none"
                                        />
                                      </div>

                                      <div>
                                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                                          Rework
                                        </label>
                                        <input
                                          type="number"
                                          min={0}
                                          max={r.readyForOqcQty}
                                          value={v.reworkQty}
                                          onChange={e => updateOqcRowCounts(r, 'rework', Number(e.target.value))}
                                          className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-amber-200 focus:bg-white focus:border-[#c09748] font-mono text-xs font-bold text-amber-800 outline-none"
                                        />
                                      </div>

                                      <div>
                                        <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                                          Rejection
                                        </label>
                                        <input
                                          type="number"
                                          min={0}
                                          max={r.readyForOqcQty}
                                          value={v.scrapQty}
                                          onChange={e => updateOqcRowCounts(r, 'scrap', Number(e.target.value))}
                                          className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-rose-200 focus:bg-white focus:border-rose-400 font-mono text-xs font-bold text-rose-700 outline-none"
                                        />
                                      </div>
                                    </div>

                                    {hasDefects && (() => {
                                      const rowPhotoKey = `${r.partCode || r.partDescription} (${r.color})`;
                                      const batchPhotos = oqcBatchDefectPhotosByJc[group.jobCardNo] || {};
                                      const uploadTrackKey = `oqc_row_${group.jobCardNo}_${r.rowKey}`;
                                      return (
                                        <div className="pt-1 space-y-2">
                                          <div>
                                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                                              Defect Reason (Rework / Rejection)
                                            </label>
                                            <PKDropdown
                                              compact
                                              value={v.defectReason}
                                              onChange={val =>
                                                setOqcEdits(curr => ({
                                                  ...curr,
                                                  [r.rowKey]: { ...getOqcRowEdit(r), defectReason: val }
                                                }))
                                              }
                                              options={OQC_DEFECT_REASONS.map(d => ({ value: d, label: d }))}
                                            />
                                          </div>
                                          <DefectPhotoReasonRow
                                            hideReasonInput
                                            compact
                                            photoUrl={batchPhotos[rowPhotoKey]?.photoUrl}
                                            altText={`${rowPhotoKey} rework/rejection proof`}
                                            uploadOptions={{
                                              plant: activePlant === 'ALL' ? 'Haridwar' : activePlant,
                                              category: 'oqc',
                                              referenceNo: group.jobCardNo,
                                              proofType: `row_${rIdx + 1}`,
                                              customer: group.customer,
                                              partCode: r.partCode,
                                              woNo: group.woNo,
                                              tags: ['oqc', 'rejection']
                                            }}
                                            onPhotoUploaded={url =>
                                              setOqcBatchDefectPhotosByJc(prev => ({
                                                ...prev,
                                                [group.jobCardNo]: {
                                                  ...(prev[group.jobCardNo] || {}),
                                                  [rowPhotoKey]: { reason: v.defectReason, photoUrl: url }
                                                }
                                              }))
                                            }
                                            onPhotoRemoved={() =>
                                              setOqcBatchDefectPhotosByJc(prev => ({
                                                ...prev,
                                                [group.jobCardNo]: {
                                                  ...(prev[group.jobCardNo] || {}),
                                                  [rowPhotoKey]: { ...(prev[group.jobCardNo]?.[rowPhotoKey] || {}), photoUrl: undefined }
                                                }
                                              }))
                                            }
                                            onUploadingChange={uploading =>
                                              setUploadingDefectKeys(prev => ({ ...prev, [uploadTrackKey]: uploading }))
                                            }
                                          />
                                        </div>
                                      );
                                    })()}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          {/* Inline Bottom Action Row (Visible once scrolled to end of section) */}
                          <div className="pt-3 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <div>
                              {oqcBatchStep === 2 ? (
                                <button
                                  key="oqc-batch-back"
                                  type="button"
                                  onClick={() => setOqcBatchStep(1)}
                                  className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                  <span>Back: Visual</span>
                                </button>
                              ) : (
                                <button
                                  key="oqc-batch-cancel"
                                  type="button"
                                  onClick={() => setActiveOqcGroupJcNo(null)}
                                  className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>

                            <div>
                              {oqcBatchStep === 1 ? (
                                <button
                                  key="oqc-batch-next"
                                  type="button"
                                  disabled={isAnyDefectUploading}
                                  onClick={() => setOqcBatchStep(2)}
                                  className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] disabled:opacity-50 text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                                >
                                  <span>{isAnyDefectUploading ? 'Uploading Photo...' : 'Next: Lot Qty'}</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  key="oqc-batch-submit"
                                  type="submit"
                                  disabled={selectedRows.length === 0 || isAnyDefectUploading}
                                  className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-45 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>
                                    {isAnyDefectUploading
                                      ? 'Uploading Photo...'
                                      : group.rows.length > 1
                                        ? `Create OQC Report (${selectedRows.length} Selected)`
                                        : 'Create OQC Report'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </form>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 4B: OQC SIGN-OFF & AUDIT REGISTER */}
          {oqcViewTab === 'COMPLETED' && (
            <div className="space-y-3">
              {filteredQualityReleases.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <FileText className="w-8 h-8 text-[#979799] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">No Certified OQC Reports</h4>
                  <p className="text-xs text-[#777b86]">No OQC reports match your current filter or search criteria.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[19%]">REPORT NO</th>
                          <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                          <th className="py-2.5 px-3 w-[28%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[13%] text-right">PASSED QTY</th>
                          <th className="py-2.5 px-3 w-[27%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredQualityReleases.map(rel => {
                          const isSigned = Boolean(rel.managerQASign && rel.managerQASign !== 'Pending QA Sign-Off');
                          const isUnread = Boolean(rel.releaseId) && isQaRecordUnread(`OQC_REP:${rel.releaseId}`);
                          return (
                            <tr key={rel.releaseId} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="New OQC report" />
                                  <span className="truncate">{rel.reportNo || rel.releaseId}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                                {rel.date ? formatDateDDMMYYYY(rel.date) : '-'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={rel.customer}>
                                {rel.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#8a6521] text-right whitespace-nowrap">
                                {Number(rel.passedQty || 0).toLocaleString('en-IN')} Pcs
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {!isSigned && (
                                    <button
                                      type="button"
                                      onClick={() => approveOqcSignOff(rel.releaseId, currentUser.name)}
                                      className="px-2.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                      title="Verify & Sign-Off OQC Report as QA Manager"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span className="hidden xl:inline">Sign-Off</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`OQC_REP:${rel.releaseId}`);
                                      setSelectedOqcToView(rel);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span>View Details</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'OQC_RELEASE',
                                          key: rel.releaseId,
                                          entityLabel: 'OQC Release',
                                          title: `Delete OQC Release ${rel.releaseId}`,
                                          cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete OQC Release"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredQualityReleases.map(rel => {
                      const isSigned = Boolean(rel.managerQASign && rel.managerQASign !== 'Pending QA Sign-Off');
                      const isUnread = Boolean(rel.releaseId) && isQaRecordUnread(`OQC_REP:${rel.releaseId}`);
                      const hasDelta =
                        rel.deltaSource === 'Manual' ||
                        rel.deltaSource === 'IPQC' ||
                        (Number(rel.deltaE || 0) > 0 && rel.deltaSource !== 'None' && rel.deltaSource !== 'Visual');
                      return (
                        <div key={rel.releaseId} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New OQC report" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{rel.reportNo || rel.releaseId}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                              {rel.date ? formatDateDDMMYYYY(rel.date) : '-'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{rel.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{rel.woNo || '-'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">
                              {rel.partCode} • {rel.color} {hasDelta ? `• ΔE ${Number(rel.deltaE).toFixed(2)}` : ''}
                            </span>
                            <span className="font-mono font-bold text-[#8a6521] shrink-0">
                              {rel.passedQty} / {rel.offeredQty} Pcs
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className={`font-mono font-bold text-[11px] ${isSigned ? 'text-[#8a6521]' : 'text-amber-800'}`}>
                              {isSigned ? 'QA Signed' : 'Sign-Off Due'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isSigned && (
                                <button
                                  type="button"
                                  onClick={() => approveOqcSignOff(rel.releaseId, currentUser.name)}
                                  className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Sign-Off</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`OQC_REP:${rel.releaseId}`);
                                  setSelectedOqcToView(rel);
                                }}
                                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'OQC_RELEASE',
                                      key: rel.releaseId,
                                      entityLabel: 'OQC Release',
                                      title: `Delete OQC Release ${rel.releaseId}`,
                                      cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete OQC Release"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: PRE-DISPATCH INSPECTION (PDI / GATE 5) */}
      {activeSubTab === 'PDI' && (
        <div className="p-3 sm:p-4 space-y-4">

          {/* TAB 5A: PENDING PDI LOTS */}
          {pdiViewTab === 'PENDING' && (
            <div className="space-y-3">
              {filteredPendingPdiReleases.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <CheckCircle2 className="w-8 h-8 text-[#c09748] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">All Staged Consignments PDI Cleared</h4>
                  <p className="text-xs text-[#777b86]">No staged lots matching your current filter or search criteria.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[20%]">RELEASE ID</th>
                          <th className="py-2.5 px-2.5 w-[13%]">CARTONS</th>
                          <th className="py-2.5 px-3 w-[29%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[13%] text-right">PACKED QTY</th>
                          <th className="py-2.5 px-3 w-[25%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredPendingPdiReleases.map(rel => {
                          const isUnread = Boolean(rel.releaseId) && isQaRecordUnread(`PDI_PEND:${rel.releaseId}`);
                          const boxes = rel.totalBoxes || Math.ceil(rel.passedQty / 50);
                          return (
                            <tr key={rel.releaseId} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="New PDI staged consignment" />
                                  <span className="truncate">{rel.releaseId}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#8a6521] font-bold whitespace-nowrap">
                                {boxes} Boxes
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={rel.customer}>
                                {rel.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                                {Number(rel.passedQty || 0).toLocaleString('en-IN')} Pcs
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`PDI_PEND:${rel.releaseId}`);
                                      setSelectedPdiJobForView(rel);
                                    }}
                                    className="px-2.5 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span className="hidden xl:inline">Details</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`PDI_PEND:${rel.releaseId}`);
                                      setSelectedReleaseForPdi(rel);
                                      setShowPdiModal(true);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Truck className="w-3.5 h-3.5 text-[#8a6521]" />
                                    <span>Perform PDI</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'OQC_RELEASE',
                                          key: rel.releaseId,
                                          entityLabel: 'PDI Staged Consignment',
                                          title: `Delete Staged Release ${rel.releaseId}`,
                                          cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete Release"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredPendingPdiReleases.map(rel => {
                      const isUnread = Boolean(rel.releaseId) && isQaRecordUnread(`PDI_PEND:${rel.releaseId}`);
                      const boxes = rel.totalBoxes || Math.ceil(rel.passedQty / 50);
                      return (
                        <div key={rel.releaseId} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New PDI staged lot" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{rel.releaseId}</span>
                            </div>
                            <span className="font-mono font-bold text-[11px] text-[#8a6521] shrink-0">{boxes} Boxes</span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{rel.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{rel.woNo || '-'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">{rel.partCode} • {rel.color}</span>
                            <span className="font-mono font-bold text-[#17191c] shrink-0">
                              {Number(rel.passedQty || 0).toLocaleString('en-IN')} Pcs
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[11px] text-amber-800">Awaiting PDI</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`PDI_PEND:${rel.releaseId}`);
                                  setSelectedPdiJobForView(rel);
                                }}
                                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>Details</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`PDI_PEND:${rel.releaseId}`);
                                  setSelectedReleaseForPdi(rel);
                                  setShowPdiModal(true);
                                }}
                                className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Truck className="w-3.5 h-3.5 text-[#8a6521]" />
                                <span>Perform PDI</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'OQC_RELEASE',
                                      key: rel.releaseId,
                                      entityLabel: 'PDI Staged Consignment',
                                      title: `Delete Staged Release ${rel.releaseId}`,
                                      cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete Release"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 5B: COMPLETED PDI RELEASES */}
          {pdiViewTab === 'COMPLETED' && (
            <div className="space-y-3">
              {filteredClearedPdiReleases.length === 0 ? (
                <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                  <FileText className="w-8 h-8 text-[#979799] mx-auto" />
                  <h4 className="font-serif text-base text-[#17191c]">No PDI Certificates Found</h4>
                  <p className="text-xs text-[#777b86]">No cleared dispatch certificates match your filter or search criteria.</p>
                  {(searchQuery.trim() || activeFilterCount > 0) && (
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
                  {/* DESKTOP VIEW (>=1024px): Zero-Scroll 4-Key Table */}
                  <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 w-[20%]">PDI CERT NO</th>
                          <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                          <th className="py-2.5 px-3 w-[32%]">CUSTOMER</th>
                          <th className="py-2.5 px-2.5 w-[14%] text-right">DISPATCH QTY</th>
                          <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                        {filteredClearedPdiReleases.map(rel => {
                          const isUnread = Boolean(rel.releaseId) && isQaRecordUnread(`PDI_CLR:${rel.releaseId}`);
                          return (
                            <tr key={rel.releaseId} className="hover:bg-[#fafafb] transition-colors">
                              <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <UnreadRecordDot show={isUnread} title="New PDI certificate" />
                                  <span className="truncate">{rel.pdiReportNo || rel.releaseId}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                                {rel.pdiDate || rel.date ? formatDateDDMMYYYY(rel.pdiDate || rel.date) : '-'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={rel.customer}>
                                {rel.customer}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#8a6521] text-right whitespace-nowrap">
                                {Number(rel.passedQty || 0).toLocaleString('en-IN')} Pcs
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markQaRecordSeen(`PDI_CLR:${rel.releaseId}`);
                                      setSelectedPdiToView(rel);
                                    }}
                                    className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                    <span>View Details</span>
                                  </button>
                                  {currentUser.role === 'SUPER_ADMIN' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSuperAdminDeleteConfirm({
                                          entityType: 'OQC_RELEASE',
                                          key: rel.releaseId,
                                          entityLabel: 'PDI Release',
                                          title: `Delete PDI Release ${rel.pdiReportNo || rel.releaseId}`,
                                          cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices']
                                        })
                                      }
                                      className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                      title="Super Admin Cascade Delete PDI Release"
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

                  {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                    {filteredClearedPdiReleases.map(rel => {
                      const isUnread = Boolean(rel.releaseId) && isQaRecordUnread(`PDI_CLR:${rel.releaseId}`);
                      const boxes = rel.boxQty || rel.totalBoxes || Math.ceil(rel.passedQty / 50);
                      return (
                        <div key={rel.releaseId} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UnreadRecordDot show={isUnread} title="New PDI certificate" />
                              <span className="font-mono font-bold text-xs text-[#c09748] truncate">{rel.pdiReportNo || rel.releaseId}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                              {rel.pdiDate || rel.date ? formatDateDDMMYYYY(rel.pdiDate || rel.date) : '-'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{rel.customer}</div>
                            <span className="font-mono text-[11px] text-[#777b86] shrink-0">{rel.woNo || '-'}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <span className="text-[#777b86] truncate">{rel.partCode} • {rel.color}</span>
                            <span className="font-mono font-bold text-[#8a6521] shrink-0">
                              {boxes} Boxes ({rel.passedQty} Pcs)
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[11px] text-[#8a6521]">Cleared for Invoicing</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markQaRecordSeen(`PDI_CLR:${rel.releaseId}`);
                                  setSelectedPdiToView(rel);
                                }}
                                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSuperAdminDeleteConfirm({
                                      entityType: 'OQC_RELEASE',
                                      key: rel.releaseId,
                                      entityLabel: 'PDI Release',
                                      title: `Delete PDI Release ${rel.pdiReportNo || rel.releaseId}`,
                                      cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices']
                                    })
                                  }
                                  className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                  title="Super Admin Cascade Delete PDI Release"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
      </div>
      )}

      {/* MODAL 1: NEW IQC INCOMING SUBSTRATE FORM (WITH SMART PARTY SEARCH & 1-TAP ALL PASS) */}
      {showIqcModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-[20px] sm:rounded-[24px] max-w-2xl w-full p-4 sm:p-6 shadow-2xl border border-[#ececec] space-y-4 text-xs max-h-[92vh] overflow-y-auto no-scrollbar">
            <div className="flex justify-between items-center pb-3 border-b border-[#ececec]">
              <div>
                <h3 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">New IQC Substrate Inspection (PK-STR-IQC-001)</h3>
                <p className="text-[11px] sm:text-[11px] text-[#777b86]">Select Customer / Vendor or WO to auto-fill all substrate details below</p>
              </div>
              <button onClick={() => setShowIqcModal(false)} className="text-[#979799] hover:text-[#17191c] cursor-pointer p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleIqcSubmit} className="space-y-3 sm:space-y-4">
              {/* SMART CUSTOMER / WORK ORDER DROPDOWN AUTO-FILL */}
              <div className="p-3 bg-[#faf3e0]/50 rounded-[14px] border border-[#f4e5be] space-y-1.5">
                <label className="block text-[#8a6521] font-bold text-xs flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#c09748]" />
                  Select Customer / Vendor or Active Work Order (Auto-Fill Details):
                </label>
                <select
                  onChange={e => selectOrderForIqc(e.target.value)}
                  className="w-full p-2.5 rounded-[12px] border border-[#f4e5be] bg-white font-medium text-xs text-[#17191c] cursor-pointer focus:outline-none"
                >
                  <option value="">-- Choose Customer / WO to Auto-Populate Form --</option>
                  {availableOrders.map(o => (
                    <option key={o.jobCardNo} value={o.jobCardNo}>
                      {o.customer} • {o.woNo} ({o.partCode} - {o.color})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[#777b86] font-medium mb-1">Supplier / Customer</label>
                  <input
                    type="text"
                    value={iqcForm.supplierCustomer}
                    onChange={e => setIqcForm({ ...iqcForm, supplierCustomer: e.target.value })}
                    className="w-full p-2.5 rounded-[12px] sm:rounded-[14px] border border-[#ececec] focus:border-[#c09748] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#777b86] font-medium mb-1">Substrate Part Code</label>
                  <input
                    type="text"
                    value={iqcForm.partCode}
                    onChange={e => setIqcForm({ ...iqcForm, partCode: e.target.value })}
                    className="w-full p-2.5 rounded-[12px] sm:rounded-[14px] border border-[#ececec] focus:border-[#c09748] focus:outline-none font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#777b86] font-medium mb-1">Vendor Batch No</label>
                  <input
                    type="text"
                    value={iqcForm.batchNo}
                    onChange={e => setIqcForm({ ...iqcForm, batchNo: e.target.value })}
                    className="w-full p-2.5 rounded-[12px] sm:rounded-[14px] border border-[#ececec] focus:border-[#c09748] focus:outline-none font-mono"
                    required
                  />
                </div>
              </div>

              {/* IQC Selection Grid with 1-Tap "Set All Pass" Button */}
              <div className="p-3.5 sm:p-4 bg-[#fafafb] rounded-[16px] sm:rounded-[20px] border border-[#ececec] space-y-2.5 sm:space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#17191c] text-xs">Substrate Defect Checklist Options:</span>
                  <button
                    type="button"
                    onClick={setAllIqcPass}
                    className="px-3 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold shadow-2xs transition flex items-center gap-1 active:scale-95 cursor-pointer"
                  >
                    <Check className="w-3 h-3 text-[#c09748]" />
                    <span>Set All Pass (100% Clean)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                  {[
                    { label: 'Damage', key: 'damage' },
                    { label: 'Scratch', key: 'scratch' },
                    { label: 'Sink Mark', key: 'sinkMark' },
                    { label: 'Short Fill', key: 'shortFill' },
                    { label: 'Bubble', key: 'bubble' },
                    { label: 'Pin Mark', key: 'pinMark' },
                    { label: 'Dust Spot', key: 'dustSpot' },
                    { label: 'Over Paint', key: 'overPaint' },
                    { label: 'Paint Missing', key: 'paintMissing' },
                    { label: 'Colour', key: 'colour' },
                    { label: 'Overall Finishing', key: 'overallFinishing' }
                  ].map(item => (
                    <div key={item.key} className="flex items-center justify-between p-2 sm:p-2.5 bg-white rounded-[12px] border border-[#ececec]">
                      <span className="font-medium text-[#17191c] text-xs">{item.label}</span>
                      <select
                        value={(iqcForm as any)[item.key]}
                        onChange={e => setIqcForm({ ...iqcForm, [item.key]: e.target.value })}
                        className={`p-1 rounded-[6px] text-xs font-bold border cursor-pointer ${
                          (iqcForm as any)[item.key] === 'Pass' ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        <option value="Pass">Pass</option>
                        <option value="Fail">Fail</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowIqcModal(false)} className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 sm:px-6 py-2 sm:py-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer">Save IQC Inspection</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 1C: FIRST PART APPROVAL (FPA GOLDEN GATE) MODAL */}
      {showFpaModal && (
        <FPAModal
          isOpen={showFpaModal}
          onClose={() => {
            setShowFpaModal(false);
            setSelectedJcForFpa(null);
          }}
          jobCard={selectedJcForFpa}
          onSuccess={() => {
            setShowFpaModal(false);
            setSelectedJcForFpa(null);
          }}
        />
      )}

      {/* MODAL 2: NEW IPQC 3-HOURLY AUDIT FORM (OFFICIAL 8 TIME-SLOTS & MATRIX) */}
      {showIpqcModal && (
        <IPQCModal 
          isOpen={showIpqcModal} 
          onClose={() => {
            setShowIpqcModal(false);
            setSelectedJcForIpqc(null);
          }}
          jobCard={selectedJcForIpqc}
        />
      )}

      {/* MODAL 3: NEW OQC TECHNICAL INSPECTION FORM (PK-QA-OQC-001) */}
      {showOqcModal && (
        <OQCModal
          isOpen={showOqcModal}
          onClose={() => {
            setShowOqcModal(false);
            setSelectedJcForOqc(null);
          }}
          jobCard={selectedJcForOqc}
        />
      )}

      {/* MODAL 3B: NEW PRE-DISPATCH INSPECTION FORM (PK-QA-PDI-001) */}
      {showPdiModal && (
        <PDIModal
          isOpen={showPdiModal}
          onClose={() => {
            setShowPdiModal(false);
            setSelectedReleaseForPdi(null);
          }}
          release={selectedReleaseForPdi}
        />
      )}


      {/* MODAL 5: UNIVERSAL PRE-SPRAY SUBSTRATE IQC MODAL */}
      {showUniversalIqcModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="relative bg-white rounded-[20px] sm:rounded-[24px] max-w-xl w-full shadow-2xl border border-[#ececec] text-xs max-h-[92vh] flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => setShowUniversalIqcModal(false)}
              className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] shadow-xs flex items-center justify-center cursor-pointer transition active:scale-95"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 sm:p-6 space-y-4">
              <div className="pb-3 border-b border-[#ececec] pr-10">
                <h3 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">Pre-Spray Substrate IQC Inspection</h3>
              </div>

              <form onSubmit={handleUniIqcSubmit} className="space-y-4">
              <div>
                <label className="block text-[#8a6521] font-bold text-xs mb-1.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#c09748]" />
                  Select Universal Job ID:
                </label>
                <CustomSelect
                  options={universalJobs.map(j => ({
                    value: j.jobId,
                    label: `${j.jobId} • ${j.partyName} (${j.materialDescription})`,
                    badge: formatMaterialOwnership(j.materialCategory),
                    badgeColor: j.materialCategory === 'Party Material' ? 'gold' : 'neutral'
                  }))}
                  value={uniIqcForm.jobId}
                  onChange={val => {
                    const found = universalJobs.find(j => j.jobId === val);
                    setUniIqcForm(prev => ({
                      ...prev,
                      jobId: val,
                      approvedPcs: found ? (found.preSprayIQC?.approvedPcs || found.totalQuantity) : prev.approvedPcs
                    }));
                  }}
                  placeholder="Select Universal Job ID"
                />
              </div>

              {(() => {
                const selectedUniJob = universalJobs.find(j => j.jobId === uniIqcForm.jobId);
                if (!selectedUniJob) return null;
                return (
                  <QCBusinessDetailsCard
                    heroFields={[
                      { label: 'Universal Job ID', value: selectedUniJob.jobId, mono: true, tone: 'gold' },
                      { label: selectedUniJob.materialCategory === 'Internal Company' ? 'Vendor' : 'Customer', value: selectedUniJob.partyName },
                      { label: 'Category', value: formatMaterialOwnership(selectedUniJob.materialCategory), tone: 'gold' },
                      { label: 'Current Stage', value: selectedUniJob.stage }
                    ]}
                    detailFields={[
                      { label: 'Material / Part', value: selectedUniJob.materialDescription },
                      { label: 'Total Order Qty', value: `${selectedUniJob.totalQuantity} Pcs`, mono: true, gold: true },
                      { label: 'Plant Unit', value: activePlant === 'ALL' ? 'All Plants' : activePlant },
                      { label: 'Quality Gate', value: 'Pre-Spray IQC', mono: true }
                    ]}
                  />
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#777b86] font-medium mb-1">Substrate Approved Pcs (Allowed for Spray)</label>
                  <input
                    type="number"
                    min={0}
                    value={uniIqcForm.approvedPcs}
                    onChange={e => setUniIqcForm({ ...uniIqcForm, approvedPcs: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] font-mono text-sm font-bold text-[#8a6521] focus:border-[#c09748] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#777b86] font-medium mb-1">Substrate Rejected Pcs (Raw Defect)</label>
                  <input
                    type="number"
                    min={0}
                    value={uniIqcForm.rejectedPcs}
                    onChange={e => setUniIqcForm({ ...uniIqcForm, rejectedPcs: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-[12px] border border-[#ececec] font-mono text-sm font-bold text-red-600 focus:border-red-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#777b86] font-medium mb-1">Inspector Notes & Substrate Condition</label>
                <textarea
                  value={uniIqcForm.notes}
                  onChange={e => setUniIqcForm({ ...uniIqcForm, notes: e.target.value })}
                  rows={2}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] text-xs focus:border-[#c09748] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowUniversalIqcModal(false)} className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs cursor-pointer">
                  Pass Pre-Spray IQC Gate
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: UNIVERSAL FINAL QA GATEKEEPER MODAL */}
      {showUniversalQaModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="relative bg-white rounded-[20px] sm:rounded-[24px] max-w-xl w-full shadow-2xl border border-[#ececec] text-xs max-h-[92vh] flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => setShowUniversalQaModal(false)}
              className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] shadow-xs flex items-center justify-center cursor-pointer transition active:scale-95"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 sm:p-6 space-y-4">
              <div className="pb-3 border-b border-[#ececec] pr-10">
                <h3 className="text-sm sm:text-base font-serif font-normal text-[#17191c]">Final QA Gatekeeper Sign-Off</h3>
              </div>

              <form onSubmit={handleUniQaSubmit} className="space-y-4">
              <div>
                <label className="block text-[#8a6521] font-bold text-xs mb-1.5 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#c09748]" />
                  Select Universal Job ID:
                </label>
                <CustomSelect
                  options={universalJobs.map(j => ({
                    value: j.jobId,
                    label: `${j.jobId} • ${j.partyName} (${j.materialDescription})`,
                    badge: `Stage: ${j.stage}`,
                    badgeColor: j.finalQA?.overallStatus === 'Approved' ? 'gold' : 'neutral'
                  }))}
                  value={uniQaForm.jobId}
                  onChange={val => {
                    const found = universalJobs.find(j => j.jobId === val);
                    setUniQaForm(prev => ({
                      ...prev,
                      jobId: val,
                      finalPassedQty: found ? (found.finalQA?.passedQty || found.preSprayIQC?.approvedPcs || found.totalQuantity) : prev.finalPassedQty
                    }));
                  }}
                  placeholder="Select Universal Job ID"
                />
              </div>

              {(() => {
                const selectedUniJob = universalJobs.find(j => j.jobId === uniQaForm.jobId);
                if (!selectedUniJob) return null;
                return (
                  <QCBusinessDetailsCard
                    heroFields={[
                      { label: 'Universal Job ID', value: selectedUniJob.jobId, mono: true, tone: 'gold' },
                      { label: selectedUniJob.materialCategory === 'Internal Company' ? 'Vendor' : 'Customer', value: selectedUniJob.partyName },
                      { label: 'Category', value: formatMaterialOwnership(selectedUniJob.materialCategory), tone: 'gold' },
                      { label: 'Current Stage', value: selectedUniJob.stage }
                    ]}
                    detailFields={[
                      { label: 'Material / Part', value: selectedUniJob.materialDescription },
                      { label: 'Total Order Qty', value: `${selectedUniJob.totalQuantity} Pcs`, mono: true, gold: true },
                      { label: 'Pre-Spray Approved', value: selectedUniJob.preSprayIQC?.approvedPcs ? `${selectedUniJob.preSprayIQC.approvedPcs} Pcs` : 'N/A', mono: true },
                      { label: 'Quality Gate', value: 'Final QA Release', mono: true }
                    ]}
                  />
                );
              })()}

              {/* Colorimetry & Adhesion parameters */}
              <div className="p-3.5 bg-[#faf3e0]/40 border border-[#f4e5be] rounded-[16px] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#17191c]">QA Gate Criteria Verification:</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    uniQaForm.deltaE <= 0.70 && uniQaForm.adhesionPass
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                  }`}>
                    {uniQaForm.deltaE <= 0.70 && uniQaForm.adhesionPass ? 'QA GATE PASSED' : 'QA REJECTED'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#777b86] font-medium mb-1">Spectrophotometer ΔE (Target ≤ 0.70)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={uniQaForm.deltaE}
                      onChange={e => setUniQaForm({ ...uniQaForm, deltaE: Number(e.target.value) })}
                      className="w-full p-2 rounded-[10px] border-2 border-[#c09748] bg-white font-mono font-bold text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#777b86] font-medium mb-1">ASTM 5B Cross-Cut Adhesion</label>
                    <select
                      value={uniQaForm.adhesionPass ? 'Pass' : 'Fail'}
                      onChange={e => setUniQaForm({ ...uniQaForm, adhesionPass: e.target.value === 'Pass' })}
                      className="w-full p-2 rounded-[10px] border border-[#ececec] bg-white text-xs font-bold cursor-pointer"
                    >
                      <option value="Pass">Pass (100% Cross-Cut Grid)</option>
                      <option value="Fail">Fail (Paint Flaking / Lift)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[#777b86] font-medium mb-1">Final Passed Qty (Approved for Billing)</label>
                <input
                  type="number"
                  min={0}
                  value={uniQaForm.finalPassedQty}
                  onChange={e => setUniQaForm({ ...uniQaForm, finalPassedQty: Number(e.target.value) })}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] font-mono text-sm font-bold text-[#8a6521] focus:border-[#c09748] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[#777b86] font-medium mb-1">QA Engineer Certificate Remarks</label>
                <textarea
                  value={uniQaForm.notes}
                  onChange={e => setUniQaForm({ ...uniQaForm, notes: e.target.value })}
                  rows={2}
                  className="w-full p-2.5 rounded-[12px] border border-[#ececec] text-xs focus:border-[#c09748] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowUniversalQaModal(false)} className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs cursor-pointer">
                  Authorize QA Gate Release
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: MASTER IQC INSPECTION & VERIFICATION MODAL (INWARD PK-OS STYLE) */}
      {showMasterIqcModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden overscroll-none">
          <div className="relative bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden overscroll-contain font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150">
            
            {/* Sticky Floating Close Button Only */}
            <button
              type="button"
              onClick={() => setShowMasterIqcModal(false)}
              className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] shadow-xs flex items-center justify-center cursor-pointer transition active:scale-95"
              title="Close Form"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Full-Height Scrollable Form Body (Header + Content + Footer flow together for maximum workspace) */}
            <form onSubmit={handleMasterIqcSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div
                ref={iqcScrollBodyRef}
                className="flex-1 min-h-0 px-4 sm:px-6 py-3.5 sm:py-4 text-xs overflow-y-auto overscroll-contain space-y-4"
              >
                {/* Non-Sticky Title & Connected 2-Pill Stepper */}
                <div className="pb-3 border-b border-[#ececec] space-y-2.5 pr-10">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                      Incoming Quality Control (IQC)
                    </h3>
                    {masterIqcForm.batchNo && (
                      <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                        {masterIqcForm.batchNo}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {[
                      { num: 1 as const, label: `1. Aspects (${masterIqcForm.aspects.length})` },
                      { num: 2 as const, label: `2. Sampling (${masterIqcForm.verifiedItems.length})` }
                    ].map((st, idx, arr) => {
                      const isActive = iqcModalStep === st.num;
                      const isDone = iqcModalStep > st.num;
                      return (
                        <React.Fragment key={st.num}>
                          <button
                            type="button"
                            onClick={() => {
                              setIqcFormError(null);
                              setIqcModalStep(st.num);
                              iqcScrollBodyRef.current?.scrollTo({ top: 0 });
                            }}
                            className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border shrink-0 ${
                              isActive
                                ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] shadow-2xs'
                                : isDone
                                ? 'bg-[#faf7ed] text-[#17191c] border-[#f4e5be]'
                                : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:border-[#dcdfe4]'
                            }`}
                          >
                            <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                              isActive
                                ? 'bg-[#c09748] text-white'
                                : isDone
                                ? 'bg-[#8a6521] text-white'
                                : 'bg-gray-200 text-[#777b86]'
                            }`}>
                              {isDone ? <Check className="w-2.5 h-2.5" /> : st.num}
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

                {iqcFormError && (
                  <div className="shrink-0 p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5 animate-in fade-in duration-150">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span className="font-semibold">{iqcFormError}</span>
                  </div>
                )}

                {/* ============================================================== */}
                {/* STEP 1: CONTEXT, INSPECTION DATE & DYNAMIC QUALITY ASPECTS     */}
                {/* ============================================================== */}
                {iqcModalStep === 1 && (() => {
                  const iqcEditAccess = selectedInwardForIqc
                    ? getInwardCorrectionAccess(currentUser.role, {
                        stage: 'IQC',
                        iqcCompleted: false,
                        hasGrn: Boolean(selectedInwardForIqc.grnNo && !selectedInwardForIqc.grnNo.includes('Pending')),
                        gateCorrectionUsed: selectedInwardForIqc.gateCorrectionUsed,
                        gateCorrectionCount: selectedInwardForIqc.gateCorrectionCount,
                        iqcCorrectionCount: selectedInwardForIqc.iqcCorrectionCount
                      })
                    : { allowed: false, isOneTimeGateFix: false, usedCount: 0, maxCount: 1, remainingCount: 0, reasonIfLocked: 'No linked Inward' };

                  return (
                  <div className="space-y-4 animate-in fade-in duration-150">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#777b86]">
                          {iqcEditAccess.allowed
                            ? `IQC Stage Correction (${iqcEditAccess.remainingCount}/${iqcEditAccess.maxCount} Chance Left) — submit par Gate Inward auto-sync hoga.`
                            : iqcEditAccess.reasonIfLocked}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                          {iqcEditAccess.usedCount}/{iqcEditAccess.maxCount} Used
                        </span>
                      </div>
                      {iqcEditAccess.allowed && !editGateInIqcOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setIqcGateEditFeedback(null);
                            setEditGateInIqcOpen(true);
                          }}
                          className="px-3 py-1 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Correct Gate Info ({iqcEditAccess.remainingCount}/{iqcEditAccess.maxCount})</span>
                        </button>
                      )}
                    </div>

                    {iqcGateEditFeedback && (
                      <div
                        className={`text-[11px] px-3 py-2 rounded-[12px] border ${
                          iqcGateEditFeedback.ok
                            ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        {iqcGateEditFeedback.msg}
                      </div>
                    )}

                    {editGateInIqcOpen && iqcEditAccess.allowed && (
                      <div className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#f4e5be] space-y-2.5 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#8a6521]">
                            Correct Gate Header Details (Syncs to Gate Inward &amp; Audit History)
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-4 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Ownership *</label>
                            <div className="grid grid-cols-2 p-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] h-9">
                              {(
                                [
                                  { value: 'Party Material', label: 'Customer' },
                                  { value: 'Internal Company', label: 'Vendor' }
                                ] as const
                              ).map(opt => {
                                const active = masterIqcForm.materialCategory === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setMasterIqcForm(prev => ({ ...prev, materialCategory: opt.value }))}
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
                              {masterIqcForm.materialCategory === 'Internal Company' ? 'Vendor Name *' : 'Customer Name *'}
                            </label>
                            <input
                              type="text"
                              value={masterIqcForm.vendorCustomer}
                              onChange={e => setMasterIqcForm(prev => ({ ...prev, vendorCustomer: e.target.value }))}
                              className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Challan / Invoice No *</label>
                            <input
                              type="text"
                              value={masterIqcForm.invoiceChallanNo}
                              onChange={e => setMasterIqcForm(prev => ({ ...prev, invoiceChallanNo: e.target.value }))}
                              className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Challan Date</label>
                            <PaintkingDatePicker
                              value={masterIqcForm.invoiceChallanDate}
                              onChange={val => setMasterIqcForm(prev => ({ ...prev, invoiceChallanDate: val }))}
                              placeholder="DD-MM-YYYY"
                            />
                          </div>
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Receiving Date</label>
                            <PaintkingDatePicker
                              value={masterIqcForm.receivingDate}
                              onChange={val => setMasterIqcForm(prev => ({ ...prev, receivingDate: val }))}
                              placeholder="DD-MM-YYYY"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Vehicle No</label>
                            <input
                              type="text"
                              value={masterIqcForm.vehicleNo}
                              onChange={e => setMasterIqcForm(prev => ({ ...prev, vehicleNo: e.target.value.toUpperCase() }))}
                              className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-mono uppercase text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Transporter</label>
                            <input
                              type="text"
                              value={masterIqcForm.transporter}
                              onChange={e => setMasterIqcForm(prev => ({ ...prev, transporter: e.target.value }))}
                              className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Total Boxes</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={masterIqcForm.totalBoxes}
                              onChange={e => setMasterIqcForm(prev => ({ ...prev, totalBoxes: e.target.value.replace(/\D/g, '') }))}
                              placeholder="e.g. 5"
                              className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-7 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86]">Correction Reason (Audit Log) *</label>
                            <input
                              type="text"
                              value={masterIqcForm.gateCorrectionReason}
                              onChange={e => setMasterIqcForm(prev => ({ ...prev, gateCorrectionReason: e.target.value }))}
                              placeholder="e.g. Gate entered wrong Challan No / Vehicle / Customer..."
                              className="w-full h-9 px-3 bg-white border border-[#dcdfe4] rounded-[12px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                            />
                          </div>
                          <div className="sm:col-span-5 flex items-end justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleCancelIqcGateEdit}
                              className="h-9 px-3.5 rounded-full border border-[#dcdfe4] bg-white hover:bg-[#f2f2f3] text-[#777b86] text-xs font-semibold cursor-pointer transition"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveIqcGateCorrection}
                              className="h-9 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer transition"
                            >
                              Save &amp; Lock (1/1)
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <QCBusinessDetailsCard
                      heroFields={[
                        { label: 'Inspection Date', value: masterIqcForm.inspectionDate ? formatDateDDMMYYYY(masterIqcForm.inspectionDate) : 'N/A', mono: true, tone: 'gold' },
                        { label: 'Challan / Invoice No', value: masterIqcForm.invoiceChallanNo, mono: true },
                        { label: masterIqcForm.materialCategory === 'Internal Company' ? 'Vendor Name' : 'Customer Name', value: masterIqcForm.vendorCustomer },
                        { label: 'Vehicle / Plant', value: masterIqcForm.vehicleNo || selectedInwardForIqc?.vehicleNo || (activePlant === 'ALL' ? selectedInwardForIqc?.plant : activePlant), mono: true, tone: 'gold' }
                      ]}
                      detailFields={[
                        { label: 'IQC Report No', value: masterIqcForm.reportNo, mono: true, gold: true },
                        { label: 'Inward Ref', value: masterIqcForm.inwardSrNo, mono: true },
                        { label: masterIqcForm.materialCategory === 'Internal Company' ? 'Vendor Batch / Lot' : 'Customer Batch / Lot', value: masterIqcForm.batchNo, mono: true, gold: Boolean(masterIqcForm.batchNo) },
                        { label: 'Ownership', value: formatMaterialOwnership(masterIqcForm.materialCategory), gold: masterIqcForm.materialCategory === 'Party Material' },
                        {
                          label: 'Total Boxes',
                          value: masterIqcForm.totalBoxes
                            ? (/box|carton|pkt|bag/i.test(masterIqcForm.totalBoxes)
                                ? masterIqcForm.totalBoxes
                                : `${masterIqcForm.totalBoxes} Boxes`)
                            : `${masterIqcForm.verifiedItems.length} Line Item(s)`,
                          mono: true
                        },
                        { label: 'Challan Date', value: masterIqcForm.invoiceChallanDate ? formatDateDDMMYYYY(masterIqcForm.invoiceChallanDate) : 'N/A', mono: true },
                        { label: 'Receiving Date', value: masterIqcForm.receivingDate ? formatDateDDMMYYYY(masterIqcForm.receivingDate) : 'N/A', mono: true },
                        { label: 'Challan Quantity', value: `${masterIqcForm.invQuantity.toLocaleString('en-IN')} ${masterIqcForm.uom}`, mono: true, gold: true },
                        { label: 'Transporter', value: masterIqcForm.transporter || selectedInwardForIqc?.transporter }
                      ]}
                    />

                    {renderIqcMaterialLineItemsTable(masterIqcForm.verifiedItems)}

                    <InwardCorrectionHistoryPanel
                      originalSnapshot={selectedInwardForIqc?.originalSnapshot}
                      correctionHistory={selectedInwardForIqc?.correctionHistory}
                    />

                    {/* Unified Editorial Checklist Card (Toolbar + Quick Presets + Checklist Rows) */}
                    {(() => {
                      const failCount = masterIqcForm.aspects.filter(a => a.result.startsWith('Fail') || a.result.startsWith('Short')).length;
                      const naCount = masterIqcForm.aspects.filter(a => a.result === 'N/A').length;
                      const passCount = masterIqcForm.aspects.length - failCount - naCount;
                      const allPassed = failCount === 0 && naCount === 0 && masterIqcForm.aspects.length > 0;
                      const summaryText =
                        failCount > 0
                          ? `${passCount} Pass • ${failCount} Fail${naCount > 0 ? ` • ${naCount} N/A` : ''}`
                          : naCount > 0
                            ? `${passCount} Pass • ${naCount} N/A`
                            : 'All Pass';
                      return (
                        <div className="flex flex-col rounded-[18px] border border-[#ececec] bg-white overflow-hidden">
                          {/* 1. Integrated Top Action Bar */}
                          <div className="shrink-0 px-3.5 py-2.5 bg-white border-b border-[#f2f2f3] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-semibold text-[#17191c] truncate">Quality Aspects</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                                failCount > 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              }`}>
                                {summaryText}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={handleMarkAllAspectsCompliant}
                                className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                                  allPassed
                                    ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                    : 'bg-[#fafafb] hover:bg-[#faf3e0] text-[#17191c] hover:text-[#8a6521] border-[#dcdfe4] hover:border-[#f4e5be]'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>Mark All Pass</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAddCustomAspect()}
                                className="px-2.5 py-1 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>Add Aspect</span>
                              </button>
                            </div>
                          </div>

                          {/* 2. Integrated Quick-Add Presets Strip */}
                          <div className="shrink-0 px-3.5 py-2 bg-[#fafafb]/75 border-b border-[#f2f2f3] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            <span className="text-[10px] font-mono text-[#777b86] font-semibold uppercase tracking-wider shrink-0 mr-0.5">
                              Quick Add:
                            </span>
                            {[
                              { label: 'Surface Cleanliness (ASTM F22)', aspect: 'Surface Cleanliness (ASTM F22)', methodOfMeasurement: 'Solvent Wipe / Water Break Free Test', impact: 'Major' as const },
                              { label: 'Dimensions (Caliper)', aspect: 'Critical Dimensions & Snap Locks', methodOfMeasurement: 'Digital Vernier Caliper (±0.05mm)', impact: 'Critical' as const },
                              { label: 'CoC / Mill TC', aspect: 'Certificate of Conformance (CoC)', methodOfMeasurement: 'Supplier Test Certificate Verification', impact: 'Major' as const },
                              { label: 'Substrate Gloss', aspect: 'Raw Substrate Surface Gloss', methodOfMeasurement: '60° Glossmeter (ASTM D523)', impact: 'Minor' as const }
                            ].map((preset) => {
                              const alreadyAdded = masterIqcForm.aspects.some(a => a.aspect === preset.aspect);
                              return (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() => handleAddCustomAspect({ aspect: preset.aspect, methodOfMeasurement: preset.methodOfMeasurement, impact: preset.impact })}
                                  className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-medium cursor-pointer transition shrink-0 inline-flex items-center gap-1 active:scale-95 ${
                                    alreadyAdded
                                      ? 'bg-[#faf3e0]/70 text-[#8a6521] border-[#f4e5be]'
                                      : 'bg-white text-[#17191c] border-[#ececec] hover:bg-[#faf3e0] hover:border-[#f4e5be] hover:text-[#8a6521]'
                                  }`}
                                >
                                  {alreadyAdded ? (
                                    <Check className="w-2.5 h-2.5 text-[#c09748]" />
                                  ) : (
                                    <Plus className="w-2.5 h-2.5 text-[#c09748]" />
                                  )}
                                  <span>{preset.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* 3. Shared Desktop Header Strip */}
                          <div className="hidden sm:flex shrink-0 items-center justify-between px-3.5 py-1.5 bg-[#fafafb] border-b border-[#f2f2f3] text-[10px] font-semibold text-[#777b86] uppercase tracking-wider">
                            <div className="flex items-center gap-2.5">
                              <span className="w-5 text-center">#</span>
                              <span>Aspect &amp; Method (Tap text to edit)</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-[84px] text-center">Impact</span>
                              <span className="w-[138px] text-center">Result</span>
                            </div>
                          </div>

                          {/* 4. Dedicated Scrollable Checklist Rows */}
                          <div className="max-h-[420px] sm:max-h-[340px] overflow-y-auto overscroll-auto divide-y divide-[#f2f2f3]">

                      {masterIqcForm.aspects.map((asp) => {
                        const isPass = asp.result.startsWith('Pass');
                        const isFail = asp.result.startsWith('Fail') || asp.result.startsWith('Short');
                        const isNA = asp.result === 'N/A';
                        const isEditingName = editingAspectKey?.srNo === asp.srNo && editingAspectKey?.field === 'aspect';
                        const isEditingMethod = editingAspectKey?.srNo === asp.srNo && editingAspectKey?.field === 'method';
                        const currentImpact = asp.impact || 'Major';
                        const nextImpact: 'Critical' | 'Major' | 'Minor' =
                          currentImpact === 'Major' ? 'Critical' : currentImpact === 'Critical' ? 'Minor' : 'Major';
                        const impactPillClass =
                          currentImpact === 'Critical'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                            : currentImpact === 'Minor'
                              ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4] hover:bg-[#e5e7eb]'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] hover:bg-[#f4e5be]/70';
                        const impactDotClass =
                          currentImpact === 'Critical'
                            ? 'bg-rose-500'
                            : currentImpact === 'Minor'
                              ? 'bg-[#777b86]'
                              : 'bg-[#c09748]';

                        return (
                          <div
                            key={asp.srNo}
                            className={`px-3 sm:px-3.5 py-3 sm:py-2.5 transition-colors ${
                              isFail ? 'bg-rose-50/35' : isNA ? 'bg-[#fafafb]/90' : 'hover:bg-[#fafafb]/70'
                            }`}
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              {/* Left: Index + Editable Aspect Title + Wrapping Method Subheading */}
                              <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                <span className="w-5 h-5 mt-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-[10.5px] flex items-center justify-center shrink-0">
                                  {asp.srNo}
                                </span>

                                <div className="flex-1 min-w-0 space-y-0.5">
                                  {isEditingName ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={asp.aspect}
                                      onChange={e => handleUpdateAspectName(asp.srNo, e.target.value)}
                                      onBlur={() => setEditingAspectKey(null)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          e.preventDefault();
                                          setEditingAspectKey(null);
                                        }
                                      }}
                                      placeholder="Aspect / Parameter Name *"
                                      className="w-full h-7.5 px-2.5 rounded-[8px] border border-[#c09748] bg-white font-semibold text-xs text-[#17191c] focus:outline-none"
                                    />
                                  ) : (
                                    <div
                                      onClick={() => setEditingAspectKey({ srNo: asp.srNo, field: 'aspect' })}
                                      title="Click to edit Aspect name"
                                      className="group text-[12.5px] font-semibold text-[#17191c] leading-snug cursor-text hover:text-[#8a6521] transition"
                                    >
                                      <span>{asp.aspect || 'Untitled Aspect'}</span>
                                      <Pencil className="w-3 h-3 text-[#c09748] opacity-0 group-hover:opacity-80 inline ml-1.5 transition align-text-bottom" />
                                    </div>
                                  )}

                                  {isEditingMethod ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={asp.methodOfMeasurement || ''}
                                      onChange={e => handleUpdateAspectMethod(asp.srNo, e.target.value)}
                                      onBlur={() => setEditingAspectKey(null)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          e.preventDefault();
                                          setEditingAspectKey(null);
                                        }
                                      }}
                                      placeholder="Method & Instrument"
                                      className="w-full h-7 px-2.5 rounded-[8px] border border-[#c09748] bg-white text-[11px] text-[#17191c] focus:outline-none"
                                    />
                                  ) : (
                                    <p
                                      onClick={() => setEditingAspectKey({ srNo: asp.srNo, field: 'method' })}
                                      title="Click to edit Method & Instrument"
                                      className="group text-[11px] text-[#777b86] leading-snug cursor-text hover:text-[#17191c] transition"
                                    >
                                      <span>{asp.methodOfMeasurement || 'Visual / Instrument Gauge Check'}</span>
                                      <Pencil className="w-2.5 h-2.5 text-[#c09748] opacity-0 group-hover:opacity-80 inline ml-1 transition" />
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Controls: Mobile shows Impact + Pass|Fail|N/A bar; sm:+ keeps single horizontal row */}
                              <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-1.5 sm:shrink-0">
                                {/* Mobile (< 640px): Dedicated 3-way Impact segmented bar */}
                                <div className="sm:hidden flex-1 grid grid-cols-3 p-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] h-7.5 items-center min-w-0">
                                  {(['Critical', 'Major', 'Minor'] as const).map((lvl) => {
                                    const isSelected = currentImpact === lvl;
                                    const activeClass =
                                      lvl === 'Critical'
                                        ? 'bg-rose-50 text-rose-800 border border-rose-200 shadow-2xs'
                                        : lvl === 'Minor'
                                          ? 'bg-white text-[#17191c] border border-[#dcdfe4] shadow-2xs'
                                          : 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs';
                                    return (
                                      <button
                                        key={lvl}
                                        type="button"
                                        onClick={() => handleUpdateAspectImpact(asp.srNo, lvl)}
                                        className={`h-full rounded-full font-bold text-[10.5px] cursor-pointer transition inline-flex items-center justify-center truncate px-1 ${
                                          isSelected ? activeClass : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                                        }`}
                                      >
                                        {lvl}
                                      </button>
                                    );
                                  })}
                                </div>

                                {/* Tablet / Desktop (>= 640px): Compact 1-tap Impact cycle pill */}
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAspectImpact(asp.srNo, nextImpact)}
                                  title="Tap to cycle Impact: Major → Critical → Minor"
                                  className={`hidden sm:inline-flex h-7.5 px-2 rounded-full border text-[11px] font-bold transition cursor-pointer items-center justify-center gap-1.5 shrink-0 w-[84px] active:scale-95 ${impactPillClass}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${impactDotClass}`} />
                                  <span>{currentImpact}</span>
                                </button>

                                <div className="grid grid-cols-3 p-0.5 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] shrink-0 w-[132px] sm:w-[138px] h-7.5 items-center">
                                  <button
                                    type="button"
                                    onClick={() => toggleAspectResult(asp.srNo, 'Pass')}
                                    className={`h-full rounded-full font-bold text-[11px] cursor-pointer transition inline-flex items-center justify-center ${
                                      isPass
                                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                                        : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                                    }`}
                                  >
                                    Pass
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleAspectResult(asp.srNo, 'Fail')}
                                    className={`h-full rounded-full font-bold text-[11px] cursor-pointer transition inline-flex items-center justify-center ${
                                      isFail
                                        ? 'bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs'
                                        : 'text-[#777b86] hover:text-rose-700 border border-transparent'
                                    }`}
                                  >
                                    Fail
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleAspectResult(asp.srNo, 'N/A')}
                                    className={`h-full rounded-full font-bold text-[11px] cursor-pointer transition inline-flex items-center justify-center ${
                                      isNA
                                        ? 'bg-white text-[#17191c] border border-[#dcdfe4] shadow-2xs'
                                        : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                                    }`}
                                  >
                                    N/A
                                  </button>
                                </div>
                              </div>
                            </div>

                            {isFail && (
                              <div className="mt-2 sm:ml-7.5">
                                <DefectPhotoReasonRow
                                  reason={asp.observation || ''}
                                  onReasonChange={val => handleUpdateAspectObservation(asp.srNo, val)}
                                  reasonPlaceholder="Fail reason likhein (e.g. Peeling off on 3M tape test, scratches)..."
                                  photoUrl={asp.defectPhotoUrl}
                                  altText={`${asp.aspect} defect proof`}
                                  uploadOptions={{
                                    plant: selectedInwardForIqc?.plant || activePlant,
                                    category: 'iqc',
                                    referenceNo: masterIqcForm.reportNo || masterIqcForm.inwardSrNo,
                                    proofType: `aspect_${asp.srNo}`,
                                    customer: masterIqcForm.vendorCustomer,
                                    partCode: masterIqcForm.partComponent,
                                    date: masterIqcForm.inspectionDate,
                                    tags: ['iqc', 'aspect_fail']
                                  }}
                                  onPhotoUploaded={url => handleUpdateAspectDefectPhoto(asp.srNo, url)}
                                  onPhotoRemoved={() => handleUpdateAspectDefectPhoto(asp.srNo, undefined)}
                                  onUploadingChange={uploading =>
                                    setUploadingDefectKeys(prev => ({ ...prev, [`iqc_asp_${asp.srNo}`]: uploading }))
                                  }
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                  );
                })()}

                {/* ============================================================== */}
                {/* STEP 2: MANUAL SAMPLING, EXACT LOT COUNT, CAPA & DISPOSITION   */}
                {/* ============================================================== */}
                {iqcModalStep === 2 && (() => {
                  const iqcEditAccess = selectedInwardForIqc
                    ? getInwardCorrectionAccess(currentUser.role, {
                        stage: 'IQC',
                        iqcCompleted: false,
                        hasGrn: Boolean(selectedInwardForIqc.grnNo && !selectedInwardForIqc.grnNo.includes('Pending')),
                        gateCorrectionUsed: selectedInwardForIqc.gateCorrectionUsed,
                        gateCorrectionCount: selectedInwardForIqc.gateCorrectionCount,
                        iqcCorrectionCount: selectedInwardForIqc.iqcCorrectionCount
                      })
                    : { allowed: false, isOneTimeGateFix: false, usedCount: 0, maxCount: 1, remainingCount: 0 };
                  const needsCapa =
                    masterIqcForm.status !== 'Accepted' ||
                    masterIqcForm.rejectQty > 0 ||
                    masterIqcForm.hasDiscrepancy;
                  const capaOpen = needsCapa || showCapaFields;
                  const remarkPlaceholder =
                    masterIqcForm.status === 'Rejected'
                      ? 'Lot reject reason / Vendor return note likhein...'
                      : masterIqcForm.status === 'Hold'
                        ? 'Hold reason / pending verification note likhein...'
                        : 'Optional inspector note (default: Approved for Stores GRN)...';

                  const step2Summary = computeIqcSamplingSummary(masterIqcForm.verifiedItems, {
                    invQuantity: masterIqcForm.invQuantity,
                    actualReceived: masterIqcForm.actualReceived,
                    uom: masterIqcForm.uom,
                    sampleSize: masterIqcForm.sampleSize,
                    passQty: masterIqcForm.passQty,
                    rejectQty: masterIqcForm.rejectQty
                  });

                  return (
                  <div className="space-y-3.5 animate-in fade-in duration-100">
                    {/* Overall Sampling Coverage Bar Across All Models */}
                    <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block">
                          Models / Items
                        </span>
                        <strong className="font-mono text-[#17191c]">
                          {step2Summary.items.length} {step2Summary.items.length === 1 ? 'Model' : 'Models'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block">
                          Total Inward
                        </span>
                        <strong className="font-mono text-[#17191c]">
                          {step2Summary.totalInwardQty.toLocaleString('en-IN')} {step2Summary.primaryUom}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block">
                          Total Sampled
                        </span>
                        <strong className="font-mono text-[#8a6521]">
                          {step2Summary.totalSampledQty.toLocaleString('en-IN')} {step2Summary.primaryUom}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block">
                          Inward Checked %
                        </span>
                        <strong className="font-mono text-[#8a6521]">
                          {formatIqcPercent(step2Summary.overallSamplingPct)}
                        </strong>
                      </div>
                    </div>

                    {/* Per-Material Editorial Sampling Cards */}
                    <div className="space-y-2.5">
                      {masterIqcForm.verifiedItems.map((item, idx) => {
                        const sampleSize = Number(item.sampleSize) || 0;
                        const inwardQty = Number(item.actualQty ?? item.challanQty ?? 0) || 0;
                        const checkPercent = inwardQty > 0 ? Number(((sampleSize / inwardQty) * 100).toFixed(2)) : 0;
                        const rejectQty = sampleSize > 0 ? Math.min(sampleSize, Number(item.rejectQty) || 0) : 0;
                        const passQty = Math.max(0, sampleSize - rejectQty);
                        const rejectPercent = sampleSize > 0 ? Number(((rejectQty / sampleSize) * 100).toFixed(2)) : 0;
                        const isItemFail = sampleSize > 0 && rejectPercent >= 1.0;
                        const hasMinorRejects = sampleSize > 0 && rejectQty > 0 && !isItemFail;

                        return (
                          <div
                            key={item.id || idx}
                            className={`rounded-[18px] border bg-white overflow-hidden transition-colors ${
                              isItemFail ? 'border-rose-200' : 'border-[#ececec]'
                            }`}
                          >
                            {/* Clean Editorial Header with Live Pass/Reject Pill */}
                            <div className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2.5 ${
                              isItemFail ? 'bg-rose-50/45 border-rose-100' : 'bg-[#fafafb]/80 border-[#f2f2f3]'
                            }`}>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-6 h-6 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold text-[11px] flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {item.itemCode && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#f2f2f3] text-[#17191c] font-mono text-[10px] font-bold border border-[#dcdfe4] shrink-0">
                                        {item.itemCode}
                                      </span>
                                    )}
                                    <h5 className="font-semibold text-[13px] text-[#17191c] truncate leading-tight">
                                      {item.materialName}
                                    </h5>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 mt-1">
                                    <span className="text-[11px] text-[#777b86]">
                                      Challan Qty: <strong className="font-mono text-[#17191c]">{item.challanQty} {item.unit}</strong>
                                    </span>
                                    {iqcEditAccess.allowed ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIqcGateEditFeedback(null);
                                          setEditingIqcItemIds(prev => ({
                                            ...prev,
                                            [item.id]: !prev[item.id]
                                          }));
                                        }}
                                        className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[10px] font-semibold cursor-pointer flex items-center gap-1 transition"
                                      >
                                        <Pencil className="w-2.5 h-2.5" />
                                        <span>{editingIqcItemIds[item.id] ? 'Close Editor' : `Edit Item / Qty / Unit (${iqcEditAccess.remainingCount}/${iqcEditAccess.maxCount})`}</span>
                                      </button>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full bg-[#f2f2f3] text-[#777b86] border border-[#dcdfe4] text-[10px] font-semibold">
                                        Gate Data Locked ({iqcEditAccess.usedCount}/{iqcEditAccess.maxCount} Used)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold font-mono shrink-0 border ${
                                sampleSize <= 0
                                  ? 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                                  : isItemFail
                                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                                  : hasMinorRejects
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              }`}>
                                {sampleSize <= 0
                                  ? 'Enter Sample'
                                  : `${passQty}/${sampleSize} OK • ${formatIqcPercent(checkPercent)} Chk • ${rejectPercent}%`}
                              </span>
                            </div>

                            {iqcEditAccess.allowed && editingIqcItemIds[item.id] && (
                              <div className="px-3.5 py-3 bg-[#faf7ed] border-b border-[#f4e5be] space-y-2.5">
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                  <div className="sm:col-span-4 space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521]">Material Name *</label>
                                    <input
                                      type="text"
                                      value={item.materialName}
                                      onChange={e => handleIqcItemMetaChange(item.id, { materialName: e.target.value })}
                                      className="w-full h-8 px-2.5 bg-white border border-[#f4e5be] rounded-[10px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                    />
                                  </div>
                                  <div className="sm:col-span-2 space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521]">Part Code</label>
                                    <input
                                      type="text"
                                      value={item.itemCode || ''}
                                      onChange={e => handleIqcItemMetaChange(item.id, { itemCode: e.target.value })}
                                      placeholder="Code"
                                      className="w-full h-8 px-2.5 bg-white border border-[#f4e5be] rounded-[10px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                    />
                                  </div>
                                  <div className="sm:col-span-2 space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521]">Challan Qty *</label>
                                    <input
                                      type="number"
                                      min={1}
                                      value={item.challanQty || ''}
                                      onChange={e => handleIqcItemMetaChange(item.id, { challanQty: Number(e.target.value) || 0 })}
                                      className="w-full h-8 px-2.5 bg-white border border-[#f4e5be] rounded-[10px] text-xs font-mono font-bold text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                    />
                                  </div>
                                  <div className="sm:col-span-2 space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521]">Unit (UOM) *</label>
                                    <PKDropdown
                                      compact
                                      value={item.unit || 'Pcs'}
                                      onChange={val => handleItemUnitChange(item.id, val)}
                                      options={PORTAL_UNIT_OPTIONS.map(u => ({ value: u, label: u }))}
                                      placeholder="Unit"
                                    />
                                  </div>
                                  <div className="sm:col-span-2 space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521]">Batch / Lot</label>
                                    <input
                                      type="text"
                                      value={item.batchNo || ''}
                                      onChange={e => handleIqcItemMetaChange(item.id, { batchNo: e.target.value })}
                                      placeholder="Lot #"
                                      className="w-full h-8 px-2.5 bg-white border border-[#f4e5be] rounded-[10px] text-xs font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                    />
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                                  <div className="sm:col-span-7 space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#8a6521]">Correction Reason (Audit Log) *</label>
                                    <input
                                      type="text"
                                      value={masterIqcForm.gateCorrectionReason}
                                      onChange={e => setMasterIqcForm(prev => ({ ...prev, gateCorrectionReason: e.target.value }))}
                                      placeholder="e.g. Gate typed Litres instead of Pcs / Challan Qty 499->500"
                                      className="w-full h-8 px-2.5 bg-white border border-[#f4e5be] rounded-[10px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                                    />
                                  </div>
                                  <div className="sm:col-span-5 flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={handleCancelIqcGateEdit}
                                      className="h-8 px-3 rounded-full border border-[#dcdfe4] bg-white hover:bg-[#f2f2f3] text-[#777b86] text-[11px] font-semibold cursor-pointer transition"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleSaveIqcGateCorrection}
                                      className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer transition"
                                    >
                                      Save &amp; Lock (1/1)
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Compact 3-Column Metric Row (No Redundant 4th Box) */}
                            <div className="p-3 sm:p-3.5 space-y-2.5">
                              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                                <div>
                                  <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">
                                    Received *
                                  </label>
                                  <div className={`h-9 px-2.5 rounded-[12px] bg-white border flex items-center gap-1 focus-within:border-[#c09748] ${
                                    item.shortageQty > 0 ? 'border-amber-400 focus-within:border-amber-500' : 'border-[#dcdfe4]'
                                  }`}>
                                    <input
                                      type="number"
                                      min={0}
                                      max={item.challanQty}
                                      value={item.actualQty}
                                      onChange={e => handleItemActualQtyChange(item.id, e.target.value === '' ? 0 : Number(e.target.value))}
                                      className={`w-full min-w-0 bg-transparent font-mono text-xs font-bold focus:outline-none ${
                                        item.shortageQty > 0 ? 'text-amber-800' : 'text-[#17191c]'
                                      }`}
                                      required
                                    />
                                    <span className="text-[10px] font-mono text-[#979799] shrink-0">/{item.challanQty}</span>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">
                                    Sample Qty <span className="text-[#c09748]">*</span>
                                  </label>
                                  <input
                                    type="number"
                                    min={item.actualQty > 0 ? 1 : 0}
                                    max={item.actualQty || 0}
                                    disabled={item.actualQty <= 0}
                                    value={sampleSize > 0 ? sampleSize : ''}
                                    placeholder={item.actualQty > 0 ? 'Type' : '0'}
                                    onChange={e => {
                                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                                      setIqcFormError(null);
                                      handleItemSamplingChange(item.id, val, rejectQty, item.defectDetail);
                                    }}
                                    className="w-full h-9 px-2.5 rounded-[12px] bg-white border border-[#dcdfe4] font-mono text-xs font-bold text-[#17191c] placeholder:font-sans placeholder:font-normal placeholder:text-gray-400 focus:border-[#c09748] focus:outline-none disabled:bg-[#f2f2f3] disabled:text-[#979799]"
                                    required={item.actualQty > 0}
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">
                                    Rejected
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={sampleSize}
                                    disabled={sampleSize <= 0}
                                    value={rejectQty > 0 ? rejectQty : ''}
                                    placeholder="0"
                                    onChange={e => {
                                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                                      handleItemSamplingChange(item.id, sampleSize, val, item.defectDetail);
                                    }}
                                    className={`w-full h-9 px-2.5 rounded-[12px] bg-white border font-mono text-xs font-bold focus:outline-none disabled:bg-[#f2f2f3] disabled:text-[#979799] ${
                                      rejectQty > 0 ? 'border-rose-300 bg-rose-50/40 text-rose-700 focus:border-rose-500' : 'border-[#dcdfe4] text-[#17191c] focus:border-[#c09748]'
                                    }`}
                                  />
                                </div>
                              </div>

                              {item.shortageQty > 0 && (
                                <div className="px-2.5 py-1.5 rounded-[10px] bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-center justify-between gap-2">
                                  <span>Shortage vs Challan ({item.challanQty}): <strong>-{item.shortageQty} {item.unit}</strong></span>
                                  <span className="text-[10px] font-mono uppercase">Alert Sent</span>
                                </div>
                              )}

                              <input
                                type="text"
                                value={item.defectDetail || ''}
                                onChange={e => handleItemSamplingChange(item.id, sampleSize, rejectQty, e.target.value)}
                                placeholder={rejectQty > 0 ? `${rejectQty} rejected pcs ka defect detail likhein...` : 'Optional remark / defect observation...'}
                                className={`w-full h-8.5 px-3 rounded-[11px] text-xs transition focus:outline-none ${
                                  rejectQty > 0
                                    ? 'bg-rose-50/35 border border-rose-200 text-rose-900 placeholder:text-rose-300 focus:border-rose-400'
                                    : 'bg-[#fafafb] border border-[#ececec] text-[#17191c] placeholder:text-[#979799] focus:bg-white focus:border-[#c09748]'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Conditional Discrepancy Note when shortage exists */}
                    {masterIqcForm.hasDiscrepancy && (
                      <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-[16px] flex items-start gap-3 animate-in fade-in duration-150">
                        <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div className="flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold text-rose-800 text-xs">
                              DISCREPANCY DETECTED ({masterIqcForm.shortageQty} {masterIqcForm.uom} Short)
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                              Production Alert Triggered
                            </span>
                          </div>
                          <input
                            type="text"
                            placeholder="Add discrepancy note for Production Manager & Vendor Debit Note..."
                            value={masterIqcForm.productionManagerNote}
                            onChange={e => setMasterIqcForm({ ...masterIqcForm, productionManagerNote: e.target.value })}
                            className="w-full h-9 px-3 rounded-[10px] bg-white border border-rose-200 text-xs text-rose-900 placeholder:text-rose-300 focus:outline-none focus:border-rose-400"
                          />
                        </div>
                      </div>
                    )}

                    {iqcGateEditFeedback && (
                      <div
                        className={`text-[11px] px-3 py-2 rounded-[12px] border ${
                          iqcGateEditFeedback.ok
                            ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        {iqcGateEditFeedback.msg}
                      </div>
                    )}

                    <InwardCorrectionHistoryPanel
                      originalSnapshot={selectedInwardForIqc?.originalSnapshot}
                      correctionHistory={selectedInwardForIqc?.correctionHistory}
                    />

                    {/* Gate Inward Diff Summary (auto-detected when QA corrects any Gate entry mistake) */}
                    {selectedInwardForIqc && (() => {
                      const detectedDiffs = buildInwardFieldDiffs(selectedInwardForIqc, {
                        partyName: masterIqcForm.vendorCustomer,
                        materialCategory: masterIqcForm.materialCategory,
                        challanNo: masterIqcForm.invoiceChallanNo,
                        challanDate: masterIqcForm.invoiceChallanDate,
                        receivingDate: masterIqcForm.receivingDate,
                        vehicleNo: masterIqcForm.vehicleNo,
                        transporter: masterIqcForm.transporter,
                        totalBoxes: masterIqcForm.totalBoxes,
                        items: masterIqcForm.verifiedItems.map(vi => ({
                          id: vi.id,
                          itemCode: vi.itemCode,
                          materialName: vi.materialName,
                          quantity: vi.challanQty,
                          unit: (vi.unit || 'Pcs') as InwardMaterialLineItem['unit'],
                          batchNo: vi.batchNo
                        }))
                      });
                      if (detectedDiffs.length === 0) return null;
                      return (
                        <div className="p-3.5 rounded-[16px] bg-[#faf3e0]/60 border border-[#f4e5be] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider">
                              Gate Inward Corrections Detected ({detectedDiffs.length}) — Auto-Syncs on Submit
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#f4e5be] text-[#8a6521]">
                              Saved with QA Name &amp; Time
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {detectedDiffs.map((d, i) => (
                              <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-white border border-[#f4e5be] text-[10.5px]">
                                <span className="text-[#777b86] font-semibold">{d.field}:</span>
                                <span className="line-through text-rose-700 font-mono">{d.from}</span>
                                <span className="text-[#979799]">&rarr;</span>
                                <span className="font-bold text-[#17191c] font-mono">{d.to}</span>
                              </span>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={masterIqcForm.gateCorrectionReason}
                            onChange={e => setMasterIqcForm(prev => ({ ...prev, gateCorrectionReason: e.target.value }))}
                            placeholder="Reason for Gate correction (e.g. Gate typed Litres instead of Pcs / Challan qty 499->500)..."
                            className="w-full h-8.5 px-3 bg-white border border-[#f4e5be] rounded-[10px] text-xs text-[#17191c] focus:outline-none focus:border-[#c09748]"
                          />
                        </div>
                      );
                    })()}

                    {/* Modern Final Disposition, Smart Progressive CAPA & Sign-Off Card */}
                    <div className="rounded-[18px] bg-white border border-[#ececec] divide-y divide-[#f2f2f3] overflow-hidden">
                      {/* 1. Final Lot Disposition + Remarks */}
                      <div className="p-3.5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="text-[10.5px] font-bold text-[#8a6521] uppercase tracking-wider font-mono block">
                              Final Lot Disposition
                            </span>
                            <span className="text-[11px] text-[#777b86]">
                              1% ya zyada rejection par status automatic Rejected set hota hai
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#f2f2f3] border border-[#dcdfe4] sm:w-[270px] shrink-0">
                            {([
                              { val: 'Accepted' as const, label: 'Accepted', active: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' },
                              { val: 'Hold' as const, label: 'Hold', active: 'bg-amber-100 text-amber-900 border-amber-300' },
                              { val: 'Rejected' as const, label: 'Rejected', active: 'bg-rose-100 text-rose-900 border-rose-300' }
                            ]).map(opt => {
                              const active = masterIqcForm.status === opt.val;
                              return (
                                <button
                                  key={opt.val}
                                  type="button"
                                  onClick={() => setMasterIqcForm({ ...masterIqcForm, status: opt.val })}
                                  className={`py-1 rounded-full text-[11px] font-bold transition cursor-pointer border ${
                                    active
                                      ? `${opt.active} shadow-2xs`
                                      : 'border-transparent text-[#777b86] hover:text-[#17191c]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <input
                          type="text"
                          value={masterIqcForm.remarks}
                          onChange={e => setMasterIqcForm({ ...masterIqcForm, remarks: e.target.value })}
                          className="w-full h-9 px-3 rounded-[12px] border border-[#ececec] bg-[#fafafb] text-xs text-[#17191c] placeholder:text-[#979799] focus:bg-white focus:border-[#c09748] focus:outline-none transition"
                          placeholder={remarkPlaceholder}
                        />
                      </div>

                      {/* 2. Progressive CAPA (Auto-open on Hold/Reject, clean toggle when Accepted) */}
                      <div className={`p-3.5 transition-colors ${needsCapa ? 'bg-rose-50/25' : 'bg-[#fafafb]/60'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider font-mono truncate">
                              CAPA — Root Cause &amp; Action
                            </span>
                            {needsCapa ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                                Active ({masterIqcForm.status})
                              </span>
                            ) : (
                              <span className="text-[10.5px] text-[#777b86] shrink-0">(Optional)</span>
                            )}
                          </div>

                          {!needsCapa && (
                            <button
                              type="button"
                              onClick={() => setShowCapaFields(prev => !prev)}
                              className="px-2.5 py-1 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-[10.5px] font-semibold cursor-pointer transition shrink-0 active:scale-95"
                            >
                              {capaOpen ? 'Hide' : '+ Add CAPA'}
                            </button>
                          )}
                        </div>

                        {capaOpen && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
                            <div>
                              <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">Root Cause</label>
                              <input
                                type="text"
                                value={masterIqcForm.rootCause}
                                onChange={e => setMasterIqcForm({ ...masterIqcForm, rootCause: e.target.value })}
                                className="w-full h-8.5 px-2.5 rounded-[10px] border border-[#dcdfe4] text-xs bg-white focus:border-[#c09748] focus:outline-none"
                                placeholder="e.g. Vendor molding flash"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">Corrective Action</label>
                              <input
                                type="text"
                                value={masterIqcForm.correctiveAction}
                                onChange={e => setMasterIqcForm({ ...masterIqcForm, correctiveAction: e.target.value })}
                                className="w-full h-8.5 px-2.5 rounded-[10px] border border-[#dcdfe4] text-xs bg-white focus:border-[#c09748] focus:outline-none"
                                placeholder="e.g. 100% sorting / RTV"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-[#777b86] font-semibold mb-1">Preventive Action</label>
                              <input
                                type="text"
                                value={masterIqcForm.preventiveAction}
                                onChange={e => setMasterIqcForm({ ...masterIqcForm, preventiveAction: e.target.value })}
                                className="w-full h-8.5 px-2.5 rounded-[10px] border border-[#dcdfe4] text-xs bg-white focus:border-[#c09748] focus:outline-none"
                                placeholder="e.g. Pre-dispatch QC check"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 3. Compact Dual Sign-Off Bar */}
                      <div className="px-3.5 py-2.5 bg-[#fafafb] grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-4 text-[11px]">
                        <div className="flex items-center justify-between sm:justify-start gap-1.5">
                          <span className="text-[#777b86]">Prepared By:</span>
                          <strong className="text-[#17191c] truncate">{masterIqcForm.preparedBy}</strong>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-1.5">
                          <span className="text-[#777b86]">Verified By:</span>
                          <strong className="text-[#17191c] truncate">{masterIqcForm.verifiedBy}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                  );
                })()}
                {/* Inline Bottom Action Row (Visible once scrolled to end of section) */}
                <div className="pt-3 border-t border-[#ececec] flex items-center justify-between gap-2.5">
                  {iqcModalStep === 1 ? (
                    <>
                      <button
                        key="iqc-cancel-btn"
                        type="button"
                        onClick={() => setShowMasterIqcModal(false)}
                        className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition active:scale-95"
                      >
                        Cancel
                      </button>
                      <button
                        key="iqc-next-btn"
                        type="button"
                        disabled={isAnyDefectUploading}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIqcFormError(null);
                          setIqcModalStep(2);
                          iqcScrollBodyRef.current?.scrollTo({ top: 0 });
                        }}
                        className="px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] disabled:opacity-50 text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                      >
                        <span>{isAnyDefectUploading ? 'Uploading Photo...' : 'Next: Sampling'}</span>
                        <ChevronRight className="w-4 h-4 text-[#c09748]" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        key="iqc-back-btn"
                        type="button"
                        onClick={() => {
                          setIqcModalStep(1);
                          iqcScrollBodyRef.current?.scrollTo({ top: 0 });
                        }}
                        className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-white text-xs font-semibold text-[#777b86] hover:text-[#17191c] cursor-pointer transition flex items-center gap-1.5 active:scale-95"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back</span>
                      </button>
                      <button
                        key="iqc-submit-btn"
                        type="submit"
                        className="px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                      >
                        <Check className="w-4 h-4 text-[#c09748]" />
                        <span>Submit IQC Report</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 8: UNIVERSAL PK-OS MASTER IQC REPORT */}
      {selectedIqcReportForView && (() => {
        const rep = selectedIqcReportForView;
        const statusTone =
          rep.status === 'Accepted' || rep.status === 'Passed'
            ? ('gold' as const)
            : rep.status === 'Hold' || rep.status === 'Part Accepted'
              ? ('amber' as const)
              : ('rose' as const);

        const actualQty = Number(rep.actualReceived || rep.totalQty || 0);
        const invQty = Number(rep.invQuantity || rep.totalQty || 0);
        const unit = rep.uom || rep.unit || 'Pcs';
        const rejPct = rep.rejectionPercent || 0;
        const linkedInward = materialInwardLogs.find(
          inw =>
            (rep.inwardSrNo && inw.srNo === rep.inwardSrNo) ||
            (inw.partyName === rep.vendorCustomer && inw.challanNo === (rep.invoiceChallanNo || rep.challanNo))
        );
        const samplingSummary = computeIqcSamplingSummary(
          rep.items && rep.items.length > 0 ? rep.items : undefined,
          {
            partDescription: rep.partDescription,
            partComponent: rep.partComponent,
            partCode: rep.partCode || linkedInward?.items?.[0]?.itemCode || '',
            invQuantity: invQty,
            totalQty: rep.totalQty,
            actualReceived: actualQty,
            shortageQty: rep.shortageQty,
            uom: unit,
            unit,
            sampleSize: rep.sampleSize,
            sampledQty: rep.sampledQty,
            passQty: rep.passQty,
            rejectQty: rep.rejectQty,
            rejectionDetail: rep.rejectionDetail
          }
        );

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedIqcReportForView(null)}
            title="Incoming Quality Inspection Report"
            refNo={rep.reportNo}
            statusBadge={{ label: rep.status, tone: statusTone }}
            badges={[
              { label: 'PK-QA-IQC-001 (Rev 00)', tone: 'neutral' },
              { label: `${rep.plant} Unit`, tone: 'neutral' },
              ...(rep.correctionHistory && rep.correctionHistory.length > 0
                ? [
                    {
                      label: `Gate Data Corrected (${rep.correctionHistory[rep.correctionHistory.length - 1].correctedBy})`,
                      tone: 'gold' as const
                    }
                  ]
                : [])
            ]}
            heroSlots={[
              {
                label: 'Inspection Date',
                value: rep.generatedTimestamp || `${formatDateDDMMYYYY(rep.inspectionDate || rep.date)} • ${rep.inspectionTime || '08:30 AM'}`,
                mono: true
              },
              {
                label: 'Intake Quantity',
                value: `${actualQty.toLocaleString('en-IN')} / ${invQty.toLocaleString('en-IN')} ${unit}`,
                mono: true,
                tone: (rep.shortageQty || 0) > 0 ? 'rose' : 'gold'
              },
              {
                label: 'Sample Inspected',
                value: `${samplingSummary.totalSampledQty.toLocaleString('en-IN')} / ${samplingSummary.totalInwardQty.toLocaleString('en-IN')} ${unit} (${formatIqcPercent(samplingSummary.overallSamplingPct)})`,
                mono: true,
                tone: 'gold'
              },
              {
                label: 'AQL Rejection Rate',
                value: `${rejPct}%`,
                mono: true,
                tone: rejPct >= 1.0 ? 'rose' : 'gold'
              }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: rep.materialCategory === 'Internal Company' ? 'Vendor Name' : 'Customer Name', value: rep.vendorCustomer || rep.supplierCustomer || '-' },
              { label: 'Challan No.', value: rep.invoiceChallanNo || rep.challanNo || 'N/A', mono: true },
              { label: 'Receiving Date', value: rep.receivingDate ? formatDateDDMMYYYY(rep.receivingDate) : formatDateDDMMYYYY(rep.date), mono: true },
              { label: rep.materialCategory === 'Internal Company' ? 'Vendor Batch / Lot' : 'Customer Batch / Lot', value: rep.batchNo || 'N/A', mono: true, gold: Boolean(rep.batchNo) },
              { label: 'Box Condition', value: rep.boxCondition || 'Intact & Clean', tone: rep.boxCondition === 'Intact & Clean' ? 'gold' : 'amber' },
              { label: 'Sampling Coverage', value: `${samplingSummary.totalSampledQty.toLocaleString('en-IN')} / ${samplingSummary.totalInwardQty.toLocaleString('en-IN')} ${unit} (${formatIqcPercent(samplingSummary.overallSamplingPct)}) • ${samplingSummary.totalPassQty} Pass`, mono: true, tone: 'gold' },
              { label: 'Adhesion & Colorimetry', value: `ΔE ${rep.deltaEValue || 0.42} • ASTM 5B Pass`, mono: true, tone: 'gold' },
              { label: 'Shortage / Rejects', value: (rep.shortageQty || 0) > 0 ? `-${rep.shortageQty} Short • ${rep.rejectQty || 0} Rej` : `0 Short • ${rep.rejectQty || 0} Rej`, mono: true, tone: (rep.shortageQty || 0) > 0 || (rep.rejectQty || 0) > 0 ? 'rose' : 'gold' }
            ]}
            remarks={rep.remarks || (rep.status === 'Accepted' ? 'Consignment approved for Pre-treatment and Basecoat production line.' : 'Consignment placed on Quality Hold.')}
            remarksLabel="Final Quality Disposition"
            signoffs={[
              {
                label: 'Prepared By',
                value: resolveSignerName(rep.preparedBy, rep.inspector || currentUser.name),
                sublabel: rep.generatedTimestamp || formatDateDDMMYYYY(rep.inspectionDate || rep.date),
                badge: 'Inspector Sign-off',
                badgeTone: 'gold'
              },
              {
                label: 'Verified & Approved By',
                value: resolveSignerName(rep.verifiedBy, resolveSignerName(rep.preparedBy, currentUser.name)),
                sublabel: 'Quality Clearance',
                badge: 'Digital Authorization',
                badgeTone: 'gold'
              }
            ]}
            actions={[
              {
                label: 'Email Report',
                icon: <Mail className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => setEmailModalPayload(composeIqcEmailDraft(rep))
              },
              {
                label: 'Download PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => downloadStandardIQCPdf(rep)
              },
              {
                label: 'Print',
                icon: <Printer className="w-3.5 h-3.5" />,
                variant: 'secondary',
                onClick: () => window.print()
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete IQC',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'IQC',
                          key: rep.reportNo,
                          entityLabel: 'IQC Inspection Report',
                          title: `Delete IQC Report ${rep.reportNo}`,
                          cascadeItems: [
                            'Linked GRNs & Stock Batches',
                            'Priorities & Job Cards',
                            'FPA, IPQC, OQC, PDI & Packing',
                            'Resets Gate Inward to Pending IQC'
                          ],
                          onAfterDelete: () => setSelectedIqcReportForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            <div className="space-y-3">
              {(() => {
                const reportItems =
                  rep.items && rep.items.length > 0
                    ? rep.items.map((it, idx) => ({
                        id: it.id || String(idx + 1),
                        itemCode: it.itemCode || linkedInward?.items?.[idx]?.itemCode || '',
                        materialName: it.materialName,
                        challanQty: it.challanQty,
                        actualQty: it.actualQty,
                        unit: it.unit || unit,
                        condition: it.condition,
                        isReceived: it.isReceived,
                        shortageQty: it.shortageQty
                      }))
                    : [
                        {
                          id: '1',
                          itemCode: rep.partCode || linkedInward?.items?.[0]?.itemCode || '',
                          materialName: rep.partDescription || rep.partComponent || 'Inward Material',
                          challanQty: invQty,
                          actualQty: actualQty,
                          unit,
                          isReceived: true,
                          shortageQty: rep.shortageQty || 0
                        }
                      ];
                return (
                  <>
                    {renderIqcAspectsBreakdown(rep.aspects)}
                    {renderIqcMaterialLineItemsTable(reportItems, { showVerification: true })}
                    {renderIqcSamplingBreakdownTable(rep, linkedInward)}
                    <InwardCorrectionHistoryPanel
                      originalSnapshot={linkedInward?.originalSnapshot}
                      correctionHistory={rep.correctionHistory || linkedInward?.correctionHistory}
                    />
                  </>
                );
              })()}

              <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-[#777b86] uppercase block">Rejection Detail</span>
                  <div className="text-[#17191c] font-medium mt-0.5">{rep.rejectionDetail || 'Nil (Zero Rejections)'}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#777b86] uppercase block">Root Cause</span>
                  <div className="text-[#17191c] font-medium mt-0.5">{rep.rootCause || 'N/A'}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#777b86] uppercase block">CAPA Summary</span>
                  <div className="text-[#17191c] font-medium mt-0.5">{rep.correctiveAction || 'N/A'} | {rep.preventiveAction || 'N/A'}</div>
                </div>
              </div>

              <DefectEvidenceGallery
                title="Failed Aspect Defect Proof Photos"
                items={(rep.aspects || [])
                  .filter(a => Boolean(a.defectPhotoUrl))
                  .map(a => ({
                    key: String(a.srNo),
                    label: `#${a.srNo} ${a.aspect}`,
                    statusLabel: a.result,
                    reason: a.observation,
                    photoUrl: a.defectPhotoUrl || ''
                  }))}
              />

              {rep.productionManagerNote && (
                <div className="p-3 rounded-[14px] bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-semibold">Production Manager Discrepancy Note</strong>
                    {rep.productionManagerNote}
                  </div>
                </div>
              )}
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* MODAL: PENDING INWARD SHIPMENT DETAILS */}
      {selectedPendingInwardForView && (() => {
        const inw = selectedPendingInwardForView;
        const unit = inw.unit || inw.items?.[0]?.unit || 'Pcs';
        const rawItems =
          inw.items && inw.items.length > 0
            ? inw.items
            : [{ id: '1', itemCode: '', materialName: inw.descriptionOfMaterial || 'Inward Material', quantity: inw.totalQuantity || inw.quantity || 1, unit }];
        const breakdown = formatUnitBreakdown(rawItems.map(it => ({ quantity: Number(it.quantity || 0), unit: it.unit || unit })));
        const cols: RecordDetailTableColumn[] = [
          { key: 'sr', label: 'SR NO.', align: 'center', widthClass: 'w-14', mono: true, emphasis: 'muted' },
          { key: 'code', label: 'ITEM / PART CODE', align: 'left', widthClass: 'w-32', mono: true },
          { key: 'desc', label: 'MATERIAL DESCRIPTION', align: 'left' },
          { key: 'qty', label: 'QUANTITY', align: 'center', widthClass: 'w-28', mono: true, emphasis: 'gold' },
          { key: 'unit', label: 'UNIT', align: 'center', widthClass: 'w-20', emphasis: 'muted' }
        ];
        const rows: RecordDetailTableRow[] = rawItems.map((it, idx) => ({
          id: it.id || String(idx + 1),
          cells: {
            sr: idx + 1,
            code: (it.itemCode || '').trim() || '-',
            desc: it.materialName || 'Inward Material',
            qty: Number(it.quantity || 0).toLocaleString('en-IN'),
            unit: it.unit || unit
          },
          mobileTitle: it.materialName || 'Inward Material',
          mobileSubcode: (it.itemCode || '').trim() || inw.materialCategory || 'Substrate',
          mobileQty: `${Number(it.quantity || 0).toLocaleString('en-IN')} ${it.unit || unit}`
        }));
        const footerSummaryRows: RecordDetailFooterRow[] = breakdown.isSingleUnit
          ? [{ label: 'Total Quantity Received', qty: breakdown.totalQty.toLocaleString('en-IN'), unit: breakdown.primaryUnit, highlighted: true }]
          : [
              ...breakdown.multiItemUnitTotals.map(u => ({
                label: `Sub-Total (${u.unit} • ${u.itemCount} items)`,
                qty: u.quantity.toLocaleString('en-IN'),
                unit: u.unit
              })),
              {
                label: `Consolidated Total (${rawItems.length} Line Items)`,
                qty: `${rawItems.length} Items`,
                unit: 'Various',
                highlighted: true
              }
            ];

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPendingInwardForView(null)}
            title="Pending Gate Inward (IQC Queue)"
            refNo={inw.srNo}
            statusBadge={{ label: 'Awaiting IQC', tone: 'amber' }}
            badges={[
              { label: `${inw.plant} Unit`, tone: 'neutral' },
              { label: formatMaterialOwnership(inw.materialCategory), tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Arrival Date', value: inw.receivingDate || inw.date ? formatDateDDMMYYYY(inw.receivingDate || inw.date) : '-', mono: true },
              { label: 'Challan No.', value: inw.challanNo || '-', mono: true, tone: 'gold' },
              { label: 'Vehicle No.', value: inw.vehicleNo || '-', mono: true },
              { label: 'Challan Qty', value: breakdown.displayTotal, mono: true, tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: inw.materialCategory === 'Internal Company' ? 'Vendor Name' : 'Customer Name', value: inw.partyName },
              { label: 'Monthly Lot', value: inw.monthlyLotNo ? `${inw.monthlyLotNo} Lot` : '-', mono: true, tone: inw.monthlyLotNo ? 'gold' : 'default' },
              { label: 'Transporter', value: inw.transporter || 'Direct' },
              {
                label: 'Total Boxes',
                value: inw.totalBoxes
                  ? (/box|carton|pkt|bag/i.test(inw.totalBoxes) ? inw.totalBoxes : `${inw.totalBoxes} Boxes`)
                  : `${rawItems.length} Item(s)`,
                mono: true
              },
              { label: 'Gate Entry Time', value: inw.inTime || '-', mono: true },
              { label: 'Ownership', value: formatMaterialOwnership(inw.materialCategory), tone: inw.materialCategory === 'Party Material' ? 'gold' : 'default' }
            ]}
            tableTitle={`Material Line Items (${rawItems.length} ${rawItems.length === 1 ? 'Item' : 'Items'})`}
            columns={cols}
            rows={rows}
            footerSummaryRows={footerSummaryRows}
            actions={[
              {
                label: 'Inspect Substrate',
                icon: <ShieldCheck className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedPendingInwardForView(null);
                  openMasterIqcForInward(inw);
                }
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete Inward',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'INWARD',
                          key: inw.srNo,
                          entityLabel: 'Gate Inward Entry',
                          title: `Delete Gate Inward ${inw.srNo}`,
                          cascadeItems: ['Linked IQC Reports', 'GRNs & Stock Batches', 'Priorities, Job Cards & Downstream Steps'],
                          onAfterDelete: () => setSelectedPendingInwardForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            <InwardCorrectionHistoryPanel
              originalSnapshot={inw.originalSnapshot}
              correctionHistory={inw.correctionHistory}
            />
          </RecordDetailsModal>
        );
      })()}

      {/* MODAL: PENDING FPA JOB DETAILS */}
      {selectedFpaJobForView && (() => {
        const job = selectedFpaJobForView;
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedFpaJobForView(null)}
            title="First Part Approval Queue (FPA)"
            refNo={job.jobCardNo}
            statusBadge={{ label: 'Golden Sample Due', tone: 'amber' }}
            badges={[
              { label: `${job.plant} Unit`, tone: 'neutral' },
              { label: job.boothNo || 'Booth #1', tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Customer', value: job.customer },
              { label: 'Work Order', value: job.woNo || '-', mono: true },
              { label: 'Lot Quantity', value: `${Number(job.targetQty || 0).toLocaleString('en-IN')} Pcs`, mono: true, tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Part Description', value: job.partDescription || job.partCode || '-' },
              { label: 'Paint Shade', value: job.color || '-' },
              { label: 'Assigned Painter', value: formatPainterName(job.assignedPainterName || job.painterName, 'Lead Painter') }
            ]}
            actions={[
              {
                label: 'Inspect First Piece',
                icon: <Sparkles className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedFpaJobForView(null);
                  setSelectedJcForFpa(job);
                  setShowFpaModal(true);
                }
              },
              ...(currentUser.role === 'SUPER_ADMIN' && job.jobCardNo
                ? [
                    {
                      label: 'Delete Job Card',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'JOB_CARD',
                          key: job.jobCardNo,
                          entityLabel: 'Master Job Card',
                          title: `Delete Job Card ${job.jobCardNo}`,
                          cascadeItems: ['Master Job Card', 'Painter Assignments, MRNs, FPA, IPQC, OQC, PDI & Billing'],
                          onAfterDelete: () => setSelectedFpaJobForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {/* MODAL: VIEW COMPLETED IPQC TIME BATCHES FOR SELECTED JOB CARD */}
      {selectedJcForCompletedIpqcModal && (() => {
        const grp = selectedJcForCompletedIpqcModal;
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedJcForCompletedIpqcModal(null)}
            title="IPQC Time-Slot Audit Logs"
            refNo={grp.jobCardNo}
            statusBadge={{ label: `${grp.reports.length} Recorded`, tone: 'gold' }}
            badges={[
              { label: 'PK-QA-IPQ-001', tone: 'neutral' },
              ...(grp.woNo ? [{ label: `WO: ${grp.woNo}`, tone: 'neutral' as const }] : [])
            ]}
            heroSlots={[
              { label: 'Customer', value: grp.customer },
              { label: 'Part & Code', value: grp.partDescription || grp.partCode || '-' },
              { label: 'Paint Shade', value: grp.color || 'Standard' },
              { label: 'Total Audits', value: `${grp.reports.length} Slot${grp.reports.length === 1 ? '' : 's'}`, mono: true, tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Spray Booth', value: grp.booth || 'Booth #1' },
              { label: 'Assigned Painter', value: grp.painter || 'Floor Painter' },
              { label: 'Latest Audit Date', value: grp.latestDate ? formatDateDDMMYYYY(grp.latestDate) : 'Today', mono: true }
            ]}
          >
            <div className="space-y-2.5">
              <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                Select Time Batch Slot ({grp.reports.length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {grp.reports.map(rep => {
                  const isPass = (rep.result || 'Pass') === 'Pass';
                  return (
                    <div
                      key={rep.reportNo}
                      className="p-3.5 rounded-[16px] bg-white border border-[#ececec] hover:border-[#c09748] shadow-2xs transition space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-xs text-[#8a6521] truncate">
                            {rep.checkTime || 'Active Slot'}
                          </div>
                          <div className="text-[10.5px] text-[#777b86]">
                            {rep.shift || 'Shift A'} • {rep.date ? formatDateDDMMYYYY(rep.date) : 'Today'}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                          isPass ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}>
                          {rep.result || 'Pass'}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                        <div className="bg-[#fafafb] p-1.5 rounded-[8px] border border-[#ececec]">
                          <span className="text-[#777b86] block text-[9px]">Bubble</span>
                          <strong className="text-[#8a6521]">{rep.bubble || 'OK'}</strong>
                        </div>
                        <div className="bg-[#fafafb] p-1.5 rounded-[8px] border border-[#ececec]">
                          <span className="text-[#777b86] block text-[9px]">Dust</span>
                          <strong className="text-[#8a6521]">{rep.dustSpot || 'OK'}</strong>
                        </div>
                        <div className="bg-[#fafafb] p-1.5 rounded-[8px] border border-[#ececec]">
                          <span className="text-[#777b86] block text-[9px]">&Delta;E</span>
                          <strong className="font-mono text-[#17191c]">
                            {rep.requiresDeltaE !== false && rep.deltaE !== undefined ? rep.deltaE : 'N/A'}
                          </strong>
                        </div>
                        <div className="bg-[#fafafb] p-1.5 rounded-[8px] border border-[#ececec]">
                          <span className="text-[#777b86] block text-[9px]">Adhesion</span>
                          <strong className="text-[#8a6521]">{rep.adhesionTest || 'Pass'}</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1.5 border-t border-[#f2f2f3]">
                        <span className="text-[10px] font-mono text-[#777b86] truncate max-w-[140px]">
                          {rep.reportNo}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedReportToView(rep)}
                            className="h-7 px-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadStandardIPQCPdf(rep, {
                                jobCards,
                                painterAssignments,
                                materialRequisitions,
                                assignmentMaterialLogs,
                                stockBatches,
                                materialInwardLogs,
                                paintMixing,
                                activePlant
                              })
                            }
                            className="h-7 w-7 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] flex items-center justify-center cursor-pointer transition"
                            title="Download IPQC PDF"
                          >
                            <Download className="w-3 h-3 text-[#c09748]" />
                          </button>
                          {currentUser.role === 'SUPER_ADMIN' && rep.reportNo && (
                            <button
                              type="button"
                              onClick={() =>
                                openSuperAdminDeleteConfirm({
                                  entityType: 'IPQC',
                                  key: rep.reportNo,
                                  entityLabel: 'IPQC Report',
                                  title: `Delete IPQC Report ${rep.reportNo}`,
                                  cascadeItems: ['IPQC Report', 'Downstream OQC / PDI & Packing Slips on Job Card'],
                                  onAfterDelete: () =>
                                    setSelectedJcForCompletedIpqcModal(prev =>
                                      prev ? { ...prev, reports: prev.reports.filter(r => r.reportNo !== rep.reportNo) } : null
                                    )
                                })
                              }
                              className="h-7 w-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center cursor-pointer transition"
                              title="Super Admin Delete IPQC Slot Report"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* MODAL: VIEW DETAILED TIME BATCH IPQC REPORT */}
      {selectedReportToView && (() => {
        const rep = selectedReportToView;
        const isPass = (rep.result || 'Pass') === 'Pass';
        const hasIpqcDelta = rep.requiresDeltaE !== false && rep.deltaE !== undefined;
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedReportToView(null)}
            title="In-Process Inspection Report (IPQC)"
            refNo={rep.reportNo}
            statusBadge={{ label: rep.result || 'Pass', tone: isPass ? 'gold' : 'rose' }}
            badges={[
              { label: 'PK-QA-IPQ-001 • Gate 2', tone: 'neutral' },
              { label: rep.shift || 'Shift A', tone: 'neutral' },
              { label: rep.submissionMode === 'PHOTO_UPLOAD' ? 'Photo Upload Mode' : 'Software Mode', tone: 'gold' }
            ]}
            heroSlots={[
              { label: 'Time Batch', value: rep.checkTime || 'Active Slot', mono: true },
              { label: 'Audit Date', value: rep.date ? formatDateDDMMYYYY(rep.date) : 'Today', mono: true },
              { label: 'Color Shift ΔE', value: hasIpqcDelta ? String(rep.deltaE) : 'N/A (Visual)', mono: true, tone: hasIpqcDelta ? 'gold' : undefined },
              { label: 'Adhesion 5B', value: rep.adhesionTest || 'Pass', tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Job Card / WO', value: `${rep.jobCardNo || '-'} (${rep.woNo || rep.workOrderNo || '-'})`, mono: true },
              { label: 'Customer & Part', value: `${rep.customer || '-'} • ${rep.partDescription || rep.partCode}` },
              { label: 'Booth & Painter', value: `${rep.booth || 'Booth #1'} • ${rep.painter || 'Lead Painter'}` }
            ]}
            signoffs={[
              { label: 'QA Inspector', value: rep.inspector || 'Shift QA Inspector', badge: 'Logged', badgeTone: 'gold' }
            ]}
            actions={[
              {
                label: 'Download Batch PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () =>
                  downloadStandardIPQCPdf(rep, {
                    jobCards,
                    painterAssignments,
                    materialRequisitions,
                    assignmentMaterialLogs,
                    stockBatches,
                    materialInwardLogs,
                    paintMixing,
                    activePlant
                  })
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete IPQC',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'IPQC',
                          key: rep.reportNo,
                          entityLabel: 'IPQC Report',
                          title: `Delete IPQC Report ${rep.reportNo}`,
                          cascadeItems: ['IPQC Report', 'Downstream OQC / PDI & Packing Slips on Job Card'],
                          onAfterDelete: () => setSelectedReportToView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            <div className="space-y-3">
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                  Parameters Inspected ({rep.checkTime || 'Slot'})
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    { label: 'Bubble / Solvent Pop', val: rep.bubble || 'Pass' },
                    { label: 'Dust Spot / Nibs', val: rep.dustSpot || 'Pass' },
                    { label: 'Over Paint / Sagging', val: rep.overPaint || 'Pass' },
                    { label: 'Paint Missing / Dry', val: rep.paintMissing || 'Pass' },
                    { label: 'ASTM 5B Cross-Cut', val: rep.adhesionTest || 'Pass' },
                    { label: 'Finishing & Texture', val: rep.overallFinishing || 'Pass' }
                  ].map((item, idx) => (
                    <div key={idx} className="p-2.5 rounded-[12px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#777b86] leading-tight">{item.label}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shrink-0">
                        {item.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {hasIpqcDelta && (
              <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">CIELAB Readings</span>
                  <span className="text-[10px] font-mono text-[#777b86]">Spec: ΔE &le; 0.70</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { lbl: 'L*', val: rep.L ?? '-' },
                    { lbl: 'a*', val: rep.a ?? '-' },
                    { lbl: 'b*', val: rep.b ?? '-' },
                    { lbl: 'ΔE', val: rep.deltaE ?? '-', gold: true }
                  ].map((c, idx) => (
                    <div key={idx} className="p-2 rounded-[10px] bg-white border border-[#ececec]">
                      <span className="text-[10px] text-[#777b86] block">{c.lbl}</span>
                      <strong className={`font-mono text-xs ${c.gold ? 'text-[#8a6521]' : 'text-[#17191c]'}`}>{c.val}</strong>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {rep.ipqcPhotoUrl && (
                <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2 text-xs">
                  <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider block">
                    Manual IPQC Sheet &amp; Piece Photo Proof
                  </span>
                  <img
                    src={rep.ipqcPhotoUrl}
                    alt="Uploaded IPQC Proof"
                    className="w-full max-h-64 object-contain rounded-[12px] border border-[#ececec] bg-white"
                  />
                </div>
              )}

              {rep.defectPhotos && (
                <DefectEvidenceGallery
                  title="IPQC Defect Proof Photos"
                  items={defectPhotoMapToItems(rep.defectPhotos, {
                    statusLabel: 'NOT OK',
                    labelMap: {
                      bubble: 'Bubble / Solvent Pop',
                      dustSpot: 'Dust Spot / Nibs',
                      overPaint: 'Over Paint / Sagging',
                      paintMissing: 'Paint Missing / Dry',
                      overallFinishing: 'Finishing & Texture',
                      adhesionTest: 'ASTM 5B Cross-Cut'
                    }
                  })}
                />
              )}
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* MODAL: VIEW DETAILED FPA REPORT */}
      {selectedFpaToView && (() => {
        const fpa = selectedFpaToView;
        const isApproved = fpa.overallResult === 'Approved';
        const hasFpaDelta = fpa.requiresDeltaE !== false && fpa.deltaE !== undefined;
        const tol = (fpa.deltaToleranceLimit !== undefined ? fpa.deltaToleranceLimit : 0.70).toFixed(2);
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedFpaToView(null)}
            title="First Piece Approval (FPA Golden Gate)"
            refNo={fpa.reportNo}
            statusBadge={{ label: fpa.overallResult, tone: isApproved ? 'gold' : 'rose' }}
            badges={[
              { label: 'PK-QA-FPA-001 • Gate 1', tone: 'neutral' },
              { label: `WO: ${fpa.woNo}`, tone: 'neutral' },
              { label: fpa.submissionMode === 'PHOTO_UPLOAD' ? 'Manual Sheet Photo Mode' : 'Software Form Mode', tone: 'gold' }
            ]}
            heroSlots={[
              { label: 'Job Card No.', value: fpa.jobCardNo || '-', mono: true },
              { label: 'Colorimetry ΔE', value: hasFpaDelta ? `${fpa.deltaE} (≤ ${tol})` : 'N/A (Visual Only)', mono: true, tone: hasFpaDelta ? (isApproved ? 'gold' : 'rose') : undefined },
              { label: 'Cross-Cut 5B', value: `${fpa.adhesionPercent}% (${fpa.crossCutTest || 'Pass'})`, mono: true, tone: 'gold' },
              {
                label: fpa.submissionMode !== 'PHOTO_UPLOAD' && fpa.glossGU !== undefined ? 'Viscosity & Gloss' : fpa.glossGU !== undefined ? 'Gloss (60° GU)' : 'Viscosity (Ford 4)',
                value:
                  fpa.submissionMode === 'PHOTO_UPLOAD'
                    ? fpa.glossGU !== undefined
                      ? `${fpa.glossGU} GU`
                      : 'N/A'
                    : `${fpa.viscositySec || 0}s${fpa.glossGU !== undefined ? ` • ${fpa.glossGU} GU` : ''}`,
                mono: true
              }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: fpa.customer },
              {
                label: 'Part Code & Shade',
                value: `${fpa.partCode} • ${fpa.color && !/multi-colour|painter-wise/i.test(fpa.color) ? fpa.color : 'N/A'}`
              },
              { label: 'Booth & Painter', value: `${fpa.booth || 'N/A'} • ${fpa.painter || 'N/A'}` }
            ]}
            remarks={fpa.remarks || 'Visual and adhesion parameters 100% compliant. Cleared for line setup.'}
            remarksLabel="QC Engineer Observations"
            signoffs={[
              { label: 'QC Engineer', value: fpa.qcEngineer || 'QC Engineer', badge: 'Manager QA Approved', badgeTone: 'gold' }
            ]}
            actions={[
              {
                label: 'Download FPA PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () =>
                  downloadStandardFPAPdf(fpa, {
                    jobCards,
                    painterAssignments,
                    materialRequisitions,
                    assignmentMaterialLogs,
                    stockBatches,
                    materialInwardLogs,
                    paintMixing,
                    activePlant
                  })
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete FPA',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'FPA',
                          key: fpa.reportNo,
                          entityLabel: 'FPA Golden Gate',
                          title: `Delete FPA ${fpa.reportNo}`,
                          cascadeItems: ['FPA Record', 'Downstream IPQC, OQC, PDI & Packing Slips'],
                          onAfterDelete: () => setSelectedFpaToView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            <div className="space-y-3">
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                  5-Sample Golden Visual Gate
                </span>
                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  {[
                    { lbl: 'S1', val: fpa.sample1 },
                    { lbl: 'S2', val: fpa.sample2 },
                    { lbl: 'S3', val: fpa.sample3 },
                    { lbl: 'S4', val: fpa.sample4 },
                    { lbl: 'S5', val: fpa.sample5 }
                  ].map((s, idx) => {
                    const pass = (s.val || 'Pass') === 'Pass';
                    return (
                      <div key={idx} className="p-2 rounded-[12px] bg-[#fafafb] border border-[#ececec]">
                        <span className="text-[10px] text-[#777b86] block">{s.lbl}</span>
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          pass ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]' : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}>
                          {s.val || 'Pass'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {hasFpaDelta && (
              <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">CIELAB Spectrophotometer</span>
                  <span className="text-[10px] font-mono text-[#777b86]">Spec: &le; {tol}</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { lbl: 'L*', val: fpa.L ?? '-' },
                    { lbl: 'a*', val: fpa.a ?? '-' },
                    { lbl: 'b*', val: fpa.b ?? '-' },
                    { lbl: 'ΔE', val: fpa.deltaE ?? '-', gold: true }
                  ].map((c, idx) => (
                    <div key={idx} className="p-2 rounded-[10px] bg-white border border-[#ececec]">
                      <span className="text-[10px] text-[#777b86] block">{c.lbl}</span>
                      <strong className={`font-mono text-xs ${c.gold ? 'text-[#8a6521]' : 'text-[#17191c]'}`}>{c.val}</strong>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {(fpa.manualReportPhotoUrl || fpa.tapeSamplePhotoUrl || fpa.productionPiecePhotoUrl) && (
                <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2.5 text-xs">
                  <span className="text-[11px] font-bold text-[#8a6521] uppercase tracking-wider block">
                    Attached FPA Photographic Proofs
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {fpa.manualReportPhotoUrl && (
                      <div className="rounded-[12px] border border-[#ececec] overflow-hidden bg-white">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-[#777b86] border-b border-[#ececec]">
                          Manual FPA Sheet + Piece Photo
                        </div>
                        <img
                          src={fpa.manualReportPhotoUrl}
                          alt="Manual FPA Sheet Proof"
                          className="w-full max-h-48 object-contain bg-white"
                        />
                      </div>
                    )}
                    {fpa.tapeSamplePhotoUrl && (
                      <div className="rounded-[12px] border border-[#ececec] overflow-hidden bg-white">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-[#777b86] border-b border-[#ececec]">
                          Tape Impression + Master Sample
                        </div>
                        <img
                          src={fpa.tapeSamplePhotoUrl}
                          alt="Tape Impression and Master Sample"
                          className="w-full max-h-48 object-contain bg-white"
                        />
                      </div>
                    )}
                    {fpa.productionPiecePhotoUrl && (
                      <div className="rounded-[12px] border border-[#ececec] overflow-hidden bg-white">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-[#777b86] border-b border-[#ececec]">
                          Production Piece(s) Photo
                        </div>
                        <img
                          src={fpa.productionPiecePhotoUrl}
                          alt="Production Piece"
                          className="w-full max-h-48 object-contain bg-white"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* MODAL: VIEW DETAILED OQC REPORT */}
      {selectedOqcToView && (() => {
        const rel = selectedOqcToView;
        const isSigned = Boolean(rel.managerQASign && rel.managerQASign !== 'Pending QA Sign-Off');
        const showDelta =
          rel.deltaSource === 'Manual' ||
          rel.deltaSource === 'IPQC' ||
          (Number(rel.deltaE || 0) > 0 && rel.deltaSource !== 'None' && rel.deltaSource !== 'Visual');
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedOqcToView(null)}
            title="Outgoing Quality Control Report (OQC)"
            refNo={rel.reportNo || rel.releaseId}
            statusBadge={{ label: rel.lotAcceptance || rel.oqcStatus || 'Accepted', tone: 'gold' }}
            badges={[
              { label: 'PK-QA-OQC-001 • Gate 4', tone: 'neutral' },
              { label: `WO: ${rel.woNo}`, tone: 'neutral' },
              { label: isSigned ? 'Manager QA Signed' : 'Sign-Off Pending', tone: isSigned ? 'gold' : 'amber' }
            ]}
            heroSlots={[
              { label: 'Inspection Date', value: rel.date ? formatDateDDMMYYYY(rel.date) : 'Today', mono: true },
              { label: 'Passed OK Qty', value: `${Number(rel.passedQty || 0).toLocaleString('en-IN')} Pcs`, mono: true, tone: 'gold' },
              { label: 'Offered / Sampled', value: `${rel.offeredQty} / ${rel.sampledQty || 50} Pcs`, mono: true },
              { label: 'Rejects', value: `${rel.rejectedQty || 0} Pcs`, mono: true, tone: (rel.rejectedQty || 0) > 0 ? 'rose' : 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: rel.customer },
              { label: 'Part Code & Finish', value: `${rel.partCode} • ${rel.color}` },
              { label: 'PDI Staging', value: rel.pdiStatus || 'Ready for PDI', tone: 'gold' }
            ]}
            signoffs={[
              { label: 'Checked / Prepared By', value: resolveSignerName(rel.qualityEngineerSign, rel.inspector || currentUser.name), badge: 'OQC Logged', badgeTone: 'gold' },
              { label: 'Approved By Manager QA', value: resolveSignerName(rel.managerQASign, undefined, 'Pending QA Sign-Off'), badge: isSigned ? 'Signed' : 'Pending', badgeTone: isSigned ? 'gold' : 'amber' },
              { label: 'Production Handover', value: resolveSignerName(rel.productionInchargeSign, rel.inspector || currentUser.name), badge: 'Synced', badgeTone: 'neutral' }
            ]}
            actions={[
              ...(!isSigned
                ? [
                    {
                      label: 'Approve & Sign-Off',
                      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        approveOqcSignOff(rel.releaseId, currentUser.name);
                        setSelectedOqcToView(prev => (prev ? { ...prev, managerQASign: currentUser.name } : null));
                      }
                    }
                  ]
                : []),
              {
                label: 'Download OQC PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: isSigned ? 'gold' : 'primary',
                onClick: () => downloadStandardOqcPdf(rel)
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete OQC',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'OQC_RELEASE',
                          key: rel.releaseId,
                          entityLabel: 'OQC Release',
                          title: `Delete OQC Release ${rel.releaseId}`,
                          cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices'],
                          onAfterDelete: () => setSelectedOqcToView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            <div className="space-y-3">
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                  11 Visual Coating Parameters (A to K)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                  {OQC_VISUAL_PARAM_NAMES.map(p => {
                    const isFail = rel.visualChecklist?.[p] === 'Fail';
                    return (
                      <div key={p} className="p-2 rounded-[10px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-1">
                        <span className="text-[#777b86] truncate">{p}</span>
                        <span className={`font-bold shrink-0 ${isFail ? 'text-rose-700' : 'text-[#8a6521]'}`}>
                          {isFail ? 'NOT OK' : 'OK'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {showDelta && (
                <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                      CIELAB Spectrometer {rel.deltaSource === 'IPQC' ? '(Linked IPQC)' : ''}
                    </span>
                    <span className="text-[10px] font-mono text-[#777b86]">Spec: ΔE &le; 0.70</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { lbl: 'L*', val: rel.L ?? '-' },
                      { lbl: 'a*', val: rel.a ?? '-' },
                      { lbl: 'b*', val: rel.b ?? '-' },
                      { lbl: 'ΔE', val: Number(rel.deltaE || 0).toFixed(2), gold: true }
                    ].map((c, idx) => (
                      <div key={idx} className="p-2 rounded-[10px] bg-white border border-[#ececec]">
                        <span className="text-[10px] text-[#777b86] block">{c.lbl}</span>
                        <strong className={`font-mono text-xs ${c.gold ? 'text-[#8a6521]' : 'text-[#17191c]'}`}>{c.val}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {rel.oqcDefectPhotos && (
                <DefectEvidenceGallery
                  title="OQC Defect & Rejection Proof Photos"
                  items={defectPhotoMapToItems(rel.oqcDefectPhotos, {
                    statusLabel: 'NOT OK',
                    labelMap: { lot_rejection: 'Lot Rejection / Hold' }
                  })}
                />
              )}
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* MODAL: PENDING PDI STAGED CONSIGNMENT DETAILS */}
      {selectedPdiJobForView && (() => {
        const rel = selectedPdiJobForView;
        const boxes = rel.totalBoxes || Math.ceil(rel.passedQty / 50);
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPdiJobForView(null)}
            title="Staged Consignment (Pre-Dispatch Queue)"
            refNo={rel.releaseId}
            statusBadge={{ label: 'Awaiting PDI', tone: 'amber' }}
            badges={[
              { label: `${rel.plant} Unit`, tone: 'neutral' },
              { label: `WO: ${rel.woNo}`, tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Customer', value: rel.customer },
              { label: 'Packed Qty', value: `${Number(rel.passedQty || 0).toLocaleString('en-IN')} Pcs`, mono: true, tone: 'gold' },
              { label: 'Est. Cartons', value: `${boxes} Boxes`, mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Part Code', value: rel.partCode, mono: true },
              { label: 'Paint Shade', value: rel.color },
              { label: 'Staging Status', value: 'OQC Cleared • Ready for PDI', tone: 'gold' }
            ]}
            actions={[
              {
                label: 'Perform PDI',
                icon: <Truck className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedPdiJobForView(null);
                  setSelectedReleaseForPdi(rel);
                  setShowPdiModal(true);
                }
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete Release',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'OQC_RELEASE',
                          key: rel.releaseId,
                          entityLabel: 'PDI Staged Consignment',
                          title: `Delete Staged Release ${rel.releaseId}`,
                          cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices'],
                          onAfterDelete: () => setSelectedPdiJobForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {/* MODAL: VIEW DETAILED PDI REPORT */}
      {selectedPdiToView && (() => {
        const rel = selectedPdiToView;
        const boxes = rel.boxQty || rel.totalBoxes || Math.ceil(rel.passedQty / 50);
        const rejNos = rel.pdiRejectedNos || 0;
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPdiToView(null)}
            title="Pre-Dispatch Inspection Report (PDI)"
            refNo={rel.pdiReportNo || rel.releaseId}
            statusBadge={{ label: rel.pdiStatus || 'Cleared for Invoicing', tone: 'gold' }}
            badges={[
              { label: 'PK-QA-PDI-001 • Gate 4', tone: 'neutral' },
              { label: `WO: ${rel.woNo}`, tone: 'neutral' },
              ...(rel.invoiceNumber ? [{ label: rel.invoiceNumber, tone: 'neutral' as const }] : [])
            ]}
            heroSlots={[
              { label: 'Dispatch Date', value: rel.pdiDate || rel.date ? formatDateDDMMYYYY(rel.pdiDate || rel.date) : 'Today', mono: true },
              { label: 'Master Cartons', value: `${boxes} Boxes`, mono: true, tone: 'gold' },
              { label: 'Lot Quantity', value: `${Number(rel.lotSize || rel.passedQty || 0).toLocaleString('en-IN')} Pcs`, mono: true, tone: 'gold' },
              {
                label: 'Spectrometer ΔE',
                value: rel.pdiDeltaE || rel.deltaE ? Number(rel.pdiDeltaE || rel.deltaE).toFixed(2) : 'N/A',
                mono: true,
                tone: 'gold'
              }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: rel.customer },
              { label: 'Part & Finish', value: `${rel.partCode} (${rel.color})` },
              { label: 'Paint Batch', value: rel.paintBatchNumber || 'BAT-2609', mono: true },
              { label: 'Checked Samples', value: `${rel.pdiCheckedSample || 50} Pcs`, mono: true },
              { label: 'Rejected Nos', value: `${rejNos} Pcs`, mono: true, tone: rejNos > 0 ? 'rose' : 'gold' },
              { label: 'ASTM 5B Tape Test', value: rel.crossCutTapeTest || 'OK', tone: 'gold' }
            ]}
            signoffs={[
              { label: 'Quality Engineer', value: resolveSignerName(rel.pdiQualityEngineerSign, rel.inspector || currentUser.name), badge: 'Verified', badgeTone: 'gold' },
              { label: 'Approved By QA', value: resolveSignerName(rel.pdiManagerQASign, rel.managerQASign || rel.inspector || currentUser.name), badge: 'Authorized', badgeTone: 'gold' }
            ]}
            actions={[
              {
                label: 'Download PDI PDF',
                icon: <Download className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => downloadStandardPdiPdf(rel)
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete PDI',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'OQC_RELEASE',
                          key: rel.releaseId,
                          entityLabel: 'PDI Release',
                          title: `Delete PDI Release ${rel.pdiReportNo || rel.releaseId}`,
                          cascadeItems: ['OQC & PDI Release', 'Linked Packing Slips & Billing Invoices'],
                          onAfterDelete: () => setSelectedPdiToView(null)
                        })
                    }
                  ]
                : [])
            ]}
          >
            <div className="space-y-3">
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider block">
                  Aesthetic &amp; Packing Checklist (1 to 5)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    { name: '1. Box / Bin Condition', val: rel.boxBinCondition || 'Pass' },
                    { name: '2. Polybag Condition', val: rel.polybagCondition || 'Pass' },
                    { name: '3. Identification Slip', val: rel.identificationSlip || 'Pass' },
                    { name: '4. Short / Excess Count', val: rel.shortExcess || 'Perfect' },
                    { name: '5. Painting Defects (Bubble/Dust)', val: rel.paintingDefects || 'Pass' }
                  ].map(item => (
                    <div key={item.name} className="p-2 rounded-[10px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2">
                      <span className="text-[#777b86]">{item.name}</span>
                      <span className="text-[#8a6521] font-bold shrink-0">{item.val}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">CIELAB Readings</span>
                  <span className="text-[10px] font-mono text-[#777b86]">Spec: ΔE &le; 0.70</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { lbl: 'L', val: rel.pdiL || rel.L || 42.15 },
                    { lbl: 'A', val: rel.pdiA || rel.a || 54.28 },
                    { lbl: 'B', val: rel.pdiB || rel.b || 28.12 },
                    { lbl: 'ΔE', val: Number(rel.pdiDeltaE || rel.deltaE || 0.38).toFixed(2), gold: true }
                  ].map((c, idx) => (
                    <div key={idx} className="p-2 rounded-[10px] bg-white border border-[#ececec]">
                      <span className="text-[10px] text-[#777b86] block">{c.lbl}</span>
                      <strong className={`font-mono text-xs ${c.gold ? 'text-[#8a6521]' : 'text-[#17191c]'}`}>{c.val}</strong>
                    </div>
                  ))}
                </div>
              </div>

              {rel.pdiDefectPhotos && (
                <DefectEvidenceGallery
                  title="PDI Defect Proof Photos"
                  items={defectPhotoMapToItems(rel.pdiDefectPhotos, {
                    statusLabel: 'Flagged',
                    labelMap: { pdi_rejection: 'Dispatch Hold / Rejection' }
                  })}
                />
              )}
            </div>
          </RecordDetailsModal>
        );
      })()}

      {/* UNIVERSAL EMAIL DISPATCH MODAL */}
      <UniversalEmailModal
        isOpen={!!emailModalPayload}
        onClose={() => setEmailModalPayload(null)}
        payload={emailModalPayload}
        onSendSuccess={(sentTo) => {
          setIqcToast(`IQC Report successfully emailed to ${sentTo}`);
          setTimeout(() => setIqcToast(null), 5000);
        }}
        onViewPdfAttachment={() => {
          if (selectedIqcReportForView) {
            downloadStandardIQCPdf(selectedIqcReportForView);
          }
        }}
      />
    </div>
  );
};
