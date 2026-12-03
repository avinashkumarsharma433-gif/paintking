# WORKING SET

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

- 2026-12-03: Streamlined FPA Header Pill Bar (`FPAModal.tsx`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (header stepper bar, search `Upload Manual Photo`): Removed top duplicate 2-button mode bar (`Create FPA in Software` / `Upload Manual Sheet + Photo`), kept connected `1 — 2` software steps, and placed standalone unlinked `Upload Manual Photo` pill directly after step 2 on the same row.
  - Status: Verified with `npm run lint` (`tsc --noEmit`).

- 2026-12-03: Complete 14-Field FPA Header & Traceability Card (`FPAModal.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/components/FPAModal.tsx` (`renderTraceabilityDetailsCard`, `approvalTime`, `showEditDetails`): Added shared prefilled + editable traceability card in both Software Step 1 and Photo Upload mode displaying all 14 fields (`Date` via `PaintkingDatePicker`, auto `Report No`, `Part Description`, `Part Code`, `Family`, `Customer`, `Work Order Number`, `Paint Description`, `Paint Batch Number`, `Thinner Batch Number`, `Paint Viscosity`, `Painter Name`, `Painting Booth`, `Startup Time`, `Approval Time`) with inline `Edit Details` toggle and batch sync into `chemicalBatches`.
    - `src/portal/utils/pdfStandardHeader.ts` (`downloadStandardFPAPdf`, search `PART CODE, DESC & FAMILY`): Updated Section 1 metadata grid to explicitly print `Family`, `Part Description`, `Paint Batch`, `Thinner Batch`, `Startup Time`, and `Approval Time`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, `8.62s`).

- 2026-12-03: Organized Cloudinary Folder Hierarchy & Proof Metadata (`imageCompression.ts`, `FPAModal.tsx`, `IPQCModal.tsx`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts` (`buildCloudinaryProofTarget`, `uploadCompressedProofToCloudinary`, `CloudinaryProofUploadOptions`): Organized every Cloudinary upload into `paintking/erp_portal/<plant>/<category>/<YYYY-MM>/<job_card_or_wo>/<proof_type>_<part>_<timestamp>.jpg` (`asset_folder` + `public_id` + searchable `tags` & `context` metadata), with strict segment sanitization.
    - `src/portal/components/FPAModal.tsx` (`handlePhotoUpload`), `src/portal/components/IPQCModal.tsx` (`handlePhotoUpload`): Passed plant, gate (`fpa` / `ipqc`), Job Card / WO reference, date, part code, customer, and descriptive proof type (`manual_fpa_sheet`, `tape_master_sample`, `production_piece`, `ipqc_slot_<slot>`) on upload.
  - Status: Verified path builder + preset behavior, `npm run lint` (`tsc --noEmit`), and `npm run build`.

- 2026-12-03: Dual FPA & IPQC Mode (`SOFTWARE_FORM` vs `PHOTO_UPLOAD`) with Zero-Dependency Image Compression (`FPAModal.tsx`, `IPQCModal.tsx`, `QAView.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts` (`compressImageToDataUrl`): Added zero-dependency HTML5 `<canvas>` JPEG image compressor (max `1200px` dimension, `0.75` JPEG quality) for lightweight `localStorage` and Supabase `pk_portal_state` persistence.
    - `src/portal/types/portalTypes.ts` & `src/portal/context/PortalStoreContext.tsx` (`FPARecord`, `IPQCRecord`, `createFPARecord`, search `PHOTO_UPLOAD`): Added `submissionMode`, `manualDecision`, `manualReportPhotoUrl`, `tapeSamplePhotoUrl`, `productionPiecePhotoUrl`, and `ipqcPhotoUrl` fields while keeping legacy records backward-compatible (`SOFTWARE_FORM`), and updated `createFPARecord` so `PHOTO_UPLOAD` approvals unlock Job Card `fpaStatus = 'Approved'` cleanly.
    - `src/portal/components/FPAModal.tsx` (`submissionMode`, `hasSoftwareProofPhotos`, `handlePhotoUpload`, search `Upload Manual Sheet + Photo`): Added clean 2-mode pill toggle (`Create FPA in Software` vs `Upload Manual Sheet + Photo`); in `PHOTO_UPLOAD`, inspector uploads compressed manual sheet + piece photo, selects `Approved` / `Hold`, and submits directly; in `SOFTWARE_FORM` Step 2, added mandatory compressed image uploads for both `Tape Impression + Master Sample` and `Production Piece(s)` blocking release until both are attached.
    - `src/portal/components/IPQCModal.tsx` (`activeFpa`, `enforcedSubmissionMode`, `ipqcPhotoUrl`, search `enforcedSubmissionMode`): Resolved linked FPA by `jobCardNo`, `woNo`, or `customer + partCode` and automatically enforced `PHOTO_UPLOAD` IPQC when FPA used `PHOTO_UPLOAD`, or strictly enforced `SOFTWARE_FORM` IPQC inheriting Master L/a/b when FPA used `SOFTWARE_FORM` (disallowing photo-only bypass).
    - `src/portal/utils/pdfStandardHeader.ts` (`appendProofPhotosPage`, `downloadStandardFPAPdf`, `downloadStandardIPQCPdf`) & `src/portal/views/QAView.tsx` (`selectedFpaToView`, `selectedReportToView`): Added Page 2 photographic proof annex rendering all attached compressed proof photos in FPA & IPQC PDFs, added mode badges and proof image previews in `QAView` details modals, and verified Gate 4 OQC sets `deltaSource === 'None'` cleanly when IPQC was `PHOTO_UPLOAD`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, 8.84s).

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
