# Review 6: Suppliers (bug fixes)

Scope: supplier directory (`saveSupplier`), supplier ledger (`supplierLedger`), paying a supplier (`paySupplier`), money back from a supplier (`refundSupplier`), the three dialogs, English / Bangla text, company isolation, backup fields (read only).

## What was wrong and what changed

1. **Empty input crashed** (`saveSupplier()`, `paySupplier()`, `refundSupplier()` with nothing). Now the normal "please fix the fields" error.
2. **Opening due was not rounded** (100.456 stayed 100.456). Now rounded to the paisa.
3. **Opening due could be lowered below what was already paid.** Opening 1,000, paid 600, edited to 400 left a hidden credit. Refused now, nothing changes (new text `err_sup_opening_below_paid`).
4. **An operator could change an existing supplier's opening due.** Now owner only, the same rule as shops. The field is greyed out for the operator. He can still edit the other details and add a NEW supplier with an opening due.
5. **A new supplier with an opening due could be added in a closed month.** Refused now with the normal closed-month message.
6. **A supplier payment could be dated in the future.** Refused with the future-date message. A broken date used to silently become today; now refused.
7. **Payments and refunds were not rounded** (33.333 stored as 33.333, purchase paid / due went to 3 decimals). Now rounded to the paisa; an amount that rounds to zero is refused. Purchase paid / due stay on whole paisa.
8. **Any company's payment account could be used.** A bank / bKash account that belongs to ANOTHER company passed the check. Now only this company's accounts are accepted (payment and refund).
9. **Wrong message for a future-dated refund** ("required"). Now the future-date message.
10. **The three dialogs showed no error at all** (supplier, payment, refund): a refusal looked like nothing happened. They now show field errors and the main error. The supplier dialog said "Add supplier" even when editing; now "Edit supplier". The payment and refund date pickers stop at today.
11. **Supplier ledger text was English only** ("Purchase PUR-… · Inv …", "Payment · cash"). The screen now builds each line from translated words (Opening balance / Purchase / Payment / Return to supplier / Refund received) plus the payment method and references. The store still returns the old `description` text too, with new language-free fields `ref` and `method`.

New text keys (EN + BN): `err_sup_opening_below_paid`, `edit_supplier`, `sled_opening`, `sled_purchase`, `sled_payment`, `sled_return`, `sled_refund`.

Already fine (guard tests added): salesman and delivery man cannot read or change suppliers, pay or refund; operator can pay; another company cannot see, edit or pay a supplier; payment goes to the oldest purchase first; paying more than is owed is refused; refund more than the supplier owes us is refused; closed-month payment / refund is refused; the ledger ends at the supplier balance.

## Tested

`review-tests/suppliers-core.test.js`: 46 checks. On the old code 22 failed (including the other-company account bug); all pass now. All older tests pass (customers 41, orders 9, orders edit/cancel 22, products 35, settlement adjustments 13, settlement 10, stock 29).
Browser check (headless Chromium, `file://`): the supplier dialog (edit title, refusal shown), the payment dialog (refusal shown) and the ledger lines, in English and Bangla, no console errors.

## Not tested

- The Refund dialog was not opened in the browser (same pattern as the payment dialog).
- Select2 / date-picker clicking with the new "today" limit; mobile layout; printing.
- The supplier summary figures on other screens (Reports) were not re-checked: Review 14.
- Backup / restore of suppliers was only read (no field added).
- A second company was simulated by editing saved data in the test, not by a real Super Admin flow.

## Left unchanged (and why)

- **Old saved data is not rewritten.** Payments or dues saved earlier with 3 decimals stay as they are; the new code tolerates them (a due of 1,446.663 can be cleared by paying 1,446.67).
- **No two suppliers with the same phone check.** Supplier phone is optional and no business rule exists; not added.
- **Opening row date** in the ledger is the day the supplier was created, so it can show after an older back-dated purchase. The running balance is still right.
- Supplier return vs input VAT: still waiting for the owner (see `REVIEW-PROGRESS.md`).
