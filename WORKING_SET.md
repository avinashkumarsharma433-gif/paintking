# WORKING SET

- 2026-12-03: Cloudinary Proof Photo Upload Integration (`lqmdr4jt` / `paintking_qa_proofs`) (`imageCompression.ts`, `FPAModal.tsx`, `IPQCModal.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/utils/imageCompression.ts` (`compressImageToBlob`, `uploadCompressedProofToCloudinary`, search `uploadCompressedProofToCloudinary`): Shared `<canvas>` compressor (`maxDimension: 1200`, JPEG `0.75`) uploading directly to Cloudinary `lqmdr4jt` using scoped unsigned preset `paintking_qa_proofs` (`paintking/qa_proofs`), returning public HTTPS `secure_url` (zero base64 stored in `localStorage`, zero API secrets in code/git).
    - `src/portal/components/FPAModal.tsx` (`handlePhotoUpload`, `handleDownloadPdf`), `src/portal/components/IPQCModal.tsx` (`handlePhotoUpload`): Switched all FPA & IPQC photo proof slots to compress + upload directly to Cloudinary and persist only the `secure_url`.
    - `src/portal/utils/pdfStandardHeader.ts` (`fetchImageAsDataUrl`, `getValidProofPhotosAsync`, `downloadStandardFPAPdf`, `downloadStandardIPQCPdf`): Made FPA & IPQC PDF generators async so Cloudinary HTTPS proof URLs (converted via `f_jpg,q_85`) and legacy data URLs preload into Page 2 Photographic Proof Evidence Annex before saving PDF.
  - Status: Verified live Cloudinary upload (`200 OK`) & cleanup (`200 OK`), `npm run lint`, and `npm run build`.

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
