# WORKING SET

- 2026-12-03: Packing & Box QR Full Redesign & Real ISO-18004 Vector QR Codes (`PackingView.tsx`, `boxLabelPdfService.ts`, `qrCodeGenerator.ts`)
  - Files touched:
    - `src/portal/utils/qrCodeGenerator.ts` (`encodeQrMatrix`, `buildBoxQrPayload`): Added pure TypeScript zero-dependency ISO-18004 QR code matrix generator (Versions 1–6, Byte Mode, GF(256) Reed-Solomon ECC, optimal 0–7 masking) encoding box serial, WO/JC, part code, qty/lot, box index, color, and paint batch.
    - `src/portal/services/boxLabelPdfService.ts` (`drawQrCodeVector`, `renderCompactStickerCell`, `renderSingleBoxLabelPage`): Embedded crisp scannable vector QR codes onto every `65×95mm` Thermal & `A4 9-Up` box sticker PDF and aligned stamps to PaintKing Champagne/Gold.
    - `src/portal/views/PackingView.tsx` (`BoxQrStickerPreview`, `activePackGroupId`, `labelTargetSlip`, `selectedSlipForDetails`): Redesigned `PackingView` with PK-OS Canvas Tabs (`Packing Queue` | `FG Stock & Box QR`), unified `<ListFilterBar />` toolbar, zero-scroll 4-col Desktop `table-fixed` tables + `<1024px` Mobile cards with `<UnreadRecordDot />`, dedicated `h-[100dvh] sm:h-[85dvh]` 2-step `Pack & Box QR` modal, live SVG QR sticker preview in both Pack and Reprint modals, `<RecordDetailsModal />` FG slip details, and background scroll-lock.
  - Status: Verified with `tsx` QR check, `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

- 2026-12-03: Pre-Dispatch Inspection (`PDIModal.tsx`) 2-Step PK-OS Editorial Redesign
  - Files touched:
    - `src/portal/components/PDIModal.tsx` (`PDIModal`, `handleSubmit`, search `Pre-Dispatch Inspection (PDI)`), `src/portal/views/QAView.tsx` (`selectedPdiToView`): Upgraded `PDIModal` to identical `h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh] sm:max-w-3xl` fixed shell with `body`/`html`/`<main>` scroll-lock `useEffect` + `overscroll-contain`, sticky header (`GATE 4 • PK-QA-PDI-001` replacing `GATE 5`) + connected 2-pill stepper (`1. Checks & ΔE` | `2. Sample & Sign-Off`); replaced horizontal packaging table with unified white `divide-y` Aesthetic & Packaging checklist (`max-h-[400px] sm:max-h-[300px]` dedicated scroll), compact ASTM D3359 Tape Adhesion row, optional upstream-linked Spectrometer `ΔE` card (zero fake defaults), Step 2 `Accepted | Hold | Rejected` segmented pills + non-clipping Dual Sign-Off, sticky footer with `key`s, and `currentStep !== 2` submit guard; updated `selectedPdiToView` badge to `Gate 4` & `N/A` ΔE fallback in `QAView.tsx`.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (`8.75s`).

- 2026-12-03: Thin `4px` Scrollbar Indicator Styling (`src/index.css`)
  - Files touched:
    - `src/index.css` (`::-webkit-scrollbar`, `::-webkit-scrollbar-track`, `::-webkit-scrollbar-thumb`, search `Scrollbar styling`): Reduced vertical/horizontal scrollbar thickness by 50% (`8px` -> `4px` width, `6px` -> `4px` height), set track background to `transparent`, and softened thumb color to `#d1d3d9` (`#c09748` hover).
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (exit code 0).

