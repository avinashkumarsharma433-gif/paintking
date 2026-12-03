import React from 'react';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';

export interface QCBusinessHeroField {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  tone?: 'gold' | 'default';
}

export interface QCBusinessDetailField {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  gold?: boolean;
}

interface QCBusinessDetailsCardProps {
  heroFields: QCBusinessHeroField[];
  detailFields: QCBusinessDetailField[];
}

export interface ProductionQcBusinessInput {
  date?: string;
  woNo?: string;
  painter?: string;
  booth?: string;
  customer?: string;
  partCode?: string;
  partDescription?: string;
  family?: string;
  paintDescription?: string;
  color?: string;
  paintBatch?: string;
  thinnerBatch?: string;
}

export const buildProductionQcBusinessProps = (
  data: ProductionQcBusinessInput
): QCBusinessDetailsCardProps => {
  const cleanColor =
    data.color && !/multi-colour|painter-wise/i.test(data.color) ? data.color : '';
  const cleanPaintDesc =
    data.paintDescription && !/multi-colour|painter-wise/i.test(data.paintDescription)
      ? data.paintDescription
      : '';

  return {
    heroFields: [
      { label: 'Date', value: data.date ? formatDateDDMMYYYY(data.date) : 'N/A', mono: true, tone: 'gold' },
      { label: 'Work Order No', value: data.woNo, mono: true, tone: 'default' },
      { label: 'Painter Name', value: data.painter, mono: false, tone: 'default' },
      { label: 'Painting Booth', value: data.booth, mono: false, tone: 'gold' }
    ],
    detailFields: [
      { label: 'Customer', value: data.customer },
      { label: 'Part Code', value: data.partCode, mono: true },
      { label: 'Part Description', value: data.partDescription },
      { label: 'Family', value: data.family },
      { label: 'Paint Description', value: cleanPaintDesc },
      { label: 'Colour / Finish', value: cleanColor, gold: Boolean(cleanColor) },
      { label: 'Paint Batch No', value: data.paintBatch, mono: true, gold: Boolean(data.paintBatch) },
      { label: 'Thinner Batch No', value: data.thinnerBatch, mono: true, gold: Boolean(data.thinnerBatch) }
    ]
  };
};

const formatCellVal = (val?: string | number | null): string => {
  if (val === undefined || val === null) return 'N/A';
  const str = String(val).trim();
  return str || 'N/A';
};

/**
 * Canonical PaintKing 2-Zone Business & Chemical Traceability Details Card
 * Shared across IQC, FPA, IPQC, OQC, and PDI quality forms.
 */
export const QCBusinessDetailsCard: React.FC<QCBusinessDetailsCardProps> = ({
  heroFields,
  detailFields
}) => (
  <div className="space-y-2.5 shrink-0">
    {/* Zone 1: Prefilled Champagne Hero Strip */}
    <div className="rounded-[18px] bg-[#faf7ed] border border-[#f4e5be] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2.5">
      {heroFields.map((slot, idx) => {
        const display = formatCellVal(slot.value);
        return (
          <div
            key={slot.label}
            className={`min-w-0 space-y-0.5 ${idx > 0 ? 'sm:border-l sm:border-[#f4e5be] sm:pl-4' : ''}`}
          >
            <span className="text-[10px] font-semibold text-[#8a6521] uppercase tracking-wider block truncate">
              {slot.label}
            </span>
            <div
              className={`text-xs sm:text-sm font-semibold break-words ${slot.mono ? 'font-mono font-bold' : ''} ${
                display === 'N/A' ? 'text-[#777b86]' : slot.tone === 'gold' ? 'text-[#8a6521]' : 'text-[#17191c]'
              }`}
            >
              {display}
            </div>
          </div>
        );
      })}
    </div>

    {/* Zone 2: Prefilled Job, Coating & Chemical Traceability Grid */}
    <div className="rounded-[18px] border border-[#ececec] bg-[#fafafb] px-4 py-3.5 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3">
      {detailFields.map(field => {
        const display = formatCellVal(field.value);
        return (
          <div key={field.label} className="space-y-0.5 min-w-0">
            <span className="text-[10px] font-semibold text-[#777b86] uppercase tracking-wider block truncate">
              {field.label}
            </span>
            <div
              className={`text-xs font-semibold break-words ${field.mono ? 'font-mono font-bold' : ''} ${
                display === 'N/A' ? 'text-[#777b86]' : field.gold ? 'text-[#8a6521]' : 'text-[#17191c]'
              }`}
            >
              {display}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
