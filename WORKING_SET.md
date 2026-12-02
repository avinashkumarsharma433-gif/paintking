# WORKING SET

- 2026-12-02: Fixed Mobile Scroll-Chaining & URL Bar Collapse in `<RecordDetailsModal />` (`RecordDetailsModal.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx`: Mounted modal via `createPortal(..., document.body)` (`z-[90000]`), added `document.body` / `html` `overflow: hidden` scroll-lock when open, switched mobile shell from `h-[100dvh]` to `h-full`, and added `overscroll-contain` / `overscroll-none` so background page & mobile URL bar stay locked.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`10.41s`).

- 2026-12-02: Simplified Store Pending IQC Rows to `View Details` + Mobile `PDF` Button (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`PENDING` tab): Removed inline `Accept & GRN` button from both Desktop table and Mobile cards (users accept inside `<RecordDetailsModal />`), added `PDF` (`downloadStandardIQCPdf`) next to `View Details` on Mobile `<640px` cards, and kept single clean `View Details` action on Desktop (`w-[18%]`).
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-01: Removed `FIFO Audit` Tab from Store Dashboard (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx`: Removed `FIFO_COMPLIANCE` (`FIFO Audit`) tab button, panel render, and unused `ShieldCheck`/`FifoCompliancePanel` imports + `showSearchAndFilters` toggle while keeping `fifoOverrideLogs` tracking intact in `Issued Slips`.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-01: Shared `UnreadRecordDot` & `useSeenRecords` Across GatePass & Store Dashboards (`UnreadRecordDot.tsx`, `GatePassView.tsx`, `StoresView.tsx`, `BatchLedger.tsx`)
  - Files touched:
    - `src/portal/components/UnreadRecordDot.tsx`: Added shared per-user `localStorage` unread tracker (`useSeenRecords`) and `8px` PaintKing Gold dot (`UnreadRecordDot`).
    - `src/portal/views/GatePassView.tsx`, `src/portal/views/StoresView.tsx`, & `src/portal/components/BatchLedger.tsx`: Wired unread Gold dots & auto-clear on open/action across GatePass (`Inwards`, `Outwards`, active `Vehicles`) and Stores (`Stock Ledger`, `Pending IQC`, `Floor Demands`, `Issued Slips`, `GRN Register`, `Pending Returns`, `FG Dispatch`).
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`8.97s`).

- 2026-12-01: Unread Primary Gold Dot Trial on Inward Rows (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`seenInwardIds`, `markInwardSeen`, `openInwardDetails`): Added per-user `localStorage`-persisted `8px` PaintKing Gold dot (`#c09748`) next to unopened `INWARD NO` cells on Desktop & Mobile cards; automatically clears when `View Details` opens the row.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-01: Minimalist 4-Key FG Dispatch Table, Toolbar Multi-Select Billing & `<RecordDetailsModal />` (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`FG_DISPATCH` tab, `selectedFgSlipForView`, `triggerBillingInfoSlipDownload`): Removed duplicate 4 KPI summary cards and subheader/status filter pills inside `FG_DISPATCH`, moved multi-select `Billing Info (N)` CTA to the top toolbar, rebuilt list as Checkbox + 4-key columns (`SLIP NO`, `DATE`, `PARTY NAME`, `QTY`, `ACTION: Dispatch + View Details`) & `<640px` mobile cards, and wired `<RecordDetailsModal />` with 4-slot Hero Strip, 1-row Spec Grid, FG lot table, and `OQC` / `PDI` / `Billing Info` PDF + `Dispatch FG` actions.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`8.38s`).

- 2026-12-01: Minimalist 4-Key Floor Demands (MRN) Table, Mobile Cards & `<RecordDetailsModal />` (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`selectedMrnForView`, `REQUISITIONS` tab): Replaced multi-line Floor Demands cards with clean `w-full table-fixed` 4-key columns (`MRN NO`, `DATE`, `PARTY NAME`, `QTY`, `ACTION: Issue/Issue Bal + View Details`), `<640px` mobile cards, and `<RecordDetailsModal />` with 4-slot Hero Strip (`Job Card No.`, `Store MIN Slip`, `Demand Date`, `Demand Time`), clean 1-row 3-field Spec Grid (`Customer / Party`, `Priority`, `Plant Unit`), and clean 6-column `Demanded Materials` table (`SR`, `MATERIAL DESCRIPTION`, `PART CODE`, `DEMANDED`, `ISSUED`, `UNIT`, no shade).
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-01: Restricted `Process Return (RTN)` CTA Exclusively to Returns Tab (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx`: Showed `Process Return (RTN)` button only when `activeTab === 'RETURNS'`; all other Store tabs now render only clean `Count + Search + Filters` in the toolbar.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-01: Removed Toolbar `+ Create GRN` Button Across Store Tabs (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx`: Removed `+ Create GRN` from the unified top toolbar across all Store tabs (Store only accepts IQC-cleared lots via `Accept & GRN` inside Pending tab); kept single clean `Return (RTN)` / `Process Return (RTN)` CTA on the right.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-01: Minimalist 4-Key Stock Ledger List, Unified Toolbar Filters & `<RecordDetailsModal />` (`BatchLedger.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/components/BatchLedger.tsx` (`buildStockLedgerGroups`, `matchesStockLedgerGroup`, `getShortStockRef`, `BatchLedger`): Removed KPI cards, Expand/Collapse All, duplicate search box, and nested multi-level accordions; rebuilt list as flat 4-key columns (`REF / LOT`, `DATE`, `PARTY / MATERIAL`, `BALANCE`, `ACTION: View Details`) + `<640px` 4-key mobile cards + `<RecordDetailsModal />` full traceability popup (models/batches table & floor issue deductions trail).
    - `src/portal/views/StoresView.tsx` (`stockLedgerData`, `filteredStockGroups`, `tabFilterConfig`, `getDraftMatchCount`): Enabled unified Search & `ListFilterModal` (`Party`, `Category`, `Stock Status`, `Inward Date Range`) for `TRACKER` tab and wired filtered Stock Ledger groups & tab count.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`13.83s`).
