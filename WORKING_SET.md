# WORKING SET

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

- 2026-12-03: Minimalist Upload Manual Photo View in FPA Modal (`FPAModal.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`renderTraceabilityDetailsCard(false)`, `PHOTO_UPLOAD` view): Removed info banner, `Line Parameter Verification` (`Viscosity`/`Gloss`), and `Inspector Sign-Off & Remarks` clutter from `Upload Manual Photo` mode, keeping strictly (1) prefilled Business Details, (2) 2 proof photo upload fields, and (3) the 2 bottom QC Decision buttons (`Approved` / `Hold`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Fix Inner Checklist Scroll Trapping Across QC Modals (`FPAModal.tsx`, `IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `QAView.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx`: Removed unnecessary `max-h-[580px] sm:max-h-[360px] overflow-y-auto overscroll-contain` wrapper on 6-row `Visual Audit (S1–S5)` so wheel/touch gestures inside the list scroll the parent modal body smoothly.
    - `src/portal/components/IPQCModal.tsx`, `OQCModal.tsx`, `PDIModal.tsx`, `QAView.tsx`: Changed inner checklist containers from `overscroll-contain` to `overscroll-auto` so non-overflowing or boundary-reached checklists chain scroll smoothly to the outer modal body.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Side-by-Side Gallery/Files & Camera Upload Triggers (`ProofPhotoUploadSlot.tsx`, `FPAModal.tsx`, `IPQCModal.tsx`)
  - Files touched:
    - `src/portal/components/ProofPhotoUploadSlot.tsx`: Extracted shared PK-OS proof photo uploader rendering side-by-side **`Gallery / File`** + **`Camera`** buttons strictly on Mobile & Tablet (`<1024px`, `lg:hidden`), and a single clean **`Choose Image File`** button on Desktop (`>=1024px`, `hidden lg:flex`).
    - `src/portal/components/FPAModal.tsx` & `src/portal/components/IPQCModal.tsx`: Replaced all 5 duplicated proof upload blocks with `<ProofPhotoUploadSlot />` and cleaned unused icon imports.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Upgrade QA Photo Upload Max Resolution to `2000×2000px` (`imageCompression.ts`, `FPAModal.tsx`, `IPQCModal.tsx`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts` (`renderCompressedCanvas`, `uploadCompressedProofToCloudinary`), `src/portal/components/FPAModal.tsx` (`handlePhotoUpload`), `src/portal/components/IPQCModal.tsx` (`handlePhotoUpload`, search `2000`): Raised max proportional image dimension from `1200px` to `2000px` (`2000×2000px` cap) and JPEG quality from `0.75` to `0.85` so text on uploaded manual sheets remains crisp and legible.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Optional Gloss Value (60° GU) in FPA Form, PDF & Details (`portalTypes.ts`, `FPAModal.tsx`, `pdfStandardHeader.ts`, `QAView.tsx`)
  - Files touched:
    - `src/portal/types/portalTypes.ts` (`FPARecord.glossGU`): Added optional `glossGU?: number` field.
    - `src/portal/components/FPAModal.tsx` (`glossGU`, search `Gloss (60° GU)`): Added optional `Gloss (60° GU)` numeric input beside `Paint Viscosity (s) *` in `Line Parameter Verification`, resetting on open and persisting on submit in both modes.
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardFPAPdf`) & `src/portal/views/QAView.tsx` (`selectedFpaToView`): Included Gloss (`GU`) alongside Ford-4 Viscosity in FPA PDF and Details modal when entered.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Real Paint Description, Colour/Finish & Assignment Resolution (`FPAModal.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`useEffect`, search `collectedShades`): Removed fake `"Multi-Colour / Painter-Wise Industrial Basecoat"` and `${partDescription} Family` fabrications; resolved real Paint Description & Colour/Finish across linked `painterAssignments` (`colorShade`, `plannedMaterials`), `matchingRequisitions` (`colorName`, `painterDemands`, `requisitionLines`), `assignmentMaterialLogs`, `stockBatches`, `materialInwardLogs`, and `paintMixing`, showing `N/A` cleanly when unlinked.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Real MIN/StockBatch/AssignmentLog Chemical Linking & N/A Fallbacks (`FPAModal.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`matchingRequisitions`, `linkedAssignmentLogs`, `renderTraceabilityDetailsCard`, search `Paint Batch No`): Removed fake `'Inward Linked'` and hardcoded painter/booth fallback strings, replacing all unavailable fields with `'N/A'`; fixed real batch linking by reading Store MIN `requisitionLines[].issuedLines`, `batchLines` joined with `stockBatches` by `batchId`, `assignmentMaterialLogs` + `painterAssignments[].materialLogs`, `paintMixing`, and GRN/itemCode/WO-linked `materialInwardLogs`.
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardFPAPdf`, search `PAINT & THINNER BATCH NO.`): Replaced `'-'` fallbacks with `'N/A'` cleanly to match UI.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.
