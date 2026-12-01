# WORKING SET

- 2026-12-01: Consolidated Store MRN Painter Floor Report by Unique Painter Name & Full Paint Totals (`portalTypes.ts`, `PortalStoreContext.tsx`, `StoresView.tsx`, `IssueWizardModal.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`groupPainterDemandsByPainter`), `src/portal/context/PortalStoreContext.tsx` (`buildConsolidatedFloorDemand`, `distributeBatchMaterials`), `src/portal/views/StoresView.tsx`, & `src/portal/components/IssueWizardModal.tsx`: Grouped `painterDemands` by unique painter name so 1 painter assigned 2 colour splits shows `1 Painter Assigned` with full combined party pieces (`7,424 Pcs`) and full combined paint/thinner (`10 Litres` / `5 Litres`) instead of splitting into `2.95 + 7.05` rows, while multiple distinct painters still display separately by name.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: One-Time Shraddha Die Plastic Job Card Reset & Full `deleteJobCard` Store/QA Cleanup (`PortalStoreContext.tsx`)
  - Files touched:
    - `src/portal/context/PortalStoreContext.tsx`: Added one-time idempotent hydration cleanup (`pk_reset_shraddha_jc_v1`) that deletes all existing **Shraddha Die Plastic** Job Cards (Master + splits), Painter Assignments, MRNs, and QA/Packing records, resets its Plant Head Priority back to `'Priority Assigned'`, and restores 100% of its GRN Store stock batches so the user can re-create the Job Card from scratch; also upgraded `deleteJobCard` to refund chemical batches and clean child cards + QA/Packing records.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`).

- 2026-12-01: Fixed Store 0-Balance Bug, Multi-Model GRN Batch Collisions & Partial MRN Allocation (`stockEngine.ts`, `CreateGRNModal.tsx`, `IssueWizardModal.tsx`, `StoresView.tsx`, `JobCardsView.tsx`, `PortalStoreContext.tsx`, `portalTypes.ts`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`materialTrackerList`) & `src/portal/views/JobCardsView.tsx` (`storeStockList`): Replaced faulty `totalInward - masterJobCard.targetQty` subtraction (which immediately forced Store Balance to `0` on any Master Job Card) with live `stockBatches` (`receivedQty` / `balanceQty`) and Store-issued MRN totals.
    - `src/portal/components/CreateGRNModal.tsx`, `src/portal/types/portalTypes.ts` (`resolveJobCardInwardParts`, `computeAssignmentBalance`) & `src/portal/context/PortalStoreContext.tsx` (`addGRN`, self-healing `useEffect` reconciler, `issueMaterialRequisitionWithBatches`, `upsertPendingFloorDemand`, `createMaterialRequisition`): Enforced unique per-row `partCode` & `batchId` (`SB-${grnNo}-${idx+1}-...`), auto-healed existing multi-model GRN `stockBatches` against actual Store-issued MRNs + returns, accumulated `issuedQty` when completing `'Partially Issued'` MRNs, and excluded `'Expired'`/`'Closed'` painter tasks from pending MRNs.
    - `src/portal/utils/stockEngine.ts` (`getEligibleSortedBatches`) & `src/portal/components/IssueWizardModal.tsx`: Fixed `'ALL'` plant rejection, stopped filtering raw unpainted party substrates by target paint shade, matched `sourceGrnNo` + `itemName`, tracked running `workingBatches` deductions across multi-line MRNs, and replaced single-batch `partyFallback` with multi-batch customer/GRN allocation + `'Partially Issued'` remaining-balance resume.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`).

- 2026-12-01: Simplified Inward Form into Centered Responsive Popup Modal (Full-Screen on Mobile) (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx`: Converted `showInwardModal` from a sprawling full-page 1520px canvas into a centered `sm:max-w-3xl sm:rounded-[24px] sm:max-h-[90dvh]` popup modal on desktop and a clean full-screen `h-[100dvh]` popup on mobile; simplified Step 1 (`1. Challan & Vehicle`) into a single unified 2-column form with a 2-pill category switch (`Party Material` / `Company Stock`) and Step 2 (`2. Materials`) into compact 12-column rows/cards + compact handover fields + single-row sticky footer, and cleaned up unused icon imports.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 8.80s).