- 2026-12-03: Uniform `85dvh` Fixed Height & Dedicated Checklist Scroll Across All QC Modals (`QAView.tsx`, `FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal`, `activeOqcGroupJcNo`), `src/portal/components/FPAModal.tsx`, `src/portal/components/IPQCModal.tsx`, `src/portal/components/OQCModal.tsx`: Locked every QC modal to identical `h-[100dvh] sm:h-[85dvh] sm:max-h-[85dvh]` height across all steps; isolated Step 1 visual/quality checklists into pinned-header dedicated scroll containers sized to show up to 7 rows on mobile (`max-h-[580px] sm:max-h-[360px]` on FPA, `max-h-[400px] sm:max-h-[320px]` on IPQC & OQC, `max-h-[370px] sm:max-h-[300px]` on Batch OQC), while outer scrolling reaches secondary sections cleanly.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint`.

- 2026-12-03: OQC `Ready Lots` Dashboard & 2-Step Batch Inspection Modal Redesign (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`activeOqcGroupJcNo`, `oqcBatchStep`, `submitBatchOqcItems`, `oqcViewTab === 'PENDING'`, search `1-Model OQC`): Replaced inline multi-card OQC `Ready Lots` queue with a clean 4-column Desktop `table-fixed` queue + Mobile/Tablet cards (`<1024px`) and a dedicated 2-step PK-OS Batch OQC Inspection modal supporting both 1-click dedicated per-model reports (`1-Model OQC` per card) and combined multi-model selection (`Create OQC Report (N Selected)`), keeping remaining models open in queue.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

- 2026-12-03: Outgoing Quality Control (`OQCModal.tsx`) 2-Step PK-OS Editorial Redesign
  - Files touched:
    - `src/portal/components/OQCModal.tsx` (`OQCModal`, `handleSubmit`, search `Outgoing Quality Control (OQC)`): Upgraded to compact `h-[100dvh] sm:max-h-[90dvh] sm:max-w-3xl` editorial shell with `body`/`html`/`<main>` scroll-lock `useEffect` + `overscroll-contain`, sticky header (`GATE 3 • PK-QA-OQC-001` replacing `QUALITY GATE 4`) + connected 2-pill stepper (`1. Visual & ΔE` | `2. Lot & Sign-Off`); replaced horizontal 9-col tables with S1–S5 sample pill switchers + unified white `divide-y` 11-point Visual checklist card + optional FPA/IPQC-linked Spectrometer `ΔE` card (blank defaults, no fake `42.15/0.38` when omitted); Step 2 `Lot Sampling & Disposition` (`Accepted | Hold | Rejected` segmented pill, clamped rejected qty) + clean `Authorization & Sign-Off` card; sticky footer with `key`s and `currentStep !== 2` submit guard.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

- 2026-12-02: In-Process Quality Control (`IPQCModal.tsx`) 2-Step PK-OS Editorial Redesign
  - Files touched:
    - `src/portal/components/IPQCModal.tsx` (`IPQCModal`, `handleUpdateSlotField`, `handleSubmit`, search `QA Remarks & Sign-Off`): Upgraded to compact `h-[100dvh] sm:max-h-[90dvh] sm:max-w-3xl` editorial shell with `body`/`html`/`<main>` scroll-lock `useEffect` + `overscroll-contain`, sticky header (`GATE 2`) + connected 2-pill stepper (`1. Quality Checklist` | `2. QA Sign-Off`); completely removed time-window grid, `Missing`/`Locked`/`Slot Already Logged` locks, and all `Shift A`/`Shift B` split UI/toggles (keeping `TIME_SLOTS`/`getDefaultActiveSlotKey` exported for `QAView`); unified white `divide-y` checklist card for Parameters 1–6 (`OK | NOT OK`), conditional FPA-linked `ΔE` card, single clean `QA Remarks & Sign-Off` card (`Remarks`, `Inspected By`, `Floor Supervisor`, `Verified By`), unique footer `key`s, and `currentStep !== 2` submit guard.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint`.

