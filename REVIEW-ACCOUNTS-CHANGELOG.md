# Review 9: Payment Accounts, Transfers, Withdrawals, Capital, Partners, Profit payout

## What was wrong
- Transfer, owner withdrawal, owner capital, profit payout, add / edit partner and add / edit payment account all crashed when called with no input (no normal validation message).
- **Broken date became today** (transfer, withdrawal, capital, payout). A future date gave the generic "required" message instead of the future-date message.
- A transfer of 0.004 (rounds to 0.00) was accepted: the check ran before rounding.
- **Editing a retired account without an "active" value switched it back on.**
- A **new payment account's opening balance**: a broken opening month silently became this month; a month in the future was accepted; a start balance could be put into a **closed month** (it changes that month's cash figures).
- A profit payout could be made "for" a month that has not happened yet.
- Screens: date, month, opening month and transfer-amount errors were not shown; the four date pickers allowed future days; no dialog showed the general error line.

## What changed
- `js/store.js`: `transferMoney`, `withdrawMoney`, `introduceCapital`, `distributeProfit`, `savePartner`, `savePaymentAccount` accept empty input; new `dateProblem()` (empty = today, broken = `err_required`, future = `err_date_future`); closed-month check now one shared `assertOpenMonth`; transfer amount rounded before the zero check; payout month cannot be in the future; editing an account keeps its active state unless one is given; new-account opening month must be valid, not in the future, and not in or before a closed month.
- `index.html`, `js/app.js`: error lines for date / month / opening month / transfer amount and the general error line in the transfer, withdraw, capital, payout and account dialogs; the four date pickers block future days.
- `sw.js`: cache v82. No new text was needed (existing English + Bangla messages are used).

## Owner decision applied after the first report: retired payment accounts
A switched-off account (`active:false`) is now refused for every NEW entry in the store, with the message "This account is switched off. Choose another account." (new `err_account_retired`, English + Bangla). The one exception, as agreed: a transfer may still move money OUT of it.
- Refused for: due collection, direct sale, refund for a return, delivery collection / new settlement, purchase payment, supplier payment, supplier refund, owner withdrawal, owner capital, VAT payment, profit payout, transfer INTO it.
- Old records are untouched and stay in the ledger and cash book. Editing an OLD settlement that already used the account still works (it keeps its old method); a new settlement cannot use it.
- Screens: the transfer-to, withdraw, capital and payout lists no longer offer a switched-off account (the transfer-from list still does).
- Not yet covered (belong to Review 10 / 11): salary payment and advance, utility bills paid, fixed asset paid from an account. They still accept a retired account.

## Tested
New `review-tests/accounts-core.test.js` (79 checks). 21 failed on the old code, and the 10 retired-account checks fail when the rule is switched off; all pass now. Guards: another company's accounts and partners cannot be used or edited; same pocket / unknown pocket / duplicate account name refused; partner share limits; shares must add up to 100 for a payout and the split adds up to the paisa; operator, salesman and delivery cannot do any of it or see balances / the cash book; a closed month refuses transfer, withdrawal, capital and payout; **the cash book closing balance equals the pocket balance** for cash, a bank account and a bKash account. All other tests still pass.
Browser smoke test (Chromium, English and Bangla): withdraw, transfer, payout and account dialogs show the new messages, no console errors.

## NOT tested
- Whether the date pickers really grey out future days.
- The partner list, payment account list and cash book screens, phone layout.
- Edit of the "Opening balances" screen (`accountOpeningSave`, owner only): it can set a start month and amounts for every pocket. It was only read, not tested; it belongs to Review 11 (Accounts).

## Left unchanged on purpose
- Transferring, withdrawing or paying out more than a pocket holds (or more than the undistributed profit) only shows a warning on screen; the store allows it. This is how the app was designed; not changed.
- Partner phone numbers are not normalised; two partners may share a name.
