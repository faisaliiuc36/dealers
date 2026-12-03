# Review 7: Purchases (purchase order, purchase received, input VAT)

## What was wrong
- Saving with no input at all crashed (purchase and purchase order) instead of showing a normal message.
- A purchase could be dated in the future (stock and the ledger were posted on that day).
- A broken date silently became today (purchase and purchase order).
- A quantity that rounds to zero (for example 0.0004) made an empty stock batch / an empty order line.
- Unit cost, paid amount were not rounded to the paisa (10.456 stored as is); the supplier payment, the batch cost and the invoice figures could carry fractions of a paisa.
- A VAT or paid amount that was not a number was read as 0 / hidden.
- A payment with no method was silently recorded as cash.
- A payment account of ANOTHER company could be used to pay at purchase.
- A broken expiry date was silently dropped.
- Purchase and purchase-order numbers use the last 8 digits of the clock and could repeat (same fix as Orders).
- Screen: the received-purchase date picker allowed future dates; the dialogs showed no message for date, method, VAT or cheque errors; some labels were English only.

## What changed
- `js/store.js`: `createPurchase` and `createPurchaseOrder` now accept empty input (normal validation error); date: empty = today, broken = refused (`err_required`), future = refused (`err_date_future`, purchase only); quantity rounded to 3 decimals and refused if it becomes 0; unit cost, VAT and paid rounded to the paisa and refused if not a number (a blank unit cost is refused too); payment method required when something is paid and checked against THIS company's accounts; broken expiry refused; unique PUR / PO numbers.
- `index.html`: purchase date picker blocks future dates; dialogs show date, method, VAT and cheque errors; date / VAT labels translated.
- `js/i18n.js`: new `err_vat_bad` (English + Bangla).
- `sw.js`: cache v79.
- `review-tests/stock-core.test.js`: test 6 used a purchase with a 3-decimal unit cost to test return rounding. Purchases now round that cost, so the test gives the batch an old 3-decimal cost directly in the saved data (same check, old-data case).

## Owner decisions applied after the first report
1. **Future-dated purchase orders are refused** (store + date picker). 
2. Operator keeps both abilities (record a purchase, create a purchase order); receiving a purchase order stays owner only. No change.
3. Zero-cost lines stay allowed. No change.
4. **Return to supplier now credits the input VAT too.** The VAT share = invoice VAT x (goods returned / goods on the invoice); the last return takes the rounding rest, so all returns together credit exactly the invoice VAT. Changed: `adjustBatch` (new `vat` field on a return), supplier balance and supplier ledger (credit = goods + VAT), ledger posting (Dr Supplier, Cr Inventory, Cr Input VAT), VAT return (input VAT falls; returns appear in the purchases schedule), balance-sheet VAT figure from records, suppliers report, backup fields and restore check (`vat`). Old returns without a `vat` field are read as VAT 0 and are NOT rewritten (closed months stay as they were). 

## Tested
New `review-tests/purchases-core.test.js` (67 checks). 17 failed before the first fix, and the VAT / future-order checks (11, 12) fail on the original code too; all pass now. It also guards things that already worked: totals / paid / due, one batch per line, stock goes up, duplicate invoice per supplier (any letter case), same product twice, overpaying, VAT above goods, cheque needs number and date, receive / cancel purchase order rules (not twice, not after cancel), roles (operator can create an order but not receive it; salesman and delivery cannot do anything), another company's supplier / product / order / account, closed month refuses a purchase (an order is still allowed). All other test files still pass.
Browser smoke test (headless Chromium, English and Bangla): the purchase dialog shows the new messages, no console errors.

## NOT tested
- The backup file keeping the `vat` of a return (the export needs a Super Admin login; the field list was updated and read, not run).
- The suppliers report screen and the VAT return screen in the browser (figures checked through the store only).
- Whether the date picker really greys out future days (only that the dialog opens and shows errors).
- The purchase-order dialog and the purchases list screens in the browser.
- Backup / restore of purchases (fields and checks were read; they look complete; not run).
- Phone / small-screen layout.

## Left unchanged on purpose
- Zero-cost lines (free goods) and a zero-value purchase are still allowed.
- Receiving a purchase can be dated before its purchase order date.
- Old saved purchases with 3-decimal costs are tolerated and not rewritten.
