# Review 5: Stock (bug fixes)

Scope: warehouse wastage (`recordWastage`), return to supplier (`returnToSupplier`), both through `adjustBatch`; the batch movement history (`stockMovements`); the Wastage and Return dialogs; empty-input crashes in the stock entry functions; permissions and company isolation of these.

## What was wrong and what changed

1. **A tiny quantity made an empty movement.** Wastage or a return of 0.0004 passed the check, then rounded to 0 and saved a zero line (and a zero credit to the supplier). Now refused (quantity error).
2. **Future date gave the wrong message.** The dialog said "This field is required". It now says "The date cannot be in the future" (`err_date_future`). It was already refused; only the message was wrong.
3. **A broken date silently became today.** A date that is filled in but not valid is now refused. Leaving the date empty still means today.
4. **Stock could be taken out before it arrived.** Wastage or a return dated before the batch date posted a loss / supplier credit earlier than the stock existed, and the movement history could show a negative balance. Refused now with a clear message (new text `err_date_before_batch`, English + Bangla).
5. **Empty input crashed.** `recordWastage()`, `returnToSupplier()` and `addInitialStock()` with nothing gave a raw error. They now give the normal "please fix the fields" error.
6. **Date pickers in both dialogs** now stop at today and at the batch date (the store was already the real guard).

Already fine (guard tests added): closed month is refused for wastage and returns; salesman and delivery man cannot record wastage / returns or read movements; operator can; the supplier balance falls by exactly the returned amount (rounded to the paisa); batch and product stock stay equal; the history balance equals what is left in the batch; an order sent for delivery appears as "out" and the balance still matches.

## Tested

`review-tests/stock-core.test.js`: 29 checks, 10 failed on the old code, all pass now. All older tests also pass (customers 41, orders 9, orders edit/cancel 22, products 35, settlement adjustments 13, settlement 10).
Browser check (headless Chromium, `file://`): Wastage dialog opens in English and Bangla, shows the quantity refusal, no console errors.

## Not tested

- The Return-to-supplier dialog was NOT opened in the browser (the demo data has no purchased batch). Its code is the same pattern as Wastage.
- Select2 / date picker behaviour with the new min / max limits (code added, not clicked); mobile layout; printing.
- Backup / restore of stock adjustments was only read (no field added; the whitelist is unchanged).
- A backdated wastage when later returns or deliveries touched the same batch (history balance in that edge case).

## Needs the owner's decision (not changed)

- **Return to supplier ignores input VAT.** A purchase of ৳1,000 goods + ৳150 VAT makes the supplier owed ৳1,150. Returning ALL the goods credits only ৳1,000, so ৳150 stays owed and the input VAT is not reversed. Checked by running it. Options: (a) credit the VAT share too, and reduce Input VAT; (b) leave as is and handle by a supplier refund / note. Recommendation: (a), but it changes the VAT return, so it needs your OK.

## Left unchanged (and why)

- Old stock adjustments already saved are not rewritten.
- `addBatch` and the other stock entries still treat an empty date as today; a broken date there was handled in Review 4's scope and is not repeated here.
