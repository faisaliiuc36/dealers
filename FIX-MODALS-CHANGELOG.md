# Modal / Select2 / date picker fix (on top of Phase 8)

## Root causes
- `css/app.css` was compiled before Phase 2/7/8 edits, so classes used by the supplier, purchase and supplier-payment dialogs
  (`z-[80]`, `bg-ink-950/50`, ...) did not exist: **no backdrop, no blur**. Three delivery dialogs used `modal-backdrop` / `modal-card`,
  which are not defined anywhere, and were declared twice (two dialogs stacked on top of each other).
- Several dialogs lived inside `<main>`; `.field` / `.field-wrap` labels had no styles.
- 18 plain `<select>` and 12 native `date` / `month` inputs bypassed Select2 / Flatpickr.

## Changes
- One modal system (`.overlay` + `.sheet`, plain CSS in `build/input.css`, mirrored in `css/app.css`): blur(8px) + dim backdrop,
  body scroll lock, z-index 1000, mobile bottom sheet, `.modal-head` / `.modal-foot`.
- All dialogs moved to a single modal layer: supplier, purchase, supplier payment, employee (was an inline card), order,
  assign delivery, reconcile, collect due, company, owner, confirm. Duplicates removed.
- Select2: always searchable, search box focused on open, z-index 1100 (above dialogs), all 18 plain selects converted.
- Flatpickr: all native date inputs converted, new `month` mode (no plugin needed), calendar follows its field while a dialog scrolls.
- Backdrop click no longer closes a dialog after a text-selection drag, or while a list / calendar is open.
- Fixed a console error on the Utilities page (`accountStatement.closure.closedAt` on an open month).
- `sw.js` cache bumped to v9.
