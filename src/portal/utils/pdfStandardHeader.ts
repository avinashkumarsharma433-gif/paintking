import { jsPDF } from 'jspdf';
import { JobCard, BillingInvoice, MaterialInwardRecord, MaterialOutwardRecord, IQCInspectionRecord, GoodsReceiptNote, FPARecord, FPAVisualCheckRow, IPQCRecord, MaterialRequisitionNote, FinalQualityRelease, ProductionOfferingReport, PackingSlipRecord, PainterAssignment, AssignmentMaterialLog, StockBatch, PaintMixingRecord, PlantLocation, HRLeaveRecord, computeIqcSamplingSummary, formatIqcPercent } from '../types/portalTypes';
import { PAINTKING_LOGO_BASE64 } from './paintkingLogoBase64';
import { stripPainterBadge, resolveSignerName } from './portalAuth';

export const TABLE_BORDER_COLOR = [180, 185, 195] as const;
export const TABLE_LINE_WIDTH = 0.45;

export function numberToWordsINR(num: number): string {
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ',
    'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ',
    'Seventeen ', 'Eighteen ', 'Nineteen ',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const rounded = Math.max(0, Math.round(num));
  if (rounded === 0) return 'Zero Rupees Only';
  if (rounded.toString().length > 9) return `Rupees ${rounded.toLocaleString('en-IN')} Only`;

  const n = ('000000000' + rounded).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return `Rupees ${rounded.toLocaleString('en-IN')} Only`;

  const pairWords = (pair: string) => a[Number(pair)] || `${b[Number(pair[0])]} ${a[Number(pair[1])]}`;
  let str = '';
  str += Number(n[1]) !== 0 ? `${pairWords(n[1])}Crore ` : '';
  str += Number(n[2]) !== 0 ? `${pairWords(n[2])}Lakh ` : '';
  str += Number(n[3]) !== 0 ? `${pairWords(n[3])}Thousand ` : '';
  str += Number(n[4]) !== 0 ? `${pairWords(n[4])}Hundred ` : '';
  str += Number(n[5]) !== 0 ? `${str ? 'and ' : ''}${pairWords(n[5])}Rupees Only` : 'Rupees Only';
  return str.replace(/\s+/g, ' ').trim();
}

export interface StandardPdfHeaderOptions {
  docTitle?: string;       // e.g. 'TAX INVOICE', 'DELIVERY CHALLAN', 'GATE INWARD PASS'
  docNumber?: string;      // e.g. 'INV-2026-081', 'INW-2026-145'
  date?: string;           // e.g. '2026-09-15'
  plant?: string;          // e.g. 'Haridwar Unit', 'Vasai Unit'
  badgeText?: string;      // e.g. 'ORIGINAL FOR RECIPIENT', 'GATE VERIFIED'
  docSubtitle?: string;    // e.g. 'SEC 31 CGST ACT' or 'RULE 55 CGST RULES'
}

/**
 * Standard Company Header across ALL PaintKing PDFs
 * Updated Layout:
 * - Top thick line REMOVED
 * - Left side: Official PAINT KING Logo
 * - Right side: Business Name "PAINTKING", GST, Phone, Email, Website (right-aligned)
 * - Clean subtle divider rule
 */
export const drawStandardPdfHeader = (
  doc: jsPDF,
  _options?: StandardPdfHeaderOptions
): number => {
  // 1. Left Side: Official PaintKing Logo (w: 42mm, h: 14.5mm)
  try {
    doc.addImage(PAINTKING_LOGO_BASE64, 'PNG', 14, 7, 42, 14.5);
  } catch (err) {
    console.warn('Could not render logo in PDF, using text fallback', err);
  }

  // 2. Right Side: Company Details shifted to the Right (align: 'right' at x: 196mm)
  // Business Name (Just "PAINTKING", no "Surface Solutions")
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(23, 25, 28); // Charcoal #17191c
  doc.text('PAINTKING', 196, 11, { align: 'right' });

  // Line 1: GSTIN & Phone Number
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 105, 115);
  doc.text('GSTIN: 05AABCP9912K1Z4 • Phone: +91 9594591313', 196, 16, { align: 'right' });

  // Line 2: Email & Official Website
  doc.text('Email: info@paintking.in • Website: www.paintking.in', 196, 20.2, { align: 'right' });

  // 3. Clean Single Divider Line below header (y: 25mm)
  doc.setDrawColor(225, 225, 225);
  doc.setLineWidth(0.3);
  doc.line(14, 25, 196, 25);

  // Return safe starting Y position for document body
  return 28;
};

/**
 * Standardized Company Footer across ALL PaintKing PDFs
 */
export const drawStandardPdfFooter = (
  doc: jsPDF,
  pageNo: number = 1,
  totalPages: number = 1,
  customNote?: string,
  generatedTimestamp?: string,
  continuedToNextPage?: boolean
): void => {
  // Divider
  doc.setDrawColor(230, 230, 230);
  doc.setLineWidth(0.2);
  doc.line(14, 283, 196, 283);

  // Left Legal Note
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(130, 130, 130);
  doc.text(
    customNote || 'PAINTKING • Computer Generated Official Record • Valid Without Physical Signature',
    14,
    288
  );

  // Right Side: Page Counter & Continued indicator (Stacked neatly, matching subtle color & size)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(130, 130, 130);

  if (continuedToNextPage && pageNo < totalPages) {
    // Top line: Page X of Y
    doc.text(
      `Page ${pageNo} of ${totalPages}`,
      196,
      286.5,
      { align: 'right' }
    );
    // Lower line: continued to next page... (subtle, clean, same font & color)
    doc.text(
      'continued to next page...',
      196,
      290.5,
      { align: 'right' }
    );
  } else {
    doc.text(
      `Page ${pageNo} of ${totalPages}`,
      196,
      288,
      { align: 'right' }
    );
  }

  // Bottom-Left Live Generation Timestamp (directly below current text)
  const timestamp =
    generatedTimestamp ||
    new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(150, 155, 165);
  doc.text(`Generated: ${timestamp}`, 14, 292);
};

/**
 * Standardized PaintKing Date Formatter
 * Converts dates to clean industrial standard: DD-MM-YYYY (e.g. 29-09-2026)
 */
export function formatDateDDMMYYYY(dateStr?: string): string {
  if (!dateStr || dateStr.trim() === '' || dateStr === '-') return '-';
  const cleanStr = dateStr.trim();

  // If already DD-MM-YYYY format: e.g. 29-09-2026
  if (/^\d{2}-\d{2}-\d{4}$/.test(cleanStr)) {
    return cleanStr;
  }

  // If YYYY-MM-DD format: e.g. 2026-09-29
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanStr)) {
    const [y, m, d] = cleanStr.split('-');
    return `${d}-${m}-${y}`;
  }

  // If YYYY/MM/DD format
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(cleanStr)) {
    const [y, m, d] = cleanStr.split('/');
    return `${d}-${m}-${y}`;
  }

  // Try parsing with Date object
  try {
    const d = new Date(cleanStr);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    }
  } catch {
    // fallback
  }

  return cleanStr;
}

export interface UnitBreakdown {
  isSingleUnit: boolean;
  primaryUnit: string;
  totalQty: number;
  totalItemCount: number;
  distinctUnitsCount: number;
  unitSummary: string;
  unitTotals: { unit: string; quantity: number; itemCount: number }[];
  multiItemUnitTotals: { unit: string; quantity: number; itemCount: number }[];
  displayTotal: string;
}

export function formatUnitBreakdown(items?: { quantity: number; unit?: string }[]): UnitBreakdown {
  if (!items || items.length === 0) {
    return {
      isSingleUnit: true,
      primaryUnit: 'Pcs',
      totalQty: 0,
      totalItemCount: 0,
      distinctUnitsCount: 0,
      unitSummary: '0 Pcs',
      unitTotals: [],
      multiItemUnitTotals: [],
      displayTotal: '0 Pcs'
    };
  }

  const unitMap: Record<string, { quantity: number; itemCount: number }> = {};
  let totalQty = 0;

  items.forEach(item => {
    const unit = (item.unit || 'Pcs').trim();
    const qty = Number(item.quantity) || 0;
    totalQty += qty;
    if (!unitMap[unit]) {
      unitMap[unit] = { quantity: 0, itemCount: 0 };
    }
    unitMap[unit].quantity += qty;
    unitMap[unit].itemCount += 1;
  });

  const unitTotals = Object.entries(unitMap).map(([unit, data]) => ({
    unit,
    quantity: data.quantity,
    itemCount: data.itemCount
  }));
  const multiItemUnitTotals = unitTotals.filter(u => u.itemCount > 1);
  const distinctUnitsCount = unitTotals.length;
  const isSingleUnit = distinctUnitsCount <= 1;
  const primaryUnit = isSingleUnit && unitTotals[0] ? unitTotals[0].unit : 'Mixed';

  const unitSummary = unitTotals.map(u => `${u.quantity.toLocaleString('en-IN')} ${u.unit}`).join(', ');
  const displayTotal = isSingleUnit
    ? `${totalQty.toLocaleString('en-IN')} ${primaryUnit}`
    : unitTotals.map(u => `${u.quantity.toLocaleString('en-IN')} ${u.unit}`).join(' • ');

  return {
    isSingleUnit,
    primaryUnit,
    totalQty,
    totalItemCount: items.length,
    distinctUnitsCount,
    unitSummary,
    unitTotals,
    multiItemUnitTotals,
    displayTotal
  };
}

interface PdfProofPhotoItem {
  label: string;
  dataUrl: string;
}

