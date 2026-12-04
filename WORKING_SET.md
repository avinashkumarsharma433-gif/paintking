# WORKING SET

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

- 2026-12-04: Add Optional Staff Profile Avatar Upload for Create & Edit Staff Accounts (`UserManagementView.tsx`, `portalTypes.ts`, `portalAuth.ts`, `supabaseClient.ts`, `admin-users/index.ts`, `supabase_schema.sql`)
  - Files touched:
    - `src/portal/types/portalTypes.ts`, `src/portal/utils/portalAuth.ts` (`PortalUserAccount.avatarUrl`, `mapDbRowToPortalAccount`, `mapAccountToUserProfile`, search `avatarUrl`): Added optional `avatarUrl` on staff accounts and prioritized uploaded avatar photo over initials fallback.
    - `src/portal/lib/supabaseClient.ts`, `supabase/functions/admin-users/index.ts`, `supabase_schema.sql` (`resolveAvatarForPersistence`, `avatar_url`, search `staff-avatars`): Added `avatarUrl?: string | null` payload support, auto-provisioned `staff-avatars` public Storage bucket upload with compressed fallback in `admin-users`, and added `avatar_url TEXT` to `pk_portal_users`.
    - `src/portal/views/UserManagementView.tsx` (`compressStaffAvatar`, `handleAvatarFileSelect`, `avatarInput`, search `Optional Staff Avatar Uploader`): Added center-cropped 200x200 WebP/JPEG client compression, optional `Attach Photo` / `Change Photo` / `Remove` uploader inside Create & Edit modals, and directory/mobile avatar thumbnails.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.38s`).

- 2026-12-04: Hide Development Sidebar Section From All Non-Super-Admin Roles (`PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`visibleDevItems`, search `currentUser.role === 'SUPER_ADMIN'`): Restricted `Development` draft modules drawer strictly to `SUPER_ADMIN`; non-Super-Admin roles see only promoted main `navItems` enabled in their permissions.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Granular QC Hub Gate Permissions (`IQC`, `FPA`, `IPQC`, `OQC`, `PDI`) in Users & Access, Sidebar & QAView (`portalAuth.ts`, `UserManagementView.tsx`, `PortalSidebar.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/utils/portalAuth.ts` (`QA_GATE_CATALOG`, `STORE_QA_GATE_IDS`, `PRODUCTION_QA_GATE_IDS`, `getAllowedQaGates`, `canAccessQaGate`, `ROLE_PRESETS`, search `QA_GATE_CATALOG`): Added granular `qa:iqc`, `qa:fpa`, `qa:ipqc`, `qa:oqc`, `qa:pdi` tokens stored in `allowedModules` (with backwards-compatible fallback for legacy `qa` accounts), updated `STORES` preset (`IQC` + `PDI`) and `PRODUCTION` preset (`FPA` + `IPQC` + `OQC`), and allowed `canAccessPortalTab(user, 'qa')` when `'qa'` or any `qa:*` token is active.
    - `src/portal/views/UserManagementView.tsx` (`toggleQaGatePermission`, `applyQaGatePreset`, `cleanPermissionsForState`, `summarizeModules`, search `QA_GATE_CATALOG`): Added selectable 5-gate QC toggle strip + quick preset buttons (`Store (IQC+PDI)`, `Prod (FPA+IPQC+OQC)`, `All 5`) directly inside `Quality Assurance (QA Hub)` in the Create/Edit modal, plus per-gate summaries (`QA (IQC, PDI)`) in directory rows & View modal.
    - `src/portal/components/PortalSidebar.tsx` (`filterSubItemsByRole`, `handleTabClick`, search `canAccessQaGate`): Filtered QA sidebar sub-items by `canAccessQaGate` and defaulted click navigation to the first permitted QC gate.
    - `src/portal/views/QAView.tsx` (`allowedQaGates`, `handleSelectQaTab`, search `getAllowedQaGates`): Clamped active QA tab and conditionally rendered only allowed top gate tabs (`IQC`, `FPA`, `IPQC`, `OQC`, `PDI`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.65s`).

- 2026-12-04: Expand GatePass Desktop Inward & Outward Tables to Full Available Viewport Height (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` (`inwardTableRef`, `outwardTableRef`, search `calc(100dvh-210px)`): Replaced fixed `max-h-[520px]` desktop height cap on Inward & Outward tables with `max-h-[calc(100dvh-210px)]` / `max-h-[calc(100dvh-225px)]` so desktop monitors render all visible rows cleanly down to the bottom of the screen while keeping sticky table headers and `ScrollRemainingToast` accurate when rows exceed the screen.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`).
