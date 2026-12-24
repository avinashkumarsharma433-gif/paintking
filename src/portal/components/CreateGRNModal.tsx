import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePortalStore } from '../context/PortalStoreContext';
import { GoodsReceiptNote, GRNLineItem, OrderColorSplit, PlantLocation, getLocalIsoDate } from '../types/portalTypes';
import { matchesPlant, resolveSignerName } from '../utils/portalAuth';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';
import {
  CheckCircle2,
  Download,
  Printer,
  Save,
  X,
  RotateCcw
} from 'lucide-react';
import { OfficialGRNDocument } from './OfficialGRNDocument';
import { downloadStandardGRNPdf, formatDateDDMMYYYY, formatUnitBreakdown } from '../utils/pdfStandardHeader';

interface CreateGRNModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingJob?: any | null;
}

export const CreateGRNModal: React.FC<CreateGRNModalProps> = ({ isOpen, onClose, pendingJob }) => {
  const { addGRN, activePlant, currentUser, materialInwardLogs } = usePortalStore();

  const latestGateInward = materialInwardLogs.find(inw => matchesPlant(inw.plant, activePlant));

  // Success & Duplicate-Guard states after receiving material into store
  const [createdGRN, setCreatedGRN] = useState<GoodsReceiptNote | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const lastOpenedKeyRef = useRef<string>('');

  // 1. Inward & Party Metadata (Pre-filled from Gate & IQC)
  const [grnNo, setGrnNo] = useState<string>(`PK-GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`);
  const [receivedDate, setReceivedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [vehicleNo, setVehicleNo] = useState<string>('');
  const [supplierCustomer, setSupplierCustomer] = useState<string>('');
  const [invoiceChallanNo, setInvoiceChallanNo] = useState<string>('');
  const [invoiceDate, setInvoiceDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [transportName, setTransportName] = useState<string>('');
  const [iqcReportNo, setIqcReportNo] = useState<string>('');

  // 2. Official Signatures (Store Incharge auto-captured from active logged-in user)
  const storeIncharge = currentUser?.name || '';
  const [qualityApprovedBy, setQualityApprovedBy] = useState<string>('');
  const [approvedBy, setApprovedBy] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');

  // Customer Color Splits for Job Cards
  const [colorSplits, setColorSplits] = useState<OrderColorSplit[]>([]);

  // Line Items with editable Actual Received Qty
  const [items, setItems] = useState<GRNLineItem[]>([]);

  const openKey = `${pendingJob?.reportNo || ''}__${pendingJob?.inwardSrNo || ''}__${pendingJob?.invoiceChallanNo || pendingJob?.challanNo || ''}`;
  const grnDraftKey = `create_grn::${openKey || 'default'}`;

  // Auto populate all fields ONLY when modal opens for a new pending IQC lot (never wipe createdGRN mid-save)
  useEffect(() => {
    if (!isOpen) {
      lastOpenedKeyRef.current = '';
      setIsSubmitting(false);
      setSubmitError(null);
      return;
    }

    if (lastOpenedKeyRef.current === openKey) return;
    lastOpenedKeyRef.current = openKey;

    setCreatedGRN(null);
    setIsSubmitting(false);
    setSubmitError(null);

      const savedDraft = readFormDraft<{
        receivedDate: string;
        vehicleNo: string;
        transportName: string;
        remarks: string;
        items: GRNLineItem[];
        colorSplits: OrderColorSplit[];
      }>(grnDraftKey);

      const genGrnNo = `PK-GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      setGrnNo(genGrnNo);
      setReceivedDate(savedDraft?.receivedDate || new Date().toISOString().split('T')[0]);

      if (pendingJob) {
        setSupplierCustomer(pendingJob.vendorCustomer || pendingJob.partyName || '');
        setInvoiceChallanNo(pendingJob.invoiceChallanNo || pendingJob.challanNo || '');
        setVehicleNo(pendingJob.vehicleNo || '');
        setTransportName(pendingJob.transporter || '');
        setInvoiceDate(pendingJob.invoiceChallanDate || pendingJob.challanDate || new Date().toISOString().split('T')[0]);
        setIqcReportNo(pendingJob.reportNo || pendingJob.iqcReportNo || '');
        setRemarks(`IQC Cleared (Report: ${pendingJob.reportNo || pendingJob.iqcReportNo || ''}). Received into store stock.`);
        const inspectorName = resolveSignerName(
          pendingJob.preparedBy || pendingJob.iqcRecord?.inspector,
          currentUser?.name,
          ''
        );
        const verifierName = resolveSignerName(
          pendingJob.verifiedBy || pendingJob.iqcRecord?.verifiedBy,
          inspectorName || currentUser?.name,
          ''
        );
        setQualityApprovedBy(inspectorName);
        setApprovedBy(verifierName);

        if (pendingJob.items && pendingJob.items.length > 0) {
          const usedPartCodes = new Set<string>();
          const mappedItems: GRNLineItem[] = pendingJob.items.map((it: any, i: number) => {
            const itemId = it.id || String(i + 1);
            const invQ = Number(it.challanQty || it.quantity || pendingJob.totalQty || 1000);
            const rejQ = Number(it.rejectQty || 0);
            // Default store received quantity is the full inward/challan quantity minus rejections
            const actQ = invQ - rejQ;
            const okQ = actQ;

            let resolvedPartCode = String(it.partCode || it.itemCode || '').trim();
            if (!resolvedPartCode) {
              const baseCode =
                (it.materialName || pendingJob.partComponent || 'SUBSTRATE')
                  .slice(0, 10)
                  .replace(/[^a-zA-Z0-9]/g, '')
                  .toUpperCase() || 'SUBSTRATE';
              resolvedPartCode =
                pendingJob.items.length > 1 ? `${baseCode}-${String(i + 1).padStart(2, '0')}` : baseCode;
            }
            if (usedPartCodes.has(resolvedPartCode.toUpperCase())) {
              resolvedPartCode = `${resolvedPartCode}-${String(i + 1).padStart(2, '0')}`;
            }
            usedPartCodes.add(resolvedPartCode.toUpperCase());

            return {
              id: itemId,
              partCode: resolvedPartCode,
              partDescription: it.materialName || pendingJob.partDescription || 'Component Substrate',
              invoicedQty: invQ,
              actualReceivedQty: actQ,
              shortExcessQty: actQ - invQ,
              okByIqcQty: okQ,
              rejectionQty: rejQ,
              sampleCheckedQty: Number(it.sampleSize || it.passQty || pendingJob.aqlSampleChecked || 0),
              remark: it.defectDetail || it.notes || 'IQC Cleared',
              supplierBatchNo:
                it.supplierBatchNo ||
                (it.batchNo && String(it.batchNo).trim().toUpperCase() !== 'N/A' ? String(it.batchNo).trim() : '') ||
                (pendingJob ? pendingJob.batchNo || `LOT-${Date.now().toString().slice(-4)}` : ''),
              mfgDate: it.mfgDate || '',
              expiryDate: it.expiryDate || '',
              materialType: it.materialType || (pendingJob.materialCategory === 'Internal Company' ? 'paint' : 'substrate'),
              category: pendingJob.materialCategory === 'Internal Company' ? 'COMPANY_CONSUMABLE' : 'PARTY_MATERIAL',
              uom: it.unit || pendingJob.uom || (pendingJob.materialCategory === 'Internal Company' ? 'Litres' : 'Pcs')
            };
          });

          setItems(mappedItems);

          const totalQ = mappedItems.reduce((acc, curr) => acc + curr.actualReceivedQty, 0);
          setColorSplits([
            { colorName: 'Standard OEM Basecoat', colorCode: 'OEM-01', orderedQty: totalQ, unitRate: 25 }
          ]);
        } else {
          const totQ = Number(pendingJob.totalQty || pendingJob.challanQty) || 1000;
          const rejQ = pendingJob.iqcRecord ? Number(pendingJob.iqcRecord.rejectQty || 0) : 0;
          const actQ = totQ - rejQ;

          setItems([{
            id: '1',
            partCode: (pendingJob.partComponent || 'SUBSTRATE').slice(0, 12).replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'SUBSTRATE',
            partDescription: pendingJob.partDescription || pendingJob.partComponent || 'Raw Substrate',
            invoicedQty: totQ,
            actualReceivedQty: actQ,
            shortExcessQty: actQ - totQ,
            okByIqcQty: actQ,
            rejectionQty: rejQ,
            sampleCheckedQty: Number(pendingJob.aqlSampleChecked || pendingJob.iqcRecord?.passQty || 0),
            remark: 'IQC Cleared',
            supplierBatchNo: pendingJob.batchNo || `LOT-${Date.now().toString().slice(-4)}`,
            mfgDate: '',
            expiryDate: '',
            uom: pendingJob.uom || (pendingJob.materialCategory === 'Internal Company' ? 'Litres' : 'Pcs')
          }]);

          setColorSplits([
            { colorName: 'Standard OEM Basecoat', colorCode: 'OEM-01', orderedQty: actQ, unitRate: 25 }
          ]);
        }
      } else {
        setSupplierCustomer(latestGateInward?.partyName || '');
        setInvoiceChallanNo(latestGateInward?.challanNo || '');
        setVehicleNo(latestGateInward?.vehicleNo || '');
      }
      if (savedDraft) {
        if (savedDraft.vehicleNo !== undefined) setVehicleNo(savedDraft.vehicleNo);
        if (savedDraft.transportName !== undefined) setTransportName(savedDraft.transportName);
        if (savedDraft.remarks !== undefined) setRemarks(savedDraft.remarks);
        if (Array.isArray(savedDraft.items) && savedDraft.items.length > 0) setItems(savedDraft.items);
        if (Array.isArray(savedDraft.colorSplits) && savedDraft.colorSplits.length > 0) setColorSplits(savedDraft.colorSplits);
      }
  }, [isOpen, pendingJob]);

  useEffect(() => {
    if (!isOpen || createdGRN || lastOpenedKeyRef.current !== openKey) return;
    writeFormDraft(grnDraftKey, {
      receivedDate,
      vehicleNo,
      transportName,
      remarks,
      items,
      colorSplits
    });
  }, [isOpen, createdGRN, openKey, grnDraftKey, receivedDate, vehicleNo, transportName, remarks, items, colorSplits]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Total calculations
  const totalInvoicedQty = items.reduce((sum, item) => sum + (Number(item.invoicedQty) || 0), 0);
  const totalActualReceivedQty = items.reduce((sum, item) => sum + (Number(item.actualReceivedQty) || 0), 0);
  const totalShortExcessQty = totalActualReceivedQty - totalInvoicedQty;
  const intakeUnitBreakdown = formatUnitBreakdown(
    items.map(it => ({ quantity: Number(it.actualReceivedQty) || 0, unit: it.uom || 'Pcs' }))
  );
  const totalIntakeLabel = intakeUnitBreakdown.isSingleUnit
    ? `${totalActualReceivedQty.toLocaleString('en-IN')} ${intakeUnitBreakdown.primaryUnit}`
    : `${items.length} Line Items (${intakeUnitBreakdown.multiItemUnitTotals.map(u => `${u.quantity.toLocaleString('en-IN')} ${u.unit}`).join(' + ')})`;
  const isVendorMaterial = pendingJob?.materialCategory === 'Internal Company';
  const partyRoleLabel = isVendorMaterial ? 'Vendor Name' : 'Customer Name';

  const handleUpdateItemActual = (id: string, newActual: number) => {
    setItems(prev => prev.map(it => {
      if (it.id !== id) return it;
      const inv = Number(it.invoicedQty) || 0;
      return {
        ...it,
        actualReceivedQty: newActual,
        shortExcessQty: newActual - inv
      };
    }));
  };

  const handleResetToIqcCount = (id: string) => {
    setItems(prev => prev.map(it => {
      if (it.id !== id) return it;
      const ok = Number(it.okByIqcQty) || Number(it.invoicedQty) || 0;
      return {
        ...it,
        actualReceivedQty: ok,
        shortExcessQty: ok - Number(it.invoicedQty || 0)
      };
    }));
  };

  const resolvedGrnPlant: PlantLocation = (
    pendingJob?.inwardRecord?.plant ||
    pendingJob?.iqcRecord?.plant ||
    latestGateInward?.plant ||
    (activePlant === 'ALL' ? 'Haridwar' : activePlant)
  ) as PlantLocation;

  // Preview object matching GoodsReceiptNote
  const previewGRN: GoodsReceiptNote = {
    docNo: 'Doc No:00',
    revNo: '00',
    revDate: getLocalIsoDate(),
    grnNo,
    date: receivedDate,
    plant: resolvedGrnPlant,
    vehicleNo,
    supplierCustomer,
    invoiceChallanNo,
    invoiceDate,
    receivedDate,
    transporter: transportName,
    items,
    totalQty: totalActualReceivedQty,
    iqcStatus: 'Accepted',
    storeIncharge,
    qualityApprovedBy,
    approvedBy,
    remarks: `${remarks} (Linked IQC: ${iqcReportNo})`,
    sourceIqcReportNo: iqcReportNo,
    colorSplits,
    partCode: items[0]?.partCode || 'SUBSTRATE',
    description: items[0]?.partDescription || 'Raw Parts',
    batchNo: items[0]?.supplierBatchNo || `LOT-${grnNo.slice(-4)}`,
    mfgDate: items[0]?.mfgDate || '',
    expiryDate: items[0]?.expiryDate || '',
    invoicedQty: totalInvoicedQty,
    actualReceivedQty: totalActualReceivedQty,
    totalBoxes: pendingJob?.inwardRecord?.totalBoxes || latestGateInward?.totalBoxes || undefined,
    monthlyLotNo: pendingJob?.inwardRecord?.monthlyLotNo || latestGateInward?.monthlyLotNo || undefined,
    monthlyLotMonth: pendingJob?.inwardRecord?.monthlyLotMonth || latestGateInward?.monthlyLotMonth || undefined
  };

  const handleAcceptAndGenerateGRN = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || createdGRN) return;
    setIsSubmitting(true);
    setSubmitError(null);
    const res = addGRN(previewGRN);
    if (!res.success) {
      setSubmitError(res.error || 'GRN already exists for this Inward.');
      if (res.grn && res.grn.grnNo !== previewGRN.grnNo) {
        setCreatedGRN(res.grn);
      }
      setIsSubmitting(false);
      return;
    }
    clearFormDraft(grnDraftKey);
    setCreatedGRN(res.grn);
    setIsSubmitting(false);
  };

  const modalContent = (
    <div className="fixed inset-0 z-[90000] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden overscroll-none">
      <div className="bg-white w-full h-full sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl rounded-none sm:rounded-[24px] sm:border sm:border-[#ececec] shadow-2xl flex flex-col overflow-hidden overscroll-contain font-sans antialiased text-[#17191c] animate-in zoom-in-95 duration-150">
        {createdGRN ? (
          <>
            {/* STICKY SUCCESS HEADER */}
            <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3.5 bg-white">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c09748] shrink-0" />
                    <span className="text-[11px] font-mono font-bold text-[#8a6521] tracking-wide truncate">
                      {createdGRN.grnNo} • IQC Ref: {createdGRN.sourceIqcReportNo || iqcReportNo || 'Cleared'}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-[22px] font-serif text-[#17191c] font-normal tracking-tight leading-tight truncate">
                    Official GRN Generated &amp; Stocked
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-mono font-bold border bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]">
                    Added to Live Ledger
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0 active:scale-95"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* SCROLLABLE GRN DOCUMENT BODY */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
              <div className="p-3.5 sm:p-4 rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#c09748] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[#17191c]">
                    Material Successfully Received into Store Stock
                  </div>
                  <p className="text-[11px] text-[#777b86] mt-0.5">
                    GRN <strong>{createdGRN.grnNo}</strong> recorded with <strong>{totalIntakeLabel}</strong> in {resolvedGrnPlant} Unit inventory.
                  </p>
                </div>
              </div>

              <div className="p-1.5 sm:p-2 bg-[#fafafb] rounded-[18px] border border-[#ececec] overflow-x-auto">
                <OfficialGRNDocument grn={createdGRN} />
              </div>
            </div>

            {/* STICKY SUCCESS FOOTER */}
            <div className="shrink-0 border-t border-[#ececec] px-4 sm:px-6 py-3 bg-[#fafafb] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-full border border-[#e5e7eb] bg-white hover:bg-gray-50 text-[#777b86] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print GRN</span>
              </button>
              <button
                type="button"
                onClick={() => downloadStandardGRNPdf(createdGRN)}
                className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer shadow-2xs active:scale-95"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleAcceptAndGenerateGRN} className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* 1. COMPACT STICKY EDITORIAL MODAL HEADER */}
            <div className="shrink-0 border-b border-[#ececec] px-4 sm:px-6 py-3.5 bg-white">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c09748] shrink-0" />
                    <span className="text-[11px] font-mono font-bold text-[#8a6521] tracking-wide truncate">
                      {grnNo}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-[22px] font-serif text-[#17191c] font-normal tracking-tight leading-tight truncate">
                    Goods Receipt Note (GRN) Acceptance
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full bg-[#fafafb] hover:bg-[#f2f2f3] text-[#777b86] hover:text-[#17191c] border border-[#ececec] flex items-center justify-center cursor-pointer transition shrink-0 active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 2. SCROLLABLE WORKSPACE BODY */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
              {/* 2A. STANDARD 2-ZONE EDITORIAL SUMMARY */}
              <div className="space-y-2.5">
                <div className="rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
                      {partyRoleLabel}
                    </span>
                    <div className="text-sm font-semibold text-[#17191c] break-words" title={supplierCustomer}>
                      {supplierCustomer || '-'}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5 sm:border-l sm:border-[#f4e5be] sm:pl-4">
                    <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
                      Challan / Inv No.
                    </span>
                    <div className="text-sm font-mono font-bold text-[#17191c] truncate">
                      {invoiceChallanNo || 'N/A'}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5 sm:border-l sm:border-[#f4e5be] sm:pl-4">
                    <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
                      Store Intake Qty
                    </span>
                    <div className={`text-sm font-mono font-bold break-words ${totalShortExcessQty < 0 ? 'text-rose-700' : 'text-[#8a6521]'}`}>
                      {totalIntakeLabel}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5 sm:border-l sm:border-[#f4e5be] sm:pl-4">
                    <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
                      IQC Reference
                    </span>
                    <div
                      className="text-sm font-mono font-bold text-[#8a6521] truncate"
                      title={iqcReportNo || 'IQC Cleared'}
                    >
                      {iqcReportNo || 'IQC Cleared'}
                    </div>
                  </div>
                </div>

                <div className="rounded-[18px] border border-[#ececec] bg-[#fafafb] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
                      Intake Date
                    </span>
                    <div className="text-xs font-mono font-bold text-[#17191c]">
                      {formatDateDDMMYYYY(receivedDate)}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
                      Challan Date
                    </span>
                    <div className="text-xs font-mono font-bold text-[#17191c]">
                      {formatDateDDMMYYYY(invoiceDate)}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
                      Vehicle No.
                    </span>
                    <div className="text-xs font-mono font-bold text-[#17191c] uppercase truncate">
                      {vehicleNo || 'N/A'}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
                      Transporter
                    </span>
                    <div className="text-xs font-semibold text-[#17191c] truncate" title={transportName || 'N/A'}>
                      {transportName || 'N/A'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2B. MATERIAL LINE ITEMS & PHYSICAL INTAKE VERIFICATION (STOCK LEDGER TABLE) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#17191c] uppercase tracking-wider">
                    Material Verification &amp; Intake ({items.length} {items.length === 1 ? 'Item' : 'Items'})
                  </span>
                  <span className="text-[11px] text-[#777b86]">
                    Confirm physical intake count before generating official GRN
                  </span>
                </div>

                {/* Desktop & Tablet Stock-Ledger Style Table */}
                <div className="hidden sm:block border border-[#ececec] rounded-[16px] overflow-hidden bg-white">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[10.5px] sm:text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-[7%] text-center">#</th>
                        <th className="py-2.5 px-3 w-[37%]">MATERIAL / ITEM</th>
                        <th className="py-2.5 px-3 w-[19%] text-right">CHALLAN / IQC OK</th>
                        <th className="py-2.5 px-3 w-[22%] text-right">RECEIVED QTY *</th>
                        <th className="py-2.5 px-3 w-[15%] text-right">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {items.map((item, idx) => {
                        const hasValidCode =
                          Boolean(item.partCode) &&
                          item.partCode.trim().toUpperCase() !== 'N/A';
                        const uomLabel = item.uom || 'Pcs';
                        return (
                          <tr key={item.id || idx} className="hover:bg-[#fafafb] transition-colors align-middle">
                            <td className="py-3 px-3 text-center font-mono text-[#777b86]">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-3 min-w-0">
                              <div className="font-semibold text-xs sm:text-[13px] text-[#17191c] leading-snug break-words">
                                {item.partDescription}
                              </div>
                              {(hasValidCode || Number(item.rejectionQty) > 0) && (
                                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10.5px] font-mono text-[#777b86]">
                                  {hasValidCode && (
                                    <span className="font-bold text-[#8a6521]">{item.partCode}</span>
                                  )}
                                  {Number(item.rejectionQty) > 0 && (
                                    <span className="font-bold text-rose-700">Rej: {item.rejectionQty}</span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="font-mono font-bold text-xs text-[#17191c]">
                                {Number(item.okByIqcQty).toLocaleString('en-IN')} {uomLabel}
                              </div>
                              <div className="font-mono text-[10.5px] text-[#777b86]">
                                Challan: {Number(item.invoicedQty).toLocaleString('en-IN')}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <div className="h-8.5 w-28 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-white focus-within:border-[#c09748] focus-within:ring-2 focus-within:ring-[#c09748]/20 flex items-center gap-1 transition shadow-2xs">
                                  <input
                                    type="number"
                                    min="0"
                                    required
                                    value={item.actualReceivedQty}
                                    onChange={e => handleUpdateItemActual(item.id!, Number(e.target.value))}
                                    className="w-full min-w-0 bg-transparent font-mono font-bold text-xs text-right text-[#17191c] focus:outline-none"
                                  />
                                  <span className="text-[10.5px] font-medium text-[#777b86] shrink-0">
                                    {uomLabel}
                                  </span>
                                </div>
                              </div>
                              {item.actualReceivedQty !== item.okByIqcQty && (
                                <div className="mt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleResetToIqcCount(item.id!)}
                                    className="text-[10px] text-[#8a6521] hover:underline font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" />
                                    <span>Reset ({item.okByIqcQty})</span>
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${
                                item.shortExcessQty < 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                              }`}>
                                {item.shortExcessQty > 0
                                  ? `+${item.shortExcessQty} Excess`
                                  : item.shortExcessQty === 0
                                    ? '✓ Match'
                                    : `${item.shortExcessQty} Short`}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[#fafafb] border-t border-[#dcdfe4] font-bold text-xs">
                      <tr>
                        <td colSpan={2} className="py-2.5 px-3 text-right text-[11px] uppercase tracking-wider text-[#17191c]">
                          Consolidated Store Intake
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#777b86]">
                          Challan: {totalInvoicedQty.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#8a6521]">
                          {totalIntakeLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                            totalShortExcessQty < 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          }`}>
                            {totalShortExcessQty > 0
                              ? `+${totalShortExcessQty}`
                              : totalShortExcessQty === 0
                                ? '100% Match'
                                : `${totalShortExcessQty} Short`}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile Cards (<640px) */}
                <div className="sm:hidden space-y-2.5">
                  {items.map((item, idx) => {
                    const hasValidCode =
                      Boolean(item.partCode) &&
                      item.partCode.trim().toUpperCase() !== 'N/A';
                    const uomLabel = item.uom || 'Pcs';
                    return (
                      <div key={item.id || idx} className="bg-[#fafafb] rounded-[16px] border border-[#ececec] p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#17191c] leading-snug">
                              {idx + 1}. {item.partDescription}
                            </div>
                            {hasValidCode && (
                              <div className="text-[10.5px] font-mono font-bold text-[#8a6521] mt-0.5">{item.partCode}</div>
                            )}
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0 ${
                            item.shortExcessQty < 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          }`}>
                            {item.shortExcessQty > 0
                              ? `+${item.shortExcessQty} Excess`
                              : item.shortExcessQty === 0
                                ? '✓ Match'
                                : `${item.shortExcessQty} Short`}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#777b86]">
                          <span>Challan: <strong className="text-[#17191c]">{Number(item.invoicedQty).toLocaleString('en-IN')}</strong></span>
                          <span>IQC OK: <strong className="text-[#17191c]">{Number(item.okByIqcQty).toLocaleString('en-IN')} {uomLabel}</strong></span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#ececec]">
                          <div className="text-[10.5px] font-mono font-semibold text-[#777b86] uppercase">
                            Received Qty *
                          </div>
                          <div className="flex items-center gap-1.5">
                            {item.actualReceivedQty !== item.okByIqcQty && (
                              <button
                                type="button"
                                onClick={() => handleResetToIqcCount(item.id!)}
                                className="text-[10px] text-[#8a6521] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <RotateCcw className="w-2.5 h-2.5" /> Reset
                              </button>
                            )}
                            <div className="h-8.5 w-28 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-white flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                required
                                value={item.actualReceivedQty}
                                onChange={e => handleUpdateItemActual(item.id!, Number(e.target.value))}
                                className="w-full min-w-0 bg-transparent font-mono font-bold text-xs text-right text-[#17191c] focus:outline-none"
                              />
                              <span className="text-[10px] text-[#777b86] shrink-0">{uomLabel}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2C. INTAKE REMARKS */}
              <div className="rounded-[18px] border border-[#ececec] bg-[#fafafb] p-4 space-y-1.5 text-xs">
                <label className="block text-[10.5px] font-bold text-[#17191c] uppercase tracking-wider font-mono">
                  Intake Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  placeholder="e.g. Physical count matches challan. Stored safely."
                  className="w-full h-10 px-3 rounded-[12px] border border-[#dcdfe4] text-xs text-[#17191c] bg-white focus:outline-none focus:ring-2 focus:ring-[#c09748]/20 focus:border-[#c09748] transition shadow-2xs"
                />
              </div>

              {submitError && (
                <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {submitError}
                </div>
              )}
            </div>

            {/* 3. STICKY EDITORIAL ACTION FOOTER */}
            <div className="shrink-0 border-t border-[#ececec] px-4 sm:px-6 py-3 bg-[#fafafb] flex items-center justify-end gap-2.5">
              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-full bg-white hover:bg-gray-50 text-[#777b86] border border-[#e5e7eb] text-xs font-semibold cursor-pointer transition active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || Boolean(createdGRN)}
                  className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] disabled:opacity-50 text-[#8a6521] border border-[#f4e5be] font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-95 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 text-[#8a6521]" />
                  <span>{isSubmitting ? 'Generating GRN...' : 'Accept & Generate GRN'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
