# WORKING SET

- 2026-12-04: Standardize All QC Forms (`FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx` (`scrollBodyRef`, search `Sticky Floating Close Button Only`): Applied Master IQC modal layout across all 4 gate forms — pinned only the `[X]` close button top-right (`absolute z-20`), moved title/stepper header and bottom action footer inside the scrollable body (`overflow-y-auto`) with auto-scroll to top on step transitions/errors, and stripped redundant subtitle & duplicate badge clutter.
    - `src/portal/views/QAView.tsx` (`batchOqcScrollBodyRef`, `showUniversalIqcModal`, `showUniversalQaModal`, `renderIqcMaterialLineItemsTable`, search `Batch Line Models`): Applied the same sticky `[X]` + scrollable header/footer rule to Batch OQC and Universal IQC/QA modals, and replaced comma-joined multi-model strings in Batch OQC Step 1 with the horizontally scrollable `Batch Line Models` table.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.95s`).

- 2026-12-04: Maximize Master IQC Scroll Space (Sticky Close Button Only, Non-Sticky Header & Scroll-End Footer) (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal`, `iqcScrollBodyRef`, search `Sticky Floating Close Button Only`): Pinned only the `[X]` close button top-right (`absolute`), moved both the title/stepper header and the bottom `Cancel`/`Next: Sampling`/`Back`/`Submit IQC Report` action bar inside the scrollable `<form>` container so they scroll naturally for maximum workspace, and reset scroll to top on step change or validation error.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Clean Up IQC Modal Header, Ownership-Aware Labels & Move IQC Report No Before Inward Ref (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal`, `selectedIqcReportForView`, `selectedPendingInwardForView`, search `materialCategory === 'Internal Company' ? 'Vendor Name' : 'Party Name'`): Removed redundant top subtitle under `Incoming Quality Control (IQC)`, placed `IQC Report No` before `Inward Ref`, removed unused `PO / E-Way Ref`, fixed `Total Boxes` double suffix, and dynamically labeled `Party Name` / `Party Batch / Lot` vs `Vendor Name` / `Vendor Batch / Lot` based on `materialCategory` ownership across IQC Inspect, Pending Details, and Report Details modals.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Render Desktop-Identical Horizontally Scrollable Table on Mobile (`QAView.tsx`, `RecordDetailsModal.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`renderIqcMaterialLineItemsTable`, search `Unified Desktop & Mobile Table`): Removed the separate mobile card layout and enabled the desktop table on all screen sizes (`min-w-[560px]` / `min-w-[660px]` + `overflow-x-auto`) with `whitespace-nowrap` cells for crisp horizontal scrolling on mobile.
    - `src/portal/components/RecordDetailsModal.tsx` (`RecordDetailsModal`, search `Unified Desktop & Mobile Standardized Table`): Replaced mobile card breakdown with the desktop table (`min-w-[560px]` + `overflow-x-auto`) so mobile renders identically to desktop.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Show Multi-Item Material Table & Exact Item Codes Across IQC Details & Inspect Modals (`QAView.tsx`, `portalTypes.ts`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`IQCVerifiedItem`, search `itemCode?: string`): Added optional `itemCode` field on IQC verified line items so Security Inward item/part codes persist through inspection into saved IQC reports.
    - `src/portal/views/QAView.tsx` (`openMasterIqcForInward`, `renderIqcMaterialLineItemsTable`, `selectedIqcReportForView`, `selectedPendingInwardForView`, search `renderIqcMaterialLineItemsTable`): Fixed `partComponent` item-code bug, removed `Material Name` / `Item / Part Code` / `Material & Batch` / `Material Summary` from top party metadata cards across IQC Inspect Step 1, Pending Inward Queue Details, and IQC Report Details, and added a unified `Material Line Items` table (`SR NO. | ITEM / PART CODE | MATERIAL DESCRIPTION | QUANTITY | UNIT` + `Total Quantity Received` footer & mobile cards) plus `itemCode` badges in Step 2 sampling.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Separate Stores Stock Ledger (In Stock vs Exhausted) & Stock & Issues (Floor Demands vs Issue Slips) (`StoresView.tsx`, `BatchLedger.tsx`, `PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`ledgerViewMode`, `issuesViewMode`, `activeStockGroups`, `exhaustedStockGroups`, `handleSelectStoreTab`, search `STOCK_EXHAUSTED`): Split Stores into 4 dedicated tabs (`Inward (GRN)`, `Stock Ledger` with `In Stock | Exhausted`, `Stock & Issues` with `Floor Demands | Issue Slips`, `FG Dispatch`), partitioned groups cleanly at `totalBalance > 0` vs `<= 0`, wired independent filters & search placeholders, and preserved refresh persistence via `activeSubTab`.
    - `src/portal/components/BatchLedger.tsx` (`BatchLedgerProps`, `emptyMessage`, search `emptyMessage`): Added optional `emptyMessage` prop for tailored In-Stock vs Exhausted empty states while retaining full MIN trace modals for exhausted lots.
    - `src/portal/components/PortalSidebar.tsx` (`stores.subItems`, `isSubActive`, search `Stock Ledger`): Updated Stores sidebar links to 4 matching items (`Inward GRN`, `Stock Ledger`, `Stock & Issues`, `FG Dispatch`) and synced `STOCK_EXHAUSTED` / `ISSUED_SLIPS` active highlights.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.97s`).

