# Review 12: VAT Return (2026-12-05)

Covers: the VAT return page (`vatReturn` in `store.js` + `DealerJournal.vatReturn`), "Pay VAT" (`payVat`), and how VAT reaches the ledger, balance sheet, backup / restore.

## What was wrong
1. **Pay VAT with no input crashed** (`TypeError`) instead of a normal refusal.
2. **A broken date became today.** A VAT payment dated "garbage" was saved as today.
3. **Wrong message for a future date.** It said "required" instead of "date cannot be in the future".
4. **Months like 2026-13 or 2026-00 were accepted** by the VAT return.
5. **The Pay VAT dialog could not show a date error or a general error**, and its date picker still allowed future days.

## What changed
- `payVat`: empty input gives a normal validation error; the date uses the same helper as the other payment entries (empty = today, broken refused, future gets the proper message). `store.js`.
- `vatReturn`: the month must be a real month (01 to 12). `store.js`.
- Pay VAT dialog: past-only date picker (`vatDateConfig`), date error and general error shown (English and Bangla already existed). `app.js`, `index.html`.
- `sw.js`: CACHE v87 to v88.

## Tested (Node, `review-tests/vat-core.test.js`, 45 checks)
Failed before the fix (5 checks), pass now. Guard checks for things that already worked:
- Sale with 10% VAT shows output VAT, taxable sales, closing balance, "unexplained" = 0.
- Payment lowers the balance, is not counted as VAT collected, matches the balance sheet VAT payable.
- Opening balance carries to next month; purchase VAT and return-to-supplier VAT reach the return.
- Operator, salesman, delivery cannot read the return, pay VAT or receive the payment list.
- Another company sees none of our VAT and cannot pay from our account.
- Closed month: payment refused, viewing still works.
- Unknown / empty / switched-off account, zero, tiny (0.004), negative, text amounts refused; amounts saved to the paisa.
- Backup: payments are included with notes, restore brings them back, a negative VAT payment in a backup is refused.
All 14 test files pass.

Browser (headless Chromium, English and Bangla): VAT return page opens, Pay VAT dialog opens, a broken date shows the field error and the general error, no console errors.

## Not tested
- Picking dates with the calendar by hand (future days greyed out), a successful save in the browser, printing, phone layout.
- Real VAT law rules (rates, filing periods, rounding per invoice). The return follows the ledger only.

## Left unchanged (and why)
- Paying more VAT than is owed is still allowed; the extra shows as "refundable / carried forward". Owner decided (2026-12-05): warn on screen only. Added the warning `vp_warn_over` (English and Bangla) to the dialog; sw.js CACHE is now v89. Browser check: the warning shows when the amount is above the VAT payable (demo data owes 0, so it showed at 5 and at 999999). Not checked: that it hides when the amount is within the due.
- No edit or delete of a VAT payment (same as other payments).
- The VAT return itself, the ledger posting of VAT, and the balance sheet figures were already correct.
