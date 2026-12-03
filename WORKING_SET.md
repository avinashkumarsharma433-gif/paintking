# WORKING SET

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

- 2026-12-03: Auto-Prefill FPA Date/Paint/Thinner Batches & Remove Startup/Approval Inputs (`FPAModal.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`useEffect` batch resolver, `renderTraceabilityDetailsCard`, search `Line Parameter Verification`): Made `Date`, `Paint Batch No`, and `Thinner Batch No` read-only prefilled fields resolved cleanly across `jobCard`, `matchingRequisition.issuedBatchLines`, `matchingPaintMixing`, `stockBatches`, and `materialInwardLogs` (matching plant + itemCode/type); removed `Startup Time` and `Approval Time` inputs and unused `PaintkingDatePicker` import.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Canonical PK-OS 2-Zone Detail & Input Template (`FPAModal.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`renderTraceabilityDetailsCard`, search `Line & Batch Verification Inputs`): Replaced pill-chip header box with PaintKing's canonical `RecordDetailsModal` 2-Zone editorial layout (Zone 1 `#faf7ed` Champagne hero strip for `Report No`, `Work Order No`, `Painter Name`, `Painting Booth`; Zone 2 `#fafafb` 3-col metadata grid with `break-words` for `Customer`, `Part Code`, `Part Description`, `Family`, `Paint Description`, `Colour / Finish`; Zone 3 clean white 3x2 card for editable inputs `Date`, `Paint Batch Number`, `Thinner Batch Number`, `Paint Viscosity (s)`, `Startup Time`, `Approval Time`); removed `showEditDetails`, `Pencil`, and `formatDateDDMMYYYY`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`) and `npm run build`.

- 2026-12-03: Clean Decluttered FPA Traceability Card (`FPAModal.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`renderTraceabilityDetailsCard`, search `Edit FPA Header Details`): Removed duplicate card subheader banner and `•`-concatenated truncation fields; restored clean 4-column summary (`Part & Code`, `Colour / Finish`, `Painter & Booth`, `Paint Spec`) + conditional metadata chips (`Date`, `Family`, `Paint`, `Thinner`) + compact `Edit` pill toggle + 3-col `Viscosity / Startup Time / Approval Time` row.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).