- 2026-12-02: Optional FPA Spectrometer ΔE Checklist & Automatic IPQC Skip (`FPAModal.tsx`, `IPQCModal.tsx`)
  - Files touched:
    - `portalTypes.ts`, `PortalStoreContext.tsx`, `FPAModal.tsx`, `IPQCModal.tsx`, `pdfStandardHeader.ts`, `QAView.tsx`, `JobCardModal.tsx`, `PainterWorkspaceView.tsx`, `MncAuditView.tsx`: Added `requiresDeltaE?: boolean` (and optional `L/a/b/deltaE`) to `FPARecord`/`IPQCRecord`; made FPA Section 2B Spectrometer ΔE toggleable/optional (`+ Add ΔE Check` / `Skip ΔE`, off by default) without storing fake numbers; updated `IPQCModal` to inspect `activeFpa` and completely hide/skip Spectrometer ΔE inputs & PDF rows 5–8 whenever FPA skipped ΔE.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (8.19s).

- 2026-12-02: First Part Approval (`FPAModal.tsx`) 2-Step PK-OS Editorial Redesign
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`FPAModal`, `currentStep`, search `First Part Approval (FPA)`): Converted 4-step bloated modal into a 2-step PK-OS editorial shell matching Master IQC (`1. Line & Visual (S1–S5)` → `2. Adhesion, ΔE & Release`), added background scroll-lock `useEffect` + `overscroll-contain`, collapsed 10 read-only boxes into clean context/batch pills, replaced horizontal visual & ΔE tables on mobile with clean S1–S5 tap pills/cards, replaced `<select>` dropdowns with 1-tap Adhesion pill switches, added submit step-guard + unique footer button `key`s, and dynamically computed `sample1..sample5` from `visualChecks`.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (8.37s).

- 2026-12-02: Complete Removal of Pre-Production Inspection Report (PIR) Across Portal
  - Files touched:
    - `portalTypes.ts`, `mockInitialData.ts`, `portalAuth.ts`, `PortalSidebar.tsx`, `PortalStoreContext.tsx`, `pdfStandardHeader.ts`, `FPAModal.tsx`, `JobCardModal.tsx`, `JobCardsView.tsx`, `QAView.tsx`: Deleted `PreProductionInspectionModal.tsx`, `PreProductionInspectionRecord` interface, `preProductionReports` store state/sync, `downloadStandardPreProductionPdf`, sidebar & QA Hub `Pre-Prod (PIR)` tab/tables/modals, Job Card `Gate 1 (PIR)` blocks, and MRN `Accept & Generate PIR Report` shortcut; re-indexed remaining gates cleanly (`Gate 1: FPA`, `Gate 2: IPQC`).
  - Status: Verified with `src/portal` PIR scan (0 code/UI matches), `npx tsc --noEmit`, `npm run lint`, and `npm run build` (9.19s).

- 2026-12-02: Master IQC Dedicated Aspect List Scroll & Background Scroll-Lock (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal` header & scroll-lock `useEffect`, `iqcModalStep === 1` flex layout, search `Incoming Quality Control (IQC)`): Cleaned modal header by removing stacked 3-badge eyebrow and duplicate qty text (keeping serif title + inline batch badge + clean vendor/challan/report line); added `useEffect` locking `body`, `html`, and `<main>` scroll + `overscroll-none`/`overscroll-contain` when `showMasterIqcModal` is open; converted Step 1 into a fixed-header flex column so Context, Action Bar, Quick Add presets, and Column Headers stay pinned while only the Aspects rows scroll inside their own dedicated `overflow-y-auto` box.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (exit code 0).

- 2026-12-02: Master IQC Step 1 Aspects Toolbar & Quick Presets Card Unification (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`iqcModalStep === 1`, search `Integrated Top Action Bar`): Merged the detached floating action bar, `PRESETS:` row, and checklist into one unified `rounded-[18px]` white editorial card; fixed the `+ + Add Aspect` double-plus bug; added a live `All Pass` / `X Pass • Y Fail` summary pill and `Quick Add` chips that highlight with `<Check />` once added.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (13.78s).

- 2026-12-02: Master IQC Step 2 Modern Card & Progressive CAPA Redesign (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showCapaFields`, `openMasterIqcForInward`, `handleMasterIqcSubmit`, `iqcModalStep === 2`, search `Per-Material Editorial Sampling Cards`): Modernized Step 2 material sampling cards to crisp white `rounded-[18px]` layout with live `${passQty}/${sampleSize} OK • ${rejectPercent}%` header pill, compact 3-column metric row (`Received`, `Sample Qty`, `Rejected`, eliminating redundant 4th box), and clean optional remark placeholders; fixed CAPA & Disposition into one unified card with status-aware progressive CAPA (auto-expanded on `Hold`/`Rejected`, collapsible `+ Add CAPA` on clean `Accepted` batches) and status-accurate submit defaults.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (9.35s).

