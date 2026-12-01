# WORKING SET

- 2026-12-01: Headerless Canvas Tabs + Responsive Card Toolbar (`Count + Search + Filters + CTA`) & Centered `ListFilterModal` (`GatePassView.tsx`, `ListFilterBar.tsx`, `portalTypes.ts`)
  - Files touched:
    - `src/portal/components/ListFilterBar.tsx`: Built centered `ListFilterModal` (`z-[90000]` portal) with floating `InlineSearchSelect` (zero nested popup, overlays date range without expanding modal), quick date presets, `From`/`To` `PaintkingDatePicker` range, `Show X Records` live preview CTA, and clickable `ActiveFilterChips`.
    - `src/portal/views/GatePassView.tsx` (`matchesInwardFilters`, `matchesOutwardFilters`, `matchesGatePassFilters`, `matchesVendorFilters`, `matchesLearnedPartyFilters`, `getDraftMatchCount`): Removed redundant top H1 header row, placed Canvas Tabs above the card, enlarged left record count (`text-base sm:text-[18px] font-serif`), and placed `[Search] [Filters] [New Inward/Outward]` inline on `md+` (and cleanly stacked 2-row on Mobile).
    - `src/portal/types/portalTypes.ts` (`normalizeComparableIsoDate`): Exported and handled ISO timestamps safely.
  - Status: Verified with `npx tsc --noEmit`, `npm run lint` (`0` errors), and `npm run build`.

- 2026-12-01: Single-Card GatePass Workspace, Persistent Tabs & Indian Comma Quantities (`GatePassView.tsx`, `pdfStandardHeader.ts`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` & `src/portal/utils/pdfStandardHeader.ts` (`formatUnitBreakdown`): Placed the clean Serif title (`Material Inward`, without `Mumbai` pill) + primary CTA directly on the canvas, merged tabs + search into the top bar of one single unified workspace card (keeping all 4 tabs and counts always visible even at `0`, with zero dynamic pop-in badges), and added Indian comma formatting (`10,756 Pcs`) across tables, mobile cards, and modals.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build`.

- 2026-12-01: Unified Minimal GatePass Header, Tabs, Search & Primary CTA (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx`: Merged the bloated breadcrumb + `Live QMS` banner, detached tab/search bar, and redundant Register subheader (`+ + New Inward Entry` / `Key Summary View...`) into one sleek single-card top header (`Title + Plant` + primary CTA button on top row, compact tabs + search on row 2), opening directly into the clean Inward/Outward table/cards.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (8.76s).

- 2026-12-01: Removed Numeric Prefixes from GatePass Table Headers (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx`: Removed `1. / 2. / 3. / 4.` prefixes from Inward and Outward table headers (`INWARD NO`, `PASS NO`, `DATE`, `PARTY NAME`, `QTY`, `ACTION`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: Removed ISO Footer Text from `RecordDetailsModal` (`RecordDetailsModal.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx`: Removed `complianceNote` (`ISO 9001:2015 & IATF 16949 Certified Operational Record`) from the View Details modal footer and aligned footer actions cleanly right (`justify-end`).
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: Unified Desktop & Tablet List Tables to Clean 4 Key Details + `View Details` (`GatePassView.tsx`, `Design.md`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx` & `Design.md`: Replaced cluttered multi-line Desktop Inward & Outward tables with the same crisp `w-full table-fixed` 5-column format used on Tablet (`Ref No`, `Date`, `Party Name`, `Qty`, `Action: View Details`), removing redundant subtext/status badges/duplicate buttons from the table and cleaning unused `Clock`/`BadgeCheck` imports.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: Unified Mobile Items Card & Compact Custody/Remarks Panel Across All Devices (`RecordDetailsModal.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx` & `src/portal/views/GatePassView.tsx`: Combined detached mobile item cards + total row into a single unified bordered card (`divide-y divide-[#ececec]`), and replaced the 3 bloated signoff/remarks boxes with one cohesive `#fafafb` Verification & Remarks panel (2-column officers row with zero redundant sublabels/badges + divider + remarks).
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: Streamlined `RecordDetailsModal` Header (Replaced 3 Stacked Capsules with Single-Row Eyebrow + Status Pill) (`RecordDetailsModal.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx` & `src/portal/views/GatePassView.tsx`: Replaced the 3 stacked header capsules (`PK-SEC-INW-001`, `INW-...`, `GRN:...`) and generic subtitle with a clean single-row Editorial header (`refNo` gold mono eyebrow above Serif title on left + single `statusBadge` pill and Close `X` on right).
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: Added `Challan Date` Alongside `Received Date` in 4-Slot Hero Strip (`RecordDetailsModal.tsx`, `GatePassView.tsx`)
  - Files touched:
    - `src/portal/components/RecordDetailsModal.tsx` & `src/portal/views/GatePassView.tsx`: Supported 4-slot `heroSlots` (`grid-cols-2 sm:grid-cols-4`) and added `Challan Date` right next to `Challan No.` and `Received Date` in Inward `View Details`.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).

- 2026-12-01: Removed `Driver Contact` & Split `Boxes / Lot` into Single-Value Cells (`GatePassView.tsx`)
  - Files touched:
    - `src/portal/views/GatePassView.tsx`: Removed `Driver Contact` from Inward `View Details` and separated `Total Boxes` and `Monthly Lot` into dedicated single-datum cells while keeping the clean 3×2 spec grid.
  - Status: Verified with `npm run lint` (`tsc --noEmit`, 0 errors).