- 2026-12-01: Mobile Responsiveness Pass — Module 1: Gate Pass Security (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx`: Made all 4 tabs (`INWARD`, `OUTWARD`, `GATE_PASS`, `MASTER_DIRECTORY`) and all 5 modals/wizards (`showInwardModal`, `selectedInward`, `selectedOutward`, `showOutwardModal`, `showPaymentModal`, `showVendorModal`) fully mobile-responsive (`375px–430px`): replaced `w-screen h-screen` overflow with `w-full h-[100dvh] overflow-x-hidden`, stacked Step 1 & Step 2 wizard action bars (`flex-col-reverse sm:flex-row`), added mobile row headers + top-right delete buttons and removed nested scroll traps in Part 2 material lists, added `<640px` stacked item cards in both Inward & Outward View Details modals (and fixed `colSpan={2}` in Outward `tfoot`), added Vehicle/Challan/Transporter metadata & 36px (`h-9`) buttons to Inward/Outward mobile cards, compacted Vehicles KPIs to a 3-column mobile strip, fixed GST/Phone & Vendor Catalog modal stacking, and replaced pitch-black `hover:bg-black` button styling per PK-OS rules.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 9.04s).

- 2026-11-30: Step 2 Role-by-Role E2E Dry-Run Audit & Bug Fixes Across All ERP Modules (`PortalStoreContext.tsx`, `PainterWorkspaceView.tsx`, `JobCardsView.tsx`, `PackingView.tsx`, `StoresView.tsx`, `GatePassView.tsx`, `QAView.tsx`, `FPAModal.tsx`, `IPQCModal.tsx`, `CalibrationView.tsx`, `PortalSidebar.tsx`, `HRSuiteView.tsx`, `HRLeaveView.tsx`, `HRAttendanceTerminal.tsx`, `HRAttendanceRegister.tsx`, `payrollCalculationService.ts`, `musterRollExportService.ts`, `shiftPunchService.ts`, `pdfStandardHeader.ts`, `portalTypes.ts`)
  - Verified fixes: Fixed `ShiftCloseModal` 3-arg `onCloseShift` & `verifyAndAcceptJob`/`rejectAndRequestRework` arg mismatches; fixed empty `assignedPainterName` matching every painter & 0-painter plant crash; synced `reassignPainterAssignment` MRN split/`latestReqsRef`; removed StrictMode double-restock in `acceptBalanceReturnSlip`; fixed `ALL` plant filter & `'ALL'` stamping across Stores/GatePass/Packing/FPA/Calibration; fixed `universalJobs` (`job.jobId`) outward update, Gate Pass vehicle card fields & outward PDF wrapping (`pdfStandardHeader.ts`); fixed `PackingView` split-OQC cross-bleed (`oqcReleaseId`), QA Gate role landing & PIR badge/FPA/IPQC/OQC reopen status; added HR role tab/sanction gating, Esc fullscreen listener, recognition voice deps, and local IST date (`getLocalIsoDate`) + overnight shift math across HR/Payroll/Muster Roll.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 10.07s).

- 2026-11-30: Connected Stores FG Dispatch Directly to Security Outward Gate Pass Queue (`portalTypes.ts`, `PortalStoreContext.tsx`, `GatePassView.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` & `src/portal/context/PortalStoreContext.tsx`: Added `gateOutwardPassNo` / `gateOutwardClearedAt` on `PackingSlipRecord` and `packingSlipNos` / `boxRangeLabel` / `totalBoxes` on `MaterialOutwardRecord`; `addMaterialOutwardRecord` auto-marks linked packing slips as gate-cleared (`gateOutwardPassNo`) and advances matching `universalJobs` to `7. Outward Dispatched`.
    - `src/portal/views/GatePassView.tsx`: Added `Stores Dispatched FG Lots — Ready for Gate Outward` queue (`pendingStoreDispatchedFgGroups`) with 1-click `Issue Outward Gate Pass`, badge indicator on `Outwards` tab, and free-text/datalist Tally Invoice Ref input.
    - `src/portal/views/StoresView.tsx`: Updated `FG_DISPATCH` tab to display live `Gate Out: {gateOutwardPassNo}` vs `Awaiting Gate Out` status.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 8.62s).

- 2026-11-30: Daily Painter Assignment Auto-Expiry & Active Task Reassign/Transfer (`portalTypes.ts`, `PortalStoreContext.tsx`, `ReassignPainterModal.tsx`, `JobCardsView.tsx`, `JobCardModal.tsx`, `PainterWorkspaceView.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` & `src/portal/context/PortalStoreContext.tsx`: Added `'Expired'` to `AssignmentStatus`, `expireStalePainterAssignments` auto-expiring past-date (`assignmentDate < today`) un-updated (`actualCompletedQty === 0`) Active tasks so `computeAssignmentBalance` automatically frees their qty back to Master JC, plus `reassignPainterAssignment` transferring remaining qty to a new Painter/Booth with linked assignment IDs, MRN sync, and `JobCard` audit progress log.
    - `src/portal/components/ReassignPainterModal.tsx`, `src/portal/views/JobCardsView.tsx` & `src/portal/components/JobCardModal.tsx`: Added direct `Reassign / Transfer` button on every `Active` painter task and `'Expired'` status pills/counters.
    - `src/portal/views/PainterWorkspaceView.tsx`: Moved `'Expired'` / closed daily assignments into `COMPLETED` History tab (`Daily Shift & Expired Assignment History`) while keeping `Active` queue clean.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 8.94s).

- 2026-11-30: Mandatory OUT Half-Day Payroll Rule, Pure Fullscreen Camera Kiosk, Auto-Schedule Window & Welcome/Bye Voice (`HRAttendanceTerminal.tsx`, `voiceService.ts`, `payrollCalculationService.ts`, `HRAttendanceRegister.tsx`, `HRSuiteView.tsx`, `hrAttendanceTypes.ts`)
  - Files touched:
    - `src/portal/services/payrollCalculationService.ts` & `src/portal/modules/hr/HRAttendanceRegister.tsx`: Past closed days with `IN` but missing `OUT` now auto-resolve to `HALF_DAY` (50% pay, 0 OT) and flag `Missing OUT (Half Day)`; `HRSuiteView.tsx` (`handleManualOverride`) restores full/half status when HR adds missing `OUT`.
    - `src/portal/services/voiceService.ts`: Updated `speakAttendanceConfirmation` to greet concisely with `Welcome {FirstName}` on `IN` and `Bye {FirstName}` on `OUT`.
    - `src/portal/modules/hr/HRAttendanceTerminal.tsx` & `src/portal/types/hrAttendanceTypes.ts`: Added `Pure Live Camera View` in Fullscreen (`pureCameraKioskMode`), `?kiosk=1` URL auto-kiosk launch, `Welcome / Bye` popup card, and `Auto Camera Schedule Window` (`scheduleStartTime` / `scheduleEndTime`) that automatically turns camera hardware ON/OFF.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 8.18s).

- 2026-11-28: Added Stores Billing Information Slip PDF (Tally Advice) & Parked Accounts in Development (`pdfStandardHeader.ts`, `StoresView.tsx`, `PortalSidebar.tsx`, `BillingView.tsx`)
  - Files touched:
    - `src/portal/utils/pdfStandardHeader.ts`: Added `downloadStandardBillingInfoSlipPdf` generating a compact Tally-ready Billing Information Slip PDF (Party, Order/JC No, No. & Kind of Pkgs, SAC 9989, Model/Colour Qty breakdown in `NO`, Total Pkgs & Total `NO`, and Tally description narration).
    - `src/portal/views/StoresView.tsx`: Added post-dispatch `Download Billing Info` button (per row, instant post-dispatch banner, and multi-select consolidated download) plus `ALL / IN_FG / DISPATCHED` filters in `FG_DISPATCH` tab.
    - `src/portal/components/PortalSidebar.tsx` & `src/portal/views/BillingView.tsx`: Marked `Billing & PO Rec` as `In Dev` (Tally Prime standby, code preserved without deletion) and added `6. FG Stock & Billing Slips` under `Stores`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 8.37s).

- 2026-11-27: Segregated FG Custody & Dispatch Permission to Stores Role (`PackingView.tsx`, `StoresView.tsx`)
  - Files touched:
    - `src/portal/views/PackingView.tsx`: Guarded `PDI` action (`canPerformPdi`: QA/Head/Admin only) and `Dispatch` action (`canDispatchFg`: `STORES`, `PLANT_HEAD`, `DIRECTOR`, `SUPER_ADMIN` only); Packing/Production see `With FG Store` pill after label printing.
    - `src/portal/views/StoresView.tsx`: Added `FG Stock & Dispatch` tab (`activeTab === 'FG_DISPATCH'`) with 4 KPI cards, PDI/Invoice status badges, OQC/PDI PDF downloads, mobile cards, and Stores-controlled `Dispatch FG` action (`dispatchFgStockFromPacking`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`).
