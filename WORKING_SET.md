# WORKING SET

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

- 2026-12-01: Rebuilt Module 2 Store Dashboard to Minimalist PK-OS Standard (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`tabFilterConfig`, `filtersByTab`, `handleDownloadMinPdf`, `selectedPendingJobForView`, `selectedIssueSlipForPrint`): Removed redundant top banner/4 KPI summary boxes, added uniform `h-8` Canvas Tabs across all 8 tabs + Unified Card Toolbar (`[Serif Count]` left + `[Search] [ListFilterModal] [Return (RTN) / Create GRN]` right), converted `PENDING`, `ISSUED_SLIPS`, and `GRN_REGISTER` tables & mobile cards to crisp 4-key columns, aligned `FG_DISPATCH` / `RETURNS` pills & cards with Champagne `#faf3e0` standard, and upgraded `MIN` & `Pending IQC Lot` View Details popups to `<RecordDetailsModal />`.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (8.32s).

- 2026-12-01: Headerless Canvas Tabs + Responsive Card Toolbar (`Count + Search + Filters + CTA`) & Centered `ListFilterModal` (`GatePassView.tsx`, `ListFilterBar.tsx`, `portalTypes.ts`)
  - Files touched:
    - `src/portal/components/ListFilterBar.tsx`: Built centered `ListFilterModal` (`z-[90000]` portal) with floating `InlineSearchSelect` (zero nested popup, overlays date range without expanding modal), quick date presets, `From`/`To` `PaintkingDatePicker` range, `Show X Records` live preview CTA, and clickable `ActiveFilterChips`.
    - `src/portal/views/GatePassView.tsx` (`matchesInwardFilters`, `matchesOutwardFilters`, `matchesGatePassFilters`, `matchesVendorFilters`, `matchesLearnedPartyFilters`, `getDraftMatchCount`): Removed redundant top H1 header row, placed Canvas Tabs above the card, enlarged left record count (`text-base sm:text-[18px] font-serif`), and placed `[Search] [Filters] [New Inward/Outward]` inline on `md+` (and cleanly stacked 2-row on Mobile).
    - `src/portal/types/portalTypes.ts` (`normalizeComparableIsoDate`): Exported and handled ISO timestamps safely.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build`.

- 2026-12-01: Single-Card GatePass Workspace, Persistent Tabs & Indian Comma Quantities (`GatePassView.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` & `src/portal/utils/pdfStandardHeader.ts` (`formatUnitBreakdown`): Placed the clean Serif title (`Material Inward`, without `Mumbai` pill) + primary CTA directly on the canvas, merged tabs + search into the top bar of one single unified workspace card (keeping all 4 tabs and counts always visible even at `0`, with zero dynamic pop-in badges), and added Indian comma formatting (`10,756 Pcs`) across tables, mobile cards, and modals.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build`.
