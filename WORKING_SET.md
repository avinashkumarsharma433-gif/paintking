# WORKING SET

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

- 2026-12-04: Universal Fail Reason + Cloudinary Defect Photo Capture Across All QC Gates (`DefectPhotoReasonRow.tsx`, `imageCompression.ts`, `portalTypes.ts`, `PortalStoreContext.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/components/DefectPhotoReasonRow.tsx` (`DefectPhotoReasonRow`, `DefectEvidenceGallery`, search `DefectPhotoReasonRow`): Extracted shared inline Fail/Defect reason input + Mobile rear Camera (`capture="environment"`), Mobile Gallery picker, and Desktop `Upload Photo` picker (`uploadCompressedProofToCloudinary`), plus reusable `DefectEvidenceGallery` for View Details modals.
    - `src/portal/utils/imageCompression.ts`, `src/portal/types/portalTypes.ts`, `src/portal/context/PortalStoreContext.tsx` (`CloudinaryProofCategory`, `IPQCRecord.defectPhotos`, `FinalQualityRelease.oqcDefectPhotos`, `FinalQualityRelease.pdiDefectPhotos`, `recordQcOqcBatch`): Added `'pdi'` Cloudinary folder category and typed defect photo maps across IPQC, OQC, and PDI.
    - `src/portal/components/IPQCModal.tsx`, `src/portal/components/OQCModal.tsx`, `src/portal/components/PDIModal.tsx`, `src/portal/views/QAView.tsx`: Integrated `<DefectPhotoReasonRow />` across `IQC` (refactored), `IPQC` Software checks (`NOT OK`), `OQC` standalone & batch Visual checks (`NOT OK`) + Rework/Rejection qty, and `PDI` Aesthetic + Cross-Cut Tape + Rejection steps (while FPA already mandates proof photos via `ProofPhotoUploadSlot`); wired `<DefectEvidenceGallery />` into IQC, IPQC, OQC, and PDI View Details modals.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.03s`).

- 2026-12-04: IQC Quality Aspects Header Cleanup, Pass/Fail/N/A Toggle & Fail Reason Defect Photo Upload (`portalTypes.ts`, `QAView.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`IQCAspectItem`, search `defectPhotoUrl`): Added `'N/A'` result union & optional `defectPhotoUrl` field on `IQCAspectItem`.
    - `src/portal/views/QAView.tsx` (`toggleAspectResult`, `handleAspectPhotoSelect`, `handleRemoveAspectPhoto`, search `Fail reason likhein`): Removed redundant `7` count badge before `Quality Aspects`, removed per-row Trash button & `handleRemoveAspect`, added 3-way `Pass | Fail | N/A` segmented toggle + summary counters, added inline Mobile Camera (`capture="environment"`) + Gallery icons and Desktop File Upload button (`uploadCompressedProofToCloudinary`, `category: 'iqc'`) next to the Fail reason input with live preview/remove, and rendered `Failed Aspect Defect Proof Photos` in the IQC View Details modal.
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardIQCPdf`, search `isNA`): Rendered `'N/A'` aspect results in neutral slate `(107, 114, 128)` instead of fail-red.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.84s`).

- 2026-12-04: Real-Time <2s Cross-Tab & Cross-Browser Live Cloud Sync (`supabaseClient.ts`, `PortalStoreContext.tsx`)
  - Files touched:
    - `src/portal/lib/supabaseClient.ts` (`fetchAllRemoteStateWithMeta`, `fetchRemoteStateTimestamps`, `fetchRemoteStateKeys`, `subscribeRemoteStateChanges`, `persistRemoteState`, search `fetchRemoteStateTimestamps`): Added lightweight `(key, updated_at)` metadata delta polling helpers, targeted `.in('key', keys)` fetch, Supabase Realtime `postgres_changes` channel listener on `pk_portal_state`, and return status/timestamp from `persistRemoteState`.
    - `src/portal/context/PortalStoreContext.tsx` (`applyRemoteDataRef`, `lastSyncedSerializedRef`, `inFlightWritesRef`, `syncState`, `syncRemoteDelta`, search `applyRemoteDataRef`): Added zero-echo `syncState` deduplication (eliminating 30+ redundant mount/cascade writes so only changed keys upload immediately), instant same-browser `storage` event listener (`<50ms`), Supabase Realtime push, `1.5s` delta timestamp polling + window `focus`/`visibilitychange` re-sync (`<2s` across all browsers/devices without refresh).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.39s`).

- 2026-12-04: Uniform Super Admin Row & Card Trash Delete Buttons Across All ERP Tabs (`QAView.tsx`, `StoresView.tsx`, `BatchLedger.tsx`, `PackingView.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`openSuperAdminDeleteConfirm`, search `Super Admin Cascade Delete Job Card`): Added `SUPER_ADMIN`-only red `Trash2` quick-delete buttons across `FPA` (Pending/Completed), `IPQC` (Pending/Completed + slot cards), `OQC` (Pending/Completed), and `PDI` (Pending/Completed) desktop rows, mobile cards, and pending details modals.
    - `src/portal/views/StoresView.tsx`, `src/portal/components/BatchLedger.tsx`, `src/portal/views/PackingView.tsx`, `src/portal/views/JobCardsView.tsx`: Added uniform `SUPER_ADMIN`-only red `Trash2` row & mobile card delete buttons on `Pending IQC Lots`, `MIN Slips`, `FG Dispatch`, `Stock Batch Ledger`, `OQC Packing Queue`, `FG Stock & QR`, `Master Job Cards & Priorities`, and `Store Demands (MRN)`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`10.08s`).

