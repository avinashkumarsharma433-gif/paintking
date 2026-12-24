import React, { useState, useMemo, useEffect } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { FinalQualityRelease, PackingSlipRecord, PlantLocation } from '../types/portalTypes';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import {
  Printer,
  FileDown,
  CheckCircle2,
  Layers,
  Package,
  Search,
  Box,
  ShieldCheck,
  Truck,
  Download,
  QrCode,
  Eye,
  Check,
  Trash2,
  X
} from 'lucide-react';
import {
  generateMultiBoxThermalLabelPDF,
  generateA4SheetBoxLabelsPDF,
  getNextBoxCounterRange,
  getCurrentBoxCounter,
  BoxLabelItem
} from '../services/boxLabelPdfService';
import { getAllowedSubKeys, isStaffWorkflowMode, matchesPlant } from '../utils/portalAuth';
import { PDIModal } from '../components/PDIModal';
import { downloadStandardOqcPdf, downloadStandardPdiPdf, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { encodeQrMatrix, buildBoxQrPayload } from '../utils/qrCodeGenerator';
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
import { RecordDetailsModal } from '../components/RecordDetailsModal';

interface OqcPackableRow {
  rowKey: string;
  releaseId: string;
  reportNo: string;
  oqcDate: string;
  jobCardNo: string;
  woNo: string;
  customer: string;
  plant: PlantLocation;
  assignmentId?: string;
  partCode: string;
  partDescription: string;
  color: string;
  painter: string;
  paintBatch: string;
  oqcPassedQty: number;
  alreadyPackedQty: number;
  readyToPackQty: number;
}

const BoxQrStickerPreview: React.FC<{ box: BoxLabelItem }> = ({ box }) => {
  const payload = useMemo(() => buildBoxQrPayload(box), [box]);
  const matrix = useMemo(() => encodeQrMatrix(payload), [payload]);
  const dim = matrix.length;

  return (
    <div className="rounded-[18px] bg-white border border-[#ececec] p-3.5 shadow-2xs space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#777b86]">Box Serial</div>
          <div className="font-mono font-bold text-sm text-[#17191c]">{box.boxSerialText}</div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] font-mono font-bold text-[10.5px]">
          BOX {String(box.orderBoxIndex).padStart(2, '0')} / {String(box.totalOrderBoxes).padStart(2, '0')}
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center">
        <div className="space-y-1 min-w-0 text-[11px]">
          <div className="font-semibold text-[#17191c] truncate">{box.customer}</div>
          <div className="text-[#777b86] truncate">
            <span className="font-mono font-semibold text-[#8a6521]">{box.woNo}</span> • {box.partCode}
          </div>
          <div className="text-[#17191c] truncate">
            {box.partDescription} ({box.color})
          </div>
          <div className="text-[#777b86] font-mono text-[10.5px] truncate">
            Batch: {box.paintBatch} • {box.packedDate}
          </div>
          <div className="pt-1 flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-[#faf7ed] border border-[#f4e5be] font-mono font-bold text-[#17191c] text-[11px]">
              {box.boxQty} PCS / BOX
            </span>
            <span className="text-[10.5px] font-mono text-[#777b86]">
              Lot: {box.totalLotQty} Pcs
            </span>
          </div>
        </div>

        <div className="p-2 rounded-[14px] bg-white border border-[#f4e5be] shrink-0 flex flex-col items-center gap-1">
          <svg
            viewBox={`0 0 ${dim} ${dim}`}
            className="w-24 h-24 sm:w-28 sm:h-28"
            shapeRendering="crispEdges"
            aria-label={`QR code for ${box.boxSerialText}`}
          >
            <rect width={dim} height={dim} fill="#ffffff" />
            {matrix.map((row, r) =>
              row.map((dark, c) =>
                dark ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#17191c" /> : null
              )
            )}
          </svg>
          <span className="text-[9px] font-mono font-bold text-[#8a6521] uppercase tracking-wider">
            Scan Box QR
          </span>
        </div>
      </div>
    </div>
  );
};

