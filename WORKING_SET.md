# WORKING SET

- 2026-12-03: Link Store Pending GRN & Completed GRN Register Under One Tab (`StoresView.tsx`, `PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`grnViewMode`, `pendingJobs`, `activeTab === 'PENDING'`, search `Completed (GRN Register)`): Renamed `Pending IQC` to `Pending GRN` and unified it with `GRN Register` inside a single `Inward (GRN)` tab using the `Pending GRN` / `Completed (GRN Register)` 2-segment switcher (matching QA `Inward (IQC)`), added direct `+ Create GRN` row action, fixed `receivedReportNos.has(repNo)` check in `inwardPassedJobs` so completed GRNs transition immediately from `Pending GRN` to `Completed (GRN Register)`, and preserved `activeSubTab === 'GRN_REGISTER'` navigation.
    - `src/portal/components/PortalSidebar.tsx` (`stores.subItems`, search `Inward GRN & Register`): Updated sidebar label from `Pending Inwards` to `Inward GRN & Register`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Full-Height Sidebar Layout (Desktop Header Removed, Slim Mobile Top Bar & Plant Dropdown) (`PortalApp.tsx`, `PortalSidebar.tsx`, `PortalHeader.tsx`)
  - Files touched:
    - `src/portal/PortalApp.tsx` (`lg:h-screen lg:overflow-hidden`, `onBackToWebsite`): Switched Desktop shell to fixed full-height flex workspace with independent `<main>` scrolling and passed `onBackToWebsite` into `PortalSidebar`.
    - `src/portal/components/PortalSidebar.tsx` (`SidebarBody`, `PLANT_SWITCH_OPTIONS`, search `Back to Public Website Link`): Placed PaintKing Logo at top, replaced 2-line Plant pills with a clean single-line `36px` Plant dropdown selector, pinned User Profile (with upward popover for Role/Email/Assigned Plant/Change Password/Sign Out) and `← Main Website` link at bottom, plus isolated refs cleanly across desktop aside & mobile drawer.
    - `src/portal/components/PortalHeader.tsx` (`lg:hidden`): Converted into a slim `48px` mobile-only top bar with `[☰]` drawer trigger, active module label, compact Plant dropdown, exception pills (`EOD` / Over-run), and profile avatar drawer shortcut.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Declutter ERP Top Header (`PortalHeader.tsx`)
  - Files touched:
    - `src/portal/components/PortalHeader.tsx` (`PortalHeader`, search `Live Exceptions Only`): Removed redundant `OPERATIONS OS` pill, duplicate desktop Plant Scope switcher, static `Single Day Shift (08:30–18:30)` and pulsing `Plant Active` pills, mobile shift toggle clutter, and header bar `role`/email subtext (kept in user dropdown); retains alert badges only when `isPlantDayClosed` (`EOD Locked`) or `openOverrunCount > 0` and uses champagne `#faf3e0` PK-OS styling on mobile plant selector & password submit button.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Streamline & Declutter ERP Left Sidebar (`PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`PortalSidebar`, `PLANT_SWITCH_OPTIONS`, search `Quiet Single-Line Status Footer`): Removed noisy doc codes (`PK-*`), subtitles, oversized boxed cards, redundant single-item accordions/badges (`QA Gates`, `Super Admin`), and verbose QMS/ISO footer copy; replaced with compact role + pill plant switcher (`All Plants`, `Mumbai`, `Haridwar`, `Vasai`, `Vapi`), clean hairline-indented navigation rows, concise labels, `LucideIcon` strict typing, and single-line shift/plant footer while preserving `Development` (`Draft • 4`) and all subtab/role permissions.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Align Executive Cockpit (`DashboardView.tsx`) & Remove Dead Sidebar Sub-Tabs (`PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`dashboard.subItems`, search `Plant Operations & Throughput`): Removed unimplemented `LOSS_KPI`, `REVENUE`, and `EOD_STATUS` links under **Executive Cockpit**, keeping strictly `Plant Operations & Throughput` (`OPERATIONS`).
    - `src/portal/views/DashboardView.tsx` (`DashboardStoreLotItem`, `ListFilterModal`, `RecordDetailsModal`, `QCBusinessDetailsCard`, search `Store Priority Lots`): Removed redundant top header box & KPI pill tabs (keeping only conditional EOD Closed banner and moving `Production Queue` action beside `Filters`), streamlined desktop rows to zero-wrap 5-column layout matching `JobCardsView`/`QAView`, added `ListFilterBar` + `RecordDetailsModal` Details view, fixed `plant: grn.plant` & `any` type, stripped legacy strings, and rebuilt Priority Assignment modal with sticky header/footer & `<QCBusinessDetailsCard />`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Move Human Resources & Admin Into Development Card as Draft (`PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`devItems`, search `Human Resources & Admin`): Moved **Human Resources & Admin (`PK-HR-LV-01`)** into the **Development (`Draft • 4`)** drawer with `badge: 'Draft'` and role-filtered `subItems` (`TERMINAL`, `REGISTER`, `DIRECTORY`, `LEAVE`, `LAB`, `PAYROLL`, `SHIFTS`) without modifying `HRSuiteView.tsx` or any underlying HR data models.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Remove Equipment Calibration From Sidebar & QA Tabs (`PortalSidebar.tsx`, `PortalApp.tsx`, `QAView.tsx`, `portalAuth.ts`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx`, `src/portal/PortalApp.tsx`, `src/portal/utils/portalAuth.ts`: Removed Equipment Calibration menu entry, `CalibrationView` route, and `ALL_PORTAL_MODULES` toggle while keeping `PortalTab` backwards-compatible for stored state.
    - `src/portal/views/QAView.tsx` (`activeSubTab`, `CALIBRATION`): Removed Calibration tab button, `CalibrationView` section, and unused imports cleanly while preserving `CalibrationView.tsx` & store data for future re-enabling.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Canonical 2-Zone Business Details Card Across All QC Creation Forms (`QCBusinessDetailsCard.tsx`, `FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/components/QCBusinessDetailsCard.tsx` (`QCBusinessDetailsCard`, `buildProductionQcBusinessProps`): Extracted shared PaintKing 2-Zone editorial Business Details card (`Zone 1` Champagne Hero Strip + `Zone 2` `#fafafb` Metadata Grid with `'N/A'` fallbacks).
    - `src/portal/components/FPAModal.tsx`: Replaced inline 2-Zone JSX in `renderTraceabilityDetailsCard` with `<QCBusinessDetailsCard {...buildProductionQcBusinessProps(...)} />`.
    - `src/portal/components/IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`: Added `<QCBusinessDetailsCard />` at the top of Step 1 (and Photo Mode in IPQC) with live traceability via `resolveJobCardTraceability` and upstream FPA/IPQC enrichment.
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal`, `activeOqcGroupJcNo`, `showUniversalIqcModal`, `showUniversalQaModal`, search `QCBusinessDetailsCard`): Upgraded Master IQC strip, Batch OQC Step 1, and Universal IQC/QA modals to `<QCBusinessDetailsCard />` and enabled smooth scroll in Master IQC Step 1.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Shared Live FPA/IPQC Traceability Resolver & Legacy Placeholder Sanitization (`pdfStandardHeader.ts`, `FPAModal.tsx`, `IPQCModal.tsx`, `QAView.tsx`, `JobCardModal.tsx`, `PainterWorkspaceView.tsx`)
  - Files touched:
    - `src/portal/utils/pdfStandardHeader.ts` (`resolveJobCardTraceability`, `downloadStandardFPAPdf`, `downloadStandardIPQCPdf`, search `resolveJobCardTraceability`): Extracted single shared chemical/shade/batch/painter/booth resolver covering `storeDemandMrnNo`/`storeMinNo`, `plannedMaterials[].stockBatchId`, `requisitionLines`, `assignmentMaterialLogs`, `stockBatches`, `materialInwardLogs`, and `paintMixing`; sanitized legacy placeholders (`Multi-Colour / Painter-Wise...`, `<partDescription> Family`, unentered `15s` viscosity in `PHOTO_UPLOAD` mode) and added live context enrichment when downloading PDFs for existing records.
    - `src/portal/components/FPAModal.tsx` & `src/portal/components/IPQCModal.tsx` (`liveTrace`, search `resolveJobCardTraceability`): Replaced duplicated inline lookup logic with `resolveJobCardTraceability`; fixed `FPAModal` saving `viscositySec: 0` in `PHOTO_UPLOAD` mode and removed hardcoded `'Ramesh Kumar'` / `'Sunil Verma'` / `'Amit Verma'` defaults.
    - `src/portal/views/QAView.tsx`, `src/portal/components/JobCardModal.tsx`, `src/portal/views/PainterWorkspaceView.tsx`: Passed live store context to `downloadStandardFPAPdf` and `downloadStandardIPQCPdf` and cleaned legacy fallback text in `QAView` FPA details modal.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Overhaul Dual-Mode FPA & IPQC PDF Generation and Real IPQC Prefill (`pdfStandardHeader.ts`, `IPQCModal.tsx`)
  - Files touched:
    - `src/portal/utils/pdfStandardHeader.ts` (`drawPhotoModeAuditTable`, `downloadStandardFPAPdf`, `downloadStandardIPQCPdf`, search `drawPhotoModeAuditTable`): Added shared PK-OS `#f2f2f3` 2-col audit table helper for `PHOTO_UPLOAD` mode so FPA and IPQC PDFs render mode-accurate dispositions & proof annex summaries instead of fake S1–S5 `OK` grids or empty 8-slot grids; removed all hardcoded fake batch/shade/operator/QA names (`BAT-PPG-2609-R4`, `THN-2609-02`, `Ramesh Kumar`, `Sunil Verma`, `Rajesh Nair`, `Satish Sharma`, `Vikram Patel`, `Kailash Yadav`) and fake LAB/viscosity defaults across both modes; updated gates (`QUALITY GATE 1` for FPA, `QUALITY GATE 2` for IPQC), fixed dynamic `loggedSlotKey` fallback & Delta-E tolerance coloring, and added multi-line wrapped remarks.
    - `src/portal/components/IPQCModal.tsx` (`useEffect`, `createEmptyTimeSlots`, `handleSubmit`, search `createEmptyTimeSlots`): Resolved real Paint Description, Colour/Finish, Paint/Thinner batches from `jobCard`, `activeFpa`, `materialRequisitions`, `painterAssignments`, `assignmentMaterialLogs`, `stockBatches`, `materialInwardLogs`, and `paintMixing`; initialized only active time slot; normalized Adhesion/OverallFinishing checks on submit.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.
