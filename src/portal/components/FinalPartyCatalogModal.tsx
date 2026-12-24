import React, { useEffect, useRef, useState } from 'react';
import {
  CHEMICAL_TYPE_OPTIONS,
  FinalisedPartyKind,
  FinalisedVendorMaterial,
  MATERIAL_TYPE_OPTIONS,
  PlantLocation,
  StockMaterialType
} from '../types/portalTypes';
import { usePortalStore } from '../context/PortalStoreContext';
import { AlertCircle, Plus, Save, Trash2, X } from 'lucide-react';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';

export interface EditablePartyCatalogEntry {
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  gstNo?: string;
  materials: FinalisedVendorMaterial[];
}

interface FinalPartyCatalogModalProps {
  isOpen: boolean;
  kind: FinalisedPartyKind;
  editingEntry: EditablePartyCatalogEntry | null;
  onClose: () => void;
  onSaved?: (payload: { kind: FinalisedPartyKind; partyName: string; isEdit: boolean; message: string }) => void;
}

const createDefaultMaterialRow = (kind: FinalisedPartyKind, suffix = '1'): FinalisedVendorMaterial =>
  kind === 'CUSTOMER'
    ? { id: `cm_${Date.now()}_${suffix}`, materialName: '', itemCode: '', materialType: 'substrate', defaultUnit: 'Pcs' }
    : { id: `vm_${Date.now()}_${suffix}`, materialName: '', itemCode: '', materialType: 'paint', defaultUnit: 'Litres' };