const fetchImageAsDataUrl = async (url: string): Promise<string | undefined> => {
  if (!url) return undefined;
  if (url.startsWith('data:image/')) return url;
  if (!/^https?:\/\//i.test(url)) return undefined;

  try {
    // Request JPEG directly when fetching from Cloudinary so jsPDF embeds cleanly without WebP issues
    const normalizedUrl =
      url.includes('res.cloudinary.com') && url.includes('/upload/') && !url.includes('/upload/f_jpg')
        ? url.replace('/upload/', '/upload/f_jpg,q_85/')
        : url;

    const response = await fetch(normalizedUrl, { mode: 'cors' });
    if (!response.ok) return undefined;
    const blob = await response.blob();
    return await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' && reader.result.startsWith('data:image/') ? reader.result : undefined);
      };
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
};

const getValidProofPhotosAsync = async (
  items: Array<{ label: string; dataUrl?: string }>
): Promise<PdfProofPhotoItem[]> => {
  const resolved = await Promise.all(
    items.map(async (item) => {
      const dataUrl = await fetchImageAsDataUrl(item.dataUrl || '');
      return dataUrl ? { label: item.label, dataUrl } : null;
    })
  );
  return resolved.filter((item): item is PdfProofPhotoItem => item !== null);
};

const appendProofPhotosPage = (
  doc: jsPDF,
  heading: string,
  metaLine: string,
  photos: PdfProofPhotoItem[],
  footerTitle: string,
  timestamp: string,
  showPageNum: boolean
): void => {
  if (photos.length === 0) return;

  doc.addPage();
  const startY = drawStandardPdfHeader(doc);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(23, 25, 28);
  doc.text(heading, 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(138, 101, 33);
  doc.text(metaLine, 196, startY + 5, { align: 'right' });

  const containerTop = startY + 10;
  const maxFooterY = 272;
  const gapY = 5;
  const usableW = 182;
  const count = Math.min(photos.length, 3);
  const slotH = (maxFooterY - containerTop - gapY * (count - 1)) / count;

  photos.slice(0, 3).forEach((photo, idx) => {
    const boxY = containerTop + idx * (slotH + gapY);
    const headerH = 7.5;

    // Outer card border (PK-OS standard border #b4b9c3, 0.45mm)
    doc.setDrawColor(180, 185, 195);
    doc.setLineWidth(0.45);
    doc.setFillColor(255, 255, 255);
    doc.rect(14, boxY, usableW, slotH, 'FD');

    // Light grey card header (#f2f2f3) with bold charcoal label
    doc.setFillColor(242, 242, 243);
    doc.rect(14, boxY, usableW, headerH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(23, 25, 28);
    doc.text(photo.label.toUpperCase(), 17.5, boxY + 5.1);

    // Aspect-fit compressed image inside inner padding box
    const innerPad = 3;
    const availW = usableW - innerPad * 2;
    const availH = slotH - headerH - innerPad * 2;
    const imgOriginX = 14 + innerPad;
    const imgOriginY = boxY + headerH + innerPad;

    try {
      const format = photo.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      const props = doc.getImageProperties(photo.dataUrl);
      const ratio = props.width && props.height ? props.width / props.height : 4 / 3;
      let renderW = availW;
      let renderH = renderW / ratio;
      if (renderH > availH) {
        renderH = availH;
        renderW = renderH * ratio;
      }
      const centeredX = imgOriginX + (availW - renderW) / 2;
      const centeredY = imgOriginY + (availH - renderH) / 2;
      doc.addImage(photo.dataUrl, format, centeredX, centeredY, renderW, renderH);
    } catch {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(119, 123, 134);
      doc.text('Proof image preview attached in portal record (unsupported bitmap encoding for PDF canvas).', imgOriginX, imgOriginY + 8);
    }
  });

  drawStandardPdfFooter(doc, 2, 2, footerTitle, timestamp, showPageNum);
};

/**
 * Generates and downloads the Official Gate Inward Pass PDF
 */
export const downloadStandardGateInwardPdf = (item: MaterialInwardRecord): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Standard Header
  const startY = drawStandardPdfHeader(doc);

  // Document Title Bar (Clear & Professional)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(23, 25, 28);
  doc.text('GATE INWARD VERIFICATION PASS', 14, startY + 5);

  // Status Badge / Reference on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  if (item.grnNo && !item.grnNo.includes('Pending')) {
    doc.setTextColor(34, 139, 34);
    doc.text(`GRN: ${item.grnNo}`, 196, startY + 5, { align: 'right' });
  } else {
    doc.setTextColor(192, 151, 72);
    doc.text('STATUS: GATE VERIFIED (PENDING STORE GRN)', 196, startY + 5, { align: 'right' });
  }

  // Section 1: Inward & Vehicle Metadata Grid (3 Structured Rows)
  const metaY = startY + 8;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, 44, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  // Helper to draw clean standardized label-value pairs with exact typographic hierarchy
  // Main Title (Label) = Black #17191c, Bold
  // Content (Value) = Grey #777b86 / (100, 105, 115), Normal
  // Wraps up to 2 lines max, truncating with '...' if longer than 2 lines
  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    // 1. Top Title / Label: Deep Dark Black (#17191c), Bold uppercase (7.0pt)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    // 2. Content / Data Value: Clear Slate Grey (100, 105, 115), regular weight (8.0pt)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(100, 105, 115);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      // More than 2 lines: render line 1 and truncated line 2 with ellipsis
      doc.text(allLines[0], x, valueY - 1.2);
      let line2 = allLines[1];
      while (line2.length > 0 && doc.getTextWidth(line2 + '...') > maxWidth) {
        line2 = line2.slice(0, -1);
      }
      doc.text(line2 + '...', x, valueY + 2.2);
    }
  };

  // Row 1: INWARD SR NO. | CHALLAN DATE | RECEIVING DATE (AT GATE)
  drawMetaField('INWARD SR NO.', item.srNo, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('CHALLAN DATE', formatDateDDMMYYYY(item.challanDate || item.date), metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('RECEIVING DATE (AT GATE)', formatDateDDMMYYYY(item.receivingDate || item.date), metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: CHALLAN / DC NUMBER | CUSTOMER / VENDOR NAME | TRANSPORTER NAME
  drawMetaField('CHALLAN / DC NUMBER', item.challanNo || 'N/A', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField(item.materialCategory === 'Internal Company' ? 'VENDOR NAME' : 'CUSTOMER NAME', item.partyName || '-', metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('TRANSPORTER NAME', item.transporter || 'N/A', metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: VEHICLE NUMBER | OWNERSHIP | PLANT LOCATION
  const matCategoryLabel = item.materialCategory === 'Internal Company' || item.items?.some(i => i.category === 'COMPANY_CONSUMABLE' || i.materialType === 'paint')
    ? 'Vendor'
    : 'Customer';
  drawMetaField('VEHICLE NUMBER', item.vehicleNo || 'N/A', metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('MATERIAL OWNERSHIP', matCategoryLabel, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('PLANT LOCATION', item.plant || 'Vapi Main Plant', metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  // Section 2: Material Line Items Table (Adaptive Column Widths & Dynamic Multi-Line Row Heights)
  let currentPage = 1;
  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45; // Uniform line thickness matching vertical grid
  const BASE_ROW_HEIGHT = 6.0; // Compact 6.0mm rows
  const HEADER_HEIGHT = 6.5;
  const FOOTER_RESERVED_Y = 275;
  const SIGNATURE_BLOCK_HEIGHT = 44;

  const items = item.items && item.items.length > 0
    ? item.items
    : [{ id: '1', materialName: item.descriptionOfMaterial || 'Material', quantity: item.quantity || 1, unit: item.unit || 'Pcs' }];

  const breakdown = formatUnitBreakdown(items);

  // Check if any line item has a filled Item / Part Code
  const hasItemCode = items.some(it => (it as any).itemCode && (it as any).itemCode.trim().length > 0);

  // --- DYNAMIC ADAPTIVE COLUMN CALCULATION ---
  // Available total table width = 196 - 14 = 182mm
  const srColWidth = items.length > 99 ? 18 : 14;
  const itemCodeColWidth = 30; // Clean dedicated column when item codes are present
  
  // Calculate max string length for Quantity and Unit to keep them minimal and maximize Item Name width
  let maxQtyLen = 4;
  let maxUnitLen = 4;
  items.forEach(it => {
    const qLen = String(it.quantity).length;
    if (qLen > maxQtyLen) maxQtyLen = qLen;
    const uLen = (it.unit || 'Pcs').length;
    if (uLen > maxUnitLen) maxUnitLen = uLen;
  });

  const qtyColWidth = Math.min(30, Math.max(20, maxQtyLen * 3.2 + 8));
  const unitColWidth = Math.min(26, Math.max(16, maxUnitLen * 2.8 + 6));
  
  let colX: number[] = [];
  let colSrCenterX = 0;
  let colItemCodeCenterX = 0;
  let colDescStartX = 0;
  let colQtyCenterX = 0;
  let colUnitCenterX = 0;
  let descColWidth = 0;

  if (hasItemCode) {
    descColWidth = 182 - (srColWidth + itemCodeColWidth + qtyColWidth + unitColWidth);
    colX = [
      14,
      14 + srColWidth,
      14 + srColWidth + itemCodeColWidth,
      14 + srColWidth + itemCodeColWidth + descColWidth,
      14 + srColWidth + itemCodeColWidth + descColWidth + qtyColWidth,
      196
    ];
    colSrCenterX = (colX[0] + colX[1]) / 2;
    colItemCodeCenterX = (colX[1] + colX[2]) / 2;
    colDescStartX = colX[2] + 3;
    colQtyCenterX = (colX[3] + colX[4]) / 2;
    colUnitCenterX = (colX[4] + colX[5]) / 2;
  } else {
    descColWidth = 182 - (srColWidth + qtyColWidth + unitColWidth);
    colX = [
      14,
      14 + srColWidth,
      14 + srColWidth + descColWidth,
      14 + srColWidth + descColWidth + qtyColWidth,
      196
    ];
    colSrCenterX = (colX[0] + colX[1]) / 2;
    colDescStartX = colX[1] + 3;
    colQtyCenterX = (colX[2] + colX[3]) / 2;
    colUnitCenterX = (colX[3] + colX[4]) / 2;
  }

  const drawTableHeader = (y: number) => {
    // Fill Header Background with clean light grey #f2f2f3
    doc.setFillColor(242, 242, 243);
    doc.rect(14, y, 182, HEADER_HEIGHT, 'F');

    // Header top and bottom border lines
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, y, 196, y);
    doc.line(14, y + HEADER_HEIGHT, 196, y + HEADER_HEIGHT);

    doc.setTextColor(23, 25, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('SR NO.', colSrCenterX, y + 4.5, { align: 'center' });
    if (hasItemCode) {
      doc.text('ITEM / PART CODE', colItemCodeCenterX, y + 4.5, { align: 'center' });
    }
    doc.text('DESCRIPTION OF MATERIAL', colDescStartX, y + 4.5);
    doc.text('QUANTITY', colQtyCenterX, y + 4.5, { align: 'center' });
    doc.text('UNIT', colUnitCenterX, y + 4.5, { align: 'center' });
  };

  const drawTableVerticalLines = (headerStartY: number, endY: number) => {
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);

    // 1. Inner vertical column lines across entire table including header
    colX.slice(1, -1).forEach(x => {
      doc.line(x, headerStartY, x, endY);
    });

    // 2. Outer Table Frame (Top, Left, Right)
    doc.line(14, headerStartY, 196, headerStartY); // Top border above header
    doc.line(14, headerStartY, 14, endY);           // Outer Left border
    doc.line(196, headerStartY, 196, endY);         // Outer Right border
  };

  let currentY = metaY + 50;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 25, 28);
  doc.text('MATERIAL LINE ITEMS BREAKDOWN', 14, currentY);

  currentY += 4;
  let pageTableStartY = currentY;
  drawTableHeader(currentY);
  currentY += HEADER_HEIGHT;

  items.forEach((row, idx) => {
    // Measure Description lines
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    const itemText = row.materialName || '';
    const descLines = doc.splitTextToSize(itemText, descColWidth - 6);
    const lineCount = Math.max(1, descLines.length);
    const currentRowHeight = lineCount > 1 
      ? Math.max(BASE_ROW_HEIGHT, lineCount * 3.6 + 2.4)
      : BASE_ROW_HEIGHT;

    // If next row would exceed printable area, close current page and create new page
    if (currentY + currentRowHeight > FOOTER_RESERVED_Y) {
      drawTableVerticalLines(pageTableStartY, currentY);

      doc.addPage();
      currentPage++;

      const nextStartY = drawStandardPdfHeader(doc);
      currentY = nextStartY + 6;
      pageTableStartY = currentY;
      drawTableHeader(currentY);
      currentY += HEADER_HEIGHT;
    }

    // Alternating zebra stripe
    if (idx % 2 === 0) {
      doc.setFillColor(255, 255, 255);
    } else {
      doc.setFillColor(235, 238, 244);
    }
    doc.rect(14, currentY, 182, currentRowHeight, 'F');

    // Horizontal line with robust thickness matching vertical
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + currentRowHeight, 196, currentY + currentRowHeight);

    // Text Vertical Alignment calculation
    const textBaseY = lineCount === 1 ? currentY + 4.1 : currentY + 3.8;

    doc.setTextColor(23, 25, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(String(idx + 1), colSrCenterX, textBaseY, { align: 'center' });

    if (hasItemCode) {
      doc.setFont('helvetica', 'bold');
      doc.text((row as any).itemCode || '-', colItemCodeCenterX, textBaseY, { align: 'center' });
      doc.setFont('helvetica', 'normal');
    }

    // Render multi-line material description cleanly
    doc.text(descLines, colDescStartX, textBaseY);

    // Quantity and Unit vertically aligned
    doc.setFont('helvetica', 'bold');
    doc.text(String(row.quantity), colQtyCenterX, textBaseY, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(row.unit || 'Pcs', colUnitCenterX, textBaseY, { align: 'center' });

    currentY += currentRowHeight;
  });

  // Calculate needed height for summary rows
  let summaryRowsHeight = 0;
  if (breakdown.isSingleUnit) {
    summaryRowsHeight = 7.0;
  } else {
    summaryRowsHeight = (breakdown.multiItemUnitTotals.length * 6.5) + 7.0;
  }

  // If table totals exceed current page, push totals to next page
  if (currentY + summaryRowsHeight > FOOTER_RESERVED_Y) {
    drawTableVerticalLines(pageTableStartY, currentY);
    doc.addPage();
    currentPage++;
    const nextStartY = drawStandardPdfHeader(doc);
    currentY = nextStartY + 6;
    pageTableStartY = currentY;
    drawTableHeader(currentY);
    currentY += HEADER_HEIGHT;
  }

  // Render Table Total Row(s) with distinct darker background so it clearly stands out
  if (breakdown.isSingleUnit) {
    doc.setFillColor(215, 220, 228); // Visibly darker solid total bar
    doc.rect(14, currentY, 182, 7.0, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 7.0, 196, currentY + 7.0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 18, 22);
    doc.text('TOTAL QUANTITY RECEIVED', colDescStartX, currentY + 4.6);
    doc.text(String(breakdown.totalQty), colQtyCenterX, currentY + 4.6, { align: 'center' });
    doc.text(breakdown.primaryUnit, colUnitCenterX, currentY + 4.6, { align: 'center' });

    currentY += 7.0;
  } else {
    if (breakdown.multiItemUnitTotals.length > 0) {
      breakdown.multiItemUnitTotals.forEach(u => {
        doc.setFillColor(235, 238, 244);
        doc.rect(14, currentY, 182, 6.5, 'F');
        doc.setDrawColor(...TABLE_BORDER_COLOR);
        doc.setLineWidth(TABLE_LINE_WIDTH);
        doc.line(14, currentY + 6.5, 196, currentY + 6.5);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(70, 75, 85);
        doc.text(`SUB-TOTAL (${u.unit.toUpperCase()} • ${u.itemCount} ITEMS)`, colDescStartX, currentY + 4.3);
        doc.setTextColor(23, 25, 28);
        doc.text(String(u.quantity), colQtyCenterX, currentY + 4.3, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.text(u.unit, colUnitCenterX, currentY + 4.3, { align: 'center' });

        currentY += 6.5;
      });
    }

    // Consolidated Total Summary with distinct darker background
    doc.setFillColor(215, 220, 228); // Visibly darker solid total bar
    doc.rect(14, currentY, 182, 7.0, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 7.0, 196, currentY + 7.0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 18, 22);
    doc.text(`TOTAL RECEIVED (${items.length} LINE ITEMS)`, colDescStartX, currentY + 4.6);
    doc.text(`${items.length} Items`, colQtyCenterX, currentY + 4.6, { align: 'center' });
    doc.text('Various', colUnitCenterX, currentY + 4.6, { align: 'center' });

    currentY += 7.0;
  }

  // Draw Vertical Lines for this last table segment
  drawTableVerticalLines(pageTableStartY, currentY);

  // Section 3: Verification & Custody Signatures (Dynamic Multi-Line Remarks & Signatures)
  // 1. Prepare Remarks multi-line text
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  const remarksText = item.remarks || 'Boxes intact, physical seal verified at factory gate.';
  const remarkLines: string[] = doc.splitTextToSize(remarksText, 170);
  const remarkContentHeight = remarkLines.length * 3.8;

  // 2. Calculate dynamic card height to accommodate all remark lines + signatures
  const cardHeight = Math.max(36, 7.5 + 3.5 + remarkContentHeight + 5.0 + 3.5 + 4.5 + 5.5);
  const sigBlockTotalHeight = cardHeight + 6;

  // If not enough room on current page for signature card, move to fresh page
  if (currentY + sigBlockTotalHeight > FOOTER_RESERVED_Y) {
    doc.addPage();
    currentPage++;
    const nextStartY = drawStandardPdfHeader(doc);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 25, 28);
    doc.text(`GATE INWARD VERIFICATION PASS • SIGN-OFF (REF: ${item.srNo})`, 14, nextStartY + 5);
    currentY = nextStartY + 10;
  } else {
    currentY += 8;
  }

  // Draw Card Container with dynamic expandable height
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, cardHeight, 3, 3, 'FD');

  // Title: Remarks (Bold Black)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('PHYSICAL INSPECTION & GATE REMARKS', 20, currentY + 7.5);

  // Remarks Value (multi-line slate grey)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(100, 105, 115);
  doc.text(remarkLines, 20, currentY + 12.5);

  // Signatures Section - positioned dynamically below remarks
  const sigStartY = currentY + 12.5 + remarkContentHeight + 4.5;
  const securitySigX = 135; // Moved further to the right side

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('RECEIVED BY (STORE INCHARGE)', 20, sigStartY);
  doc.text('SECURITY OFFICER SIGNATURE', securitySigX, sigStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(100, 105, 115);
  doc.text(resolveSignerName(item.receivedBy, resolveSignerName(item.securitySignature)), 20, sigStartY + 5.5);
  doc.text(resolveSignerName(item.securitySignature), securitySigX, sigStartY + 5.5);

  // Stamp Footers on All Pages with exact total pages & "Continued to Xth Page"
  const totalPages = doc.getNumberOfPages();
  const liveTimestamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const hasNext = p < totalPages;
    drawStandardPdfFooter(
      doc,
      p,
      totalPages,
      'PAINTKING • Official Gate Security Material Verification Pass',
      liveTimestamp,
      hasNext
    );
  }

  doc.save(`PaintKing_Inward_Pass_${item.srNo}.pdf`);
};

/**
 * Generates and downloads the Official Gate Outward Pass PDF
 */
export const downloadStandardGateOutwardPdf = (item: MaterialOutwardRecord): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Standard Header
  const startY = drawStandardPdfHeader(doc);

  // Document Title Bar (Clear & Professional)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(23, 25, 28);
  doc.text('GATE OUTWARD DISPATCH PASS', 14, startY + 5);

  // Status Badge / Reference on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(34, 139, 34);
  doc.text(`PASS NO: ${item.gatePassNo}`, 196, startY + 5, { align: 'right' });

  // Section 1: Outward & Vehicle Metadata Grid (3 Structured Rows)
  const metaY = startY + 8;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, 44, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(100, 105, 115);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      let line2 = allLines[1];
      while (line2.length > 0 && doc.getTextWidth(line2 + '...') > maxWidth) {
        line2 = line2.slice(0, -1);
      }
      doc.text(line2 + '...', x, valueY + 2.2);
    }
  };

  // Row 1: OUTWARD SR NO. | DISPATCH DATE & TIME | GATE PASS NO.
  drawMetaField('OUTWARD SR NO.', item.srNo, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('DISPATCH DATE & TIME', `${formatDateDDMMYYYY(item.date)} • ${item.outTime || 'N/A'}`, metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('GATE PASS NO.', item.gatePassNo, metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: NAME OF PARTY (CUSTOMER) | VEHICLE NUMBER | TRANSPORTER NAME
  drawMetaField('NAME OF PARTY (CUSTOMER)', item.partyName || '-', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('VEHICLE NUMBER', item.vehicleNo || '-', metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('TRANSPORTER / CARRIER', item.transporter || 'Direct Dispatch', metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PLANT / LOCATION | LINKED INVOICE / CHALLAN | DISPATCH STATUS
  drawMetaField('OPERATIONAL PLANT', `${item.plant || 'Main'} Unit`, metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('LINKED TAX INVOICE', (item as any).invoiceRef || 'Direct Factory Dispatch', metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('DISPATCH STATUS', 'Verified & Security Cleared', metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  // Section 2: Material Line Items Table
  const tableStartY = metaY + 50;
  const HEADER_HEIGHT = 6.5;
  const ROW_HEIGHT = 9.0;

  // Draw Header (Light Grey standardized header)
  doc.setFillColor(242, 242, 243);
  doc.rect(14, tableStartY, 182, HEADER_HEIGHT, 'F');
  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  doc.line(14, tableStartY, 196, tableStartY);
  doc.line(14, tableStartY + HEADER_HEIGHT, 196, tableStartY + HEADER_HEIGHT);

  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('SR NO.', 20, tableStartY + 4.5, { align: 'center' });
  doc.text('DESCRIPTION OF MATERIAL & FINISHED GOODS', 32, tableStartY + 4.5);
  doc.text('QUANTITY', 150, tableStartY + 4.5, { align: 'center' });
  doc.text('UNIT', 180, tableStartY + 4.5, { align: 'center' });

  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  const descLines = doc.splitTextToSize(item.descriptionOfMaterial || 'Finished Painted Components', 98);
  const dynamicRowHeight = Math.max(ROW_HEIGHT, descLines.length * 4.2 + 4.5);

  // Row 1
  const rowY = tableStartY + HEADER_HEIGHT;
  doc.setFillColor(255, 255, 255);
  doc.rect(14, rowY, 182, dynamicRowHeight, 'F');

  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  doc.rect(14, tableStartY, 182, HEADER_HEIGHT + dynamicRowHeight); // Outer border
  doc.line(26, tableStartY, 26, rowY + dynamicRowHeight);
  doc.line(136, tableStartY, 136, rowY + dynamicRowHeight);
  doc.line(166, tableStartY, 166, rowY + dynamicRowHeight);

  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.text('1', 20, rowY + 5.5, { align: 'center' });
  doc.text(descLines, 30, rowY + 5.2);
  doc.setFont('helvetica', 'bold');
  doc.text(String(item.quantity || 1), 150, rowY + 5.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text(item.unit || 'Pcs', 180, rowY + 5.5, { align: 'center' });

  // Summary / Footer row
  const sumY = rowY + dynamicRowHeight;
  doc.setFillColor(242, 242, 243);
  doc.rect(14, sumY, 182, 7.0, 'FD');
  doc.line(136, sumY, 136, sumY + 7.0);
  doc.line(166, sumY, 166, sumY + 7.0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('TOTAL DISPATCHED QUANTITY', 130, sumY + 4.8, { align: 'right' });
  doc.text(String(item.quantity || 1), 150, sumY + 4.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text(item.unit || 'Pcs', 180, sumY + 4.8, { align: 'center' });

  // Section 3: Verification & Security Remarks
  const sigBoxY = sumY + 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const remarkLines = doc.splitTextToSize(
    item.remarks || 'Outward verified at factory gate barrier. Material cleared for physical transit.',
    170
  );
  const remarkTextHeight = Math.max(8, remarkLines.length * 4.0);
  const sigBoxHeight = 28 + remarkTextHeight;

  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, sigBoxY, 182, sigBoxHeight, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('PHYSICAL VERIFICATION & SECURITY REMARKS', 20, sigBoxY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 105, 115);
  doc.text(remarkLines, 20, sigBoxY + 10.5);

  const dividerY = sigBoxY + 11.5 + remarkTextHeight;
  doc.setDrawColor(230, 230, 230);
  doc.line(20, dividerY, 190, dividerY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('SECURITY OFFICER SIGN-OFF', 20, dividerY + 6);
  doc.text('DISPATCH / LOGISTICS INCHARGE', 120, dividerY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(100, 105, 115);
  doc.text(item.securitySignature || 'Ram Singh (Gate Security)', 20, dividerY + 12);
  doc.text('Authorized Dispatch Desk', 120, dividerY + 12);

  // Footer Stamp
  const liveTimestamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  drawStandardPdfFooter(
    doc,
    1,
    1,
    'PAINTKING • Official Gate Security Material Outward Dispatch Record',
    liveTimestamp,
    false
  );

  doc.save(`PaintKing_Outward_Pass_${item.gatePassNo || item.srNo}.pdf`);
};

/**
 * Generates and downloads the Official GST Tax Invoice PDF (Sec 31 CGST Act)
 */
export const downloadStandardTaxInvoicePdf = (invoice: BillingInvoice): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Standard Header
  const startY = drawStandardPdfHeader(doc);

  // Document Title Bar (Clear & Professional)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(23, 25, 28);
  doc.text('TAX INVOICE (SEC 31 CGST ACT)', 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(192, 151, 72);
  doc.text('ORIGINAL FOR RECIPIENT', 196, startY + 5, { align: 'right' });

  // Section 1: Customer (Billed To) & Invoice Metadata Grid
  const metaY = startY + 8;
  doc.setDrawColor(230, 230, 230);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, 38, 3, 3, 'FD');

  // Billed To (Left Column)
  doc.setFontSize(7.5);
  doc.setTextColor(119, 123, 134);
  doc.setFont('helvetica', 'bold');
  doc.text('BILLED TO (CUSTOMER DETAILS):', 20, metaY + 8);

  doc.setFontSize(9.5);
  doc.setTextColor(23, 25, 28);
  doc.text(invoice.customer, 20, metaY + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(119, 123, 134);
  doc.text('Consignee / Delivery Address: Industrial Area Facility', 20, metaY + 19);
  doc.text(`Customer GSTIN: 27AABCT8814M1Z2 • State Code: ${invoice.plant === 'Mumbai' || invoice.plant === 'Vasai' ? '27 (Maharashtra)' : '05 (Uttarakhand)'}`, 20, metaY + 24);
  doc.text(`Work Order / Ref PO: ${invoice.woNo}`, 20, metaY + 29);

  // Invoice Metadata (Right Column)
  doc.setFont('helvetica', 'bold');
  doc.text('COMMERCIAL INVOICE METADATA:', 110, metaY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(23, 25, 28);
  doc.text(`Invoice No: `, 110, metaY + 14);
  doc.setFont('helvetica', 'bold');
  doc.text(invoice.invoiceNo, 132, metaY + 14);

  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice Date: `, 110, metaY + 19);
  doc.text(invoice.invoiceDate, 132, metaY + 19);

  doc.text(`Place of Supply: `, 110, metaY + 24);
  doc.text(`${invoice.plant} Unit State Code`, 132, metaY + 24);

  doc.text(`Reverse Charge Applicable: `, 110, metaY + 29);
  doc.text('No', 150, metaY + 29);

  // Section 2: Line Items Table (HSN 9988 Job Work with Vertical Grid Lines)
  let currentY = metaY + 45;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(23, 25, 28);
  doc.text('BILLABLE FINISHED GOODS & SURFACE TREATMENT PARTICULARS', 14, currentY);

  currentY += 4;
  const taxTableStartY = currentY;
  const taxColX = [14, 30, 98, 120, 142, 168, 196]; // Column borders

  // Table Header (Light Grey standardized header)
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 7.5, 'F');
  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  doc.line(14, currentY, 196, currentY);
  doc.line(14, currentY + 7.5, 196, currentY + 7.5);

  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('SR NO.', 22, currentY + 5, { align: 'center' });
  doc.text('PART & FINISH SPECIFICATION', 33, currentY + 5);
  doc.text('HSN / SAC', 109, currentY + 5, { align: 'center' });
  doc.text('QTY', 131, currentY + 5, { align: 'center' });
  doc.text('RATE (INR)', 155, currentY + 5, { align: 'center' });
  doc.text('AMOUNT (INR)', 182, currentY + 5, { align: 'center' });

  currentY += 7.5;
  invoice.lineItems.forEach((it, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 251);
    doc.rect(14, currentY, 182, 8.5, 'F');
    doc.setDrawColor(180, 185, 195);
    doc.setLineWidth(0.45);
    doc.line(14, currentY + 8.5, 196, currentY + 8.5);

    doc.setTextColor(23, 25, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(String(idx + 1), 22, currentY + 5.5, { align: 'center' });
    
    // Description
    doc.text(`${it.colorName || 'Custom'} Surface Coating Job-Work`, 33, currentY + 5.5);
    
    // HSN Code 9988
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(192, 151, 72);
    doc.text('9988', 109, currentY + 5.5, { align: 'center' });
    
    // Qty
    doc.setTextColor(23, 25, 28);
    doc.text(String(it.billableQty || it.orderedQty), 131, currentY + 5.5, { align: 'center' });
    
    // Rate
    doc.setFont('helvetica', 'normal');
    doc.text(`₹${Number(it.unitRate).toFixed(2)}`, 155, currentY + 5.5, { align: 'center' });
    
    // Line Total
    doc.setFont('helvetica', 'bold');
    doc.text(`₹${Number(it.lineTotal).toLocaleString('en-IN')}`, 182, currentY + 5.5, { align: 'center' });

    currentY += 8.5;
  });

  // Draw Vertical Lines
  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  taxColX.forEach(x => {
    doc.line(x, taxTableStartY, x, currentY);
  });

  // Section 3: Tax Calculation Table
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 28, 'F');
  doc.setDrawColor(220, 220, 220);
  doc.rect(14, currentY, 182, 28, 'S');

  // Subtotal
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(23, 25, 28);
  doc.text('Subtotal (Taxable Value of Job-Work):', 110, currentY + 6);
  doc.setFont('helvetica', 'bold');
  doc.text(`₹${invoice.subTotal.toLocaleString('en-IN')}`, 175, currentY + 6);

  // Taxes: CGST + SGST (Intra-state) vs IGST (Inter-state)
  if (invoice.gstType === 'INTER_STATE' || invoice.igstAmount) {
    const igstVal = invoice.igstAmount ?? invoice.gstAmount;
    doc.setFont('helvetica', 'normal');
    doc.text('Integrated GST (IGST @ 18%):', 110, currentY + 12);
    doc.text(`₹${igstVal.toLocaleString('en-IN')}`, 175, currentY + 12);
  } else {
    const cgst = invoice.cgstAmount ?? (invoice.gstAmount / 2);
    const sgst = invoice.sgstAmount ?? (invoice.gstAmount / 2);
    doc.setFont('helvetica', 'normal');
    doc.text('Central GST (CGST @ 9%):', 110, currentY + 12);
    doc.text(`₹${cgst.toLocaleString('en-IN')}`, 175, currentY + 12);

    // SGST 9%
    doc.text('State GST (SGST @ 9%):', 110, currentY + 18);
    doc.text(`₹${sgst.toLocaleString('en-IN')}`, 175, currentY + 18);
  }

  // Grand Total Bar (Standard summary bar #d7dce4 with bold charcoal text)
  doc.setFillColor(215, 220, 228);
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(0.45);
  doc.rect(14, currentY + 21, 182, 7, 'FD');
  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TOTAL INVOICE VALUE (INR):', 110, currentY + 26);
  doc.text(`₹${invoice.grandTotal.toLocaleString('en-IN')}`, 175, currentY + 26);

  currentY += 34;

  // Section 4: Bank Details & Authorized Signatory Grid
  doc.setDrawColor(230, 230, 230);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, 38, 3, 3, 'FD');

  // Left: Banking Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(119, 123, 134);
  doc.text('BANK REMITTANCE PARTICULARS:', 20, currentY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(23, 25, 28);
  doc.text('Bank Name: HDFC Bank Ltd • Current Account', 20, currentY + 14);
  doc.text('A/c No: 50200049182314 • IFSC: HDFC0000060', 20, currentY + 19);
  doc.text('Branch: Kandivali West, Mumbai - 400067', 20, currentY + 24);
  doc.text('Terms: Payment due within 30 days of invoice receipt.', 20, currentY + 29);

  // Right: Signature Box
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(119, 123, 134);
  doc.text('FOR PAINTKING', 110, currentY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(23, 25, 28);
  doc.text(`Prepared By: ${invoice.preparedBy || 'Accounts Officer'}`, 110, currentY + 18);
  doc.setFont('helvetica', 'bold');
  doc.text('AUTHORIZED SIGNATORY (FINANCE & ACCOUNTS)', 110, currentY + 29);

  // Standard Footer
  drawStandardPdfFooter(doc, 1, 1, 'PAINTKING • Standard Tax Invoice Under Section 31 CGST Act 2017');

  doc.save(`PaintKing_Tax_Invoice_${invoice.invoiceNo}.pdf`);
};

/**
 * Generates and downloads the Official Delivery Challan PDF (Rule 55 CGST Rules)
 */
export const downloadStandardDeliveryChallanPdf = (invoice: BillingInvoice): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Standard Header
  const startY = drawStandardPdfHeader(doc);

  // Document Title Bar (Clear & Professional)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(23, 25, 28);
  doc.text('DELIVERY CHALLAN (RULE 55 CGST RULES)', 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(192, 151, 72);
  doc.text('GOODS TRANSPORT NOTE', 196, startY + 5, { align: 'right' });

  // Section 1: Consignee & Vehicle Details
  const metaY = startY + 8;
  doc.setDrawColor(230, 230, 230);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, 38, 3, 3, 'FD');

  doc.setFontSize(7.5);
  doc.setTextColor(119, 123, 134);
  doc.setFont('helvetica', 'bold');
  doc.text('CONSIGNEE (DELIVER TO):', 20, metaY + 8);

  doc.setFontSize(9.5);
  doc.setTextColor(23, 25, 28);
  doc.text(invoice.customer, 20, metaY + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(119, 123, 134);
  doc.text('Delivery Address: Customer Warehouse / Plant Facility', 20, metaY + 19);
  doc.text(`Customer GSTIN: 27AABCT8814M1Z2`, 20, metaY + 24);
  doc.text(`Against Work Order: ${invoice.woNo}`, 20, metaY + 29);

  doc.setFont('helvetica', 'bold');
  doc.text('TRANSPORT & MOVEMENT DETAILS (RULE 55):', 110, metaY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(23, 25, 28);
  doc.text('Reason for Movement: Job-Work Return of Processed Goods', 110, metaY + 14);
  doc.text(`Dispatch Plant: ${invoice.plant} Unit`, 110, metaY + 19);
  doc.text('Transporter: VRL Logistics / Dedicated Truck', 110, metaY + 24);
  doc.text('Mode of Transport: Road • Secure Industrial Transit', 110, metaY + 29);

  // Section 2: Items Table (with Vertical Grid Lines)
  let currentY = metaY + 45;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(23, 25, 28);
  doc.text('GOODS TRANSPORTED (ZERO PRICE DEMAND - STRICTLY FOR TRANSIT)', 14, currentY);

  currentY += 4;
  const dcTableStartY = currentY;
  const dcColX = [14, 30, 100, 155, 196]; // Column borders

  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 7.5, 'F');
  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  doc.line(14, currentY, 196, currentY);
  doc.line(14, currentY + 7.5, 196, currentY + 7.5);

  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('SR NO.', 22, currentY + 5, { align: 'center' });
  doc.text('DESCRIPTION OF FINISHED GOODS', 33, currentY + 5);
  doc.text('PACKING PARTICULARS', 127.5, currentY + 5, { align: 'center' });
  doc.text('QUANTITY DISPATCHED', 175.5, currentY + 5, { align: 'center' });

  currentY += 7.5;
  invoice.lineItems.forEach((it, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 251);
    doc.rect(14, currentY, 182, 8.5, 'F');
    doc.setDrawColor(180, 185, 195);
    doc.setLineWidth(0.45);
    doc.line(14, currentY + 8.5, 196, currentY + 8.5);

    doc.setTextColor(23, 25, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(String(idx + 1), 22, currentY + 5.5, { align: 'center' });
    doc.text(`${it.colorName || 'Custom'} Surface Coated Components`, 33, currentY + 5.5);
    doc.text('Packed in Sealed Corrugated Crates', 127.5, currentY + 5.5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text(`${it.billableQty || it.orderedQty} Pcs`, 175.5, currentY + 5.5, { align: 'center' });

    currentY += 8.5;
  });

  // Total Quantity Bar
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 8, 'F');
  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  doc.line(14, currentY + 8, 196, currentY + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(23, 25, 28);
  doc.text('TOTAL QUANTITY DELIVERED:', 33, currentY + 5.5);
  doc.text(`${invoice.totalBilledQty || invoice.totalOrderedQty} Pcs`, 175.5, currentY + 5.5, { align: 'center' });

  currentY += 8;

  // Draw Vertical Lines across the table
  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.45);
  dcColX.forEach(x => {
    doc.line(x, dcTableStartY, x, currentY);
  });

  currentY += 8;

  // Section 3: Statutory Declaration & Custody Signatures
  doc.setDrawColor(230, 230, 230);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, 42, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(119, 123, 134);
  doc.text('STATUTORY RULE 55 DECLARATION:', 20, currentY + 8);
  doc.setTextColor(23, 25, 28);
  doc.text(
    'Certified that the goods being transported are finished job-work components returned under Rule 55 of the CGST Rules, 2017.',
    20,
    currentY + 13
  );
  doc.text('This delivery note is not a demand for payment. Original commercial tax invoice is dispatched separately.', 20, currentY + 17);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('DISPATCH STORE INCHARGE', 20, currentY + 28);
  doc.text('RECEIVER ACKNOWLEDGMENT (CUSTOMER STAMP)', 110, currentY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text('PAINTKING Logistics Dept.', 20, currentY + 34);
  doc.text('Received in Good Condition • Signature & Date:', 110, currentY + 34);

  // Standard Footer
  drawStandardPdfFooter(doc, 1, 1, 'PAINTKING • Delivery Challan Issued Under Rule 55 of CGST Rules 2017');

  doc.save(`PaintKing_Delivery_Challan_${invoice.invoiceNo}.pdf`);
};

/**
 * Generates and downloads the Official Incoming Quality Inspection Report (IQC) PDF
 * Matching PaintKing's official Excel template & IATF 16949 / ISO 9001:2015 standards
 */
export const downloadStandardIQCPdf = (record: IQCInspectionRecord): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const FOOTER_RESERVED_Y = 270;
  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;

  // Helper to sanitize non-ASCII unicode characters that glitch standard jsPDF Helvetica kerning
  const sanitizePdfText = (txt: string) => {
    if (!txt) return '';
    return txt
      .replace(/ΔE/g, 'Delta E')
      .replace(/Δ/g, 'Delta ')
      .replace(/≤/g, '<=')
      .replace(/≥/g, '>=')
      .replace(/±/g, '+/-');
  };

  const cleanMaterialName = (name: string) => {
    if (!name) return '';
    let clean = name.replace(/^\[.*?\]\s*/g, '').replace(/\[.*?\]/g, '').trim();
    clean = clean.replace(/\(\d+\s*[a-zA-Z]*\)/g, '').trim();
    return clean;
  };

  // 1. Prepare Verified Items & Consolidated Sampling Coverage via shared helper
  const samplingSummary = computeIqcSamplingSummary(record.items, {
    partDescription: record.partDescription,
    partComponent: record.partComponent,
    partCode: record.partCode,
    invQuantity: record.invQuantity,
    totalQty: record.totalQty,
    actualReceived: record.actualReceived,
    shortageQty: record.shortageQty,
    uom: record.uom,
    unit: record.unit,
    sampleSize: record.sampleSize,
    sampledQty: record.sampledQty,
    passQty: record.passQty,
    rejectQty: record.rejectQty,
    rejectionDetail: record.rejectionDetail
  });
  const rawItems = samplingSummary.items;

  const totalChallanQty = samplingSummary.totalChallanQty;
  const totalActualQty = samplingSummary.totalInwardQty;
  const totalShortage = samplingSummary.totalShortageQty;
  const primaryUom = samplingSummary.primaryUom;

  // 2. Standard Header
  const startY = drawStandardPdfHeader(doc);

  // Document Title & Control Block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('INCOMING QUALITY INSPECTION REPORT', 14, startY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(119, 123, 134);
  doc.text('Doc: PK-QA-IQC-001  |  Rev: 00', 196, startY + 5, { align: 'right' });

  // 3. Top Section: Metadata Grid (3 Structured Rows with Material Type & Ownership)
  const metaY = startY + 8.5;
  const metaBoxHeight = 44;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, metaBoxHeight, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(100, 105, 115);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      let line2 = allLines[1];
      while (line2.length > 0 && doc.getTextWidth(line2 + '...') > maxWidth) {
        line2 = line2.slice(0, -1);
      }
      doc.text(line2 + '...', x, valueY + 2.2);
    }
  };

  // Row 1: REPORT NO. (with Inward Ref) | CHALLAN DATE | INSPECTION DATE
  const reportDisplay = record.inwardSrNo 
    ? `${record.reportNo} (${record.inwardSrNo})`
    : record.reportNo;
  drawMetaField('REPORT NO. (INWARD REF)', reportDisplay, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('CHALLAN DATE', formatDateDDMMYYYY(record.invoiceChallanDate || record.date), metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('INSPECTION DATE', formatDateDDMMYYYY(record.inspectionDate || record.date), metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: CHALLAN / INV NO. | CUSTOMER / VENDOR NAME | MATERIAL OWNERSHIP
  const vendorName = record.vendorCustomer || record.supplierCustomer || '-';
  const ownershipDisplay = record.materialCategory === 'Internal Company'
    ? 'Vendor'
    : 'Customer';

  drawMetaField('CHALLAN / INV NO.', record.invoiceChallanNo || '-', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField(record.materialCategory === 'Internal Company' ? 'VENDOR NAME' : 'CUSTOMER NAME', vendorName, metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('MATERIAL OWNERSHIP', ownershipDisplay, metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PART / MATERIAL | BATCH / LOT NO. | INVOICE & RECEIVED QTY
  const partSummaryLabel = rawItems.length > 1 ? 'CONSIGNMENT / MATERIALS' : 'PART / MATERIAL';
  const partSummaryValue = rawItems.length > 1 
    ? `As Per List Below (${rawItems.length} Materials)`
    : cleanMaterialName(rawItems[0]?.materialName || record.partDescription || record.partComponent || '-');

  const batchDisplay = record.batchNo || '-';
  const qtySummaryText = totalShortage > 0 
    ? `${totalActualQty.toLocaleString()} / ${totalChallanQty.toLocaleString()} ${primaryUom} (${totalShortage} Short)`
    : `${totalActualQty.toLocaleString()} / ${totalChallanQty.toLocaleString()} ${primaryUom} (Match)`;

  drawMetaField(partSummaryLabel, partSummaryValue, metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('BATCH / LOT NO.', batchDisplay, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('RECEIVED / CHALLAN QTY', qtySummaryText, metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  let currentY = metaY + metaBoxHeight + 10;

  const checkPageOverflow = (neededHeight: number) => {
    if (currentY + neededHeight > FOOTER_RESERVED_Y) {
      doc.addPage();
      const nextStartY = drawStandardPdfHeader(doc);
      currentY = nextStartY + 8;
      return true;
    }
    return false;
  };

  // =========================================================================
  // TABLE 1: INWARD RECEIVED MATERIALS VERIFICATION (GATE PASS MATCHING)
  // =========================================================================
  checkPageOverflow(32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text(`1. INWARD RECEIVED MATERIALS & VERIFICATION (${rawItems.length} LINE ITEMS)`, 14, currentY);

  currentY += 4.5;
  const drawInwHeader = () => {
    doc.setFillColor(242, 242, 243);
    doc.rect(14, currentY, 182, 6.2, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY, 196, currentY);
    doc.line(14, currentY + 6.2, 196, currentY + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text('SR.', 20, currentY + 4.3, { align: 'center' });
    doc.text('DESCRIPTION OF MATERIAL / ITEM', 28, currentY + 4.3);
    doc.text('CHALLAN QTY', 121, currentY + 4.3, { align: 'center' });
    doc.text('PHYSICAL RCVD', 151, currentY + 4.3, { align: 'center' });
    doc.text('STATUS / SHORTAGE', 181, currentY + 4.3, { align: 'center' });
    currentY += 6.2;
  };

  let inwTableStartY = currentY;
  const inwColX = [14, 26, 106, 136, 166, 196]; // Column vertical lines
  drawInwHeader();

  rawItems.forEach((item, idx) => {
    if (currentY + 6.2 > FOOTER_RESERVED_Y) {
      doc.setDrawColor(...TABLE_BORDER_COLOR);
      doc.setLineWidth(TABLE_LINE_WIDTH);
      inwColX.forEach(x => doc.line(x, inwTableStartY, x, currentY));
      doc.addPage();
      const nextStartY = drawStandardPdfHeader(doc);
      currentY = nextStartY + 8;
      inwTableStartY = currentY;
      drawInwHeader();
    }

    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(14, currentY, 182, 6.2, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 6.2, 196, currentY + 6.2);

    doc.setTextColor(23, 25, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(String(idx + 1), 20, currentY + 4.3, { align: 'center' });

    // Normal font, not forced bold/capital
    const cName = cleanMaterialName(item.materialName);
    const mName = cName.length > 46 ? cName.slice(0, 44) + '...' : cName;
    doc.text(mName, 28, currentY + 4.3);

    const uStr = item.unit || primaryUom;
    doc.text(`${(item.challanQty || item.inwardQty || 0).toLocaleString()} ${uStr}`, 121, currentY + 4.3, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text(`${(item.inwardQty || 0).toLocaleString()} ${uStr}`, 151, currentY + 4.3, { align: 'center' });

    const itShort = item.shortageQty || 0;
    if (itShort > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`Short (${itShort})`, 181, currentY + 4.3, { align: 'center' });
    } else {
      doc.setTextColor(16, 116, 55);
      doc.text('Match (100%)', 181, currentY + 4.3, { align: 'center' });
    }

    currentY += 6.2;
  });

  // Table 1 Summary Total Row (if > 1 item)
  if (rawItems.length > 1) {
    doc.setFillColor(215, 220, 228);
    doc.rect(14, currentY, 182, 6.5, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 6.5, 196, currentY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(15, 18, 22);
    doc.text(`TOTAL CONSIGNMENT (${rawItems.length} MATERIALS):`, 28, currentY + 4.4);
    doc.text(`${totalChallanQty.toLocaleString()} ${primaryUom}`, 121, currentY + 4.4, { align: 'center' });
    doc.text(`${totalActualQty.toLocaleString()} ${primaryUom}`, 151, currentY + 4.4, { align: 'center' });

    if (totalShortage > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`${totalShortage} Short`, 181, currentY + 4.4, { align: 'center' });
    } else {
      doc.setTextColor(16, 116, 55);
      doc.text('100% Match', 181, currentY + 4.4, { align: 'center' });
    }

    currentY += 6.5;
  }

  // Draw Vertical lines for Table 1
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  inwColX.forEach(x => {
    doc.line(x, inwTableStartY, x, currentY);
  });

  currentY += 16; // 3x Generous Spacing between Table 1 and Table 2

  // =========================================================================
  // TABLE 2: 7 QUALITY ASPECTS & PARAMETERS EVALUATION
  // =========================================================================
  checkPageOverflow(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('2. QUALITY INSPECTION ASPECTS & PARAMETERS EVALUATION', 14, currentY);

  currentY += 4.5;
  const aspTableStartY = currentY;
  const aspColX = [14, 26, 82, 160, 178, 196];

  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 6.2, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.line(14, currentY, 196, currentY);
  doc.line(14, currentY + 6.2, 196, currentY + 6.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('SR.', 20, currentY + 4.3, { align: 'center' });
  doc.text('ASPECTS / PARAMETERS', 28, currentY + 4.3);
  doc.text('METHOD OF MEASUREMENT / CRITERIA', 84, currentY + 4.3);
  doc.text('IMPACT', 169, currentY + 4.3, { align: 'center' });
  doc.text('RESULT', 187, currentY + 4.3, { align: 'center' });

  currentY += 6.2;

  const defaultAspects = [
    { srNo: 1, aspect: 'Packing (Box Condition)', methodOfMeasurement: 'Visual (Cartons Should be Proper Condition)', impact: 'Major' as const, result: record.damage === 'Fail' ? 'Fail' : 'Pass' },
    { srNo: 2, aspect: 'Traceability (Batch No)', methodOfMeasurement: 'Visual identification / lot label', impact: 'Critical' as const, result: 'Pass' },
    { srNo: 3, aspect: 'Quantity', methodOfMeasurement: 'Weight / Physical count', impact: 'Major' as const, result: (totalShortage > 0) ? `Short (${totalShortage})` : 'Pass' },
    { srNo: 4, aspect: 'Physical Inspection', methodOfMeasurement: 'No Damages / Silver Line / Lock Damages / Bend / Flash', impact: 'Critical' as const, result: (record.scratch === 'Fail' || record.damage === 'Fail') ? 'Fail' : 'Pass' },
    { srNo: 5, aspect: 'Conductivity', methodOfMeasurement: 'As per Vendor Report / Surface Resistivity', impact: 'Major' as const, result: 'Pass' },
    { srNo: 6, aspect: 'Adhesion', methodOfMeasurement: 'Cross Cut and then Tape test', impact: 'Critical' as const, result: 'Pass' },
    { srNo: 7, aspect: 'Delta Value (Spectrophotometer)', methodOfMeasurement: 'Spectrophotometer CIELAB (Target Delta E <= 1.00 for raw substrate)', impact: 'Major' as const, result: 'Pass' }
  ];

  const rawAspects = (record.aspects && record.aspects.length > 0) ? record.aspects : defaultAspects;
  const aspectsToRender = rawAspects.map(asp => ({
    ...asp,
    aspect: sanitizePdfText(asp.aspect),
    methodOfMeasurement: sanitizePdfText(asp.methodOfMeasurement),
    result: sanitizePdfText(String(asp.result))
  }));

  aspectsToRender.forEach((asp, idx) => {
    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(14, currentY, 182, 6.2, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 6.2, 196, currentY + 6.2);

    doc.setTextColor(23, 25, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(String(asp.srNo || idx + 1), 20, currentY + 4.3, { align: 'center' });
    
    doc.setFont('helvetica', 'bold');
    const aspectStr = asp.aspect.length > 34 ? asp.aspect.slice(0, 32) + '...' : asp.aspect;
    doc.text(aspectStr, 28, currentY + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    const methodStr = asp.methodOfMeasurement.length > 58 ? asp.methodOfMeasurement.slice(0, 56) + '...' : asp.methodOfMeasurement;
    doc.text(methodStr, 84, currentY + 4.3);

    // Impact Badge
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    if (asp.impact === 'Critical') {
      doc.setTextColor(185, 28, 28);
    } else {
      doc.setTextColor(192, 151, 72);
    }
    doc.text(asp.impact, 169, currentY + 4.3, { align: 'center' });

    // Result Badge
    const resLower = String(asp.result).toLowerCase();
    const isPass = resLower.includes('pass');
    const isNA = resLower === 'n/a' || resLower === 'na';
    if (isPass) {
      doc.setTextColor(16, 116, 55);
    } else if (isNA) {
      doc.setTextColor(107, 114, 128);
    } else {
      doc.setTextColor(220, 38, 38);
    }
    doc.text(String(asp.result), 187, currentY + 4.3, { align: 'center' });

    currentY += 6.2;
  });

  // Draw Vertical lines for Table 2
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  aspColX.forEach(x => {
    doc.line(x, aspTableStartY, x, currentY);
  });

  currentY += 16; // 3x Generous Spacing between Table 2 and Table 3

  // =========================================================================
  // TABLE 3: SAMPLING QUANTITY & INWARD COVERAGE BREAKDOWN
  // =========================================================================
  checkPageOverflow(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('3. SAMPLING QUANTITY & INWARD COVERAGE BREAKDOWN', 14, currentY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(138, 101, 33);
  doc.text(
    `Checked: ${samplingSummary.totalSampledQty.toLocaleString()} / ${samplingSummary.totalInwardQty.toLocaleString()} ${primaryUom} (${formatIqcPercent(samplingSummary.overallSamplingPct)})`,
    196,
    currentY,
    { align: 'right' }
  );

  currentY += 4.5;
  // Balanced 7 columns (182mm total: 14..196):
  // Material (50mm), Inward (22mm), Sample & Chk % (29mm), Pass (16mm), Rej (16mm), Rej % (15mm), Defect Obs (34mm)
  const sampleColX = [14, 64, 86, 115, 131, 147, 162, 196];

  const drawSamplingHeader = () => {
    doc.setFillColor(242, 242, 243);
    doc.rect(14, currentY, 182, 6.2, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY, 196, currentY);
    doc.line(14, currentY + 6.2, 196, currentY + 6.2);

    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(23, 25, 28);
    doc.text('MATERIAL / ITEM', 16, currentY + 4.3);
    doc.text('INWARD', 75, currentY + 4.3, { align: 'center' });
    doc.text('SAMPLE (CHK %)', 100.5, currentY + 4.3, { align: 'center' });
    doc.text('PASS', 123, currentY + 4.3, { align: 'center' });
    doc.text('REJECT', 139, currentY + 4.3, { align: 'center' });
    doc.text('REJ %', 154.5, currentY + 4.3, { align: 'center' });
    doc.text('DEFECT OBS.', 164, currentY + 4.3);
    currentY += 6.2;
  };

  let sampleStartY = currentY;
  drawSamplingHeader();

  rawItems.forEach((item, idx) => {
    if (currentY + 6.2 > FOOTER_RESERVED_Y) {
      doc.setDrawColor(...TABLE_BORDER_COLOR);
      doc.setLineWidth(TABLE_LINE_WIDTH);
      sampleColX.forEach(x => doc.line(x, sampleStartY, x, currentY));
      doc.addPage();
      const nextStartY = drawStandardPdfHeader(doc);
      currentY = nextStartY + 8;
      sampleStartY = currentY;
      drawSamplingHeader();
    }

    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(14, currentY, 182, 6.2, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 6.2, 196, currentY + 6.2);

    const uStr = item.unit || primaryUom;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(23, 25, 28);
    const cleanName = cleanMaterialName(item.materialName);
    const mName = cleanName.length > 30 ? cleanName.slice(0, 28) + '...' : cleanName;
    doc.text(mName, 16, currentY + 4.3);

    doc.text(`${item.inwardQty.toLocaleString()} ${uStr}`, 75, currentY + 4.3, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(138, 101, 33);
    doc.text(
      `${item.sampleSize.toLocaleString()} (${formatIqcPercent(item.samplingPercentage)})`,
      100.5,
      currentY + 4.3,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(16, 116, 55);
    doc.text(`${item.passQty}`, 123, currentY + 4.3, { align: 'center' });

    doc.setTextColor(item.rejectQty > 0 ? 220 : 23, item.rejectQty > 0 ? 38 : 25, item.rejectQty > 0 ? 38 : 28);
    doc.text(`${item.rejectQty}`, 139, currentY + 4.3, { align: 'center' });

    doc.setTextColor(23, 25, 28);
    doc.text(`${formatIqcPercent(item.rejectionPercent)}`, 154.5, currentY + 4.3, { align: 'center' });

    doc.setFontSize(6.2);
    const dDetail = sanitizePdfText(item.defectDetail);
    doc.text(dDetail.length > 26 ? dDetail.slice(0, 24) + '...' : dDetail, 164, currentY + 4.3);

    currentY += 6.2;
  });

  // Table 3 Consolidated Total / Overall Coverage Row (always rendered)
  if (currentY + 6.5 > FOOTER_RESERVED_Y) {
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    sampleColX.forEach(x => doc.line(x, sampleStartY, x, currentY));
    doc.addPage();
    const nextStartY = drawStandardPdfHeader(doc);
    currentY = nextStartY + 8;
    sampleStartY = currentY;
    drawSamplingHeader();
  }

  doc.setFillColor(215, 220, 228);
  doc.rect(14, currentY, 182, 6.5, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.line(14, currentY + 6.5, 196, currentY + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(15, 18, 22);
  doc.text(`TOTAL (${rawItems.length} ${rawItems.length === 1 ? 'MODEL' : 'MODELS'}):`, 16, currentY + 4.4);
  doc.text(`${samplingSummary.totalInwardQty.toLocaleString()} ${primaryUom}`, 75, currentY + 4.4, { align: 'center' });
  doc.setTextColor(138, 101, 33);
  doc.text(
    `${samplingSummary.totalSampledQty.toLocaleString()} (${formatIqcPercent(samplingSummary.overallSamplingPct)})`,
    100.5,
    currentY + 4.4,
    { align: 'center' }
  );

  doc.setTextColor(16, 116, 55);
  doc.text(String(samplingSummary.totalPassQty), 123, currentY + 4.4, { align: 'center' });

  if (samplingSummary.totalRejectQty > 0) {
    doc.setTextColor(220, 38, 38);
  } else {
    doc.setTextColor(23, 25, 28);
  }
  doc.text(String(samplingSummary.totalRejectQty), 139, currentY + 4.4, { align: 'center' });

  doc.setTextColor(23, 25, 28);
  doc.text(`${formatIqcPercent(samplingSummary.overallRejectionPct)}`, 154.5, currentY + 4.4, { align: 'center' });

  doc.setFontSize(6.2);
  const sumNote = samplingSummary.totalRejectQty === 0 ? 'Compliant' : `${samplingSummary.totalRejectQty} rejects`;
  doc.text(sumNote, 164, currentY + 4.4);

  currentY += 6.5;

  // Draw Vertical lines for Table 3
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  sampleColX.forEach(x => {
    doc.line(x, sampleStartY, x, currentY);
  });

  currentY += 16; // 3x Generous Spacing between Table 3 and Section 4

  // =========================================================================
  // SECTION 4: CAPA & QUALITY DISPOSITION BLOCK (DYNAMIC MULTI-LINE PARAGRAPHS)
  // =========================================================================
  const rootText = record.rootCause || 'N/A - Material compliant with PaintKing specifications';
  const corrText = record.correctiveAction || 'N/A - Direct release to primer/basecoat production queue';
  const prevText = record.preventiveAction || 'Standard supplier handling & transit protocols followed';
  const dispText = `[${(record.status || 'Accepted').toUpperCase()}] ${record.remarks || 'Material meets all quality specs. Approved for production issue.'}`;

  const textWrapWidth = 136; // Width available from x=55 to right border
  const rootLines = doc.splitTextToSize(rootText, textWrapWidth);
  const corrLines = doc.splitTextToSize(corrText, textWrapWidth);
  const prevLines = doc.splitTextToSize(prevText, textWrapWidth);
  const dispLines = doc.splitTextToSize(dispText, textWrapWidth);

  const getSectionHeight = (lines: string[]) => Math.max(1, lines.length) * 3.4 + 2.2;
  const hRoot = getSectionHeight(rootLines);
  const hCorr = getSectionHeight(corrLines);
  const hPrev = getSectionHeight(prevLines);
  const hDisp = getSectionHeight(dispLines);

  const capaBoxHeight = hRoot + hCorr + hPrev + hDisp + 4.0;

  // Check if CAPA Box + Sign-off fits or needs to overflow
  checkPageOverflow(capaBoxHeight + 24);

  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, capaBoxHeight, 2.5, 2.5, 'FD');

  let rowY = currentY + 4.8;

  // Row 1: Root Cause
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('ROOT CAUSE:', 18, rowY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(rootLines, 55, rowY);
  rowY += hRoot;

  // Row 2: Corrective Action
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('CORRECTIVE ACTION:', 18, rowY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(corrLines, 55, rowY);
  rowY += hCorr;

  // Row 3: Preventive Action
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('PREVENTIVE ACTION:', 18, rowY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(prevLines, 55, rowY);
  rowY += hPrev;

  // Row 4: Remarks / Disposition
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('REMARKS / DISPOSITION:', 18, rowY);
  
  const isDispAccepted = (record.status as string) === 'Accepted' || (record.status as string) === 'Passed';
  const isDispPart = record.status === 'Part Accepted';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  if (isDispAccepted) {
    doc.setTextColor(16, 116, 55); // Green
  } else if (isDispPart) {
    doc.setTextColor(30, 64, 175); // Blue
  } else {
    doc.setTextColor(220, 38, 38); // Red
  }
  doc.text(dispLines, 55, rowY);

  currentY += capaBoxHeight + 8.0;

  // =========================================================================
  // SECTION 5: AUTHORIZED SIGN-OFF BLOCK
  // =========================================================================
  checkPageOverflow(24);
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, currentY, 182, 19, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('PREPARED BY (IQC INSPECTOR):', 20, currentY + 5.2);
  doc.text('VERIFIED BY (PRODUCTION / QA MANAGER):', 110, currentY + 5.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(23, 25, 28);
  const iqcPreparedBy = resolveSignerName(record.preparedBy, resolveSignerName(record.inspector));
  const iqcVerifiedBy = resolveSignerName(record.verifiedBy, iqcPreparedBy);
  doc.text(iqcPreparedBy, 20, currentY + 11.0);
  doc.text(iqcVerifiedBy, 110, currentY + 11.0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('Signature & Official Stamp Verified', 20, currentY + 15.8);
  doc.text('Approved for Job Card Ingestion', 110, currentY + 15.8);

  // Standard Footer on All Pages (Matching Inward Gate Pass Standard)
  const totalPages = doc.getNumberOfPages();
  const liveTimestamp = record.generatedTimestamp || new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const hasNext = p < totalPages;
    drawStandardPdfFooter(
      doc,
      p,
      totalPages,
      'PAINTKING • Incoming Quality Inspection Report',
      liveTimestamp,
      hasNext
    );
  }

  doc.save(`PaintKing_IQC_Report_${record.reportNo}.pdf`);
};

/**
 * Standard Goods Received Note (DOC NO: 00 • Rev.00)
 * Formatted using PaintKing's official Editorial Industrial Luxury design system
 */
export const downloadStandardGRNPdf = (grn: GoodsReceiptNote): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // 1. Standard Header with official Logo & Company Details
  const startY = drawStandardPdfHeader(doc);

  // 2. Document Title & Control Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('GOODS RECEIVED NOTE (GRN) • STORE INTAKE', 14, startY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(119, 123, 134);
  doc.text(`Doc: ${grn.docNo || 'DOC NO: 00'}  |  Rev: ${grn.revNo || '00'}  |  Date: ${grn.revDate || '2026-08-01'}`, 196, startY + 5, { align: 'right' });

  // 3. Section 1: Inward & Vehicle Metadata Grid (3 Structured Rows matching Gate/IQC Standard)
  const metaY = startY + 8;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, 44, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  // Helper to draw clean standardized label-value pairs with exact typographic hierarchy
  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(100, 105, 115);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      let line2 = allLines[1];
      while (line2.length > 0 && doc.getTextWidth(line2 + '...') > maxWidth) {
        line2 = line2.slice(0, -1);
      }
      doc.text(line2 + '...', x, valueY + 2.2);
    }
  };

  // Row 1: GRN NUMBER | GRN DATE | INWARD RECEIVE DATE
  drawMetaField('GRN NUMBER', grn.grnNo, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('GRN DATE', formatDateDDMMYYYY(grn.date), metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('INWARD RECEIVE DATE', formatDateDDMMYYYY(grn.receivedDate || grn.date), metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: CHALLAN / DC NUMBER | NAME OF PARTY / VENDOR | CHALLAN DATE
  drawMetaField('CHALLAN / DC NUMBER', grn.invoiceChallanNo || '-', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('CUSTOMER / VENDOR NAME', grn.supplierCustomer || '-', metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('CHALLAN DATE', formatDateDDMMYYYY(grn.invoiceDate || grn.date), metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: VEHICLE NUMBER | TRANSPORTER NAME | IQC INSPECTION REF
  drawMetaField('VEHICLE NUMBER', grn.vehicleNo || '-', metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('TRANSPORTER NAME', grn.transporter || 'Direct Delivery', metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('IQC INSPECTION REF', grn.sourceIqcReportNo || 'IQC-PASSED', metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  // 4. Section 2: Material Items Verification Table (with Multi-Page Pagination)
  let currentY = metaY + 44 + 8;
  const colX = [14, 40, 96, 116, 134, 152, 175, 196]; // Balanced column boundaries
  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;
  const ROW_HEIGHT = 7.0;
  const HEADER_HEIGHT = 7.0;
  const FOOTER_RESERVED_Y = 275;
  const SIGNATURE_BLOCK_HEIGHT = 36;

  const drawGrnTableHeader = (y: number) => {
    doc.setFillColor(242, 242, 243); // Clean light grey #f2f2f3
    doc.rect(14, y, 182, HEADER_HEIGHT, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, y, 196, y);
    doc.line(14, y + HEADER_HEIGHT, 196, y + HEADER_HEIGHT);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text('PART CODE', 17, y + 4.8);
    doc.text('PART DESCRIPTION', 43, y + 4.8);
    doc.text('INVOICED', 106, y + 4.8, { align: 'center' });
    doc.text('OK (IQC)', 125, y + 4.8, { align: 'center' });
    doc.text('REJ (IQC)', 143, y + 4.8, { align: 'center' });
    doc.text('ACTUAL (STORE)', 163.5, y + 4.8, { align: 'center' });
    doc.text('SHORT/EXCESS', 185.5, y + 4.8, { align: 'center' });
  };

  const drawGrnTableVerticalLines = (startY: number, endY: number, hasTotalRow: boolean = false, totalRowStartY?: number) => {
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);

    // 1. Outer Left and Right Boundaries
    doc.line(14, startY, 14, endY);
    doc.line(196, startY, 196, endY);

    // 2. Col 1 Divider (x = 40 between Part Code & Description)
    // Stops at totalRowStartY so it NEVER cuts through 'TOTAL STORE INTAKE:'
    const col1DividerEndY = (hasTotalRow && totalRowStartY !== undefined) ? totalRowStartY : endY;
    doc.line(40, startY, 40, col1DividerEndY);

    // 3. Numeric Column Dividers (run full height across data rows and total row)
    [96, 116, 134, 152, 175].forEach(x => {
      doc.line(x, startY, x, endY);
    });
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(23, 25, 28);
  doc.text('LINE ITEMS INTAKE & QUANTITY VERIFICATION (VERIFIED FROM IQC)', 14, currentY);

  currentY += 3.5;
  let pageTableStartY = currentY;
  drawGrnTableHeader(currentY);
  currentY += HEADER_HEIGHT;

  const rawItems = (grn.items && grn.items.length > 0)
    ? grn.items
    : [{
        partCode: grn.partCode || 'SUBSTRATE-01',
        partDescription: grn.description || 'Raw Components Substrate',
        invoicedQty: Number(grn.invoicedQty) || Number(grn.totalQty) || 1000,
        actualReceivedQty: Number(grn.actualReceivedQty) || Number(grn.totalQty) || 1000,
        shortExcessQty: (Number(grn.actualReceivedQty) || Number(grn.totalQty) || 1000) - (Number(grn.invoicedQty) || 1000),
        okByIqcQty: Number(grn.actualReceivedQty) || Number(grn.totalQty) || 1000,
        rejectionQty: 0,
        remark: 'IQC Inspection Passed'
      }];

  let sumInvoiced = 0;
  let sumOkIqc = 0;
  let sumRej = 0;
  let sumActual = 0;
  let sumShortExcess = 0;

  rawItems.forEach((item, idx) => {
    // If next row exceeds page limit, close current table page and start a new page
    if (currentY + ROW_HEIGHT > FOOTER_RESERVED_Y) {
      drawGrnTableVerticalLines(pageTableStartY, currentY, false);
      doc.addPage();
      const nextStartY = drawStandardPdfHeader(doc);

      currentY = nextStartY + 6;
      pageTableStartY = currentY;
      drawGrnTableHeader(currentY);
      currentY += HEADER_HEIGHT;
    }

    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(14, currentY, 182, ROW_HEIGHT, 'F');

    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + ROW_HEIGHT, 196, currentY + ROW_HEIGHT);

    const invQ = Number(item.invoicedQty) || 0;
    const okQ = item.okByIqcQty !== undefined ? Number(item.okByIqcQty) : (Number(item.actualReceivedQty) || 0);
    const rejQ = Number(item.rejectionQty) || 0;
    const actQ = Number(item.actualReceivedQty) || 0;
    const diffQ = item.shortExcessQty !== undefined ? Number(item.shortExcessQty) : (actQ - invQ);

    sumInvoiced += invQ;
    sumOkIqc += okQ;
    sumRej += rejQ;
    sumActual += actQ;
    sumShortExcess += diffQ;

    // Part Code (Normal Regular Charcoal Text)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(item.partCode || 'SUBSTRATE', 17, currentY + 4.8);

    // Part Description
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    const descText = (item.partDescription || '-').length > 34 ? (item.partDescription || '-').slice(0, 32) + '...' : (item.partDescription || '-');
    doc.text(descText, 43, currentY + 4.8);

    // Invoiced Qty
    doc.text(String(invQ), 106, currentY + 4.8, { align: 'center' });

    // Ok By IQC (Green)
    doc.setTextColor(16, 116, 55);
    doc.text(String(okQ), 125, currentY + 4.8, { align: 'center' });

    // Rej Qty (Red or Grey)
    if (rejQ > 0) {
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setTextColor(119, 123, 134);
    }
    doc.text(String(rejQ), 143, currentY + 4.8, { align: 'center' });

    // Actual Received into Store (Bold Charcoal)
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(23, 25, 28);
    doc.text(String(actQ), 163.5, currentY + 4.8, { align: 'center' });

    // Short/Excess
    doc.setFont('helvetica', 'normal');
    if (diffQ < 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(String(diffQ), 185.5, currentY + 4.8, { align: 'center' });
    } else if (diffQ > 0) {
      doc.setTextColor(30, 64, 175);
      doc.text(`+${diffQ}`, 185.5, currentY + 4.8, { align: 'center' });
    } else {
      doc.setTextColor(16, 116, 55);
      doc.text('0 (Match)', 185.5, currentY + 4.8, { align: 'center' });
    }

    currentY += ROW_HEIGHT;
  });

  // Check if Total Summary Row fits on this page
  if (currentY + 7.5 > FOOTER_RESERVED_Y) {
    drawGrnTableVerticalLines(pageTableStartY, currentY, false);
    doc.addPage();
    const nextStartY = drawStandardPdfHeader(doc);
    currentY = nextStartY + 6;
    pageTableStartY = currentY;
    drawGrnTableHeader(currentY);
    currentY += HEADER_HEIGHT;
  }

  const totalRowStartY = currentY;

  // Total Summary Row with distinct clean light grey background
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 7.5, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.line(14, currentY + 7.5, 196, currentY + 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 18, 22);
  doc.text('TOTAL STORE INTAKE:', 17, currentY + 5.0);
  doc.text(String(sumInvoiced), 106, currentY + 5.0, { align: 'center' });
  doc.setTextColor(16, 116, 55);
  doc.text(String(sumOkIqc), 125, currentY + 5.0, { align: 'center' });
  doc.setTextColor(sumRej > 0 ? 220 : 119, sumRej > 0 ? 38 : 123, sumRej > 0 ? 38 : 134);
  doc.text(String(sumRej), 143, currentY + 5.0, { align: 'center' });
  doc.setTextColor(15, 18, 22);
  doc.text(`${sumActual} Pcs`, 163.5, currentY + 5.0, { align: 'center' });
  doc.text(sumShortExcess > 0 ? `+${sumShortExcess}` : String(sumShortExcess), 185.5, currentY + 5.0, { align: 'center' });

  currentY += 7.5;

  // Draw Vertical Lines for the final table segment (stopping the col1 divider before the total row)
  drawGrnTableVerticalLines(pageTableStartY, currentY, true, totalRowStartY);

  // 5. Section 3: Official Signatures Block (3 Columns)
  if (currentY + SIGNATURE_BLOCK_HEIGHT > FOOTER_RESERVED_Y) {
    doc.addPage();
    const nextStartY = drawStandardPdfHeader(doc);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 25, 28);
    doc.text(`GOODS RECEIVED NOTE (GRN) • SIGNATURES (REF: ${grn.grnNo})`, 14, nextStartY + 5);
    currentY = nextStartY + 10;
  } else {
    currentY += 8;
  }

  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, 24, 2.5, 2.5, 'FD');

  const sigCol1X = 18;
  const sigCol2X = 80;
  const sigCol3X = 142;

  // Titles
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(119, 123, 134);
  doc.text('STORE INCHARGE (RECEIVER):', sigCol1X, currentY + 5.5);
  doc.text('QUALITY APPROVED (IQC LEAD):', sigCol2X, currentY + 5.5);
  doc.text('APPROVED BY (PLANT HEAD):', sigCol3X, currentY + 5.5);

  // Names
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(23, 25, 28);
  const grnStoreReceiver = resolveSignerName(grn.storeIncharge);
  doc.text(grnStoreReceiver, sigCol1X, currentY + 12);
  doc.text(resolveSignerName(grn.qualityApprovedBy, grnStoreReceiver), sigCol2X, currentY + 12);
  doc.text(resolveSignerName(grn.approvedBy, grnStoreReceiver), sigCol3X, currentY + 12);

  // Subtitles / Stamps
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(119, 123, 134);
  doc.text('Physical Store Intake Verified', sigCol1X, currentY + 17.5);
  doc.text('Incoming IQC Inspection Passed', sigCol2X, currentY + 17.5);
  doc.text('Plant Inventory Ingestion Authorized', sigCol3X, currentY + 17.5);

  // 6. Standard Footer on All Pages with exact total pages & "Continued to Xth Page"
  const totalPages = doc.getNumberOfPages();
  const liveTimestamp = new Date().toLocaleString('en-IN');

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const hasNext = p < totalPages;
    drawStandardPdfFooter(
      doc,
      p,
      totalPages,
      'PAINTKING • Goods Received Note (DOC NO: 00 • Rev.00) • ISO 9001:2015 & IATF 16949 Certified',
      liveTimestamp,
      hasNext
    );
  }

  doc.save(`PaintKing_GRN_${grn.grnNo}.pdf`);
};

/**
 * =========================================================================
 * OFFICIAL FIRST PART APPROVAL (FPA) REPORT PDF (UNIVERSAL PAINTKING STANDARD)
 * Revamped into an editorial, spacious 2-page layout with generous whitespace,
 * clean table borders (0.45pt), #f2f2f3 headers, dedicated physical 3M tape frame,
 * CIELAB colorimetry analysis with Master Benchmark banner, and 4-party sign-offs.
 * Fixed text wrapping, column header spacing, and table vertical dividers.
 * Doc: PK-QA-FPA-001 | Issue Date: 01.01.2021 | Rev: 02 | Rev Date: 13.02.2021
 * =========================================================================
 */
interface PdfSummaryRow {
  label: string;
  value: string;
  tone?: 'pass' | 'fail' | 'gold' | 'neutral';
}

const drawPhotoModeAuditTable = (
  doc: jsPDF,
  sectionHeading: string,
  col1Title: string,
  col2Title: string,
  rows: PdfSummaryRow[],
  startY: number
): number => {
  const borderColor: [number, number, number] = [180, 185, 195];
  const leftX = 14;
  const usableW = 182;
  const rightX = leftX + usableW;
  const splitX = leftX + 64;
  let y = startY;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text(sectionHeading, leftX, y);

  y += 4.5;
  const tableStartY = y;
  const headerH = 6.5;

  doc.setFillColor(242, 242, 243);
  doc.rect(leftX, y, usableW, headerH, 'F');
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.45);
  doc.line(leftX, y, rightX, y);
  doc.line(leftX, y + headerH, rightX, y + headerH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(col1Title, leftX + 3.5, y + 4.4);
  doc.text(col2Title, splitX + 3.5, y + 4.4);
  y += headerH;

  rows.forEach((row, idx) => {
    const valLines: string[] = doc.splitTextToSize(row.value || 'N/A', usableW - (splitX - leftX) - 7);
    const lineCount = Math.min(valLines.length, 2);
    const rowH = lineCount > 1 ? 10.2 : 7.4;

    doc.setFillColor(idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 251);
    doc.rect(leftX, y, usableW, rowH, 'F');
    doc.setDrawColor(...borderColor);
    doc.setLineWidth(0.45);
    doc.line(leftX, y + rowH, rightX, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(55, 60, 70);
    doc.text(row.label, leftX + 3.5, y + (rowH / 2) + 1.0);

    doc.setFont('helvetica', row.tone === 'pass' || row.tone === 'fail' ? 'bold' : 'normal');
    doc.setFontSize(7.4);
    if (row.tone === 'pass') doc.setTextColor(16, 116, 55);
    else if (row.tone === 'fail') doc.setTextColor(220, 38, 38);
    else if (row.tone === 'gold') doc.setTextColor(138, 101, 33);
    else doc.setTextColor(23, 25, 28);

    if (lineCount <= 1) {
      doc.text(valLines[0] || 'N/A', splitX + 3.5, y + (rowH / 2) + 1.0);
    } else {
      doc.text(valLines[0], splitX + 3.5, y + 4.1);
      doc.text(valLines[1], splitX + 3.5, y + 7.9);
    }

    y += rowH;
  });

  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.45);
  doc.line(leftX, tableStartY, leftX, y);
  doc.line(splitX, tableStartY, splitX, y);
  doc.line(rightX, tableStartY, rightX, y);

  return y + 7.5;
};

export interface LiveTraceabilityStoreContext {
  jobCards?: JobCard[];
  painterAssignments?: PainterAssignment[];
  materialRequisitions?: MaterialRequisitionNote[];
  assignmentMaterialLogs?: AssignmentMaterialLog[];
  stockBatches?: StockBatch[];
  materialInwardLogs?: MaterialInwardRecord[];
  paintMixing?: PaintMixingRecord[];
  activePlant?: PlantLocation | 'ALL';
}

export interface ResolvedJobCardTraceability {
  color: string;
  paintDescription: string;
  paintBatch: string;
  thinnerBatch: string;
  hardenerBatch: string;
  chemicalBatches: Array<{ name: string; type: string; batchNo: string }>;
  painter: string;
  booth: string;
  isMaterialIssued: boolean;
}

const isPlaceholderText = (v?: string): boolean => {
  const clean = (v || '').trim();
  return !clean || /multi-colour|painter-wise|^n\/a$|^none$|^standard$/i.test(clean);
};

const sanitizeFamilyLabel = (family?: string, partDescription?: string): string => {
  const fam = (family || '').trim();
  if (!fam) return '';
  const partClean = (partDescription || '').trim().toLowerCase();
  const famLower = fam.toLowerCase();
  if (famLower === 'standard substrate family' || (partClean && famLower === `${partClean} family`)) {
    return '';
  }
  return fam;
};

export const resolveJobCardTraceability = (
  jobCard: JobCard | undefined,
  store: LiveTraceabilityStoreContext = {}
): ResolvedJobCardTraceability => {
  if (!jobCard) {
    return {
      color: '',
      paintDescription: '',
      paintBatch: '',
      thinnerBatch: '',
      hardenerBatch: '',
      chemicalBatches: [],
      painter: '',
      booth: '',
      isMaterialIssued: false
    };
  }

  const painterAssignments = store.painterAssignments || [];
  const materialRequisitions = store.materialRequisitions || [];
  const assignmentMaterialLogs = store.assignmentMaterialLogs || [];
  const stockBatches = store.stockBatches || [];
  const materialInwardLogs = store.materialInwardLogs || [];
  const paintMixing = store.paintMixing || [];

  const jcLower = jobCard.jobCardNo.toLowerCase();
  const parentLower = jobCard.parentJobCardId?.toLowerCase();
  const jcWoLower = (jobCard.woNo || jobCard.wNo || '').trim().toLowerCase();
  const jcItemCode = (jobCard.partCode || '').trim().toLowerCase();
  const plantKey = jobCard.plant || (store.activePlant === 'ALL' || !store.activePlant ? 'Haridwar' : store.activePlant);

  const linkedAssignments = painterAssignments.filter(a => {
    const aJc = (a.masterJobCardNo || a.masterJobCardId || '').toLowerCase();
    return aJc === jcLower || (Boolean(parentLower) && aJc === parentLower);
  });

  const asgMrnSet = new Set(
    linkedAssignments.map(a => (a.storeDemandMrnNo || '').trim().toLowerCase()).filter(Boolean)
  );
  const asgMinSet = new Set(
    linkedAssignments.map(a => (a.storeMinNo || '').trim().toLowerCase()).filter(Boolean)
  );

  const matchingRequisitions = materialRequisitions.filter(r => {
    const rJc = (r.jobCardNo || '').toLowerCase();
    const rWo = (r.woNo || '').trim().toLowerCase();
    const rMrn = (r.mrnNo || '').trim().toLowerCase();
    const rMin = (r.issuedSlipNo || r.minNo || '').trim().toLowerCase();
    return (
      rJc === jcLower ||
      (Boolean(parentLower) && rJc === parentLower) ||
      (Boolean(jcWoLower) && Boolean(rWo) && rWo === jcWoLower) ||
      (Boolean(rMrn) && asgMrnSet.has(rMrn)) ||
      (Boolean(rMin) && asgMinSet.has(rMin))
    );
  });

  const linkedAssignmentLogs: AssignmentMaterialLog[] = [
    ...assignmentMaterialLogs.filter(l => {
      const lJc = (l.masterJobCardNo || l.masterJobCardId || '').toLowerCase();
      return lJc === jcLower || (Boolean(parentLower) && lJc === parentLower);
    }),
    ...linkedAssignments.flatMap(a => a.materialLogs || [])
  ];

  const matchingPaintMixing = paintMixing.find(
    p => p.woNo === jobCard.woNo || (!isPlaceholderText(jobCard.color) && p.color === jobCard.color)
  );

  const isThinnerHint = (mType?: string, text?: string) =>
    mType === 'thinner' ||
    mType === 'THINNER' ||
    mType === 'Thinner' ||
    mType === 'Cleaning Solvent' ||
    /thinner|solvent|reducer/i.test(text || '');

  const isHardenerHint = (mType?: string, text?: string) =>
    mType === 'hardener' ||
    mType === 'HARDNER' ||
    mType === 'Hardener' ||
    /hardener|hardner|catalyst|activator|curing/i.test(text || '');

  const isPaintHint = (mType?: string, text?: string, category?: string) => {
    if (mType === 'substrate' || mType === 'consumable') return false;
    if (isThinnerHint(mType, text) || isHardenerHint(mType, text)) return false;
    if (
      mType === 'paint' ||
      mType === 'primer' ||
      mType === 'clear_coat' ||
      mType === 'PAINT' ||
      mType === 'PRIMER' ||
      mType === 'LEQUER' ||
      mType === 'Base Paint' ||
      mType === 'Topcoat' ||
      /paint|basecoat|topcoat|pu\b|primer|clear|lacquer|lequer|enamel|epoxy/i.test(text || '')
    ) {
      return true;
    }
    return category === 'COMPANY_CONSUMABLE' && Boolean((text || '').trim());
  };

  const issued = jobCard.issuedMaterials || [];
  const allChems: Array<{ name: string; type: string; batchNo: string }> = [];

  issued.forEach(m => {
    if (m.materialType === 'substrate' || /substrate|molded|raw piece|bezel|panel/i.test(m.itemDescription)) {
      return;
    }
    const bNo = m.batchNo || m.batchLines?.[0]?.supplierBatchNo;
    if (bNo && !allChems.some(c => c.batchNo === bNo)) {
      allChems.push({
        name: m.itemDescription,
        type: m.materialType || 'Chemical',
        batchNo: bNo
      });
    }
  });

  const paintMat = issued.find(m => isPaintHint(m.materialType, m.itemDescription, m.category));
  const thinnerMat = issued.find(m => isThinnerHint(m.materialType, m.itemDescription));
  const hardenerMat = issued.find(m => isHardenerHint(m.materialType, m.itemDescription));

  let reqPaintBatch = '';
  let reqThinnerBatch = '';
  let reqHardenerBatch = '';
  let reqPaintDesc = '';
  let planPaintBatch = '';
  let planThinnerBatch = '';
  let planHardenerBatch = '';
  const linkedGrns = new Set<string>();
  const linkedChemItemCodes = new Set<string>();
  const collectedShades = new Set<string>();

  const addShade = (raw?: string) => {
    const trimmed = (raw || '').trim();
    if (isPlaceholderText(trimmed)) return;
    trimmed.split(',').forEach(part => {
      const clean = part.trim();
      if (clean && !isPlaceholderText(clean)) collectedShades.add(clean);
    });
  };

  addShade(jobCard.color);
  linkedAssignments.forEach(a => {
    addShade(a.colorShade);
    (a.plannedMaterials || []).forEach(pm => {
      addShade(pm.colour);
      const linkedSb = pm.stockBatchId ? stockBatches.find(sb => sb.batchId === pm.stockBatchId) : undefined;
      if (linkedSb?.colour) addShade(linkedSb.colour);
      if (linkedSb?.grnNo) linkedGrns.add(linkedSb.grnNo.trim().toLowerCase());
      if (linkedSb?.itemCode) linkedChemItemCodes.add(linkedSb.itemCode.trim().toLowerCase());

      if (!reqPaintDesc && isPaintHint(pm.materialType, pm.materialName, 'COMPANY_CONSUMABLE') && pm.materialName) {
        reqPaintDesc = pm.materialName.trim();
      }
      const pmBatch = (pm.batchNumber || linkedSb?.supplierBatchNo || '').trim();
      if (!pmBatch) return;
      if (!planPaintBatch && isPaintHint(pm.materialType, pm.materialName, 'COMPANY_CONSUMABLE')) {
        planPaintBatch = pmBatch;
      } else if (!planThinnerBatch && isThinnerHint(pm.materialType, pm.materialName)) {
        planThinnerBatch = pmBatch;
      } else if (!planHardenerBatch && isHardenerHint(pm.materialType, pm.materialName)) {
        planHardenerBatch = pmBatch;
      }
    });
  });

  matchingRequisitions.forEach(req => {
    addShade(req.colorName);
    (req.painterDemands || []).forEach(pd => {
      addShade(pd.colorShade);
      (pd.companyMaterials || []).forEach(cm => {
        addShade(cm.colour);
        if (!reqPaintDesc && isPaintHint(cm.materialType, cm.materialName, 'COMPANY_CONSUMABLE') && cm.materialName) {
          reqPaintDesc = cm.materialName.trim();
        }
      });
    });

    if (req.sourceGrnNo) {
      req.sourceGrnNo.split(',').forEach(g => {
        const clean = g.trim().toLowerCase();
        if (clean) linkedGrns.add(clean);
      });
    }

    (req.requisitionLines || []).forEach(rl => {
      if (rl.category === 'PARTY_MATERIAL' || rl.materialType === 'substrate') return;
      if (rl.itemCode) linkedChemItemCodes.add(rl.itemCode.trim().toLowerCase());
      addShade(rl.colour);

      if (!reqPaintDesc && isPaintHint(rl.materialType, rl.itemName, rl.category) && rl.itemName) {
        reqPaintDesc = rl.itemName.trim();
      }

      const issuedLineBatches = (rl.issuedLines || [])
        .map(il => {
          if (il.grnNo) linkedGrns.add(il.grnNo.trim().toLowerCase());
          if (il.supplierBatchNo) return il.supplierBatchNo;
          return il.batchId ? stockBatches.find(sb => sb.batchId === il.batchId)?.supplierBatchNo || '' : '';
        })
        .filter(Boolean);

      const batchVal = issuedLineBatches[0] || '';
      if (!batchVal) return;

      if (!reqPaintBatch && isPaintHint(rl.materialType, rl.itemName, rl.category)) {
        reqPaintBatch = batchVal;
      } else if (!reqThinnerBatch && isThinnerHint(rl.materialType, rl.itemName)) {
        reqThinnerBatch = batchVal;
      } else if (!reqHardenerBatch && isHardenerHint(rl.materialType, rl.itemName)) {
        reqHardenerBatch = batchVal;
      }
    });

    const legacyIssuedLines = (req as MaterialRequisitionNote & {
      issuedBatchLines?: Array<{ batchId?: string; supplierBatchNo?: string; grnNo?: string }>;
    }).issuedBatchLines || [];
    [...(req.batchLines || []), ...legacyIssuedLines].forEach(bl => {
      if (bl.grnNo) linkedGrns.add(bl.grnNo.trim().toLowerCase());
      const sb = bl.batchId ? stockBatches.find(s => s.batchId === bl.batchId) : undefined;
      if (sb?.colour) addShade(sb.colour);
      if (!reqPaintDesc && sb && isPaintHint(sb.materialType, sb.itemName, sb.category) && sb.itemName) {
        reqPaintDesc = sb.itemName.trim();
      }

      const bVal = bl.supplierBatchNo || sb?.supplierBatchNo || '';
      if (!bVal || sb?.materialType === 'substrate') return;

      if (!reqPaintBatch && (sb ? isPaintHint(sb.materialType, sb.itemName, sb.category) : !/thinner|solvent|reducer|hardener|catalyst/i.test(bVal))) {
        reqPaintBatch = bVal;
      } else if (!reqThinnerBatch && (sb ? isThinnerHint(sb.materialType, sb.itemName) : /thinner|solvent|reducer/i.test(bVal))) {
        reqThinnerBatch = bVal;
      } else if (!reqHardenerBatch && (sb ? isHardenerHint(sb.materialType, sb.itemName) : /hardener|catalyst/i.test(bVal))) {
        reqHardenerBatch = bVal;
      }
    });
  });

  const logPaintEntry = linkedAssignmentLogs.find(l => isPaintHint(l.materialType, l.materialName, 'COMPANY_CONSUMABLE'));
  const logPaintBatch = logPaintEntry?.batchNumber || '';
  const logThinnerBatch =
    linkedAssignmentLogs.find(l => Boolean(l.batchNumber) && isThinnerHint(l.materialType, l.materialName))?.batchNumber || '';
  const logHardenerBatch =
    linkedAssignmentLogs.find(l => Boolean(l.batchNumber) && isHardenerHint(l.materialType, l.materialName))?.batchNumber || '';

  const linkedStockPaintObj = stockBatches.find(
    sb =>
      (!sb.plant || sb.plant === plantKey) &&
      isPaintHint(sb.materialType, sb.itemName, sb.category) &&
      ((sb.grnNo && linkedGrns.has(sb.grnNo.toLowerCase())) ||
        (sb.itemCode && (linkedChemItemCodes.has(sb.itemCode.toLowerCase()) || sb.itemCode.toLowerCase() === jcItemCode)) ||
        (sb.partCode && sb.partCode.toLowerCase() === jcItemCode))
  );
  const linkedStockPaintBatch = linkedStockPaintObj?.supplierBatchNo || '';
  if (linkedStockPaintObj?.colour) addShade(linkedStockPaintObj.colour);

  const linkedStockThinnerBatch =
    stockBatches.find(
      sb =>
        (!sb.plant || sb.plant === plantKey) &&
        Boolean(sb.supplierBatchNo) &&
        isThinnerHint(sb.materialType, sb.itemName) &&
        ((sb.grnNo && linkedGrns.has(sb.grnNo.toLowerCase())) ||
          (sb.itemCode && (linkedChemItemCodes.has(sb.itemCode.toLowerCase()) || sb.itemCode.toLowerCase() === jcItemCode)) ||
          (sb.partCode && sb.partCode.toLowerCase() === jcItemCode))
    )?.supplierBatchNo || '';

  const linkedInwardItems = materialInwardLogs
    .filter(inw => {
      if (inw.plant && inw.plant !== plantKey) return false;
      const grnMatch = inw.grnNo && linkedGrns.has(inw.grnNo.toLowerCase());
      const poMatch = Boolean(jcWoLower) && Boolean(inw.poNumber) && inw.poNumber.trim().toLowerCase() === jcWoLower;
      const itemCodeMatch = (inw.items || []).some(
        it =>
          Boolean(it.itemCode) &&
          (linkedChemItemCodes.has(it.itemCode!.trim().toLowerCase()) ||
            (Boolean(jcItemCode) && it.itemCode!.trim().toLowerCase() === jcItemCode))
      );
      return grnMatch || poMatch || itemCodeMatch;
    })
    .flatMap(inw => inw.items || []);

  const inwardPaintItem = linkedInwardItems.find(it => isPaintHint(it.materialType, it.materialName));
  const inwardPaintBatch = inwardPaintItem?.batchNo || '';
  const inwardThinnerBatch =
    linkedInwardItems.find(it => Boolean(it.batchNo) && isThinnerHint(it.materialType, it.materialName))?.batchNo || '';

  if (matchingPaintMixing?.color) addShade(matchingPaintMixing.color);

  const resolvedColor =
    collectedShades.size > 0
      ? Array.from(collectedShades).join(', ')
      : !isPlaceholderText(jobCard.color)
      ? jobCard.color || ''
      : '';

  const jcPaintDesc = (jobCard as JobCard & { paintDescription?: string }).paintDescription;
  const resolvedPaintDescription =
    (!isPlaceholderText(jcPaintDesc) ? jcPaintDesc : '') ||
    paintMat?.itemDescription ||
    reqPaintDesc ||
    logPaintEntry?.materialName ||
    linkedStockPaintObj?.itemName ||
    inwardPaintItem?.materialName ||
    matchingPaintMixing?.paintCode ||
    '';

  const resolvedPaintBatch =
    jobCard.paintBatch ||
    paintMat?.batchNo ||
    paintMat?.batchLines?.[0]?.supplierBatchNo ||
    reqPaintBatch ||
    logPaintBatch ||
    planPaintBatch ||
    matchingPaintMixing?.paintBatch ||
    linkedStockPaintBatch ||
    inwardPaintBatch ||
    '';

  const resolvedThinnerBatch =
    jobCard.thinnerBatch ||
    thinnerMat?.batchNo ||
    thinnerMat?.batchLines?.[0]?.supplierBatchNo ||
    reqThinnerBatch ||
    logThinnerBatch ||
    planThinnerBatch ||
    matchingPaintMixing?.thinnerBatch ||
    linkedStockThinnerBatch ||
    inwardThinnerBatch ||
    '';

  const resolvedHardenerBatch =
    jobCard.hardenerBatch ||
    hardenerMat?.batchNo ||
    hardenerMat?.batchLines?.[0]?.supplierBatchNo ||
    reqHardenerBatch ||
    logHardenerBatch ||
    planHardenerBatch ||
    matchingPaintMixing?.hardenerBatch ||
    '';

  if (allChems.length === 0) {
    if (resolvedPaintBatch) {
      allChems.push({ name: resolvedPaintDescription || 'Paint Basecoat', type: 'paint', batchNo: resolvedPaintBatch });
    }
    if (resolvedHardenerBatch) {
      allChems.push({ name: 'Hardener Catalyst', type: 'hardener', batchNo: resolvedHardenerBatch });
    }
    if (resolvedThinnerBatch) {
      allChems.push({ name: 'Thinner / Reducer', type: 'thinner', batchNo: resolvedThinnerBatch });
    }
  }

  const assignedPainter =
    jobCard.assignedPainterName ||
    jobCard.painterName ||
    Array.from(new Set(linkedAssignments.map(a => a.painterName).filter(Boolean))).join(', ') ||
    '';

  const resolvedBooth =
    jobCard.boothNo ||
    Array.from(new Set(linkedAssignments.map(a => a.boothNumber).filter(Boolean))).join(', ') ||
    '';

  const hasIssuedReq = matchingRequisitions.some(
    r => {
      const legacyBatchLines = (r as MaterialRequisitionNote & { issuedBatchLines?: unknown[] }).issuedBatchLines;
      return (
        Boolean(r.issuedSlipNo) ||
        Boolean(r.minNo) ||
        r.status === 'Dispatched by Store' ||
        r.status === 'Partially Issued' ||
        (r.batchLines && r.batchLines.length > 0) ||
        (legacyBatchLines && legacyBatchLines.length > 0) ||
        (r.requisitionLines && r.requisitionLines.some(rl => (rl.issuedLines?.length || 0) > 0 || (rl.issuedQty || 0) > 0))
      );
    }
  );
  const jcLinkedMin = (jobCard as JobCard & { linkedMinNo?: string }).linkedMinNo;
  const isMaterialIssued = Boolean(
    hasIssuedReq ||
      linkedAssignmentLogs.length > 0 ||
      jcLinkedMin ||
      jobCard.paintBatch ||
      (jobCard.issuedMaterials && jobCard.issuedMaterials.some(m => m.batchNo || (m.batchLines && m.batchLines.length > 0)))
  );

  return {
    color: resolvedColor,
    paintDescription: resolvedPaintDescription,
    paintBatch: resolvedPaintBatch,
    thinnerBatch: resolvedThinnerBatch,
    hardenerBatch: resolvedHardenerBatch,
    chemicalBatches: allChems,
    painter: assignedPainter,
    booth: resolvedBooth,
    isMaterialIssued
  };
};

export const downloadStandardFPAPdf = async (
  fpa: FPARecord,
  liveContext?: LiveTraceabilityStoreContext
): Promise<void> => {
  const isPhotoMode = fpa.submissionMode === 'PHOTO_UPLOAD';
  const matchedJc = liveContext?.jobCards?.find(
    j =>
      (fpa.jobCardNo && j.jobCardNo?.toLowerCase() === fpa.jobCardNo.toLowerCase()) ||
      (fpa.woNo && (j.woNo || j.wNo || '').toLowerCase() === fpa.woNo.toLowerCase())
  );
  const liveTrace = resolveJobCardTraceability(matchedJc, liveContext);

  const effectivePaintDesc =
    (!isPlaceholderText(fpa.paintDescription) ? fpa.paintDescription : '') || liveTrace.paintDescription;
  const effectiveColor =
    (!isPlaceholderText(fpa.color) ? fpa.color : '') || liveTrace.color;
  const effectiveFamily = sanitizeFamilyLabel(fpa.family || matchedJc?.family, fpa.partDescription || matchedJc?.partDescription);
  const effectivePaintBatch =
    (!isPlaceholderText(fpa.paintBatch) ? fpa.paintBatch : '') || liveTrace.paintBatch;
  const effectiveThinnerBatch =
    (!isPlaceholderText(fpa.thinnerBatch) ? fpa.thinnerBatch : '') || liveTrace.thinnerBatch;
  const effectiveHardenerBatch =
    (!isPlaceholderText(fpa.hardenerBatch) ? fpa.hardenerBatch : '') || liveTrace.hardenerBatch;
  const effectivePainter = (!isPlaceholderText(fpa.painter) ? fpa.painter : '') || liveTrace.painter;
  const effectiveBooth = (!isPlaceholderText(fpa.booth) ? fpa.booth : '') || liveTrace.booth;

  const fpaProofPhotos = await getValidProofPhotosAsync([
    { label: 'Manual FPA Report Sheet & Piece Proof Photo', dataUrl: fpa.manualReportPhotoUrl },
    { label: 'Adhesion Tape Impression + Master Sample Photo', dataUrl: fpa.tapeSamplePhotoUrl },
    { label: 'First Piece / Production Component Proof Photo', dataUrl: fpa.productionPiecePhotoUrl }
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;
  const liveTimestamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  // Top PaintKing Official Header
  const startY = drawStandardPdfHeader(doc);

  // 1. Document Title & Control Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('FIRST PART APPROVAL (FPA) QUALITY REPORT', 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(138, 101, 33);
  doc.text(
    isPhotoMode
      ? 'DOC: PK-QA-FPA-001 • GATE 1 (MANUAL PHOTO MODE)'
      : 'DOC: PK-QA-FPA-001 • QUALITY GATE 1',
    196,
    startY + 5,
    { align: 'right' }
  );

  // 2. Section 1: Standard 3-Row Metadata Container
  const metaY = startY + 8;
  const metaBoxHeight = 44;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, metaBoxHeight, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 60, 70);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1] + '...', x, valueY + 2.2);
    }
  };

  // Row 1: REPORT NO. (JOB CARD) | DATE & STARTUP/APPROVAL TIME | PLANT & PAINTING BOOTH
  const repText = `${fpa.reportNo} (${fpa.jobCardNo || 'N/A'})`;
  const timeText = `${formatDateDDMMYYYY(fpa.date)} • Start: ${fpa.startupTime || 'N/A'} | Appr: ${fpa.approvalTime || 'N/A'}`;
  const plantText = `${fpa.plant || 'N/A'} Unit • Booth: ${effectiveBooth || 'N/A'}`;
  drawMetaField('REPORT NO. (JOB CARD REF)', repText, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('DATE, STARTUP & APPROVAL TIME', timeText, metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('PLANT & PAINTING BOOTH', plantText, metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: WORK ORDER NUMBER | CUSTOMER / PARTY NAME | PAINT DESCRIPTION & SHADE
  const shadeText =
    effectivePaintDesc && effectiveColor
      ? `${effectivePaintDesc} (${effectiveColor})`
      : effectivePaintDesc || effectiveColor || 'N/A';
  drawMetaField('WORK ORDER NUMBER', fpa.woNo || 'N/A', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('CUSTOMER NAME', fpa.customer || 'N/A', metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('PAINT DESCRIPTION & SHADE', shadeText, metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PART CODE, DESC & FAMILY | PAINT & THINNER BATCH NO. | PAINTER & LINE PARAMS
  const partText = `${fpa.partCode || 'N/A'} - ${fpa.partDescription || 'N/A'}${effectiveFamily ? ` [${effectiveFamily}]` : ''}`;

  const batchParts: string[] = [
    `Paint: ${effectivePaintBatch || 'N/A'}`,
    `Thinner: ${effectiveThinnerBatch || 'N/A'}`
  ];
  if (effectiveHardenerBatch) batchParts.push(`Hardener: ${effectiveHardenerBatch}`);
  const batchText = batchParts.join(' | ');

  const viscPart = !isPhotoMode && fpa.viscositySec && fpa.viscositySec > 0 ? ` | Visc: ${fpa.viscositySec}s (Ford-4)` : '';
  const glossPart = fpa.glossGU !== undefined ? ` | Gloss: ${fpa.glossGU} GU` : '';
  const painterViscText = `${effectivePainter || 'N/A'}${viscPart}${glossPart}`;
  drawMetaField('PART CODE, DESC & FAMILY', partText, metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('PAINT & THINNER BATCH NO.', batchText, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('PAINTER & LINE PARAMETERS', painterViscText, metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  let currentY = metaY + metaBoxHeight + 8;

  const hasFpaDelta =
    !isPhotoMode &&
    fpa.requiresDeltaE !== false &&
    (fpa.deltaE !== undefined || Boolean(fpa.deltaSamples?.deltaE?.length));

  if (isPhotoMode) {
    const isApproved = fpa.overallResult === 'Approved';
    const attachedLabels = [
      fpa.tapeSamplePhotoUrl ? 'Tape + Master Sample Photo' : '',
      fpa.productionPiecePhotoUrl ? 'Production Piece(s) Photo' : '',
      fpa.manualReportPhotoUrl ? 'Manual FPA Sheet Photo' : ''
    ].filter(Boolean);

    currentY = drawPhotoModeAuditTable(
      doc,
      '1. MANUAL FPA SUBMISSION & PHOTOGRAPHIC PROOF DISPOSITION (GATE 1)',
      'VERIFICATION ITEM',
      'RECORDED STATUS & PHYSICAL EVIDENCE',
      [
        {
          label: 'Submission Workflow',
          value: 'Upload Manual Photo Mode (Physical Tape & Production Piece Evidence)',
          tone: 'gold'
        },
        {
          label: 'Gate 1 QA Decision',
          value: isApproved
            ? 'APPROVED — Cleared for Mass Production & IPQC Gate 2'
            : `${(fpa.overallResult || 'HOLD').toUpperCase()} — Lot Held Pending Corrective Action`,
          tone: isApproved ? 'pass' : 'fail'
        },
        {
          label: 'Tape & Master Sample',
          value: fpa.tapeSamplePhotoUrl ? 'Photographic Proof Attached (See Page 2 Annex)' : 'Not Attached',
          tone: fpa.tapeSamplePhotoUrl ? 'pass' : 'fail'
        },
        {
          label: 'Production Piece Proof',
          value: fpa.productionPiecePhotoUrl ? 'Photographic Proof Attached (See Page 2 Annex)' : 'Not Attached',
          tone: fpa.productionPiecePhotoUrl ? 'pass' : 'fail'
        },
        {
          label: 'Colorimetry (Delta-E)',
          value: 'Not Applicable in Manual Photo Mode (OQC Gate 3 Inherits N/A)'
        },
        {
          label: 'Annex Index',
          value:
            fpaProofPhotos.length > 0
              ? `${fpaProofPhotos.length} Proof Image(s) Embedded on Page 2 (${attachedLabels.join(' + ')})`
              : 'No downloadable proof images attached to record',
          tone: fpaProofPhotos.length > 0 ? 'neutral' : 'fail'
        }
      ],
      currentY
    );
  } else {
  // =========================================================================
  // TABLE 1: VISUAL TEST (SR NO 1) ACROSS S1 TO S5 SAMPLES
  // Parameters: Bubble, Dust Spot, Over Paint, Paint Missing, Colour, Overall Finishing
  // =========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('1. VISUAL TEST & SURFACE FINISH EVALUATION (5 CONSECUTIVE SAMPLES)', 14, currentY);

  currentY += 4.5;
  const visTableStartY = currentY;
  const visColX = [14, 23, 56, 92, 126, 196];
  const sampleSubColX = [126, 140, 154, 168, 182, 196];
  const sampleHeaders = ['S1', 'S2', 'S3', 'S4', 'S5'];

  // Table Header
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 6.2, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.line(14, currentY, 196, currentY);
  doc.line(14, currentY + 6.2, 196, currentY + 6.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('SR', 18.5, currentY + 4.2, { align: 'center' });
  doc.text('PARAMETER', 25, currentY + 4.2);
  doc.text('SPECIFICATION', 58, currentY + 4.2);
  doc.text('TECH', 94, currentY + 4.2);

  sampleHeaders.forEach((sh, sIdx) => {
    const subCenterX = sampleSubColX[sIdx] + (sampleSubColX[sIdx + 1] - sampleSubColX[sIdx]) / 2;
    doc.text(sh, subCenterX, currentY + 4.2, { align: 'center' });
  });

  currentY += 6.2;

  const visualParams = [
    { code: 'A', name: 'Bubble / Solvent Pop', spec: 'Not Allowed (Zero)', tech: 'Visual', key: 'bubble' as keyof FPAVisualCheckRow },
    { code: 'B', name: 'Dust Spot / Particle Nibs', spec: 'Not Allowed (Zero)', tech: 'Visual', key: 'dustSpot' as keyof FPAVisualCheckRow },
    { code: 'C', name: 'Over Paint / Runs / Sags', spec: 'Not Allowed (Zero)', tech: 'Visual', key: 'overPaint' as keyof FPAVisualCheckRow },
    { code: 'D', name: 'Paint Missing / Dry Spray', spec: 'Not Allowed (Zero)', tech: 'Visual', key: 'paintMissing' as keyof FPAVisualCheckRow },
    { code: 'E', name: 'Colour Shade Match', spec: 'As Per Approved Plaque', tech: 'Visual', key: 'colour' as keyof FPAVisualCheckRow },
    { code: 'F', name: 'Overall Finishing & Gloss', spec: 'Perfect (Uniform Texture)', tech: 'Visual', key: 'overallFinishing' as keyof FPAVisualCheckRow }
  ];

  visualParams.forEach((vp, vpIdx) => {
    const isEven = vpIdx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(14, currentY, 182, 5.4, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 5.4, 196, currentY + 5.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text(vp.code, 18.5, currentY + 3.7, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.text(vp.name, 25, currentY + 3.7);
    doc.text(vp.spec, 58, currentY + 3.7);
    doc.text(vp.tech, 94, currentY + 3.7);

    // Render S1 - S5 values
    doc.setFont('helvetica', 'bold');
    sampleHeaders.forEach((_, sIdx) => {
      const sampleFallback = fpa[`sample${sIdx + 1}` as 'sample1' | 'sample2' | 'sample3' | 'sample4' | 'sample5'];
      const cellVal = fpa.visualChecks?.[vp.key]?.[sIdx] ?? sampleFallback;
      const subCenterX = sampleSubColX[sIdx] + (sampleSubColX[sIdx + 1] - sampleSubColX[sIdx]) / 2;
      if (cellVal === 'Pass') {
        doc.setTextColor(16, 116, 55);
        doc.text('OK', subCenterX, currentY + 3.7, { align: 'center' });
      } else if (cellVal === 'Fail') {
        doc.setTextColor(220, 38, 38);
        doc.text('FAIL', subCenterX, currentY + 3.7, { align: 'center' });
      } else {
        doc.setTextColor(119, 123, 134);
        doc.text('-', subCenterX, currentY + 3.7, { align: 'center' });
      }
    });

    currentY += 5.4;
  });

  // Vertical lines for Table 1 (All columns connect to the top border)
  visColX.forEach(x => {
    doc.line(x, visTableStartY, x, currentY);
  });
  sampleSubColX.slice(1, -1).forEach(x => {
    doc.line(x, visTableStartY, x, currentY);
  });

  currentY += 6.5;

  // =========================================================================
  // SECTION 2: ADHESION TEST (ASTM 5B CROSS CUT WITH DEDICATED TAPE BOX)
  // =========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('2. CROSS-HATCH ADHESION TEST & PHYSICAL TAPE SPECIMEN (ASTM D3359 / 5B)', 14, currentY);

  currentY += 4.5;
  const adhRowH = 22;

  // Outer Box Frame
  doc.setFillColor(255, 255, 255);
  doc.rect(14, currentY, 182, adhRowH, 'FD');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(14, currentY, 182, adhRowH, 'S');

  doc.line(23, currentY, 23, currentY + adhRowH);
  doc.line(80, currentY, 80, currentY + adhRowH);
  doc.line(120, currentY, 120, currentY + adhRowH);

  // Sr: A
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('A', 18.5, currentY + adhRowH / 2 + 1, { align: 'center' });

  // Col 2: Parameter Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('Cross-Cut Tape Adhesion Test', 27, currentY + adhRowH / 2 + 1.2);

  // Col 3: Pass / Fail box
  const isAdhOk = fpa.crossCutTest === 'Pass' && (fpa.adhesionPercent ?? 100) === 100;
  const statusBoxW = 28;
  const statusBoxH = 12;
  const statusBoxX = 80 + (40 - statusBoxW) / 2;
  const statusBoxY = currentY + (adhRowH - statusBoxH) / 2;

  doc.setDrawColor(isAdhOk ? 16 : 220, isAdhOk ? 116 : 38, isAdhOk ? 55 : 38);
  doc.setLineWidth(0.4);
  doc.setFillColor(isAdhOk ? 240 : 254, isAdhOk ? 253 : 242, isAdhOk ? 244 : 242);
  doc.roundedRect(statusBoxX, statusBoxY, statusBoxW, statusBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.0);
  doc.setTextColor(isAdhOk ? 16 : 220, isAdhOk ? 116 : 38, isAdhOk ? 55 : 38);
  doc.text(isAdhOk ? 'Pass' : 'Fail', statusBoxX + statusBoxW / 2, statusBoxY + statusBoxH / 2 + 1.5, { align: 'center' });

  // Col 4: Physical Tape Impression Box
  const tapeBoxW = 66;
  const tapeBoxH = 15;
  const tapeBoxX = 120 + (76 - tapeBoxW) / 2;
  const tapeBoxY = currentY + (adhRowH - tapeBoxH) / 2;

  doc.setDrawColor(90, 95, 105);
  doc.setLineWidth(0.4);
  doc.roundedRect(tapeBoxX, tapeBoxY, tapeBoxW, tapeBoxH, 1.5, 1.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(50, 55, 65);
  doc.text(
    fpa.tapeSamplePhotoUrl ? 'Tape Impression (Photo on Page 2)' : 'Tape Impression',
    tapeBoxX + tapeBoxW / 2,
    tapeBoxY + tapeBoxH / 2 + 1.2,
    { align: 'center' }
  );

  currentY += adhRowH + 6.5;

  // =========================================================================
  // TABLE 3: CIELAB SPECTROMETER COLORIMETRIC DELTA-E TEST ACROSS S1 TO S5
  // =========================================================================
  if (!hasFpaDelta) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(23, 25, 28);
    doc.text('3. CIELAB SPECTROPHOTOMETER COLOR DELTA TEST (OPTIONAL / PARTY-SPECIFIC)', 14, currentY);

    currentY += 4.5;
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setFillColor(242, 242, 243);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.roundedRect(14, currentY, 182, 10, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 105, 115);
    doc.text('NOT APPLICABLE / SKIPPED IN FPA - Visual (5/5) & Cross-Cut 5B Adhesion Verified Only', 105, currentY + 6.2, { align: 'center' });
    currentY += 15.0;
  } else {
    const deltaLimit = fpa.deltaToleranceLimit !== undefined ? Number(fpa.deltaToleranceLimit) : 0.70;
    const rawMasterL = fpa.masterLab?.masterL ?? fpa.masterL;
    const rawMasterA = fpa.masterLab?.masterA ?? fpa.masterA;
    const rawMasterB = fpa.masterLab?.masterB ?? fpa.masterB;
    const masterL = rawMasterL !== undefined && rawMasterL !== '' ? Number(rawMasterL).toFixed(2) : 'N/A';
    const masterA = rawMasterA !== undefined && rawMasterA !== '' ? Number(rawMasterA).toFixed(2) : 'N/A';
    const masterB = rawMasterB !== undefined && rawMasterB !== '' ? Number(rawMasterB).toFixed(2) : 'N/A';
    const plaqueRef = fpa.masterLab?.masterPlaqueRef || 'N/A';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(23, 25, 28);
    doc.text(`3. CIELAB SPECTROPHOTOMETER COLOR DELTA TEST (TOLERANCE: Delta-E <= ${deltaLimit.toFixed(2)})`, 14, currentY);

    currentY += 4.5;
    const deltaTableStartY = currentY;
    const deltaCols = [14, 23, 56, 92, 126, 196];

    // Table Header
    doc.setFillColor(242, 242, 243);
    doc.rect(14, currentY, 182, 6.2, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY, 196, currentY);
    doc.line(14, currentY + 6.2, 196, currentY + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text('SR', 18.5, currentY + 4.2, { align: 'center' });
    doc.text('PARAMETER', 25, currentY + 4.2);
    doc.text('MASTER TARGET', 74, currentY + 4.2, { align: 'center' });
    doc.text('INSTRUMENT', 109, currentY + 4.2, { align: 'center' });

    sampleHeaders.forEach((sh, sIdx) => {
      const subCenterX = sampleSubColX[sIdx] + (sampleSubColX[sIdx + 1] - sampleSubColX[sIdx]) / 2;
      doc.text(sh, subCenterX, currentY + 4.2, { align: 'center' });
    });

    currentY += 6.2;

    const formatLabSeries = (arr?: Array<number | string>, singleVal?: number): string[] => {
      if (arr && arr.length > 0) {
        return sampleHeaders.map((_, i) => {
          const val = arr[i];
          if (val === undefined || val === '' || isNaN(Number(val))) return '-';
          return Number(val).toFixed(2);
        });
      }
      const singleStr = singleVal !== undefined && !isNaN(Number(singleVal)) ? Number(singleVal).toFixed(2) : '-';
      return [singleStr, '-', '-', '-', '-'];
    };

    const deltaRowsData = [
      {
        code: 'A',
        param: 'L* (Lightness / Darkness)',
        master: masterL,
        tech: 'Spectrometer',
        vals: formatLabSeries(fpa.deltaSamples?.L, fpa.L)
      },
      {
        code: 'B',
        param: 'a* (Red / Green Axis)',
        master: masterA,
        tech: 'Spectrometer',
        vals: formatLabSeries(fpa.deltaSamples?.a, fpa.a)
      },
      {
        code: 'C',
        param: 'b* (Yellow / Blue Axis)',
        master: masterB,
        tech: 'Spectrometer',
        vals: formatLabSeries(fpa.deltaSamples?.b, fpa.b)
      },
      {
        code: 'D',
        param: 'Delta-E (Color Variance)',
        master: `<= ${deltaLimit.toFixed(2)}`,
        tech: 'Spectrometer',
        vals: formatLabSeries(fpa.deltaSamples?.deltaE, fpa.deltaE)
      }
    ];

    deltaRowsData.forEach((dr, drIdx) => {
      const isDeltaRow = dr.code === 'D';
      if (isDeltaRow) {
        doc.setFillColor(250, 247, 237);
      } else {
        const isEven = drIdx % 2 === 0;
        doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
      }
      doc.rect(14, currentY, 182, 5.4, 'F');
      doc.setDrawColor(...TABLE_BORDER_COLOR);
      doc.setLineWidth(TABLE_LINE_WIDTH);
      doc.line(14, currentY + 5.4, 196, currentY + 5.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(23, 25, 28);
      doc.text(dr.code, 18.5, currentY + 3.7, { align: 'center' });

      doc.setFont('helvetica', isDeltaRow ? 'bold' : 'normal');
      if (isDeltaRow) {
        doc.setTextColor(138, 101, 33);
      } else {
        doc.setTextColor(23, 25, 28);
      }
      doc.text(dr.param, 25, currentY + 3.7);

      doc.setFont('helvetica', 'bold');
      doc.text(dr.master, 74, currentY + 3.7, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(70, 75, 85);
      doc.text(dr.tech, 109, currentY + 3.7, { align: 'center' });

      sampleHeaders.forEach((_, sIdx) => {
        const cellVal = dr.vals[sIdx] || '-';
        const numVal = parseFloat(cellVal);
        const subCenterX = sampleSubColX[sIdx] + (sampleSubColX[sIdx + 1] - sampleSubColX[sIdx]) / 2;

        if (isDeltaRow) {
          doc.setFont('helvetica', 'bold');
          if (isNaN(numVal)) {
            doc.setTextColor(119, 123, 134);
          } else if (numVal <= deltaLimit) {
            doc.setTextColor(16, 116, 55);
          } else {
            doc.setTextColor(220, 38, 38);
          }
          doc.text(cellVal, subCenterX, currentY + 3.7, { align: 'center' });
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(23, 25, 28);
          doc.text(cellVal, subCenterX, currentY + 3.7, { align: 'center' });
        }
      });

      currentY += 5.4;
    });

    deltaCols.forEach(x => {
      doc.line(x, deltaTableStartY, x, currentY);
    });
    sampleSubColX.slice(1, -1).forEach(x => {
      doc.line(x, deltaTableStartY, x, currentY);
    });

    // Consolidated Delta Compliance Bar
    doc.setFillColor(242, 242, 243);
    doc.rect(14, currentY, 182, 5.0, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + 5.0, 196, currentY + 5.0);
    doc.line(14, currentY, 14, currentY + 5.0);
    doc.line(196, currentY, 196, currentY + 5.0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(23, 25, 28);
    doc.text(`REFERENCE BENCHMARK: ${plaqueRef.toUpperCase()}`, 17, currentY + 3.5);

    const numericDeltas = deltaRowsData[3].vals.map(v => parseFloat(v)).filter(n => !isNaN(n));
    const isOverallDeltaPass = numericDeltas.length > 0 && numericDeltas.every(n => n <= deltaLimit);
    if (isOverallDeltaPass) {
      doc.setTextColor(16, 116, 55);
      doc.text(`[PASS] RECORDED SAMPLES WITHIN TOLERANCE (Delta-E <= ${deltaLimit.toFixed(2)})`, 193, currentY + 3.5, { align: 'right' });
    } else if (numericDeltas.length === 0) {
      doc.setTextColor(119, 123, 134);
      doc.text('[N/A] NO NUMERIC DELTA-E READINGS LOGGED', 193, currentY + 3.5, { align: 'right' });
    } else {
      doc.setTextColor(220, 38, 38);
      doc.text(`[FAIL] COLOR TOLERANCE BREACH (Delta-E > ${deltaLimit.toFixed(2)})`, 193, currentY + 3.5, { align: 'right' });
    }

    currentY += 9.0;
  }
  }

  // =========================================================================
  // SECTION 4: REMARKS & JOINT AUTHORIZATION SIGN-OFF BLOCK (4 COLUMNS)
  // =========================================================================
  const defaultFpaRemarks = isPhotoMode
    ? fpa.overallResult === 'Approved'
      ? 'Manual FPA physical sheet and photographic proof verified. Cleared for production.'
      : `Manual FPA placed on ${fpa.overallResult || 'Hold'}. Corrective action required before mass run.`
    : fpa.overallResult === 'Approved'
    ? hasFpaDelta
      ? 'Visual 5/5 OK, Cross-Cut 100% adhesion and Spectrometer Delta-E verified. Cleared for mass production run.'
      : 'Visual 5/5 OK and Cross-Cut 100% adhesion verified (Spectrometer Delta-E N/A). Cleared for mass production run.'
    : `FPA inspection marked ${fpa.overallResult || 'Hold'}. Lot held for corrective action and re-audit.`;

  const qeRemarks = (fpa.remarks || defaultFpaRemarks).replace(/\s+/g, ' ').trim();
  const qeLines: string[] = doc.splitTextToSize(qeRemarks, 174);
  const fpaRemarkH = qeLines.length > 1 ? 14.5 : 12.0;

  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, fpaRemarkH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('QUALITY ENGINEER COMMENTS & DISPOSITION:', 18, currentY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(qeLines[0] || '-', 18, currentY + 8.6);
  if (qeLines.length > 1) {
    doc.text(qeLines[1], 18, currentY + 12.0);
  }

  currentY += fpaRemarkH + 4.0;

  // 4-Party Department Signatures
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, currentY, 182, 20, 2.5, 2.5, 'FD');

  const sigColW = 182 / 4; // 45.5mm each
  const sig1X = 14 + 4;
  const sig2X = 14 + sigColW + 4;
  const sig3X = 14 + sigColW * 2 + 4;
  const sig4X = 14 + sigColW * 3 + 4;

  // Internal vertical dividers
  doc.line(14 + sigColW, currentY, 14 + sigColW, currentY + 20);
  doc.line(14 + sigColW * 2, currentY, 14 + sigColW * 2, currentY + 20);
  doc.line(14 + sigColW * 3, currentY, 14 + sigColW * 3, currentY + 20);

  // Column 1: Painter
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('ACCEPTANCE PAINTER:', sig1X, currentY + 4.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(23, 25, 28);
  doc.text(
    (fpa.acceptancePainter && !/^floor painter$/i.test(fpa.acceptancePainter.trim())
      ? fpa.acceptancePainter
      : effectivePainter) || 'N/A',
    sig1X,
    currentY + 11.0
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.0);
  doc.setTextColor(100, 105, 115);
  doc.text('Sample Master Received', sig1X, currentY + 16.0);

  // Column 2: Production Supervisor
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('PROD. INCHARGE:', sig2X, currentY + 4.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(23, 25, 28);
  doc.text(fpa.acceptanceProductionIncharge || 'N/A', sig2X, currentY + 11.0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.0);
  doc.setTextColor(100, 105, 115);
  doc.text('Line Clearance Verified', sig2X, currentY + 16.0);

  // Column 3: Quality Engineer
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('PREPARED BY (QA):', sig3X, currentY + 4.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(23, 25, 28);
  doc.text(fpa.qcEngineer || 'N/A', sig3X, currentY + 11.0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.0);
  doc.setTextColor(100, 105, 115);
  doc.text(
    isPhotoMode ? 'Manual Proof Audited' : hasFpaDelta ? 'Visual & Spectro Audited' : 'Visual & Adhesion Audited',
    sig3X,
    currentY + 16.0
  );

  // Column 4: Manager QA
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('APPROVED BY (QA HEAD):', sig4X, currentY + 4.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  if (fpa.overallResult === 'Hold' || fpa.overallResult === 'Rejected') {
    doc.setTextColor(220, 38, 38);
    doc.text(fpa.overallResult === 'Rejected' ? 'Rejected' : 'On Hold', sig4X, currentY + 11.0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(100, 105, 115);
    doc.text('Corrective Action Req.', sig4X, currentY + 16.0);
  } else if (fpa.managerQAApproval) {
    doc.setTextColor(16, 116, 55);
    doc.text('QA Approved', sig4X, currentY + 11.0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(100, 105, 115);
    doc.text('Gate 1 FPA Released', sig4X, currentY + 16.0);
  } else {
    doc.setTextColor(180, 115, 25);
    doc.text('Pending Review', sig4X, currentY + 11.0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(100, 105, 115);
    doc.text('Awaiting QA Sign-Off', sig4X, currentY + 16.0);
  }

  const fpaTotalPages = fpaProofPhotos.length > 0 ? 2 : 1;
  const fpaFooterTitle =
    'PAINTKING • First Part Approval Report (Doc: PK-QA-FPA-001 • Rev.02) • ISO 9001:2015 and IATF 16949 Certified';

  // Standard Footer
  drawStandardPdfFooter(doc, 1, fpaTotalPages, fpaFooterTitle, liveTimestamp, true);

  if (fpaProofPhotos.length > 0) {
    appendProofPhotosPage(
      doc,
      'FPA PHOTOGRAPHIC PROOF EVIDENCE ANNEX',
      `REPORT: ${fpa.reportNo} • JC: ${fpa.jobCardNo || '-'}`,
      fpaProofPhotos,
      fpaFooterTitle,
      liveTimestamp,
      true
    );
  }

  doc.save(`PaintKing_FPA_Report_${fpa.reportNo}.pdf`);
};

/**
/**
 * =========================================================================
 * OFFICIAL IN-PROCESS INSPECTION REPORT (IPQC) PDF (PK-QA-IPQ-001)
 * Follows PaintKing Standard: Newsreader / Helvetica, Light-Grey Headers (#f2f2f3),
 * 8 Time-Slot Matrix (Shift A: 08:00-20:00 & Shift B: 20:00-08:00), 10 Parameters
 * =========================================================================
 */
/**
 * =========================================================================
 * OFFICIAL IN-PROCESS INSPECTION REPORT (IPQC) PDF (PK-QA-IPQ-001)
 * Vertical / Portrait A4 Layout Matching Official Format
 * Follows PaintKing Standard: Light-Grey Headers (#f2f2f3),
 * 8 Time-Slot Matrix (Shift A: 08:00-20:00 & Shift B: 20:00-08:00), 10 Parameters
 * =========================================================================
 */
export const downloadStandardIPQCPdf = async (
  ipqc: IPQCRecord,
  liveContext?: LiveTraceabilityStoreContext
): Promise<void> => {
  const ipqcMatchedJc = liveContext?.jobCards?.find(
    j =>
      (ipqc.jobCardNo && j.jobCardNo?.toLowerCase() === ipqc.jobCardNo.toLowerCase()) ||
      ((ipqc.workOrderNo || ipqc.woNo) &&
        (j.woNo || j.wNo || '').toLowerCase() === (ipqc.workOrderNo || ipqc.woNo || '').toLowerCase())
  );
  const liveTrace = resolveJobCardTraceability(ipqcMatchedJc, liveContext);

  const effectiveIpqcPaintDesc =
    (!isPlaceholderText(ipqc.paintDescription) ? ipqc.paintDescription : '') || liveTrace.paintDescription;
  const effectiveIpqcColor =
    (!isPlaceholderText(ipqc.color) ? ipqc.color : '') || liveTrace.color;
  const effectiveIpqcPaintBatch =
    (!isPlaceholderText(ipqc.paintBatchNumber || ipqc.paintBatch) ? ipqc.paintBatchNumber || ipqc.paintBatch : '') ||
    liveTrace.paintBatch;
  const effectiveIpqcThinnerBatch =
    (!isPlaceholderText(ipqc.thinnerBatchNumber || ipqc.thinnerBatch)
      ? ipqc.thinnerBatchNumber || ipqc.thinnerBatch
      : '') || liveTrace.thinnerBatch;
  const effectiveIpqcPainter = (!isPlaceholderText(ipqc.painter) ? ipqc.painter : '') || liveTrace.painter;
  const effectiveIpqcBooth =
    (!isPlaceholderText(ipqc.paintingBooth || ipqc.booth) ? ipqc.paintingBooth || ipqc.booth : '') ||
    liveTrace.booth;

  const ipqcProofPhotos = await getValidProofPhotosAsync([
    { label: 'In-Process Quality Check Sheet & Piece Proof Photo', dataUrl: ipqc.ipqcPhotoUrl }
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Report creation timestamp (when the inspection was created/logged)
  // Uses ipqc.generatedTimestamp if available, or formats date + exactAuditTime / checkTime
  const reportCreationTimestamp = (() => {
    if (ipqc.generatedTimestamp && ipqc.generatedTimestamp.trim()) {
      return ipqc.generatedTimestamp;
    }
    if (ipqc.createdAt && ipqc.createdAt.trim()) {
      try {
        const d = new Date(ipqc.createdAt);
        if (!isNaN(d.getTime())) {
          return d.toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
          });
        }
      } catch {
        // fallback
      }
    }
    const formattedDate = formatDateDDMMYYYY(ipqc.date);
    const timeVal = ipqc.exactAuditTime || ipqc.checkTime;
    if (formattedDate && formattedDate !== '-') {
      const timeDisplay = timeVal ? `, ${timeVal}` : '';
      return `${formattedDate}${timeDisplay}`;
    }
    return new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  })();

  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;

  // 1. Top Standard PaintKing Header (Logo + Company Details)
  const startY = drawStandardPdfHeader(doc);

  const isIpqcPhotoMode = ipqc.submissionMode === 'PHOTO_UPLOAD';

  // 2. Document Title & Control Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('IN-PROCESS INSPECTION REPORT (IPQC)', 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(138, 101, 33);
  doc.text(
    isIpqcPhotoMode
      ? 'DOC: PK-QA-IPQ-001 • GATE 2 (MANUAL PHOTO MODE)'
      : 'DOC: PK-QA-IPQ-001 • QUALITY GATE 2',
    196,
    startY + 5,
    { align: 'right' }
  );

  // 3. Section 1: Standard 3-Row Metadata Container (Matching FPA, IQC & GRN)
  const metaY = startY + 8;
  const metaBoxHeight = 44;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, metaBoxHeight, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawTruncatedText = (
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    options?: { align?: 'left' | 'center' | 'right'; bold?: boolean; size?: number; color?: [number, number, number] }
  ) => {
    if (options?.bold) doc.setFont('helvetica', 'bold');
    else doc.setFont('helvetica', 'normal');

    if (options?.size) doc.setFontSize(options.size);
    if (options?.color) doc.setTextColor(...options.color);
    else doc.setTextColor(23, 25, 28);

    const clean = (text || '-').trim();
    let display = clean;
    if (doc.getTextWidth(display) > maxWidth) {
      while (display.length > 0 && doc.getTextWidth(display + '...') > maxWidth) {
        display = display.slice(0, -1);
      }
      display += '...';
    }
    doc.text(display, x, y, { align: options?.align || 'left' });
  };

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 60, 70);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1] + '...', x, valueY + 2.2);
    }
  };

  // Row 1: REPORT NO. (JOB CARD REF) | INSPECTION DATE & TIME | PRODUCTION PLANT & BOOTH
  const repText = `${ipqc.reportNo} (${ipqc.jobCardNo || 'N/A'})`;
  const exactTimeStr =
    ipqc.exactAuditTime ||
    (ipqc.generatedTimestamp ? ipqc.generatedTimestamp.split(',')[1]?.trim() : '') ||
    ipqc.checkTime ||
    'N/A';
  const timeText = `${formatDateDDMMYYYY(ipqc.date)} • ${exactTimeStr}`;
  const plantText = `${ipqc.plant || 'N/A'} Unit (Booth: ${effectiveIpqcBooth || 'N/A'})`;
  drawMetaField('REPORT NO. (JOB CARD REF)', repText, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('INSPECTION DATE & TIME', timeText, metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('PRODUCTION PLANT & BOOTH', plantText, metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: WORK ORDER NO. | CUSTOMER / PARTY NAME | COATING & SHADE
  const shadeText =
    effectiveIpqcPaintDesc && effectiveIpqcColor
      ? `${effectiveIpqcPaintDesc} (${effectiveIpqcColor})`
      : effectiveIpqcPaintDesc || effectiveIpqcColor || 'N/A';
  drawMetaField('WORK ORDER NO.', ipqc.workOrderNo || ipqc.woNo || 'N/A', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('CUSTOMER NAME', ipqc.customer || 'N/A', metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('COATING & SHADE', shadeText, metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PART CODE & DESCRIPTION | CHEMICAL BATCH TRACEABILITY | PAINTER, SUPERVISOR & VISC.
  const partText =
    ipqc.partCode && ipqc.partDescription
      ? `${ipqc.partCode} - ${ipqc.partDescription}`
      : ipqc.partCode || ipqc.partDescription || 'N/A';
  const pBatch = effectiveIpqcPaintBatch || 'N/A';
  const tBatch = effectiveIpqcThinnerBatch || 'N/A';
  const chemicalText = `Paint: ${pBatch} | Thinner: ${tBatch}`;
  const viscNum = ipqc.paintViscosity !== undefined && ipqc.paintViscosity !== '' ? Number(ipqc.paintViscosity) : ipqc.viscositySec;
  const viscPart = !isIpqcPhotoMode && viscNum && viscNum > 0 ? ` | Visc: ${viscNum}s` : '';
  const supervisorText = `${effectiveIpqcPainter || 'N/A'} | Sup: ${ipqc.supervisorShiftA || 'N/A'}${
    ipqc.supervisorShiftB ? ` / ${ipqc.supervisorShiftB}` : ''
  }${viscPart}`;
  drawMetaField('PART CODE & DESCRIPTION', partText, metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('CHEMICAL BATCH TRACEABILITY', chemicalText, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('PAINTER, SUPERVISOR & VISC.', supervisorText, metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  const MARGIN_X = 14;
  const USABLE_W = 182;
  const RIGHT_X = MARGIN_X + USABLE_W; // 196mm
  let currentY = metaY + metaBoxHeight + 8;

  const hasSlotLab = Object.values(ipqc.timeSlots || {}).some(
    s => Boolean(s && ((s.deltaE !== undefined && s.deltaE !== '') || (s.L !== undefined && s.L !== '')))
  );
  const includeColorimetry =
    !isIpqcPhotoMode &&
    (ipqc.requiresDeltaE === true ||
      (ipqc.requiresDeltaE !== false && (ipqc.deltaE !== undefined || ipqc.L !== undefined || hasSlotLab)));
  const isIpqcPass = (ipqc.result || 'Pass') === 'Pass';

  if (isIpqcPhotoMode) {
    currentY = drawPhotoModeAuditTable(
      doc,
      '1. MANUAL IPQC SHEET & PHOTOGRAPHIC PROOF AUDIT SUMMARY (GATE 2)',
      'AUDIT PARAMETER',
      'RECORDED TIME WINDOW, DECISION & PROOF',
      [
        {
          label: 'Submission Mode',
          value: 'Manual Physical IPQC Sheet + Piece Proof Photo (Inherited from FPA)',
          tone: 'gold'
        },
        {
          label: 'Logged Time Window',
          value: `${ipqc.checkTime || 'N/A'} (${ipqc.shift || 'Shift'})`
        },
        {
          label: 'Exact Audit Timestamp',
          value: `${exactTimeStr} • ${formatDateDDMMYYYY(ipqc.date)}`
        },
        {
          label: 'Paint Viscosity (Ford-4)',
          value: viscNum && viscNum > 0 ? `${viscNum} sec` : 'N/A'
        },
        {
          label: 'In-Process QC Decision',
          value: isIpqcPass
            ? 'PASS — Hourly Production Lot Cleared to Continue'
            : `${(ipqc.result || 'HOLD').toUpperCase()} — Lot Held Pending Corrective Action`,
          tone: isIpqcPass ? 'pass' : 'fail'
        },
        {
          label: 'Spectrometer Delta-E',
          value: 'Not Applicable in Manual Photo Mode (OQC Gate 3 Inherits N/A)'
        },
        {
          label: 'Photographic Evidence',
          value:
            ipqcProofPhotos.length > 0
              ? 'IPQC Sheet & Production Piece Proof Attached on Page 2 Annex'
              : 'No downloadable proof photo attached to record',
          tone: ipqcProofPhotos.length > 0 ? 'pass' : 'fail'
        }
      ],
      currentY
    );
  } else {
  // -------------------------------------------------------------------------
  // 4. 10-PARAMETER X 8 TIME-SLOT OBSERVATION MATRIX (VERTICAL / PORTRAIT FIT)
  // -------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('1. IN-PROCESS QUALITY CHECK MATRIX (8 SHIFT TIME SLOTS)', MARGIN_X, currentY);
  currentY += 4.5;

  const tableStartY = currentY;
  const colSrW = 7;
  const colParamW = 28;
  const colSpecW = 21;
  const colTechW = 22;
  const metaLeftW = colSrW + colParamW + colSpecW + colTechW; // 78mm
  const remainingW = USABLE_W - metaLeftW; // 104mm
  const slotW = remainingW / 8; // 13mm per slot

  const timeSlotsHeader = [
    { key: 'slot_08_11', time: '8:00-11:00', shortTime: '8-11', shift: 'Shift A' },
    { key: 'slot_11_14', time: '11:00-14:00', shortTime: '11-14', shift: 'Shift A' },
    { key: 'slot_14_17', time: '14:00-17:00', shortTime: '14-17', shift: 'Shift A' },
    { key: 'slot_17_20', time: '17:00-20:00', shortTime: '17-20', shift: 'Shift A' },
    { key: 'slot_20_23', time: '20:00-23:00', shortTime: '20-23', shift: 'Shift B' },
    { key: 'slot_23_02', time: '23:00-2:00', shortTime: '23-02', shift: 'Shift B' },
    { key: 'slot_02_05', time: '2:00-5:00', shortTime: '02-05', shift: 'Shift B' },
    { key: 'slot_05_08', time: '5:00-8:00', shortTime: '05-08', shift: 'Shift B' }
  ];

  // Header Row 1: Left Columns Spanned + Shift A (4 Slots) + Shift B (4 Slots)
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, USABLE_W, 5.0, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.line(MARGIN_X, currentY, RIGHT_X, currentY);
  doc.line(MARGIN_X, currentY + 5.0, RIGHT_X, currentY + 5.0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(23, 25, 28);
  doc.text('Sr.', MARGIN_X + colSrW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Parameters', MARGIN_X + colSrW + 1.5, currentY + 3.5);
  doc.text('Specification', MARGIN_X + colSrW + colParamW + colSpecW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Measurement', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });

  // Shift A Span
  const shiftAX = MARGIN_X + metaLeftW;
  const shiftAW = slotW * 4;
  doc.text('Shift A', shiftAX + shiftAW / 2, currentY + 3.5, { align: 'center' });

  // Shift B Span
  const shiftBX = shiftAX + shiftAW;
  const shiftBW = slotW * 4;
  doc.text('Shift B', shiftBX + shiftBW / 2, currentY + 3.5, { align: 'center' });

  currentY += 5.0;

  // Header Row 2: Sub-headers (Technique & 8 Time Slots)
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, USABLE_W, 5.0, 'F');
  doc.line(MARGIN_X, currentY + 5.0, RIGHT_X, currentY + 5.0);

  doc.text('Technique', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });

  doc.setFontSize(5.5);
  timeSlotsHeader.forEach((slot, sIdx) => {
    const sX = MARGIN_X + metaLeftW + sIdx * slotW;
    doc.text(slot.shortTime, sX + slotW / 2, currentY + 3.5, { align: 'center' });
  });

  currentY += 5.0;

  // Master LAB benchmark values for Specification column
  const masterLVal = ipqc.masterL !== undefined && ipqc.masterL !== '' ? Number(ipqc.masterL).toFixed(2) : 'N/A';
  const masterAVal = ipqc.masterA !== undefined && ipqc.masterA !== '' ? Number(ipqc.masterA).toFixed(2) : 'N/A';
  const masterBVal = ipqc.masterB !== undefined && ipqc.masterB !== '' ? Number(ipqc.masterB).toFixed(2) : 'N/A';
  const deltaToleranceLimit = 0.70;

  // Parameter Rows Definition (Exclude Spectrometer LAB/ΔE when skipped in FPA)
  const rawParameters = [
    { name: 'Bubble', spec: 'Not Allowed', tech: 'Visual', field: 'bubble' },
    { name: 'Dust Spot', spec: 'Not Allowed', tech: 'Visual', field: 'dustSpot' },
    { name: 'Over Paint', spec: 'Not Allowed', tech: 'Visual', field: 'overPaint' },
    { name: 'Paint Missing', spec: 'Not Allowed', tech: 'Visual', field: 'paintMissing' },
    ...(includeColorimetry
      ? [
          { name: 'Master - L', spec: masterLVal, tech: 'Spectrometer', field: 'L' },
          { name: 'Master - A', spec: masterAVal, tech: 'Spectrometer', field: 'a' },
          { name: 'Master - B', spec: masterBVal, tech: 'Spectrometer', field: 'b' },
          { name: 'DeltaE (Variance)', spec: `<= ${deltaToleranceLimit.toFixed(2)}`, tech: 'Spectrometer', field: 'deltaE' }
        ]
      : []),
    { name: 'Overall Finishing', spec: 'Perfect', tech: 'Visual', field: 'overallFinishing' },
    { name: 'Adhesion Test', spec: '100% (5B)', tech: 'Physical', field: 'adhesionTest' }
  ];
  const parameters = rawParameters.map((p, idx) => ({ ...p, sr: String(idx + 1) }));

  const hasAnySavedSlot = Boolean(
    ipqc.timeSlots &&
      Object.values(ipqc.timeSlots).some(s => s && Object.values(s).some(v => v !== '' && v !== undefined))
  );
  const loggedSlotIdx = ipqc.loggedSlotKey
    ? timeSlotsHeader.findIndex(h => h.key === ipqc.loggedSlotKey)
    : hasAnySavedSlot
    ? -1
    : 0;

  const rowHeight = 5.8;

  parameters.forEach((param, pIdx) => {
    const isEven = pIdx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowHeight, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(MARGIN_X, currentY + rowHeight, RIGHT_X, currentY + rowHeight);

    // Sr No
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(23, 25, 28);
    doc.text(param.sr, MARGIN_X + colSrW / 2, currentY + 4.0, { align: 'center' });

    // Parameter Name
    doc.setFont('helvetica', 'normal');
    drawTruncatedText(param.name, MARGIN_X + colSrW + 1.5, currentY + 4.0, colParamW - 2, { size: 6.0 });

    // Specification
    doc.setFontSize(5.8);
    doc.text(param.spec || '-', MARGIN_X + colSrW + colParamW + colSpecW / 2, currentY + 4.0, { align: 'center' });

    // Measurement Technique
    doc.text(param.tech, MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 4.0, { align: 'center' });

    // Fill observations across 8 time slots
    timeSlotsHeader.forEach((slot, sIdx) => {
      const sX = MARGIN_X + metaLeftW + sIdx * slotW;
      const slotData = ipqc.timeSlots ? (ipqc.timeSlots as Record<string, Record<string, string | number | undefined>>)[slot.key] : undefined;
      let cellVal: string | number | undefined = slotData ? slotData[param.field] : undefined;

      if ((cellVal === undefined || cellVal === '') && sIdx === loggedSlotIdx) {
        if (param.field === 'bubble') cellVal = ipqc.bubble;
        else if (param.field === 'dustSpot') cellVal = ipqc.dustSpot;
        else if (param.field === 'overPaint') cellVal = ipqc.overPaint;
        else if (param.field === 'paintMissing') cellVal = ipqc.paintMissing;
        else if (param.field === 'L') cellVal = ipqc.L !== undefined ? String(ipqc.L) : undefined;
        else if (param.field === 'a') cellVal = ipqc.a !== undefined ? String(ipqc.a) : undefined;
        else if (param.field === 'b') cellVal = ipqc.b !== undefined ? String(ipqc.b) : undefined;
        else if (param.field === 'deltaE') cellVal = ipqc.deltaE !== undefined ? String(ipqc.deltaE) : undefined;
        else if (param.field === 'overallFinishing') cellVal = ipqc.overallFinishing;
        else if (param.field === 'adhesionTest') cellVal = ipqc.adhesionTest;
      }

      if (cellVal !== undefined && cellVal !== '') {
        let strVal = String(cellVal).trim();
        if (strVal === '100% (Pass)') strVal = 'Pass';
        const lowerVal = strVal.toLowerCase();
        let cellColor: [number, number, number] = [23, 25, 28];

        if (lowerVal === 'fail' || lowerVal === 'not ok') {
          cellColor = [220, 38, 38];
        } else if (lowerVal === 'pass' || lowerVal === 'ok' || lowerVal === 'perfect') {
          cellColor = [16, 116, 55];
        } else if (param.field === 'deltaE') {
          const dVal = parseFloat(strVal);
          if (!isNaN(dVal)) {
            cellColor = dVal <= deltaToleranceLimit ? [16, 116, 55] : [220, 38, 38];
            strVal = dVal.toFixed(2);
          }
        }
        drawTruncatedText(strVal, sX + slotW / 2, currentY + 4.0, slotW - 1.2, {
          align: 'center',
          bold: true,
          size: 5.5,
          color: cellColor
        });
      }
    });

    currentY += rowHeight;
  });

  // Draw Vertical Table Lines
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  // Outer boundaries
  doc.line(MARGIN_X, tableStartY, MARGIN_X, currentY);
  doc.line(RIGHT_X, tableStartY, RIGHT_X, currentY);
  // Inner column lines
  doc.line(MARGIN_X + colSrW, tableStartY, MARGIN_X + colSrW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW, tableStartY, MARGIN_X + colSrW + colParamW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW + colSpecW, tableStartY, MARGIN_X + colSrW + colParamW + colSpecW, currentY);
  doc.line(MARGIN_X + metaLeftW, tableStartY, MARGIN_X + metaLeftW, currentY);

  // Shift divider in row 1
  doc.line(shiftBX, tableStartY, shiftBX, currentY);

  // 8 Time-slot columns
  for (let s = 1; s < 8; s++) {
    if (s === 4) continue;
    const sLineX = MARGIN_X + metaLeftW + s * slotW;
    doc.line(sLineX, tableStartY + 5.0, sLineX, currentY);
  }

  currentY += 6.0;
  }

  // -------------------------------------------------------------------------
  // 5. BOTTOM SECTION: QUALITY ENGINEER REMARKS & SIGN-OFF
  // -------------------------------------------------------------------------
  const defaultIpqcComment = isIpqcPhotoMode
    ? isIpqcPass
      ? 'Manual IPQC sheet and hourly piece proof photo verified. Line cleared to continue production.'
      : `Manual IPQC placed on ${ipqc.result || 'Hold'}. Corrective action required before continuing.`
    : isIpqcPass
    ? includeColorimetry
      ? 'Visual and Spectrometer checks pass inspected parameters. Atomization and 100% tape adhesion verified.'
      : 'Visual finish, atomization and 100% tape adhesion checks verified (Spectrometer Delta-E N/A).'
    : `IPQC inspection marked ${ipqc.result || 'Hold'}. Production lot held pending corrective action.`;

  const rawComment = ipqc.commentOfQualityEngineer || ipqc.remarks || defaultIpqcComment;
  const cleanComment = rawComment.replace(/&/g, 'and').replace(/\s+/g, ' ').trim();
  const commentLines: string[] = doc.splitTextToSize(cleanComment, 174);
  const commentBoxH = commentLines.length > 1 ? 14.5 : 12.0;

  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, USABLE_W, commentBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('COMMENTS OF QUALITY ENGINEER & AUDIT DISPOSITION:', 18, currentY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(commentLines[0] || '-', 18, currentY + 8.6);
  if (commentLines.length > 1) {
    doc.text(commentLines[1], 18, currentY + 12.0);
  }

  currentY += commentBoxH + 4.0;

  // Joint Signatures Container (Rounded 2.5mm)
  const signBoxH = 18.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, currentY, USABLE_W, signBoxH, 2.5, 2.5, 'FD');

  const signColW = USABLE_W / 3; // 60.66mm each
  const sig1X = 14 + 4;
  const sig2X = 14 + signColW + 4;
  const sig3X = 14 + signColW * 2 + 4;

  // Internal vertical dividers
  doc.setDrawColor(220, 222, 228);
  doc.setLineWidth(0.4);
  doc.line(14 + signColW, currentY, 14 + signColW, currentY + signBoxH);
  doc.line(14 + signColW * 2, currentY, 14 + signColW * 2, currentY + signBoxH);

  // Column 1: Inspected By (QA)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('INSPECTED BY (QA):', sig1X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(ipqc.inspectedByShiftA || ipqc.inspector || 'N/A', sig1X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('In-Process QA Inspector', sig1X, currentY + 14.5);

  // Column 2: Floor Supervisor
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('FLOOR SUPERVISOR:', sig2X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(ipqc.supervisorShiftA || ipqc.inspectedByShiftB || 'N/A', sig2X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text(
    ipqc.supervisorShiftB ? `Shift Sup / ${ipqc.supervisorShiftB}` : 'Production Line Supervisor',
    sig2X,
    currentY + 14.5
  );

  // Column 3: Verified By
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('VERIFIED & APPROVED BY:', sig3X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(isIpqcPass ? 23 : 220, isIpqcPass ? 25 : 38, isIpqcPass ? 28 : 38);
  doc.text(ipqc.verifiedBy || 'N/A', sig3X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text(isIpqcPass ? 'QA Compliance Clearance' : 'Disposition Hold Review', sig3X, currentY + 14.5);

  const ipqcTotalPages = ipqcProofPhotos.length > 0 ? 2 : 1;
  const ipqcFooterTitle =
    'PAINTKING • In-Process Inspection Report (Doc: PK-QA-IPQ-001 • Rev.00) • ISO 9001:2015 and IATF 16949 Certified';

  // -------------------------------------------------------------------------
  // 6. STANDARD PDF FOOTER
  // -------------------------------------------------------------------------
  drawStandardPdfFooter(doc, 1, ipqcTotalPages, ipqcFooterTitle, reportCreationTimestamp, ipqcTotalPages > 1);

  if (ipqcProofPhotos.length > 0) {
    appendProofPhotosPage(
      doc,
      'IPQC PHOTOGRAPHIC PROOF EVIDENCE ANNEX',
      `REPORT: ${ipqc.reportNo} • WO: ${ipqc.woNo || '-'}`,
      ipqcProofPhotos,
      ipqcFooterTitle,
      reportCreationTimestamp,
      true
    );
  }

  doc.save(`PaintKing_IPQC_Report_${ipqc.reportNo}.pdf`);
};

/**
 * Official Shop Floor Production Job Card Handover Slip PDF
 * Handed to the floor painter with target pieces, colour shade, booth & issued materials.
 */
export interface JobCardPdfLiveContext {
  assignments?: PainterAssignment[];
  materialLogs?: AssignmentMaterialLog[];
  requisitions?: MaterialRequisitionNote[];
  focusedPainterName?: string;
  focusedAssignment?: PainterAssignment;
}

export const downloadStandardJobCardPdf = (
  jobCard: JobCard,
  liveCtx?: JobCardPdfLiveContext
): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const MARGIN_X = 14;
  const PAGE_WIDTH = 210;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2; // 182mm

  // Resolve live Painter Assignments & Chemical Logs for this Job Card / Dedicated Painter
  const allJcAssignments = (liveCtx?.assignments || []).filter(
    a => a.masterJobCardNo === jobCard.jobCardNo || a.masterJobCardId === jobCard.jobCardNo
  );

  let scopedAssignments: PainterAssignment[] = allJcAssignments.filter(a => a.status !== 'Expired');
  if (liveCtx?.focusedAssignment) {
    // Include all tasks of that painter on this Job Card if same painter, or the exact single task if requested
    const focusName = (liveCtx.focusedAssignment.painterName || '').trim().toLowerCase();
    const samePainterTasks = scopedAssignments.filter(a => (a.painterName || '').trim().toLowerCase() === focusName);
    scopedAssignments = samePainterTasks.length > 0 ? samePainterTasks : [liveCtx.focusedAssignment];
  } else if (liveCtx?.focusedPainterName && liveCtx.focusedPainterName !== 'ALL') {
    const focusKey = liveCtx.focusedPainterName.trim().toLowerCase();
    scopedAssignments = scopedAssignments.filter(a => {
      const pLower = (a.painterName || '').trim().toLowerCase();
      return pLower === focusKey || pLower.startsWith(focusKey);
    });
  }

  const distinctPainters = Array.from(new Set(scopedAssignments.map(a => a.painterName).filter(Boolean)));
  const distinctBooths = Array.from(new Set(scopedAssignments.map(a => a.boothNumber).filter(Boolean)));
  const distinctParts = Array.from(new Set(scopedAssignments.map(a => a.partDescription || a.partCode).filter(Boolean)));
  const distinctPartCodes = Array.from(new Set(scopedAssignments.map(a => a.partCode).filter(Boolean)));
  const distinctShades = Array.from(new Set(scopedAssignments.map(a => a.colorShade).filter(Boolean)));
  const distinctMinSlips = Array.from(new Set(scopedAssignments.map(a => a.storeMinNo || a.storeDemandMrnNo).filter(Boolean)));

  const isSinglePainterCard = distinctPainters.length === 1;
  const scopedTargetSum = scopedAssignments.reduce((s, a) => s + Number(a.dailyTargetQty || 0), 0);
  const effectiveTargetQty = scopedAssignments.length > 0 ? scopedTargetSum : Number(jobCard.targetQty || 0);

  const rawPainterDisplay =
    distinctPainters.length > 0
      ? distinctPainters.map(n => stripPainterBadge(n)).join(', ')
      : jobCard.assignedPainterName && jobCard.assignedPainterName !== 'Unassigned'
        ? stripPainterBadge(jobCard.assignedPainterName)
        : stripPainterBadge(jobCard.painterName, 'Pending Floor Allocation');
  const resolvedPainterDisplay = rawPainterDisplay;
  const resolvedBoothDisplay =
    distinctBooths.length > 0 ? distinctBooths.join(', ') : jobCard.dept || 'Main Spray Booth';
  const resolvedColorDisplay =
    distinctShades.length > 0 ? distinctShades.join(' + ') : jobCard.color || 'Standard';
  const resolvedPartDescDisplay =
    distinctParts.length > 0 ? distinctParts.join(' + ') : jobCard.partDescription || '-';
  const resolvedPartCodeDisplay =
    distinctPartCodes.length > 0 ? distinctPartCodes.join(', ') : jobCard.partCode || '-';

  // Consolidate real Company Chemicals (from transferred Store MIN logs first, else plannedMaterials / MRNs)
  const scopedAsgIds = new Set<string>();
  scopedAssignments.forEach(a => {
    scopedAsgIds.add(a.id);
    if (a.assignmentId) scopedAsgIds.add(a.assignmentId);
  });
  const distinctPainterLowerSet = new Set(distinctPainters.map(n => n.trim().toLowerCase()));

  const matchingLogs = (liveCtx?.materialLogs || []).filter(
    l =>
      scopedAsgIds.has(l.assignmentId) ||
      ((l.masterJobCardNo === jobCard.jobCardNo || l.masterJobCardId === jobCard.jobCardNo) &&
        distinctPainterLowerSet.has((l.painterName || '').trim().toLowerCase()))
  );

  const chemRowsMap = new Map<string, { itemDescription: string; qty: number; uom: string; remark: string }>();

  if (matchingLogs.length > 0) {
    matchingLogs.forEach(l => {
      const mName = (l.materialName || '').trim();
      if (!mName || Number(l.issuedQty) <= 0) return;
      const uom = l.uom || 'Litres';
      const slipRef = l.minNo || l.mrnNo || 'Store MIN';
      const key = `${mName.toLowerCase()}__${uom.toLowerCase()}__${slipRef.toLowerCase()}`;
      const existing = chemRowsMap.get(key);
      if (existing) {
        existing.qty = Number((existing.qty + Number(l.issuedQty || 0)).toFixed(2));
      } else {
        chemRowsMap.set(key, {
          itemDescription: mName,
          qty: Number(Number(l.issuedQty || 0).toFixed(2)),
          uom,
          remark: `${l.materialType || 'Chemical'} • ${slipRef}${l.batchNumber ? ` (${l.batchNumber})` : ''}`
        });
      }
    });
  } else if (scopedAssignments.length > 0) {
    scopedAssignments.forEach(a => {
      (a.plannedMaterials || []).forEach(pm => {
        const mName = (pm.materialName || '').trim();
        if (!mName || Number(pm.qty) <= 0) return;
        const uom = pm.uom || 'Litres';
        const key = `${mName.toLowerCase()}__${uom.toLowerCase()}`;
        const existing = chemRowsMap.get(key);
        const statusTag = a.storeMinNo
          ? `Issued (${a.storeMinNo})`
          : a.storeDemandMrnNo
            ? `Store Demand (${a.storeDemandMrnNo})`
            : 'Planned Daily Allocation';
        if (existing) {
          existing.qty = Number((existing.qty + Number(pm.qty || 0)).toFixed(2));
        } else {
          chemRowsMap.set(key, {
            itemDescription: mName,
            qty: Number(Number(pm.qty || 0).toFixed(2)),
            uom,
            remark: `${pm.materialType || 'Chemical'} • ${statusTag}`
          });
        }
      });
    });
  } else if (jobCard.issuedMaterials && jobCard.issuedMaterials.length > 0) {
    jobCard.issuedMaterials.forEach((im, idx) => {
      chemRowsMap.set(`legacy_${idx}`, {
        itemDescription: im.itemDescription,
        qty: Number(im.qty || 0),
        uom: im.uom || 'Litres',
        remark: im.remark || '-'
      });
    });
  }

  const consolidatedChemicals = Array.from(chemRowsMap.values());

  // 1. STANDARD HEADER
  const startY = drawStandardPdfHeader(doc);

  // 2. DOCUMENT TITLE STRIP
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(23, 25, 28);
  doc.text(
    isSinglePainterCard
      ? 'DEDICATED PAINTER JOB CARD & SHIFT EXECUTION SLIP'
      : 'SHOP FLOOR PRODUCTION JOB CARD (LIVE EXECUTION SLIP)',
    MARGIN_X,
    startY + 5
  );

  // Job Card Reference Badge on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(192, 151, 72); // Brand Accent Gold #c09748
  const rightRefText = isSinglePainterCard && scopedAssignments[0]?.assignmentId
    ? `TASK: ${scopedAssignments[0].assignmentId} • MASTER: ${jobCard.jobCardNo}`
    : `JOB CARD: ${jobCard.jobCardNo}`;
  doc.text(rightRefText, PAGE_WIDTH - MARGIN_X, startY + 5, { align: 'right' });

  // 3. SECTION 1: CORE HANDOVER METADATA GRID (3 Rows x 3 Columns)
  const metaY = startY + 8;
  const metaH = 38;
  doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(MARGIN_X, metaY, CONTENT_WIDTH, metaH, 2.5, 2.5, 'FD');

  const c1X = MARGIN_X + 4;
  const c2X = MARGIN_X + 64;
  const c3X = MARGIN_X + 124;

  const drawField = (label: string, value: string, x: number, lY: number, vY: number, maxW: number = 55, isHighlight = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(23, 25, 28);
    doc.text(label.toUpperCase(), x, lY);

    if (isHighlight) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(138, 101, 33); // #8a6521 deep gold
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(70, 75, 85);
    }
    const lines = doc.splitTextToSize(value || '-', maxW);
    doc.text(lines.slice(0, 2), x, vY);
  };

  // Row 1
  drawField('CUSTOMER NAME', jobCard.customer, c1X, metaY + 4.5, metaY + 8.5, 56);
  drawField('DELIVERY CHALLAN / WO REF', jobCard.woNo || jobCard.wNo || '-', c2X, metaY + 4.5, metaY + 8.5, 56);
  drawField(
    'GRN / STORE MIN SLIP',
    distinctMinSlips.length > 0
      ? `${jobCard.sourceGrnNo || 'GRN'} • ${distinctMinSlips.join(', ')}`
      : (jobCard.sourceGrnNo || 'PK-GRN-VERIFIED'),
    c3X,
    metaY + 4.5,
    metaY + 8.5,
    52
  );

  // Row 2
  drawField('PART CODE', resolvedPartCodeDisplay, c1X, metaY + 16.5, metaY + 20.5, 56);
  drawField('DESCRIPTION & SUBSTRATE', resolvedPartDescDisplay, c2X, metaY + 16.5, metaY + 20.5, 56);
  drawField('TARGET COLOUR / FINISH SHADE', resolvedColorDisplay, c3X, metaY + 16.5, metaY + 20.5, 52, true);

  // Row 3: Target Qty & Floor Assignment
  drawField(
    isSinglePainterCard ? 'PAINTER ASSIGNED TARGET' : 'ASSIGNED / MASTER QTY',
    `${effectiveTargetQty.toLocaleString('en-IN')} Pcs`,
    c1X,
    metaY + 28.5,
    metaY + 32.5,
    56,
    true
  );
  drawField('ASSIGNED FLOOR PAINTER', resolvedPainterDisplay, c2X, metaY + 28.5, metaY + 32.5, 56, isSinglePainterCard);
  drawField('PAINTING BOOTH / LINE', resolvedBoothDisplay, c3X, metaY + 28.5, metaY + 32.5, 52);

  let currentY = metaY + metaH + 5.5;

  const drawVerticalDividers = (xList: number[], topY: number, height: number) => {
    doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    for (let i = 1; i < xList.length; i++) {
      doc.line(xList[i], topY, xList[i], topY + height);
    }
  };

  // 4A. PAINTER MODEL & COLOUR BREAKDOWN TABLE (Target Quantities Only)
  if (scopedAssignments.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(23, 25, 28);
    doc.text('PAINTER MODEL & COLOUR SHADE BREAKDOWN', MARGIN_X, currentY);
    currentY += 3;

    const pColX = [MARGIN_X, MARGIN_X + 10, MARGIN_X + 66, MARGIN_X + 148];
    const pHeaders = ['#', 'PAINTER & TASK', 'MODEL & COLOUR SHADE', 'TARGET QTY'];

    doc.setFillColor(242, 242, 243);
    doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, CONTENT_WIDTH, 6, 'FD');
    drawVerticalDividers(pColX, currentY, 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    pHeaders.forEach((h, idx) => {
      doc.text(h, pColX[idx] + 2, currentY + 4.1);
    });
    currentY += 6;

    scopedAssignments.forEach((asg, idx) => {
      if (currentY > 258) {
        doc.addPage();
        currentY = drawStandardPdfHeader(doc) + 6;
      }
      const rowH = 6.2;
      doc.setFillColor(idx % 2 === 1 ? 250 : 255, idx % 2 === 1 ? 250 : 255, idx % 2 === 1 ? 251 : 255);
      doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
      doc.setLineWidth(TABLE_LINE_WIDTH);
      doc.rect(MARGIN_X, currentY, CONTENT_WIDTH, rowH, 'FD');
      drawVerticalDividers(pColX, currentY, rowH);

      const tQty = Number(asg.dailyTargetQty || 0);
      const modelShadeStr = `${asg.partDescription || asg.partCode || 'Substrate'} — ${asg.colorShade || 'Standard'}`;
      const painterTaskStr = `${(asg.painterName || '').split('(')[0].trim()} (${asg.assignmentId || asg.id})`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(23, 25, 28);
      doc.text(String(idx + 1), pColX[0] + 2, currentY + 4.2);
      doc.text(doc.splitTextToSize(painterTaskStr, 52)[0], pColX[1] + 2, currentY + 4.2);
      doc.setFont('helvetica', 'bold');
      doc.text(doc.splitTextToSize(modelShadeStr, 78)[0], pColX[2] + 2, currentY + 4.2);
      doc.setTextColor(138, 101, 33);
      doc.text(`${tQty.toLocaleString('en-IN')} Pcs`, pColX[3] + 2, currentY + 4.2);

      currentY += rowH;
    });

    // Summary Total Row
    doc.setFillColor(242, 242, 243);
    doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, CONTENT_WIDTH, 6.2, 'FD');
    drawVerticalDividers(pColX, currentY, 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(23, 25, 28);
    doc.text('TOTAL ASSIGNED SUMMARY', pColX[1] + 2, currentY + 4.2);
    doc.text(`${scopedAssignments.length} Task Split(s)`, pColX[2] + 2, currentY + 4.2);
    doc.setTextColor(138, 101, 33);
    doc.text(`${effectiveTargetQty.toLocaleString('en-IN')} Pcs`, pColX[3] + 2, currentY + 4.2);
    currentY += 10.5;
  }

  // 4B. SECTION 2: COMPANY ISSUED PAINTS & CONSUMABLES TABLE (100% REAL DATA — Consolidated Total)
  if (currentY > 245) {
    doc.addPage();
    currentY = drawStandardPdfHeader(doc) + 6;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(23, 25, 28);
  doc.text('COMPANY ISSUED PAINTS, THINNERS & CONSUMABLES (TOTAL ASSIGNED)', MARGIN_X, currentY);

  currentY += 3;
  const colPositions = [MARGIN_X, MARGIN_X + 10, MARGIN_X + 86, MARGIN_X + 108, MARGIN_X + 130];
  const tableHeaders = ['#', 'MATERIAL DESCRIPTION & SPECIFICATION', 'TOTAL QTY', 'UOM', 'STORE MIN / BATCH STATUS'];

  doc.setFillColor(242, 242, 243);
  doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, CONTENT_WIDTH, 6, 'FD');
  drawVerticalDividers(colPositions, currentY, 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  tableHeaders.forEach((h, idx) => {
    doc.text(h, colPositions[idx] + 2, currentY + 4.2);
  });

  currentY += 6;

  if (consolidatedChemicals.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, CONTENT_WIDTH, 6.2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(119, 123, 134);
    doc.text('No company paints or thinners assigned/transferred yet.', MARGIN_X + 4, currentY + 4.2);
    currentY += 6.2;
  } else {
    consolidatedChemicals.forEach((m, idx) => {
      if (currentY > 258) {
        doc.addPage();
        currentY = drawStandardPdfHeader(doc) + 6;
      }
      const isEven = idx % 2 === 1;
      doc.setFillColor(isEven ? 250 : 255, isEven ? 250 : 255, isEven ? 251 : 255);
      doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
      doc.setLineWidth(TABLE_LINE_WIDTH);
      doc.rect(MARGIN_X, currentY, CONTENT_WIDTH, 6.2, 'FD');
      drawVerticalDividers(colPositions, currentY, 6.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(23, 25, 28);
      doc.text(String(idx + 1), colPositions[0] + 2, currentY + 4.2);
      doc.setFont('helvetica', 'bold');
      doc.text(doc.splitTextToSize(m.itemDescription || '-', 72)[0], colPositions[1] + 2, currentY + 4.2);
      doc.setTextColor(138, 101, 33);
      doc.text(String(m.qty), colPositions[2] + 2, currentY + 4.2);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(23, 25, 28);
      doc.text(m.uom || 'Litres', colPositions[3] + 2, currentY + 4.2);
      doc.setTextColor(70, 75, 85);
      doc.text(doc.splitTextToSize(m.remark || '-', 49)[0], colPositions[4] + 2, currentY + 4.2);

      currentY += 6.2;
    });
  }

  // 5. SECTION 3: SHOP FLOOR DIRECTIVES & SIGNATURE BLOCKS
  if (currentY > 235) {
    doc.addPage();
    currentY = drawStandardPdfHeader(doc) + 6;
  } else {
    currentY += 4.5;
  }
  doc.setFillColor(250, 247, 237); // Champagne-50
  doc.setDrawColor(244, 229, 190);
  doc.roundedRect(MARGIN_X, currentY, CONTENT_WIDTH, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(138, 101, 33);
  doc.text('SHOP FLOOR DIRECTIVES & QUALITY COMPLIANCE GUIDELINES:', MARGIN_X + 4, currentY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(23, 25, 28);
  doc.text('1. Substrates must be wiped with IPA lint-free wipes prior to conveyor jigging. Spray pressure 2.0-2.5 bar, booth temp 24°C ± 2°C.', MARGIN_X + 4, currentY + 8.3);
  doc.text('2. Verify cross-hatch ASTM 5B adhesion on 1st sample and maintain strict shade & gloss matching against approved master sample.', MARGIN_X + 4, currentY + 11.8);

  // 6. SECTION 4: THREE SIGNATURE BLOCKS
  currentY += 17;
  if (currentY > 260) {
    doc.addPage();
    currentY = drawStandardPdfHeader(doc) + 10;
  }
  const sigColW = CONTENT_WIDTH / 3;

  doc.setDrawColor(TABLE_BORDER_COLOR[0], TABLE_BORDER_COLOR[1], TABLE_BORDER_COLOR[2]);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(MARGIN_X, currentY, CONTENT_WIDTH, 20, 2, 2, 'FD');

  doc.line(MARGIN_X + sigColW, currentY, MARGIN_X + sigColW, currentY + 20);
  doc.line(MARGIN_X + sigColW * 2, currentY, MARGIN_X + sigColW * 2, currentY + 20);

  // Sig 1: Production Supervisor
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('ISSUED BY (PRODUCTION SUP.)', MARGIN_X + 3, currentY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(138, 101, 33);
  doc.text(doc.splitTextToSize(jobCard.prodSupervisor || 'Production Supervisor', sigColW - 6)[0], MARGIN_X + 3, currentY + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(70, 75, 85);
  doc.text('Production Floor Manager', MARGIN_X + 3, currentY + 16.5);

  // Sig 2: Floor Painter
  const s2X = MARGIN_X + sigColW;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('RECEIVED BY (FLOOR PAINTER)', s2X + 3, currentY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(23, 25, 28);
  doc.text(doc.splitTextToSize(resolvedPainterDisplay, sigColW - 6)[0], s2X + 3, currentY + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(70, 75, 85);
  doc.text('Shop Floor Coating Tech', s2X + 3, currentY + 16.5);

  // Sig 3: Quality Lead
  const s3X = MARGIN_X + sigColW * 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('VERIFIED BY (QUALITY IPQC)', s3X + 3, currentY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(23, 25, 28);
  doc.text(doc.splitTextToSize(jobCard.checkingPerson || 'Quality Inspector', sigColW - 6)[0], s3X + 3, currentY + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(70, 75, 85);
  doc.text('Lead Quality Inspector', s3X + 3, currentY + 16.5);

  // 8. FOOTER across all pages
  const totalPages = doc.getNumberOfPages();
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(130, 135, 145);
    doc.text(`Official Job Card generated via PaintKing Surface OS on ${dateStr} at ${timeStr} IST • ISO 9001:2015 Certified Plant`, MARGIN_X, 287);
    doc.text(`Doc Ref: ${jobCard.docNo || '001'} | Rev: ${jobCard.revNo || '01'} | Page ${p} of ${totalPages}`, PAGE_WIDTH - MARGIN_X, 287, { align: 'right' });
  }

  const painterFileSlug = isSinglePainterCard
    ? `_${distinctPainters[0].split('(')[0].trim().replace(/[^a-zA-Z0-9]/g, '')}`
    : '';
  doc.save(`PaintKing_JobCard_${jobCard.jobCardNo}${painterFileSlug}.pdf`);
};

/**
 * Generates and downloads the Official Material Issue Note (MIN Slip) PDF
 * Formatted with PaintKing's official Editorial Industrial Luxury design system & Universal Table Rules
 */
export const downloadStandardMINPdf = (mrn: MaterialRequisitionNote): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const MARGIN_X = 14;
  const PAGE_WIDTH = 210;
  const FOOTER_RESERVED_Y = 265;
  const HEADER_HEIGHT = 8.5;
  const ROW_HEIGHT = 7.5;

  // 1. Standard Header with official Logo & Company Details
  const startY = drawStandardPdfHeader(doc);

  // 2. Document Title & Control Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('MATERIAL ISSUE NOTE (MIN) • STORE TO PRODUCTION', MARGIN_X, startY + 5);

  const minSlipNo = mrn.issuedSlipNo || mrn.minNo || 'MIN-2026-001';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(119, 123, 134);
  doc.text(`Doc Ref: PK-STR-MIN-001  |  Rev: 00  |  MIN No: ${minSlipNo}`, PAGE_WIDTH - MARGIN_X, startY + 5, { align: 'right' });

  // 3. Section 1: Requisition & Handshake Metadata Grid (3 Structured Rows)
  const metaY = startY + 8;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(MARGIN_X, metaY, 182, 44, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 60, 70);
    const splitLines = doc.splitTextToSize(value || 'N/A', maxWidth);
    doc.text(splitLines[0] || 'N/A', x, valueY);
  };

  // Row 1 (y: metaY + 5.5, valueY: metaY + 9.5)
  drawMetaField('MIN SLIP NUMBER:', minSlipNo, metaCol1X, metaY + 5.5, metaY + 9.5);
  drawMetaField('ISSUE DATE & TIME:', `${mrn.date} ${mrn.time || ''}`, metaCol2X, metaY + 5.5, metaY + 9.5);
  drawMetaField('PLANT LOCATION:', `${mrn.plant || 'Haridwar'} Unit`, metaCol3X, metaY + 5.5, metaY + 9.5);

  // Row 2 (y: metaY + 18.0, valueY: metaY + 22.0)
  drawMetaField('TARGET JOB CARD:', mrn.jobCardNo || 'JC-OPEN', metaCol1X, metaY + 18.0, metaY + 22.0);
  drawMetaField('CUSTOMER:', mrn.customer || '—', metaCol2X, metaY + 18.0, metaY + 22.0);
  drawMetaField('REQUESTED BY (PROD):', mrn.requestedBy || 'Production Supervisor', metaCol3X, metaY + 18.0, metaY + 22.0);

  // Row 3 (y: metaY + 30.5, valueY: metaY + 34.5)
  const fifoBadge = mrn.fifoStatus === 'FIFO Override' 
    ? `DEVIATION: ${mrn.overrideReasonCode || 'Authorized'}` 
    : 'COMPLIANT (FEFO / FIFO)';
  drawMetaField('FIFO / FEFO STATUS:', fifoBadge, metaCol1X, metaY + 30.5, metaY + 34.5);
  drawMetaField('STORE INCHARGE:', resolveSignerName(mrn.storeInchargeName), metaCol2X, metaY + 30.5, metaY + 34.5);
  drawMetaField('RECEIVED BY (FLOOR):', resolveSignerName(mrn.receivedBy), metaCol3X, metaY + 30.5, metaY + 34.5);

  let currentY = metaY + 50;

  // 4. Section 2: Table of Issued Batches
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(23, 25, 28);
  doc.text('BATCH-WISE ISSUED MATERIALS (FIFO / FEFO ENFORCED ALLOCATION)', MARGIN_X, currentY);

  currentY += 3.5;
  const pageTableStartY = currentY;

  // Draw Table Header
  const drawMinTableHeader = (y: number) => {
    // MANDATORY LIGHT GREY HEADER BACKGROUND
    doc.setFillColor(242, 242, 243);
    doc.rect(MARGIN_X, y, 182, HEADER_HEIGHT, 'F');

    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, y, 182, HEADER_HEIGHT, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);

    doc.text('#', MARGIN_X + 4, y + 5.2, { align: 'center' });
    doc.text('MATERIAL DESCRIPTION', MARGIN_X + 11, y + 5.2);
    doc.text('BATCH / LOT NO', 78, y + 5.2);
    doc.text('INWARD GRN', 114, y + 5.2);
    doc.text('EXPIRY DATE', 142, y + 5.2);
    doc.text('ISSUED QTY', 168, y + 5.2, { align: 'right' });
    doc.text('RULE', 188, y + 5.2, { align: 'center' });
  };

  const drawMinTableVerticalLines = (sY: number, eY: number) => {
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);

    doc.line(MARGIN_X, sY, MARGIN_X, eY);
    doc.line(PAGE_WIDTH - MARGIN_X, sY, PAGE_WIDTH - MARGIN_X, eY);

    // Column dividers
    [22, 75, 110, 138, 172].forEach(x => {
      doc.line(x, sY, x, eY);
    });
  };

  drawMinTableHeader(currentY);
  currentY += HEADER_HEIGHT;

  // Compile lines from batchLines or requisitionLines or single fallback
  const rawLines: Array<{
    description: string;
    batchNo: string;
    grnNo: string;
    expiryDate: string;
    qty: number;
    uom: string;
    rule: string;
  }> = [];

  if (mrn.requisitionLines && mrn.requisitionLines.length > 0) {
    mrn.requisitionLines.forEach(rl => {
      if (rl.issuedLines && rl.issuedLines.length > 0) {
        rl.issuedLines.forEach(il => {
          rawLines.push({
            description: rl.itemName,
            batchNo: il.supplierBatchNo || il.batchId,
            grnNo: il.grnNo || mrn.sourceGrnNo || 'PK-GRN-STOCK',
            expiryDate: il.expiryDate || 'N/A',
            qty: Number(il.issuedQty),
            uom: rl.uom,
            rule: mrn.fifoStatus === 'FIFO Override' ? 'Override' : 'FEFO/FIFO'
          });
        });
      } else {
        rawLines.push({
          description: rl.itemName,
          batchNo: mrn.sourceGrnNo ? `LOT-${mrn.sourceGrnNo.slice(-4)}` : 'LOT-STOCK',
          grnNo: mrn.sourceGrnNo || 'PK-GRN-STOCK',
          expiryDate: 'N/A',
          qty: Number(rl.issuedQty ?? rl.requestedQty),
          uom: rl.uom,
          rule: 'FIFO OK'
        });
      }
    });
  } else if (mrn.batchLines && mrn.batchLines.length > 0) {
    mrn.batchLines.forEach(bl => {
      rawLines.push({
        description: mrn.partDescription || 'Component Substrate',
        batchNo: bl.supplierBatchNo || bl.batchId,
        grnNo: bl.grnNo || mrn.sourceGrnNo || 'PK-GRN-STOCK',
        expiryDate: bl.expiryDate || 'N/A',
        qty: Number(bl.issuedQty),
        uom: bl.uom || mrn.uom || 'Pcs',
        rule: mrn.fifoStatus === 'FIFO Override' ? 'Override' : 'FEFO/FIFO'
      });
    });
  } else {
    rawLines.push({
      description: mrn.partDescription || 'Raw Material Consumable',
      batchNo: mrn.sourceGrnNo ? `LOT-${mrn.sourceGrnNo.slice(-4)}` : 'LOT-STOCK',
      grnNo: mrn.sourceGrnNo || 'PK-GRN-STOCK',
      expiryDate: 'N/A',
      qty: Number(mrn.issuedQty || mrn.requestedQty || 0),
      uom: mrn.uom || 'Pcs',
      rule: mrn.fifoStatus || 'FIFO OK'
    });
  }

  let totalIssuedQty = 0;

  rawLines.forEach((item, idx) => {
    totalIssuedQty += item.qty;

    // Zebra striping
    doc.setFillColor(idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 251);
    doc.rect(MARGIN_X, currentY, 182, ROW_HEIGHT, 'F');

    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(MARGIN_X, currentY + ROW_HEIGHT, PAGE_WIDTH - MARGIN_X, currentY + ROW_HEIGHT);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);

    doc.text(String(idx + 1), MARGIN_X + 4, currentY + 4.8, { align: 'center' });
    
    // Description (truncate if long)
    const descText = doc.splitTextToSize(item.description, 50);
    doc.text(descText[0] || item.description, MARGIN_X + 11, currentY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.text(item.batchNo, 78, currentY + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.text(item.grnNo, 114, currentY + 4.8);
    doc.text(item.expiryDate, 142, currentY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.text(`${item.qty} ${item.uom}`, 168, currentY + 4.8, { align: 'right' });

    doc.setFont('helvetica', item.rule.includes('Override') ? 'bold' : 'normal');
    doc.setTextColor(item.rule.includes('Override') ? 180 : 23, item.rule.includes('Override') ? 50 : 25, item.rule.includes('Override') ? 50 : 28);
    doc.text(item.rule, 188, currentY + 4.8, { align: 'center' });

    currentY += ROW_HEIGHT;
  });

  // Total Summary Bar (Mandatory Light Grey Solid Bar)
  const totalRowStartY = currentY;
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, 182, ROW_HEIGHT + 1, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, 182, ROW_HEIGHT + 1, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('TOTAL MATERIAL ISSUED TO FLOOR:', 78, currentY + 5.2);
  doc.text(`${totalIssuedQty.toLocaleString('en-IN')} ${rawLines[0]?.uom || 'Units'}`, 168, currentY + 5.2, { align: 'right' });

  currentY += ROW_HEIGHT + 1;
  drawMinTableVerticalLines(pageTableStartY, currentY);

  // 5. Remarks Strip
  currentY += 4;
  if (mrn.storeRemarks || mrn.overrideRemark) {
    doc.setFillColor(250, 250, 251);
    doc.setDrawColor(220, 222, 228);
    doc.roundedRect(MARGIN_X, currentY, 182, 12, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text('STORE & AUDIT REMARKS:', MARGIN_X + 3, currentY + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    doc.setTextColor(70, 75, 85);
    const rmk = [mrn.storeRemarks, mrn.overrideRemark ? `[Deviation Note: ${mrn.overrideRemark}]` : null].filter(Boolean).join(' | ');
    doc.text(rmk || 'Standard floor issue verified.', MARGIN_X + 3, currentY + 8.5);

    currentY += 15;
  } else {
    currentY += 4;
  }

  // 6. Custody Handshake Sign-offs (2 Signatures)
  const sigColW = 86;
  const sigH = 22;

  // Sig 1: Store Incharge
  doc.setFillColor(250, 250, 251);
  doc.setDrawColor(220, 222, 228);
  doc.roundedRect(MARGIN_X, currentY, sigColW, sigH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('ISSUED & DISPATCHED BY (STORE INCHARGE)', MARGIN_X + 3, currentY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(mrn.storeInchargeName), MARGIN_X + 3, currentY + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(70, 75, 85);
  doc.text(`Timestamp: ${mrn.storeIssuedTimestamp || mrn.date}`, MARGIN_X + 3, currentY + 17);

  // Sig 2: Production Floor Receiver
  const sig2X = MARGIN_X + sigColW + 10;
  doc.setFillColor(250, 250, 251);
  doc.setDrawColor(220, 222, 228);
  doc.roundedRect(sig2X, currentY, sigColW, sigH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('RECEIVED & COUNT VERIFIED (PRODUCTION)', sig2X + 3, currentY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(mrn.receivedBy), sig2X + 3, currentY + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(70, 75, 85);
  doc.text(mrn.receivedTimestamp ? `Received At: ${mrn.receivedTimestamp}` : 'Pending Physical Floor Verification', sig2X + 3, currentY + 17);

  // 7. Standard ISO Certified Footer
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(130, 135, 145);
  doc.text(`Official Material Issue Note generated via PaintKing Surface OS on ${dateStr} at ${timeStr} IST • ISO 9001:2015 Certified Plant`, MARGIN_X, 287);
  doc.text(`Doc Ref: PK-STR-MIN-001 | MIN: ${minSlipNo} | Page 1 of 1`, PAGE_WIDTH - MARGIN_X, 287, { align: 'right' });

  doc.save(`PaintKing_MIN_${minSlipNo}.pdf`);
};

// =============================================================================
// 12. OFFICIAL OUTGOING QUALITY CONTROL (OQC) REPORT (EXACT PAINTKING STANDARD)
// Matching FPA & IPQC standards:
// - Title text directly rendered (NO rectangle box around title)
// - Standard 3-Row Metadata Box with rounded corners (roundedRect 3, 3 FD)
// - Table headers with light-grey #f2f2f3
// =============================================================================
// Shared Page-2 Annexure Helper for Multi-Model Dispatch Lots (OQC & PDI PDFs)
const drawCheckedModelsBreakdownPage = (
  doc: jsPDF,
  release: FinalQualityRelease,
  sectionHeading: string,
  footerLabel: string,
  footerTimestamp: string
): void => {
  const items = release.oqcCheckedItems;
  if (!items || items.length <= 1) return;

  doc.addPage();
  const MARGIN_X = 14;
  const USABLE_W = 182;
  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;

  const startY = drawStandardPdfHeader(doc);
  let y = startY + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(23, 25, 28);
  doc.text(sectionHeading, MARGIN_X, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(85, 90, 100);
  doc.text(
    `Party: ${release.customer || '-'}  |  Job Card / WO: ${release.jobCardNo || release.woNo || '-'}  |  Selected Dispatch Models: ${items.length}`,
    MARGIN_X,
    y + 4.8
  );

  y += 9;
  const cols = [10, 62, 32, 20, 20, 19, 19]; // total = 182mm
  const colX = [
    MARGIN_X,
    MARGIN_X + cols[0],
    MARGIN_X + cols[0] + cols[1],
    MARGIN_X + cols[0] + cols[1] + cols[2],
    MARGIN_X + cols[0] + cols[1] + cols[2] + cols[3],
    MARGIN_X + cols[0] + cols[1] + cols[2] + cols[3] + cols[4],
    MARGIN_X + cols[0] + cols[1] + cols[2] + cols[3] + cols[4] + cols[5]
  ];
  const rowH = 6.0;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(242, 242, 243);
    doc.rect(MARGIN_X, topY, USABLE_W, rowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, topY, USABLE_W, rowH, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text('#', colX[0] + cols[0] / 2, topY + 4.1, { align: 'center' });
    doc.text('Part Code & Model Description', colX[1] + 2, topY + 4.1);
    doc.text('Colour / Shade', colX[2] + 2, topY + 4.1);
    doc.text('Checked', colX[3] + cols[3] / 2, topY + 4.1, { align: 'center' });
    doc.text('Passed OK', colX[4] + cols[4] / 2, topY + 4.1, { align: 'center' });
    doc.text('Rework', colX[5] + cols[5] / 2, topY + 4.1, { align: 'center' });
    doc.text('Reject', colX[6] + cols[6] / 2, topY + 4.1, { align: 'center' });
    for (let c = 1; c < colX.length; c++) {
      doc.line(colX[c], topY, colX[c], topY + rowH);
    }
  };

  drawTableHeader(y);
  y += rowH;

  let sumOffer = 0;
  let sumOk = 0;
  let sumRw = 0;
  let sumSc = 0;

  items.forEach((it, idx) => {
    sumOffer += it.offeredQty || 0;
    sumOk += it.passedOkQty || 0;
    sumRw += it.reworkQty || 0;
    sumSc += it.scrapQty || 0;

    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(MARGIN_X, y, USABLE_W, rowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, y, USABLE_W, rowH, 'S');
    for (let c = 1; c < colX.length; c++) {
      doc.line(colX[c], y, colX[c], y + rowH);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text(String(idx + 1), colX[0] + cols[0] / 2, y + 4.1, { align: 'center' });
    const modelText = `${it.partDescription || it.partCode} (${it.partCode})`;
    doc.text(modelText.slice(0, 38), colX[1] + 2, y + 4.1);
    doc.text((it.color || '-').slice(0, 20), colX[2] + 2, y + 4.1);
    doc.text(String(it.offeredQty || 0), colX[3] + cols[3] / 2, y + 4.1, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 116, 55);
    doc.text(String(it.passedOkQty || 0), colX[4] + cols[4] / 2, y + 4.1, { align: 'center' });
    doc.setTextColor(it.reworkQty > 0 ? 180 : 85, it.reworkQty > 0 ? 83 : 90, it.reworkQty > 0 ? 9 : 100);
    doc.text(String(it.reworkQty || 0), colX[5] + cols[5] / 2, y + 4.1, { align: 'center' });
    doc.setTextColor(it.scrapQty > 0 ? 185 : 85, it.scrapQty > 0 ? 28 : 90, it.scrapQty > 0 ? 28 : 100);
    doc.text(String(it.scrapQty || 0), colX[6] + cols[6] / 2, y + 4.1, { align: 'center' });
    y += rowH;
  });

  // Summary Total Row
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, y, USABLE_W, rowH, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.rect(MARGIN_X, y, USABLE_W, rowH, 'S');
  for (let c = 3; c < colX.length; c++) {
    doc.line(colX[c], y, colX[c], y + rowH);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(23, 25, 28);
  doc.text(`TOTAL (${items.length} MODELS)`, colX[0] + 3, y + 4.1);
  doc.text(`${sumOffer} Pcs`, colX[3] + cols[3] / 2, y + 4.1, { align: 'center' });
  doc.setTextColor(16, 116, 55);
  doc.text(`${sumOk} OK`, colX[4] + cols[4] / 2, y + 4.1, { align: 'center' });
  doc.setTextColor(23, 25, 28);
  doc.text(String(sumRw), colX[5] + cols[5] / 2, y + 4.1, { align: 'center' });
  doc.text(String(sumSc), colX[6] + cols[6] / 2, y + 4.1, { align: 'center' });

  drawStandardPdfFooter(doc, 2, 2, footerLabel, footerTimestamp, false);
};

export const downloadStandardOqcPdf = (release: FinalQualityRelease): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;
  const MARGIN_X = 14;
  const USABLE_W = 182;
  const RIGHT_X = MARGIN_X + USABLE_W; // 196mm

  // 1. Top Standard PaintKing Header (Logo + Company Details)
  const startY = drawStandardPdfHeader(doc);

  // 2. Document Title & Control Strip (Exact match to FPA & IPQC standards - Clean text, NO rectangle box)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('OUTGOING QUALITY CONTROL (OQC) REPORT', 14, startY + 5);

  // 3. Section 1: Standard 3-Row Metadata Container with 3mm rounded corners (FD)
  const metaY = startY + 8;
  const metaBoxHeight = 44;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, metaBoxHeight, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 60, 70);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1] + '...', x, valueY + 2.2);
    }
  };

  // Row 1: REPORT NO. | INSPECTION DATE & TIME | PRODUCTION PLANT & WORK ORDER
  const repText = release.reportNo || release.releaseId;
  const timeText = release.generatedTimestamp || `${formatDateDDMMYYYY(release.date)}, 11:30 AM`;
  const plantWoText = `${release.plant || 'Vasai'} Unit (WO: ${release.woNo || '-'})`;
  drawMetaField('REPORT NO. (OQC REF)', repText, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('INSPECTION DATE & TIMESTAMP', timeText, metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('PRODUCTION PLANT & WORK ORDER', plantWoText, metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: CUSTOMER / OEM NAME | PART CODE & MODEL | SHADE & FINISH
  const partCodeModel = `${release.partCode || '-'}${release.model ? ` (${release.model})` : ''}`;
  drawMetaField('CUSTOMER NAME', release.customer || '-', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('PART CODE & MODEL', partCodeModel, metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('COATING & SHADE', release.color || '-', metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PART DESCRIPTION | OFFERED & SAMPLED QTY | LOT ACCEPTANCE STATUS
  const qtyText = `Offer: ${release.offeredQty || 0} Pcs • Checked: ${release.sampledQty || 50} Pcs`;
  const lotStatusText = (release.lotAcceptance || release.oqcStatus || 'Accepted').toUpperCase();
  drawMetaField('PART DESCRIPTION', release.partDescription || 'Coated Plastic Substrate', metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('OFFERED & CHECKED QTY', qtyText, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('LOT ACCEPTANCE STATUS', lotStatusText, metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  let currentY = metaY + metaBoxHeight + 6.5;

  // -------------------------------------------------------------------------
  // SECTION 1: VISUAL INSPECTION CHECKLIST (A to K • 5 SAMPLES S1 - S5)
  // -------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('1. VISUAL INSPECTION PARAMETERS (A TO K ACROSS 5 CONSECUTIVE SAMPLES)', 14, currentY);

  currentY += 4.5;
  const colSrW = 10;
  const colParamW = 40;
  const colSpecW = 32;
  const colTechW = 24;
  const leftMetaW = colSrW + colParamW + colSpecW + colTechW; // 106mm
  const sampleRemainW = USABLE_W - leftMetaW; // 76mm
  const singleSampleW = sampleRemainW / 5; // 15.2mm each
  const compRowH = 5.0;

  // Table Column Header (Mandatory Light Grey #f2f2f3 Background)
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, USABLE_W, compRowH, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, USABLE_W, compRowH, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('Sr.', MARGIN_X + colSrW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Parameters', MARGIN_X + colSrW + 2, currentY + 3.5);
  doc.text('Specification', MARGIN_X + colSrW + colParamW + colSpecW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Tech', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });

  for (let i = 1; i <= 5; i++) {
    const sX = MARGIN_X + leftMetaW + (i - 1) * singleSampleW;
    doc.text(`S${i}`, sX + singleSampleW / 2, currentY + 3.5, { align: 'center' });
  }

  currentY += compRowH;

  const visualParams = [
    { id: 'A', name: 'Damage', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'B', name: 'Scratch', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'C', name: 'Sink Mark', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'D', name: 'Short fill', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'E', name: 'Bubble', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'F', name: 'Pin Mark', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'G', name: 'Dust Spot', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'H', name: 'Over Paint', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'I', name: 'Paint Missing', spec: 'Not Allowed', tech: 'Visual' },
    { id: 'J', name: 'Colour', spec: 'As per Approved Sample', tech: 'Visual' },
    { id: 'K', name: 'Overall Finishing', spec: 'Perfect', tech: 'Visual' }
  ];

  const rowH = 4.4;
  const tableStartY = currentY - compRowH;

  visualParams.forEach((vp, idx) => {
    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(23, 25, 28);
    doc.text(vp.id, MARGIN_X + colSrW / 2, currentY + 3.1, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.text(vp.name, MARGIN_X + colSrW + 2, currentY + 3.1);
    doc.text(vp.spec, MARGIN_X + colSrW + colParamW + colSpecW / 2, currentY + 3.1, { align: 'center' });
    doc.text(vp.tech, MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.1, { align: 'center' });

    // S1 - S5 values from visualChecklist (OK / NOT OK)
    const paramStatus = release.visualChecklist?.[vp.name];
    const isFail = paramStatus === 'Fail';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.0);
    doc.setTextColor(isFail ? 185 : 16, isFail ? 28 : 116, isFail ? 28 : 55);
    for (let i = 1; i <= 5; i++) {
      const sX = MARGIN_X + leftMetaW + (i - 1) * singleSampleW;
      doc.text(isFail ? 'NOT OK' : 'OK', sX + singleSampleW / 2, currentY + 3.1, { align: 'center' });
    }

    currentY += rowH;
  });

  // Vertical dividers for Visual Table
  doc.line(MARGIN_X + colSrW, tableStartY, MARGIN_X + colSrW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW, tableStartY, MARGIN_X + colSrW + colParamW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW + colSpecW, tableStartY, MARGIN_X + colSrW + colParamW + colSpecW, currentY);
  doc.line(MARGIN_X + leftMetaW, tableStartY, MARGIN_X + leftMetaW, currentY);
  for (let i = 1; i < 5; i++) {
    const sLineX = MARGIN_X + leftMetaW + i * singleSampleW;
    doc.line(sLineX, tableStartY, sLineX, currentY);
  }

  // -------------------------------------------------------------------------
  // SECTION 2: DELTA VALUE TEST (OPTIONAL — ONLY IF MANUAL OQC OR IPQC EXISTS)
  // -------------------------------------------------------------------------
  const hasDeltaData =
    release.deltaSource === 'Manual' ||
    release.deltaSource === 'IPQC' ||
    (Number(release.deltaE || 0) > 0 && release.deltaSource !== 'None' && release.deltaSource !== 'Visual');

  if (hasDeltaData) {
    currentY += 5.0;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(23, 25, 28);
    const deltaSrcSuffix = release.deltaSource === 'IPQC' ? ' (FROM IPQC)' : '';
    doc.text(`2. DELTA VALUE TEST & COLORIMETRY CONFORMANCE${deltaSrcSuffix}`, 14, currentY);

    currentY += 4.5;
    const deltaHeaderY = currentY;

    doc.setFillColor(242, 242, 243);
    doc.rect(MARGIN_X, currentY, USABLE_W, compRowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, compRowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text('Sr.', MARGIN_X + colSrW / 2, currentY + 3.5, { align: 'center' });
    doc.text('Colorimetric Parameters', MARGIN_X + colSrW + 2, currentY + 3.5);
    doc.text('Master Target', MARGIN_X + colSrW + colParamW + colSpecW / 2, currentY + 3.5, { align: 'center' });
    doc.text('Instrument', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });

    for (let i = 1; i <= 5; i++) {
      const sX = MARGIN_X + leftMetaW + (i - 1) * singleSampleW;
      doc.text(`S${i}`, sX + singleSampleW / 2, currentY + 3.5, { align: 'center' });
    }

    currentY += compRowH;

    const masterL = release.masterL !== undefined && release.masterL !== '-' ? Number(release.masterL).toFixed(2) : '-';
    const masterA = release.masterA !== undefined && release.masterA !== '-' ? Number(release.masterA).toFixed(2) : '-';
    const masterB = release.masterB !== undefined && release.masterB !== '-' ? Number(release.masterB).toFixed(2) : '-';
    const spectro = release.sampleSpectro;

    const formatReading = (val: number | string | undefined, fallback: number | undefined) => {
      if (val !== undefined && val !== '') return String(val);
      if (fallback !== undefined) return String(fallback);
      return '-';
    };

    const deltaRows = [
      {
        id: 'A',
        name: 'L (Luminance)',
        spec: masterL,
        vals: [
          formatReading(spectro?.s1?.L, release.L),
          formatReading(spectro?.s2?.L, release.L),
          formatReading(spectro?.s3?.L, release.L),
          formatReading(spectro?.s4?.L, release.L),
          formatReading(spectro?.s5?.L, release.L)
        ]
      },
      {
        id: 'B',
        name: 'A (Green-Red)',
        spec: masterA,
        vals: [
          formatReading(spectro?.s1?.a, release.a),
          formatReading(spectro?.s2?.a, release.a),
          formatReading(spectro?.s3?.a, release.a),
          formatReading(spectro?.s4?.a, release.a),
          formatReading(spectro?.s5?.a, release.a)
        ]
      },
      {
        id: 'C',
        name: 'B (Blue-Yellow)',
        spec: masterB,
        vals: [
          formatReading(spectro?.s1?.b, release.b),
          formatReading(spectro?.s2?.b, release.b),
          formatReading(spectro?.s3?.b, release.b),
          formatReading(spectro?.s4?.b, release.b),
          formatReading(spectro?.s5?.b, release.b)
        ]
      },
      {
        id: 'D',
        name: 'DeltaE (Color Difference)',
        spec: '<= 0.70',
        vals: [
          spectro?.s1?.deltaE !== undefined ? Number(spectro.s1.deltaE).toFixed(2) : Number(release.deltaE || 0).toFixed(2),
          spectro?.s2?.deltaE !== undefined ? Number(spectro.s2.deltaE).toFixed(2) : Number(release.deltaE || 0).toFixed(2),
          spectro?.s3?.deltaE !== undefined ? Number(spectro.s3.deltaE).toFixed(2) : Number(release.deltaE || 0).toFixed(2),
          spectro?.s4?.deltaE !== undefined ? Number(spectro.s4.deltaE).toFixed(2) : Number(release.deltaE || 0).toFixed(2),
          spectro?.s5?.deltaE !== undefined ? Number(spectro.s5.deltaE).toFixed(2) : Number(release.deltaE || 0).toFixed(2)
        ]
      }
    ];

    deltaRows.forEach((dr, idx) => {
      const isEven = idx % 2 === 0;
      doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
      doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'F');
      doc.setDrawColor(...TABLE_BORDER_COLOR);
      doc.setLineWidth(TABLE_LINE_WIDTH);
      doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(23, 25, 28);
      doc.text(dr.id, MARGIN_X + colSrW / 2, currentY + 3.1, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.text(dr.name, MARGIN_X + colSrW + 2, currentY + 3.1);
      doc.text(dr.spec, MARGIN_X + colSrW + colParamW + colSpecW / 2, currentY + 3.1, { align: 'center' });
      doc.text('Spectrometer', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.1, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.0);
      doc.setTextColor(23, 25, 28);
      for (let i = 1; i <= 5; i++) {
        const sX = MARGIN_X + leftMetaW + (i - 1) * singleSampleW;
        doc.text(dr.vals[i - 1], sX + singleSampleW / 2, currentY + 3.1, { align: 'center' });
      }

      currentY += rowH;
    });

    doc.line(MARGIN_X + colSrW, deltaHeaderY, MARGIN_X + colSrW, currentY);
    doc.line(MARGIN_X + colSrW + colParamW, deltaHeaderY, MARGIN_X + colSrW + colParamW, currentY);
    doc.line(MARGIN_X + colSrW + colParamW + colSpecW, deltaHeaderY, MARGIN_X + colSrW + colParamW + colSpecW, currentY);
    doc.line(MARGIN_X + leftMetaW, deltaHeaderY, MARGIN_X + leftMetaW, currentY);
    for (let i = 1; i < 5; i++) {
      const sLineX = MARGIN_X + leftMetaW + i * singleSampleW;
      doc.line(sLineX, deltaHeaderY, sLineX, currentY);
    }
  } else {
    currentY += 4.0;
  }

  // -------------------------------------------------------------------------
  // SECTION 3: SAMPLING & ACCEPTANCE SUMMARY
  // -------------------------------------------------------------------------
  const summaryRows = [
    { label: 'No. of Checked Sample for OQC', val: `${release.sampledQty || 50} Pcs` },
    { label: 'Rejected Nos', val: `${release.rejectedQty || 0} Pcs` },
    { label: 'Lot Acceptance by PaintKing', val: release.lotAcceptance || release.oqcStatus || 'Accepted' }
  ];

  summaryRows.forEach(sr => {
    doc.setFillColor(255, 255, 255);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'S');

    doc.line(MARGIN_X + leftMetaW, currentY, MARGIN_X + leftMetaW, currentY + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(23, 25, 28);
    doc.text(sr.label, MARGIN_X + leftMetaW / 2, currentY + 3.1, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    if (sr.val.includes('Accepted') || sr.val.includes('Pass')) {
      doc.setTextColor(16, 116, 55);
    } else if (sr.val.includes('Reject') || sr.val.includes('Fail')) {
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setTextColor(23, 25, 28);
    }
    doc.text(sr.val, MARGIN_X + leftMetaW + sampleRemainW / 2, currentY + 3.1, { align: 'center' });

    currentY += rowH;
  });

  currentY += 3.0;

  // -------------------------------------------------------------------------
  // SECTION 4: PRODUCTION HANDOVER NOTE & DUAL SIGN-OFF (MATCHING FPA / IPQC / IQC)
  // -------------------------------------------------------------------------
  currentY += 5.0;

  // Quality Note Box (Rounded, subtle fog fill, matching IPQC & FPA standard)
  const noteBoxH = 12.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, noteBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('QUALITY & STORE HANDOVER DISPOSITION NOTE:', 18, currentY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('On OQC Approval, OQC approved finished material is safely released and handed over to FG Stores.', 18, currentY + 8.8);

  currentY += noteBoxH + 4.0;

  // Joint Authorization & Department Signatures (Matching FPA / IQC Standard Rounded Container)
  const signBoxH = 18.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, currentY, 182, signBoxH, 2.5, 2.5, 'FD');

  const sigColW = 182 / 3; // 60.66mm each
  const sig1X = 14 + 4;
  const sig2X = 14 + sigColW + 4;
  const sig3X = 14 + sigColW * 2 + 4;

  // Internal vertical dividers
  doc.setDrawColor(220, 222, 228);
  doc.setLineWidth(0.4);
  doc.line(14 + sigColW, currentY, 14 + sigColW, currentY + signBoxH);
  doc.line(14 + sigColW * 2, currentY, 14 + sigColW * 2, currentY + signBoxH);

  // Column 1: Acceptance Production Incharge
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('ACCEPTANCE PRODUCTION INCHARGE:', sig1X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(release.productionInchargeSign, release.inspector), sig1X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('Production Floor Handover Sign', sig1X, currentY + 14.5);

  // Column 2: Prepared By Quality Engineer
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('PREPARED BY (QUALITY ENGINEER):', sig2X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(release.qualityEngineerSign, release.inspector), sig2X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('QA Laboratory Inspector', sig2X, currentY + 14.5);

  // Column 3: Approved By Manager QA
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('APPROVED BY (MANAGER QA):', sig3X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(release.managerQASign, release.plantHeadSign || release.inspector), sig3X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('Head QA & Compliance Final Sign-off', sig3X, currentY + 14.5);

  const hasMultiModelAnnexure = Boolean(release.oqcCheckedItems && release.oqcCheckedItems.length > 1);
  const footerTimestamp = release.generatedTimestamp || `${formatDateDDMMYYYY(release.date)}, 11:30 AM`;
  const oqcFooterText = 'PAINTKING • Outgoing Quality Control Report (Doc: PK-QA-OQC-001 • Rev.00) • ISO 9001:2015 & IATF 16949 Certified';
  drawStandardPdfFooter(
    doc,
    1,
    hasMultiModelAnnexure ? 2 : 1,
    oqcFooterText,
    footerTimestamp,
    false
  );

  drawCheckedModelsBreakdownPage(
    doc,
    release,
    'ANNEXURE: SELECTED OQC & DISPATCH MODELS BREAKDOWN',
    oqcFooterText,
    footerTimestamp
  );

  doc.save(`PaintKing_OQC_Report_${release.reportNo || release.releaseId}.pdf`);
};

// =============================================================================
// 13. OFFICIAL PRE-DISPATCH INSPECTION (PDI) REPORT (EXACT PAINTKING STANDARD)
// Matching Excel format (media_1793875491543_c3a8d716.png):
// - Header with Issue Date: 01.01.2021 | Rev No: 00 | Rev Date: 00
// - Title text directly rendered (NO rectangle box around title)
// - Standard 3-Row Rounded Metadata Box
// - Section 1: Asthetical Values (1 to 5)
// - Section 2: Adhesion Test (Cross Cut Tape Test + Tape Impression Box)
// - Section 3: Delta Values (L, A, B, Delta E <= 0.70 via Spectrometer)
// - Section 4: Summary rows (Checked sample, Rejected Nos, Defect Details, Lot Acceptance)
// - Section 5: Dual sign-off container (Quality Engineer, Manager QA)
// =============================================================================
export const downloadStandardPdiPdf = (release: FinalQualityRelease): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;
  const MARGIN_X = 14;
  const USABLE_W = 182;
  const RIGHT_X = MARGIN_X + USABLE_W; // 196mm

  // 1. Top Standard PaintKing Header (Logo + Company Details)
  const startY = drawStandardPdfHeader(doc);

  // 2. Document Title & Control Strip (Exact match to FPA, IPQC & OQC - Clean text, NO rectangle box)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('PRE DISPATCH INSPECTION REPORT', MARGIN_X, startY + 5);

  // 3. Section 1: Standard 3-Row Metadata Container with 3mm rounded corners (FD)
  const metaY = startY + 8;
  const metaBoxHeight = 44;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(MARGIN_X, metaY, USABLE_W, metaBoxHeight, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 60, 70);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1] + '...', x, valueY + 2.2);
    }
  };

  // Row 1: CUSTOMER | DATE | PDI REPORT NO
  const pdiRepNo = release.pdiReportNo || release.reportNo || `PDI-${(release.woNo || '1042').replace(/[^a-zA-Z0-9]/g, '')}`;
  const pdiDateVal = release.pdiDate || release.date || formatDateDDMMYYYY(new Date().toISOString());
  drawMetaField('CUSTOMER / OEM NAME', release.customer || 'TATA AUTOCOMP SYSTEMS', metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('DATE', pdiDateVal, metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('PDI REPORT NO.', pdiRepNo, metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: PART DESCRIPTION | PART CODE & FAMILY | WORK ORDER NO
  const partCodeFam = `${release.partCode || '-'}${release.family ? ` (${release.family})` : ''}`;
  drawMetaField('PART DESCRIPTION', release.partDescription || 'Automotive Instrument Panel Bezel', metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('PART CODE & FAMILY', partCodeFam, metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('WORK ORDER NO.', release.woNo || '-', metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PAINT BATCH & DESC | LOT SIZE & BOX QTY | INVOICE NUMBER
  const paintInfo = `${release.paintBatchNumber || release.batchNo || 'BAT-PPG-2609'} - ${release.paintDescription || release.color || 'Monza Red'}`;
  const lotBoxInfo = `Lot: ${release.lotSize || release.offeredQty || release.passedQty || 0} Pcs | Boxes: ${release.boxQty || release.totalBoxes || Math.ceil((release.passedQty || 100) / 50)}`;
  drawMetaField('PAINT BATCH & DESCRIPTION', paintInfo, metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('LOT SIZE & BOX QTY', lotBoxInfo, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('INVOICE NUMBER', release.invoiceNumber || release.dcNumber || 'INV-2026-99824', metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  let currentY = metaY + metaBoxHeight + 5.5;

  // -------------------------------------------------------------------------
  // SECTION 1: ASTHETICAL VALUES (1 to 5)
  // -------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('ASTHETICAL VALUES', MARGIN_X, currentY);

  currentY += 4.0;
  const colSrW = 14;
  const colParamW = 44;
  const colSpecW = 68;
  const colTechW = 28;
  const colStatusW = USABLE_W - (colSrW + colParamW + colSpecW + colTechW); // 28mm
  const thH = 5.0;

  // Table Header (Light Grey #f2f2f3)
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, USABLE_W, thH, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, USABLE_W, thH, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('Sr. No.', MARGIN_X + colSrW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Parameters', MARGIN_X + colSrW + 3, currentY + 3.5);
  doc.text('Specification', MARGIN_X + colSrW + colParamW + 3, currentY + 3.5);
  doc.text('Measurement Tech', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Observation / Status', RIGHT_X - colStatusW / 2, currentY + 3.5, { align: 'center' });

  currentY += thH;

  const astheticalParams = [
    {
      sr: '1',
      param: 'Box /Bin Condition',
      spec: 'Should be free from dust ,dirt, oil, Damage',
      tech: 'Visual',
      status: release.boxBinCondition || release.packingBoxCondition || 'OK'
    },
    {
      sr: '2',
      param: 'Polybag Condition',
      spec: 'Should be free from dust ,dirt, oil, Damage',
      tech: 'Visual',
      status: release.polybagCondition || 'OK'
    },
    {
      sr: '3',
      param: 'Identification',
      spec: 'Should be match with as per Store material Slip',
      tech: 'Visual',
      status: release.identificationSlip || release.traceabilityBatchNo || 'OK'
    },
    {
      sr: '4',
      param: 'Short/Excess',
      spec: 'Perfect',
      tech: 'Count',
      status: release.shortExcess || release.quantityMatch || 'OK'
    },
    {
      sr: '5',
      param: 'Painting Defects',
      spec: 'Bubble, Dust Spot, Over Paint, Paint Missing, Overall Finishing, should not be',
      tech: 'Visual',
      status: release.paintingDefects || 'OK'
    }
  ];

  const rowH = 6.2;
  const asthStartY = currentY - thH;

  astheticalParams.forEach((item, idx) => {
    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'S');

    // Sr No
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(23, 25, 28);
    doc.text(item.sr, MARGIN_X + colSrW / 2, currentY + 4.0, { align: 'center' });

    // Parameter
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(item.param, MARGIN_X + colSrW + 3, currentY + 4.0);

    // Specification
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(70, 75, 85);
    const specLines: string[] = doc.splitTextToSize(item.spec, colSpecW - 5);
    if (specLines.length === 1) {
      doc.text(specLines[0], MARGIN_X + colSrW + colParamW + 3, currentY + 4.0);
    } else {
      doc.text(specLines[0], MARGIN_X + colSrW + colParamW + 3, currentY + 2.8);
      doc.text(specLines[1] + (specLines.length > 2 ? '...' : ''), MARGIN_X + colSrW + colParamW + 3, currentY + 5.2);
    }

    // Tech
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(23, 25, 28);
    doc.text(item.tech, MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 4.0, { align: 'center' });

    // Status
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    const st = String(item.status || 'OK').trim();
    if (st.toLowerCase().includes('ok') || st.toLowerCase().includes('pass')) {
      doc.setTextColor(16, 116, 55);
      doc.text('OK', RIGHT_X - colStatusW / 2, currentY + 4.0, { align: 'center' });
    } else {
      doc.setTextColor(220, 38, 38);
      doc.text(st, RIGHT_X - colStatusW / 2, currentY + 4.0, { align: 'center' });
    }

    currentY += rowH;
  });

  // Vertical dividers for Asthetical table
  doc.line(MARGIN_X + colSrW, asthStartY, MARGIN_X + colSrW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW, asthStartY, MARGIN_X + colSrW + colParamW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW + colSpecW, asthStartY, MARGIN_X + colSrW + colParamW + colSpecW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW + colSpecW + colTechW, asthStartY, MARGIN_X + colSrW + colParamW + colSpecW + colTechW, currentY);

  // -------------------------------------------------------------------------
  // SECTION 2: ADHESION TEST (ASTM 5B CROSS CUT WITH DEDICATED TAPE BOX)
  // Exact layout match to FPA Section 2 standard:
  // Col 1: Sr (14-23: 9mm)
  // Col 2: Parameter (23-80: 57mm)
  // Col 3: Status Result Box (80-120: 40mm)
  // Col 4: Physical 3M Tape Box (120-196: 76mm)
  // -------------------------------------------------------------------------
  currentY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('2. ADHESION TEST & PHYSICAL TAPE SPECIMEN (ASTM 5B)', MARGIN_X, currentY);

  currentY += 4.0;
  const adhRowH = 18.0;

  // Outer Box Frame
  doc.setFillColor(255, 255, 255);
  doc.rect(MARGIN_X, currentY, USABLE_W, adhRowH, 'FD');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, USABLE_W, adhRowH, 'S');

  // Adhesion Columns matching FPA layout:
  // Col 1: Sr (14 -> 23: 9mm)
  // Col 2: Parameter (23 -> 80: 57mm)
  // Col 3: Result Pass/Fail Box (80 -> 120: 40mm)
  // Col 4: Tape Impression Box (120 -> 196: 76mm)
  doc.line(23, currentY, 23, currentY + adhRowH);
  doc.line(80, currentY, 80, currentY + adhRowH);
  doc.line(120, currentY, 120, currentY + adhRowH);

  // Sr: 11
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('11', 18.5, currentY + adhRowH / 2 + 1.2, { align: 'center' });

  // Col 2: Cross Cut Tape Test
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('Cross Cut Tape Test (Physical)', 27, currentY + adhRowH / 2 + 1.2);

  // Col 3: Status Result Box (Pass / Fail or OK / NOT OK)
  const isCrossCutOk = String(release.crossCutTapeTest || 'OK').toUpperCase() === 'OK';
  const statusBoxW = 28;
  const statusBoxH = 11;
  const statusBoxX = 80 + (40 - statusBoxW) / 2; // 86
  const statusBoxY = currentY + (adhRowH - statusBoxH) / 2;

  doc.setDrawColor(isCrossCutOk ? 16 : 220, isCrossCutOk ? 116 : 38, isCrossCutOk ? 55 : 38);
  doc.setLineWidth(0.45);
  doc.setFillColor(isCrossCutOk ? 240 : 254, isCrossCutOk ? 253 : 242, isCrossCutOk ? 244 : 242);
  doc.roundedRect(statusBoxX, statusBoxY, statusBoxW, statusBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(isCrossCutOk ? 16 : 220, isCrossCutOk ? 116 : 38, isCrossCutOk ? 55 : 38);
  doc.text(isCrossCutOk ? 'OK (Pass)' : 'NOT OK', statusBoxX + statusBoxW / 2, statusBoxY + statusBoxH / 2 + 1.4, { align: 'center' });

  // Col 4: Physical Tape Impression Frame matching FPA
  const tapeBoxW = 66;
  const tapeBoxH = 12;
  const tapeBoxX = 120 + (76 - tapeBoxW) / 2; // 125
  const tapeBoxY = currentY + (adhRowH - tapeBoxH) / 2;

  doc.setDrawColor(90, 95, 105);
  doc.setLineWidth(0.45);
  doc.roundedRect(tapeBoxX, tapeBoxY, tapeBoxW, tapeBoxH, 1.5, 1.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(50, 55, 65);
  doc.text('Tape Impression Specimen', tapeBoxX + tapeBoxW / 2, tapeBoxY + tapeBoxH / 2 + 1.2, { align: 'center' });

  currentY += adhRowH;

  // -------------------------------------------------------------------------
  // SECTION 3: DELTA VALUES (Sr 12 to 15)
  // Clean parameter names with KaTeX/standard safe ΔE / Delta E
  // -------------------------------------------------------------------------
  currentY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('DELTA VALUES', MARGIN_X, currentY);

  currentY += 4.0;
  const deltaHeaderY = currentY;

  // Header
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, USABLE_W, thH, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, USABLE_W, thH, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text('Sr. No.', MARGIN_X + colSrW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Parameters', MARGIN_X + colSrW + 3, currentY + 3.5);
  doc.text('Master Value', MARGIN_X + colSrW + colParamW + 3, currentY + 3.5);
  doc.text('Measurement Tech', MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });
  doc.text('Observed Value', RIGHT_X - colStatusW / 2, currentY + 3.5, { align: 'center' });

  currentY += thH;

  const masterL = release.pdiMasterL !== undefined ? Number(release.pdiMasterL).toFixed(2) : (release.masterL !== undefined ? Number(release.masterL).toFixed(2) : '42.00');
  const masterA = release.pdiMasterA !== undefined ? Number(release.pdiMasterA).toFixed(2) : (release.masterA !== undefined ? Number(release.masterA).toFixed(2) : '54.00');
  const masterB = release.pdiMasterB !== undefined ? Number(release.pdiMasterB).toFixed(2) : (release.masterB !== undefined ? Number(release.masterB).toFixed(2) : '28.00');

  const pdiL = release.pdiL !== undefined ? Number(release.pdiL).toFixed(2) : (release.L !== undefined ? Number(release.L).toFixed(2) : '42.15');
  const pdiA = release.pdiA !== undefined ? Number(release.pdiA).toFixed(2) : (release.a !== undefined ? Number(release.a).toFixed(2) : '54.28');
  const pdiB = release.pdiB !== undefined ? Number(release.pdiB).toFixed(2) : (release.b !== undefined ? Number(release.b).toFixed(2) : '28.12');
  const pdiDeltaE = release.pdiDeltaE !== undefined ? Number(release.pdiDeltaE).toFixed(2) : (release.deltaE !== undefined ? Number(release.deltaE).toFixed(2) : '0.38');

  const deltaItems = [
    { sr: '12', param: 'L', master: masterL, tech: 'Spectrometer', observed: pdiL },
    { sr: '13', param: 'A', master: masterA, tech: 'Spectrometer', observed: pdiA },
    { sr: '14', param: 'B', master: masterB, tech: 'Spectrometer', observed: pdiB },
    { sr: '15', param: 'Delta E (ΔE Value)', master: '<= 0.70', tech: 'Spectrometer', observed: pdiDeltaE, isDeltaE: true }
  ];

  const deltaRowH = 5.0;

  deltaItems.forEach((di, idx) => {
    const isEven = idx % 2 === 0;
    doc.setFillColor(isEven ? 255 : 250, isEven ? 255 : 250, isEven ? 255 : 251);
    doc.rect(MARGIN_X, currentY, USABLE_W, deltaRowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, deltaRowH, 'S');

    // Sr
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(23, 25, 28);
    doc.text(di.sr, MARGIN_X + colSrW / 2, currentY + 3.5, { align: 'center' });

    // Param (Clean standard ASCII with clear delta wording)
    doc.text(di.param, MARGIN_X + colSrW + 3, currentY + 3.5);

    // Master
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(70, 75, 85);
    doc.text(di.master, MARGIN_X + colSrW + colParamW + 3, currentY + 3.5);

    // Tech
    doc.setTextColor(23, 25, 28);
    doc.text(di.tech, MARGIN_X + colSrW + colParamW + colSpecW + colTechW / 2, currentY + 3.5, { align: 'center' });

    // Observed
    doc.setFont('helvetica', 'bold');
    if (di.isDeltaE) {
      const valNum = Number(di.observed);
      if (valNum <= 0.70) {
        doc.setTextColor(16, 116, 55);
        doc.text(`${di.observed} (Pass)`, RIGHT_X - colStatusW / 2, currentY + 3.5, { align: 'center' });
      } else {
        doc.setTextColor(220, 38, 38);
        doc.text(`${di.observed} (Fail)`, RIGHT_X - colStatusW / 2, currentY + 3.5, { align: 'center' });
      }
    } else {
      doc.setTextColor(23, 25, 28);
      doc.text(di.observed, RIGHT_X - colStatusW / 2, currentY + 3.5, { align: 'center' });
    }

    currentY += deltaRowH;
  });

  // Vertical dividers for Delta table exactly matching Asthetical column widths
  doc.line(MARGIN_X + colSrW, deltaHeaderY, MARGIN_X + colSrW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW, deltaHeaderY, MARGIN_X + colSrW + colParamW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW + colSpecW, deltaHeaderY, MARGIN_X + colSrW + colParamW + colSpecW, currentY);
  doc.line(MARGIN_X + colSrW + colParamW + colSpecW + colTechW, deltaHeaderY, MARGIN_X + colSrW + colParamW + colSpecW + colTechW, currentY);

  // -------------------------------------------------------------------------
  // SECTION 4: SUMMARY ROWS
  // Exact column alignment matching the 4th column divider (154mm)
  // -------------------------------------------------------------------------
  const summaryLeftW = colSrW + colParamW + colSpecW + colTechW; // 154mm
  const summaryRightW = USABLE_W - summaryLeftW; // 28mm
  const sumRowH = 5.0;

  const summaryRows = [
    { label: 'No.of checked sample for PDI', val: `${release.pdiCheckedSample || release.sampledQty || 50} Pcs` },
    { label: 'Rejected Nos', val: `${release.pdiRejectedNos || release.rejectedQty || 0} Pcs` },
    { label: 'Defect Details', val: release.pdiDefectDetails || 'Nil' },
    { label: 'Lot acceptance By paint king', val: release.pdiLotAcceptance || release.lotAcceptance || release.pdiStatus || 'Accepted' }
  ];

  summaryRows.forEach(sr => {
    doc.setFillColor(255, 255, 255);
    doc.rect(MARGIN_X, currentY, USABLE_W, sumRowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, sumRowH, 'S');

    doc.line(MARGIN_X + summaryLeftW, currentY, MARGIN_X + summaryLeftW, currentY + sumRowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text(sr.label, MARGIN_X + 4, currentY + 3.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    if (sr.val.includes('Accepted') || sr.val.includes('Pass') || sr.val.includes('Clear')) {
      doc.setTextColor(16, 116, 55);
    } else if (sr.val.includes('Reject') || sr.val.includes('Fail')) {
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setTextColor(23, 25, 28);
    }
    doc.text(sr.val, MARGIN_X + summaryLeftW + summaryRightW / 2, currentY + 3.5, { align: 'center' });

    currentY += sumRowH;
  });

  currentY += 4.0;

  // -------------------------------------------------------------------------
  // SECTION 5: DUAL SIGN-OFF CONTAINER (Quality Engineer & Manager QA)
  // Exact match to PaintKing standard - Rounded 2.5mm container, light-grey tint
  // -------------------------------------------------------------------------
  const sigBoxHeight = 17.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(MARGIN_X, currentY, USABLE_W, sigBoxHeight, 2.5, 2.5, 'FD');

  const halfW = USABLE_W / 2;
  doc.line(MARGIN_X + halfW, currentY, MARGIN_X + halfW, currentY + sigBoxHeight);

  // Column 1: Prepared By : Quality Engineer -
  const sig1X = MARGIN_X + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('Prepared By : Quality Engineer -', sig1X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(release.pdiQualityEngineerSign, release.qualityEngineerSign || release.inspector), sig1X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('PDI QA Testing Inspector', sig1X, currentY + 14.5);

  // Column 2: Approved By : Manager QA -
  const sig2X = MARGIN_X + halfW + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('Approved By : Manager QA -', sig2X, currentY + 5.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text(resolveSignerName(release.pdiManagerQASign, release.managerQASign || release.plantHeadSign || release.inspector), sig2X, currentY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(119, 123, 134);
  doc.text('Head QA & Compliance Final Sign-off', sig2X, currentY + 14.5);

  const hasMultiModelPdiAnnexure = Boolean(release.oqcCheckedItems && release.oqcCheckedItems.length > 1);
  const footerTimestamp = release.generatedTimestamp || `${formatDateDDMMYYYY(release.date)}, 11:30 AM`;
  const pdiFooterText = 'PAINTKING • Pre Dispatch Inspection Report (Doc: PK-QA-PDI-001 • Rev.00) • ISO 9001:2015 & IATF 16949 Certified';
  drawStandardPdfFooter(
    doc,
    1,
    hasMultiModelPdiAnnexure ? 2 : 1,
    pdiFooterText,
    footerTimestamp,
    false
  );

  drawCheckedModelsBreakdownPage(
    doc,
    release,
    'ANNEXURE: DISPATCHED MODELS BREAKDOWN (PDI LOT)',
    pdiFooterText,
    footerTimestamp
  );

  doc.save(`PaintKing_PDI_Report_${pdiRepNo}.pdf`);
};

// =============================================================================
// PRODUCTION OFFERING & QUALITY HANDOVER SLIP (PK-PRD-OFF-01 / APPENDIX A.11)
// - Standard Top PaintKing Header
// - 3-Row Metadata Box with rounded corners (FD)
// - Mandatory Light-Grey #f2f2f3 Table Headers
// - 3-Stage Process Verification (Primer -> Basecoat -> Clearcoat)
// - 4-Tier Sign-off Chain: Floor Incharge, Supervisor, QA Inspector, Plant Head
// =============================================================================
export interface ProductionOfferingPdfPayload {
  jobCard?: Partial<JobCard>;
  release?: Partial<FinalQualityRelease>;
  offering?: Partial<ProductionOfferingReport>;
}

export const downloadStandardProductionOfferingPdf = (
  source: JobCard | FinalQualityRelease | ProductionOfferingReport | ProductionOfferingPdfPayload
): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const TABLE_BORDER_COLOR = [180, 185, 195] as const;
  const TABLE_LINE_WIDTH = 0.45;
  const MARGIN_X = 14;
  const USABLE_W = 182;
  const RIGHT_X = MARGIN_X + USABLE_W; // 196mm

  // Extract source data safely
  let jc: Partial<JobCard> | undefined;
  let rel: Partial<FinalQualityRelease> | undefined;
  let off: Partial<ProductionOfferingReport> | undefined;

  if ('jobCardNo' in source && !('releaseId' in source) && !('totalOfferedQty' in source)) {
    jc = source as JobCard;
  } else if ('releaseId' in source) {
    rel = source as FinalQualityRelease;
  } else if ('totalOfferedQty' in source && 'lineItems' in source) {
    off = source as ProductionOfferingReport;
  } else {
    const payload = source as ProductionOfferingPdfPayload;
    jc = payload.jobCard;
    rel = payload.release;
    off = payload.offering;
  }

  // 1. Top Standard PaintKing Header (Logo + Company Details)
  const startY = drawStandardPdfHeader(doc);

  // 2. Document Title & Control Strip (No box around title, exact PaintKing standard)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('DAILY PRODUCTION OFFERING & QA HANDOVER SLIP', 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(192, 151, 72); // Brand Gold
  doc.text('DOC NO: PK-PRD-OFF-01 • APPENDIX A.11 • REV.00', RIGHT_X, startY + 5, { align: 'right' });

  // 3. Section 1: Standard 3-Row Metadata Container (3mm rounded corners)
  const metaY = startY + 8;
  const metaBoxHeight = 44;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, metaBoxHeight, 3, 3, 'FD');

  const metaCol1X = 20;
  const metaCol2X = 80;
  const metaCol3X = 140;

  const drawMetaField = (
    label: string,
    value: string,
    x: number,
    labelY: number,
    valueY: number,
    maxWidth: number = 52
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, labelY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 60, 70);

    const cleanVal = (value || '-').trim();
    const allLines: string[] = doc.splitTextToSize(cleanVal, maxWidth);

    if (allLines.length <= 1) {
      doc.text(allLines[0] || '-', x, valueY);
    } else if (allLines.length === 2) {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1], x, valueY + 2.2);
    } else {
      doc.text(allLines[0], x, valueY - 1.2);
      doc.text(allLines[1] + '...', x, valueY + 2.2);
    }
  };

  const refNo = off?.id || (jc?.jobCardNo ? `PRD-OFF-${jc.jobCardNo}` : rel?.releaseId ? `PRD-OFF-${rel.releaseId}` : 'PRD-OFF-2026-089');
  const now = new Date();
  const dateStr = jc?.date || rel?.date || off?.date || now.toISOString().slice(0, 10);
  const timeStr = `${formatDateDDMMYYYY(dateStr)}, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const plantStr = `${jc?.plant || rel?.plant || off?.plant || 'Vasai'} Unit • Shift: ${jc?.shift || off?.shift || 'Day 12H'}`;
  
  const customerStr = jc?.customer || rel?.customer || (off?.lineItems && off.lineItems[0]?.customer) || 'Automotive OEM Client';
  const partCodeModel = `${jc?.partCode || rel?.partCode || (off?.lineItems && off.lineItems[0]?.partDescription) || 'Moulded Substrate'}`;
  const colorStr = jc?.color || rel?.color || (off?.lineItems && off.lineItems[0]?.color) || '2K PU Finish';
  
  const partDesc = jc?.partDescription || rel?.partDescription || (off?.lineItems && off.lineItems[0]?.partDescription) || 'Coated Plastic Component';
  const jcWoText = `JC: ${jc?.jobCardNo || off?.lineItems?.[0]?.jobCardNo || '-'} • WO: ${jc?.woNo || rel?.woNo || '-'}`;
  const statusText = rel?.oqcStatus === 'Accepted' ? 'OQC PASSED & CLEARED' : 'OFFERED TO QA (STAGE 3 FINISHED)';

  // Row 1: REPORT REF | OFFERING TIMESTAMP | PLANT & SHIFT
  drawMetaField('OFFERING SLIP REF NO.', refNo, metaCol1X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('OFFERING DATE & TIMESTAMP', timeStr, metaCol2X, metaY + 5.5, metaY + 11.0, 54);
  drawMetaField('MANUFACTURING PLANT & SHIFT', plantStr, metaCol3X, metaY + 5.5, metaY + 11.0, 48);

  // Row 2: CUSTOMER | PART CODE & MODEL | COATING & SHADE
  drawMetaField('CUSTOMER NAME', customerStr, metaCol1X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('PART CODE & SPECIFICATION', partCodeModel, metaCol2X, metaY + 18.5, metaY + 24.0, 54);
  drawMetaField('COATING & SHADE FINISH', colorStr, metaCol3X, metaY + 18.5, metaY + 24.0, 48);

  // Row 3: PART DESCRIPTION | JOB CARD / WO NO | QUALITY STATUS
  drawMetaField('PART DESCRIPTION', partDesc, metaCol1X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('JOB CARD & WORK ORDER NO.', jcWoText, metaCol2X, metaY + 31.5, metaY + 37.0, 54);
  drawMetaField('OFFERING / QA DISPOSITION', statusText, metaCol3X, metaY + 31.5, metaY + 37.0, 48);

  let currentY = metaY + metaBoxHeight + 6.5;

  // -------------------------------------------------------------------------
  // SECTION 2: QUANTITY BREAKDOWN & QA HANDOVER TABLE (Appendix A.11 Table)
  // -------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('1. PRODUCTION OFFERING & QUALITY QUANTITY RECONCILIATION', 14, currentY);

  currentY += 4.5;
  const colSrW = 10;
  const colJcW = 28;
  const colPartW = 46;
  const colColorW = 28;
  const colTargetW = 16;
  const colOfferedW = 18;
  const colPassedW = 18;
  const colRejectW = 18;
  // 10 + 28 + 46 + 28 + 16 + 18 + 18 + 18 = 182mm (Exact USABLE_W)
  const rowH = 6.0;

  // Table Column Header (Mandatory Light Grey #f2f2f3)
  doc.setFillColor(242, 242, 243);
  doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);

  let curX = MARGIN_X;
  doc.text('Sr.', curX + colSrW / 2, currentY + 3.8, { align: 'center' });
  curX += colSrW;
  doc.text('Job Card Ref', curX + 2, currentY + 3.8);
  curX += colJcW;
  doc.text('Part Description', curX + 2, currentY + 3.8);
  curX += colPartW;
  doc.text('Color / Finish', curX + 2, currentY + 3.8);
  curX += colColorW;
  doc.text('Target', curX + colTargetW / 2, currentY + 3.8, { align: 'center' });
  curX += colTargetW;
  doc.text('Offered OK', curX + colOfferedW / 2, currentY + 3.8, { align: 'center' });
  curX += colOfferedW;
  doc.text('QC Passed', curX + colPassedW / 2, currentY + 3.8, { align: 'center' });
  curX += colPassedW;
  doc.text('Scrap / Rej', curX + colRejectW / 2, currentY + 3.8, { align: 'center' });

  // Draw header vertical dividers
  let divX = MARGIN_X + colSrW;
  doc.line(divX, currentY, divX, currentY + rowH);
  divX += colJcW;
  doc.line(divX, currentY, divX, currentY + rowH);
  divX += colPartW;
  doc.line(divX, currentY, divX, currentY + rowH);
  divX += colColorW;
  doc.line(divX, currentY, divX, currentY + rowH);
  divX += colTargetW;
  doc.line(divX, currentY, divX, currentY + rowH);
  divX += colOfferedW;
  doc.line(divX, currentY, divX, currentY + rowH);
  divX += colPassedW;
  doc.line(divX, currentY, divX, currentY + rowH);

  currentY += rowH;

  // Data rows
  const targetQty = jc?.targetQty || 1000;
  const offeredGood = jc?.goodQty || rel?.offeredQty || off?.totalOfferedQty || targetQty;
  const qcPassed = rel?.passedQty || off?.totalPassedQty || offeredGood;
  const scrapRej = jc?.rejectQty || rel?.rejectedQty || off?.totalRejectionQty || 0;
  const reworkQty = jc?.reworkQty || off?.totalReworkQty || 0;

  const items = off?.lineItems && off.lineItems.length > 0 
    ? off.lineItems 
    : [{
        id: '1',
        jobCardNo: jc?.jobCardNo || 'JC-SAMPLE',
        customer: customerStr,
        partDescription: partDesc,
        color: colorStr,
        offeredQty: offeredGood,
        passedQty: qcPassed,
        rejectionQty: scrapRej,
        reworkQty: reworkQty,
        remarks: 'Stage 3 Coating complete, transferred to OQC.'
      }];

  items.forEach((item, idx) => {
    // Alternating white and soft tint
    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'F');
    }
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(MARGIN_X, currentY, USABLE_W, rowH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    doc.setTextColor(23, 25, 28);

    let rowX = MARGIN_X;
    doc.text(String(idx + 1), rowX + colSrW / 2, currentY + 3.8, { align: 'center' });
    rowX += colSrW;
    doc.setFont('helvetica', 'bold');
    doc.text(item.jobCardNo, rowX + 2, currentY + 3.8);
    rowX += colJcW;
    doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(item.partDescription, colPartW - 4)[0], rowX + 2, currentY + 3.8);
    rowX += colPartW;
    doc.text(doc.splitTextToSize(item.color, colColorW - 4)[0], rowX + 2, currentY + 3.8);
    rowX += colColorW;
    doc.text(String(targetQty), rowX + colTargetW / 2, currentY + 3.8, { align: 'center' });
    rowX += colTargetW;
    doc.setFont('helvetica', 'bold');
    doc.text(String(item.offeredQty), rowX + colOfferedW / 2, currentY + 3.8, { align: 'center' });
    rowX += colOfferedW;
    doc.setTextColor(16, 116, 55); // Emerald Green
    doc.text(String(item.passedQty), rowX + colPassedW / 2, currentY + 3.8, { align: 'center' });
    rowX += colPassedW;
    doc.setTextColor(scrapRej > 0 ? 180 : 100, scrapRej > 0 ? 30 : 100, scrapRej > 0 ? 30 : 100);
    doc.text(String(item.rejectionQty), rowX + colRejectW / 2, currentY + 3.8, { align: 'center' });

    // Inner lines
    let dX = MARGIN_X + colSrW;
    doc.line(dX, currentY, dX, currentY + rowH);
    dX += colJcW;
    doc.line(dX, currentY, dX, currentY + rowH);
    dX += colPartW;
    doc.line(dX, currentY, dX, currentY + rowH);
    dX += colColorW;
    doc.line(dX, currentY, dX, currentY + rowH);
    dX += colTargetW;
    doc.line(dX, currentY, dX, currentY + rowH);
    dX += colOfferedW;
    doc.line(dX, currentY, dX, currentY + rowH);
    dX += colPassedW;
    doc.line(dX, currentY, dX, currentY + rowH);

    currentY += rowH;
  });

  // Total Summary Bar (Mandatory Solid Summary Bar)
  const sumRowH = 6.5;
  doc.setFillColor(235, 238, 244);
  doc.rect(MARGIN_X, currentY, USABLE_W, sumRowH, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(MARGIN_X, currentY, USABLE_W, sumRowH, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('TOTAL QUANTITY ROLL-UP:', MARGIN_X + 4, currentY + 4.2);

  const sumOffered = items.reduce((acc, i) => acc + (i.offeredQty || 0), 0);
  const sumPassed = items.reduce((acc, i) => acc + (i.passedQty || 0), 0);
  const sumRej = items.reduce((acc, i) => acc + (i.rejectionQty || 0), 0);

  let sumX = MARGIN_X + colSrW + colJcW + colPartW + colColorW + colTargetW;
  doc.text(String(sumOffered), sumX + colOfferedW / 2, currentY + 4.2, { align: 'center' });
  sumX += colOfferedW;
  doc.setTextColor(16, 116, 55);
  doc.text(String(sumPassed), sumX + colPassedW / 2, currentY + 4.2, { align: 'center' });
  sumX += colPassedW;
  doc.setTextColor(sumRej > 0 ? 180 : 80, 30, 30);
  doc.text(String(sumRej), sumX + colRejectW / 2, currentY + 4.2, { align: 'center' });

  currentY += sumRowH + 6.0;

  // -------------------------------------------------------------------------
  // SECTION 3: 3-STAGE MANUFACTURING PROCESS VERIFICATION AUDIT
  // -------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('2. 3-STAGE FINISHING LINE CLEARANCE & DISPOSITION', 14, currentY);

  currentY += 4.5;
  const stageBoxH = 14.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, stageBoxH, 2.5, 2.5, 'FD');

  const stageColW = 182 / 3;
  // Stage 1
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('STAGE 1: SURFACE PREPARATION & PRIMER', 18, currentY + 4.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(16, 116, 55);
  const s1Ok = jc?.stageProcessFirst?.okQty || targetQty;
  doc.text(`Completed & Verified: ${s1Ok} Pcs`, 18, currentY + 9.5);

  // Stage 2
  doc.line(14 + stageColW, currentY, 14 + stageColW, currentY + stageBoxH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('STAGE 2: 2K PU BASECOAT SPRAY APPLICATION', 14 + stageColW + 4, currentY + 4.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(16, 116, 55);
  const s2Ok = jc?.stageProcessSecond?.okQty || offeredGood;
  doc.text(`Completed & Verified: ${s2Ok} Pcs`, 14 + stageColW + 4, currentY + 9.5);

  // Stage 3
  doc.line(14 + stageColW * 2, currentY, 14 + stageColW * 2, currentY + stageBoxH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('STAGE 3: CLEARCOAT TOPPING & OQC HANDOVER', 14 + stageColW * 2 + 4, currentY + 4.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(16, 116, 55);
  const s3Ok = jc?.stageProcessThird?.okQty || offeredGood;
  doc.text(`Offered to QA: ${s3Ok} Good Pcs`, 14 + stageColW * 2 + 4, currentY + 9.5);

  currentY += stageBoxH + 5.0;

  // Handover Note Box
  const noteBoxH = 11.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, currentY, 182, noteBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('FORMAL HANDOVER DISPOSITION NOTE (DOC: PK-PRD-OFF-01):', 18, currentY + 4.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('Production shift team hereby offers the above batch of finished components to QA / OQC for final technical inspection and release.', 18, currentY + 8.2);

  currentY += noteBoxH + 5.0;

  // -------------------------------------------------------------------------
  // SECTION 4: 4-TIER AUTHORIZATION & SIGN-OFF CHAIN (APPENDIX A.11)
  // -------------------------------------------------------------------------
  const signBoxH = 19.0;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, signBoxH, 2.5, 2.5, 'FD');

  const sigColW = 182 / 4; // 45.5mm each

  // Draw 3 internal vertical lines
  doc.line(14 + sigColW, currentY, 14 + sigColW, currentY + signBoxH);
  doc.line(14 + sigColW * 2, currentY, 14 + sigColW * 2, currentY + signBoxH);
  doc.line(14 + sigColW * 3, currentY, 14 + sigColW * 3, currentY + signBoxH);

  const drawTierSign = (tierLabel: string, name: string, designation: string, colIdx: number) => {
    const x = 14 + sigColW * colIdx + 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(119, 123, 134);
    doc.text(tierLabel, x, currentY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(23, 25, 28);
    doc.text(name, x, currentY + 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(119, 123, 134);
    doc.text(designation, x, currentY + 14.8);
  };

  const painterName = stripPainterBadge(resolveSignerName(jc?.assignedPainterName || off?.preparedBy));
  const supervisorName = resolveSignerName(off?.checkedBy);
  const qaName = resolveSignerName(rel?.inspector || off?.qaCheckedBy);
  const plantHeadName = resolveSignerName(off?.approvedBy || rel?.plantHeadSign);

  drawTierSign('TIER 1: FLOOR INCHARGE', painterName, 'Booth Operator / Painter', 0);
  drawTierSign('TIER 2: PROD. SUPERVISOR', supervisorName, 'Shift Line Supervisor', 1);
  drawTierSign('TIER 3: QA INSPECTOR', qaName, 'OQC Quality Engineer', 2);
  drawTierSign('TIER 4: PLANT HEAD', plantHeadName, 'Head Operations & Quality', 3);

  // ISO Certified Footer with creation timestamp
  drawStandardPdfFooter(
    doc,
    1,
    1,
    'PAINTKING • Production Offering & Quality Handover (Doc: PK-PRD-OFF-01 • Appendix A.11) • ISO 9001:2015 & IATF 16949 Certified',
    timeStr,
    false
  );

  doc.save(`PaintKing_Production_Offering_${refNo}.pdf`);
};

export interface BillingInfoSlipParams {
  slips: PackingSlipRecord[];
  plant: string;
  preparedBy?: string;
  pdiRefs?: string[];
  vehicleNo?: string;
  remarks?: string;
}

/**
 * Generates a compact Tally-ready Billing Information Slip PDF for Stores Dispatch -> Accounts.
 * Matches PaintKing's Tally Tax Invoice inputs: Party, Order/JC Ref, No. & Kind of Pkgs, SAC 9989,
 * model/design-wise Qty breakdown in NO, and Total Dispatched Qty.
 */
export const downloadStandardBillingInfoSlipPdf = (params: BillingInfoSlipParams): void => {
  const { slips, plant, preparedBy, pdiRefs, vehicleNo, remarks } = params;
  if (!slips || slips.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const primary = slips[0];
  const uniqueParties = Array.from(new Set(slips.map(s => s.customer).filter(Boolean)));
  const partyDisplay = uniqueParties.join(', ') || '-';
  const uniqueOrders = Array.from(
    new Set(slips.map(s => s.woNo || s.jobCardNo).filter(Boolean))
  );
  const orderDisplay = uniqueOrders.join(', ') || '-';
  const uniqueSlips = Array.from(new Set(slips.map(s => s.slipNo).filter(Boolean)));
  const totalBoxes = slips.reduce((sum, s) => sum + (s.totalBoxes || 1), 0);

  const resolveSlipBillingQty = (s: PackingSlipRecord) => {
    const disp = s.dispatchedQty || 0;
    return disp > 0 ? disp : (s.packedOkQty ?? s.packedQty ?? 0);
  };
  const totalDispatchedQty = slips.reduce((sum, s) => sum + resolveSlipBillingQty(s), 0);

  const now = new Date();
  const dateDisplay = formatDateDDMMYYYY(now.toISOString().split('T')[0]);
  const timeStr = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  const docRefNo = `PK-BIS-${now.getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

  let startY = drawStandardPdfHeader(doc);

  // Document Title Bar
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 25, 28);
  doc.text('BILLING INFORMATION SLIP (FOR TALLY INVOICE)', 14, startY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(192, 151, 72);
  doc.text(`STORES ADVICE • ${docRefNo}`, 196, startY + 5, { align: 'right' });

  // Section 1: Tally Entry Header Metadata Grid (3 Rows)
  const metaY = startY + 8;
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, metaY, 182, 42, 3, 3, 'FD');

  const drawField = (label: string, val: string, x: number, yLabel: number, maxW = 54) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);
    doc.text(label, x, yLabel);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(80, 85, 95);
    const wrapped: string[] = doc.splitTextToSize((val || '-').trim(), maxW);
    doc.text(wrapped.slice(0, 2), x, yLabel + 4.0);
  };

  drawField('BUYER / PARTY (BILL TO):', partyDisplay, 19, metaY + 6.5, 56);
  drawField('ORDER / WORK ORDER / JC NO:', orderDisplay, 79, metaY + 6.5, 55);
  drawField('DISPATCH DATE & TIME:', `${dateDisplay} • ${timeStr}`, 139, metaY + 6.5, 52);

  drawField('PLANT / DISPATCH UNIT:', `${plant || primary.plant || 'Haridwar'} Unit`, 19, metaY + 19.5, 56);
  drawField('NO. & KIND OF PKGS:', `${totalBoxes} Box(es) (Packed Cartons)`, 79, metaY + 19.5, 55);
  drawField('SUGGESTED HSN / SAC:', '9989 (Spray Painting Job-Work)', 139, metaY + 19.5, 52);

  drawField('PACKING SLIP REF(S):', uniqueSlips.join(', '), 19, metaY + 32.5, 56);
  drawField('PDI / VEHICLE REF:', `${pdiRefs && pdiRefs.length > 0 ? pdiRefs.join(', ') : 'PDI Cleared'}${vehicleNo ? ` • ${vehicleNo}` : ''}`, 79, metaY + 32.5, 55);
  drawField('PREPARED BY (STORES):', preparedBy || 'Stores Incharge', 139, metaY + 32.5, 52);

  // Section 2: Dispatched Model / Colour-wise Table
  let currentY = metaY + 48;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text('DISPATCHED MODEL & QUANTITY BREAKDOWN (TALLY BILLING SUMMARY)', 14, currentY);

  currentY += 3.5;
  const colX = [14, 26, 118, 166, 196];
  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(242, 242, 243);
    doc.rect(14, yPos, 182, 7.5, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, yPos, 196, yPos);
    doc.line(14, yPos + 7.5, 196, yPos + 7.5);
    colX.forEach(x => doc.line(x, yPos, x, yPos + 7.5));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(23, 25, 28);
    doc.text('SR', 20, yPos + 5, { align: 'center' });
    doc.text('MODEL / DESIGN DESCRIPTION & COLOUR', 29, yPos + 5);
    doc.text('NO. OF PKGS / BOX SERIALS', 142, yPos + 5, { align: 'center' });
    doc.text('QTY (NO)', 181, yPos + 5, { align: 'center' });
  };

  drawTableHeader(currentY);
  currentY += 7.5;

  slips.forEach((slip, idx) => {
    const qty = resolveSlipBillingQty(slip);
    const modelLabel = `${slip.partDescription || slip.model || slip.partCode}${slip.color ? ` (${slip.color})` : ''}`;
    const boxLabel = `${slip.totalBoxes || 1} Box • ${slip.boxNo || '-'}`;
    const modelLines: string[] = doc.splitTextToSize(modelLabel, 88);
    const boxLines: string[] = doc.splitTextToSize(boxLabel, 44);
    const rowH = Math.max(8, Math.max(modelLines.length, boxLines.length) * 3.8 + 4);

    if (currentY + rowH > 250) {
      drawStandardPdfFooter(doc, 1, 2, 'PAINTKING • Stores Dispatch Billing Information Slip for Tally Invoicing');
      doc.addPage();
      startY = drawStandardPdfHeader(doc);
      currentY = startY + 6;
      drawTableHeader(currentY);
      currentY += 7.5;
    }

    if (idx % 2 === 0) {
      doc.setFillColor(255, 255, 255);
    } else {
      doc.setFillColor(250, 250, 251);
    }
    doc.rect(14, currentY, 182, rowH, 'F');
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.line(14, currentY + rowH, 196, currentY + rowH);
    colX.forEach(x => doc.line(x, currentY, x, currentY + rowH));

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(23, 25, 28);
    doc.text(String(idx + 1), 20, currentY + 5, { align: 'center' });
    doc.text(modelLines, 29, currentY + 4.8);
    doc.setTextColor(90, 95, 105);
    doc.text(boxLines, 142, currentY + 4.8, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(23, 25, 28);
    doc.text(`${qty.toLocaleString('en-IN')} NO`, 181, currentY + 5, { align: 'center' });

    currentY += rowH;
  });

  // Total Row (Light Grey standard per AGENTS.md)
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 8, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.line(14, currentY + 8, 196, currentY + 8);
  colX.forEach(x => doc.line(x, currentY, x, currentY + 8));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('TOTAL FOR TALLY INVOICE:', 29, currentY + 5.3);
  doc.text(`${totalBoxes} Box(es)`, 142, currentY + 5.3, { align: 'center' });
  doc.text(`${totalDispatchedQty.toLocaleString('en-IN')} NO`, 181, currentY + 5.3, { align: 'center' });

  currentY += 13;

  // Section 3: Tally Description Summary & Sign-Off
  const narrationParts = slips.map(
    s => `${s.partDescription || s.model || s.partCode}${s.color ? ` (${s.color})` : ''} - ${resolveSlipBillingQty(s)} Nos`
  );
  const narrationText =
    `Terms: Job work charges for Spray Painting on Plastic parts supplied by customer. | Order/JC: ${orderDisplay} | ` +
    narrationParts.join(', ') +
    (remarks ? ` | Note: ${remarks}` : '');
  const narrationLines: string[] = doc.splitTextToSize(narrationText, 172);
  const noteBoxH = Math.max(18, narrationLines.length * 3.8 + 10);

  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 247, 237);
  doc.roundedRect(14, currentY, 182, noteBoxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(138, 101, 33);
  doc.text('TALLY DESCRIPTION / NARRATION FOR ACCOUNTS TEAM (SAC 9989):', 19, currentY + 5.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(23, 25, 28);
  doc.text(narrationLines, 19, currentY + 9.8);

  currentY += noteBoxH + 5;

  // Sign-off Row
  doc.setDrawColor(220, 222, 228);
  doc.setFillColor(250, 250, 251);
  doc.roundedRect(14, currentY, 182, 18, 2.5, 2.5, 'FD');
  doc.line(105, currentY, 105, currentY + 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('STORES DISPATCH HANDOVER:', 19, currentY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(23, 25, 28);
  doc.text(`${preparedBy || 'Stores Incharge'} (${dateDisplay})`, 19, currentY + 12.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(119, 123, 134);
  doc.text('ACCOUNTS TALLY ENTRY REFERENCE:', 110, currentY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(119, 123, 134);
  doc.text('Tally Invoice No: ___________________  Date: ___________', 110, currentY + 12.5);

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    drawStandardPdfFooter(
      doc,
      p,
      pageCount,
      'PAINTKING • Stores Dispatch Billing Information Slip (Tally e-Invoice Reference)'
    );
  }

  const safeCustomer = (uniqueParties[0] || 'Party').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24);
  doc.save(`PaintKing_Billing_Info_Slip_${safeCustomer}_${docRefNo}.pdf`);
};

/**
 * Official PaintKing HR Leave Application & 3-Tier Sanction Slip (PK-HR-LV-01)
 */
export const downloadStandardHRLeavePdf = (leave: HRLeaveRecord): void => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = drawStandardPdfHeader(doc, {
    docTitle: 'LEAVE APPLICATION',
    docNumber: leave.id,
    date: leave.employeeSignatureDate,
  });

  // Document Title Strip (Light grey header per universal standard)
  doc.setFillColor(242, 242, 243);
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(14, y, 182, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 25, 28);
  doc.text(`LEAVE APPLICATION & SANCTION RECORD (${leave.docNo || 'PK-HR-LV-01'})`, 18, y + 6);
  doc.setFontSize(8);
  doc.setTextColor(138, 101, 33);
  doc.text(`STATUS: ${leave.finalStatus.toUpperCase()}`, 192, y + 6, { align: 'right' });
  y += 13;

  // Details Table
  const rows: Array<[string, string]> = [
    ['Application Ref / Date', `${leave.id}   •   Applied on ${formatDateDDMMYYYY(leave.employeeSignatureDate)}`],
    ['Employee Name & ID', `${leave.employeeName} (${leave.employeeId})`],
    ["Father's Name", leave.fatherName || '-'],
    ['Department & Designation', `${leave.department}  •  ${leave.designation}`],
    ['Leave Duration', `${formatDateDDMMYYYY(leave.leaveFromDate)}  to  ${formatDateDDMMYYYY(leave.leaveToDate)}  (${leave.totalDays} Days)`],
    ['Reason for Leave', leave.reasonForLeave || '-'],
    ['Current Address', leave.currentAddress || '-'],
    ['Permanent Address', leave.permanentAddress || '-'],
  ];

  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);

  rows.forEach(([label, val], idx) => {
    const valLines = doc.splitTextToSize(val, 122) as string[];
    const rowH = Math.max(8, valLines.length * 4.5 + 3.5);
    doc.setFillColor(idx % 2 === 1 ? 250 : 255, idx % 2 === 1 ? 250 : 255, idx % 2 === 1 ? 251 : 255);
    doc.rect(14, y, 182, rowH, 'FD');
    doc.line(66, y, 66, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 105, 115);
    doc.text(label, 17, y + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(23, 25, 28);
    doc.text(valLines, 69, y + 5.2);
    y += rowH;
  });

  y += 8;

  // 3-Tier Sanction Chain Table
  doc.setFillColor(242, 242, 243);
  doc.rect(14, y, 182, 7.5, 'FD');
  doc.line(74.6, y, 74.6, y + 7.5);
  doc.line(135.3, y, 135.3, y + 7.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('1. DEPT INCHARGE', 44.3, y + 5, { align: 'center' });
  doc.text('2. HR ADMINISTRATION', 105, y + 5, { align: 'center' });
  doc.text('3. MD / PLANT HEAD SANCTION', 165.6, y + 5, { align: 'center' });
  y += 7.5;

  doc.setFillColor(255, 255, 255);
  doc.rect(14, y, 182, 24, 'FD');
  doc.line(74.6, y, 74.6, y + 24);
  doc.line(135.3, y, 135.3, y + 24);

  const stages = [
    {
      x: 44.3,
      name: leave.deptInchargeName || 'Pending',
      status: leave.deptInchargeStatus,
      date: leave.deptInchargeSignDate || '',
    },
    {
      x: 105,
      name: leave.hrName || 'Pending',
      status: leave.hrStatus,
      date: leave.hrSignDate || '',
    },
    {
      x: 165.6,
      name: leave.mdName || 'Pending',
      status: leave.mdStatus,
      date: leave.mdSignDate || '',
    },
  ];

  stages.forEach(st => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(23, 25, 28);
    doc.text(st.name, st.x, y + 8, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(138, 101, 33);
    doc.text(st.status.toUpperCase(), st.x, y + 14.5, { align: 'center' });

    if (st.date) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(119, 123, 134);
      doc.text(st.date.slice(0, 22), st.x, y + 20, { align: 'center' });
    }
  });

  drawStandardPdfFooter(doc, 1, 1, 'PAINTKING • HR Administration Leave Sanction Form (PK-HR-LV-01)');
  doc.save(`PaintKing_Leave_${leave.id}_${leave.employeeName.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`);
};