- 2026-12-04: Hide Completed Floor Demands From Store Demands Tab (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`isPendingFloorDemand`, `pendingFloorDemands`, `filteredRequisitions`, `tabFilterConfig`, search `pendingFloorDemands`): Filtered Stores `Floor Demands` list, pill count, empty state, and filter options to strictly pending/actionable statuses (`Pending Store Issue`, `Partially Issued`, `DEMAND_RAISED_TO_STORE`), so completed MRNs (`Dispatched by Store`, `Received by Production`, `Discrepancy Flagged`, `Cancelled`) automatically clear from `Floor Demands` and live in `Issue Slips`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Move QA Pending/Reports 2-Pill Switcher Into Card Toolbar (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`activeGateSubInfo`, `getQaTabTitleSummary`, search `Unified Toolbar: Inline Gate Switcher`): Moved the `activeGateSubInfo` 2-pill switcher (`Pending Inward | IQC Reports`, `Pending Golden | FPA Reports`, `Active Lines | Audit Logs`, `Ready Lots | OQC Reports`, `Ready for PDI | Cleared Certs`) onto the left side of the unified card toolbar beside Search & Filter (matching `StoresView`), replacing the redundant `1 Pending IQC Lot` serif heading whenever `activeGateSubInfo` is active and keeping `getQaTabTitleSummary()` as fallback when `!activeGateSubInfo`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Remove Returns Tab, 20:45 Cutoff & 4 Returns Badge From Store (`StoresView.tsx`, `PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`stockViewMode`, `handleSelectStoreTab`, search `Stock & Issues`): Removed the unused `Returns` sub-view, `20:45 Cutoff` auto-return trigger, `BalanceReturnModal`, RTN details modal, and return filter/state dead code since chemicals follow `Issued = Used` and unpainted parts carry forward as Floor WIP (`Stock & Issues` now shows strictly `Stock Ledger` | `Floor Demands` | `Issue Slips`).
    - `src/portal/components/PortalSidebar.tsx` (`stores.badge`, `isSubActive`, search `Stores & Inward GRN`): Removed the noisy `pendingReturnsCount` (`4 Returns`) amber badge and `RETURNS` sub-tab mapping from Stores navigation while leaving `JobCardsView` & store data untouched.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Persist Active Sub-Tab Across Refresh Across All ERP Modules (`PortalStoreContext.tsx`, `PortalApp.tsx`, `PortalSidebar.tsx`, `StoresView.tsx`, `PackingView.tsx`, `QAView.tsx`, `JobCardsView.tsx`, `GatePassView.tsx`, `PainterWorkspaceView.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx` (`activeSubTab`, `setActiveSubTab`, `clearLocalPortalCache`): Persisted `activeSubTab` to `localStorage` (`pk_portal_active_subtab`) & `?subtab=` URL query param and cleared it on cache reset/logout.
    - `src/portal/PortalApp.tsx` (`setActiveSubTab`): Cleared stale `activeSubTab` on user switch.
    - `src/portal/components/PortalSidebar.tsx` (`stores.subItems`, `packing.subItems`, `isSubActive`): Aligned default first sub-item of Stores (`Inward GRN & Register` -> `PENDING`) & Packing (`Packing Queue` -> `oqc_queue`) to match each view's Tab #1 and kept `GRN_REGISTER` / `fg_labels` highlights in sync.
    - `src/portal/views/StoresView.tsx`, `PackingView.tsx`, `QAView.tsx`, `JobCardsView.tsx`, `GatePassView.tsx`, `PainterWorkspaceView.tsx`: Initialized tab state lazily from persisted `activeSubTab` and wired `StoresView` & `PackingView` top/inner pill clicks to `setActiveSubTab` so any chosen tab stays selected across browser refreshes while module entry always defaults to Tab #1.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.
