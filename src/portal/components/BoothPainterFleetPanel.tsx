import React, { useMemo, useState } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import { PortalTab } from './PortalSidebar';
import { JobCard, PainterProfile, PaintingBooth } from '../types/portalTypes';
import { canAccessPortalTab, matchesPlant } from '../utils/portalAuth';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState
} from './ListFilterBar';
import { RecordDetailsModal, RecordDetailTableColumn, RecordDetailTableRow } from './RecordDetailsModal';
import { BoothConfigModal } from './BoothConfigModal';
import { PainterConfigModal } from './PainterConfigModal';
import { JobCardModal } from './JobCardModal';
import { PainterDetailProfileView } from '../views/PainterDetailProfileView';
import {
  ArrowRightLeft,
  CheckCircle2,
  Edit,
  Eye,
  Lock,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  Users,
  X
} from 'lucide-react';

interface BoothPainterFleetPanelProps {
  onNavigateTab: (tab: PortalTab) => void;
}

export const BoothPainterFleetPanel: React.FC<BoothPainterFleetPanelProps> = ({ onNavigateTab }) => {
  const {
    jobCards,
    paintingBooths,
    addPaintingBooth,
    updatePaintingBooth,
    deletePaintingBooth,
    toggleBoothStatus,
    painters,
    addPainter,
    updatePainter,
    deletePainter,
    getPainterActiveJobCount,
    canAssignPainter,
    getPainterPerformanceStats,
    painterAssignments,
    activePlant,
    isPlantDayClosed,
    currentUser,
    setActiveSubTab
  } = usePortalStore();

  const [fleetSubTab, setFleetSubTab] = useState<'BOOTHS' | 'PAINTERS'>('BOOTHS');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filters, setFilters] = useState<ListFilterState>({ ...DEFAULT_LIST_FILTERS });

  const [showBoothModal, setShowBoothModal] = useState<boolean>(false);
  const [editingBooth, setEditingBooth] = useState<PaintingBooth | null>(null);
  const [selectedBoothForView, setSelectedBoothForView] = useState<PaintingBooth | null>(null);

  const [showPainterModal, setShowPainterModal] = useState<boolean>(false);
  const [editingPainter, setEditingPainter] = useState<PainterProfile | null>(null);
  const [selectedPainterForView, setSelectedPainterForView] = useState<PainterProfile | null>(null);
  const [selectedPainterForDetail, setSelectedPainterForDetail] = useState<PainterProfile | null>(null);

  const [showJobCardModal, setShowJobCardModal] = useState<boolean>(false);
  const [selectedJobCardForView, setSelectedJobCardForView] = useState<JobCard | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const filteredPainters = useMemo(
    () => painters.filter(p => matchesPlant(p.plant, activePlant)),
    [painters, activePlant]
  );

  const filteredBooths = useMemo(
    () => paintingBooths.filter(b => matchesPlant(b.plant, activePlant)),
    [paintingBooths, activePlant]
  );

  const matchesBoothFilters = (booth: PaintingBooth, f: ListFilterState, rawQ: string) => {
    if (!matchesPlant(booth.plant, activePlant)) return false;
    if (f.status !== 'ALL' && booth.status !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      (booth.id || '').toLowerCase().includes(q) ||
      (booth.name || '').toLowerCase().includes(q) ||
      (booth.type || '').toLowerCase().includes(q)
    );
  };

  const matchesPainterFilters = (p: PainterProfile, f: ListFilterState, rawQ: string) => {
    if (f.status !== 'ALL' && (p.status || 'Active') !== f.status) return false;
    const q = rawQ.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.code || '').toLowerCase().includes(q) ||
      (p.id || '').toLowerCase().includes(q) ||
      (p.specialization || '').toLowerCase().includes(q) ||
      (p.boothNo || '').toLowerCase().includes(q)
    );
  };

  const displayedBooths = useMemo(
    () => filteredBooths.filter(b => matchesBoothFilters(b, filters, searchQuery)),
    [filteredBooths, filters, searchQuery, activePlant]
  );

  const displayedPainters = useMemo(
    () => filteredPainters.filter(p => matchesPainterFilters(p, filters, searchQuery)),
    [filteredPainters, filters, searchQuery]
  );

  const getPainterLinkedJobCards = (painter: PainterProfile) => {
    const pName = painter.name.toLowerCase().trim();
    const firstName = pName.split(' ')[0];
    const pCode = painter.code?.toLowerCase().trim();
    return jobCards.filter(jc => {
      const assigned = (jc.assignedPainterName || '').toLowerCase().trim();
      const assignedId = (jc.assignedPainterId || '').toLowerCase().trim();
      return (
        assignedId === painter.id.toLowerCase() ||
        (Boolean(pCode) && (assigned.includes(pCode) || assignedId === pCode)) ||
        assigned === pName ||
        assigned.includes(pName) ||
        (Boolean(firstName) && assigned.includes(firstName))
      );
    });
  };

  const getBoothPrimaryTechLabel = (booth: PaintingBooth) => {
    const bName = (booth.name || '').toLowerCase();
    const bId = (booth.id || '').toLowerCase();
    const matched = filteredPainters.filter(p => {
      const st = (p.boothNo || p.boothNumber || '').toLowerCase();
      return Boolean(st) && (st.includes(bName) || bName.includes(st) || (Boolean(bId) && st.includes(bId)));
    });
    return matched.length > 0 ? matched.map(p => p.name).join(', ') : 'Dynamic Allocation';
  };

  const handleDeleteBooth = (id: string, name: string) => {
    if (filteredBooths.length <= 1) {
      alert("At least one painting booth must remain configured in this plant's fleet.");
      return;
    }
    if (window.confirm(`Are you sure you want to remove "${name}" from the booth fleet?`)) {
      deletePaintingBooth(id);
      showToast(`✓ Removed ${name} from booth fleet`);
    }
  };

  const handleDeletePainter = (id: string, name: string) => {
    if (filteredPainters.length <= 1) {
      alert("At least one painter must remain configured in this plant's fleet.");
      return;
    }
    const targetPainter = filteredPainters.find(p => p.id === id);
    if (targetPainter) {
      const pName = targetPainter.name.toLowerCase().trim();
      const pCode = targetPainter.code?.toLowerCase().trim();
      const count = jobCards.filter(jc => {
        const assigned = (jc.assignedPainterName || (jc as any).painterName || '').toLowerCase().trim();
        const assignedId = (jc.assignedPainterId || '').toLowerCase().trim();
        return (
          assignedId === id.toLowerCase() ||
          (pCode && (assigned.includes(pCode) || assignedId === pCode)) ||
          assigned === pName ||
          assigned.includes(pName)
        );
      }).length;

      if (count > 0) {
        alert(
          `Cannot delete "${name}": This technician has ${count} Job Card(s) recorded in the system. In order to preserve manufacturing audit trails and quality history, deletion is blocked. You can set their status to "On Leave" instead.`
        );
        return;
      }
    }
    if (window.confirm(`Are you sure you want to remove painter "${name}" from the fleet?`)) {
      deletePainter(id);
      showToast(`✓ Removed painter ${name} from fleet`);
    }
  };

  const activeFilterCount = countActiveFilters(filters);

  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setFilters({ ...DEFAULT_LIST_FILTERS });
  };

  const handleSwitchFleetSubTab = (sub: 'BOOTHS' | 'PAINTERS') => {
    setFleetSubTab(sub);
    setFilters({ ...DEFAULT_LIST_FILTERS });
  };

  const filterStatusOptions =
    fleetSubTab === 'PAINTERS'
      ? [
          { value: 'Active', label: 'Active' },
          { value: 'On Leave', label: 'On Leave' },
          { value: 'Inactive', label: 'Inactive' }
        ]
      : [
          { value: 'Active', label: 'Active' },
          { value: 'Under Maintenance', label: 'Under Maintenance' },
          { value: 'Changeover', label: 'Changeover' }
        ];

  if (selectedPainterForDetail) {
    return (
      <div className="space-y-6">
        <PainterDetailProfileView
          painter={selectedPainterForDetail}
          onBack={() => setSelectedPainterForDetail(null)}
          onEdit={p => {
            setEditingPainter(p);
            setShowPainterModal(true);
          }}
          onViewJobCard={jc => {
            setSelectedJobCardForView(jc);
            setShowJobCardModal(true);
          }}
        />

        <PainterConfigModal
          isOpen={showPainterModal}
          onClose={() => {
            setShowPainterModal(false);
            setEditingPainter(null);
          }}
          editingPainter={editingPainter}
          availableBooths={filteredBooths}
          currentPlant={activePlant}
          onSave={data => {
            addPainter(data);
            showToast(`✓ Added painter ${data.name} to technician fleet!`);
          }}
          onUpdate={(id, updates) => {
            updatePainter(id, updates);
            setSelectedPainterForDetail(prev => (prev && prev.id === id ? { ...prev, ...updates } : prev));
            showToast(`✓ Updated painter ${updates.name || ''} profile`);
          }}
        />

        <JobCardModal
          isOpen={showJobCardModal}
          onClose={() => {
            setShowJobCardModal(false);
            setSelectedJobCardForView(null);
          }}
          initialData={selectedJobCardForView}
          isViewOnly={true}
        />

        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
            <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        {/* Toolbar: Spray Booths / Floor Painters Toggle + Search + Filters + Add CTA */}
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
          <div className="order-1 flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
              <button
                type="button"
                onClick={() => handleSwitchFleetSubTab('BOOTHS')}
                className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  fleetSubTab === 'BOOTHS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <Settings className={`w-3.5 h-3.5 ${fleetSubTab === 'BOOTHS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Spray Booths</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                    fleetSubTab === 'BOOTHS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                  }`}
                >
                  {filteredBooths.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchFleetSubTab('PAINTERS')}
                className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  fleetSubTab === 'PAINTERS'
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                    : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                }`}
              >
                <Users className={`w-3.5 h-3.5 ${fleetSubTab === 'PAINTERS' ? 'text-[#8a6521]' : 'text-[#777b86]'}`} />
                <span>Floor Painters</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                    fleetSubTab === 'PAINTERS' ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                  }`}
                >
                  {filteredPainters.length}
                </span>
              </button>
            </div>
          </div>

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
                  fleetSubTab === 'PAINTERS' ? 'Search painter, code, station...' : 'Search booth, type, ID...'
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

          <button
            type="button"
            onClick={() => {
              if (fleetSubTab === 'PAINTERS') {
                setEditingPainter(null);
                setShowPainterModal(true);
              } else {
                setEditingBooth(null);
                setShowBoothModal(true);
              }
            }}
            className="order-2 md:order-3 h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
            <span>{fleetSubTab === 'PAINTERS' ? 'Add Painter' : 'Add Booth'}</span>
          </button>
        </div>

        <ActiveFilterChips
          filters={filters}
          onChange={setFilters}
          onOpenFilter={() => setIsFilterOpen(true)}
          statusOptions={filterStatusOptions}
        />

        <ListFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filters={filters}
          onApply={setFilters}
          title={fleetSubTab === 'PAINTERS' ? 'Filter Floor Painters & Technicians' : 'Filter Booth & Line Fleet'}
          statusLabel={fleetSubTab === 'PAINTERS' ? 'Painter Status' : 'Booth Status'}
          statusOptions={filterStatusOptions}
          showDateFilter={false}
          getMatchCount={draft => {
            if (fleetSubTab === 'PAINTERS') {
              return filteredPainters.filter(p => matchesPainterFilters(p, draft, searchQuery)).length;
            }
            return filteredBooths.filter(b => matchesBoothFilters(b, draft, searchQuery)).length;
          }}
        />

        <div className="p-3 sm:p-4 space-y-3">
          {fleetSubTab === 'BOOTHS' ? (
            displayedBooths.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
                <div>Koi Spray Booth current search/filter se match nahi hua.</div>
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
                <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-[18%]">BOOTH ID</th>
                        <th className="py-2.5 px-3 w-[31%]">BOOTH / LINE NAME</th>
                        <th className="py-2.5 px-2.5 w-[16%]">STATUS</th>
                        <th className="py-2.5 px-2.5 w-[14%] text-right">CAP / SHIFT</th>
                        <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                      {displayedBooths.map(booth => {
                        const isActive = booth.status === 'Active';
                        const isMaintenance = booth.status === 'Under Maintenance';
                        const statusText = isActive ? 'Active Line' : isMaintenance ? 'Maintenance' : 'Changeover';
                        const statusClass = isActive
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be]'
                          : isMaintenance
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]';

                        return (
                          <tr key={booth.id} className="hover:bg-[#fafafb] transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-xs lg:text-[13px] text-[#c09748] truncate">
                              {booth.id}
                            </td>
                            <td
                              className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate"
                              title={`${booth.name} (${booth.type})`}
                            >
                              {booth.name}
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold border ${statusClass}`}>
                                {statusText}
                              </span>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-[#17191c] text-right whitespace-nowrap">
                              {(booth.capacityPerShift || 1000).toLocaleString('en-IN')} Pcs
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedBoothForView(booth)}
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                  {displayedBooths.map(booth => {
                    const isActive = booth.status === 'Active';
                    const isMaintenance = booth.status === 'Under Maintenance';
                    const statusText = isActive ? 'Active Line' : isMaintenance ? 'Maintenance' : 'Changeover';
                    const statusTone = isActive ? 'text-[#8a6521]' : isMaintenance ? 'text-amber-800' : 'text-[#777b86]';

                    return (
                      <div key={booth.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">{booth.id}</span>
                          <span className={`font-mono font-bold text-[11px] shrink-0 ${statusTone}`}>{statusText}</span>
                        </div>
                        <div className="font-semibold text-[13px] text-[#17191c] truncate" title={booth.name}>
                          {booth.name}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                          <span className="text-[#777b86] truncate">{booth.type}</span>
                          <span className="font-mono font-bold text-[#17191c] shrink-0">
                            {(booth.capacityPerShift || 1000).toLocaleString('en-IN')} / shift
                          </span>
                        </div>
                        <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#777b86]">
                            {booth.airPressureBar || 4.0} Bar • {booth.curingTempC || 60}°C
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedBoothForView(booth)}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs shrink-0"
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
            )
          ) : displayedPainters.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#777b86] bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
              <div>Koi Painter current search/filter se match nahi hua.</div>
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
              <div className="hidden lg:block border border-[#ececec] rounded-[16px] overflow-hidden">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-[18%]">CODE / ID</th>
                      <th className="py-2.5 px-3 w-[29%]">PAINTER NAME</th>
                      <th className="py-2.5 px-2.5 w-[18%]">STATION / BOOTH</th>
                      <th className="py-2.5 px-2.5 w-[14%] text-right">WORKLOAD</th>
                      <th className="py-2.5 px-3 w-[21%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {displayedPainters.map(painter => {
                      const activeJobsCount = getPainterActiveJobCount(painter.name);
                      const isCapped = !canAssignPainter(painter.name);

                      return (
                        <tr key={painter.id} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-xs text-[#c09748]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="px-1.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-bold shrink-0">
                                {painter.code}
                              </span>
                              <span className="truncate">{painter.id}</span>
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3 font-semibold text-xs lg:text-[13px] text-[#17191c] truncate"
                            title={`${painter.name} • ${painter.specialization || 'General Spray Coating'}`}
                          >
                            {painter.name}
                          </td>
                          <td className="py-2.5 px-2.5 text-xs text-[#777b86] truncate" title={painter.boothNo || 'Dynamic'}>
                            {painter.boothNo || 'Dynamic'}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-xs lg:text-[13px] text-right whitespace-nowrap">
                            <span className={isCapped ? 'text-amber-700' : 'text-[#8a6521]'}>
                              {activeJobsCount} / 2 Slots
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedPainterForView(painter)}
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden">
                {displayedPainters.map(painter => {
                  const activeJobsCount = getPainterActiveJobCount(painter.name);
                  const isCapped = !canAssignPainter(painter.name);
                  const stats = getPainterPerformanceStats(painter.id);

                  return (
                    <div key={painter.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-mono text-[10px] font-bold shrink-0">
                            {painter.code}
                          </span>
                          <span className="font-mono font-bold text-xs text-[#c09748] truncate">{painter.id}</span>
                        </div>
                        <span className="font-mono font-bold text-[11px] text-[#8a6521] shrink-0">
                          {painter.status || 'Active'}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-semibold text-[13px] text-[#17191c] truncate min-w-0">{painter.name}</div>
                        <span className="font-mono text-[11px] text-[#777b86] shrink-0 truncate max-w-[42%]">
                          {painter.boothNo || 'Dynamic'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span className="text-[#777b86] truncate">
                          {painter.specialization || 'General Spray Coating'}
                        </span>
                        <span className={`font-mono font-bold shrink-0 ${isCapped ? 'text-amber-700' : 'text-[#8a6521]'}`}>
                          {activeJobsCount} / 2 Slots
                        </span>
                      </div>

                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#777b86]">
                          <span>
                            Pass: <strong className="text-[#8a6521]">{stats.passRate}%</strong>
                          </span>
                          <span>•</span>
                          <Star className="w-3 h-3 text-[#c09748]" />
                          <strong className="text-[#17191c]">{stats.rating}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPainterForView(painter)}
                          className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shadow-2xs shrink-0"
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
      </div>

      {/* Booth Configuration Modal */}
      <BoothConfigModal
        isOpen={showBoothModal}
        onClose={() => {
          setShowBoothModal(false);
          setEditingBooth(null);
        }}
        editingBooth={editingBooth}
        onSave={data => {
          addPaintingBooth(data);
          showToast(`✓ Added ${data.name} to spray booth fleet!`);
        }}
        onUpdate={(id, updates) => {
          updatePaintingBooth(id, updates);
          showToast('✓ Updated booth specifications');
        }}
      />

      {/* Painter Configuration Modal */}
      <PainterConfigModal
        isOpen={showPainterModal}
        onClose={() => {
          setShowPainterModal(false);
          setEditingPainter(null);
        }}
        editingPainter={editingPainter}
        availableBooths={filteredBooths}
        currentPlant={activePlant}
        onSave={data => {
          addPainter(data);
          showToast(`✓ Added painter ${data.name} to technician fleet!`);
        }}
        onUpdate={(id, updates) => {
          updatePainter(id, updates);
          showToast(`✓ Updated painter ${updates.name || ''} profile`);
        }}
      />

      {/* Spray Booth Details Modal */}
      {selectedBoothForView && (() => {
        const booth = paintingBooths.find(b => b.id === selectedBoothForView.id) || selectedBoothForView;
        const isActive = booth.status === 'Active';
        const isMaintenance = booth.status === 'Under Maintenance';
        const statusBadge = isActive
          ? { label: 'Active Line', tone: 'gold' as const }
          : isMaintenance
            ? { label: 'Maintenance', tone: 'amber' as const }
            : { label: 'Changeover', tone: 'neutral' as const };

        const bNameLower = (booth.name || '').toLowerCase();
        const boothAssignments = painterAssignments.filter(a => {
          const bn = (a.boothNumber || '').toLowerCase();
          return (
            Boolean(bn) &&
            (bn.includes(bNameLower) || bNameLower.includes(bn) || bn.includes((booth.id || '').toLowerCase()))
          );
        });

        const columns: RecordDetailTableColumn[] =
          boothAssignments.length > 0
            ? [
                { key: 'asg', label: 'TASK ID', align: 'left', widthClass: 'w-28', mono: true, emphasis: 'gold' },
                { key: 'jc', label: 'JOB CARD / PAINTER', align: 'left' },
                { key: 'part', label: 'PART / COLOR', align: 'left', widthClass: 'w-40' },
                { key: 'qty', label: 'PROGRESS', align: 'right', widthClass: 'w-28', mono: true }
              ]
            : [];

        const rows: RecordDetailTableRow[] = boothAssignments.map(asg => ({
          id: asg.id,
          cells: {
            asg: asg.assignmentId || asg.id,
            jc: `${asg.jobCardNo} • ${asg.painterName}`,
            part: asg.partDescription || asg.partCode || asg.color || '-',
            qty: `${Number(asg.actualCompletedQty || 0).toLocaleString('en-IN')} / ${Number(asg.dailyTargetQty || 0).toLocaleString('en-IN')}`
          },
          mobileTitle: `${asg.jobCardNo} • ${asg.painterName}`,
          mobileSubcode: asg.assignmentId || asg.id,
          mobileQty: `${Number(asg.actualCompletedQty || 0).toLocaleString('en-IN')} / ${Number(asg.dailyTargetQty || 0).toLocaleString('en-IN')}`,
          mobileSubQty: asg.status || 'Active'
        }));

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedBoothForView(null)}
            title="Spray Booth & Line Specs"
            refNo={booth.id}
            statusBadge={statusBadge}
            badges={[
              { label: `${booth.plant} Unit`, tone: 'neutral' },
              { label: booth.type, tone: 'neutral' }
            ]}
            heroSlots={[
              { label: 'Line Name', value: booth.name },
              {
                label: 'Capacity / Shift',
                value: `${(booth.capacityPerShift || 1000).toLocaleString('en-IN')} Pcs`,
                mono: true,
                tone: 'gold'
              },
              { label: 'Air Pressure', value: `${booth.airPressureBar || 4.0} Bar`, mono: true },
              { label: 'Curing Temp', value: `${booth.curingTempC || 60}°C`, mono: true }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Assigned Technician(s)', value: getBoothPrimaryTechLabel(booth), tone: 'gold' },
              { label: 'Line Type', value: booth.type },
              { label: 'Floor Tasks Linked', value: `${boothAssignments.length} Tasks`, mono: true }
            ]}
            tableTitle={boothAssignments.length > 0 ? `Floor Tasks on Booth (${boothAssignments.length})` : undefined}
            tableTotalLabel={
              boothAssignments.length > 0
                ? `${boothAssignments.length} Task${boothAssignments.length === 1 ? '' : 's'}`
                : undefined
            }
            columns={columns}
            rows={rows}
            remarks={booth.notes}
            remarksLabel="Booth Technical Notes"
            actions={[
              ...(isActive && !isPlantDayClosed && canAccessPortalTab(currentUser, 'jobcards')
                ? [
                    {
                      label: 'Store Demands (MRN)',
                      icon: <ArrowRightLeft className="w-3.5 h-3.5" />,
                      variant: 'gold' as const,
                      onClick: () => {
                        setSelectedBoothForView(null);
                        setActiveSubTab('REQUISITIONS');
                        onNavigateTab('jobcards');
                      }
                    }
                  ]
                : []),
              {
                label: 'Toggle Status',
                icon: <Settings className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => toggleBoothStatus(booth.id)
              },
              {
                label: 'Edit Booth',
                icon: <Edit className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => {
                  setSelectedBoothForView(null);
                  setEditingBooth(booth);
                  setShowBoothModal(true);
                }
              },
              ...(paintingBooths.length > 1
                ? [
                    {
                      label: 'Delete Booth',
                      icon: <Trash2 className="w-3.5 h-3.5 text-rose-600" />,
                      variant: 'secondary' as const,
                      onClick: () => {
                        handleDeleteBooth(booth.id, booth.name);
                        setSelectedBoothForView(null);
                      }
                    }
                  ]
                : [])
            ]}
          />
        );
      })()}

      {/* Floor Painter & Coating Technician Details Modal */}
      {selectedPainterForView && (() => {
        const painter = painters.find(p => p.id === selectedPainterForView.id) || selectedPainterForView;
        const activeJobsCount = getPainterActiveJobCount(painter.name);
        const isCapped = !canAssignPainter(painter.name);
        const stats = getPainterPerformanceStats(painter.id);
        const painterJobCards = getPainterLinkedJobCards(painter);
        const hasExistingJobs = painterJobCards.length > 0;

        const columns: RecordDetailTableColumn[] =
          painterJobCards.length > 0
            ? [
                { key: 'jc', label: 'JOB CARD NO', align: 'left', widthClass: 'w-36', mono: true, emphasis: 'gold' },
                { key: 'customer', label: 'CUSTOMER', align: 'left' },
                { key: 'part', label: 'PART & COLOR', align: 'left', widthClass: 'w-44' },
                { key: 'qty', label: 'QTY / STATUS', align: 'right', widthClass: 'w-32', mono: true }
              ]
            : [];

        const rows: RecordDetailTableRow[] = painterJobCards.map(jc => ({
          id: jc.jobCardNo,
          cells: {
            jc: jc.jobCardNo,
            customer: jc.customer,
            part: `${jc.partDescription || jc.partCode || '-'} (${jc.color || '-'})`,
            qty: `${Number(jc.goodQty || 0).toLocaleString('en-IN')} / ${Number(jc.targetQty || 0).toLocaleString('en-IN')} • ${jc.status}`
          },
          mobileTitle: `${jc.jobCardNo} • ${jc.customer}`,
          mobileSubcode: `${jc.partDescription || jc.partCode || '-'} (${jc.color || '-'})`,
          mobileQty: `${Number(jc.goodQty || 0).toLocaleString('en-IN')} / ${Number(jc.targetQty || 0).toLocaleString('en-IN')}`,
          mobileSubQty: jc.status
        }));

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedPainterForView(null)}
            title="Painter & Technician Dossier"
            refNo={`${painter.code} • ${painter.id}`}
            statusBadge={{
              label: painter.status || 'Active',
              tone: painter.status && painter.status !== 'Active' ? 'amber' : 'gold'
            }}
            badges={[
              { label: `${painter.boothNo || 'Dynamic'} Station`, tone: 'neutral' },
              { label: painter.shift || 'Day Shift', tone: 'neutral' },
              { label: `${activeJobsCount}/2 Active Slots`, tone: isCapped ? 'amber' : 'gold' }
            ]}
            heroSlots={[
              { label: 'Technician Name', value: painter.name },
              { label: 'Active Workload', value: `${activeJobsCount} / 2 Slots`, mono: true, tone: isCapped ? 'amber' : 'gold' },
              { label: 'QA Pass Rate', value: `${stats.passRate}%`, mono: true, tone: 'gold' },
              { label: 'Floor Rating', value: `${stats.rating} / 5.0`, mono: true, tone: 'gold' }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Specialization', value: painter.specialization || 'General Spray Coating' },
              { label: 'Assigned Station', value: painter.boothNo || 'Dynamic' },
              { label: 'Phone / Contact', value: painter.phone || 'Not Recorded', mono: true },
              { label: 'Completed Jobs', value: `${stats.completedJobs}`, mono: true },
              { label: 'Linked Job Cards', value: `${painterJobCards.length}`, mono: true },
              { label: 'Unit / Plant', value: painter.plant || activePlant }
            ]}
            tableTitle={painterJobCards.length > 0 ? `Linked Job Cards (${painterJobCards.length})` : undefined}
            tableTotalLabel={
              painterJobCards.length > 0
                ? `${painterJobCards.length} Card${painterJobCards.length === 1 ? '' : 's'}`
                : undefined
            }
            columns={columns}
            rows={rows}
            actions={[
              {
                label: 'Full Ledger View',
                icon: <Eye className="w-3.5 h-3.5" />,
                variant: 'gold',
                onClick: () => {
                  setSelectedPainterForView(null);
                  setSelectedPainterForDetail(painter);
                }
              },
              {
                label: 'Edit Painter',
                icon: <Edit className="w-3.5 h-3.5" />,
                variant: 'primary',
                onClick: () => {
                  setSelectedPainterForView(null);
                  setEditingPainter(painter);
                  setShowPainterModal(true);
                }
              },
              ...(painters.length > 1
                ? [
                    {
                      label: hasExistingJobs ? `Locked (${painterJobCards.length})` : 'Delete Painter',
                      icon: hasExistingJobs ? (
                        <Lock className="w-3.5 h-3.5 text-amber-700" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      ),
                      variant: 'secondary' as const,
                      onClick: () => {
                        if (hasExistingJobs) {
                          alert(
                            `Cannot delete "${painter.name}": This technician has ${painterJobCards.length} Job Card(s) in system records. Set their status to "On Leave" instead.`
                          );
                          return;
                        }
                        handleDeletePainter(painter.id, painter.name);
                        setSelectedPainterForView(null);
                      }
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