- 2026-12-04: Super Admin Only Universal Cascading Delete With Anti-Paste Manual "DELETE" Confirmation (`SuperAdminDeleteModal.tsx`, `PortalStoreContext.tsx`, `PortalApp.tsx`, `RecordDetailsModal.tsx`, `GatePassView.tsx`, `QAView.tsx`, `StoresView.tsx`, `BatchLedger.tsx`, `JobCardsView.tsx`, `JobCardModal.tsx`, `PackingView.tsx`, `BillingView.tsx`, `CalibrationView.tsx`, `Capa8DView.tsx`, `ProductionOfferingView.tsx`, `HRLeaveView.tsx`, `PaintMixingView.tsx`)
  - Files touched:
    - `src/portal/components/SuperAdminDeleteModal.tsx`, `src/portal/PortalApp.tsx`, `src/portal/components/RecordDetailsModal.tsx` (`SuperAdminDeleteModal`, `danger` action variant, search `SuperAdminDeleteModal`): Added global `SUPER_ADMIN`-only confirmation modal requiring manual character-by-character typing of `DELETE` (`onPaste` / multi-char autofill blocked) with downstream cascade list.
    - `src/portal/context/PortalStoreContext.tsx` (`superAdminDeleteRecord`, `openSuperAdminDeleteConfirm`, `cascadeRemoveJobCards`, `cascadeRemoveGrnsAndBatches`, search `superAdminDeleteRecord`): Implemented forward-only cascading delete across all ERP entities (`INWARD -> IQC -> GRN -> STOCK_BATCH -> PRIORITY -> JOB_CARD -> MRN -> FPA -> IPQC -> OQC/PDI -> PACKING -> BILLING -> OUTWARD -> GATE_PASS`, plus `CALIBRATION`, `CAPA_8D`, `PRODUCTION_OFFERING`, `HR_LEAVE`, `PAINT_MIX`), resetting upstream statuses when deleting downstream steps.
    - Views & Modals (`GatePassView.tsx`, `QAView.tsx`, `StoresView.tsx`, `BatchLedger.tsx`, `JobCardsView.tsx`, `JobCardModal.tsx`, `PackingView.tsx`, `BillingView.tsx`, `CalibrationView.tsx`, `Capa8DView.tsx`, `ProductionOfferingView.tsx`, `HRLeaveView.tsx`, `PaintMixingView.tsx`): Added strict `SUPER_ADMIN`-only Delete triggers wired through `openSuperAdminDeleteConfirm` (and gated `JobCardsView`/`JobCardModal` delete to `SUPER_ADMIN`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.28s`).

- 2026-12-04: Restricted Inward (1/1 Pre-IQC Fix) & IQC (1/1 Pre-GRN Correction) Strict Stage Limits With Timestamped Audit History (`portalTypes.ts`, `portalAuth.ts`, `PortalStoreContext.tsx`, `GatePassView.tsx`, `QAView.tsx`, `InwardCorrectionHistoryPanel.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts`, `src/portal/utils/portalAuth.ts` (`MAX_GATE_INWARD_EDITS`, `MAX_IQC_CORRECTIONS`, `gateCorrectionCount`, `iqcCorrectionCount`, `getInwardCorrectionAccess`, `buildInwardFieldDiffs`, search `MAX_GATE_INWARD_EDITS`): Enforced strict `1/1` Gate Inward edit limit (Pre-IQC) and `1/1` IQC Gate-correction limit (Pre-GRN) across all roles (including Super Admin/Director/Plant Head), with zero GRN/Stores Inward editing.
    - `src/portal/context/PortalStoreContext.tsx` (`correctMaterialInward`, `submitMasterIQCReport`, `targetStage: 'IQC'`, search `targetStage`): Enforced strict `1/1` commit counters separately on `GATE_INWARD` and `IQC` stages, preserved frozen `v1` `originalSnapshot`, and appended `v2`/`v3` timestamped field-diff entries.
    - `src/portal/views/GatePassView.tsx`, `src/portal/views/QAView.tsx`, `src/portal/components/InwardCorrectionHistoryPanel.tsx` (`handleSaveIqcGateCorrection`, `Save & Lock (1/1)`, `Updated by IQC Team`, search `handleSaveIqcGateCorrection`): Replaced non-locking IQC toggles with explicit `Save & Lock (1/1)` commit + Cancel revert, hid Gate edit banner post-IQC/GRN, added `Receiving Date` to IQC Step 1/Report cards, displayed `Updated by IQC Team` badge in Gate Inward modal, and rendered `InwardCorrectionHistoryPanel` directly inside IQC Step 1, Step 2, Pending Details, Report Details, and Gate Inward Details.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.33s`).