export const PackingView: React.FC = () => {
  const {
    qualityReleases,
    activePlant,
    currentUser,
    packingSlips,
    packOqcClearedItem,
    updatePackingSlipBoxes,
    dispatchFgStockFromPacking,
    openSuperAdminDeleteConfirm,
    activeSubTab: globalSubTab,
    setActiveSubTab: setGlobalSubTab
  } = usePortalStore();

  const { isUnread: isPkgRecordUnread, markSeen: markPkgRecordSeen } = useSeenRecords('packing', currentUser);

  type PackingTabKey = 'oqc_queue' | 'fg_labels';
  const allowedPackingTabs = useMemo(
    () => getAllowedSubKeys(currentUser, 'packing') as PackingTabKey[],
    [currentUser]
  );
  const firstAllowedPackingTab: PackingTabKey = allowedPackingTabs[0] || 'oqc_queue';

  const [activeSubTab, setActiveSubTab] = useState<PackingTabKey>(() => {
    const initialAllowed = getAllowedSubKeys(currentUser, 'packing') as PackingTabKey[];
    const wantFg =
      globalSubTab === 'fg_labels' ||
      globalSubTab === 'PACKING_SLIPS' ||
      globalSubTab === 'TRACEABILITY' ||
      globalSubTab === 'PALLET';
    if (wantFg && initialAllowed.includes('fg_labels')) return 'fg_labels';
    if (globalSubTab === 'oqc_queue' && initialAllowed.includes('oqc_queue')) return 'oqc_queue';
    return initialAllowed[0] || 'oqc_queue';
  });
  useEffect(() => {
    const wantFg =
      globalSubTab === 'fg_labels' ||
      globalSubTab === 'PACKING_SLIPS' ||
      globalSubTab === 'TRACEABILITY' ||
      globalSubTab === 'PALLET';
    if (wantFg && allowedPackingTabs.includes('fg_labels')) {
      setActiveSubTab('fg_labels');
    } else if (globalSubTab === 'oqc_queue' && allowedPackingTabs.includes('oqc_queue')) {
      setActiveSubTab('oqc_queue');
    } else if (allowedPackingTabs.length > 0 && !allowedPackingTabs.includes(activeSubTab)) {
      setActiveSubTab(firstAllowedPackingTab);
    }
  }, [globalSubTab, allowedPackingTabs, firstAllowedPackingTab, activeSubTab]);

  const handleSelectPackingTab = (tab: PackingTabKey) => {
    if (!allowedPackingTabs.includes(tab)) return;
    setActiveSubTab(tab);
    setGlobalSubTab(tab);
  };

  const canPerformPdi =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'DIRECTOR' ||
    currentUser.role === 'PLANT_HEAD' ||
    currentUser.role === 'MANAGER_QA' ||
    currentUser.role === 'QA_QC' ||
    currentUser.role === 'OQC_PDI_INSPECTOR';

  const canDispatchFg =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'DIRECTOR' ||
    currentUser.role === 'PLANT_HEAD' ||
    currentUser.role === 'STORES';

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filtersByTab, setFiltersByTab] = useState<Record<'oqc_queue' | 'fg_labels', ListFilterState>>({
    oqc_queue: { ...DEFAULT_LIST_FILTERS },
    fg_labels: { ...DEFAULT_LIST_FILTERS }
  });
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [fgFilterStatus, setFgFilterStatus] = useState<'IN_FG' | 'DISPATCHED'>('IN_FG');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Pack & Box QR Modal state (Tab 1)
  const [activePackGroupId, setActivePackGroupId] = useState<string | null>(null);
  const [packModalStep, setPackModalStep] = useState<1 | 2>(1);
  const [selectedPackRowKeys, setSelectedPackRowKeys] = useState<Record<string, boolean>>(() => {
    const saved = readFormDraft<{ selectedPackRowKeys?: Record<string, boolean> }>('packing::edits');
    return saved?.selectedPackRowKeys || {};
  });
  const [packQtyEdits, setPackQtyEdits] = useState<Record<string, number>>(() => {
    const saved = readFormDraft<{ packQtyEdits?: Record<string, number> }>('packing::edits');
    return saved?.packQtyEdits || {};
  });
  const [pcsPerBoxEdits, setPcsPerBoxEdits] = useState<Record<string, number>>(() => {
    const saved = readFormDraft<{ pcsPerBoxEdits?: Record<string, number> }>('packing::edits');
    return saved?.pcsPerBoxEdits || {};
  });

  useEffect(() => {
    writeFormDraft('packing::edits', { selectedPackRowKeys, packQtyEdits, pcsPerBoxEdits });
  }, [selectedPackRowKeys, packQtyEdits, pcsPerBoxEdits]);
  const [generatedPayloads, setGeneratedPayloads] = useState<BoxLabelItem[]>([]);
  const [previewBoxIdx, setPreviewBoxIdx] = useState<number>(0);

  // Tab 2 Details & Reprint Box QR Modal state
  const [selectedSlipForDetails, setSelectedSlipForDetails] = useState<PackingSlipRecord | null>(null);
  const [labelTargetSlip, setLabelTargetSlip] = useState<PackingSlipRecord | null>(null);
  const [modalPcsPerBox, setModalPcsPerBox] = useState<number>(150);
  const [reprintPreviewIdx, setReprintPreviewIdx] = useState<number>(0);
  const [currentMasterCounter, setCurrentMasterCounter] = useState<number>(() => getCurrentBoxCounter());
  const [pdiModalRelease, setPdiModalRelease] = useState<FinalQualityRelease | null>(null);

  // Lock background page & <main> scroll whenever Packing/Reprint modal is open
  useEffect(() => {
    if (!activePackGroupId && !labelTargetSlip) return;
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
  }, [activePackGroupId, labelTargetSlip]);

  const showTimedToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 5000);
  };

  // Expand ONLY OQC Accepted Releases into Packable Model Rows
  const packableOqcRows = useMemo<OqcPackableRow[]>(() => {
    const plantSlips = packingSlips.filter(s => matchesPlant(s.plant, activePlant));
    const rows: OqcPackableRow[] = [];

    qualityReleases
      .filter(r => matchesPlant(r.plant, activePlant) && r.oqcStatus === 'Accepted' && r.passedQty > 0)
      .forEach(rel => {
        const items =
          rel.oqcCheckedItems && rel.oqcCheckedItems.length > 0
            ? rel.oqcCheckedItems.filter(it => it.passedOkQty > 0)
            : [
                {
                  assignmentId: undefined,
                  partCode: rel.partCode,
                  partDescription: rel.partDescription || rel.model || rel.partCode,
                  color: rel.color,
                  painter: 'Production Floor',
                  paintBatch: rel.batchNo || 'BAT-STD',
                  offeredQty: rel.offeredQty,
                  passedOkQty: rel.passedQty,
                  reworkQty: 0,
                  scrapQty: 0
                }
              ];

        items.forEach((it, idx) => {
          const alreadyPackedQty = plantSlips
            .filter(s => {
              const sameRel = s.oqcReleaseId ? s.oqcReleaseId === rel.releaseId : s.woNo === rel.woNo;
              if (!sameRel) return false;
              if (it.assignmentId && s.assignmentId) return s.assignmentId === it.assignmentId;
              return s.partCode === it.partCode && s.color === it.color;
            })
            .reduce((sum, s) => sum + (s.packedOkQty ?? s.packedQty ?? 0), 0);

          const readyToPackQty = Math.max(0, it.passedOkQty - alreadyPackedQty);
          if (readyToPackQty > 0) {
            rows.push({
              rowKey: `${rel.releaseId}:${it.assignmentId || idx}:${it.partCode}`,
              releaseId: rel.releaseId,
              reportNo: rel.reportNo || rel.releaseId,
              oqcDate: rel.oqcDate || rel.date,
              jobCardNo: rel.jobCardNo || rel.woNo,
              woNo: rel.woNo,
              customer: rel.customer,
              plant: (rel.plant && rel.plant !== 'ALL' ? rel.plant : activePlant === 'ALL' ? 'Haridwar' : activePlant) as PlantLocation,
              assignmentId: it.assignmentId,
              partCode: it.partCode,
              partDescription: it.partDescription,
              color: it.color,
              painter: it.painter || 'Production Line',
              paintBatch: it.paintBatch || rel.batchNo || 'BAT-STD',
              oqcPassedQty: it.passedOkQty,
              alreadyPackedQty,
              readyToPackQty
            });
          }
        });
      });

    return rows;
  }, [qualityReleases, packingSlips, activePlant]);

  const activeFilters = filtersByTab[activeSubTab];
  const setActiveFilters = (next: ListFilterState) => {
    setFiltersByTab(prev => ({ ...prev, [activeSubTab]: next }));
  };
  const activeFilterCount = countActiveFilters(activeFilters);

  const filteredQueueRows = useMemo(() => {
    const f = filtersByTab.oqc_queue;
    const q = searchQuery.trim().toLowerCase();
    return packableOqcRows.filter(r => {
      if (f.party !== 'ALL' && r.customer.trim() !== f.party) return false;
      if (!matchesDateRange(r.oqcDate, f.fromDate, f.toDate)) return false;
      if (!q) return true;
      return (
        r.customer.toLowerCase().includes(q) ||
        r.reportNo.toLowerCase().includes(q) ||
        r.jobCardNo.toLowerCase().includes(q) ||
        r.partDescription.toLowerCase().includes(q) ||
        r.partCode.toLowerCase().includes(q) ||
        r.color.toLowerCase().includes(q)
      );
    });
  }, [packableOqcRows, filtersByTab.oqc_queue, searchQuery]);

  const groupedByOqcReport = useMemo(() => {
    const map = new Map<
      string,
      {
        releaseId: string;
        reportNo: string;
        oqcDate: string;
        jobCardNo: string;
        customer: string;
        rows: OqcPackableRow[];
        totalReadyPcs: number;
      }
    >();

    filteredQueueRows.forEach(r => {
      const existing = map.get(r.releaseId);
      if (existing) {
        existing.rows.push(r);
        existing.totalReadyPcs += r.readyToPackQty;
      } else {
        map.set(r.releaseId, {
          releaseId: r.releaseId,
          reportNo: r.reportNo,
          oqcDate: r.oqcDate,
          jobCardNo: r.jobCardNo,
          customer: r.customer,
          rows: [r],
          totalReadyPcs: r.readyToPackQty
        });
      }
    });

    return Array.from(map.values());
  }, [filteredQueueRows]);

  const fgSubTabCounts = useMemo(() => {
    return packingSlips
      .filter(s => matchesPlant(s.plant, activePlant))
      .reduce(
        (acc, s) => {
          const okQty = s.packedOkQty ?? s.packedQty ?? 0;
          const dispQty = s.dispatchedQty || 0;
          const bal = Math.max(0, okQty - dispQty);
          if (bal > 0) acc.inFg += 1;
          else acc.dispatched += 1;
          return acc;
        },
        { inFg: 0, dispatched: 0 }
      );
  }, [packingSlips, activePlant]);

  const fgRecords = useMemo(() => {
    const f = filtersByTab.fg_labels;
    const q = searchQuery.trim().toLowerCase();
    return packingSlips
      .filter(s => matchesPlant(s.plant, activePlant))
      .filter(s => {
        if (f.party !== 'ALL' && (s.customer || '').trim() !== f.party) return false;
        if (!matchesDateRange(s.date, f.fromDate, f.toDate)) return false;
        const okQty = s.packedOkQty ?? s.packedQty ?? 0;
        const dispQty = s.dispatchedQty || 0;
        const bal = Math.max(0, okQty - dispQty);
        const computedStatus = bal <= 0 ? 'Dispatched' : dispQty > 0 ? 'Partial' : 'In FG Store';
        if (f.status !== 'ALL' && computedStatus !== f.status) return false;
        if (fgFilterStatus === 'IN_FG' && bal <= 0) return false;
        if (fgFilterStatus === 'DISPATCHED' && bal > 0) return false;
        if (!q) return true;
        return (
          s.customer.toLowerCase().includes(q) ||
          (s.jobCardNo || s.woNo).toLowerCase().includes(q) ||
          s.model.toLowerCase().includes(q) ||
          s.color.toLowerCase().includes(q) ||
          s.slipNo.toLowerCase().includes(q) ||
          (s.boxNo || '').toLowerCase().includes(q)
        );
      });
  }, [packingSlips, activePlant, filtersByTab.fg_labels, fgFilterStatus, searchQuery]);

  const filterModalConfig = useMemo(() => {
    if (activeSubTab === 'oqc_queue') {
      return {
        title: 'Filter Packing Queue',
        partyOptions: Array.from(new Set(packableOqcRows.map(r => r.customer).filter(Boolean))).sort(),
        statusOptions: [] as string[]
      };
    }
    const plantSlips = packingSlips.filter(s => matchesPlant(s.plant, activePlant));
    return {
      title: 'Filter FG Stock & Box QR',
      partyOptions: Array.from(new Set(plantSlips.map(s => s.customer).filter(Boolean))).sort(),
      statusOptions: fgFilterStatus === 'IN_FG' ? ['In FG Store', 'Partial'] : ['Dispatched']
    };
  }, [activeSubTab, packableOqcRows, packingSlips, activePlant, fgFilterStatus]);

  const getPackQty = (r: OqcPackableRow) => {
    const v = packQtyEdits[r.rowKey];
    return v !== undefined ? Math.min(r.readyToPackQty, Math.max(0, v)) : r.readyToPackQty;
  };

  const getPcsPerBox = (r: OqcPackableRow) => {
    const v = pcsPerBoxEdits[r.rowKey];
    return v !== undefined ? Math.max(1, v) : Math.min(150, Math.max(1, r.readyToPackQty));
  };

  const findLinkedRelease = (slip: PackingSlipRecord): FinalQualityRelease | undefined => {
    return qualityReleases.find(
      r =>
        (slip.oqcReleaseId && r.releaseId === slip.oqcReleaseId) ||
        (slip.jobCardNo && r.jobCardNo === slip.jobCardNo) ||
        r.woNo === slip.woNo
    );
  };

  const modalCalculatedBoxes = useMemo(() => {
    if (!labelTargetSlip) return [];
    const lotOk = labelTargetSlip.packedOkQty ?? labelTargetSlip.packedQty ?? 0;
    if (lotOk <= 0 || modalPcsPerBox <= 0) return [];
    const fullBoxes = Math.floor(lotOk / modalPcsPerBox);
    const remainder = lotOk % modalPcsPerBox;
    const totalBoxCount = remainder > 0 ? fullBoxes + 1 : fullBoxes;
    const list: Array<{ orderIndex: number; totalBoxes: number; qty: number }> = [];
    for (let i = 1; i <= fullBoxes; i++) {
      list.push({ orderIndex: i, totalBoxes: totalBoxCount, qty: modalPcsPerBox });
    }
    if (remainder > 0) {
      list.push({ orderIndex: totalBoxCount, totalBoxes: totalBoxCount, qty: remainder });
    }
    return list;
  }, [labelTargetSlip, modalPcsPerBox]);

  const reprintPreviewPayloads = useMemo<BoxLabelItem[]>(() => {
    if (!labelTargetSlip || modalCalculatedBoxes.length === 0) return [];
    const lotOk = labelTargetSlip.packedOkQty ?? labelTargetSlip.packedQty ?? 0;
    const startNum = currentMasterCounter + 1;
    return modalCalculatedBoxes.map((b, idx) => {
      const globalNum = startNum + idx;
      return {
        globalBoxNumber: globalNum,
        boxSerialText: `PK-BOX-${String(globalNum).padStart(4, '0')}`,
        orderBoxIndex: b.orderIndex,
        totalOrderBoxes: b.totalBoxes,
        boxQty: b.qty,
        totalLotQty: lotOk,
        customer: labelTargetSlip.customer,
        woNo: labelTargetSlip.jobCardNo || labelTargetSlip.woNo,
        partCode: labelTargetSlip.partCode,
        partDescription: labelTargetSlip.partDescription || labelTargetSlip.model,
        color: labelTargetSlip.color,
        paintBatch: labelTargetSlip.paintBatch || 'BAT-STD',
        painter: labelTargetSlip.painter || 'Production Line',
        packedBy: labelTargetSlip.packedBy || currentUser?.name || 'Packing Team',
        packedDate: labelTargetSlip.date || new Date().toLocaleDateString('en-GB'),
        plant: labelTargetSlip.plant || activePlant
      };
    });
  }, [labelTargetSlip, modalCalculatedBoxes, currentMasterCounter, currentUser, activePlant]);

  const handlePrintModalLabels = (mode: 'a4' | 'thermal') => {
    if (!labelTargetSlip || modalCalculatedBoxes.length === 0) return;
    const lotOk = labelTargetSlip.packedOkQty ?? labelTargetSlip.packedQty ?? 0;
    const startNum = getNextBoxCounterRange(modalCalculatedBoxes.length);
    const endNum = startNum + modalCalculatedBoxes.length - 1;
    setCurrentMasterCounter(endNum);

    const payloads: BoxLabelItem[] = modalCalculatedBoxes.map((b, idx) => {
      const globalNum = startNum + idx;
      return {
        globalBoxNumber: globalNum,
        boxSerialText: `PK-BOX-${String(globalNum).padStart(4, '0')}`,
        orderBoxIndex: b.orderIndex,
        totalOrderBoxes: b.totalBoxes,
        boxQty: b.qty,
        totalLotQty: lotOk,
        customer: labelTargetSlip.customer,
        woNo: labelTargetSlip.jobCardNo || labelTargetSlip.woNo,
        partCode: labelTargetSlip.partCode,
        partDescription: labelTargetSlip.partDescription || labelTargetSlip.model,
        color: labelTargetSlip.color,
        paintBatch: labelTargetSlip.paintBatch || 'BAT-STD',
        painter: labelTargetSlip.painter || 'Production Line',
        packedBy: labelTargetSlip.packedBy || currentUser?.name || 'Packing Team',
        packedDate: labelTargetSlip.date || new Date().toLocaleDateString('en-GB'),
        plant: labelTargetSlip.plant || activePlant
      };
    });

    if (mode === 'thermal') {
      generateMultiBoxThermalLabelPDF(payloads, `${labelTargetSlip.slipNo}_${labelTargetSlip.partCode}`);
    } else {
      generateA4SheetBoxLabelsPDF(payloads, `${labelTargetSlip.slipNo}_${labelTargetSlip.partCode}`);
    }

    const rangeLabel =
      startNum === endNum
        ? `PK-BOX-${String(startNum).padStart(4, '0')}`
        : `PK-BOX-${String(startNum).padStart(4, '0')} – PK-BOX-${String(endNum).padStart(4, '0')}`;
    updatePackingSlipBoxes(labelTargetSlip.slipNo, rangeLabel, modalPcsPerBox, modalCalculatedBoxes.length);
    setLabelTargetSlip(prev =>
      prev ? { ...prev, boxNo: rangeLabel, pcsPerBox: modalPcsPerBox, totalBoxes: modalCalculatedBoxes.length } : null
    );
    showTimedToast(`${modalCalculatedBoxes.length} Box QR Labels (${rangeLabel}) downloaded.`);
  };

  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setActiveFilters({ ...DEFAULT_LIST_FILTERS });
  };

  const totalModelsReadyCount = packableOqcRows.length;

  return (
    <div className="space-y-4">
      {/* Top Canvas Pill Tabs (Hidden in Staff Top Workflow Bar mode) */}
      {!isStaffWorkflowMode(currentUser) && (
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {allowedPackingTabs.includes('oqc_queue') && (
        <button
          type="button"
          onClick={() => {
            handleSelectPackingTab('oqc_queue');
            setIsFilterOpen(false);
          }}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'oqc_queue'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <Package className={`w-3.5 h-3.5 ${activeSubTab === 'oqc_queue' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>Packing Queue</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
              activeSubTab === 'oqc_queue' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}
          >
            {totalModelsReadyCount}
          </span>
        </button>
        )}

        {allowedPackingTabs.includes('fg_labels') && (
        <button
          type="button"
          onClick={() => {
            handleSelectPackingTab('fg_labels');
            setIsFilterOpen(false);
          }}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
            activeSubTab === 'fg_labels'
              ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
              : 'bg-white text-[#777b86] hover:text-[#17191c] hover:bg-[#fafafb] border border-[#ececec]'
          }`}
        >
          <QrCode className={`w-3.5 h-3.5 ${activeSubTab === 'fg_labels' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
          <span>FG Stock &amp; Box QR</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
              activeSubTab === 'fg_labels' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
            }`}
          >
            {fgSubTabCounts.inFg}
          </span>
        </button>
        )}
      </div>
      )}

      {toastMsg && (
        <div className="px-4 py-3 rounded-[16px] bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
            <span className="truncate">{toastMsg}</span>
          </div>
          {activeSubTab === 'oqc_queue' && (
            <button
              type="button"
              onClick={() => handleSelectPackingTab('fg_labels')}
              className="px-3 py-1 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] text-[11px] font-bold hover:bg-[#faf7ed] cursor-pointer shrink-0"
            >
              Open FG Stock →
            </button>
          )}
        </div>
      )}

      {/* Unified Content Card */}
      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        {/* Toolbar */}
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex items-center justify-between gap-2.5">
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <span className="text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
              {activeSubTab === 'oqc_queue'
                ? `${groupedByOqcReport.length} ${groupedByOqcReport.length === 1 ? 'Ready Lot' : 'Ready Lots'}`
                : `${fgRecords.length} ${fgFilterStatus === 'IN_FG' ? 'In FG Store' : 'Dispatched FG'} ${fgRecords.length === 1 ? 'Slip' : 'Slips'}`}
            </span>
          </div>

          <div className="w-full md:w-auto md:flex-1 flex items-center md:justify-end gap-1.5 sm:gap-2 min-w-0">
            <div className="relative flex-1 min-w-0 md:max-w-[280px]">
              <div className="absolute inset-y-0 left-0 pl-2.5 sm:pl-3 flex items-center pointer-events-none">
                <Search className="w-3.5 h-3.5 text-[#777b86]" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  activeSubTab === 'oqc_queue'
                    ? 'Search OQC, customer, model...'
                    : 'Search slip, customer, box QR...'
                }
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
          statusOptions={filterModalConfig.statusOptions}
        />

        <ListFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filters={activeFilters}
          onApply={setActiveFilters}
          partyOptions={filterModalConfig.partyOptions}
          statusOptions={filterModalConfig.statusOptions}
          title={filterModalConfig.title}
        />

        {/* TAB 1: PACKING QUEUE */}
        {activeSubTab === 'oqc_queue' ? (
          <div className="p-3 sm:p-4 space-y-3">
            {groupedByOqcReport.length === 0 ? (
              <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                <Package className="w-8 h-8 text-[#979799] mx-auto" />
                <h4 className="font-serif text-base text-[#17191c]">No OQC-Passed Lots Ready for Packing</h4>
                <p className="text-xs text-[#777b86]">
                  Lots cleared at Gate 3 (OQC) automatically appear here for box splitting and QR label printing.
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
                        <th className="py-2.5 px-3 w-[19%]">OQC REPORT</th>
                        <th className="py-2.5 px-2.5 w-[16%]">MODELS / JC</th>
                        <th className="py-2.5 px-3 w-[28%]">CUSTOMER</th>
                        <th className="py-2.5 px-2.5 w-[15%] text-right">READY QTY</th>
                        <th className="py-2.5 px-3 w-[22%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {groupedByOqcReport.map(group => {
                        const isUnread = isPkgRecordUnread(`PKG_Q:${group.releaseId}`);
                        return (
                          <tr key={group.releaseId} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <UnreadRecordDot show={isUnread} title="OQC lot ready for packing" />
                                <span className="truncate">{group.reportNo}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] truncate">
                              {group.rows.length} {group.rows.length === 1 ? 'Model' : 'Models'} • {group.jobCardNo}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={group.customer}>
                              {group.customer}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#8a6521] text-right whitespace-nowrap">
                              {group.totalReadyPcs.toLocaleString('en-IN')} Pcs
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    markPkgRecordSeen(`PKG_Q:${group.releaseId}`);
                                    setPackModalStep(1);
                                    setGeneratedPayloads([]);
                                    setPreviewBoxIdx(0);
                                    setActivePackGroupId(group.releaseId);
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
                                >
                                  <QrCode className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>Pack &amp; Box QR</span>
                                </button>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'OQC_RELEASE',
                                        key: group.releaseId,
                                        entityLabel: 'OQC Queue Release',
                                        title: `Delete OQC Release ${group.releaseId}`,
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

                {/* MOBILE & TABLET VIEW (<1024px) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {groupedByOqcReport.map(group => {
                    const isUnread = isPkgRecordUnread(`PKG_Q:${group.releaseId}`);
                    const firstRow = group.rows[0];
                    return (
                      <div key={group.releaseId} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UnreadRecordDot show={isUnread} title="OQC lot ready for packing" />
                            <span className="font-mono font-bold text-xs text-[#c09748] truncate">{group.reportNo}</span>
                          </div>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0">{group.jobCardNo}</span>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{group.customer}</div>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                            {group.rows.length} {group.rows.length === 1 ? 'Model' : 'Models'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                          <span className="text-[#777b86] truncate">
                            {firstRow ? `${firstRow.partDescription} • ${firstRow.color}` : 'OQC Cleared'}
                          </span>
                          <span className="font-mono font-bold text-[#8a6521] shrink-0">
                            {group.totalReadyPcs.toLocaleString('en-IN')} Pcs
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#777b86] truncate">Ready for Packing &amp; QR</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                markPkgRecordSeen(`PKG_Q:${group.releaseId}`);
                                setPackModalStep(1);
                                setGeneratedPayloads([]);
                                setPreviewBoxIdx(0);
                                setActivePackGroupId(group.releaseId);
                              }}
                              className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                            >
                              <QrCode className="w-3.5 h-3.5 text-[#c09748]" />
                              <span>Pack &amp; QR</span>
                            </button>
                            {currentUser.role === 'SUPER_ADMIN' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openSuperAdminDeleteConfirm({
                                    entityType: 'OQC_RELEASE',
                                    key: group.releaseId,
                                    entityLabel: 'OQC Queue Release',
                                    title: `Delete OQC Release ${group.releaseId}`,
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
        ) : (
          /* TAB 2: FG STOCK & BOX QR REGISTER */
          <div className="p-3 sm:p-4 space-y-3">
            {/* Compact Status Segmented Switcher (Pending Balance vs Completed) */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                {(
                  [
                    { key: 'IN_FG', label: 'In FG Store', count: fgSubTabCounts.inFg },
                    { key: 'DISPATCHED', label: 'Dispatched', count: fgSubTabCounts.dispatched }
                  ] as const
                ).map(f => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFgFilterStatus(f.key)}
                    className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                      fgFilterStatus === f.key
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                        : 'text-[#777b86] hover:text-[#17191c]'
                    }`}
                  >
                    <span>{f.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                        fgFilterStatus === f.key ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                      }`}
                    >
                      {f.count}
                    </span>
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#777b86]">
                {fgFilterStatus === 'IN_FG'
                  ? 'Includes partial dispatches with FG balance remaining'
                  : '100% dispatched slips (0 Pcs remaining)'}
              </span>
            </div>

            {fgRecords.length === 0 ? (
              <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
                <Box className="w-8 h-8 text-[#979799] mx-auto" />
                <h4 className="font-serif text-base text-[#17191c]">
                  {fgFilterStatus === 'IN_FG' ? 'No Pending FG Stock in Store' : 'No Dispatched FG Slips Yet'}
                </h4>
                <p className="text-xs text-[#777b86]">
                  {fgFilterStatus === 'IN_FG'
                    ? 'Pack any OQC cleared lot in the Packing Queue tab to generate Box QR labels and record FG inventory.'
                    : 'Fully dispatched FG slips (0 Pcs balance) will move here automatically.'}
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
                        <th className="py-2.5 px-3 w-[19%]">SLIP NO</th>
                        <th className="py-2.5 px-2.5 w-[13%]">DATE</th>
                        <th className="py-2.5 px-3 w-[27%]">CUSTOMER</th>
                        <th className="py-2.5 px-2.5 w-[16%] text-right">FG BALANCE</th>
                        <th className="py-2.5 px-3 w-[25%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {fgRecords.map(slip => {
                        const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
                        const dispQty = slip.dispatchedQty || 0;
                        const fgBal = Math.max(0, okQty - dispQty);
                        const isUnread = isPkgRecordUnread(`PKG_FG:${slip.slipNo}`);

                        return (
                          <tr key={slip.slipNo} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <UnreadRecordDot show={isUnread} title="Packed FG slip" />
                                <span className="truncate">{slip.slipNo}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                              {slip.date ? formatDateDDMMYYYY(slip.date) : '-'}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={slip.customer}>
                              {slip.customer}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#8a6521] text-right whitespace-nowrap">
                              {fgBal.toLocaleString('en-IN')} / {okQty.toLocaleString('en-IN')} Pcs
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    markPkgRecordSeen(`PKG_FG:${slip.slipNo}`);
                                    setReprintPreviewIdx(0);
                                    setLabelTargetSlip(slip);
                                    setModalPcsPerBox(slip.pcsPerBox && slip.pcsPerBox > 0 ? slip.pcsPerBox : Math.min(150, okQty || 1));
                                  }}
                                  className="px-2.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                >
                                  <QrCode className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span>Box QR</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    markPkgRecordSeen(`PKG_FG:${slip.slipNo}`);
                                    setSelectedSlipForDetails(slip);
                                  }}
                                  className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                  <span className="hidden xl:inline">View Details</span>
                                </button>
                                {currentUser.role === 'SUPER_ADMIN' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSuperAdminDeleteConfirm({
                                        entityType: 'PACKING_SLIP',
                                        key: slip.slipNo,
                                        entityLabel: 'FG Packing Slip',
                                        title: `Delete Packing Slip ${slip.slipNo}`,
                                        cascadeItems: ['Packing Slip & Box QR', 'Linked Billing Invoice & Gate Outwards']
                                      })
                                    }
                                    className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                    title="Super Admin Cascade Delete Packing Slip"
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

                {/* MOBILE & TABLET VIEW (<1024px) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {fgRecords.map(slip => {
                    const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
                    const dispQty = slip.dispatchedQty || 0;
                    const fgBal = Math.max(0, okQty - dispQty);
                    const isUnread = isPkgRecordUnread(`PKG_FG:${slip.slipNo}`);

                    return (
                      <div key={slip.slipNo} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UnreadRecordDot show={isUnread} title="Packed FG slip" />
                            <span className="font-mono font-bold text-xs text-[#c09748] truncate">{slip.slipNo}</span>
                          </div>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                            {slip.date ? formatDateDDMMYYYY(slip.date) : '-'}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{slip.customer}</div>
                          <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                            {slip.totalBoxes || 1} Box{(slip.totalBoxes || 1) > 1 ? 'es' : ''}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                          <span className="text-[#777b86] truncate">
                            {slip.model || slip.partCode} • {slip.color}
                          </span>
                          <span className="font-mono font-bold text-[#8a6521] shrink-0">
                            {fgBal.toLocaleString('en-IN')} / {okQty.toLocaleString('en-IN')} Pcs
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-[#777b86] truncate">{slip.boxNo || '-'}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                markPkgRecordSeen(`PKG_FG:${slip.slipNo}`);
                                setReprintPreviewIdx(0);
                                setLabelTargetSlip(slip);
                                setModalPcsPerBox(slip.pcsPerBox && slip.pcsPerBox > 0 ? slip.pcsPerBox : Math.min(150, okQty || 1));
                              }}
                              className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                            >
                              <QrCode className="w-3.5 h-3.5 text-[#c09748]" />
                              <span>Box QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                markPkgRecordSeen(`PKG_FG:${slip.slipNo}`);
                                setSelectedSlipForDetails(slip);
                              }}
                              className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                              <span>Details</span>
                            </button>
                            {currentUser.role === 'SUPER_ADMIN' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openSuperAdminDeleteConfirm({
                                    entityType: 'PACKING_SLIP',
                                    key: slip.slipNo,
                                    entityLabel: 'FG Packing Slip',
                                    title: `Delete Packing Slip ${slip.slipNo}`,
                                    cascadeItems: ['Packing Slip & Box QR', 'Linked Billing Invoice & Gate Outwards']
                                  })
                                }
                                className="h-8 w-8 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                                title="Super Admin Cascade Delete Packing Slip"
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

      {/* MODAL 1: 2-STEP PACK & GENERATE BOX QR STICKERS */}
      {activePackGroupId && (() => {
        const group = groupedByOqcReport.find(g => g.releaseId === activePackGroupId);
        if (!group && generatedPayloads.length === 0) return null;

        const isRowSelected = (key: string) => selectedPackRowKeys[key] !== false;
        const rows = group ? group.rows : [];
        const selectedRows = rows.filter(r => isRowSelected(r.rowKey));
        const validRows = selectedRows.filter(r => getPackQty(r) > 0 && getPcsPerBox(r) > 0);
        const totalCalculatedBoxes = validRows.reduce((s, r) => s + Math.ceil(getPackQty(r) / getPcsPerBox(r)), 0);

        const handleConfirmPackAndQr = (e: React.FormEvent) => {
          e.preventDefault();
          if (packModalStep !== 1 || validRows.length === 0) return;

          const allPayloads: BoxLabelItem[] = [];
          validRows.forEach(r => {
            const qtyToPack = getPackQty(r);
            const boxCap = getPcsPerBox(r);
            const fullBoxes = Math.floor(qtyToPack / boxCap);
            const rem = qtyToPack % boxCap;
            const totalBoxes = rem > 0 ? fullBoxes + 1 : fullBoxes;
            const startNum = getNextBoxCounterRange(totalBoxes);
            const endNum = startNum + totalBoxes - 1;
            setCurrentMasterCounter(endNum);

            const rangeLabel =
              startNum === endNum
                ? `PK-BOX-${String(startNum).padStart(4, '0')}`
                : `PK-BOX-${String(startNum).padStart(4, '0')} – PK-BOX-${String(endNum).padStart(4, '0')}`;

            for (let i = 0; i < totalBoxes; i++) {
              const boxQty = i < fullBoxes ? boxCap : rem;
              const globalNum = startNum + i;
              allPayloads.push({
                globalBoxNumber: globalNum,
                boxSerialText: `PK-BOX-${String(globalNum).padStart(4, '0')}`,
                orderBoxIndex: i + 1,
                totalOrderBoxes: totalBoxes,
                boxQty,
                totalLotQty: qtyToPack,
                customer: r.customer,
                woNo: r.jobCardNo,
                partCode: r.partCode,
                partDescription: r.partDescription,
                color: r.color,
                paintBatch: r.paintBatch,
                painter: r.painter,
                packedBy: currentUser?.name || 'Packing Team',
                packedDate: new Date().toLocaleDateString('en-GB'),
                plant: r.plant
              });
            }

            packOqcClearedItem({
              releaseId: r.releaseId,
              jobCardNo: r.jobCardNo,
              woNo: r.woNo,
              assignmentId: r.assignmentId,
              customer: r.customer,
              partCode: r.partCode,
              partDescription: r.partDescription,
              color: r.color,
              plant: r.plant,
              packQty: qtyToPack,
              pcsPerBox: boxCap,
              totalBoxes,
              boxSerialRange: rangeLabel,
              painter: r.painter,
              paintBatch: r.paintBatch,
              packedBy: currentUser?.name || 'Packing Team'
            });
          });

          clearFormDraft('packing::edits');
          setGeneratedPayloads(allPayloads);
          setPreviewBoxIdx(0);
          setPackModalStep(2);
          showTimedToast(`Packed ${validRows.length} Model(s) into ${allPayloads.length} Box QR label(s).`);
        };

        const activePreviewBox = generatedPayloads[previewBoxIdx] || generatedPayloads[0];

        return (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-none">
            <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] shadow-2xl border-0 sm:border sm:border-[#ececec] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 relative text-xs">
              <form onSubmit={handleConfirmPackAndQr} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                {/* Sticky Editorial Header */}
                <div className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 pt-4 pb-3 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                          PACKING &amp; BOX QR
                        </span>
                        {group && (
                          <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                            {group.reportNo}
                          </span>
                        )}
                      </div>
                      <h2 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                        Box Splitting &amp; QR Traceability Labels
                      </h2>
                      <p className="text-[11px] text-[#777b86] truncate mt-0.5">
                        {group ? `${group.customer} • ${group.jobCardNo} • ${group.totalReadyPcs.toLocaleString('en-IN')} Pcs` : 'Box QR Stickers Ready'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActivePackGroupId(null)}
                      className="w-8 h-8 rounded-full bg-[#f4f4f6] hover:bg-[#ececee] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                      title="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Connected 2-Pill Stepper */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
                    {[
                      { num: 1 as const, label: 'Box Split & Qty' },
                      { num: 2 as const, label: 'Box QR & Print' }
                    ].map(s => {
                      const isActive = packModalStep === s.num;
                      const isBlocked = s.num === 2 && generatedPayloads.length === 0;
                      return (
                        <button
                          key={s.num}
                          type="button"
                          disabled={isBlocked}
                          onClick={() => {
                            if (!isBlocked) setPackModalStep(s.num);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition flex items-center justify-center gap-2 ${
                            isActive
                              ? 'bg-white text-[#17191c] border border-[#ececec] shadow-2xs'
                              : isBlocked
                              ? 'text-[#a3a6af] cursor-not-allowed'
                              : 'text-[#777b86] hover:text-[#17191c] cursor-pointer'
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

                {/* Scroll Body */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
                  {packModalStep === 1 && group && (
                    <div className="space-y-3.5 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[#777b86]">
                        <span>
                          Models: <strong className="font-mono text-[#17191c]">{validRows.length}/{rows.length}</strong> • Est. Boxes:{' '}
                          <strong className="font-mono text-[#8a6521]">{totalCalculatedBoxes} Boxes</strong>
                        </span>
                        <span className="font-mono text-[10.5px]">
                          Next Serial: PK-BOX-{String(currentMasterCounter + 1).padStart(4, '0')}
                        </span>
                      </div>

                      <div className="max-h-[420px] sm:max-h-[340px] overflow-y-auto overscroll-contain space-y-3 pr-0.5">
                        {rows.map(r => {
                          const packQty = getPackQty(r);
                          const boxCap = getPcsPerBox(r);
                          const boxesCount = packQty > 0 ? Math.ceil(packQty / boxCap) : 0;
                          const checked = isRowSelected(r.rowKey);

                          return (
                            <div
                              key={r.rowKey}
                              className={`rounded-[18px] border p-4 space-y-3 transition ${
                                checked ? 'bg-white border-[#ececec]' : 'bg-[#fafafb] border-[#ececec] opacity-65'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {rows.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedPackRowKeys(prev => ({ ...prev, [r.rowKey]: !checked }))
                                      }
                                      className={`w-5 h-5 rounded-md border inline-flex items-center justify-center transition cursor-pointer shrink-0 ${
                                        checked
                                          ? 'bg-[#faf3e0] border-[#c09748] text-[#8a6521]'
                                          : 'bg-white border-[#dcdfe4]'
                                      }`}
                                    >
                                      {checked && <Check className="w-3.5 h-3.5" />}
                                    </button>
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-semibold text-xs text-[#17191c] truncate">{r.partDescription}</div>
                                    <div className="text-[11px] text-[#777b86] truncate">
                                      {r.partCode} • <strong className="text-[#8a6521]">{r.color}</strong>
                                    </div>
                                  </div>
                                </div>

                                <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10.5px] font-mono font-bold shrink-0">
                                  Ready: {r.readyToPackQty} Pcs
                                </span>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
                                <div>
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                                    Qty to Pack *
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={r.readyToPackQty}
                                    value={packQty}
                                    onChange={e =>
                                      setPackQtyEdits(prev => ({
                                        ...prev,
                                        [r.rowKey]: Math.min(r.readyToPackQty, Math.max(0, Number(e.target.value) || 0))
                                      }))
                                    }
                                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#f4e5be] focus:bg-white focus:border-[#c09748] font-mono text-xs font-bold text-[#8a6521] outline-none"
                                  />
                                </div>

                                <div>
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                                    Pcs / Box *
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={boxCap}
                                    onChange={e =>
                                      setPcsPerBoxEdits(prev => ({
                                        ...prev,
                                        [r.rowKey]: Math.max(1, Number(e.target.value) || 1)
                                      }))
                                    }
                                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] focus:bg-white focus:border-[#c09748] font-mono text-xs font-bold text-[#17191c] outline-none"
                                  />
                                </div>

                                <div className="col-span-2 sm:col-span-1 px-3 py-2 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] text-center font-mono font-bold text-[#8a6521]">
                                  {boxesCount} Box{boxesCount !== 1 ? 'es' : ''}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {packModalStep === 2 && activePreviewBox && (
                    <div className="space-y-4 animate-in fade-in duration-150">
                      <div className="p-3.5 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-[#8a6521] font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-[#c09748] shrink-0" />
                          <span>
                            {generatedPayloads.length} Box QR sticker(s) allocated &amp; added to FG Store.
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#17191c]">
                          {generatedPayloads[0].boxSerialText}
                          {generatedPayloads.length > 1
                            ? ` – ${generatedPayloads[generatedPayloads.length - 1].boxSerialText}`
                            : ''}
                        </span>
                      </div>

                      {generatedPayloads.length > 1 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                          {generatedPayloads.map((b, idx) => (
                            <button
                              key={b.boxSerialText}
                              type="button"
                              onClick={() => setPreviewBoxIdx(idx)}
                              className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold border transition cursor-pointer shrink-0 ${
                                idx === previewBoxIdx
                                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                                  : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:text-[#17191c]'
                              }`}
                            >
                              Box {b.orderBoxIndex} ({b.boxQty})
                            </button>
                          ))}
                        </div>
                      )}

                      <BoxQrStickerPreview box={activePreviewBox} />
                    </div>
                  )}
                </div>

                {/* Sticky 1-Row Footer */}
                <div className="shrink-0 bg-[#fafafb] border-t border-[#ececec] px-4 sm:px-6 py-3 flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <button
                      key="pack-close-btn"
                      type="button"
                      onClick={() => setActivePackGroupId(null)}
                      className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                    >
                      {packModalStep === 2 ? 'Done' : 'Cancel'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {packModalStep === 1 ? (
                      <button
                        key="pack-confirm-btn"
                        type="submit"
                        disabled={validRows.length === 0}
                        className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-45 text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#c09748]" />
                        <span>Pack &amp; Generate Box QR</span>
                      </button>
                    ) : (
                      <>
                        <button
                          key="pack-thermal-btn"
                          type="button"
                          onClick={() =>
                            generateMultiBoxThermalLabelPDF(
                              generatedPayloads,
                              `${generatedPayloads[0]?.woNo || 'PACK'}_QR_THERMAL`
                            )
                          }
                          className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                        >
                          <FileDown className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>Thermal 65×95</span>
                        </button>
                        <button
                          key="pack-a4-btn"
                          type="button"
                          onClick={() =>
                            generateA4SheetBoxLabelsPDF(
                              generatedPayloads,
                              `${generatedPayloads[0]?.woNo || 'PACK'}_QR_A4`
                            )
                          }
                          className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                        >
                          <Layers className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>A4 9-Up QR PDF</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL 2: REPRINT & LIVE BOX QR PREVIEW MODAL */}
      {labelTargetSlip && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-none">
          <div className="bg-white w-full h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl rounded-none sm:rounded-[24px] shadow-2xl border-0 sm:border sm:border-[#ececec] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 relative text-xs">
            {/* Sticky Editorial Header */}
            <div className="shrink-0 bg-white border-b border-[#ececec] px-4 sm:px-6 pt-4 pb-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono font-bold uppercase tracking-wider">
                    BOX QR STICKERS
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] text-[10px] font-mono font-semibold">
                    {labelTargetSlip.slipNo}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-serif text-[#17191c] font-normal tracking-tight truncate">
                  {labelTargetSlip.model || labelTargetSlip.partCode} ({labelTargetSlip.color})
                </h2>
                <p className="text-[11px] text-[#777b86] truncate mt-0.5">
                  {labelTargetSlip.customer} • Lot Qty: {(labelTargetSlip.packedOkQty ?? labelTargetSlip.packedQty ?? 0).toLocaleString('en-IN')} Pcs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLabelTargetSlip(null)}
                className="w-8 h-8 rounded-full bg-[#f4f4f6] hover:bg-[#ececee] text-[#777b86] hover:text-[#17191c] flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
              <div className="rounded-[18px] bg-[#fafafb] border border-[#ececec] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#777b86] block mb-1">
                    Pcs Per Box *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={modalPcsPerBox}
                    onChange={e => {
                      setModalPcsPerBox(Math.max(1, parseInt(e.target.value, 10) || 1));
                      setReprintPreviewIdx(0);
                    }}
                    className="w-full px-3.5 py-2 rounded-[14px] bg-white border border-[#dcdfe4] focus:border-[#c09748] font-mono text-xs font-bold outline-none"
                  />
                </div>
                <div className="px-3.5 py-2.5 rounded-[14px] bg-white border border-[#ececec]">
                  <span className="text-[10px] font-bold uppercase text-[#777b86] block">Total Boxes</span>
                  <strong className="font-mono text-sm text-[#8a6521]">{modalCalculatedBoxes.length} Boxes</strong>
                </div>
                <div className="px-3.5 py-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be]">
                  <span className="text-[10px] font-bold uppercase text-[#8a6521] block">Next Serial</span>
                  <strong className="font-mono text-xs text-[#17191c]">
                    PK-BOX-{String(currentMasterCounter + 1).padStart(4, '0')}
                  </strong>
                </div>
              </div>

              {reprintPreviewPayloads.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {reprintPreviewPayloads.map((b, idx) => (
                    <button
                      key={b.boxSerialText}
                      type="button"
                      onClick={() => setReprintPreviewIdx(idx)}
                      className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold border transition cursor-pointer shrink-0 ${
                        idx === reprintPreviewIdx
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          : 'bg-[#fafafb] text-[#777b86] border-[#ececec] hover:text-[#17191c]'
                      }`}
                    >
                      Box {b.orderBoxIndex} ({b.boxQty})
                    </button>
                  ))}
                </div>
              )}

              {(reprintPreviewPayloads[reprintPreviewIdx] || reprintPreviewPayloads[0]) && (
                <BoxQrStickerPreview box={reprintPreviewPayloads[reprintPreviewIdx] || reprintPreviewPayloads[0]} />
              )}
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 bg-[#fafafb] border-t border-[#ececec] px-4 sm:px-6 py-3 flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setLabelTargetSlip(null)}
                className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handlePrintModalLabels('thermal')}
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>Thermal (65×95mm)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintModalLabels('a4')}
                  className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                >
                  <Layers className="w-3.5 h-3.5 text-[#c09748]" />
                  <span>A4 9-Up QR PDF ({modalCalculatedBoxes.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: FG SLIP DETAILS MODAL */}
      {selectedSlipForDetails && (() => {
        const slip = selectedSlipForDetails;
        const okQty = slip.packedOkQty ?? slip.packedQty ?? 0;
        const dispQty = slip.dispatchedQty || 0;
        const fgBal = Math.max(0, okQty - dispQty);
        const linkedRel = findLinkedRelease(slip);
        const pdiCleared = linkedRel?.pdiStatus === 'Cleared for Invoicing';

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedSlipForDetails(null)}
            title="FG Packing Slip & Box QR Traceability"
            refNo={slip.slipNo}
            statusBadge={{
              label: fgBal <= 0 ? 'Dispatched' : pdiCleared ? 'PDI Cleared' : 'In FG Store',
              tone: 'gold'
            }}
            badges={[
              { label: slip.jobCardNo || slip.woNo, tone: 'neutral' },
              { label: pdiCleared ? 'PDI Cleared' : 'Awaiting PDI', tone: 'gold' }
            ]}
            heroSlots={[
              { label: 'FG Balance', value: `${fgBal.toLocaleString('en-IN')} / ${okQty.toLocaleString('en-IN')} Pcs`, mono: true, tone: 'gold' },
              { label: 'Carton Boxes', value: `${slip.totalBoxes || 1} Boxes`, mono: true },
              { label: 'Packed Date', value: slip.date ? formatDateDDMMYYYY(slip.date) : '-', mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Customer', value: slip.customer },
              { label: 'Part & Finish', value: `${slip.partCode} • ${slip.color}` },
              { label: 'Box Serial Range', value: slip.boxNo || '-', mono: true },
              { label: 'Pcs Per Box', value: `${slip.pcsPerBox || okQty} Pcs`, mono: true },
              { label: 'Paint Batch', value: slip.paintBatch || 'BAT-STD', mono: true },
              { label: 'Packed By', value: slip.packedBy || 'Packing Team' }
            ]}
            actions={[
              {
                label: 'Box QR Labels',
                icon: <QrCode className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedSlipForDetails(null);
                  setReprintPreviewIdx(0);
                  setLabelTargetSlip(slip);
                  setModalPcsPerBox(slip.pcsPerBox && slip.pcsPerBox > 0 ? slip.pcsPerBox : Math.min(150, okQty || 1));
                }
              },
              ...(linkedRel
                ? [
                    {
                      label: 'OQC PDF',
                      icon: <Download className="w-3.5 h-3.5" />,
                      variant: 'mist' as const,
                      onClick: () => downloadStandardOqcPdf(linkedRel)
                    }
                  ]
                : []),
              ...(canPerformPdi && linkedRel && !pdiCleared && fgBal > 0
                ? [
                    {
                      label: 'Perform PDI',
                      icon: <ShieldCheck className="w-3.5 h-3.5" />,
                      variant: 'mist' as const,
                      onClick: () => {
                        setSelectedSlipForDetails(null);
                        setPdiModalRelease(linkedRel);
                      }
                    }
                  ]
                : []),
              ...(linkedRel && pdiCleared
                ? [
                    {
                      label: 'PDI PDF',
                      icon: <Printer className="w-3.5 h-3.5" />,
                      variant: 'mist' as const,
                      onClick: () => downloadStandardPdiPdf(linkedRel)
                    }
                  ]
                : []),
              ...(canDispatchFg && fgBal > 0
                ? [
                    {
                      label: 'Dispatch FG',
                      icon: <Truck className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        dispatchFgStockFromPacking(slip.slipNo, fgBal);
                        setSelectedSlipForDetails(null);
                        showTimedToast(`${fgBal} Pcs FG Dispatched (${slip.model}).`);
                      }
                    }
                  ]
                : []),
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete Slip',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'PACKING_SLIP',
                          key: slip.slipNo,
                          entityLabel: 'FG Packing Slip',
                          title: `Delete Packing Slip ${slip.slipNo}`,
                          cascadeItems: ['Packing Slip', 'Linked Billing Invoices & Outwards'],
                          onAfterDelete: () => setSelectedSlipForDetails(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {pdiModalRelease && (
        <PDIModal
          isOpen={Boolean(pdiModalRelease)}
          release={pdiModalRelease}
          onClose={() => setPdiModalRelease(null)}
          onSuccess={() => {
            setPdiModalRelease(null);
            showTimedToast('PDI Cleared & Linked to FG Lot.');
          }}
        />
      )}
    </div>
  );
};
