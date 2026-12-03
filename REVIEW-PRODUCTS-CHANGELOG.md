# Review 4: Products (bug fixes)

Scope: product record (add / edit, prices, price history), batches (Add batch, Initial stock, Opening stock sheet, opening stock on a new product), FIFO use of batches, stock = sum of batches, permissions, company isolation, backup/restore of products and batches.

## What was wrong and what changed

1. **A blank price was saved as ৳0.** An empty price field is now refused. An explicit 0 is still allowed.
2. **Prices were not rounded to the paisa** (12.3456 was stored as is, also in the price history). Now rounded to 2 decimals on add, edit and Initial stock.
3. **Stock entries could be dated in the future.** Opening stock on a new product, Add batch, Initial stock and the Opening stock sheet now refuse a date after today (message "The date cannot be in the future"), and the date pickers grey out future days. A refused new product is not half-saved.
4. **Stock entries could be added into a closed accounting month.** These entries are posted to the ledger on their date (Inventory against opening capital / capital in), and the ledger does not block brand-new entries in a closed month. All four stock-entry paths now give the normal "month is closed" message. Adding a product WITHOUT stock, renaming or re-pricing is still allowed in a closed month.
5. **Tiny quantities made empty batches.** An opening quantity such as 0.0004 rounded to 0 and created a batch with nothing in it. Quantities that round to zero (3 decimals) are refused in all four paths.
6. **No input crashed with a raw error** (`saveProduct()`, `addBatch()` with nothing). Now a normal validation error.
7. **The product dialog had no place for a refusal message**, and the Add batch / Opening stock date fields could not show a date error. Both added (English + Bangla through the existing `err_date_future` key).

## Tested

`review-tests/products-core.test.js`: 35 checks, 15 failed on the old code, all pass now. All older tests still pass (130 checks in total across 6 files).
Also checked, and already correct (kept as guard tests): FIFO takes the oldest-dated batch first even when it was added last; product stock always equals the sum of batch remaining; assigning more than the stock is refused with nothing moved; two price edits on one day keep one history line; an older date still gets the old price; operator cannot add or edit products; salesman cannot add stock and receives no batch costs; delivery man receives no product or batch data; another company cannot edit a product or add stock to it; the same SKU may exist in another company; duplicate SKU (any letter case) refused; restoring a backup with a wrong stock number ends with stock equal to the batches.
Browser (headless Chromium): Products page and the new-product dialog open with no errors; the opening-date picker has today as its maximum.

## Not tested

- Select2 unit list and the batch list screens beyond opening the dialog; mobile layout.
- Saving a product through the screen with a closed month (the store refusal is tested; the message display in the dialog was added but not clicked through).

## Left unchanged (and why)

- **Product import (CSV / XLSX)** creates stock dated today without the closed-month check, and copies every column of the file into the record (a file with an `id` or `companyId` column could override those). Both belong to Review 15 (Imports) and are written there in `REVIEW-PROGRESS.md`.
- **Expiry date before the batch date** is not refused (a business call, rarely harmful).
- **Selling price of exactly ৳0** is allowed (could be a free sample).
- **Products cannot be deleted or deactivated** (already noted under "Decisions": use deactivate if ever added).
