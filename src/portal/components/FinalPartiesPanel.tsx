import React, { useMemo, useState } from 'react';
import { usePortalStore } from '../context/PortalStoreContext';
import {
  FinalisedPartyKind,
  FinalisedVendorMaterial,
  getMaterialTypeLabel,
  PlantLocation
} from '../types/portalTypes';
import { isHigherAuthorityRole, matchesPlant } from '../utils/portalAuth';
import { formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import {
  ActiveFilterChips,
  countActiveFilters,
  DEFAULT_LIST_FILTERS,
  FilterToggleButton,
  ListFilterModal,
  ListFilterState,
  matchesDateRange
} from './ListFilterBar';
import {
  RecordDetailAction,
  RecordDetailsModal,
  RecordDetailTableColumn,
  RecordDetailTableRow
} from './RecordDetailsModal';
import { EditablePartyCatalogEntry, FinalPartyCatalogModal } from './FinalPartyCatalogModal';
import { Building2, CheckCircle2, Edit, Eye, Lock, Plus, Search, Trash2, X } from 'lucide-react';

const matchesVendorPlant = (
  vendorPlant: PlantLocation | 'ALL' | undefined,
  activePlant: string
): boolean => {
  if (!activePlant || activePlant === 'ALL') return true;
  if (!vendorPlant || vendorPlant === 'ALL') return true;
  return matchesPlant(vendorPlant, activePlant);
};

const matchesCatalogPartyFilters = (
  name: string,
  materials: FinalisedVendorMaterial[],
  updatedAt: string | undefined,
  excludeCategory: 'FINALISED' | 'LEARNED',
  f: ListFilterState,
  rawQ: string
) => {
  if (f.category === excludeCategory) return false;
  if (f.party !== 'ALL' && name.trim() !== f.party) return false;
  if (!matchesDateRange(updatedAt, f.fromDate, f.toDate)) return false;

  const q = rawQ.trim().toLowerCase();
  if (!q) return true;
  return (
    name.toLowerCase().includes(q) ||
    materials.some(
      m =>
        m.materialName.toLowerCase().includes(q) ||
        (m.itemCode && m.itemCode.toLowerCase().includes(q))
    )
  );
};

export const FinalPartiesPanel: React.FC = () => {
  const {
    finalisedVendors = [],
    finalisedCustomers = [],
    deleteFinalisedVendor,
    deleteFinalisedCustomer,
    activePlant,
    currentUser
  } = usePortalStore();

  const isHigherAuthority = isHigherAuthorityRole(currentUser?.role);
  const [finalPartiesTab, setFinalPartiesTab] = useState<'CUSTOMER' | 'VENDOR'>('CUSTOMER');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [filters, setFilters] = useState<ListFilterState>({ ...DEFAULT_LIST_FILTERS });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [selectedDirectoryEntry, setSelectedDirectoryEntry] = useState<{
    kind: FinalisedPartyKind;
    id: string;
    name: string;
    plant?: PlantLocation | 'ALL';
    contactPerson?: string;
    phone?: string;
    gstNo?: string;
    materials: FinalisedVendorMaterial[];
    updatedAt?: string;
  } | null>(null);

  const [showCatalogModal, setShowCatalogModal] = useState<boolean>(false);
  const [catalogKind, setCatalogKind] = useState<FinalisedPartyKind>('CUSTOMER');
  const [editingEntry, setEditingEntry] = useState<EditablePartyCatalogEntry | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const plantFinalisedVendors = useMemo(
    () => finalisedVendors.filter(v => matchesVendorPlant(v.plant, activePlant)),
    [finalisedVendors, activePlant]
  );

  const plantFinalisedCustomers = useMemo(
    () => finalisedCustomers.filter(c => matchesVendorPlant(c.plant, activePlant)),
    [finalisedCustomers, activePlant]
  );

  const filteredFinalisedVendors = useMemo(
    () =>
      plantFinalisedVendors.filter(v =>
        matchesCatalogPartyFilters(v.vendorName, v.materials, v.updatedAt, 'LEARNED', filters, searchQuery)
      ),
    [plantFinalisedVendors, filters, searchQuery]
  );

  const filteredFinalisedCustomers = useMemo(
    () =>
      plantFinalisedCustomers.filter(c =>
        matchesCatalogPartyFilters(c.customerName, c.materials, c.updatedAt, 'FINALISED', filters, searchQuery)
      ),
    [plantFinalisedCustomers, filters, searchQuery]
  );

  const partyOptions = useMemo(() => {
    const names =
      finalPartiesTab === 'CUSTOMER'
        ? plantFinalisedCustomers.map(c => c.customerName)
        : plantFinalisedVendors.map(v => v.vendorName);
    return Array.from(new Set<string>(names.map(n => (n || '').trim()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [finalPartiesTab, plantFinalisedCustomers, plantFinalisedVendors]);

  const activeFilterCount = countActiveFilters(filters);

  const clearCurrentSearchAndFilters = () => {
    setSearchQuery('');
    setFilters({ ...DEFAULT_LIST_FILTERS });
  };

  const openNewPartyModal = (kind: FinalisedPartyKind) => {
    if (!isHigherAuthority) return;
    setCatalogKind(kind);
    setEditingEntry(null);
    setShowCatalogModal(true);
  };

  const openEditPartyModal = (kind: FinalisedPartyKind, entry: EditablePartyCatalogEntry) => {
    if (!isHigherAuthority) return;
    setCatalogKind(kind);
    setEditingEntry(entry);
    setShowCatalogModal(true);
  };

  const activeList =
    finalPartiesTab === 'CUSTOMER'
      ? filteredFinalisedCustomers.map(c => ({
          id: c.id,
          name: c.customerName,
          plant: c.plant,
          contactPerson: c.contactPerson,
          phone: c.phone,
          gstNo: c.gstNo,
          materials: c.materials,
          updatedAt: c.updatedAt
        }))
      : filteredFinalisedVendors.map(v => ({
          id: v.id,
          name: v.vendorName,
          plant: v.plant,
          contactPerson: v.contactPerson,
          phone: v.phone,
          gstNo: v.gstNo,
          materials: v.materials,
          updatedAt: v.updatedAt
        }));

  const totalForTab =
    finalPartiesTab === 'CUSTOMER' ? plantFinalisedCustomers.length : plantFinalisedVendors.length;
  const kindLabel = finalPartiesTab === 'CUSTOMER' ? 'Customer' : 'Vendor';

  return (
    <div className="space-y-4">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#17191c] text-white px-5 py-3 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2 border border-[#c09748]/50 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-4 h-4 text-[#c09748]" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        {/* Toolbar: Customer/Vendor Toggle + Search + Filters + Add CTA */}
        <div className="p-3 sm:px-4 sm:py-3 border-b border-[#ececec] flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
          <div className="order-1 flex items-center gap-2 shrink-0 flex-wrap">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#fafafb] border border-[#ececec]">
              {(
                [
                  { id: 'CUSTOMER' as const, label: 'Customer', count: plantFinalisedCustomers.length },
                  { id: 'VENDOR' as const, label: 'Vendor', count: plantFinalisedVendors.length }
                ] as const
              ).map(tab => {
                const active = finalPartiesTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFinalPartiesTab(tab.id);
                      setFilters({ ...DEFAULT_LIST_FILTERS });
                    }}
                    className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs'
                        : 'text-[#777b86] hover:text-[#17191c] border border-transparent'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                        active ? 'bg-[#f4e5be] text-[#8a6521]' : 'bg-[#f2f2f3] text-[#777b86]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
            {!isHigherAuthority && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fafafb] border border-[#ececec] text-[10px] font-medium text-[#777b86]"
                title="Only Plant Head / Director / Super Admin can add or edit parties"
              >
                <Lock className="w-3 h-3 text-[#c09748]" />
                <span>Read-Only</span>
              </span>
            )}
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
                placeholder="Search party, contact, material..."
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

          {isHigherAuthority && (
            <button
              type="button"
              onClick={() => openNewPartyModal(finalPartiesTab)}
              className="order-2 md:order-3 h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs shrink-0 active:scale-95"
              title={finalPartiesTab === 'CUSTOMER' ? 'Add Finalised Customer' : 'Add Finalised Vendor'}
            >
              <Plus className="w-3.5 h-3.5 text-[#8a6521]" />
              <span>{finalPartiesTab === 'CUSTOMER' ? 'Add Customer' : 'Add Vendor'}</span>
            </button>
          )}
        </div>

        <ActiveFilterChips
          filters={filters}
          onChange={setFilters}
          onOpenFilter={() => setIsFilterOpen(true)}
        />

        <ListFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filters={filters}
          onApply={setFilters}
          title={finalPartiesTab === 'CUSTOMER' ? 'Filter Final Customers' : 'Filter Final Vendors'}
          partyOptions={partyOptions}
          partyLabel={finalPartiesTab === 'CUSTOMER' ? 'Customer' : 'Vendor'}
          dateLabel="Updated Date Range"
          getMatchCount={draft => {
            if (finalPartiesTab === 'CUSTOMER') {
              return plantFinalisedCustomers.filter(c =>
                matchesCatalogPartyFilters(c.customerName, c.materials, c.updatedAt, 'FINALISED', draft, searchQuery)
              ).length;
            }
            return plantFinalisedVendors.filter(v =>
              matchesCatalogPartyFilters(v.vendorName, v.materials, v.updatedAt, 'LEARNED', draft, searchQuery)
            ).length;
          }}
        />

        <div className="p-3 sm:p-4 space-y-3">
          {activeList.length === 0 ? (
            <div className="p-8 text-center bg-[#fafafb] rounded-[16px] border border-dashed border-[#ececec] space-y-2">
              <Building2 className="w-8 h-8 text-[#979799] mx-auto" />
              <p className="font-serif text-base text-[#17191c]">
                {totalForTab === 0 ? `No Final ${kindLabel}s Added Yet` : `No Matching ${kindLabel}s Found`}
              </p>
              {totalForTab > 0 ? (
                <button
                  type="button"
                  onClick={clearCurrentSearchAndFilters}
                  className="px-3.5 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold cursor-pointer transition"
                >
                  Clear Search &amp; Filters
                </button>
              ) : isHigherAuthority ? (
                <button
                  type="button"
                  onClick={() => openNewPartyModal(finalPartiesTab)}
                  className="px-4 py-1.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add {kindLabel}</span>
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {/* Desktop 4-Key Zero-Scroll Table */}
              <div className="hidden lg:block max-h-[calc(100dvh-240px)] overflow-y-auto no-scrollbar border border-[#ececec] rounded-[16px]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-[#f2f2f3] text-[#17191c] border-b border-[#ececec] font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3.5 w-[31%]">
                        {finalPartiesTab === 'CUSTOMER' ? 'CUSTOMER NAME' : 'VENDOR NAME'}
                      </th>
                      <th className="py-2.5 px-3 w-[22%]">CONTACT / PHONE</th>
                      <th className="py-2.5 px-3 w-[18%]">APPROVED ITEMS</th>
                      <th className="py-2.5 px-3 w-[13%]">UPDATED</th>
                      <th className="py-2.5 px-3.5 w-[16%] text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec] text-[#17191c]">
                    {activeList.map(entry => {
                      const contactText = entry.contactPerson || entry.phone || 'Direct / Standard';
                      return (
                        <tr key={entry.id} className="hover:bg-[#fafafb] transition-colors">
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-semibold text-[13px] text-[#17191c] truncate" title={entry.name}>
                                {entry.name}
                              </span>
                              {entry.plant && entry.plant !== 'ALL' && (
                                <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                                  {entry.plant}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#777b86] truncate" title={contactText}>
                            {contactText}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-mono font-bold">
                              {entry.materials.length} Material{entry.materials.length === 1 ? '' : 's'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[#777b86] whitespace-nowrap">
                            {entry.updatedAt ? formatDateDDMMYYYY(entry.updatedAt) : '-'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedDirectoryEntry({ kind: finalPartiesTab, ...entry })}
                                className="px-3 py-1.5 rounded-full border border-[#dcdfe4] bg-[#f2f2f3] hover:bg-[#e5e7eb] text-xs font-semibold text-[#17191c] transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95 whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                                <span>View Details</span>
                              </button>
                              {currentUser.role === 'SUPER_ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Delete Final ${kindLabel} "${entry.name}"?`)) {
                                      if (finalPartiesTab === 'VENDOR') deleteFinalisedVendor(entry.id);
                                      else deleteFinalisedCustomer(entry.id);
                                    }
                                  }}
                                  className="p-1.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition active:scale-95"
                                  title={`Super Admin Delete ${kindLabel}`}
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

              {/* Mobile & Tablet Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 lg:hidden">
                {activeList.map(entry => {
                  const contactText = entry.contactPerson || entry.phone || 'Direct / Standard';
                  return (
                    <div key={entry.id} className="bg-[#fafafb] p-3.5 rounded-[18px] border border-[#ececec] space-y-2 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-[13px] text-[#17191c] truncate" title={entry.name}>
                            {entry.name}
                          </span>
                          {entry.plant && entry.plant !== 'ALL' && (
                            <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold shrink-0">
                              {entry.plant}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-[#777b86] shrink-0">
                          {entry.updatedAt ? formatDateDDMMYYYY(entry.updatedAt) : '-'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#777b86] truncate">{contactText}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10.5px] font-mono font-bold shrink-0">
                          {entry.materials.length} Material{entry.materials.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-[#ececec] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedDirectoryEntry({ kind: finalPartiesTab, ...entry })}
                          className="flex-1 h-8.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#c09748]" />
                          <span>View Details</span>
                        </button>
                        {currentUser.role === 'SUPER_ADMIN' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete Final ${kindLabel} "${entry.name}"?`)) {
                                if (finalPartiesTab === 'VENDOR') deleteFinalisedVendor(entry.id);
                                else deleteFinalisedCustomer(entry.id);
                              }
                            }}
                            className="h-8.5 w-8.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
                            title={`Super Admin Delete ${kindLabel}`}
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
      </div>

      {/* Party Catalog Details Modal */}
      {selectedDirectoryEntry && (() => {
        const isCustCatalog = selectedDirectoryEntry.kind === 'CUSTOMER';
        const dirColumns: RecordDetailTableColumn[] = [
          { key: 'idx', label: '#', align: 'center', widthClass: 'w-12', mono: true },
          { key: 'materialName', label: isCustCatalog ? 'Material / Part Name' : 'Chemical / Material Name' },
          ...(isCustCatalog ? [{ key: 'itemCode', label: 'Item Code', mono: true }] : []),
          { key: 'materialType', label: isCustCatalog ? 'Classification' : 'Chemical Type', emphasis: 'muted' },
          { key: 'defaultUnit', label: 'Default Unit', align: 'right', mono: true, emphasis: 'gold' }
        ];
        const dirRows: RecordDetailTableRow[] = selectedDirectoryEntry.materials.map((mat, idx) => {
          const typeLabel = getMaterialTypeLabel(mat.materialType);
          return {
            id: mat.id || `${mat.materialName}-${idx}`,
            cells: {
              idx: idx + 1,
              materialName: mat.materialName,
              itemCode: mat.itemCode || '-',
              materialType: typeLabel,
              defaultUnit: mat.defaultUnit
            },
            mobileTitle: mat.materialName,
            mobileSubcode: `${isCustCatalog && mat.itemCode ? `Code: ${mat.itemCode} • ` : ''}${typeLabel}`,
            mobileQty: mat.defaultUnit
          };
        });

        const dirActions: RecordDetailAction[] = [];
        if (isHigherAuthority) {
          dirActions.push({
            label: 'Edit Catalog',
            icon: <Edit className="w-3.5 h-3.5" />,
            variant: 'gold',
            onClick: () => {
              const target = selectedDirectoryEntry;
              setSelectedDirectoryEntry(null);
              openEditPartyModal(target.kind, target);
            }
          });
        }
        if (currentUser.role === 'SUPER_ADMIN') {
          dirActions.push({
            label: `Delete ${selectedDirectoryEntry.kind === 'VENDOR' ? 'Vendor' : 'Customer'}`,
            icon: <Trash2 className="w-3.5 h-3.5" />,
            variant: 'danger',
            onClick: () => {
              const kindName = selectedDirectoryEntry.kind === 'VENDOR' ? 'Vendor' : 'Customer';
              if (window.confirm(`Delete Finalised ${kindName} "${selectedDirectoryEntry.name}"?`)) {
                if (selectedDirectoryEntry.kind === 'VENDOR') deleteFinalisedVendor(selectedDirectoryEntry.id);
                else deleteFinalisedCustomer(selectedDirectoryEntry.id);
                setSelectedDirectoryEntry(null);
              }
            }
          });
        }

        return (
          <RecordDetailsModal
            isOpen={true}
            onClose={() => setSelectedDirectoryEntry(null)}
            refNo={selectedDirectoryEntry.id}
            title={
              selectedDirectoryEntry.kind === 'CUSTOMER'
                ? 'Approved Customer Catalog'
                : 'Approved Vendor Catalog'
            }
            statusBadge={{
              label: `${selectedDirectoryEntry.materials.length} Approved Material${selectedDirectoryEntry.materials.length === 1 ? '' : 's'}`,
              tone: 'gold'
            }}
            badges={[
              {
                label:
                  selectedDirectoryEntry.plant && selectedDirectoryEntry.plant !== 'ALL'
                    ? `${selectedDirectoryEntry.plant} Unit`
                    : 'All Units',
                tone: 'neutral'
              },
              {
                label: selectedDirectoryEntry.kind === 'CUSTOMER' ? 'Customer Material' : 'Vendor Material',
                tone: 'neutral'
              }
            ]}
            heroSlots={[
              {
                label: selectedDirectoryEntry.kind === 'CUSTOMER' ? 'Customer Name' : 'Vendor Name',
                value: selectedDirectoryEntry.name
              },
              {
                label: 'Plant Scope',
                value:
                  selectedDirectoryEntry.plant && selectedDirectoryEntry.plant !== 'ALL'
                    ? selectedDirectoryEntry.plant
                    : 'All Plants',
                tone: 'gold'
              },
              {
                label: 'GST No.',
                value: selectedDirectoryEntry.gstNo || '-',
                mono: true
              },
              {
                label: 'Last Updated',
                value: selectedDirectoryEntry.updatedAt ? formatDateDDMMYYYY(selectedDirectoryEntry.updatedAt) : '-',
                mono: true
              }
            ]}
            metadataColsClass="grid-cols-2 sm:grid-cols-3"
            metadataFields={[
              { label: 'Contact Person', value: selectedDirectoryEntry.contactPerson || 'Not Specified' },
              { label: 'Phone Number', value: selectedDirectoryEntry.phone || 'Not Specified', mono: true },
              {
                label: 'Approved Items',
                value: `${selectedDirectoryEntry.materials.length} Material(s)`,
                tone: 'gold',
                mono: true
              }
            ]}
            tableTitle={`Approved Materials (${selectedDirectoryEntry.materials.length})`}
            columns={dirColumns}
            rows={dirRows}
            actions={dirActions}
          />
        );
      })()}

      {isHigherAuthority && (
        <FinalPartyCatalogModal
          isOpen={showCatalogModal}
          kind={catalogKind}
          editingEntry={editingEntry}
          onClose={() => {
            setShowCatalogModal(false);
            setEditingEntry(null);
          }}
          onSaved={({ message }) => showToast(message)}
        />
      )}
    </div>
  );
};
