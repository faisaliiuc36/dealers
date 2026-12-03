# Review 3: Customers / Shops (bug fixes)

Scope: shop directory (add / edit), shop ledger, Collect-due dialog and `collectCustomerDue`, write-off display, Walk-in customer, backup/restore fields, English / Bangla text.

## What was wrong and what changed

1. **Collection could be dated in the future.** Refused now (`err_date_future`). The dialog has no date field, so this was only reachable by calling the store directly.
2. **A wrong payment method silently became cash.** An unknown method is now refused and nothing is saved. The check uses only THIS company's payment accounts (before, an account id from another company would also pass).
3. **Amounts were not rounded to the paisa.** Collecting 33.333 stored 33.333 and left a due of 46.667. Now rounded to 2 decimals; an amount that rounds to zero is refused.
4. **A delivery man could collect from any shop in the company.** He can now collect only from shops he delivered orders to (the same shops his screen already lists). Salesman still cannot collect.
5. **No input crashed with a raw error.** `collectCustomerDue()` and `saveCustomer()` with nothing now give the normal "please fix the fields" error.
6. **Write-offs and old-sale returns showed as one vague "Balance adjustment" line dated today.** The shop ledger now shows "Written off (bad debt)" and "Old-sale return / wastage" as their own lines, with their real dates. The running balance still ends at the shop's due.
7. **Opening due could be lowered below what the shop had already paid.** Opening 100, fully collected, then edited to 50 left a hidden 50 advance (ledger -50, screen due 0). Refused now with a clear message; nothing changes.
8. **The Walk-in cash customer could be edited into a normal shop** (renamed, given a phone and a due). Refused in the store, and the Edit button is hidden for it.
9. **A new shop with an opening due could be added while the month was closed**, posting into a closed month. Refused now (the normal "closed month" message). A new shop with no opening due is still fine.
10. **Hard-coded English in the Collect-due dialog** ("Outstanding", "Amount", "Method", "Note", "Cancel", "Record collection", "Optional note"). Now English + Bangla. The dialog also now shows refusal messages (closed month etc.), which it never displayed before.

New text keys (EN + BN): `ledger_writeoff`, `ledger_oldreturn`, `record_collection`, `optional_note`, `err_date_future`, `err_opening_below_paid`, `e_walkin_locked`.

## Owner decisions applied (after the first report)

- **Opening due: owner only.** An operator editing an existing shop cannot change the opening due (store refuses; the field is greyed out for him). He can still edit the other details and can still add a NEW shop with an opening due.
- **Walk-in customer hidden.** It no longer appears in the shop directory or its counts, nor in the order shop picker; the store refuses a credit order / edit on it, and a direct sale "on" Walk-in is treated as a normal walk-in sale (must be paid in full). The empty-state ("add your first shop") ignores it.

## Tested

`review-tests/customers-core.test.js` (41 checks; 27 failed on the old code, all pass now), plus all older tests (orders, settlement): 95 checks in total.
Also covered: another company cannot read, collect from or edit a shop; salesman sees only his shops and cannot edit existing ones; delivery man cannot add shops; salesman-created shop starts with no due; collection in a closed month refused.
Browser check (headless Chromium, file://): Collect-due dialog opens in English and Bangla, no console errors; shop ledger shows the write-off line; Walk-in row has no "more" menu.

## Not tested

- Select2 / dropdown behaviour inside the dialog beyond it opening; mobile layout; printing.
- Backup / restore of shops was only read, not run again (no field was added, so the whitelist did not change; `badDebts` and `walkIn` were already in it).

## Left unchanged (and why)

- **Old stored data is not rewritten.** Dues or payments saved earlier with 3 decimals stay as they are (changing them could alter closed months). The new code tolerates them: a due of 46.667 can be cleared by collecting 46.67.
- **`isMethod()` is not company-scoped for other modules** (Suppliers, Payments, Accounts). Fixed here for collection only; to be handled in Review 9.
- **Salesman reassignment** of a shop leaves old orders with the old salesman. Left as is.