- 2026-12-04: Standardize All ERP Ownership & Party Labels Strictly to Customer & Vendor (`portalAuth.ts`, `GatePassView.tsx`, `QAView.tsx`, `StoresView.tsx`, `JobCardsView.tsx`, `PackingView.tsx`, `DashboardView.tsx`, `BatchLedger.tsx`, `UniversalJobModal.tsx`, `QuickInwardModal.tsx`, `CreateGRNModal.tsx`, `OfficialGRNDocument.tsx`, `ListFilterBar.tsx`, `JobCardModal.tsx`, `DailyAssignmentModal.tsx`, `UniversalEmailModal.tsx`, `BalanceReturnModal.tsx`, `PortalSidebar.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`formatMaterialOwnership`, search `formatMaterialOwnership`): Added canonical `'Customer' | 'Vendor'` ownership label mapper while keeping internal stored keys (`'Party Material'` / `'Internal Company'`) backwards-compatible for existing records.
    - All views, modals, filters, sidebar items & PDFs: Replaced `Party Material`, `Company Stock`, `Internal Company`, `Company Material`, `Party / Customer`, `Customer / Party`, `Party / Supplier`, and generic `PARTY NAME` UI labels cleanly with `Customer` vs `Vendor` (and `Customer / Vendor` for dual-ownership tables).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.46s`).

- 2026-12-04: Dedicated Sub-Role Access Selection Across All Main ERP Modules (`portalAuth.ts`, `UserManagementView.tsx`, `PortalSidebar.tsx`, `GatePassView.tsx`, `StoresView.tsx`, `JobCardsView.tsx`, `PackingView.tsx`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`MODULE_SUB_OPTIONS`, `getAllowedSubKeys`, `canAccessModuleSubTab`, `getDefaultSubIdsForRole`, search `MODULE_SUB_OPTIONS`): Unified granular `<module>:<subtab>` tokens across `gatepass` (`Inwards`, `Outwards`, `Vehicles`, `Vendors`), `stores` (`Inward GRN`, `Stock Ledger`, `Stock & Issues`, `FG Dispatch`), `jobcards` (`Master Job Cards`, `Store Demands`, `Booth Fleet`), `qa` (`IQC`, `FPA`, `IPQC`, `OQC`, `PDI`), and `packing` (`Packing Queue`, `FG Stock & QR`) with backwards-compatible legacy fallback.
    - `src/portal/views/UserManagementView.tsx` (`toggleSubPermission`, `applyModuleSubPreset`, `formatModuleSubSummary`, search `pick dedicated sections below`): Rendered selectable sub-role toggle chips + quick presets on every multi-tab module in Create/Edit Staff modal and displayed exact allowed sub-roles in directory summary & View modal.
    - `src/portal/components/PortalSidebar.tsx`, `src/portal/views/GatePassView.tsx`, `StoresView.tsx`, `JobCardsView.tsx`, `PackingView.tsx` (`getAllowedSubKeys`, search `getAllowedSubKeys`): Clamped initial/sidebar tab selection and filtered visible top tabs to only permitted sub-roles per user account.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.47s`).
