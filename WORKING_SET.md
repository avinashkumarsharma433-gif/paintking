# WORKING SET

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

- 2026-12-04: Redesign Users & Access Console in PK-OS Editorial Luxury Design (`UserManagementView.tsx`)
  - Files touched:
    - `src/portal/views/UserManagementView.tsx` (`UserManagementView`, `openCreateModal`, `openEditModal`, `handleSaveUser`, `selectedUserForView`, search `PK-SYS-USR • STAFF ACCESS & CREDENTIALS`): Removed bloated top banner & 3 KPI cards in favor of clean status pill tabs (`All Staff`, `Active`, `Suspended`), champagne CTA & `Refresh` pill, unified search + `<PKDropdown />` Plant/Role filter bar, 4-column desktop table + upgraded mobile cards with `View` (`<RecordDetailsModal />`), `Edit`, `Suspend/Activate`, and `Delete`, plus a sleek Create/Edit modal (sticky `[X]` close only, non-sticky header, scroll-end footer, `<PKDropdown />` Role & Plant selectors restricting `'ALL'` to Super Admin/Director, show/generate password, and cleaned module toggles).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`9.09s`).

- 2026-12-04: Remove 'All Plants' Mode & Auto-Repair Orphaned Plant Records (`PortalSidebar.tsx`, `PortalHeader.tsx`, `PortalStoreContext.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx`, `src/portal/components/PortalHeader.tsx`: Removed `All Plants` (`'ALL'`) option from Desktop & Mobile plant dropdowns (`Mumbai`, `Haridwar`, `Vasai`, `Vapi` only).
    - `src/portal/context/PortalStoreContext.tsx` (`normalizeConcretePlant`, `repairOrphanInwardPlants`, `repairOrphanGenericPlant`, `setActivePlant`, `hydrateCloudState`): Defaulted `activePlant` cleanly to a concrete plant unit, cleared any stored `pk_active_plant = 'ALL'`, blocked setting `'ALL'`, and auto-repaired any `MaterialInwardRecord`/`IQC`/`GRN`/`StockBatch`/`GatePass`/`Outward` records holding `plant: 'ALL'` or invalid/blank plant (inferring Mumbai/Vapi/Haridwar by vehicle prefix or user default).
    - `src/portal/views/GatePassView.tsx` (`handleInwardSubmit`, search `Material Inward entry karne se pehle`): Added explicit concrete-plant validation guard before saving any inward.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Smooth GPU Slide Animation & Fix Lag on Mobile Sidebar Drawer (`PortalSidebar.tsx`, `PortalApp.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`SidebarBody`, search `Always-mounted GPU layer`): Switched mobile drawer from remounting `<AnimatePresence>` on open to an always-mounted GPU-composited `<aside>` + backdrop (`translate-x-0` / `-translate-x-full`, `duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`, zero `backdrop-blur`) for visible, lag-free 60fps slide-in/out and wrapped `SidebarBody` in `React.memo`.
    - `src/portal/PortalApp.tsx` (`activeTabContent`, `handleNavigateTab`, search `activeTabContent`): Memoized active view rendering so toggling `mobileNavOpen` never re-renders heavy ERP views (`QAView`, `StoresView`, `JobCardsView`) mid-animation.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Responsive Pill Sidebar, Mobile-Only Submenu Dropdowns & Single-Open Accordion (`PortalSidebar.tsx`)
  - Files touched:
    - `src/portal/components/PortalSidebar.tsx` (`toggleSection`, `handleTabClick`, `handleSubItemClick`, `isDevExpanded`, search `lg:hidden overflow-hidden`): Hid module sub-menu chevrons and expandable trees on Desktop (`lg:hidden`) while preserving them on Tablet/Mobile drawer and keeping `Development (Draft • 4)` expandable on all viewports, enforced strict single-open accordion state (opening any module or `Development` collapses all others), and converted active sidebar selection buttons and sub-items to full `rounded-full` pills.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-04: Standardize All QC Forms (`FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx` (`scrollBodyRef`, search `Sticky Floating Close Button Only`): Applied Master IQC modal layout across all 4 gate forms — pinned only the `[X]` close button top-right (`absolute z-20`), moved title/stepper header and bottom action footer inside the scrollable body (`overflow-y-auto`) with auto-scroll to top on step transitions/errors, and stripped redundant subtitle & duplicate badge clutter.
    - `src/portal/views/QAView.tsx` (`batchOqcScrollBodyRef`, `showUniversalIqcModal`, `showUniversalQaModal`, `renderIqcMaterialLineItemsTable`, search `Batch Line Models`): Applied the same sticky `[X]` + scrollable header/footer rule to Batch OQC and Universal IQC/QA modals, and replaced comma-joined multi-model strings in Batch OQC Step 1 with the horizontally scrollable `Batch Line Models` table.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build` (`8.95s`).

- 2026-12-04: Maximize Master IQC Scroll Space (Sticky Close Button Only, Non-Sticky Header & Scroll-End Footer) (`QAView.tsx`)
  - Files touched:
    - `src/portal/views/QAView.tsx` (`showMasterIqcModal`, `iqcScrollBodyRef`, search `Sticky Floating Close Button Only`): Pinned only the `[X]` close button top-right (`absolute`), moved both the title/stepper header and the bottom `Cancel`/`Next: Sampling`/`Back`/`Submit IQC Report` action bar inside the scrollable `<form>` container so they scroll naturally for maximum workspace, and reset scroll to top on step change or validation error.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).
