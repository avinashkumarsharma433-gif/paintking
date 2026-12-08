# WORKING SET

- 2026-12-09: Master Job Card Execution Tracker & Ultra-Clean 3-Tab Simplification (`JobCardModal.tsx`, `src/portal/components/jobcard/*`)
  - Files touched:
    - `src/portal/components/JobCardModal.tsx` (`JobCardModal`, search `Single Slim Context Strip`): Sticky header + slim context strip (zero duplicate headings), scrollable 3-tab switcher, and compact footer (`Audit Trail`, `Return Leftover to Store`, `Offering Slip`, `Download PDF Slip`, `Close`), preserving `PRINT` slip and child modals.
    - `src/portal/components/jobcard/JobCardOverviewTab.tsx` (`JobCardOverviewTab`, search `export const JobCardOverviewTab`): 4 symmetric KPIs + progress bar with inline `FPA` button, 2-col Parts & Painters cards, and single collapsed-by-default `Materials & Shift Log` toggle (`Chemicals` | `Shifts`).
    - `src/portal/components/jobcard/JobCardPaintersTab.tsx` (`JobCardPaintersTab`, search `export const JobCardPaintersTab`): Single-bar painter pills + `PKDropdown` task picker, 4 KPIs, inline EOD/Chemical/Add-Target drawers, and single tabbed `Chemicals` | `Activity` card.
    - `src/portal/components/jobcard/JobCardQualityTab.tsx` (`JobCardQualityTab`, search `export const JobCardQualityTab`): Direct Gate 1 (FPA) metrics + single metadata row and Gate 2 (IPQC) audits list with PDF export buttons.
  - Status: Verified with `npx.cmd tsc --noEmit` and `npm.cmd run build` (`21.00s`); normalized to compact ERP sizing (`h-7`/`h-8` pills, `rounded-[20px] p-3 sm:p-4`, `text-sm sm:text-base` KPIs).

- 2026-12-08: Super Admin MRN Delete Buttons in Stores Floor Demands & MRN Details Modals (`StoresView.tsx`, `JobCardsView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`Floor Demands` desktop row, mobile card, `selectedMrnForView` modal `actions`, search `Floor Material Demand (MRN)`): Added `SUPER_ADMIN`-only `Trash2` / `Delete MRN` triggers wired to `openSuperAdminDeleteConfirm` (`entityType: 'MRN'`).
    - `src/portal/views/JobCardsView.tsx` (`selectedReqForView` modal `actions`, search `Store Material Demand (MRN)`): Added `SUPER_ADMIN`-only `Delete MRN` action button inside MRN `View Details` modal.
  - Status: Verified with `tsc --noEmit`.

- 2026-12-08: Super Admin Push Notification Test Lab Across All 16 ERP Workflow Events (`supabase/functions/push-notify/index.ts`, `pushNotifications.ts`, `PushNotificationLab.tsx`, `UserManagementView.tsx`)
  - Files touched:
    - `supabase/functions/push-notify/index.ts` (`computeWorkflowRecipients`, `explainTargetUserRouting`, `list_subscription_summary`, `admin_test_event`, search `admin_test_event`): Added `SUPER_ADMIN`-only subscription device summary and targeted/simulated event dispatch diagnostics while preserving existing `notify_workflow` & `test_self`.
    - `src/portal/utils/pushNotifications.ts` (`WORKFLOW_PUSH_EVENT_CATALOG`, `evaluateUserEventRoute`, `fetchPushSubscriptionSummaries`, `sendAdminTestPushNotification`, search `WORKFLOW_PUSH_EVENT_CATALOG`): Added catalog of all 16 factory workflow push events, client-side route preview helper, Edge Function deploy-detection helper, and admin test APIs.
    - `src/portal/components/PushNotificationLab.tsx`, `src/portal/views/UserManagementView.tsx` (`PushNotificationLab`, `openPushLabForUser`, search `Notification Test Lab`): Added `Notification Test Lab` tab + per-staff `Test Alerts` triggers in `Users & Access` to target any active profile (e.g. Aradhna), inspect registered devices, send individual or all 16 events (`Direct` or `Simulate Real Workflow`), and view live delivery diagnostics.
  - Status: Verified with `tsc --noEmit` and `npm run build` (`push-notify` Edge Function must be deployed to Supabase via `npx supabase functions deploy push-notify --no-verify-jwt`).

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