- 2026-12-02: Master IQC Manual Sample Size & ≥1% Rejection Suggestion (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`openMasterIqcForInward`, `handleItemActualQtyChange`, `handleItemSamplingChange`, `handleMasterIqcSubmit`, `iqcModalStep === 2`, search `Sample Size (Manual)`): Removed redundant 4-Slot KPI Hero Strip and Rejection Suggestion banner/labels from Step 2; removed automatic 20% sample lock/snap-back so inspectors freely type actual checked Sample Size (starts blank, never overwritten on `actualQty` edit); clamped `Actual Received` strictly to `0..challanQty`; auto-marks lot `status` (`Rejected` if any item or overall rejection hits `≥ 1.0%`, `Hold` on shortage, `Accepted` otherwise) when sampling/qty changes while preserving manual `defectDetail` notes.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (9.85s).

- 2026-12-02: Master IQC Aspect Card Mobile (`< 640px`) Balance Redesign (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal`, search `grid-cols-[minmax(0,1fr)_auto]`): Balanced mobile layout (`< 640px`) by placing the Trash button at the top-right corner (`col-start-2 row-start-1`) and filling Row 2 edge-to-edge with a dedicated 3-button Impact segmented selector (`Critical | Major | Minor`, `sm:hidden flex-1`) beside `Pass | Fail` (`w-[96px]`), while keeping Tablet/Desktop (`sm:+`) compact single-row cycle pill unchanged.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build` (8.42s).

- 2026-12-02: Master IQC Report Creation Form (`showMasterIqcModal`) — Streamlined 2-Step Inward Redesign (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`iqcModalStep`, `editingAspectKey`, `openMasterIqcForInward`, `handleUpdateAspectMethod`, `handleItemActualQtyChange`, `handleMasterIqcSubmit`, `showMasterIqcModal`): Removed editable `Report Number`, `Batch / Lot No.`, `Inspection Date` picker, and Step 1 duplicate qty block; auto-resolved `batchNo` from `inward.monthlyLotNo` (`1st Lot`, `2nd Lot`); rebuilt Aspect rows as a unified Editorial white checklist card (`divide-y`) with wrapping Aspect + Method subheadings (`0` cutoff) and 1-tap click-to-edit (auto-focused on `+ Add Aspect`); added unique footer button keys + `iqcModalStep !== 2` submit guard.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

- 2026-12-02: Portal-Wide Tablet (`640px–1023px`) List Responsiveness & `1024px` Action Column Fix (`QAView.tsx`, `JobCardsView.tsx`, `StoresView.tsx`, `CalibrationView.tsx`, `GatePassView.tsx`, `PackingView.tsx`, `DashboardView.tsx`, `UserManagementView.tsx`)
  - Files touched:
    - `QAView.tsx`, `CalibrationView.tsx`, `JobCardsView.tsx`, `StoresView.tsx`, `GatePassView.tsx`, `PackingView.tsx`, `DashboardView.tsx`, `UserManagementView.tsx`: Moved all list table breakpoints from `hidden sm:block`/`hidden md:block` to `hidden lg:block` (`>= 1024px`, matching `PortalSidebar`), converted Mobile/Tablet card containers from `sm:hidden`/`md:hidden` to `grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:hidden` (1-col mobile, 2-col iPad/tablet, zero horizontal clipping), and widened tight `w-[16%–18%]` `ACTION` columns (`w-[21%–27%]`) with `hidden xl:inline` secondary labels so `1024px` desktop tables never clip buttons.
  - Status: Breakpoint scan across all `src/portal/views/*.tsx`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` (`9.87s`) passed.
