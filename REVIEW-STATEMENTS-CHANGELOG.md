# Review 11: Accounts (opening balances, monthly statement, close month, bills, fixed assets, depreciation, Income Statement / Balance Sheet)

## What was wrong
- **Backup lost the opening balances and the processed reports.** After delete + restore the cash balance was wrong (example: 3,780 became -1,220) and the Balance Sheet no longer matched.
- **Monthly statement vs cash book:** salary and bills counted in the month they belong to, not the day they were paid. Salary for November paid on 3 December reduced November's cash on the statement but December's in the cash book.
- **Opening balances:** a start month in the future was accepted; negative figures accepted; a NEW opening line (for example a new bKash account) could be put into a closed month; empty input crashed.
- **Close month:** a month that has not started (e.g. 2099-01) could be closed.
- **Bills / templates:** empty input crashed; amounts not rounded; 0.004 accepted; future date and future month accepted; a broken date became the 1st; a bill paid on a day in a closed month accepted; switched-off or other company's account accepted (also when paying later); paying later turned a broken date into today and put the future-date error on the wrong field; a broken template start month became this month.
- **Fixed assets / depreciation:** empty input crashed; cost not rounded; asset bought on a future day; account purchase from a switched-off account; depreciation above the cost (net asset value showed -575); depreciation for a future month or before the asset was bought; cost could be edited below the depreciation already booked.
- **Just looking at a month that has not started** created bills (paid from cash) and depreciation for it. Automatic depreciation was not rounded (86.4192).
- **Restore checks:** bills, templates, assets, depreciation, closed months were not checked on restore.
- Dialogs showed no field errors; date pickers allowed future days.

## What changed
- `js/store.js`: `accountOpeningSave`, `closeAccountsMonth`, `saveUtilityTemplate`, `saveUtilityCost`, `payUtilityBill`, `saveFixedAsset`, `saveDepreciationEntry`, `accountMonth`, `monthlyAccountStatement` (cash by paid date); new `round2`; backup export / import / `parseBackup` / `pick` now include `accountOpening` and `accountReports` and check the accounts rows. An OLD backup (no such lists) leaves the company's own opening balance and reports alone.
- Old rows already using a switched-off account, or with an old negative opening figure, can still be edited unchanged.
- `index.html`, `js/app.js`: error lines in the bill, template, asset, depreciation, pay-bill dialogs and the opening card; no future day / month pickers where they matter.
- `js/i18n.js`: `err_dep_over_cost`, `err_dep_before_purchase`, `err_asset_below_dep` (English + Bangla).
- `sw.js`: cache v86.

## Tested
New `review-tests/statements-core.test.js` (115 checks): 64 failed on the old code, all pass now. Guards: permissions (operator / salesman / delivery), another company's report never shown, Super Admin only reprocess, owner cannot reprocess after the window, Balance Sheet balances, statement = cash book per account, profit formula. All 13 test files pass.
Browser (Chromium, English + Bangla): dialog refusals show in the asset and template dialogs, no console errors.

## NOT tested
- Bill dialog refusal in the browser, date pickers greying out future days, phone layout, the printed statement.
- Income Statement / Balance Sheet posting rules themselves (Review 13, Journal).

## Owner decisions applied (2026-12-05)
- **Months are closed in order, and only after they have ended.** The current month cannot be closed; a month cannot be closed while the month before it (back to the opening month) is open. New messages `err_close_not_ended`, `err_close_previous` (English + Bangla); the Close button shows them.
- **Booking ahead is allowed:** bills and depreciation may be booked for this month or NEXT month (not two ahead). The default day of an unpaid / paid bill for next month is today. New message `err_month_too_far`. Just looking at a future month still creates nothing.
- Because of the closing rule, the older tests (accounts, customers, employees, payments, products, purchases, stock, suppliers) now create the closure directly (`forceClose`) to test refusals inside a closed month. Test count now 121 in `statements-core.test.js`; all 13 files pass.

## Left unchanged / still open
- A fixed bill is auto-generated as PAID on the 1st from its account, even if that account is later switched off.
- Duplicate manual depreciation for the same asset and month is still allowed (total is capped by the cost).
- **New request: no voucher entry and no manual ledger entry.** Not built yet; waiting for your answers (see report).
