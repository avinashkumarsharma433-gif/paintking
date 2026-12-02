# WORKING SET

- 2026-12-02: Redesigned `RETURNS` Dashboard & `<RecordDetailsModal />` Popup (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`RETURNS` tab, `selectedReturnSlipForView`): Removed duplicate inline banner/sub-filter pills (`returnSubFilter`) and moved `20:45 Cutoff` into the top toolbar beside `Process Return (RTN)`; rebuilt Desktop list as clean 4-key `w-full table-fixed` columns (`RTN SLIP NO`, `DATE`, `PARTY / RETURNED BY`, `QTY`, `ACTION: View Details`) and `<640px` Mobile cards as balanced 4-row cards; added `<RecordDetailsModal />` popup with 4-slot Hero Strip, Desktop/Mobile returned material breakdown (`Issued`/`Processed`/`Claimed`/`Var`), signoffs, and `Verify & Restock to Batch` / `Supervisor Sign-Off` actions.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`9.32s`).

- 2026-12-02: Redesigned GRN Register View Details Popup with `<RecordDetailsModal />` (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`selectedGrnForView`): Replaced legacy `OfficialGRNDocument` popup with the unified PaintKing `<RecordDetailsModal />` (4-slot Hero Strip, Spec Grid, Desktop 6-column breakdown table, Mobile Stock-Ledger-style item cards with Invoiced/Variance/IQC OK/Rejection details, Store+QA signoffs, `Download GRN PDF` + optional `IQC PDF` actions, zero emerald/blue/black buttons).
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`9.05s`).

- 2026-12-02: MIN Slip Painter Name Deduplication & `Print Slip` ➔ `Close` Button (`StoresView.tsx`, `portalTypes.ts`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`groupPainterDemandsByPainter`): Normalized base `painterName` before `(Booth/Code)` so two assignments for the same painter consolidate as 1 painter instead of duplicating `Sonu, Sonu`.
    - `src/portal/views/StoresView.tsx` (`selectedIssueSlipForPrint`): Deduplicated `Issued To` / `Received By (Floor)` directly on render, and replaced `Print Slip` footer action with balanced `Close` beside `Download PDF`.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-02: MIN Slip, IQC Lot & RecordDetailsModal Mobile Card Standardization (`StoresView.tsx`, `RecordDetailsModal.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx`: Replaced `truncate` with `break-words` on Hero Slots & Spec Grid fields so multi-GRN refs and party names wrap cleanly without `...` clipping.
    - `src/portal/views/StoresView.tsx`: Deduplicated `resolvedIssuedTo` in `allIssuedSlips`; removed hardcoded single `Part Code`/`Part Description` from `selectedIssueSlipForPrint` top Spec Grid (moved `PART CODE` & `BATCH / GRN` into Desktop table & Mobile Stock-Ledger-style cards, merged duplicate consumable lines); added full mobile card props (`mobileTitle`, `mobileSubcode`, `mobileQty`, `mobileSubQty`) to `selectedIssueSlipForPrint`, `selectedPendingJobForView`, and `selectedMrnForView`.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`8.55s`).

- 2026-12-02: Removed Redundant Bottom `Close` Buttons from View Details Modals (`RecordDetailsModal.tsx`, `JobCardsView.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx`: Removed bottom `Close` button and rendered sticky action footer only when `actions.length > 0` (using header `X` for closing); full-width single-action layout on mobile (`grid-cols-1`).
    - `src/portal/views/JobCardsView.tsx` (`selectedReqForView`) & `src/portal/views/QAView.tsx` (`selectedJcForCompletedIpqcModal`): Removed standalone bottom `Close`-only footers where top-right `X` close already exists.
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-02: Stock Ledger Mobile Issued Qty & Model-Wise Running Deduction Trail (`BatchLedger.tsx`, `RecordDetailsModal.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx`: Added optional `mobileSubQty` on `RecordDetailTableRow` so mobile item breakdown displays exact `Issued` alongside `Bal` cleanly.
    - `src/portal/components/BatchLedger.tsx`: Updated mobile breakdown rows to show `Bal` + `Issued`, fixed `getBatchDeductions` to strictly match each model/batch via `requisitionLines` / `batchId` (eliminating cross-model duplicate entries and wrong units), and rebuilt `FLOOR ISSUE DEDUCTIONS` with responsive Desktop 4-column table + Mobile model-wise running balance cards (`Issued` & `Remaining Bal`).
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`8.85s`).

- 2026-12-02: Enforced PaintKing Business Theme Colors (Removed Green/Blue Classes) (`RecordDetailsModal.tsx`, `StoresView.tsx`, `BatchLedger.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx`, `src/portal/components/BatchLedger.tsx`, `src/portal/views/StoresView.tsx`, `src/portal/views/GatePassView.tsx`: Replaced all `emerald-*` and `blue-*` visual badges, emphasis values, status text, banners, icons, and the `bg-emerald-700` payment unlock CTA with PaintKing Business Theme tokens (`#c09748` Gold, `#faf3e0`/`#f4e5be`/`#8a6521` Champagne/Deep Gold, `#17191c` Charcoal, `#f2f2f3`/`#dcdfe4` Neutral Mist) while preserving external TypeScript union keys.
  - Status: Verified with `Select-String` (`0` visual green/blue classes left), `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build` (`12.36s`).

- 2026-12-02: Balanced 4-Row Mobile Cards in Floor Demands (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx` (`REQUISITIONS` mobile cards): Rebuilt `<640px` Floor Demands cards into the balanced 4-row layout (`MRN No` + `Date`, `Party Name` + `Job Card`, `Demanded` + `Issued`, and `Pending/Status` + `View Details`/`Issue` footer).
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-02: Balanced 4-Row Mobile Cards in Stock Ledger (`BatchLedger.tsx`)
  - Files touched:
    - `src/portal/components/BatchLedger.tsx`: Rebuilt `<640px` mobile Stock Ledger cards into a balanced 4-row layout (`Lot/Ref` + `Date`, `Party/Material` + `Models/Shades`, `Inward` + `Issued`, and `Balance` + `View Details` footer).
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).

- 2026-12-02: Hid Redundant Toolbar Record Count Text on Mobile in Store Dashboard (`StoresView.tsx`)
  - Files touched:
    - `src/portal/views/StoresView.tsx`: Changed left toolbar count summary wrapper to `hidden md:flex` so mobile (`<768px`) doesn't repeat `1 Pending IQC` / tab counts already shown in Canvas Tabs above, and added `ml-auto md:ml-0` on optional right CTA (`Returns` / multi-select `FG Dispatch`).
  - Status: Verified with `npx tsc --noEmit` and `npm run lint` (`0` errors).