export const FinalPartyCatalogModal: React.FC<FinalPartyCatalogModalProps> = ({
  isOpen,
  kind,
  editingEntry,
  onClose,
  onSaved
}) => {
  const {
    activePlant,
    addFinalisedVendor,
    updateFinalisedVendor,
    addFinalisedCustomer,
    updateFinalisedCustomer
  } = usePortalStore();

  const [partyFormName, setPartyFormName] = useState<string>('');
  const [partyFormContact, setPartyFormContact] = useState<string>('');
  const [partyFormPhone, setPartyFormPhone] = useState<string>('');
  const [partyFormGst, setPartyFormGst] = useState<string>('');
  const [partyFormMaterials, setPartyFormMaterials] = useState<FinalisedVendorMaterial[]>([
    createDefaultMaterialRow(kind)
  ]);
  const [partyFormError, setPartyFormError] = useState<string | null>(null);
  const hydratedDraftKeyRef = useRef<string | null>(null);
  const draftKey = `final_party::${kind}::${editingEntry?.id || 'new'}`;

  useEffect(() => {
    if (!isOpen) {
      hydratedDraftKeyRef.current = null;
      return;
    }
    if (editingEntry) {
      setPartyFormName(editingEntry.name);
      setPartyFormContact(editingEntry.contactPerson || '');
      setPartyFormPhone(editingEntry.phone || '');
      setPartyFormGst(editingEntry.gstNo || '');
      setPartyFormMaterials(
        editingEntry.materials.length > 0
          ? editingEntry.materials.map(m => ({
              ...m,
              materialType:
                kind === 'VENDOR' && !CHEMICAL_TYPE_OPTIONS.some(o => o.value === m.materialType)
                  ? 'paint'
                  : m.materialType
            }))
          : [createDefaultMaterialRow(kind)]
      );
    } else {
      setPartyFormName('');
      setPartyFormContact('');
      setPartyFormPhone('');
      setPartyFormGst('');
      setPartyFormMaterials([createDefaultMaterialRow(kind)]);
    }
    setPartyFormError(null);

    const saved = readFormDraft<{
      partyFormName?: string;
      partyFormContact?: string;
      partyFormPhone?: string;
      partyFormGst?: string;
      partyFormMaterials?: FinalisedVendorMaterial[];
    }>(draftKey);
    if (saved) {
      if (typeof saved.partyFormName === 'string') setPartyFormName(saved.partyFormName);
      if (typeof saved.partyFormContact === 'string') setPartyFormContact(saved.partyFormContact);
      if (typeof saved.partyFormPhone === 'string') setPartyFormPhone(saved.partyFormPhone);
      if (typeof saved.partyFormGst === 'string') setPartyFormGst(saved.partyFormGst);
      if (Array.isArray(saved.partyFormMaterials) && saved.partyFormMaterials.length > 0) {
        setPartyFormMaterials(saved.partyFormMaterials);
      }
    }
    hydratedDraftKeyRef.current = draftKey;
  }, [isOpen, kind, editingEntry, draftKey]);

  useEffect(() => {
    if (!isOpen || hydratedDraftKeyRef.current !== draftKey) return;
    writeFormDraft(draftKey, {
      partyFormName,
      partyFormContact,
      partyFormPhone,
      partyFormGst,
      partyFormMaterials,
    });
  }, [
    isOpen,
    draftKey,
    partyFormName,
    partyFormContact,
    partyFormPhone,
    partyFormGst,
    partyFormMaterials,
  ]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPartyFormError(null);
    const label = kind === 'VENDOR' ? 'Vendor' : 'Customer';
    const trimmedName = partyFormName.trim();
    if (!trimmedName) {
      setPartyFormError(`${label} Name bharna zaroori hai.`);
      return;
    }
    const validMats = partyFormMaterials.filter(m => m.materialName.trim());
    if (validMats.length === 0) {
      setPartyFormError('Kam se kam 1 approved material add karein.');
      return;
    }

    const commonMeta = {
      contactPerson: partyFormContact.trim() || undefined,
      phone: partyFormPhone.trim() || undefined,
      gstNo: partyFormGst.trim() || undefined,
      materials: validMats
    };

    if (editingEntry) {
      if (kind === 'VENDOR') {
        updateFinalisedVendor(editingEntry.id, { vendorName: trimmedName, ...commonMeta });
      } else {
        updateFinalisedCustomer(editingEntry.id, { customerName: trimmedName, ...commonMeta });
      }
      onSaved?.({
        kind,
        partyName: trimmedName,
        isEdit: true,
        message: `✓ Finalised ${label} "${trimmedName}" aur ${validMats.length} materials update ho gaye!`
      });
      clearFormDraft(draftKey);
      onClose();
      return;
    }

    const plantScope = activePlant && String(activePlant) !== 'ALL' ? (activePlant as PlantLocation) : 'ALL';
    if (kind === 'VENDOR') {
      const res = addFinalisedVendor({ vendorName: trimmedName, plant: plantScope, ...commonMeta });
      if (!res.success || !res.vendor) {
        setPartyFormError(res.error || 'Vendor save nahi ho saka.');
        return;
      }
      onSaved?.({
        kind,
        partyName: res.vendor.vendorName,
        isEdit: false,
        message: `✓ Finalised ${label} "${res.vendor.vendorName}" catalog save ho gaya!`
      });
    } else {
      const res = addFinalisedCustomer({ customerName: trimmedName, plant: plantScope, ...commonMeta });
      if (!res.success || !res.customer) {
        setPartyFormError(res.error || 'Customer save nahi ho saka.');
        return;
      }
      onSaved?.({
        kind,
        partyName: res.customer.customerName,
        isEdit: false,
        message: `✓ Finalised ${label} "${res.customer.customerName}" catalog save ho gaya!`
      });
    }
    clearFormDraft(draftKey);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-[24px] max-w-3xl w-full p-4 sm:p-7 shadow-2xl border border-[#ececec] space-y-4 sm:space-y-5 max-h-[92dvh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ececec]">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase">
              {kind === 'VENDOR' ? 'Finalised Vendor Catalog' : 'Finalised Customer Catalog'}
            </span>
            <h3 className="font-serif font-normal text-xl text-[#17191c] mt-1">
              {editingEntry
                ? `Edit Finalised ${kind === 'VENDOR' ? 'Vendor' : 'Customer'} & Materials`
                : `Register Finalised ${kind === 'VENDOR' ? 'Vendor' : 'Customer'} & Materials`}
            </h3>
            <p className="text-xs text-[#777b86]">
              {kind === 'VENDOR'
                ? 'Exact vendor names and approved paint/chemical items saved here appear strictly as selectable options during Vendor Inward.'
                : 'Exact customer names and approved substrate/part descriptions saved here appear strictly as selectable options during Customer Inward.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {partyFormError && (
          <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{partyFormError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-bold text-[#17191c] font-mono uppercase">
                {kind === 'VENDOR' ? 'Vendor Company Name *' : 'Customer Company Name *'}
              </label>
              <input
                type="text"
                required
                value={partyFormName}
                onChange={e => setPartyFormName(e.target.value)}
                placeholder={
                  kind === 'VENDOR'
                    ? 'e.g. Asian Paints PPG Pvt Ltd'
                    : 'e.g. Bajaj Auto Components Pvt Ltd'
                }
                className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">
                Contact Person (Optional)
              </label>
              <input
                type="text"
                value={partyFormContact}
                onChange={e => setPartyFormContact(e.target.value)}
                placeholder="e.g. Rajesh Verma"
                className="w-full h-10 px-3.5 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs text-[#17191c] focus:border-[#c09748] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">Phone</label>
                <input
                  type="text"
                  value={partyFormPhone}
                  onChange={e => setPartyFormPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-mono text-[#17191c] focus:border-[#c09748] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#777b86] font-mono uppercase">GST No</label>
                <input
                  type="text"
                  value={partyFormGst}
                  onChange={e => setPartyFormGst(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-[#fafafb] focus:bg-white text-xs font-mono uppercase text-[#17191c] focus:border-[#c09748] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-[18px] bg-[#faf7ed]/70 border border-[#f4e5be] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#f4e5be]">
              <div>
                <span className="text-[11px] font-bold text-[#8a6521] font-mono uppercase">
                  {kind === 'VENDOR'
                    ? 'Approved Materials Purchased from This Vendor *'
                    : 'Approved Materials / Parts Supplied by This Customer *'}
                </span>
                <p className="text-[10.5px] text-[#777b86]">
                  {kind === 'VENDOR'
                    ? 'Add exact names (e.g. Black 2K PU Basecoat, PU Thinner 400) so Gate Inward picks strictly from this list.'
                    : 'Add exact substrate/part names and item codes so Gate Inward picks strictly from this list.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setPartyFormMaterials(prev => [...prev, createDefaultMaterialRow(kind, String(prev.length))])
                }
                className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 rounded-full bg-white hover:bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Material</span>
              </button>
            </div>

            <div className="space-y-2 p-1 max-h-64 overflow-y-auto no-scrollbar">
              {partyFormMaterials.map((mat, idx) => (
                <div
                  key={mat.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-[14px] border border-[#ececec]"
                >
                  <div className="sm:col-span-3">
                    <select
                      value={mat.materialType}
                      onChange={e => {
                        const nextType = e.target.value as StockMaterialType;
                        setPartyFormMaterials(prev =>
                          prev.map((r, i) => (i === idx ? { ...r, materialType: nextType } : r))
                        );
                      }}
                      className="w-full h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-[11px] font-semibold text-[#17191c]"
                    >
                      {(kind === 'CUSTOMER' ? MATERIAL_TYPE_OPTIONS : CHEMICAL_TYPE_OPTIONS).map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={kind === 'CUSTOMER' ? 'sm:col-span-4' : 'sm:col-span-6'}>
                    <input
                      type="text"
                      required
                      value={mat.materialName}
                      onChange={e =>
                        setPartyFormMaterials(prev =>
                          prev.map((r, i) => (i === idx ? { ...r, materialName: e.target.value } : r))
                        )
                      }
                      placeholder={kind === 'CUSTOMER' ? 'Exact Material Name *' : 'Exact Chemical Name *'}
                      className="w-full h-9 px-2.5 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] text-xs font-semibold text-[#17191c]"
                    />
                  </div>
                  {kind === 'CUSTOMER' && (
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={mat.itemCode || ''}
                        onChange={e =>
                          setPartyFormMaterials(prev =>
                            prev.map((r, i) => (i === idx ? { ...r, itemCode: e.target.value } : r))
                          )
                        }
                        placeholder="Item Code"
                        className="w-full h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] font-mono text-[11px] text-[#17191c]"
                      />
                    </div>
                  )}
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <select
                      value={mat.defaultUnit}
                      onChange={e =>
                        setPartyFormMaterials(prev =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, defaultUnit: e.target.value as FinalisedVendorMaterial['defaultUnit'] }
                              : r
                          )
                        )
                      }
                      className="flex-1 h-9 px-2 rounded-[10px] border border-[#dcdfe4] bg-[#fafafb] font-mono text-xs text-[#17191c]"
                    >
                      <option value="Pcs">Pcs</option>
                      <option value="Boxes">Boxes</option>
                      <option value="Litres">Litres</option>
                      <option value="Kg">Kg</option>
                      <option value="Drums">Drums</option>
                      <option value="Rolls">Rolls</option>
                      <option value="Packets">Packets</option>
                    </select>
                    {partyFormMaterials.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPartyFormMaterials(prev => prev.filter((_, i) => i !== idx))}
                        className="w-9 h-9 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                        title="Remove Row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-[#ececec]">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer flex items-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto justify-center px-5 py-2.5 sm:py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs active:scale-95"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {editingEntry
                  ? `Update ${kind === 'VENDOR' ? 'Vendor' : 'Customer'} Catalog`
                  : `Save Finalised ${kind === 'VENDOR' ? 'Vendor' : 'Customer'}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
