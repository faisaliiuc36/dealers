# Fix: Select2 in "New voucher" and "New account head" (2026-12-05)

## What was wrong
1. **Select2 inside a `<label>`.** In the voucher and head dialogs (and the new Delivery Plan report filter) the Select2 was wrapped in `<label class="field">`. A click inside a label is forwarded to the hidden native `<select>`, which opened as a raw list on top of Select2. Every other dialog uses `<div>`.
2. **Voucher lines lost their row layout.** The line row had `style="display:grid..."` plus `:style="..."`. Alpine's `:style` with a string replaces the whole style attribute, so `display:grid` disappeared and head / amount / remove stacked one under another.
3. **Select2 lists were cut off.** The library caps the list at 200px (more specific than the app rule), so the 5th item of a short list (for example the head group) was clipped.

## What changed
- `index.html`: the 4 Select2 fields in the voucher / head dialogs and the report's delivery-man filter are now `<div class="field">`. The voucher line uses class `vc-line` (`is-journal` for debit / credit).
- `css/journal.css`: `.vc-line` grid (head, amount or debit / credit, remove); narrow-phone layout puts the head on its own row.
- `css/ux-fixes.css`: Select2 list max-height 280px.
- `sw.js`: CACHE v98 to v99.

## Tested
- New `review-tests/journal-select2.test.js` (10 checks, headless Chromium): no Select2 inside a label, native select stays hidden, one grid row per voucher line, then enters 8 account heads and 7 vouchers (payment, receipt, journal) through the real dialogs; trial balance balanced, every journal line reconciles, no console errors.
- journal-core 80, accounts-core 79, reports-browser 18, delivery-plan-report 24: all pass.

## Not tested
- Real phone layout of the voucher dialog; Bangla screenshots of the dialogs.

## Notes (not changed)
- A money account (Cash, bKash ...) can only be used in a voucher once it holds money: set an opening balance (Accounts > Opening balance) or have a transaction first. Until then the voucher shows "Required" on the account field. The dropdown still lists every method.
