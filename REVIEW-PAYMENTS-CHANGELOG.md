# Review 8: Payments and Due Collection

Scope: money coming in from shops (due collection, direct sale, delivery collection, settlement), refunds paid back to shops, the Payments page, the Dues page, the shop ledger, backup / restore of payments.

## What was wrong
- **Another company's payment account was accepted** in four places: direct sale, refund for a return / damage, the delivery man's own collection, and the office settlement (only "Collect due" was scoped). The payment was then saved against an account of a different company.
- **Such a payment broke backup restore.** The restore check needs the account to belong to the same company, so a backup holding one of these payments was refused (`import_invalid`).
- **Payment notes were lost in backup / restore** (the `note` field was not in the backup list): "paid at counter", "Direct sale", refund reasons.
- **Shop ledger:** a refund paid back to a shop showed as a "payment" with a negative amount, not as its own line.
- **Payments page:** a refund looked like an ordinary green payment with a minus sign.

## What changed
- `js/store.js`: `applyReconcile` (delivery collection + settlement), `directSell`, `adjustSale` now check the method against THIS company's accounts only. `customerLedger` gives a refund its own `refund` line (shown as money paid out; the "collected" total still nets refunds as before). Backup field list and restore check now keep `note`.
- `js/app.js`, `js/i18n.js`: ledger label "Refund paid to shop" (new `ledger_refund`, English + Bangla).
- `index.html`: Payments page shows a "Refund paid to shop" chip and a red amount for refunds.
- `sw.js`: cache v81.

## Tested
New `review-tests/payments-core.test.js` (27 checks). 7 failed on the old code and all pass now. It also guards things that already worked: another company's shop cannot be collected from; own account works; collection over the due, future date, rounds-to-zero and no input are refused; salesman cannot collect, operator can, delivery man only from shops he delivered to; each role sees only the payments it may; a collection, direct sale and refund in a closed month are refused. All other test files still pass.
Browser smoke test (headless Chromium, English and Bangla): Payments page, shop ledger with a refund and a collection note, no console errors.

## NOT tested
- Printing / sharing screens and phone layout.
- The Dues page search and the write-off dialog in the browser (code read only; write-off was reviewed in Review 3).
- Restore of a backup that already contains a payment made into another company's account before this fix.
- Whether a refund can take an account (cash / bank) below zero: nothing checks it, nothing was changed.

## Left unchanged on purpose
- An EMPTY payment method still means cash (the screens always send one); an unknown or other-company method is refused.
- Old saved payments made into another company's account are tolerated and not rewritten.
- Notes written by the system ("Direct sale", "Delivery collection", "Refund for return / damage on ...") are stored in English and shown as they are in the Bangla ledger.
- Lines of the same day in a shop ledger are ordered bill, payment / refund, write-off, old return, then by id; a Bangla and an English view can therefore list two same-day payments in a different order (balances stay correct).
