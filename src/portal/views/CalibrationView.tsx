import React, { useMemo, useState } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { CalibrationRecord } from '../types/portalTypes';
import { matchesPlant } from '../utils/portalAuth';
import {
  Wrench,
  CheckCircle2,
  Eye,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from '../components/ListFilterBar';
import { RecordDetailsModal } from '../components/RecordDetailsModal';
import { UnreadRecordDot, useSeenRecords } from '../components/UnreadRecordDot';
import { PaintkingDatePicker } from '../components/PaintkingDatePicker';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';

export const CalibrationView: React.FC = () => {
  const { calibrationList, updateCalibration, activePlant, currentUser, openSuperAdminDeleteConfirm } = usePortalStore();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusTab, setStatusTab] = useState<'ALL' | 'VALID' | 'DUE_SOON' | 'OVERDUE'>('ALL');
  const [filters, setFilters] = useState<ListFilterState>({ ...DEFAULT_LIST_FILTERS });
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [selectedGaugeForView, setSelectedGaugeForView] = useState<CalibrationRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<CalibrationRecord | null>(null);
  const [certForm, setCertForm] = useState({
    certificateNo: '',
    calibrationAgency: '',
    lastCalibrationDate: '',
    nextCalibrationDue: ''
  });

  const { isUnread: isCalUnread, markSeen: markCalSeen } = useSeenRecords('calibration', currentUser);

  const plantCalibrations = useMemo(
    () => calibrationList.filter(c => matchesPlant(c.plant || 'Haridwar', activePlant)),
    [calibrationList, activePlant]
  );

  const validCount = plantCalibrations.filter(c => c.status === 'Calibrated (Valid)').length;
  const dueSoonCount = plantCalibrations.filter(c => c.status === 'Due Soon').length;
  const overdueCount = plantCalibrations.filter(c => c.status === 'Overdue (Locked)').length;

  const agencyOptions = useMemo(
    () => Array.from(new Set(plantCalibrations.map(c => c.calibrationAgency).filter(Boolean))).sort(),
    [plantCalibrations]
  );

  const matchesGauge = (c: CalibrationRecord, f: ListFilterState, tab: typeof statusTab, rawQ: string) => {
    if (tab === 'VALID' && c.status !== 'Calibrated (Valid)') return false;
    if (tab === 'DUE_SOON' && c.status !== 'Due Soon') return false;
    if (tab === 'OVERDUE' && c.status !== 'Overdue (Locked)') return false;
    if (f.party !== 'ALL' && c.calibrationAgency !== f.party) return false;
    if (!matchesDateRange(c.nextCalibrationDue, f.fromDate, f.toDate)) return false;
    if (f.status !== 'ALL' && c.status !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      c.equipmentName.toLowerCase().includes(q) ||
      c.equipmentCode.toLowerCase().includes(q) ||
      c.makeModel.toLowerCase().includes(q) ||
      c.certificateNo.toLowerCase().includes(q) ||
      c.calibrationAgency.toLowerCase().includes(q)
    );
  };

  const filtered = useMemo(
    () => plantCalibrations.filter(c => matchesGauge(c, filters, statusTab, searchQuery)),
    [plantCalibrations, filters, statusTab, searchQuery]
  );

  const activeFilterCount = countActiveFilters(filters);

  const clearAll = () => {
    setSearchQuery('');
    setStatusTab('ALL');
    setFilters({ ...DEFAULT_LIST_FILTERS });
  };

  const openRenewModal = (inst: CalibrationRecord) => {
    setEditingRecord(inst);
    setCertForm({
      certificateNo: inst.certificateNo || '',
      calibrationAgency: inst.calibrationAgency || '',
      lastCalibrationDate: inst.lastCalibrationDate || '',
      nextCalibrationDue: inst.nextCalibrationDue || ''
    });
  };

  const statusTone = (status: CalibrationRecord['status']) => {
    if (status === 'Overdue (Locked)') return { label: 'Overdue', tone: 'rose' as const, pill: 'bg-rose-50 text-rose-800 border-rose-200', text: 'text-rose-700' };
    if (status === 'Due Soon') return { label: 'Due Soon', tone: 'amber' as const, pill: 'bg-amber-50 text-amber-800 border-amber-200', text: 'text-amber-800' };
    return { label: 'Valid', tone: 'gold' as const, pill: 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]', text: 'text-[#8a6521]' };
  };

  const statusOptions = [
    { value: 'Calibrated (Valid)', label: 'Calibrated (Valid)' },
    { value: 'Due Soon', label: 'Due Soon' },
    { value: 'Overdue (Locked)', label: 'Overdue (Locked)' }
  ];

  return (
    <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
      {/* Unified Toolbar */}
      <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex items-center justify-between gap-2.5">
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <span className="text-base sm:text-[18px] font-serif font-normal text-[#17191c] tracking-tight">
            {filtered.length === plantCalibrations.length
              ? `${plantCalibrations.length} Calibration Gauge${plantCalibrations.length === 1 ? '' : 's'}`
              : `${filtered.length} of ${plantCalibrations.length} Gauges`}
          </span>
        </div>

        <div className="w-full md:w-auto md:flex-1 flex items-center md:justify-end gap-1.5 sm:gap-2 min-w-0">
          <div className="relative flex-1 min-w-0 md:max-w-[280px]">
            <div className="absolute inset-y-0 left-0 pl-2.5 sm:pl-3 flex items-center pointer-events-none">
              <Search className="w-3.5 h-3.5 text-[#777b86]" />
            </div>
            <input
              type="text"
              placeholder="Search gauge, instrument, cert..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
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
        filters={filters}
        onChange={setFilters}
        onOpenFilter={() => setIsFilterOpen(true)}
        statusOptions={statusOptions}
      />

      <ListFilterModal
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filters={filters}
        onApply={setFilters}
        title="Filter NABL Calibration Gauges"
        partyOptions={agencyOptions}
        partyLabel="NABL Calibration Agency"
        dateLabel="Next Due Date Range"
        statusLabel="Gauge Status"
        statusOptions={statusOptions}
        getMatchCount={(draft) => plantCalibrations.filter(c => matchesGauge(c, draft, statusTab, searchQuery)).length}
      />

      {/* Inner Status Segmented Bar */}
      <div className="px-3 sm:px-4 pt-3 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="inline-flex items-center p-1 rounded-full bg-[#f2f2f3] border border-[#ececec] gap-1 shrink-0">
          {([
            { id: 'ALL', label: `All (${plantCalibrations.length})` },
            { id: 'VALID', label: `Valid (${validCount})` },
            { id: 'DUE_SOON', label: `Due Soon (${dueSoonCount})` },
            { id: 'OVERDUE', label: `Overdue (${overdueCount})` }
          ] as const).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`h-7 px-3 rounded-full text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                statusTab === tab.id
                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                  : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="p-3 sm:p-4">
        {filtered.length === 0 ? (
          <div className="p-8 text-center space-y-2 bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec]">
            <Wrench className="w-8 h-8 text-[#979799] mx-auto" />
            <h4 className="font-serif text-base text-[#17191c]">No Calibration Gauges Found</h4>
            <p className="text-xs text-[#777b86]">No gauges match the current filter or search criteria.</p>
            {(searchQuery.trim() || activeFilterCount > 0 || statusTab !== 'ALL') && (
              <button
                type="button"
                onClick={clearAll}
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
                    <th className="py-2.5 px-3 w-[18%]">GAUGE CODE</th>
                    <th className="py-2.5 px-2.5 w-[14%]">NEXT DUE</th>
                    <th className="py-2.5 px-3 w-[31%]">INSTRUMENT NAME</th>
                    <th className="py-2.5 px-2.5 w-[16%]">STATUS</th>
                    <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                  {filtered.map((inst) => {
                    const st = statusTone(inst.status);
                    const isUnread = Boolean(inst.id) && isCalUnread(`CAL:${inst.id}`);
                    return (
                      <tr key={inst.id} className="hover:bg-[#fafafb] transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UnreadRecordDot show={isUnread} title="Calibration gauge record" />
                            <span className="truncate">{inst.equipmentCode}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 font-mono text-[11px] lg:text-xs text-[#777b86] whitespace-nowrap">
                          {inst.nextCalibrationDue ? formatDateDDMMYYYY(inst.nextCalibrationDue) : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate" title={`${inst.equipmentName} (${inst.makeModel})`}>
                          {inst.equipmentName}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${st.pill}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              markCalSeen(`CAL:${inst.id}`);
                              setSelectedGaugeForView(inst);
                            }}
                            className="px-2.5 lg:px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[11px] font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                            <span>View Details</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE & TABLET VIEW (<1024px): Balanced Cards (1-Col Mobile / 2-Col Tablet) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
              {filtered.map((inst) => {
                const st = statusTone(inst.status);
                const isUnread = Boolean(inst.id) && isCalUnread(`CAL:${inst.id}`);
                return (
                  <div key={inst.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                    {/* Row 1: Gauge Code + Next Due */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <UnreadRecordDot show={isUnread} title="Calibration gauge record" />
                        <span className="font-mono font-bold text-xs text-[#c09748] truncate">{inst.equipmentCode}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#777b86] shrink-0">
                        Due: {inst.nextCalibrationDue ? formatDateDDMMYYYY(inst.nextCalibrationDue) : '-'}
                      </span>
                    </div>

                    {/* Row 2: Instrument Name + Make/Model */}
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{inst.equipmentName}</div>
                      <span className="font-mono text-[11px] text-[#777b86] shrink-0 truncate max-w-[40%]">{inst.makeModel}</span>
                    </div>

                    {/* Row 3: NABL Agency + Certificate No */}
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                      <span className="text-[#777b86] truncate">{inst.calibrationAgency}</span>
                      <span className="font-mono font-semibold text-[#8a6521] shrink-0">{inst.certificateNo}</span>
                    </div>

                    {/* Row 4: Status + View Details */}
                    <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                      <span className={`font-mono font-bold text-[11px] ${st.text}`}>
                        {inst.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          markCalSeen(`CAL:${inst.id}`);
                          setSelectedGaugeForView(inst);
                        }}
                        className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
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

      {/* Gauge Details Modal */}
      {selectedGaugeForView && (() => {
        const inst = calibrationList.find(c => c.id === selectedGaugeForView.id) || selectedGaugeForView;
        const st = statusTone(inst.status);
        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedGaugeForView(null)}
            title="Calibration Gauge Specification"
            refNo={inst.equipmentCode}
            statusBadge={{ label: inst.status, tone: st.tone }}
            badges={[
              { label: 'PK-MTN-CAL-01', tone: 'neutral' },
              { label: `${inst.plant || activePlant} Unit`, tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Instrument Name', value: inst.equipmentName },
              { label: 'Certificate No.', value: inst.certificateNo, mono: true, tone: 'gold' },
              { label: 'Last Calibrated', value: inst.lastCalibrationDate ? formatDateDDMMYYYY(inst.lastCalibrationDate) : '-', mono: true },
              { label: 'Next Due Date', value: inst.nextCalibrationDue ? formatDateDDMMYYYY(inst.nextCalibrationDue) : '-', mono: true, tone: st.tone }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Make & Model', value: inst.makeModel },
              { label: 'Serial No.', value: inst.serialNo, mono: true },
              { label: 'Range & Accuracy', value: inst.rangeAccuracy },
              { label: 'NABL Agency', value: inst.calibrationAgency }
            ]}
            actions={[
              {
                label: 'Renew Certificate',
                icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedGaugeForView(null);
                  openRenewModal(inst);
                }
              },
              ...(currentUser.role === 'SUPER_ADMIN'
                ? [
                    {
                      label: 'Delete Instrument',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger' as const,
                      onClick: () =>
                        openSuperAdminDeleteConfirm({
                          entityType: 'CALIBRATION',
                          key: inst.id,
                          entityLabel: 'Calibration Instrument',
                          title: `Delete Calibration Record ${inst.equipmentCode}`,
                          cascadeItems: ['Calibration Register Record Only'],
                          onAfterDelete: () => setSelectedGaugeForView(null)
                        })
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {/* MODAL: Update Calibration Record */}
      <AnimatePresence>
        {editingRecord && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[24px] max-w-md w-full p-5 sm:p-6 space-y-4 border border-[#ececec] shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#ececec]">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-mono uppercase tracking-widest font-bold">
                    NABL CALIBRATION UPDATE
                  </span>
                  <h3 className="text-base sm:text-lg font-serif font-normal text-[#17191c] mt-0.5">
                    Renew Gauge Certificate
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="w-8 h-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] flex items-center justify-center cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-[#777b86] block mb-1">Instrument Under Calibration:</label>
                  <input
                    readOnly
                    value={`${editingRecord.equipmentCode} • ${editingRecord.equipmentName}`}
                    className="w-full p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] text-[#17191c] font-semibold cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#777b86] block mb-1">New NABL Certificate Number:</label>
                  <input
                    value={certForm.certificateNo}
                    onChange={e => setCertForm(p => ({ ...p, certificateNo: e.target.value }))}
                    className="w-full p-2.5 rounded-[14px] border border-[#dcdfe4] font-mono text-[#17191c] focus:outline-none focus:border-[#c09748]"
                    placeholder="e.g. NABL-CAL-2026-904"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#777b86] block mb-1">Accredited Calibration Agency:</label>
                  <input
                    value={certForm.calibrationAgency}
                    onChange={e => setCertForm(p => ({ ...p, calibrationAgency: e.target.value }))}
                    className="w-full p-2.5 rounded-[14px] border border-[#dcdfe4] text-[#17191c] focus:outline-none focus:border-[#c09748]"
                    placeholder="e.g. Accurate NABL Calibration Lab"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[#777b86] block mb-1">Calibrated Date:</label>
                    <PaintkingDatePicker
                      value={certForm.lastCalibrationDate}
                      onChange={val => setCertForm(p => ({ ...p, lastCalibrationDate: val }))}
                      placeholder="DD-MM-YYYY"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-[#777b86] block mb-1">Next Recertification Due:</label>
                    <PaintkingDatePicker
                      value={certForm.nextCalibrationDue}
                      onChange={val => setCertForm(p => ({ ...p, nextCalibrationDue: val }))}
                      placeholder="DD-MM-YYYY"
                    />
                  </div>
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-[#ececec]">
                  <button
                    type="button"
                    onClick={() => setEditingRecord(null)}
                    className="px-4 py-2 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer transition shadow-2xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateCalibration(editingRecord.id, {
                        certificateNo: certForm.certificateNo || editingRecord.certificateNo,
                        calibrationAgency: certForm.calibrationAgency || editingRecord.calibrationAgency,
                        lastCalibrationDate: certForm.lastCalibrationDate || editingRecord.lastCalibrationDate,
                        nextCalibrationDue: certForm.nextCalibrationDue || editingRecord.nextCalibrationDue,
                        status: 'Calibrated (Valid)'
                      });
                      setEditingRecord(null);
                    }}
                    className="px-5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer shadow-2xs active:scale-95"
                  >
                    Save &amp; Certify Gauge
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
