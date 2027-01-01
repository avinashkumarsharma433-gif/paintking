# WORKING SET

- 2027-01-02: Enforce Strict PDI Clearance Gate Before FG Dispatch & Security Outward (`PortalStoreContext.tsx`, `StoresView.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx` (`isPackingSlipPdiCleared`, `dispatchFgStockFromPacking`): Required linked `FinalQualityRelease.pdiStatus === 'Cleared for Invoicing'` before allowing FG dispatch.
    - `src/portal/views/StoresView.tsx` (`isFgSlipPdiCleared`, `FG_DISPATCH` desktop/mobile rows & `selectedFgSlipForView` modal): Locked `Dispatch` / `Dispatch FG` with `PDI Pending` lock state and PDI Gate Lock note until PDI clears.
    - `src/portal/views/GatePassView.tsx` (`pendingStoreDispatchedFgGroups`): Filtered FG Outward queue to only PDI-cleared (`Cleared for Invoicing`) lots.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build`.

- 2027-01-02: Fix Multi-Process Double Counting in OQC Ready Lots (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`readyOqcModelRows`): Grouped `jcAssignments` per `(partCode, partDescription, colorShade)` and filtered to only the final assigned coating stage (`max` `getProcessStageOrderRank`), so sequential processes (`Primer` + `Basecoat`) report `2,000 Pcs` instead of `4,000 Pcs` in OQC.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build`.

- 2027-01-02: Enforce Sequential Coating Process Order & Upstream Quantity Gating in EOD (`portalTypes.ts`, `PortalStoreContext.tsx`, `JobCardModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`getProcessStageOrderRank`, `evaluateAssignmentProcessSequenceGate`): Enforced strict `Primer -> Basecoat -> Hydrographic -> Top Coat` sequence across assigned processes per model/shade, locking downstream stages when upstream OK qty is 0 and capping unlocked EOD pieces strictly to upstream OK output minus already-processed pieces.
    - `src/portal/context/PortalStoreContext.tsx` (`recordAssignmentStageOutput`): Added store-level `evaluateAssignmentProcessSequenceGate` guard rejecting locked or over-limit downstream EOD updates.
    - `src/portal/components/JobCardModal.tsx` (`summarizeShiftBatch`, `getAssignmentStageMaxAllowed`, `processSequenceGate`, Tab 2 `Painter Details` pills & inline EOD form): Sorted process pills in factory order, showed lock status & unlocked-from-previous qty hints, auto-selected first unlocked stage on model row click, and locked/capped downstream EOD inputs.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build`.

- 2027-01-02: Fix Floor Demand Matching Skipping In-Stock Models & Add Zero-Balance Alert (`BatchLedger.tsx`)
  - Files touched:
    - `src/portal/components/BatchLedger.tsx` (`computeGroupFloorDemandMap`, `matchModelPool`, `findMatchingModel`, `View Details` Issue cell & warning banner): Updated model matching to prioritize models with `totalBalance > 0` before checking `0`-balance models, fall back across other customer lots when the GRN's matched model has `0` balance, show `0 (Req ...)` in the `ISSUE` cell, and display an alert inside `View Details` whenever a pending demand lands on a `0`-balance model.
  - Status: Verified with `npx.cmd tsc --noEmit`.

- 2027-01-01: Unified Multi-Painter Batch Row, Process EOD Selector & Chemical Owner Column (`PortalStoreContext.tsx`, `JobCardModal.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx` (`createPainterAssignmentsBatch`): Unconditionally stamped `allocationBatchId` (`ABATCH-...`) on all batch-created painter tasks.
    - `src/portal/components/JobCardModal.tsx` (`getShiftBatchGroupKey`, `summarizeShiftBatch`, `groupShiftsByPainterDate`, `shiftGroupAssignments`, `unifiedChemRows`, `chemTargetAssignmentId`, Tab 2 `Painter Shifts` & `Painter Details` modal): Consolidated multi-painter Job Card assignments into 1 row showing all painters/processes & deduplicated physical quantities, added clickable per-process progress pills, grouped `Assigned Materials & Targets` by model with a Process/Painter selector inside the inline EOD Output form, and updated `Materials & Chemicals` (plus `Add Chemical`) to show all painters' chemicals with a `PAINTER / PROCESS` column/badge.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build`.

- 2027-01-01: Auto-Expire Past-Date Unclosed / Partial Painter Shifts & Close Target-Met EOD (`portalTypes.ts`, `PortalStoreContext.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`expireStalePainterAssignments`, `normalizeComparableIsoDate`, `evaluateAssignmentFloorCustodyGate`): Expired any past-date `Active` shift that wasn't 100% finished (even if partial EOD output > 0 was logged), auto-closed past-date 100%-done shifts, and added `DD/MM/YYYY` slash parsing.
    - `src/portal/context/PortalStoreContext.tsx` (`recordAssignmentStageOutput`): Marked active shifts `Closed - Target Met` when inline EOD reaches full target.
  - Status: Verified with `npx.cmd tsc --noEmit` (`0` errors) and `npm.cmd run build` (`15.17s`).

- 2027-01-01: Fix Store Floor Demand Sync When Assignments Expire, Delete, or Update (`PortalStoreContext.tsx`, `BatchLedger.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx` (`reconcilePendingMrnsAfterRemoval`, `createPainterAssignmentsBatch`, `requestAssignmentChemicals`, `addTargetToPainterAssignment`, `SHRADDHA_RESET_KEY`): Added `reconcilePendingMrnsAfterRemoval` to rebuild `requisitionLines` and `requestedQty` (or delete empty MRNs) whenever assignments are deleted or auto-expired; skipped one-time Shraddha reset inside `isLocalPresentationSessionActive()` so new local Shraddha Job Cards & demands are never wiped on reload; switched MRN creation dates to `getLocalIsoDate()`.
    - `src/portal/components/BatchLedger.tsx` (`computeGroupFloorDemandMap`): Normalized `mrnGrns` and `b.grnNo` case-insensitively and prevented generic part codes (`N/A`, `PART`, `SUBSTRATE`) from matching the wrong customer model row.
  - Status: Verified with `npx.cmd tsc --noEmit` (`0` errors) and `npm.cmd run build` (`23.48s`).

- 2027-01-01: Delete-Only Action Column, Expand-Below EOD on Row Click & Remove Coating Selector in EOD (`JobCardModal.tsx`)
  - Files touched:
    - `src/portal/components/JobCardModal.tsx` (`Shift Models` desktop & mobile rows, `showOutputLogger`, `handleSaveOutputBatch`): Removed `Update`/`Expired`/`Locked`/`Done` buttons from `ACTION` leaving only `SUPER_ADMIN` delete (`Trash2` with `e.stopPropagation()`), made row/card clicks expand the EOD form below the table instead of above it, and removed the Primer/Basecoat/Clear Topcoat selector (`appliedCoats`, `eodCoatTags`).
  - Status: Verified with `npx.cmd tsc --noEmit` (`0` errors) and `npm.cmd run build` (`18.02s`).

- 2027-01-01: Block EOD Output Updates on Expired Painter Shifts & Job Cards (`portalTypes.ts`, `PortalStoreContext.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`evaluateAssignmentFloorCustodyGate`, `FloorCustodyStageLabel`): Added `Expired Shift` gate blocking any `Expired` (or unstarted past-date stale) assignment from passing the EOD custody check.
    - `src/portal/context/PortalStoreContext.tsx` (`recordAssignmentStageOutput`, `closePainterAssignment`, `addTargetToPainterAssignment`, `requestAssignmentChemicals`): Blocked EOD output logging, shift close, add-on targets, and chemical requests on `Expired` assignments at the store layer.
    - `src/portal/components/JobCardModal.tsx` & `src/portal/views/JobCardsView.tsx` (`handleSaveOutputBatch`, `isShiftExpired`, `Shift Models`): Replaced `Update` with a locked `Expired` badge on expired shift rows, hid `Add Target` / `Add Chemical` / inline EOD form on expired records, and surfaced errors if `closePainterAssignment` rejects.
  - Status: Verified with `npx.cmd tsc --noEmit` (`0` errors) and `npm.cmd run build` (`15.41s`).

- 2026-12-31: Offline Local Presentation Admin Mode (`localPresentationAuth.ts`, `PortalLoginView.tsx`, `PortalApp.tsx`, `PortalStoreContext.tsx`, `hrSupabaseService.ts`, `supabaseClient.ts`, `pushNotifications.ts`, `PortalSidebar.tsx`, `StaffWorkflowBar.tsx`)
  - Files touched:
    - `src/portal/utils/localPresentationAuth.ts`: Added local presentation account (`demo@paintking.in` / handle `demo`, password `PaintKing@2026`) with `SUPER_ADMIN` role across all modules & plants stored purely on device (`pk_local_presentation_session_v1`).
    - `src/portal/views/PortalLoginView.tsx` & `src/portal/PortalApp.tsx`: Intercepted local presentation credentials before Supabase Auth, restored local session offline across refreshes, kept presentation records across lock/logout, and auto-purged demo cache (`pk_had_local_demo_data`) on real cloud sign-in.
    - `src/portal/context/PortalStoreContext.tsx`, `src/portal/services/hrSupabaseService.ts`, `src/portal/lib/supabaseClient.ts`, `src/portal/utils/pushNotifications.ts`: Short-circuited all remote DB/Auth/Storage/Realtime/Push calls when `isLocalPresentationSessionActive()` is true, storing Inwards, IQC, GRN, Job Cards, Painters, Employees, Face Enrollment (`500x500` WebP DataURL locally), and Attendance purely in device `localStorage` + IndexedDB.
    - `src/portal/components/PortalSidebar.tsx` & `src/portal/components/StaffWorkflowBar.tsx`: Added `Local Demo • Device` status indicator badge.
  - Status: Verified (`npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-25: Local-First IndexedDB Vault & Delta-Only Cloud Sync (`localSyncVault.ts`, `PortalStoreContext.tsx`, `supabaseClient.ts`, `hrSupabaseService.ts`, `HRSuiteView.tsx`, `HRAttendanceRegister.tsx`, `PortalSidebar.tsx`, `StaffWorkflowBar.tsx`)
  - Files touched:
    - `src/portal/utils/localSyncVault.ts`: Added IndexedDB offline vault (`paintking_offline_vault_v1`) + synchronous `pk_sync_manifest_v1` & `pk_hr_sync_cursors_v1` so full ERP & HR datasets persist across reloads on mobile/desktop.
    - `src/portal/lib/supabaseClient.ts` & `src/portal/context/PortalStoreContext.tsx` (`hydrateCloudState`, `shouldSyncRemoteKeyForUser`, `forceCloudResync`, search `Local-First Boot`): Replaced blind full-table boot download with 0ms IndexedDB hydration + lightweight `fetchRemoteStateTimestamps()` delta check + role-scoped sync, replaced `1.5s` nonstop polling with Realtime WebSocket (`subscribeRemoteStateChanges` status tracking) + adaptive `60s` safety fallback (paused when hidden, 20s focus cooldown).
    - `src/portal/services/hrSupabaseService.ts`, `src/portal/views/HRSuiteView.tsx`, `src/portal/modules/hr/HRAttendanceRegister.tsx` (`loadHrEmployeesFromSupabase`, `loadHrAttendanceFromSupabase`, `loadAttendanceEvidenceById`): Excluded `face_descriptors` from non-kiosk employee loads, excluded `in_evidence`/`out_evidence` webcam blobs from attendance list loads (lazy photo fetch on demand), added `updated_at`/`punch_date` cursor delta sync + in-flight dedup, and stopped duplicating HR arrays into `pk_portal_state`.
    - `src/portal/components/PortalSidebar.tsx` & `src/portal/components/StaffWorkflowBar.tsx`: Added live/cached Device Vault indicator and manual `Sync` refresh button.
  - Status: Verified (`npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-25: Full-Row Clickable Painter Shifts Table & Remove View Details Button (`JobCardModal.tsx`)
  - Files touched:
    - `src/portal/components/JobCardModal.tsx` (Tab 2 Painter Shifts desktop table & mobile cards, search `Click row to open Painter Details`): Removed the `View Details` button and `ChevronRight` chevron, enabled full-row / full-card click + Enter/Space accessibility to open `openPainterDetailsModal`, kept `Trash2` (`e.stopPropagation()`) only for `SUPER_ADMIN`, and widened `Part / Model` (`34%` / `41%`).
  - Status: Verified with `npx.cmd tsc --noEmit` (`TSC_EXIT=0`).

- 2026-12-25: Full Piece Count per Distinct Process + Process Column & Strict Process-Matched Chemical Allocation (`JobCardModal.tsx`, `PortalStoreContext.tsx`, `DailyAssignmentModal.tsx`, `portalTypes.ts`)
  - Files touched:
    - `src/portal/components/JobCardModal.tsx` (`groupShiftsByPainterDate`, `shiftGroupAssignments`, `samePainterAsgIds`, `masterMetrics`, Tab 2 table & mobile cards): Added `Process` column (`Primer`, `Basecoat`, `Hydrographic`, `Top Coat`) to desktop Painter Shifts table and mobile cards, included `processStage` in shift grouping/details scope, filtered `View Details` chemicals (`rawPainterChemLogs`, `painterMrns`, `directChemMap`) strictly by assignment ID + `processStage`, and aggregated Master KPIs per process (`Math.max` across processes).
    - `src/portal/context/PortalStoreContext.tsx` (`createPainterAssignmentsBatch`, `buildConsolidatedFloorDemand`, `upsertPendingFloorDemand`, `issueMaterialRequisition`): Kept full piece target per painter across different processes (splitting qty only across painters sharing the same `processStage`), kept Store Floor Demand MRN customer piece qty capped per process (preventing 3x over-demand), matched each chemical strictly to painter(s) of matching `processStage`, and stamped `processStage` on transferred logs.
    - `src/portal/components/DailyAssignmentModal.tsx` (`handleConfirmAssign`): Validated before submission that every Step 2 chemical's `processStage` matches at least one Step 1 assigned painter's process.
    - `src/portal/types/portalTypes.ts` (`aggregatePhysicalAssignmentMetrics`, `computeAssignmentBalance`, `PainterFloorDemandEntry`, `AssignmentMaterialLog`): Added `aggregatePhysicalAssignmentMetrics` so parallel processes on the same pieces never triple-count against Master Job Card balance.
  - Status: Verified with `npx.cmd tsc --noEmit`, `--noUnusedLocals`, and `npm.cmd run build` (14.44s).

- 2026-12-25: Module-Wide Compact Painter & Helper Names Across All Production Screens (`portalAuth.ts`, `JobCardModal.tsx`, `DailyAssignmentModal.tsx`, `PainterConfigModal.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`stripPainterBadge`, `formatPainterName`, `formatHelperName`, `getProductionCompactMaps`, search `resolveCompactProductionName`): Applied first-name-only formatting (with automatic `First Surname` disambiguation when 2+ HR Painters or Helpers share a first name) universally across `formatPainterName` and `formatHelperName`, while keeping `stripPainterBadge` for form persistence and official PDFs.
    - `src/portal/components/JobCardModal.tsx`, `src/portal/components/DailyAssignmentModal.tsx`, `src/portal/components/PainterConfigModal.tsx`, `src/portal/utils/pdfStandardHeader.ts`: Formatted Tab 2 `Helper` labels via `formatHelperName` and switched form-save / ISO PDF normalizers to `stripPainterBadge`.
  - Status: Verified with `npx.cmd tsc --noEmit`, `--noUnusedLocals`, and `npm.cmd run build`.

- 2026-12-25: Compact First-Name Display (Surname Only on Duplicate First Name) for Painters & Helpers (`portalAuth.ts`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`buildCompactDisplayNameMap`, search `buildCompactDisplayNameMap`): Formats names to first name only, falling back to `First Surname` (or full name if both clash) only when 2+ employees share the same first name.
    - `src/portal/components/DailyAssignmentModal.tsx` (`painterDropdownOptions`, `helperDropdownOptions`, search `buildCompactDisplayNameMap`): Displays compact Painter/Helper names in dropdown options and inputs while preserving full HR names on saved assignments.
  - Status: Verified with `npx.cmd tsc --noEmit`, `--noUnusedLocals`, and `npm.cmd run build`.

- 2026-12-25: Fix Midnight IST vs UTC Date Bug Auto-Expiring Newly Created Painter Tasks + Launch Gate Feedback (`DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `PortalStoreContext.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` & `src/portal/components/JobCardModal.tsx` (`todayDateStr`, `issueDate`, `revDate`, search `getLocalIsoDate`): Switched from UTC `toISOString().slice(0, 10)` to `getLocalIsoDate()` so jobs/tasks created between `00:00` and `05:30 AM IST` match local expiry comparisons and are not immediately marked `Expired`; moved `{errorMsg}` directly above the sticky footer for visibility.
    - `src/portal/context/PortalStoreContext.tsx` & `src/portal/views/JobCardsView.tsx` (`buildOrReuseMasterJobCardForPriority`, `isGrnAndIqcVerified`, `upsertPendingFloorDemand`, `handleLaunchJobCardFromPriority`): Aligned `todayIso` / fallback dates to `getLocalIsoDate()`, allowed cleared GRNs without `iqcStatus`, and added blocked toast feedback on Priority launch.
  - Status: Verified with `npx.cmd tsc --noEmit`, `--noUnusedLocals`, and `npm.cmd run build` (15.20s).

- 2026-12-25: Fix React StrictMode / Same-Commit Overwrite in Universal Form Draft Memory (`formDraftMemory.ts`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/utils/formDraftMemory.ts` (`readFormDraft`, `writeFormDraft`, `clearFormDraft`, `blockedImmediateWrites`, search `blockedImmediateWrites`): Added microtask write guard so same-commit / React `<StrictMode>` mount effects cannot overwrite restored drafts with empty defaults, plus dual `sessionStorage` + `localStorage` persistence.
    - `src/portal/components/DailyAssignmentModal.tsx` (`hydratedDraftKey`, `Assign Tasks` pill button, `SR 4% | PAINTER * 31% | HELPER 31% | BOOTH NO. * 13% | PROCESS * 16% | DEL 5%`): Replaced ref-based hydration flag with React `hydratedDraftKey` state so unsaved assignments never reset on close/reopen, matched footer submit pill to standard ERP champagne style, and maximized Painter/Helper column widths.
  - Status: Verified with `npx.cmd tsc --noEmit`, `--noUnusedLocals`, and `npm.cmd run build`.

- 2026-12-25: Dynamic Content-Fit Width Dropdowns & Step 2 Simplification in Assign Painter Target (`PKDropdown.tsx`, `TypeableDropdown.tsx`, `DailyAssignmentModal.tsx`, `portalTypes.ts`, `hrSupabaseService.ts`)
  - Files touched:
    - `src/portal/components/PKDropdown.tsx` & `src/portal/components/TypeableDropdown.tsx` (`DropdownMenuCoords`, `computeDropdownMenuCoords`, `clampDropdownMenuLeft`): Shared dynamic `max-content` menu sizing bounded by viewport/modal edges, direct in-field Painter/Helper combobox filtering without inner `:focus-visible` outline (`style={{ outline: 'none', boxShadow: 'none' }}`), and `"Select Painter"` / `"Select Helper"` / `"Select Booth"` / `"Select Process"` placeholders.
    - `src/portal/services/hrSupabaseService.ts` (`getCachedHrEmployees`, `isHrPainterDesignation`, `isHrHelperDesignation`): Designation matchers for HR Painters vs Helpers and local HR employee cache reader.
    - `src/portal/types/portalTypes.ts` (`AssignmentProcessStage`, `ASSIGNMENT_PROCESS_STAGE_OPTIONS`): Restricted process stages to `Primer`, `Basecoat`, `Hydrographic`, and `Top Coat`.
    - `src/portal/components/DailyAssignmentModal.tsx` (`painterDropdownOptions`, `helperDropdownOptions`, `boothDropdownOptions`, `processDropdownOptions`): Simplified labels to full names only, Booth `#1`–`#5` only, 4 Coating Processes only, removed Step 1 review card and quick chemical presets from Step 2, matched Step 2 button sizing to Step 1, and enabled `expandToScope` content-fit width across all form dropdowns.
  - Status: Verified with `npx.cmd tsc --noEmit`, `--noUnusedLocals`, and `npm.cmd run build`.

- 2026-12-24: Enforce Explicit Close-Only Modals (`X`/Cancel) & Persist Unsaved Form/Popup Drafts (`formDraftMemory.ts`, ERP Portals & Public Forms)
  - Files touched:
    - `src/portal/utils/formDraftMemory.ts` (`readFormDraft`, `writeFormDraft`, `clearFormDraft`): Added dual in-memory `Map` + `sessionStorage` draft store so reopened popups/forms restore unsaved field values and clear only on submit.
    - Modal overlays (close via `X`/Cancel only, outside backdrop clicks disabled): `DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `ListFilterBar.tsx`, `CenteredSelectModal.tsx`, `PaintkingDateTimePicker.tsx`, `PaintkingDatePicker.tsx` (mobile modal), `DashboardView.tsx`, `HRLeaveView.tsx`, `HREmployeeDirectory.tsx`, `Careers.tsx`, `Gallery.tsx`.
    - Form/popup draft persistence wired: `DailyAssignmentModal.tsx`, `ReassignPainterModal.tsx`, `ShiftCloseModal.tsx`, `BalanceReturnModal.tsx`, `UniversalJobModal.tsx`, `GatePassView.tsx`, `CreateGRNModal.tsx`, `QuickInwardModal.tsx`, `IssueWizardModal.tsx`, `StoresView.tsx`, `FPAModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `IPQCModal.tsx`, `PackingView.tsx`, `BoothConfigModal.tsx`, `PainterConfigModal.tsx`, `FinalPartyCatalogModal.tsx`, `UniversalEmailModal.tsx`, `UserManagementView.tsx`, `DashboardView.tsx`, `HRLeaveView.tsx`, `HREmployeeDirectory.tsx`, `QAView.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`, `Capa8DView.tsx`, `Careers.tsx`, `ContactUs.tsx`, `DownloadCatalogue.tsx`.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-24: Add `Meter` (`Mtr`) Chemical Unit for Hydrographic Film Rolls (`portalTypes.ts`, `DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `ShiftCloseModal.tsx`, `PortalStoreContext.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`PainterChemicalUom`, `PAINTER_CHEMICAL_UOM_OPTIONS`, `normalizePainterUom`): Added `'Meter'` (`label: 'Mtr'`) to painter material units and mapped `meter`/`mtr` strings cleanly.
    - `src/portal/components/DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `ShiftCloseModal.tsx`, `PortalStoreContext.tsx`: Added `Meter` (`Mtr`) across Step 2 Chemicals table/cards, `Add Target`, and `Add Chemical`, auto-defaulting `CUBIC FILM ROLE` preset & type selection to `Meter`.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-24: Restore Step 2 Store Chemicals Inline Table Layout (`DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` (`DailyMaterialDraftRow`, `resolveDefaultProcessForChemType`, search `CHEMICAL / PAINT NAME *`): Reverted the 12-column horizontal matrix layout (`a65b001`) back to the prior `a0d267c` / `6e2247d` Step 2 inline table (`SR`, `TYPE`, `CHEMICAL / PAINT NAME *`, `PROCESS *`, `QTY *`, `UNIT`, `DEL`) while preserving plant-scoped Painters/Helpers/Booths and GRN FIFO routing.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-24: 12-Column Matrix Structure (`Paint/Unit`, `Thinner/Unit`, `Hardner/Unit`, `Primer/Unit`, `Laqquer/Unit`, `Cubic Film/Unit`) + `Process` in Step 2 Chemicals (`DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` (`ChemicalMatrixRow`, `CHEMICAL_MATRIX_SLOTS`, `handleConfirmAssign`): Replaced stacked per-item rows with the `SR` + `PROCESS *` + 12 paired columns (`PAINT | UNIT | THINNER | UNIT | HARDNER | UNIT | PRIMER | UNIT | LAQQUER | UNIT | CUBIC FILM | UNIT`) + `DEL` horizontal matrix table (plus matching mobile cards), where each chemical cell holds Material (GRN FIFO / Direct typeable) + Qty and its adjacent `UNIT` column holds `Ltr/Kg/Pcs`, cleanly widening the Step 2 modal and flattening valid cells into `PainterDailyMaterialAllocation[]`.
  - Status: Done (verified `npm run lint`, diff check, and `npm run build` in `17.21s`).

- 2026-12-24: Strict Plant-Scoped Painters, Helpers & Booths Dropdowns (`DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` (`plantScopedAssignments`, `isOtherPlantLabel`, `boothRichOptions`, `painterRichOptions`, `helperOptions`): Strictly isolated Painters, Helpers, and Spray Booths/Lines to `masterJobCard?.plant || activePlant`, blocking cross-plant fleet booths (Vasai/Vapi/Haridwar) and cross-plant learned/recent booths from appearing inside Mumbai or other single-plant views.
    - `src/portal/components/JobCardModal.tsx` & `src/portal/views/JobCardsView.tsx`: Passed strictly plant-filtered `painters` and `paintingBooths` to `DailyAssignmentModal` without falling back to other plants.
  - Status: Done (verified `npm run lint`, diff check, and `npm run build` in `17.02s`).

- 2026-12-24: Table Structure & Per-Process Allocation for Step 2 Store Chemicals (`portalTypes.ts`, `PortalStoreContext.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`PainterDailyMaterialAllocation.processStage`): Added optional `processStage` field to link each chemical allocation to a coating process stage.
    - `src/portal/context/PortalStoreContext.tsx` (`createPainterAssignmentsBatch`): Routes each chemical in multi-painter batches to the painter assigned to that `processStage` (falling back to primary painter).
    - `src/portal/components/DailyAssignmentModal.tsx` (`resolveDefaultProcessForChemType`, `chemProcessOptions`, Step 2 table & mobile cards): Replaced the grid cards with a spreadsheet-style inline table matching Step 1 (`SR`, `TYPE`, `CHEMICAL / PAINT NAME *`, `PROCESS *`, `QTY *`, `UNIT`, `DEL`), always-visible table header, footer summary, mobile cards, and smart default `processStage`.
  - Status: Done (verified `npm run lint`, diff check, and `npm run build` in `16.87s`).

- 2026-12-24: Self-Learning Typeable Dropdowns for Painter, Helper, Booth No. & Process (`portalTypes.ts`, `PortalStoreContext.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`AssignmentProcessStage`, `mergeLearnedOptions`): Widened `AssignmentProcessStage` with `(string & {})` for custom typed processes and added `mergeLearnedOptions`.
    - `src/portal/context/PortalStoreContext.tsx` (`learnedPainters`, `learnedHelpers`, `learnedBooths`, `learnedProcesses`, `learn*`, `pk_learned_*`): Added persistent `localStorage` + Supabase-synced self-learning directories fed automatically from `createPainterAssignmentsBatch`.
    - `src/portal/components/DailyAssignmentModal.tsx` (`painterRichOptions`, `helperOptions`, `boothRichOptions`, `processOptions`, `handlePainterRowPainterInput`): Replaced read-only dropdowns in **Painters & Process** (`PAINTER *`, `HELPER`, `BOOTH NO. *`, `PROCESS *`, desktop & mobile) with `<TypeableDropdown>` so users can type new entries and pick previously saved ones next time.
  - Status: Done (verified `npm run lint`, diff check, and `npm run build` in `21.55s`).

- 2026-12-24: 4-Column Painters & Process Table (`Painter`, `Helper`, `Booth No.`, `Process`) + `Add Painter` in Assign Painter Modal (`portalTypes.ts`, `PortalStoreContext.tsx`, `DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`PainterAssignment.helperName`, `PainterBatchTeamEntry`, `ASSIGNMENT_PROCESS_STAGE_OPTIONS`): Added optional `helperName`, team entry interface, and shared 4 process options (`Primer`, `Basecoat`, `Topcoat / Clear Coat`, `Full Coating System`).
    - `src/portal/context/PortalStoreContext.tsx` (`createPainterAssignmentsBatch`): Supports multi-painter `painterEntries` with `helperName` & per-painter `boothNumber`/`processStage` while splitting target qty across painters so Master Balance and Floor Demand MRNs never double-count.
    - `src/portal/components/DailyAssignmentModal.tsx` (`PainterDraftRow`, `handleAddPainterRow`, search `PAINTERS & PROCESS`): Replaced the 2-column Painter/Booth box with a spreadsheet-style inline table matching Models & Colour Splits (`SR`, `PAINTER *`, `HELPER`, `BOOTH NO. *`, `PROCESS *`, `DEL`) + `Add Painter` pill button and matching mobile cards.
    - `src/portal/components/JobCardModal.tsx` & `src/portal/views/JobCardsView.tsx`: Displayed helper/process metadata in Painter Details header and multi-painter toast feedback.
  - Status: Done (verified `npm run lint`, diff check, and `npm run build` in `30.90s`).

- 2026-12-24: Self-Learning Colour Shades Directory & Live Top-Ranked Colour Search (`PortalStoreContext.tsx`, `portalTypes.ts`, `TypeableDropdown.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx` (`learnedColors`, `learnColorShades`, `pk_learned_colors`): Added synced persistent self-learning colour shade store (`localStorage` + Supabase `syncState`/`commitRemoteKey`) fed automatically whenever Job Cards or Painter Assignments save custom shades.
    - `src/portal/types/portalTypes.ts` (`COMMON_COATING_COLOR_SHADES`, `buildColorShadeOptions`): Added 112 PaintKing / OEM colour shades across all colour families merged with synced `learnedColors`, Job Card, and historical assignment shades.
    - `src/portal/components/TypeableDropdown.tsx` (`inlineCell`, relevance ranking): Fixed filtering so exact-word typing stays filtered and sorted (`exact -> prefix -> word-start -> substring`) inside inline table cells.
    - `src/portal/components/DailyAssignmentModal.tsx` (`colorShadeOptions`, `learnColorShades`): Wired self-learned + standard colour presets into `COLOUR *` dropdowns (desktop + mobile) and triggered `learnColorShades` on submission.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-24: Common Colour Shade Dropdown Presets in Assign Painter Table (`portalTypes.ts`, `TypeableDropdown.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`COMMON_COATING_COLOR_SHADES`, `buildColorShadeOptions`): Added 100+ PaintKing / OEM colour shades across all families (Browns, Greys, Blacks, Whites, Silvers, Bronzes, Blues, Greens, Reds, Yellows, Purples, Clears) merged with historical Job Card and assignment colours.
    - `src/portal/components/TypeableDropdown.tsx` (`inlineCell`, relevance ranking): Added flat borderless inline spreadsheet-cell trigger mode, kept live filtering active while typing even when matching an exact item, and ranked exact/prefix/word-start matches at the top.
    - `src/portal/components/DailyAssignmentModal.tsx` (`colorShadeOptions`, search `Common Colour Shades`): Replaced plain `COLOUR *` inputs (desktop inline table cell and mobile card) with `<TypeableDropdown>` showing 1-click colour presets while allowing custom shades.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-24: Disable Zero-Balance Model Selection & Prevent Adding Exhausted Models (`PKDropdown.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/components/PKDropdown.tsx` (`disabled` on `PKDropdownOption`): Disabled selection, muted visuals (`opacity-45 cursor-not-allowed`), and blocked `onChange` clicks for disabled options.
    - `src/portal/components/DailyAssignmentModal.tsx` (`getModelOptionsForRow`, `addableParts`, `hasAddableModel`): Disabled any model with `0 Bal` in the row dropdown, guarded `handleModelRowPartChange` / `handleAddModelRow` from adding or switching into `0`-balance models, and disabled `Add Model` when no models remain.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`).

- 2026-12-24: Waterfall Remaining Balance, Remove Split Action & Widen Model Column (`PKDropdown.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/components/PKDropdown.tsx` (`inlineCell`): Added borderless inline spreadsheet-cell trigger variant that wraps long model labels cleanly and hides redundant pill badges in inline cells.
    - `src/portal/components/DailyAssignmentModal.tsx` (`getRemainingBeforeRowIndex`, `clampRowsWaterfall`, search `MODEL / SUBSTRATE`): Switched `BAL` to sequential top-to-bottom waterfall calculation (subtracting only prior rows and clamping downstream rows), removed `Split` (`handleSplitRowColour`), kept delete-only (`DEL`, `w-[7%]`), and expanded `MODEL / SUBSTRATE` to `w-[46%]`.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-24: FIFO GRN Chemical Dropdown, Direct Floor Assign Routing & Top-Priority Stock Ledger Sorting (`portalTypes.ts`, `TypeableDropdown.tsx`, `DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `PortalStoreContext.tsx`, `BatchLedger.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`buildPainterChemicalOptions`, `PainterDailyMaterialAllocation`, `RequisitionLineItem`, search `GRN_FIFO`): Sorted accepted plant-scoped `COMPANY_CONSUMABLE` GRN lots by FIFO (oldest `receivedDate` -> `expiryDate` -> `grnNo`) at the top with full lot details (`FIFO #1`, GRN No, Date, Lot, Balance) followed by non-GRN `DIRECT_FLOOR` vendor materials.
    - `src/portal/components/TypeableDropdown.tsx`, `DailyAssignmentModal.tsx`, `JobCardModal.tsx` (`selectedOptionId`, `isDirectFloorAssign`, `chemSelectedGrn`): Preserved lot identity (`stockBatchId`, `sourceGrnNo`, `batchNumber`) on GRN picks, marked non-GRN/custom entries as `Direct Assign • No Store Request`, rendered Direct Floor chemicals cleanly on Painter Details without creating pending Store lines, and kept user-selected `Type` untouched.
    - `src/portal/context/PortalStoreContext.tsx` (`buildConsolidatedFloorDemand`, `upsertPendingFloorDemand`, `requestAssignmentChemicals`, `addTargetToPainterAssignment`): Routed ONLY GRN-linked chemicals (and Customer pcs) to Store MRNs with `sourceBatchId`/`sourceGrnNo` and refreshed `requestedAt` timestamps, while keeping Direct Floor chemicals strictly on the floor card.
    - `src/portal/components/BatchLedger.tsx` (`computeGroupFloorDemandMap`, `parseMrnRequestTimestamp`, `displayGroups`): Strictly matched explicit GRN lot demands to exact GRN `StockBatch` rows, floated groups with `totalDemandQty > 0` to row #1 sorted by newest request descending, and restored normal order automatically once issued.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-23: Flat All-Vendor Chemical Material Dropdown Without Category/Vendor Lock (`portalTypes.ts`, `TypeableDropdown.tsx`, `DailyAssignmentModal.tsx`, `JobCardModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`buildPainterChemicalOptions`, `PainterChemicalCatalogOption`, search `buildPainterChemicalOptions`): Compiled deduplicated flat list of materials across all `finalisedVendors` (all plants) plus `COMPANY_CONSUMABLE` `stockBatches` without guessing categories or displaying vendor-wise headers.
    - `src/portal/components/TypeableDropdown.tsx` (`TypeableDropdown`, `isFiltering`, `expandToScope`): Portaled dropdown menu to `document.body` at `z-[99999]` across `[data-pk-dropdown-scope]` width, always showing all materials on open/focus and filtering live once typed.
    - `src/portal/components/DailyAssignmentModal.tsx` & `src/portal/components/JobCardModal.tsx` (`chemicalCatalogOptions`, search `chemicalCatalogOptions`): Wired `<TypeableDropdown>` into Step 2 `Chemical / Paint Name *`, `Add Target`, and `Add Chemical` while leaving the user-selected `Type` category untouched.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, `git diff --check`, and `npm run build`).

- 2026-12-23: Standardize Painter Chemical Types (`PAINT`, `THINNER`, `HARDNER`, `PRIMER`, `LEQUER`, `CUBIC FILM ROLE`) (`portalTypes.ts`, `DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `PortalStoreContext.tsx`, `BatchLedger.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`PAINTER_CHEMICAL_TYPE_OPTIONS`, `PainterChemicalType`, search `CUBIC FILM ROLE`): Defined the exact 6 chemical types (`PAINT`, `THINNER`, `HARDNER`, `PRIMER`, `LEQUER`, `CUBIC FILM ROLE`) while keeping `PainterMaterialTypeValue` backward-compatible with legacy stored records.
    - `src/portal/components/DailyAssignmentModal.tsx`, `src/portal/components/JobCardModal.tsx`, `src/portal/context/PortalStoreContext.tsx`, `src/portal/components/BatchLedger.tsx`, `src/portal/utils/pdfStandardHeader.ts`: Updated all Type dropdowns, quick presets, auto-estimate defaults, and stock/PDF type mappers strictly to those 6 options.
  - Status: Done (verified `npm run lint`, `git diff --check`, and `npm run build`).

- 2026-12-23: Portal Top-Layer & Full-Form-Width Dropdown Menu (`PKDropdown.tsx`, `DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/components/PKDropdown.tsx` (`PKDropdown`, `expandToScope`): Portaled dropdown menu to `document.body` at `z-[99999]` with upward/downward viewport flip so parent modal/scroll containers never clip it, and added optional `expandToScope` anchoring to `[data-pk-dropdown-scope]` for full form width and wrapping option labels.
    - `src/portal/components/DailyAssignmentModal.tsx` (`data-pk-dropdown-scope`): Added dropdown scope wrapper and `expandToScope` on the Model selector so long part descriptions display across the full form width above the modal footer.
  - Status: Done (verified `npm run lint`, `git diff --check src/portal/components/PKDropdown.tsx src/portal/components/DailyAssignmentModal.tsx`, and `npm run build`).

- 2026-12-23: Super Admin Delete for Painter Jobs & Fix Step 1 Auto-Submit Bug (`DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `PortalStoreContext.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` (`handleConfirmAssign`, search `btn-next-chemicals`): Prevented clicking `Next: Chemicals` on Step 1 from triggering form submission by giving Step 1/Step 2 buttons distinct React `key`s, switching Step 2 Assign CTA to `type="button" onClick={handleConfirmAssign}`, and guarding `onSubmit`.
    - `src/portal/context/PortalStoreContext.tsx` (`superAdminDeleteRecord`, case `PAINTER_ASSIGNMENT`): Upgraded cascade deletion to support single or comma-separated assignment IDs, pruning matching assignments, material logs, pending Store MRNs, job card progress logs & good/scrap totals, and packing slips.
    - `src/portal/components/JobCardModal.tsx` (`openSuperAdminDeleteConfirm`): Added `SUPER_ADMIN`-only delete actions on Painter Shifts rows (desktop + mobile), `Assigned Materials & Targets` rows (desktop + mobile with spacious `overflow-x-auto` table columns so `Locked`/`Update` + `Trash` never clip), and the `View Details` modal footer.
  - Status: Done (verified `npm run lint`, `git diff --check`, and `npm run build`).

- 2026-12-23: Redesign Assign Painter Modal (`DailyAssignmentModal.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` (`DailyAssignmentModal`, search `Assign Painter Target`): Converted full-screen desktop layout into centered popup (`sm:max-w-3xl`, full-screen `<640px` only), consolidated 3 steps into 2 steps (`1. Painter & Models` -> `2. Chemicals (Optional)`), removed redundant right `Live Allocation Ledger` sidebar, duplicate `Quick Add` model chip cloud, duplicate error banners, and green/rose styling while fixing `formatPainterName` and `formatDateDDMMYYYY` formatting.
  - Status: Done (verified `npm run lint`, `git diff --check src/portal/components/DailyAssignmentModal.tsx`, and `npm run build`).

- 2026-12-23: Consolidated Painter Shift Grouping + Assigned Materials & Targets Table (`JobCardModal.tsx`)
  - Files touched:
    - `src/portal/components/JobCardModal.tsx` (`groupShiftsByPainterDate`, `Assigned Materials & Targets`, `handleSelectStage`, search `Assigned Materials &amp; Targets`): Grouped Painter Shifts list rows by `(painterName, assignmentDate)`, streamlined the `View Details` header to `JC No • Date • Booth`, painter serif title, and `% Done` pill, placed `Production Quantity & EOD` at the top, added per-row `Update` / `Done` / `Locked` actions on `Assigned Materials & Targets`, converted `Activity Logs` to a 4-column table (`DATE & TIME` stacked, `MODEL / COATING`, `OUTPUT`, `BY` w-25%), and replaced green/red colors inside the `View Details` modal with Champagne Gold & neutral charcoal tokens.
  - Status: Done (verified `npm run lint` and `git diff --check src/portal/components/JobCardModal.tsx`).

- 2026-12-23: Hide Painter Codes & Clean Master Job Card Execution Modal (`portalAuth.ts`, `JobCardsView.tsx`, `JobCardModal.tsx`, fleet & QA files)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`formatPainterName`, search `formatPainterName`): Added shared formatter stripping parenthesized painter codes like `(04)` / `(P1)` from stored painter names while preserving underlying storage matching keys.
    - Updated `PainterConfigModal.tsx`, `JobCardsView.tsx` (made `In-Process Quality Gates` FPA/IPQC pills static non-clickable badges and removed dead `BalanceReturnModal` state), `JobCardModal.tsx` (removed duplicate `Work Order Metadata & Part Breakdown`, `Total Materials & Chemicals Consumed`, and `Return Leftover` / `BalanceReturnModal` flow; replaced `Order Summary` `Delayed` pill with `Deadline: DD-MM-YYYY`; simplified Painter Shifts table/cards; redesigned Painter Shift `View Details` popup to editorial hero banner + flat segmented KPI bar + bordered Materials table & Activity Logs timeline), `BoothPainterFleetPanel.tsx`, `DailyAssignmentModal.tsx`, `ReassignPainterModal.tsx`, `ShiftCloseModal.tsx`, `PainterWorkspaceView.tsx`, `PainterDetailProfileView.tsx`, `IssueWizardModal.tsx`, `BalanceReturnModal.tsx`, `QAView.tsx`, and `pdfStandardHeader.ts`.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, and `npm run build`).

- 2026-12-23: Master Job Card View Details (`Achieved Qty` Column + Minimal 1-Line Active Painter Tasks) (`JobCardsView.tsx`)
  - Files touched:
    - `src/portal/views/JobCardsView.tsx` (`selectedPriorityForView`, search `ACHIEVED QTY`): Added `ACHIEVED QTY` column alongside `TARGET QTY` on the `Parts & Substrates` table & mobile cards (aggregated per part from `jcAllAssignments`), aligned the table totals footer directly under `TARGET QTY` and `ACHIEVED QTY`, framed `In-Process Quality Gates`, and simplified `Active Painter Tasks` to a clean single-line 3-column quick-detail table (`PAINTER`, `MODEL`, `DONE / TARGET`) + compact 2-line mobile cards without `PDF`/`Reassign` buttons or assignment ID/booth clutter.
  - Status: Done (verified `npm run lint`, `npx tsc --noEmit`, and `git diff --check`).

- 2026-12-23: Replace Hardcoded Role/Approver Names with Active User Identity (`portalAuth.ts`, `QAView.tsx`, `StoresView.tsx`, `CreateGRNModal.tsx`, `OfficialGRNDocument.tsx`, `GatePassView.tsx`, `pdfStandardHeader.ts`, modals/context)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`resolveSignerName`, `LEGACY_PLACEHOLDER_SIGNERS`, search `resolveSignerName`): Added shared sanitizer stripping hardcoded demo placeholders (`Sanjay Rawat (Production Manager)`, `Manoj Tiwari`, `Vikram Patel`, `Rajesh Nair`, `Amit Verma`, `Satish Sharma`, `Deepak Joshi`, etc.) in favor of the actual recorded operator or active `currentUser.name`.
    - `src/portal/views/QAView.tsx`, `src/portal/views/StoresView.tsx`, `src/portal/components/CreateGRNModal.tsx`, `src/portal/components/OfficialGRNDocument.tsx`, `src/portal/views/GatePassView.tsx`, `src/portal/utils/pdfStandardHeader.ts`, `src/portal/components/IssueWizardModal.tsx`, `BalanceReturnModal.tsx`, `BatchLedger.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `JobCardModal.tsx`, `UniversalJobModal.tsx`, `JobCardsView.tsx`, `ProductionOfferingView.tsx`, `Capa8DView.tsx`, `PortalStoreContext.tsx`: Replaced hardcoded approver/inspector/store defaults with `currentUser.name` and wrapped UI signoffs + PDFs in `resolveSignerName(...)`.
  - Status: Verified `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-23: Standardize GRN Acceptance Modal, Minimal Floor Dispatch Logs & Rename `Production & QA` (`CreateGRNModal.tsx`, `BatchLedger.tsx`, `PortalSidebar.tsx`, `portalAuth.ts`)
  - Files touched:
    - `src/portal/components/CreateGRNModal.tsx` (search `Goods Receipt Note (GRN) Acceptance`): Standardized onto PaintKing popup shell (`createPortal`, scroll lock, minimal sticky header with `{grnNo}`, right-aligned sticky footer), 2-zone Hero + Metadata summary (`IQC Reference`), clean Stock-Ledger-style table (`#`, `MATERIAL / ITEM`, `CHALLAN / IQC OK`, `RECEIVED QTY *`, `STATUS`) with charcoal/champagne palette, and full-width `Intake Remarks (Optional)` (auto `storeIncharge` from logged-in user).
    - `src/portal/components/BatchLedger.tsx` (search `Floor Dispatch Logs`): Simplified `Floor Dispatch Logs` inside Stock Ledger View Details modal to match the clean upper table (`DATE`, `JOB CARD`, `MODEL / MATERIAL`, `ISSUED`, `BALANCE`, 1 clean value per cell) + minimal 2-line mobile rows so every issue appends neatly line by line.
    - `src/portal/components/PortalSidebar.tsx` & `src/portal/utils/portalAuth.ts` (search `Production & QA`): Renamed `Job Cards & Batches` (`jobcards`) to `Production & QA` in left sidebar, tab labels, and module catalog.
  - Status: Verified `npm run lint` (`0` errors), `git diff --check`, and `npm run build`; pushed to `main`.

- 2026-12-23: Fix Material Request Creation & Stock Ledger Floor Demand Matching (`DailyAssignmentModal.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`, `PortalStoreContext.tsx`, `BatchLedger.tsx`)
  - Files touched:
    - `src/portal/components/DailyAssignmentModal.tsx` & `src/portal/components/JobCardModal.tsx` (search `safePainters`, `Assign Vendor Materials`): Added store painter/booth fallback for plants without local painters, synced modal selections on open, surfaced validation errors in sticky footer, and allowed Customer-only Floor Demand submission without blocking on empty Vendor chemicals.
    - `src/portal/views/JobCardsView.tsx` & `src/portal/context/PortalStoreContext.tsx` (`handleRequisitionSubmit`, `createMaterialRequisition`, `upsertPendingFloorDemand`, `issueMaterialRequisitionWithBatches`, search `Request Material`, `concretePlant`): Added visible `Request Material` trigger in `Store Demands`, resolved concrete `plant` (never `'ALL'`) and `sourceGrnNo` on all MRNs, and preserved Customer `sourceGrnNo` across multi-stage partial issues.
    - `src/portal/components/BatchLedger.tsx` (`computeGroupFloorDemandMap`, `handleSendToFloor`, `normalizeConsumableType`, search `normalizeConsumableType`): Fixed synthetic code & `-01`/`-02` suffix mismatches, added normalized Vendor consumable matching, and aggregated `batchLines` per `requisitionLineId` on dispatch.
  - Status: Verified with `npm run lint` (`0` errors), `git diff --check`, and `npm run build` (`16.84s`).

- 2026-12-23: Restrict Floor Demand Creation Strictly to Painter Assignment (`PortalStoreContext.tsx`, `BatchLedger.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx` (`addJobCard`, `upsertPendingFloorDemand`, search `PAINTER_ALLOCATION`): Removed `ensureJobCardLaunchRequest` so setting Priority / Deadline from Executive Cockpit no longer raises a Floor Demand for total inward material; Floor Demands (`MRN`) are raised strictly when Painter(s) are assigned (`createPainterAssignmentsBatch`), and any stale unallocated `JOB_CARD_LAUNCH` MRNs in `localStorage` / `pk_portal_state` are automatically filtered out.
    - `src/portal/components/BatchLedger.tsx` & `src/portal/views/StoresView.tsx` (`computeGroupFloorDemandMap`, `pendingFloorDemands`, search `JOB_CARD_LAUNCH`): Added guard excluding any unallocated `JOB_CARD_LAUNCH` MRNs without `painterDemands`.
  - Status: Verified with `npm run lint` (`0` errors), `git diff --check`, and `npm run build` (`18.24s`).

- 2026-12-23: Read-Only `ISSUE` Numbers, Inline `FLOOR DEMAND` Column, `Send to Floor` & Live `Floor Dispatch Logs` in `Stock Ledger` (`BatchLedger.tsx`, `RecordDetailsModal.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/components/BatchLedger.tsx` & `src/portal/components/RecordDetailsModal.tsx` (`computeGroupFloorDemandMap`, `handleSendToFloor`, `Floor Dispatch Logs`, search `Send to Floor`): Added `FLOOR DEMAND` column on `In Stock` rows/mobile cards (both Customer & Vendor); inside `View Details`, displays read-only `ISSUE` quantities from the active demand (no editable inputs), one-click `Send to Floor` button (`issueMaterialRequisitionWithBatches`), stays open, and updates `Floor Dispatch Logs` live below.
    - `src/portal/views/StoresView.tsx` (`LedgerModeKey`, search `showFloorDemandColumn`): Removed `Job Card Requests` and `Issue Slips` sub-tabs from `Stock Ledger` (keeping `In Stock` + `Exhausted` only) with `Has Floor Demand (>0)` filter support.
  - Status: Verified with `npm run lint` (`0` errors), `git diff --check`, and `npm run build` (`17.20s`).

- 2026-12-23: Unify `Stock & Issues` into `Stock Ledger` + Auto-Raise Job Card Requests + Dual Customer/Vendor Assignment (`portalAuth.ts`, `PortalSidebar.tsx`, `StaffWorkflowBar.tsx`, `portalTypes.ts`, `PortalStoreContext.tsx`, `BatchLedger.tsx`, `IssueWizardModal.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts`, `src/portal/components/PortalSidebar.tsx`, `src/portal/components/StaffWorkflowBar.tsx` (search `JC_REQUESTS`, `stores:stock_ledger`): Removed `stores:stock_issues` / `Stock & Issues` tab and normalized legacy user permissions onto `stores:stock_ledger`.
    - `src/portal/types/portalTypes.ts`, `src/portal/context/PortalStoreContext.tsx` (`ensureJobCardLaunchRequest`, `upsertPendingFloorDemand`, `issueMaterialRequisitionWithBatches`, search `ensureJobCardLaunchRequest`): Auto-raises `Pending Store Issue` MRN on Master Job Card creation, reconciles painter/chemical updates without duplicate MRNs, persists Store-added Customer/Vendor lines, and routes MRN notifications to `stores` / `JC_REQUESTS`.
    - `src/portal/views/StoresView.tsx`, `src/portal/components/BatchLedger.tsx`, `src/portal/components/IssueWizardModal.tsx` (`ledgerViewMode`, `handleOpenAssignStockGroup`, `handleAddStoreAssignedBatch`, search `Job Card Requests`): Consolidated `In Stock`, `Exhausted`, `Job Card Requests`, and `Issue Slips` inside `Stock Ledger`; added `Assign` on Customer & Vendor stock rows and inline Customer/Vendor stock picker inside `IssueWizardModal`.
  - Status: Verified with `npm run lint` (`0` errors), `git diff --check`, and `npm run build` (`19.35s`).

- 2026-12-22: IQC Per-Model Sampling Breakdown & Total Inward Coverage % (`portalTypes.ts`, `QAView.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`IQCVerifiedItem.samplingPercentage`, `computeIqcSamplingSummary`, `formatIqcPercent`, search `computeIqcSamplingSummary`): Added shared sampling math computing per-model & consolidated Sampled vs Total Inward % cleanly across Step 2, View Details, and PDF.
    - `src/portal/views/QAView.tsx` (`renderIqcAspectsBreakdown`, `renderIqcSamplingBreakdownTable`, `handleItemSamplingChange`, `handleMasterIqcSubmit`, `selectedIqcReportForView`, search `renderIqcAspectsBreakdown`): Added Step 2 live overall Inward Checked % bar + per-model `% Chk` pill, persisted `samplePercentage` & `samplingPercentage`, redesigned the `7 Core Quality Parameters & Inspection Aspects` section inside View Details (proportional `table-fixed` 2-line Parameter+Method, Impact/Result status pills, non-overflowing wrapped Observations, + mobile cards), and added `Sampling Breakdown & Inward Coverage` table + mobile cards inside View Details modal.
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardIQCPdf`, search `SAMPLING QUANTITY & INWARD COVERAGE BREAKDOWN`): Upgraded IQC PDF Table 3 to include `INWARD`, `SAMPLE (CHK %)`, and always render consolidated `TOTAL (N MODELS)` coverage % + per-row page-break pagination for 10+ models.
  - Status: Verified `npm run lint` (`0` errors), `npm run build` (`8.29s`), `git diff --check`, and Vite SSR sampling math assertions (`10-model` & `1-model`).

- 2026-12-22: Modern Staff Profile Popup + Persistent Presence Dismissal & Geofenced Mobile Push Alerts (`StaffWorkflowBar.tsx`, `PortalApp.tsx`, `geofenceService.ts`, `pushNotifications.ts`, `push-notify/index.ts`)
  - Files touched:
    - `src/portal/components/StaffWorkflowBar.tsx` (`renderProfileDetailsContent`, search `Flat Modern Identity Header`): Replaced nested cream boxes and duplicate welcome heading with a flush white editorial header + edge-to-edge fog `Notifications` section (`bg-[#fafafb]`) across desktop popover and mobile full-screen sheet.
    - `src/portal/services/geofenceService.ts` (`checkDeviceAtPaintKingOffice`, search `checkDeviceAtPaintKingOffice`): Added cached GPS permission + PaintKing unit perimeter verification helper (`effectiveRadius = max(radiusMeters, 150)`) so employees at home or without location permission never trigger Punch-IN alerts.
    - `src/portal/PortalApp.tsx` (`handleDismissPresenceWarning`, `visiblePresenceWarning`, `readLocalDismissedPresenceSig`, search `pk_presence_dismiss_`): Fixed dismissal bug where `setDismissedPresenceBanner(false)` reset on every `activeTab` change/reload; persists dismissal per IST date + user + status in `localStorage` and Supabase `pk_portal_state`, checks `checkDeviceAtPaintKingOffice` on open/tab-switch/`visibilitychange`, and only alerts when in-office with missing attendance.
    - `src/portal/utils/pushNotifications.ts`, `supabase/functions/push-notify/index.ts` (`dispatchPresenceSelfPushNotification`, `notify_presence_self`, `buildPresencePushPayload`, search `inOfficeVerified`): Sends once-per-day WhatsApp-style Web Push alerts (`Face Punch IN Pending` / `Marked On Leave Today`) to the employee's subscribed mobile/desktop devices ONLY when `inOfficeVerified === true` (removed blind cron broadcast for home/off-site users).
  - Status: Verified `npm run lint` (`0` errors) and `npm run build` (`8.67s`); deployed `push-notify` and pushed to `main`.

- 2026-12-22: Staff Top Workflow Bar + Minimal Slide-Collapsible Welcome Sidebar (`portalAuth.ts`, `PortalSidebar.tsx`, `StaffWorkflowBar.tsx`, `PortalApp.tsx`, module views)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`STAFF_WORKFLOW_CATALOG`, `isStaffWorkflowMode`, `getOrderedWorkflowTasksForUser`, `findActiveWorkflowTask`, search `STAFF_WORKFLOW_CATALOG`): Added canonical factory-sequence task ordering and strict role guard (`SUPER_ADMIN`, `DIRECTOR`, `PLANT_HEAD` keep full sidebar; `isTerminalOnlyKioskUser` stays locked kiosk; all other staff roles enter Staff Top Workflow Bar mode).
    - `src/portal/components/StaffWorkflowBar.tsx`, `src/portal/components/PortalSidebar.tsx`, `src/portal/PortalApp.tsx`: Removed left sidebar & `Main Website` link entirely for staff mode; replaced with slim 1-row top header (`h-8 sm:h-9` PaintKing Logo on left, Profile avatar button with top-right notification badge on right), horizontal sequence task pills on main canvas (`StaffWorkflowTabs`), and responsive profile + notifications details (`fixed inset-0` full-screen mobile portal `<640px`, compact anchored popover `>=640px`), while keeping `SUPER_ADMIN`, `DIRECTOR`, and `PLANT_HEAD` on the full executive sidebar layout and restricting `calibration` to `SUPER_ADMIN`.
  - Status: Pushed to `main` (`c561312`).

- 2026-12-22: Remove Vehicles (`GATE_PASS`) Tab from Inward and Outward (`GatePassView.tsx`, `PortalSidebar.tsx`, `portalAuth.ts`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`MODULE_SUB_OPTIONS.gatepass`, search `gatepass:outward`): Removed `gatepass:vehicles` (`GATE_PASS`) sub-option and updated `gatepass` catalog description.
    - `src/portal/components/PortalSidebar.tsx` (`navItems`, search `gatepass`): Removed `Vehicle Log` (`GATE_PASS`) sidebar sub-item under `Inward and Outward`.
    - `src/portal/views/GatePassView.tsx` (`GateTabKey`, search `allowedGateTabs`): Removed `Vehicles` tab button, `GATE_PASS` tab state/filters, and `TAB 3: VEHICLE GATE PASSES` view while preserving `Inwards` and `Outwards`.
  - Status: Verified with `npm run lint`.

- 2026-12-22: Relocate Booth & Painter Fleet and Final Parties into Executive Cockpit + Unified Sub-Tab Toolbars (`DashboardView`, `portalAuth`, `PortalSidebar`, `JobCardsView`, `BoothPainterFleetPanel`, `FinalPartiesPanel`, `FinalPartyCatalogModal`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`MODULE_SUB_OPTIONS.dashboard`, search `dashboard:final_parties`): Added `dashboard:operations`, `dashboard:booth_fleet`, and `dashboard:final_parties` sub-options under Executive Cockpit (`dashboard`) and removed `jobcards:booth_fleet` and `gatepass:vendors` from `jobcards`/`gatepass`.
    - `src/portal/components/PortalSidebar.tsx` (`navItems`, search `BOOTH_FLEET`): Moved `Booth & Painter Fleet` and `Final Parties` sub-links under `Executive Cockpit` (`dashboard`) and removed them from `Job Cards & Batches` and `Inward and Outward`.
    - `src/portal/components/BoothPainterFleetPanel.tsx`, `src/portal/components/FinalPartiesPanel.tsx`, `src/portal/components/FinalPartyCatalogModal.tsx`: Extracted full `Booth & Painter Fleet` (Spray Booths + Floor Painters) and `Final Parties` (Customer + Vendor + shared `FinalPartyCatalogModal`) panels with unified segmented pill toolbars.
    - `src/portal/views/DashboardView.tsx`, `src/portal/views/JobCardsView.tsx`, `src/portal/views/GatePassView.tsx`, `src/portal/views/PainterWorkspaceView.tsx`: Added `Operations | Booth & Painter Fleet | Final Parties` module pills to Executive Cockpit (`DashboardView`), unified sub-tab toolbars across Operations & JobCards (`Master Job Cards` + `Store Demands`), removed relocated tabs from `JobCardsView` & `GatePassView`, and preserved quick `+ Add Customer`/`+ Add Vendor` shortcut in Gate Inward via shared `FinalPartyCatalogModal`.
  - Status: Verified with `npm run lint` and `npm run build` (`9.51s`), rebased onto `3af19e1`, and pushed to `main`.

- 2026-12-22: Rename Gate Pass Security Tab to Inward and Outward (`PortalSidebar.tsx`, `portalAuth.ts`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`TAB_LABELS.gatepass`, `navItems`, search `Inward and Outward`): Renamed `Gate Pass Security` / `Gate Security & Inward` to `Inward and Outward`.
    - `src/portal/utils/portalAuth.ts` (`ERP_MODULE_CATALOG`, search `PK-ADM-GTP-001`): Renamed `gatepass` module label to `Inward and Outward`.
  - Status: Merged via `origin/main` (`3af19e1`).

- 2026-12-22: Zero-Admin Face Kiosk Mode (Pure Video Screen, Zero Buttons/PiP) + Windows Setup Kit (`portalAuth.ts`, `PortalApp.tsx`, `HRSuiteView.tsx`, `HRAttendanceTerminal.tsx`, `scripts/kiosk-setup/*`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`isTerminalOnlyKioskUser`, search `isTerminalOnlyKioskUser`): Treats `hr_leave:terminal`-only permissions (with or without parent `hr_leave`) as strict Zero-Admin Kiosk sessions.
    - `src/portal/PortalApp.tsx` (`isKioskOnlySession`, search `kiosk-terminal`): Hides sidebar, header, presence warning, and all non-kiosk routes when signed into a terminal-only account so Admin ERP is unreachable from Kiosk.
    - `src/portal/views/HRSuiteView.tsx` & `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`kioskOnlyLocked`, `canManageKiosk`, `cameraRetryTick`, search `disablePictureInPicture`): Strips all top HUD buttons/badges (no `Admin Login`, no `Exit`, no clock/settings) when `kioskOnlyLocked` is true and adds `disablePictureInPicture`, `disableRemotePlayback`, and `pointer-events-none` on `<video>` to eliminate Edge hover PiP/Enhance overlays while preserving face detection + punch confirmation.
    - `scripts/kiosk-setup/` (`Setup-Attendance-Kiosk.ps1`, `Remove-Attendance-Kiosk.ps1`, `Setup-Kiosk.bat`, search `PaintKing_Kiosk_Night_Shutdown`): Passwordless/PIN (`4545`) `AttendanceKiosk` Standard User + persistent Edge `--app --start-fullscreen` watchdog (removed `--use-fake-ui-for-media-stream` to clear Edge unsupported flag banner while keeping pre-seeded webcam `Preferences` + `VideoCaptureAllowedUrls`) + `22:00` nightly shutdown (`/t 10`, `-StartWhenAvailable` removed so missed 10 PM shutdowns never fire at 8:30 AM boot).
  - Status: PowerShell AST verified (`0` errors); user must re-run `Setup-Kiosk.bat` (Run as administrator) once to update `C:\ProgramData\PaintKingKiosk\launch_kiosk.ps1` and `PaintKing_Kiosk_Night_Shutdown`.

- 2026-12-21: Fix Customer Inward Auto-Submitting on Step 1 "Next" Click + Sync 61 Spectrum Substrates (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`handleStep1Next`, `handleInwardSubmit`, `inwardStep`, search `inward-step1-next`): Fixed React 19 DOM node reuse where clicking Step 1 `<button type="button">` (`Next: Materials`) updated `inwardStep` to `2` in-place and mutated that same button into `<button type="submit">` mid-click (causing Customer inwards with pre-filled `firstMat` to immediately submit and close before showing Step 2, while Vendor stopped on `missingBatch`). Added distinct React `key`s (`inward-step1-*` vs `inward-step2-*`), guarded `handleInwardSubmit` to return to `handleStep1Next()` whenever `inwardStep !== 2`, and preserved Customer `firstMat.itemCode`.
  - Live Data: Updated Supabase `pk_finalised_customers` (`CUS-1797406148664-516` • `Spectrum Electrical Industries Ltd`, `Mumbai`) with 61 substrates (`56` with `Item code`) from `Spectrum stock statement ( SONY ) (1).xlsx`.
  - Status: Verified `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-17: Mumbai Excel Vendors/Chemicals Seed + 5 Chemical Types + Customer Item Code vs Vendor Batch No. (`portalTypes.ts`, `mockInitialData.ts`, `PortalStoreContext.tsx`, `GatePassView.tsx`, `CreateGRNModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`CHEMICAL_TYPE_OPTIONS`, `MATERIAL_TYPE_OPTIONS`, `getMaterialTypeLabel`, search `CHEMICAL_TYPE_OPTIONS`): Restricted chemical classifications strictly to 5 types (`Paint`, `Thinner`, `Hardener`, `Primer`, `Lacquer`).
    - `src/portal/data/mockInitialData.ts` & `src/portal/context/PortalStoreContext.tsx` (`INITIAL_FINALISED_VENDORS`, `mergeSeededVendorsByPlant`, `VENDOR_SEED_KEY`, search `pk_vendor_seed_mumbai_excel_v1`): Seeded all Mumbai vendors & their approved chemicals from `PAINTKING VENDOR.xlsx` (SBL Specialty Coatings, Prime Surface Coatings, JP Paints, Baahu Chem, Harlequin Paints, plus `MARK COATINGS` for Mumbai) with non-destructive alias-aware material merge.
    - `src/portal/views/GatePassView.tsx` & `src/portal/components/CreateGRNModal.tsx` (search `isVendorInward`, `CHEMICAL_TYPE_OPTIONS`): Enforced Customer Material -> `Item Code` vs Vendor Chemical -> `Batch No.` across Vendor/Customer catalog modals, New Inward Step 2, Edit Inward, View Details, and GRN auto-population.
  - Status: Running `npm run lint` and `npm run build`.

- 2026-12-17: Unify Job Card Single View, 1-Item Part Breakdown Table & Detailed Materials List (`JobCardModal.tsx`)
  - Files touched:
    - `src/portal/components/JobCardModal.tsx` (`breakdownParts`, `UnifiedChemRow`, `unifiedChemRows`, `openPainterDetailsModal`, search `UnifiedChemRow`): Unified opened Job Card (`+ Assign Painter`, `View Details` modal on desktop/mobile), unified Section 2 `Part Breakdown` to always render the full 5-column desktop table & mobile cards even for 1-part job cards, increased KPI number typography, removed duplicate modal footer part label, and redesigned `Materials & Chemicals` inside the Painter Details Modal as clean structured detailed cards showing separate `Material Name` + category badge, custody status pill, 4-tile spec strip (`Issued Qty`, `Batch / Lot`, `Store MRN`, `Issue Slip (MIN)`), and subtle `Date` / `Net Used` / `Returned` / `Custody` metadata row.
  - Status: Verified with `npm run lint`, `git diff --check`, and `npm run build` (ready for user review before push).

- 2026-12-16: Calibrate Duplicate Face Guard Thresholds (`faceRecognitionService.ts`, `HREnrollFaceModal.tsx`, `self-enroll/index.ts`)
  - Files touched:
    - `src/portal/services/faceRecognitionService.ts` (`checkDuplicateFace`, search `checkDuplicateFace`): Raised 512-D duplicate threshold from `0.35 && 0.30` (which let distance `0.4331` between Avinash & Aditya slip through) to calibrated `0.58` (`masterDist <= 0.58 || minVectorDist <= 0.54`, empirical distinct-staff minimum is `1.0155`), keeping `<= 0.45` cap for 128-D descriptors.
    - `src/portal/modules/hr/HREnrollFaceModal.tsx` (`handleCapturePose`, `finalizeEnrollment`, `handleForceReassignToCurrent`, search `0.58`): Updated Step 1 and final master-vector duplicate gates to `0.58` and fixed override continuation when triggered at `finalizeEnrollment`.
    - `supabase/functions/self-enroll/index.ts` (`findMatchingEmployee`, search `0.58`): Aligned server-side duplicate check threshold to `0.58` with dimension matching.
  - Status: Deploying `self-enroll` Edge Function and verifying `npm run lint` + `npm run build`.

- 2026-12-16: Fix Vanishing Newly-Enrolled HR Employees (`pk_employees` Schema Migration + `hrSupabaseService.ts`, `HRSuiteView.tsx`)
  - DB + Data fixes: Applied missing 17 payroll/bank columns (`pay_type`..`upi_id`) from `supabase_schema.sql` (`lines 280–296`) to live remote `public.pk_employees` (`iklgqagswphcuwhqgvwd`, now 41 columns), reloaded PostgREST schema, and restored `PK-EMP-0134` (`Aditya`) from `pk_portal_state` into `pk_employees`.
  - Files touched:
    - `src/portal/services/hrSupabaseService.ts` (`mapEmployeeToLegacyRow`, `saveHrEmployeeToSupabase`, `loadHrEmployeesFromSupabase`, search `mapEmployeeToLegacyRow`): Added legacy-column `upsert` fallback on `pk_employees` when extended schema columns are missing, accurate `schemaMissing` flag, and reconciliation of cloud-state pending records so `pk_employees` reload never wipes newly added employees.
    - `src/portal/views/HRSuiteView.tsx` (`employeesRef`, `persistEmployeeChange`, `saveSyncError`, search `persistEmployeeChange`): Eliminated stale closure overwrites during async avatar upload/enrollment via `employeesRef` and added visible Supabase save error banner.
  - Status: Live DB schema + `PK-EMP-0134` verified; running `npm run lint` and `npm run build`.

- 2026-12-16: Floor Custody EOD Gate + Opened Job Card Redesign (`portalTypes.ts`, `PortalStoreContext.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`, `ListFilterBar.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`evaluateAssignmentFloorCustodyGate`, `isMrnAcceptedByProduction`, search `evaluateAssignmentFloorCustodyGate`): Enforces strict gate blocking EOD updates until linked Store MRN is dispatched (`Dispatched by Store` / `Partially Issued`) AND accepted on floor by Production (`Received by Production` or accepted discrepancy).
    - `src/portal/context/PortalStoreContext.tsx` (`recordAssignmentStageOutput`, search `evaluateAssignmentFloorCustodyGate`): Rejects EOD progress mutations and QA notifications when `evaluateAssignmentFloorCustodyGate` fails.
    - `src/portal/views/JobCardsView.tsx` (lines `1692`, `1726`, `1825`, search `ISSUE DATE`): Changed Priority Queue table/mobile date column from `TARGET DATE` to `ISSUE DATE` (`masterCard?.issueDate || prio.assignedAt`).
    - `src/portal/components/ListFilterBar.tsx` (`allPartyLabel`, `categoryAsDropdown`, search `categoryAsDropdown`): Fixed hardcoded `'All Customers'` fallback to dynamic `All ${partyLabel}(s)` (`All Painters`) and added `categoryAsDropdown` + `searchable` on `InlineSearchSelect` for large part lists.
    - `src/portal/components/JobCardModal.tsx` (`handleSaveOutputBatch`, `floorCustodyGate`, Tab 2 workspace, search `isEodLocked`): Streamlined opened Job Card across Tab 1 & Tab 2 (zero header/footer duplication, compact `Order Summary`, 4-cell metadata, `Active`/`Expired` + `ListFilterBar` search/filters on both tabs), Card A clean header + 4-column structured metadata + lock-protected `Log EOD Output` button/form + `Store Requisition` dispatch/accept status, Card B unified 4-column `Materials & Chemicals` table + mobile cards (`Accepted on Floor` vs `Dispatched (Accept Pending)` vs `Pending Store Transfer`), Card C `Activity Logs`, and `All Painters` 5-col table.
  - Status: Verified with `npm run lint` (`0` errors), `git diff --check`, and `npm run build`.

- 2026-12-15: Delete `PK-EMP-0102` + Add `SUPER_ADMIN` Delete Buttons in Employee Master (`HREmployeeDirectory.tsx`, `HRSuiteView.tsx`)
  - Files touched:
    - `src/portal/modules/hr/HREmployeeDirectory.tsx`, `src/portal/views/HRSuiteView.tsx` (`onDeleteEmployee`, `requestSuperAdminDelete`, search `Super Admin Permanent Delete Employee`): Added Super Admin red `<Trash2 />` delete pill buttons on Desktop 4-column rows, Mobile cards, and Employee Profile modal opening the standard global `<SuperAdminDeleteModal />` (type `DELETE` confirmation with biometric + attendance cascade cleanup), and removed `PK-EMP-0102` (`Avinash Sharma`) from Supabase DB.
  - Status: Verified DB deletion (`0` remaining rows for `PK-EMP-0102`), `npm run lint` (`0` errors), and `npm run build`.

- 2026-12-15: Fix Temp Link Punch Saving (`punch_date` Schema Match in `pk_attendance_logs`) & Error Backoff (`attendance-link/index.ts`, `supabase_schema.sql`, `MobileCameraAttendancePage.tsx`)
  - Files touched:
    - `supabase/functions/attendance-link/index.ts`, `supabase_schema.sql` (`punch_date`, search `insertPayload`): Fixed broken `date` / `updated_at` columns when reading/writing `pk_attendance_logs` to match exact table schema (`punch_date`, `type`, `confidence`, `snapshot_url`), added fallback employee lookup in `pk_portal_state` (`pk_hr_employees`) during punch recording.
    - `src/portal/modules/hr/MobileCameraAttendancePage.tsx`: Added 2.5s Cloudinary upload timeout guard and applied short 6s backoff on punch failure instead of 15m lockout.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build`, and live `attendance-link` Edge Function re-deploy (`iklgqagswphcuwhqgvwd`).

- 2026-12-15: Location Selector in Temp Camera Link + Fix Unregistered Face Matching Across `pk_employees` & `pk_portal_state` (`TemporaryAttendanceLinksModal.tsx`, `MobileCameraAttendancePage.tsx`, `HRAttendanceTerminal.tsx`, `attendance-link/index.ts`, `supabase_schema.sql`)
  - Files touched:
    - `src/portal/modules/hr/TemporaryAttendanceLinksModal.tsx`, `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`PLANT_SCOPE_OPTIONS`, `plantScopeMatches`, `enrolledMatchCount`, search `Match Employees From Location`): Added explicit Location/Plant selector (`All Plants`, `Mumbai HQ`, `Haridwar Unit`, `Vasai Unit`, `Vapi Unit`) with live enrolled face count preview inside the link generator modal.
    - `supabase/functions/attendance-link/index.ts`, `supabase_schema.sql` (`plantMatches`, `parseDescriptors`, search `parseDescriptors`): Fixed missing faces / Unregistered bug by dropping strict `.eq('is_active', true)` SQL exclusion, parsing JSON/string descriptors safely, normalizing plant matching (`Mumbai` vs `Mumbai Unit`), and merging fallback `pk_portal_state` (`pk_hr_employees`) faces alongside `pk_employees`.
    - `src/portal/modules/hr/MobileCameraAttendancePage.tsx`: Added live Location + loaded face count badge (`X Faces`) and `0 enrolled faces` diagnostic alert in the camera header.
  - Status: Verified with `npm run lint`, `npm run build`, and re-deployed live `attendance-link` Edge Function.

- 2026-12-15: Expiring Camera-Only Late-Work Attendance Links (`MobileCameraAttendancePage.tsx`, `TemporaryAttendanceLinksModal.tsx`, `HRAttendanceTerminal.tsx`, `HRSuiteView.tsx`, `hrSupabaseService.ts`, `hrAttendanceTypes.ts`, `App.tsx`, `supabase/functions/attendance-link/index.ts`, `supabase_schema.sql`)
  - Files touched:
    - `src/portal/types/hrAttendanceTypes.ts`, `src/portal/services/hrSupabaseService.ts` (`TemporaryAttendanceLink`, `fetchTemporaryAttendanceSession`, `submitTemporaryAttendancePunch`, search `pk_hr_attendance_links`): Added temporary camera link type, persisted link list via `pk_hr_settings`, and Edge Function + Postgres RPC service calls with server-time expiry/revocation validation.
    - `supabase/functions/attendance-link/index.ts`, `supabase_schema.sql` (`get_temporary_attendance_link_session`, `submit_temporary_attendance_punch`, search `get_temporary_attendance_link_session`): Added server-side token validation, enrolled face roster loading, and IST IN/OUT + 20h overnight OT punch recording (incrementing link punch counts).
    - `src/portal/modules/hr/TemporaryAttendanceLinksModal.tsx`, `src/portal/modules/hr/HRAttendanceTerminal.tsx`, `src/portal/views/HRSuiteView.tsx` (`Temp Camera Link`, `PaintkingDateTimePicker`, search `TemporaryAttendanceLinksModal`): Added link generator modal with 5m/15m/30m/1h/4h/1d presets, `PaintkingDateTimePicker` custom expiry, optional 20m Head Office GPS toggle, live countdowns, copy/stop/delete actions.
    - `src/portal/modules/hr/MobileCameraAttendancePage.tsx`, `src/App.tsx` (`?attendance=1&token=...`, `attendance-cam`, search `MobileCameraAttendancePage`): Added camera-only standalone face attendance page with live countdown auto-stop, 20m HQ GPS enforcement (`19.208702, 72.824278`), passive liveness, Cloudinary snapshot capture, and chime/voice confirmation.
  - Status: Verified with `npm run lint` (`0` errors), `--noUnusedLocals`, `npm run build` (`10.13s`), Chromium `?attendance=1&token=PKL-INVALID-TEST` route check, and deployed live `attendance-link` Edge Function (`iklgqagswphcuwhqgvwd`).

- 2026-12-15: Exact Head Office Pin Drop (`19.208702, 72.824278`) for Face Attendance & Enrollment Geofence (`geofenceService.ts`, `HRAttendanceTerminal.tsx`)
  - Files touched:
    - `src/portal/services/geofenceService.ts` (`PAINTKING_LOCATIONS` -> `mumbai-hq`, search `19.208702`): Updated Mumbai Head Office pin drop coordinates to `lat: 19.208702, lng: 72.824278` (radius `20m`).
    - `src/portal/modules/hr/HRAttendanceTerminal.tsx` (search `activeLocation.radiusMeters`): Updated the two stale `Geofence 300m Active` badges to display `{activeLocation.radiusMeters}m` (`20m`).
  - Status: Verified with `npm run lint` (`0` errors) and Haversine distance check.

- 2026-12-15: Interactive Month & Year Selector + Decade Jump Strip in ERP Date Pickers (`PaintkingDatePicker.tsx`, `PaintkingDateTimePicker.tsx`)
  - Files touched:
    - `src/portal/components/PaintkingDatePicker.tsx` (`CalendarMonthYearTriggers`, `CalendarMonthYearGrid`, `CalendarViewMode`, search `CalendarMonthYearTriggers`): Added clickable Month (`Jan`–`Dec`) and Year (`1950` to `currentYear + 10` with quick decade jump pills `2020s`–`1970s` and 4-column scrollable grid) selectors so historical dates like 2004 joining dates take 2 clicks instead of clicking month arrows.
    - `src/portal/components/PaintkingDateTimePicker.tsx` (`CalendarMonthYearTriggers`, `CalendarMonthYearGrid`, search `CalendarMonthYearTriggers`): Wired the shared Month & Year picker views into the deadline date-time modal and cleaned up unused `useEffect` / `RotateCcw` imports.
  - Status: Verified with `npx.cmd tsc --noEmit` and `--noUnusedLocals` (`0` errors on both files).

- 2026-12-15: Automated Month-End Payroll Engine, Reimbursements Outside PF, Advance EMIs, Salary Slip PDFs & Month-End Lock (`payrollCalculationService.ts`, `payrollPdfService.ts`, `HRPayrollView.tsx`, `HREmployeeDirectory.tsx`, `HRSuiteView.tsx`, `hrSupabaseService.ts`, `supabase_schema.sql`)
  - Files touched:
    - `src/portal/types/hrAttendanceTypes.ts` (`EmployeePayType`, `EmployeePfMode`, `PayrollPolicy`, `HrExpenseClaim`, `HrAdvanceRecord`, `HrPayrollRun`, search `EmployeeMonthlyPayrollSummary`): Extended employee pay/PF/ESIC/PT/bank fields and added policy, expense, advance, and payroll-run types.
    - `supabase_schema.sql` (`is_hr_or_super_admin`, `pk_hr_expenses`, `pk_hr_advances`, `pk_hr_payroll_runs`, search `pk_hr_expenses`): Added compensation columns to `pk_employees` and created RLS-protected tables + Realtime subscriptions.
    - `src/portal/utils/pdfStandardHeader.ts` (`numberToWordsINR`, search `numberToWordsINR`): Added INR currency words helper for payslip PDFs.
    - `src/portal/services/payrollCalculationService.ts` (`DEFAULT_PAYROLL_POLICY`, `calculateEmployeeMonthlyPayroll`, `exportBankPayoutCSV`, search `calculateEmployeeMonthlyPayroll`): Implemented Daily+OT vs Fixed Monthly (`/26`) math, no-work-no-pay, EPFO PF/ESIC/PT, advance EMI recovery, and non-PF reimbursements.
    - `src/portal/services/hrSupabaseService.ts` (`loadHrExpensesFromSupabase`, `upsertHrAdvanceToSupabase`, `upsertHrPayrollRunToSupabase`, search `pk_hr_expenses`): Added relational CRUD + legacy fallback + realtime subscriptions.
    - `src/portal/services/payrollPdfService.ts` (`generateEmployeeSalarySlipPDF`, `generateBulkSalarySlipsPDF`, `generateCombinedPayrollRegisterPDF`, search `generateEmployeeSalarySlipPDF`): Added itemized Salary Slip, Bulk Slips, and CA Register PDFs with `#f2f2f3` headers.
    - `src/portal/modules/hr/HREmployeeDirectory.tsx`, `src/portal/modules/hr/HRPayrollView.tsx`, `src/portal/views/HRSuiteView.tsx` (`HRPayrollView`, `showFinalizeModal`, search `Finalize Month`): Added Salary Structure fields, role-locked (`HR`/`SUPER_ADMIN`) Expense & Advance tabs, Policy/Finalize modals, and PDF/Bank CSV downloads.
  - Status: Verified with `npx.cmd tsc --noEmit` (`0` errors), `--noUnusedLocals` (`0` errors), `npm.cmd run build` (`24.78s`), and 6/6 Vite SSR payroll math assertions (`ALL 6 PAYROLL ASSERTION SUITES PASSED`). One-time `supabase_schema.sql` execution needed in Supabase SQL Editor.

- 2026-12-14: Extend Open Shift Window to 20 Hours for Overnight OT Punches (`shiftPunchService.ts`, `HRAttendanceTerminal.tsx`, `HRSuiteView.tsx`, `hrAttendanceTypes.ts`)
  - Files touched:
    - `src/portal/services/shiftPunchService.ts`, `src/portal/modules/hr/HRAttendanceTerminal.tsx`, `src/portal/views/HRSuiteView.tsx`, `src/portal/types/hrAttendanceTypes.ts` (`maxShiftDurationHours`, `resolveShiftPunch`, `openNightPrev`, search `maxShiftDurationHours`): Upgraded maximum open shift duration from `16h` to `20h` (`09:00 AM` IN accepts rare overnight `OUT` punches up to `05:00 AM` next morning before closing out cleanly into next day's fresh shift), upgrading stale `localStorage` and Supabase terminal configs automatically.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`13.76s`).

- 2026-12-14: Mobile-Mandatory 20m PaintKing Head Office Geofence for Face Attendance & Enrollment (Optional on Desktop PC) (`geofenceService.ts`, `HRAttendanceTerminal.tsx`, `HREnrollFaceModal.tsx`, `EmployeeSelfEnrollmentPage.tsx`)
  - Files touched:
    - `src/portal/services/geofenceService.ts` (`HEAD_OFFICE_LOCATION_ID`, `isMobileBrowserDevice`, `getVerifiedDeviceLocation`, search `isMobileBrowserDevice`): Set Mumbai Head Office (`mumbai-hq`) radius strictly to `20m`, added `forceFresh` high-accuracy GPS option, and added cross-browser `isMobileBrowserDevice()` (phones/tablets vs company PCs).
    - `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`refreshGPS`, `isLockedOut`, search `Head Office 20m Location Required`): Enforced mandatory `20m` Head Office GPS check on Mobile (blocking camera & recognition loop outside 20m without bypass toggle) while skipping GPS requirement on Desktop PCs.
    - `src/portal/modules/hr/EmployeeSelfEnrollmentPage.tsx`, `src/portal/modules/hr/HREnrollFaceModal.tsx` (`verifyHeadOfficeGps`, `checkEnrollmentLocation`, search `Head Office 20m GPS Mandatory`): Blocked Mobile face enrollment unless GPS is verified inside `20m` of Head Office first, while letting Desktop Computers proceed cleanly without GPS.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`26.73s`).

- 2026-12-14: Biometric ArcFace Pipeline Audit, Multi-Sample Validation Hardening & Live Visual Debugger (`ArcFace512EmbeddingCalculator.ts`, `faceRecognitionService.ts`, `HREnrollFaceModal.tsx`, `HRAttendanceTerminal.tsx`, `RecognitionLab.tsx`)
  - Files touched:
    - `src/portal/face-engine/ArcFace512EmbeddingCalculator.ts`, `src/portal/services/faceRecognitionService.ts` (`isValidEmbedding`, `calculateEuclideanDistance`, `findBestFaceMatch`, `getFiveAlignedLandmarks`, `inspectArcFaceDebugFrame`, search `inspectArcFaceDebugFrame`): Added finite/non-zero vector guards and unit re-normalization so corrupt or zero-norm vectors never match falsely, added severe-blur rejection (`blurScore < 8`), set `imageSmoothingQuality = 'high'` on 5-pt `112x112` Umeyama alignment, preserved multi-sample best-pose matching across every enrolled angle (`bestSampleIndex` + `cosineSimilarity` + `topCandidates`), and synchronized `HRAttendanceTerminal.tsx` confirmation margin.
    - `src/portal/modules/hr/RecognitionLab.tsx` (`debugOverlayCanvasRef`, `debugSnapshot`, `startCamera`, search `Inspect Frame`): Fixed `videoRef` stream race on camera start, replaced hardcoded `0.46`/`98.4%` stats with live `0.62` calibration (`0.42–0.70`), and added HR-Admin-only Visual ArcFace Pipeline Debugger showing BBox, detector confidence, 5 landmarks (`LE/RE/N/LM/RM`), `112x112` aligned crop, embedding dim + L2 norm, Top-3 candidate scores, and per-stage failure logs.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`21.75s`).

- 2026-12-12: Preserve Distinct `itemCode` Per Variant When Multiple Catalog Materials Share Same Name (`GatePassView.tsx`, `PortalStoreContext.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`getCatalogMaterialKey`, `toCatalogSuggestOptions`, `resolveCatalogMaterialSelection`, search `resolveCatalogMaterialSelection`): Keyed material suggestion options uniquely by `id + materialName + itemCode + index` instead of `materialName` alone and matched selected options by that composite key across Customer Step 2, Vendor Step 2, and Edit Inward (and cleared stale `itemCode` when switching to a code-less item).
    - `src/portal/context/PortalStoreContext.tsx` (`normalizeCatalogMaterials`, `mergePartyEntryFromInward`, search `makeMatKey`): Ensured unique catalog item IDs and keyed learned customer materials by `materialName::itemCode` (ignoring `'N/A'`) so multiple variants sharing a part description keep their distinct part codes.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build`, and variant-selection runtime test.

- 2026-12-12: Top-Layer Portal Floating `SmartSuggestInput` Dropdown (Zero Modal Extension / Clipping) (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`SmartSuggestInput`, `createPortal`, search `menuStyle`): Rendered `SmartSuggestInput` suggestion menu via `createPortal(..., document.body)` at `fixed z-[9999]` anchored to `inputRef.getBoundingClientRect()` with automatic above/below viewport placement and scroll/resize tracking, preventing modal body stretching or footer clipping on Transporter / Customer / Vendor / Material dropdowns.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-12: Fix Customer Inward Step 1 -> Step 2, Systematic Vehicle Number Mask (`XX-00-XX-0000`), Pan-India Transporter Dropdown & Auto `'N/A'` Empty-Field Defaults (`GatePassView.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`formatIndianVehicleNumber`, `INDIAN_TRANSPORTERS`, `transporterSuggestOptions`, `naIfEmpty`, `handleStep1Next`, `handleInwardSubmit`, `SmartSuggestInput`, search `INDIAN_TRANSPORTERS`): Fixed Customer Step 1 -> Step 2 progression (removed blocking on blank optional fields for Customer, added null-safe catalog `materials` guards, `pointer-events-none` on `emptyHint` box so fields underneath aren't covered, and scroll-to-top on error/step switch), enforced systematic auto-capitalized/auto-hyphenated `XX-00-XX-0000` Vehicle Number input with clean Backspace & paste handling across Inward, Edit Inward & Outward, added 50+ Pan-India Transporters merged with historical carriers in `SmartSuggestInput`, and automatically defaulted empty optional Inward fields (`challanNo`/`vehicleNo` on Customer, `transporter`, `totalBoxes`, `driverName`, `driverPhone`, `ewayBillNo`, `poNumber`, `receivedBy`, `securitySignature`, `remarks`, item `itemCode` & `batchNo`) to `'N/A'` while keeping `N/A` free of `"Boxes"` or `[N/A]` prefix artifacts.
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardGateInwardPdf`, search `TRANSPORTER NAME`): Updated fallback labels on Inward PDF metadata from `Direct Delivery` / `-` to `'N/A'` for consistency.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`8.81s`), and runtime Node keystroke/backspace/paste assertions on `formatIndianVehicleNumber`.

- 2026-12-12: Clean `Final Parties` Top Tab with Inside `Customer`/`Vendor` Pill Tabs, Toolbar Filter + `+ Add` Button (`GatePassView.tsx`, `PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx`, `src/portal/components/PortalSidebar.tsx` (`finalPartiesTab`, search `Final Parties`): Renamed `Vendors & Customers` top tab to `Final Parties`, replaced stacked category cards/subtitle paragraphs with a clean inside-card `Customer` / `Vendor` 2-pill switcher + `Search` + `Filters` + right-side `+ Add Customer/Vendor` button matching the reference layout, rendering a single crisp 4-column table / mobile card list with `View Details` and `SUPER_ADMIN` delete.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-12: 4-Column Master Directory Rows, Planned `RecordDetailsModal` View Details & Super-Admin-Only Delete (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`selectedDirectoryEntry`, search `APPROVED ITEMS`): Replaced chunky multi-pill directory cards in `MASTER_DIRECTORY` with standard 4-column desktop rows + 3-row responsive mobile cards (`Party Name`, `Contact`, `Approved Items`, `Updated Date`), added **`View Details`** button opening PaintKing's planned `<RecordDetailsModal>` (with metadata + `Approved Materials` table + `Edit Catalog` for Higher Authority), and locked party **Delete** strictly to `SUPER_ADMIN` only.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-12: Restore Inline Searchable `SmartSuggestInput` (Zero Double Popup) & Walk-In One-Time Customer Typing in Gate Inward (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`SmartSuggestInput`, `customerSuggestOptions`, `handleStep1Next`, `handleInwardSubmit`, search `walk-in allowed`): Removed extra `<CenteredSelectModal>` popups on Customer/Vendor/Material inputs inside New Inward & Edit Inward, restored clean inline searchable `SmartSuggestInput` dropdowns, allowed walk-in/one-time Customers to type any Customer Name + Material freely without blocking, while preserving the Higher-Authority Master Directory lock (`SUPER_ADMIN | DIRECTOR | PLANT_HEAD`) and Finalised Vendor verification.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-12: Authority-Locked Finalised Customer & Vendor Master Catalog & Strict Select-Only Gate Inward (`portalTypes.ts`, `portalAuth.ts`, `PortalStoreContext.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts`, `src/portal/utils/portalAuth.ts` (`FinalisedCustomer`, `FinalisedPartyKind`, `isHigherAuthorityRole`, search `isHigherAuthorityRole`): Added `FinalisedCustomer` parallel to `FinalisedVendor` (`FinalisedCatalogUnit` incl. `'Rolls'`) and restricted catalog authority to `SUPER_ADMIN | DIRECTOR | PLANT_HEAD`.
    - `src/portal/context/PortalStoreContext.tsx` (`pk_finalised_customers`, `normalizeCatalogMaterials`, `convertLearnedPartiesToCustomers`, search `CUSTOMER_MIGRATE_KEY`): Added synced `finalisedCustomers` state with non-destructive one-time seeding from `pk_learned_parties` and authority checks on all Customer/Vendor add/update/delete actions.
    - `src/portal/views/GatePassView.tsx` (`showPartyCatalogModal`, `findInwardPartyInCatalog`, search `Read-Only Master Directory`): Unified Customer+Vendor catalog modal and directory cards behind `isHigherAuthority` read-only lock, removed `SmartSuggestInput`, and enforced strict `<CenteredSelectModal searchable />` selection (plus `>= 1` approved material checks) across New Inward (Step 1 & 2) and Edit Inward.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`7.96s`), static pattern checks, and Chromium `?page=portal` check.

- 2026-12-12: Fix Global `signOut()` Session Wipe, Concurrent `refreshSession()` Race & Zombie `401 Auth session missing!` Recovery (`supabaseClient.ts`, `PortalApp.tsx`, `pushNotifications.ts`, `UserManagementView.tsx`)
  - Files touched:
    - `src/portal/PortalApp.tsx` (`handleLogout`, search `scope: 'local'`): Switched all `supabase.auth.signOut()` calls to `{ scope: 'local' }` so signing out Super Admin on mobile never revokes the active laptop session (`auth.sessions`), and verified session liveness on startup with `recoverIfServerSessionDead()`.
    - `src/portal/lib/supabaseClient.ts` (`getFreshAuthHeaders`, `recoverIfServerSessionDead`, search `inFlightAuthTokenPromise`): Serialized token refreshes behind a single shared promise lock so concurrent mounts never hit GoTrue refresh-token reuse revocation.
    - `src/portal/utils/pushNotifications.ts`, `src/portal/views/UserManagementView.tsx` (`fetchPushSubscriptionStatus`, search `fetchPushSubscriptionStatus`): Surfaced `401 Auth session missing!` instead of masking `No Alert` (`{}`) and auto-recovered dead local sessions cleanly.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-12: Pure UI Redesign of Face Enrollment Modal, Self-Enrollment & HR Kiosk Chrome (Zero Logic/Section Removal) (`HREnrollFaceModal.tsx`, `EmployeeSelfEnrollmentPage.tsx`, `HRAttendanceTerminal.tsx`, `RecognitionLab.tsx`)
  - Files touched:
    - `src/portal/modules/hr/HREnrollFaceModal.tsx` (`handleCapturePose`, search `SUPREMA-STYLE SHARP OPTICAL FRAMING GUIDE`): Replaced `bg-black` / oval guide / off-screen `-left-16` bouncing badges with `#17191c` Charcoal surfaces, sharp 90° PaintKing Gold `#c09748` framing corners, mobile-safe centered directional chips, segmented pose progress strip, and `rounded-[24px]` duplicate/success glass cards (`bg-[#faf3e0]` CTA pill), keeping 100% of controls and logic intact.
    - `src/portal/modules/hr/EmployeeSelfEnrollmentPage.tsx`, `src/portal/modules/hr/HRAttendanceTerminal.tsx`, `src/portal/modules/hr/RecognitionLab.tsx` (search `7-pose guided biometric capture`): Updated stale copy (`1080p Full HD Recommended`, `Strict`/`Balanced`/`Fast` pills, live `Auto-Cooldown`), polished Recent Punch popup, replaced `bg-black` thumbnail boxes with `#17191c`, and left the Kiosk live video face rectangle overlay 100% untouched.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build`, `git diff`, and Chromium mobile/desktop audit.

- 2026-12-12: Remove Deep Left/Right Enrollment Poses (`id: 4, 5`) & Widen Balanced Free-Head Match Threshold (`0.62`) (`HREnrollFaceModal.tsx`, `faceRecognitionService.ts`, `HRAttendanceTerminal.tsx`)
  - Files touched:
    - `src/portal/modules/hr/HREnrollFaceModal.tsx`, `src/portal/services/faceRecognitionService.ts` (`ALL_20_POSE_STEPS`, `assessEnrollmentQuality`, search `Slight Right`): Removed deeper `Left` (`id: 4`) and `Right` (`id: 5`) enrollment poses and narrowed spectacles `14`/`15` wording to `~10°` (`7` bare poses / `13` with glasses); removed dead `stepId === 4/5` branches.
    - `src/portal/services/faceRecognitionService.ts`, `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`findBestFaceMatch`, `handlePresetChange`, search `0.62`): Calibrated default `Balanced` distance tolerance to `0.62` (`STRICT: 0.56`, `FAST: 0.66`, capped `0.50–0.72` with synced `securityPreset` pill) so slight natural head turns match continuously without getting stuck on narrow extreme-yaw pose islands.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build`.

- 2026-12-11: Zero-Friction Instant Phone-Bezel Anti-Spoof & Silent Normalized 3D Micro-Liveness (`antiSpoofService.ts`, `faceRecognitionService.ts`, `HRAttendanceTerminal.tsx`)
  - Files touched:
    - `src/portal/services/antiSpoofService.ts` (`evaluatePassiveMicroLiveness`, `resetPassiveMicroLiveness`, `analyzePassiveSpoof`, search `hasOppositeDarkSides`): Removed `CHECKING` / `"Blink Once"` gate so real employees recognize with zero blink friction; silently flags rigid hand-shaken 2D photos at Frame 6+ using eye-line normalized landmarks (`interOcular`), and detects smartphone dark casing bezels on opposite edges (`left+right` / `top+bottom`) + LCD moiré / glare on Frame 1.
    - `src/portal/services/faceRecognitionService.ts`, `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`updatedDetected`, `detectedFaces`, search `Photo / Screen Blocked`): Removed `LIVENESS_CHECK` / `Blink Once` HUD prompt while blocking spoofed faces cleanly as `SPOOF_SUSPECTED` (`Photo / Screen Blocked`).
  - Status: Verified with `npm run lint`, `npm run build`, and live Chromium anti-spoof test.

- 2026-12-11: True 5-Pt Umeyama Procrustes Alignment & Natural Free-Movement Kiosk Calibration (`0.58`, `3` Frames) (`ArcFace512EmbeddingCalculator.ts`, `faceRecognitionService.ts`, `HRAttendanceTerminal.tsx`)
  - Files touched:
    - `src/portal/services/faceRecognitionService.ts` (`extractAlignedArcFaceCrop`, `findBestFaceMatch`, search `Umeyama`): Replaced 2-eye-only scaling (which zoomed 1.5× and clipped chin/mouth on `Left ~15°` yaw turns, causing `1.21` distance on `PK-EMP-0101`) with closed-form 5-point Umeyama similarity fit across left eye, right eye, nose tip, and mouth corners; widened natural `maxAllowedDistance` range to `0.48–0.70`.
    - `src/portal/face-engine/ArcFace512EmbeddingCalculator.ts` (`preprocessFace`, search `brightShift`): Replaced aggressive per-crop `contrastGain` scaling with clean standard `(x - 127.5) / 128.0` plus gentle extreme-exposure centering (`lumMean < 75` or `> 185`).
    - `src/portal/modules/hr/HRAttendanceTerminal.tsx`: Switched default preset to `BALANCED` (`0.58`, `3` frames ~1s lock; `STRICT 0.52`, `FAST 0.64`) and auto-upgraded stale `0.42`/`7`-frame cloud/local configs.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`10.04s`), and Chromium 5-pt Umeyama check across extreme yaw/pitch/tilts.

- 2026-12-11: Multi-Pose Calibration Across All Angles (`0.42` STRICT, `EAR > 0.05` Down-Gaze Liveness, Streak Grace Window & `.mjs` ONNX Loaders) (`public/ort-wasm*.mjs`, `faceRecognitionService.ts`, `HRAttendanceTerminal.tsx`)
  - Files touched:
    - `public/ort-wasm-simd-threaded*.mjs` (`4` files from `node_modules/onnxruntime-web/dist/`): Fixed HTTP `404` on `/ort-wasm-simd-threaded.jsep.mjs` so real `MobileFaceNet ArcFace 512-D` ONNX engine initializes cleanly (`engineReady: true`).
    - `src/portal/services/faceRecognitionService.ts` (`findBestFaceMatch`, `detectFacesWithTiltFallback`, `detectMultipleFacesFromCanvas`, search `rotSrcCanvas`): Lowered Kiosk SSD threshold (`0.25` upright / `0.17` rotated) for side yaw & pitch poses, lowered `EAR > 0.05` so downward gaze (`Looking Down`) never false-fails as spoof, remembered `lastMatchedRotationDeg` cleanly, and relaxed `masterDistance` centroid gate (`+0.14` / bypassed on strong pose match) + `maxAllowedDistance` cap (`0.54`).
    - `src/portal/modules/hr/HRAttendanceTerminal.tsx`: Calibrated presets (`STRICT 0.42`, `NORMAL 0.46`, `FAST 0.50`, `5` frames), upgraded legacy `0.38` configs, and added `1500ms` single-frame drop grace so angled/tilted streaks don't reset.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`8.92s`), full Chromium multi-pose benchmark (`upright`, `yaw`, `pitch`, `bright`, `tilt -32°`, `tilt +28°` all `rec=1` & imposter `unkDist >= 1.157`), and Chromium spectacles/glasses benchmark (`bareToGlasses=0.5861`, enrolled glasses `0°`/`-28° tilt rec=1`, `recDist=0.2378`, `spoofConfidence=0`).

- 2026-12-11: Face Engine Upgrade (5-Pt Affine Alignment, Serialized ONNX, Rotated Tilt Fallback) & Strict 15-Min Punch IN/OUT Cooldown (`ArcFace512EmbeddingCalculator.ts`, `faceRecognitionService.ts`, `HREnrollFaceModal.tsx`, `shiftPunchService.ts`, `HRAttendanceTerminal.tsx`)
  - Files touched:
    - `src/portal/face-engine/ArcFace512EmbeddingCalculator.ts` (`runSerialized`, `preprocessFace`, `isEngineReady`, search `runSerialized`): Serialized ONNX WASM inference queue to prevent multi-face collision fallback, added gentle adaptive illumination normalization, and de-duplicated `initialize()` promise.
    - `src/portal/services/faceRecognitionService.ts` (`extractAlignedArcFaceCrop`, `detectFacesWithTiltFallback`, `detectSingleFaceWithTiltSupport`, search `extractAlignedArcFaceCrop`): Added eye-leveled 5-pt ArcFace `112×112` similarity alignment, fast `960px` detection downscale with `±24°/±40°` rotated-canvas tilt recovery mapped back to full-res coordinates, and skipped redundant ResNet-128 extraction when ONNX 512-D is ready.
    - `src/portal/modules/hr/HREnrollFaceModal.tsx`: Switched capture & live tracker to `detectSingleFaceWithTiltSupport` + landmark-aligned 512-D extraction.
    - `src/portal/services/shiftPunchService.ts`, `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`MIN_PUNCH_WAIT_MINUTES`, `resolveShiftPunch`, search `MIN_PUNCH_WAIT_MINUTES`): Enforced strict minimum **15-minute wait** after both Punch IN and Punch OUT (fixing immediate post-OUT 1-min repeat punches), clamped stored/cloud configs `>= 15m`, added `punchCooldownToast`, and fixed multi-face loop `return;` -> `continue;`.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`9.46s`), and Playwright (`?page=portal` & `?enroll=1` `overflow=False, errors=0`).

- 2026-12-11: Sharp 90° Suprema-Style PaintKing Gold Face Reticles & Independent Tracking Keys (`HRAttendanceTerminal.tsx`)
  - Files touched:
    - `src/portal/modules/hr/HRAttendanceTerminal.tsx` (`detectedFaces`, search `Sharp 90-Degree Open Optical Corner Reticles`): Removed closed rounded rectangle and round floating capsules; implemented sharp 90° PaintKing Gold (`#c09748`) / Emerald L-brackets with drop-shadow contrast halo, crosshair edge ticks, sharp Charcoal (`#17191c/92`) telemetry header plate, integrated 2.5px bottom scan line, and stable independent `emp-<id>` / quantized `anon-*` keys.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build` (`11.14s`).

- 2026-12-11: Trim Face Enrollment Poses (9 Standard / 15 with Glasses) & Fix Inverted UP/DOWN Pitch Detection (`faceRecognitionService.ts`, `HREnrollFaceModal.tsx`, `EmployeeSelfEnrollmentPage.tsx`)
  - Files touched:
    - `src/portal/services/faceRecognitionService.ts` (`extractBiometricBaseline`, `estimateHeadPoseFromLandmarks`, `assessEnrollmentQuality`, search `isPitchUp`): Fixed inverted pitch sign (`distNoseChinRatio - 1.35` so chin-UP is positive `pitchDelta >= 0.05` and chin-DOWN is negative `pitchDelta <= -0.05`, fixing both `Looking Up`/`Down` and `Glasses Up`/`Down` + `AI Sees` badge), and removed dead branches for steps 10, 11, 12, 19, 20.
    - `src/portal/modules/hr/HREnrollFaceModal.tsx` (`ALL_20_POSE_STEPS`, search `Tilt Right`): Removed poses `10` (Left+Up), `11` (Right+Up), `12` (Left+Down), `19` (Alternate Lighting), `20` (Natural Appearance) along with unused Lucide imports & guide overlays (`9` poses without glasses, `15` with glasses).
    - `src/portal/modules/hr/EmployeeSelfEnrollmentPage.tsx`: Updated `"4 angle prompts"` copy to `"guided angle prompts"`.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build` (`8.10s`).

- 2026-12-11: Instant Step-1 Server Duplicate Face Block on Self-Enrollment Link (`/?enroll=1`) (`self-enroll/index.ts`, `hrSupabaseService.ts`, `HREnrollFaceModal.tsx`, `EmployeeSelfEnrollmentPage.tsx`)
  - Files touched:
    - `supabase/functions/self-enroll/index.ts` (`action: 'check_duplicate'`, `loadActiveFaceCandidates`, `findMatchingEmployee`, search `check_duplicate`): Added public-safe Step-1 duplicate check checking both `pk_employees` and `pk_hr_employees` (`<= 0.38` Euclidean threshold) without exposing staff descriptors/details to anon clients.
    - `src/portal/services/hrSupabaseService.ts`, `src/portal/modules/hr/EmployeeSelfEnrollmentPage.tsx` (`checkDuplicateFaceOnServer`, search `checkDuplicateFaceOnServer`): Wired `onCheckServerDuplicate` and disabled `allowDuplicateOverride` on public self-enrollment.
    - `src/portal/modules/hr/HREnrollFaceModal.tsx` (`onCheckServerDuplicate`, `allowDuplicateOverride`, search `onCheckServerDuplicate`): Immediately shows the `"Duplicate Face Detected"` screen on Step 1 before advancing to multi-angle poses.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`9.01s`), live `self-enroll` Supabase deploy, and live `check_duplicate` probe (`200 {"isDuplicate":false}`).

- 2026-12-11: Upload Attendance IN/OUT Camera Snapshots to Cloudinary (`imageCompression.ts`, `HRSuiteView.tsx`, `hrSupabaseService.ts`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts` (`CloudinaryProofCategory`, `uploadDataUrlToCloudinary`, search `hr_attendance`): Added `'hr_attendance'` Cloudinary folder category (`paintking/erp_portal/<plant>/hr_attendance/<YYYY-MM>/<empId>/punch_in|punch_out_*.jpg`).
    - `src/portal/views/HRSuiteView.tsx` (`persistPunchWithCloudinarySnapshot`, `handleRecordPunch`, search `persistPunchWithCloudinarySnapshot`): Uploads IN & OUT camera snapshots asynchronously to Cloudinary without delaying instant kiosk punch feedback, then saves permanent HTTPS URLs to Supabase (`snapshot_url`, `in_evidence`, `out_evidence`).
    - `src/portal/services/hrSupabaseService.ts` (`mapAttendanceToRow`, search `snapshot_url`): Populates `snapshot_url` from either `inEvidence.snapshotDataUrl` or `outEvidence.snapshotDataUrl`.
  - Status: Verified with `npm run lint` (`0` errors) and `npm run build` (`9.35s`).

- 2026-12-11: Standardized 500×500 Square WebP Avatars in Unified Supabase Storage (`staff-avatars`) Across HR & ERP (`imageCompression.ts`, `UserManagementView.tsx`, `hrSupabaseService.ts`, `HRSuiteView.tsx`, `EmployeeSelfEnrollmentPage.tsx`, `employeeIdCardPdfService.ts`, `self-enroll/index.ts`, `supabase_schema.sql`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts`, `src/portal/views/UserManagementView.tsx` (`compressStaffAvatar`, search `compressStaffAvatar`): Upgraded avatar compression to `500×500` square WebP (`0.85`, JPEG fallback) shared across ERP User uploads and HR enrollments.
    - `src/portal/services/hrSupabaseService.ts`, `src/portal/views/HRSuiteView.tsx`, `src/portal/modules/hr/EmployeeSelfEnrollmentPage.tsx`, `supabase/functions/self-enroll/index.ts`, `supabase_schema.sql` (`uploadEmployeeAvatarToSupabase`, `uploadAvatarToStaffAvatarsBucket`, `submit_employee_self_enrollment`, search `staff-avatars`): Replaced Cloudinary HR avatar uploads with direct Supabase `staff-avatars` uploads (`employees/<id>/avatar-*.webp`), added `staff-avatars` storage RLS policies, updated `submit_employee_self_enrollment` RPC check, and applied HR relational/storage migration on Supabase (`iklgqagswphcuwhqgvwd`).
    - `src/portal/services/employeeIdCardPdfService.ts` (`rasterizeDataUrlToJpeg`, search `rasterizeDataUrlToJpeg`): Rasterizes WebP Supabase avatars cleanly to JPEG for CR80 ID card PDF rendering.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`9.20s`), Supabase `self-enroll` deploy, remote DB/storage SQL migration (`emp_cols=3, storage_policies=3, hr_rpcs=2`), and Playwright (`?page=portal` & `?enroll=1` desktop/mobile `overflow=False, errors=0`).

- 2026-12-11: HR-First Employee Picker in ERP User Creation & Smart Guard Attendance Coverage (`hrSupabaseService.ts`, `UserManagementView.tsx`, `DashboardView.tsx`, `PortalApp.tsx`, `push-notify/index.ts`)
  - Files touched:
    - `src/portal/services/hrSupabaseService.ts` (`linkHrEmployeeToPortalUser`, `resolveEmployeePresenceToday`, `getIstDateKey`, `buildSuggestedLoginHandle`, `normalizePortalPlant`, search `linkHrEmployeeToPortalUser`): Added 1-to-1 HR-to-ERP `portalUserId` linking helpers and today's IST attendance resolver.
    - `src/portal/views/UserManagementView.tsx` (`handleSelectHrEmployee`, `hrPickerOptions`, `hrPresenceByUserId`, search `Select Registered HR Employee`): Added registered HR employee dropdown in Create/Edit Staff Account to auto-fill Name, Plant, Designation, Face Photo & login ID suggestion and auto-link/unlink on save/delete, plus `In <time>` / `Absent Today` / `On Leave` badges and `Absent Today` filter chip.
    - `src/portal/views/DashboardView.tsx`, `src/portal/PortalApp.tsx` (`absentLinkedStaff`, `myPresenceWarning`, search `Smart Guard:`): Added Plant Head/Director/Super Admin Dashboard coverage alert for absent ERP role holders and non-blocking `Face Punch IN Pending Today` strip for linked staff.
    - `supabase/functions/push-notify/index.ts` (`loadAbsentLinkedUserNamesToday`, search `loadAbsentLinkedUserNamesToday`): Added Smart Guard absent-role-holder backup alert lines (`Backup:` / `Backup Needed:`) on workflow push and reminders.
  - Status: Verified with `npm run lint` (`0` errors), `npm run build` (`12.47s`), Playwright desktop/mobile (`overflow=False`, `errors=0`), and live `push-notify` Supabase deploy (`iklgqagswphcuwhqgvwd`).

- 2026-12-11: Muster Roll CSV IN/OUT/OT Matrix & Register Shift Timing OT Filter (`musterRollExportService.ts`, `HRAttendanceRegister.tsx`)
  - Files touched:
    - `src/portal/services/musterRollExportService.ts` (`exportPlantMusterRollCSV`, `calculateShiftDurationMinutes`, `calculateOtMinutes`, search `PAINTKING MONTHLY MUSTER ROLL`): Rebuilt CSV export to output 4 rows per employee across `01..31` (`Status`, `IN Time`, `OUT Time`, `OT (Hrs)`) with summary totals (`Present`, `Half Days`, `Absent`, `Work Hrs`, `OT Hrs`) computed from worked duration minus configured shift duty hours.
    - `src/portal/modules/hr/HRAttendanceRegister.tsx` (`handleShiftTimingChange`, `getRowTimingStats`, search `Shift Timing (OT Calc)`): Added persistent `Shift Timing (Start - End)` filter inputs in Attendance Register, live OT badges on register rows, and Work/OT hour columns in Daily CSV export.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`34.18s`).

- 2026-12-11: Remove Multi-Shift Selection & Shift Rules UI Across HR & Admin (`HRSuiteView.tsx`, `HRShiftSettings.tsx`, `HREmployeeDirectory.tsx`, `HRAttendanceRegister.tsx`, `HRPayrollView.tsx`, `HRAttendanceTerminal.tsx`, `payrollPdfService.ts`, `employeeIdCardPdfService.ts`, `portalAuth.ts`, `PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/views/HRSuiteView.tsx`, `src/portal/modules/hr/HRShiftSettings.tsx`, `src/portal/utils/portalAuth.ts`, `src/portal/components/PortalSidebar.tsx` (`hr_leave:shifts`, search `Plant Holiday Calendar`): Removed multi-shift rules UI (`DEFAULT_SHIFTS`, `plantShifts`, Shift cards/sub-tab) and turned the tab/sidebar label into `Holidays` (`Plant Holiday Calendar`) since the factory operates on a single schedule with punch IN/OUT-based OT.
    - `src/portal/modules/hr/HREmployeeDirectory.tsx`, `HRAttendanceRegister.tsx`, `HRPayrollView.tsx`, `HRAttendanceTerminal.tsx`, `src/portal/services/payrollPdfService.ts`, `employeeIdCardPdfService.ts` (`handleExportCSV`, `generateEmployeeSalarySlipPDF`, `generateEmployeeIdCardPDF`): Removed Assigned Shift dropdown, table/profile/badge shift fields, and CSV Shift column (replacing card/slip metadata cleanly with `Plant`).
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build`.

- 2026-12-10: Public Employee Self-Enrollment Link (`/?enroll=1`), Cloudinary Avatar Storage & Supabase Biometric Sync (`EmployeeSelfEnrollmentPage.tsx`, `imageCompression.ts`, `hrSupabaseService.ts`, `supabase_schema.sql`, `self-enroll/index.ts`, `HREnrollFaceModal.tsx`, `HREmployeeDirectory.tsx`, `HRSuiteView.tsx`, `employeeIdCardPdfService.ts`, `App.tsx`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts` (`uploadDataUrlToCloudinary`, `hr_avatars`, search `uploadDataUrlToCloudinary`): Uploads captured camera face avatar DataURLs directly to Cloudinary (`paintking/erp_portal/<plant>/hr_avatars/...`), returning permanent HTTPS URLs instead of storing base64 in Supabase.
    - `supabase_schema.sql`, `supabase/functions/self-enroll/index.ts`, `src/portal/services/hrSupabaseService.ts` (`submitEmployeeSelfEnrollment`, `submit_employee_self_enrollment`, search `submit_employee_self_enrollment`): Added public Edge Function + `SECURITY DEFINER` Postgres RPC with server-side duplicate face check and Cloudinary URL enforcement (`https://res.cloudinary.com/...`) to persist self-enrolled employees cleanly to `pk_employees`.
    - `src/portal/modules/hr/EmployeeSelfEnrollmentPage.tsx`, `src/portal/modules/hr/HREnrollFaceModal.tsx`, `src/App.tsx` (`skipInternalSuccessScreen`, search `enroll=1`): Created standalone mobile-friendly self-enrollment workflow (`/?enroll=1`) collecting 5 streamlined fields (`Name`, `Designation`, `Plant`, `Mobile`, `Wears Glasses`), fixed React hook ordering before `if (!isOpen) return null` in `HREnrollFaceModal` to eliminate the Next-click white screen, uploads avatar to Cloudinary, saves to Supabase, and shows confirmation + CR80 ID card only after both cloud saves succeed.
    - `src/portal/views/HRSuiteView.tsx`, `src/portal/modules/hr/HREmployeeDirectory.tsx`, `src/portal/services/employeeIdCardPdfService.ts` (`handleCopyEnrollLink`, `resolveAvatarDataUrl`, search `Enroll Link`): Updated HR face enrollment to upload avatars to Cloudinary, enabled CR80 ID card PDF rendering from HTTPS Cloudinary URLs, and added 1-click `Enroll Link` copy button in HR Directory.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`50.38s`).

- 2026-12-10: HR Role Live Supabase Sync, Sidebar & Auth Fix, Leave PDF & Complete PK-OS Redesign (`hrSupabaseService.ts`, `HRSuiteView.tsx`, `HRLeaveView.tsx`, `src/portal/modules/hr/*`, `portalAuth.ts`, `PortalSidebar.tsx`, `supabase_schema.sql`)
  - Files touched:
    - `supabase_schema.sql`, `src/portal/types/hrAttendanceTypes.ts`, `src/portal/services/hrSupabaseService.ts`: Upgraded `pk_employees` & `pk_attendance_logs` relational schemas, added `pk_hr_settings` & `is_hr_or_plant_admin()` RLS on `pk_portal_users`, and implemented live Supabase CRUD + Realtime sync (`loadHrEmployeesFromSupabase`, `loadHrAttendanceFromSupabase`, `subscribeHrRealtime`) with automatic localStorage migration and cloud fallback.
    - `src/portal/utils/portalAuth.ts`, `src/portal/components/PortalSidebar.tsx`, `supabase/functions/push-notify/index.ts` (`MODULE_SUB_OPTIONS.hr_leave`, search `hr_leave:directory`): Promoted `HR & Admin` from `devItems` into main `navItems` so `HR` users get full sidebar access and granular `hr_leave:*` permissions.
    - `src/portal/views/HRSuiteView.tsx`, `src/portal/modules/hr/HREmployeeDirectory.tsx`, `HRAttendanceRegister.tsx`, `HRPayrollView.tsx`, `HRShiftSettings.tsx`, `HRAttendanceTerminal.tsx`, `src/portal/services/geofenceService.ts`: Connected all HR modules to live Supabase sync, fixed `onUpdateEmployeeRate` persistence key, added Sync Portal Users + Employee Profile + Manual Punch modals, expanded geofences to all 4 plants, standardized `<PaintkingDatePicker />`, and redesigned all tables/cards cleanly (`hidden md:block` / mobile cards).
    - `src/portal/views/HRLeaveView.tsx`, `src/portal/utils/pdfStandardHeader.ts`, `src/portal/context/PortalStoreContext.tsx` (`downloadStandardHRLeavePdf`, `LEAVE_APPLIED`, `LEAVE_SANCTIONED`): Rewrote Leave Sanctions without dark banners, added 4-column table + mobile cards, official Leave Slip PDF, and wired push notifications on leave submission/sanction.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`23.91s`).

- 2026-12-09: E2E Audit Phase 3 & 4 — Live Cron Verification, Tax Invoice Summary Bar, GRN DatePicker & No-Black Buttons (`pdfStandardHeader.ts`, `CreateGRNModal.tsx`, `QuickInwardModal.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardTaxInvoicePdf`, search `TOTAL INVOICE VALUE`): Replaced dark `#17191c` grand-total bar with standard `[215, 220, 228]` summary bar & charcoal text (`TABLE_BORDER_COLOR`).
    - `src/portal/components/CreateGRNModal.tsx`, `src/portal/components/QuickInwardModal.tsx` (`PaintkingDatePicker`, search `Mfg Date`): Replaced raw `<input type="date">` inputs with `<PaintkingDatePicker />`.
    - `src/portal/views/StoresView.tsx` (`Confirm Issue & Generate MIN`, search `Confirm Issue & Generate MIN`): Replaced solid dark/hover-black action buttons with standard champagne pill buttons.
  - Status: Verified with `npm run lint`, `npm run build`, live `run_pending_reminders` cron check (`200`), and `390x844` mobile Playwright overflow check (`overflow: False`, `errors: 0`).

- 2026-12-09: E2E Audit Phase 1 & 2 Fixes — Notification Deep-Link Subtab & Deduplicated Push Registration (`PortalApp.tsx`, `StoresView.tsx`, `pushNotifications.ts`)
  - Files touched:
    - `src/portal/PortalApp.tsx` (`appliedDeepLinkRef`, search `appliedDeepLinkRef`): Reads `&subtab=` from push notification URLs on mount and routes `setActiveSubTab` cleanly before normalizing query string.
    - `src/portal/views/StoresView.tsx`: Recognizes `activeSubTab === 'ISSUES'` alongside `'REQUISITIONS'` so Store Demand push notifications (`targetSubTab: 'ISSUES'`) jump straight to `Stock & Issues -> Floor Demands`.
    - `src/portal/utils/pushNotifications.ts` (`inFlightSubPromise`, `lastRegisteredUserId`, search `lastRegisteredUserId`): Deduplicates concurrent `register_subscription` calls triggered by `PortalHeader` + `PortalSidebar` on login.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-09: Allow Vendor Inwards Without Pre-Populated Catalog & Enforce Numeric Boxes Inputs (`GatePassView.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`handleStep1Next`, `handleSubmitInward`, `inwardHeader.totalBoxes`, `editInwardDraft.totalBoxes`, search `Vendor verified`): Removed empty-catalog block for imported vendors with `0` catalog materials so Step 2 cleanly renders free-text chemical/material + batch inputs, while enforcing digits-only (`\D` stripped) on `Boxes / Cartons` in New & Edit Inward modals.
    - `src/portal/views/QAView.tsx` (`masterIqcForm.totalBoxes`): Enforced digits-only (`\D` stripped) on IQC Gate-Correction `Total Boxes` input.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-09: Fix Shared-Device Push Endpoint Handoff & Strict Role Isolation (`push-notify/index.ts`, `pushNotifications.ts`, `PortalApp.tsx`)
  - Files touched:
    - `supabase/functions/push-notify/index.ts`, `src/portal/utils/pushNotifications.ts` (`register_subscription`, `unregister_subscription`, `unregisterCurrentDevicePushSubscription`, search `register_subscription`): Routed push device binding via authenticated `service_role` upsert in `push-notify` so switching accounts on the same phone transfers the endpoint cleanly from the previous user (`Aradhna` -> `Aamir`) instead of failing RLS `ON CONFLICT (endpoint)` checks.
    - `src/portal/PortalApp.tsx` (`handleLogout`, search `unregisterCurrentDevicePushSubscription`): Unbinds current device endpoint cleanly prior to `supabase.auth.signOut()`.
  - Status: Verified with `npm run lint`, `npm run build`, and live `push-notify` Supabase deploy.

- 2026-12-09: Calm 5-Hour + Next-Day 10:00 AM IST Pending Reminder Schedule (`push-notify/index.ts`, `supabase_schema.sql`)
  - Files touched:
    - `supabase/functions/push-notify/index.ts`, `supabase_schema.sql` (`FIVE_HOUR_THRESHOLD_MINS`, `runPendingReminders`, search `FIVE_HOUR_THRESHOLD_MINS`): Replaced 2-hourly repeat loop with calm cadence — 1 reminder at `+5 hours` (08:00–21:59 IST daytime only) per item ID, followed by 1 daily morning digest at `10:00 AM IST` (`10:00–11:59 IST`) for prior-day pending lots across all 9 ERP queues.
  - Status: Verified with live `push-notify` Supabase deploy and `npm run lint`.

- 2026-12-09: Single-Line Subject Titles & Every-2-Hours Pending Reminder Engine Across All Roles (`pushNotifications.ts`, `PortalStoreContext.tsx`, `push-notify/index.ts`, `supabase_schema.sql`)
  - Files touched:
    - `src/portal/utils/pushNotifications.ts`, `src/portal/context/PortalStoreContext.tsx` (`buildWorkflowPushTemplate`, search `IQC Due`): Kept all instant push subjects `<= 22 chars` (`IQC Due: INW-2026-197`, `GRN Due: IQC-2026-041`, etc.) so Android lock-screen subjects stay on 1 clean line.
    - `supabase/functions/push-notify/index.ts`, `supabase_schema.sql` (`runPendingReminders`, `parseIstTimestampMs`, `formatHoursAgoLabel`, search `run_pending_reminders`): Added multi-role 2-hour pending reminder engine across IQC, Store GRN, Plant Head Priority, Store Demand, Floor Receipt, FPA, Packing, PDI, and FG Dispatch listing strictly `<Party / Vendor> — <2/4/6 hours ago>` per unit/role with `pk_push_reminder_state` cooldown deduplication and `pg_cron` SQL setup.
  - Status: Pending lint, build, secret setup, and live `push-notify` deploy.

- 2026-12-09: Remove Duplicate `push` Trigger in Vercel Backup Workflow (`.github/workflows/deploy.yml`)
  - Files touched:
    - `.github/workflows/deploy.yml` (`workflow_dispatch`, search `workflow_dispatch`): Removed automatic `push` trigger so only Vercel's native GitHub integration runs per commit (manual dispatch preserved).
  - Status: Pushed to `main`.

- 2026-12-09: Suppress Right-Side Android `"P"` Fallback Monogram Circle (`notif-spacer-192x192.png`, `sw.js`, `push-notify/index.ts`)
  - Files touched:
    - `public/icons/notif-spacer-192x192.png`, `public/sw.js` (`paintking-erp-v9`, search `notif-spacer-192x192`): Updated `6x6` ultra-faint (`alpha=4`) top-left patch in `192x192` transparent PNG so Android downscaling keeps `largeIcon` non-empty and suppresses the grey `"P"` monogram fallback cleanly.
    - `supabase/functions/push-notify/index.ts`: Passed `icon: '/icons/notif-spacer-192x192.png'` in push payloads.
  - Status: Verified with `npm run lint`, `npm run build`, live `push-notify` Supabase deploy, and pushed to `main`.

- 2026-12-09: Enforce Strict 4-Detail Notification Rule (`Action`, `Ref No`, `Party`, `Qty`) (`pushNotifications.ts`, `PortalStoreContext.tsx`, `push-notify/index.ts`)
  - Files touched:
    - `src/portal/utils/pushNotifications.ts`, `src/portal/context/PortalStoreContext.tsx` (`buildWorkflowPushTemplate`, search `IQC Pending`): Trimmed noisy multi-line item/vehicle/unit clutter down strictly to 4 scannable details (`<Action> • <RefNo>` on 1-line Subject, `<Party>` + `<Qty UOM>` on 2 short Message lines) and tightened all 18 stage labels.
    - `supabase/functions/push-notify/index.ts` (`defaultTestTitle`, `defaultTestBody`, search `Alerts Active •`): Aligned Test Alert copy cleanly to 4 concise details (`Alerts Active • <Role>`, `<StaffName>`, `<Unit>`).
  - Status: Pending lint, build, and live `push-notify` Supabase deploy check.

- 2026-12-09: Manifest Monochrome Crown Badge & Remove Right-Side Notification Icon (`manifest.webmanifest`, `sw.js`, `main.tsx`, `push-notify/index.ts`)
  - Files touched:
    - `public/manifest.webmanifest`, `public/sw.js` (`paintking-erp-v7`, search `monochrome`): Added `{ "src": "/icons/badge-96x96.png", "sizes": "96x96", "purpose": "monochrome" }` so Android WebAPKs build with the Crown silhouette instead of white square, and omitted `options.icon` in `showNotification` so the right-side thumbnail is removed.
    - `src/main.tsx`, `supabase/functions/push-notify/index.ts` (`registration.update`, search `badge-96x96`): Foreground `visibilitychange` SW auto-updater and removed `icon` from server payload.
  - Status: Verified with `npm run lint`, `npm run build`, live `push-notify` Supabase deploy, and pushed to `main`.

- 2026-12-09: Shorten WebAPK App Title, Bust SW Cache (`vercel.json`), and Simplify Subject -> Message Alert Copy (`manifest.webmanifest`, `main.tsx`, `sw.js`, `vercel.json`, `push-notify/index.ts`)
  - Files touched:
    - `public/manifest.webmanifest` (`name`/`short_name`: `"PaintKing"`): Prevents Android top notification header from truncating to `PaintKing...`.
    - `vercel.json`, `src/main.tsx`, `public/sw.js` (`paintking-erp-v6`, `updateViaCache: 'none'`, search `updateViaCache`): Prevents browser/CDN caching of `/sw.js` and `/manifest.webmanifest` and checks `registration.update()` on `visibilitychange` so installed phones silently upgrade off older `v4` SW without clearing forms.
    - `supabase/functions/push-notify/index.ts` (`defaultTestTitle`, `defaultTestBody`, search `Alerts Active`): Simplified alert payload to direct `Subject -> Message` copy without filler text.
  - Status: Verified with `npm run lint`, `npm run build`, and live `push-notify` Supabase deploy.

- 2026-12-09: Fix Edge Function `non-2xx` Auth Validation & Surface Real Error Details (`pushNotifications.ts`, `supabaseClient.ts`, `push-notify/index.ts`, `admin-users/index.ts`)
  - Files touched:
    - `supabase/functions/push-notify/index.ts`, `supabase/functions/admin-users/index.ts` (`adminClient.auth.getUser(token)`, search `auth.getUser(token)`): Validate caller JWT directly via `adminClient.auth.getUser(token)` (`persistSession: false`) and return exact auth failure message on `401`.
    - `src/portal/lib/supabaseClient.ts`, `src/portal/utils/pushNotifications.ts` (`getFreshAuthHeaders`, `extractEdgeFunctionError`, search `extractEdgeFunctionError`): Auto-refresh expiring browser JWT before Edge Function calls and decode JSON `{ error }` bodies from `FunctionsHttpError.context` instead of showing generic `"Edge Function returned a non-2xx status code"`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`), `npm run build`, and live Supabase deploy (`push-notify`, `admin-users`).

- 2026-12-09: Notification Branding Icons (Monochrome Crown Badge + Circular Logo) & Standardized Real-Data ERP Push Templates (`public/icons/`, `public/sw.js`, `pushNotifications.ts`, `PortalStoreContext.tsx`, `push-notify/index.ts`)
  - Files touched:
    - `public/icons/badge-96x96.png`, `public/icons/notif-icon-192x192.png`, `public/sw.js` (`paintking-erp-v5`, search `notif-icon-192x192`): Added transparent white PaintKing Crown badge (`96x96`) for Android top-left/status bar and circular `#ffffff`/`#c09748`-ring PaintKing thumbnail (`192x192`) with `Open Module` action button.
    - `src/portal/utils/pushNotifications.ts`, `src/portal/context/PortalStoreContext.tsx` (`buildWorkflowPushTemplate`, search `buildWorkflowPushTemplate`): Added unified real-data template formatter (`<Stage> • <RefNo>`, `<Party> • <Qty UOM>`, `Item: <Part>`, `Unit: <Plant> • <Next>`) and wired across all 18 ERP workflow notification triggers.
    - `supabase/functions/push-notify/index.ts` (`defaultTestTitle`, `defaultTestBody`, search `notif-icon-192x192`): Added explicit circular icon/crown badge URLs and structured role/unit test-alert template.
  - Status: Verified with `npm run lint` (`tsc --noEmit`), `npm run build` (`8.29s`), transparent PNG corner check, and live `push-notify` Supabase deploy.

- 2026-12-09: Super Admin "Test Alert" & Registered Device Counter in Users & Access (`push-notify/index.ts`, `pushNotifications.ts`, `UserManagementView.tsx`)
  - Files touched:
    - `supabase/functions/push-notify/index.ts` (`list_subscriptions`, `test_user`, search `targetUserId`): Added `SUPER_ADMIN`-only device count aggregation and targeted test notification dispatch (`web-push`).
    - `src/portal/utils/pushNotifications.ts`, `src/portal/views/UserManagementView.tsx` (`fetchPushSubscriptionCounts`, `sendAdminTestPushToUser`, `handleSendTestPush`, search `handleSendTestPush`): Added active push device indicator pills (`Test (N)` / `No Alert`) and 1-click Test Alert action in desktop rows, mobile cards, and View Staff modal.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.31s`).

- 2026-12-08: Add GitHub Actions Vercel Deploy Hook Backup Workflow (`.github/workflows/deploy.yml`)
  - Files touched:
    - `.github/workflows/deploy.yml`: Safely invokes `secrets.VERCEL_DEPLOY_HOOK` on `main` push & manual dispatch (`if: env.VERCEL_DEPLOY_HOOK != ''` so missing secret skips cleanly).
  - Status: Pushed to `main` and verified via GitHub Actions workflow trigger.

- 2026-12-08: WhatsApp-Style Background Web Push Notifications (Plant Head + Next-Stage Smart Routing & Inward-to-GRN Guard) (`supabase_schema.sql`, `supabase/functions/push-notify/index.ts`, `public/sw.js`, `pushNotifications.ts`, `PortalHeader.tsx`, `PortalSidebar.tsx`, `PortalStoreContext.tsx`, `.env.example`)
  - Files touched:
    - `supabase_schema.sql`, `.env.example` (`pk_push_subscriptions`, `VITE_VAPID_PUBLIC_KEY`): Added authenticated device Web Push subscription storage table with strict per-user RLS.
    - `supabase/functions/push-notify/index.ts` (`handlesFullInwardToGrn`, `hasSubAccess`, `web-push@3.6.7`, search `inwardToGrnGuard`): Routes background VAPID pushes to unit `PLANT_HEAD` + next-stage permitted staff while suppressing self-notifications and redundant Inward-to-GRN alerts when a single staff user holds the full Inward..GRN chain.
    - `public/sw.js`, `src/portal/utils/pushNotifications.ts` (`usePushNotifications`, `dispatchWorkflowPushNotification`, `sendSelfTestPushNotification`, search `paintking-erp-v4`): Added `push` / `notificationclick` SW handlers (`v4`) and client subscription + non-blocking workflow dispatcher.
    - `src/portal/components/PortalHeader.tsx`, `src/portal/components/PortalSidebar.tsx`, `src/portal/context/PortalStoreContext.tsx`: Added compact `Enable Alerts` / Bell trigger (auto-hides once granted) + Super Admin `Send Test Alert`, and wired workflow push triggers across Gate Inward, IQC, GRN, Priority/Job Card, Store Demands, Production Stage, FPA, IPQC, OQC, Packing, PDI, FG Dispatch, and Gate Outward.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.94s`).

- 2026-12-08: Unified Animated Pure-White Loading Screen & Spotify-Style Mobile Bottom Fade Gradient (`manifest.webmanifest`, `sw.js`, `index.html`, `src/index.css`, `PortalApp.tsx`)
  - Files touched:
    - `public/manifest.webmanifest`, `public/sw.js` (`paintking-erp-v3`): Removed separate `maskable` icon purpose (keeping crisp `any` icons on `#ffffff` splash without adaptive circle framing) and bumped SW cache to `v3`.
    - `index.html`, `src/index.css`, `src/portal/PortalApp.tsx` (`pkLogoPulse`, `pkBarSlide`, search `pkLogoPulse`): Unified pre-React and `authLoading` states into a single pure `#ffffff` screen with gently animated PaintKing logo and sleek gold shimmer bar (zero circles/spinners).
    - `src/portal/PortalApp.tsx`, `src/index.css`: Taller bottom scroll feather fade (`4rem + safe-area`, reaching solid `#ffffff` at 78%) so cards dissolve smoothly before the OS gesture bar, plus `overscroll-behavior-y: none`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-08: 5-Tap Instant Logout on Locked Staff Profile Card & Remove Login Footer ISO Text (`PortalSidebar.tsx`, `PortalLoginView.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`handleSecretProfileTap`, search `handleSecretProfileTap`): Added silent 5-tap logout (within 2s) on the static staff profile card so admins can sign out and return to the login page cleanly without exposing any logout UI.
    - `src/portal/views/PortalLoginView.tsx`: Removed bottom ISO/Supabase text from the login page footer.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.38s`).

- 2026-12-08: Mobile Edge-to-Edge Document Scroll, Safe-Area Bottom Padding & Fresh Manifest Bypass (`PortalApp.tsx`, `PortalLoginView.tsx`, `sw.js`)
  - Files touched:
    - `src/portal/PortalApp.tsx`, `src/portal/views/PortalLoginView.tsx` (`min-h-dvh`, `safe-area-inset-bottom`, search `safe-area-inset-bottom`): Enabled native mobile document scrolling (`lg:overflow-hidden` / `lg:overflow-y-auto` on desktop only) + bottom gesture-pill clearance so Chrome Android edge-to-edge can draw scrolling content behind the bottom gesture bar.
    - `public/sw.js` (`paintking-erp-v2`, `shouldBypassRequest`, search `paintking-erp-v2`): Bumped SW cache to purge v1 and excluded `/manifest.webmanifest` from SW caching.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.47s`).

- 2026-12-08: White Theme Color, +20% Taller Mobile Header, Remove Locked Location Badges & Lock Staff Profile Footer (`manifest.webmanifest`, `index.html`, `PortalHeader.tsx`, `PortalSidebar.tsx`)
  - Files touched:
    - `public/manifest.webmanifest`, `index.html` (`theme_color`, search `theme-color`): Switched PWA title/status-bar `theme_color` from `#c09748` to `#ffffff` for crisp time/battery readability on mobile and white desktop window header.
    - `src/portal/components/PortalHeader.tsx` (`PortalHeader`, search `min-h-[58px]`): Increased mobile header height (~20% taller with `safe-area-inset-top`) and removed the locked plant pill when `!canSwitchPlant`.
    - `src/portal/components/PortalSidebar.tsx` (`SidebarBody`, `canSignOutFromDevice`, search `canSignOutFromDevice`): Removed the locked plant unit block when `!canSwitchPlant`, removed `Change Password` entirely, and locked staff (`role !== 'SUPER_ADMIN'`) profile footer strictly to static avatar + name + designation with no logout/menu controls.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.20s`).

- 2026-12-08: Hide "Main Website" Buttons & Enforce ERP Portal Entry in Installed Standalone PWA (`App.tsx`, `PortalSidebar.tsx`, `PortalLoginView.tsx`)
  - Files touched:
    - `src/App.tsx` (`getInitialPage`, search `isStandaloneApp`): Always locks initial page to `'portal'` when opened as an installed standalone PWA (`display-mode: standalone` / `navigator.standalone`).
    - `src/portal/components/PortalSidebar.tsx`, `src/portal/views/PortalLoginView.tsx` (`isStandalone`, search `Main Website`): Hides `Main Website` navigation buttons inside the installed standalone ERP app while keeping them available in normal browser tabs.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.46s`).

- 2026-12-08: Standalone PWA ("PaintKing Operations ERP") Icons, Manifest, Zero-Stale-Cache SW & Subtle Install Pills (`public/`, `index.html`, `src/main.tsx`, `usePwaInstallPrompt.ts`, `PortalLoginView.tsx`, `PortalSidebar.tsx`)
  - Files touched:
    - `public/icons/pwa-192x192.png`, `public/icons/pwa-512x512.png`, `public/icons/apple-touch-icon.png`: Rasterized crisp centered PaintKing logo icons on `#ffffff` canvas with safe maskable padding from `public/logo.svg`.
    - `public/manifest.webmanifest`, `public/sw.js`, `index.html`, `src/main.tsx` (`shouldBypassRequest`, `isProdBuild`, search `manifest.webmanifest`): Added standalone manifest (`start_url: "/?page=portal"`, `#c09748` theme), iOS & Android PWA meta tags, and production-only Network-First SW bypassing Supabase/Cloudinary/Auth/Edge Functions and non-GET requests.
    - `src/portal/utils/usePwaInstallPrompt.ts`, `src/portal/views/PortalLoginView.tsx`, `src/portal/components/PortalSidebar.tsx` (`usePwaInstallPrompt`, `Install ERP App`, search `usePwaInstallPrompt`): Added standalone-aware `beforeinstallprompt` + iOS Safari Share-sheet hint hook and secondary pill triggers inside login footer and sidebar utility footer.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.36s`); verified `dist/manifest.webmanifest`, `dist/sw.js`, and `dist/icons/*.png`.

- 2026-12-07: Bidirectional Customer/Vendor Toggle Field Reset & Auto-Suggestions in Gate Inward (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`SmartSuggestInput`, `handleSwitchInwardCategory`, `editInwardDraft`, search `handleSwitchInwardCategory`): Clearing `partyName`, resetting stale item rows, and opening the matching suggestion dropdown (`learnedParties` vs `plantFinalisedVendors`) in both directions whenever switching Customer <-> Vendor in New Material Inward Entry and Edit Inward.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-07: Import Plant-Scoped Vendor Names from Purchase Register (`Purchase Kandivali` -> `Mumbai`, `Purchase Vasai` -> `Vasai`) (`mockInitialData.ts`, `PortalStoreContext.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/data/mockInitialData.ts` (`INITIAL_FINALISED_VENDORS`, search `INITIAL_FINALISED_VENDORS`): Seeded strictly the 11 Mumbai (`Purchase Kandivali`) + 7 Vasai (`Purchase Vasai`) vendor names with `materials: []`, ignoring other voucher types and columns.
    - `src/portal/context/PortalStoreContext.tsx` (`VENDOR_SEED_KEY`, `mergeSeededVendorsByPlant`, `addFinalisedVendor`, search `VENDOR_SEED_KEY`): Added one-time local + cloud vendor merge inside `hydrateCloudState()` and `finalisedVendors` init, and scoped duplicate vendor checks to `(vendorName, plant)`.
    - `src/portal/views/GatePassView.tsx` (`matchesVendorPlant`, `plantFinalisedVendors`, search `plantFinalisedVendors`): Scoped `Vendors & Customers` directory, counts, vendor card unit badges, and Vendor Inward dropdowns to active plant (`Mumbai` / `Vasai` / `ALL`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.81s`).

- 2026-12-05: PackingView Partial-Lot FG Tabs & JobCards Pending-Only Top Badges (`PackingView.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/views/PackingView.tsx` (`fgSubTabCounts`, `fgFilterStatus`, `fgRecords`, search `In FG Store`): Replaced `'ALL'` default with strict 2-tab `In FG Store` (`bal > 0`, including partial dispatches) vs `Dispatched` (`bal <= 0` only) pill switcher, added live tab counts, and updated top tab `FG Stock & Box QR` badge to active `fgSubTabCounts.inFg`.
    - `src/portal/views/JobCardsView.tsx` (`prioritySubTabCounts.PENDING`, `requisitionSubTabCounts.REQUESTED`, search `Master Job Cards`): Switched `Master Job Cards` and `Store Demands` top tab badges to active pending/requested counts instead of total historical counts.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.11s`).

- 2026-12-05: StoresView FG Dispatch Pending FG vs Completed Sub-Tabs (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`fgViewMode`, `pendingFgSlips`, `completedFgSlips`, `currentFgPool`, search `Pending FG`): Added `Pending FG` (default, any slip with `fgBal > 0`, including partial dispatches) vs `Completed` (`fgBal <= 0`) pill switcher matching `Pending GRN | GRN Register` / `In Stock | Exhausted` / `Floor Demands | Issue Slips`, updated filter options, match counts, title summary, and empty states.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.51s`).

- 2026-12-05: Job Cards & Batches Sub-Dashboards (`Pending`/`Completed` & `Requested`/`Fulfilled`) (`JobCardsView.tsx`)
  - Files touched:
    - `src/portal/views/JobCardsView.tsx` (`prioritySubTab`, `requisitionSubTab`, `isPriorityOrderCompleted`, `isRequisitionFulfilled`, search `Requested`): Added inner pill sub-tabs inside `Master Job Cards` (`Pending` vs `Completed` with strict partial-lot & open-rework protection so partial runs stay in `Pending` until 100% finished) and inside `Store Demands` (`Requested` vs `Fulfilled`), updating counts, empty states, title summary, and filter draft match counts per sub-tab.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.13s`).

- 2026-12-05: Executive Cockpit 3-Stage Sub-Dashboard Tabs (`Pending Priority`, `Working`, `Completed`) With Partial-Lot Guard (`DashboardView.tsx`)
  - Files touched:
    - `src/portal/views/DashboardView.tsx` (`CockpitSubTab`, `activeSubTab`, `bucketCounts`, `hasFullInwardFinished`, search `Pending Priority`): Split Executive Cockpit Store Priority Lots cleanly into 3 pill sub-tabs (`Pending Priority` default, `Working`, `Completed`) with live counts; enforced strict `Completed` guard (`balanceAvailable <= 0 && finishedQty >= totalInward && openChildCardsCount === 0`) so partial runs like `5,000 / 10,000 Pcs` remain in `Working` (`Partial Running`) until 100% of inward qty finishes, updated table/mobile progress & stage labels, and surfaced `Finished Progress` & `Current Stage` inside `Details` modal (`inspectingLot`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.76s`).
