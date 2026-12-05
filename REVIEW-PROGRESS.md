# Module review: progress log (keep this file up to date)

**Goal:** re-check every module one by one, find bugs, fix them, prove each fix with a test, and report back. The owner of the project reviews in plain language (not a developer), so summaries must be short and clear.

Last updated: 2026-12-05 (after Review 14)

## Status

| # | Module | Status | Changelog |
|---|--------|--------|-----------|
| 1 | Orders | DONE | `REVIEW-ORDERS-CHANGELOG.md` |
| 2 | Delivery Settlement | DONE | `REVIEW-SETTLEMENT-CHANGELOG.md` |
| 3 | Customers / Shops (directory, dues, ledger, collection dialog) | DONE | `REVIEW-CUSTOMERS-CHANGELOG.md` |
| 4 | Products (batches, FIFO costing, prices) | DONE | `REVIEW-PRODUCTS-CHANGELOG.md` |
| 5 | Stock (movements, wastage, returns to supplier) | DONE | `REVIEW-STOCK-CHANGELOG.md` |
| 6 | Suppliers (directory + supplier ledger) | DONE | `REVIEW-SUPPLIERS-CHANGELOG.md` |
| 7 | Purchases (purchase order + receipt, input VAT) | DONE | `REVIEW-PURCHASES-CHANGELOG.md` |
| 8 | Payments and Due Collection | DONE | `REVIEW-PAYMENTS-CHANGELOG.md` |
| 9 | Payment Accounts, Transfers, Withdrawals, Partners | DONE | `REVIEW-ACCOUNTS-CHANGELOG.md` |
| 10 | Employees & Payroll, Team | DONE | `REVIEW-EMPLOYEES-CHANGELOG.md` |
| 11 | Accounts: Monthly / Income Statement / Balance Sheet | DONE | `REVIEW-STATEMENTS-CHANGELOG.md` |
| 12 | VAT Return | DONE | `REVIEW-VAT-CHANGELOG.md` |
| 13 | Journal (the ledger) + vouchers + account heads | DONE | `REVIEW-JOURNAL-CHANGELOG.md` |
| 14 | Reports hub (+ new Delivery Summary report, compact CSV / print) | DONE | `REVIEW-REPORTS-CHANGELOG.md` |
| 15 | Imports (CSV / XLSX) | **NEXT** | |
| 16 | Dashboard, Access / roles, Backup / restore, Super Admin (Companies, Reprocess), PWA + service worker | todo | |

Update the Status column and "Last updated" after every module.

## Decisions waiting for the owner (do not implement until answered)

- *(Answered 2026-12-05)* Vouchers: owner confirmed all four recommendations (owner only; void instead of edit; own heads + a pocket only; group locked once used).
- **Sales reports (Review 14):** should the two sales reports (Daily Sales, Sales Representative) count only DELIVERED orders, like the ledger? Today they count booked orders that are not cancelled. Recommendation: delivered only, with waiting orders shown as a separate "booked" column.
- **Vouchers (built 2026-12-05 on the owner's request; assumptions to confirm):** (1) vouchers are owner-only; should the operator be allowed? (2) a voucher cannot be edited, only voided and re-entered; (3) vouchers can only use the owner's own account heads plus a cash / bKash / bank pocket, never the built-in accounts (shop dues, stock, VAT ...) because those are tied to their own records; (4) the group of a head is locked once used. Recommendation: keep all four.

- **Settlement: excess credit on old-sale return / wastage.** If the return is worth more than the shop's due (due ৳100, return ৳180), the extra ৳80 is silently dropped. Options: record a cash refund for the extra, or warn before saving. Not decided.
- *(Answered 2026-12-03)* Stock: return to supplier now credits the input VAT too (done in Review 7). Purchases: future-dated orders refused; operator keeps purchase + order; zero-cost lines stay allowed.
- *(Answered 2026-12-03)* Payment accounts: a retired account is refused for new entries except as the FROM side of a transfer (done in Review 9).
- *(Answered 2026-12-03)* Employees: new advances are refused for a switched-off employee; final salary stays allowed (done).
- **Printed cash memo only lists products that still exist.** Not a problem today (the app cannot delete products). Revisit only if product deletion is added; then use "deactivate" instead of delete.

## Done so far (summary)

**Orders:** a delivered order could be assigned again (double stock deduction); prices were trusted from the browser; totals not rounded to the paisa; order numbers could repeat; list order wrong after the number wrap; totals disagreed between tiles / rows / KPI; share-invoice text was HTML-escaped. Added: salesman edit of own pending orders (locked once assigned to a delivery man), owner/operator edit and cancel of pending orders, no future order dates.

**Delivery Settlement:** editing a settlement after a later Return/Damage corrupted stock (now refused); settlement could be dated in the future or saved into a closed month; screen and store net-bill cap now match.

**Customers / Shops:** collections could be future-dated, took an unknown method as cash, were not rounded, and a delivery man could collect from any shop; write-offs / old-sale returns were one vague ledger line; opening due could be lowered below what was paid; Walk-in customer could be edited; a new shop with opening due could be added in a closed month; Collect-due dialog had English-only text. Browser smoke test done for the dialog (EN/BN). Owner decided: opening due editable by owner only; Walk-in customer hidden from the directory and order picker (both done).

**Products:** blank price saved as ৳0; prices not rounded; stock entries (opening stock, Add batch, Initial stock, Opening sheet) could be future-dated or put into a closed month; tiny quantities made empty batches; crashes on empty input; product dialog could not show refusals.

**Stock:** a wastage / return quantity that rounds to zero made an empty line; a broken date silently became today; stock could be taken out dated before it arrived; wrong message for a future date; empty input crashed (wastage, return, initial stock). Closed-month, permissions, supplier credit and history balance were already right (guard tests added).

**Suppliers:** empty input crashed; opening due not rounded, could be lowered below what was paid, and was editable by an operator; new supplier with opening due allowed in a closed month; supplier payment could be future-dated, took a broken date as today, was not rounded, and accepted another company's payment account (same for refunds); the three supplier dialogs showed no errors; ledger lines were English only (now translated on screen).

**Purchases:** saving with no input crashed; a purchase could be future-dated; a broken date became today; a quantity that rounds to zero made an empty batch; unit cost / paid not rounded to the paisa; non-number VAT read as 0; a payment with no method became cash; another company's payment account was accepted; a broken expiry was dropped; purchase / order numbers could repeat. Future-dated purchase orders refused. Return to supplier now also credits the input VAT (supplier balance, ledger, VAT return, backup). Dialog shows the new errors (EN/BN), no future date picker. Browser smoke test done for the purchase dialog.

**Payments:** another company's payment account was accepted on direct sale, refund, delivery collection and settlement (and made backup restore fail); payment notes were lost in backup / restore; a refund to a shop showed as a negative "payment" in the ledger and Payments page. All fixed; new `payments-core.test.js`.

**Accounts:** empty input crashed; broken date became today; transfer of 0.004 accepted; editing a retired account switched it on; new account's opening balance could use a broken / future / closed month; payout for a future month; dialogs now show date / month errors and block future days. New `accounts-core.test.js`. Over-balance transfers / withdrawals only warn on screen (kept as designed).

**Employees & Payroll:** every role could load all salaries (now owner only); empty input crashed; advances and salary payouts could be future-dated, took a broken date as today, were not rounded to the paisa, accepted another company's / a switched-off account; salary month could be in the future; the salary base came from the screen; restore from backup did not check payroll rows; dialogs showed no refusals. New `employees-core.test.js`. Team page is read-only; only its data was checked.

**Accounts (Review 11):** backup / restore lost opening balances and processed reports (now included, old backups keep them); monthly statement counted salary / bills by month not paid day; opening balance could be future, negative or a new line in a closed month; a future month could be closed; bills, templates, assets, depreciation: empty input crashed, no paisa rounding, future dates, closed-month payment day, switched-off / other company's account, depreciation above cost; just viewing a future month created bills and depreciation. New `statements-core.test.js`.

- *(Answered 2026-12-05)* VAT: paying more than is owed stays allowed in the store; the Pay VAT dialog only warns (done).

## Done in Review 14 (Reports hub)

Cancelled orders counted as sales; Profit & Loss counted undelivered orders; Walk-in customer in the collection report; CSV not compact / unsafe (formula cells) / no totals / no dates in name; reversed range showed nothing; print was bulky. Fixed, plus new **Delivery Summary** report (by day and delivery man). New `reports-core.test.js` (Node, 15) and `reports-browser.test.js` (Chromium, 18). See `REVIEW-REPORTS-CHANGELOG.md`.

## Done in Review 13 (Journal + vouchers + heads)

Trial balance / Check tab accepted months like 2026-13; Bangla screen showed English memos and raw account ids on transfers. Added voucher entry (payment, receipt, journal; numbers PV / RV / JV; void instead of edit) and owner-defined account heads that flow into the Income Statement, Balance Sheet, Check tab and backup. New `journal-core.test.js` (80 checks). See `REVIEW-JOURNAL-CHANGELOG.md`.

## Done in Review 12 (VAT Return)

Pay VAT crashed on empty input, turned a broken date into today, gave the wrong future-date message, and its dialog showed no date / general error and allowed future days; the VAT return accepted months like 2026-13. All fixed; new `vat-core.test.js` (45 checks). The return figures, permissions (owner only), company isolation, closed month and backup were already right.

## Feature added after Review 12 (2026-12-05): partial assign + delivery plan
Assign dialog now has a "Sending" column per line (less than ordered splits the order; the unsent part is a new pending order), a delivery day, and a "Delivery plan" report (per product, per delivery man, date range, print). See `FEATURE-DELIVERY-PLAN-CHANGELOG.md`, test `delivery-plan.test.js`. **Owner to confirm** the assumption: unsent quantity becomes a new pending order. Note for Review 13 (Journal) / Review 1 re-check: split orders have `splitFrom` / `splitTo`; assigned date still drives stock and ledger.

## Decided in Review 11 (2026-12-05)
- *(Built in Review 13)* The voucher + manual-entry request below is now done; see decisions above.
- Months close in order and only after they have ended (done). Bills / depreciation may be booked this month or next month (done).
- **Open request:** voucher entry + manual ledger entry (journal voucher) do not exist. Needs owner answers before building (suggest doing it with Review 13, Journal).

## Notes for later modules


- **Review 13 (Journal):** `vat_payment` entries and the VAT lines are already labelled; check the journal viewer shows VAT payments as their own kind (`jk_vat_payment` exists).
- **Review 14 note:** report tables are calculated in `app.js` (screen), not the store; tests for them need a browser (`reports-browser.test.js`).
- **Review 15 (Imports):** `importRows` copies every file column into the new record (`Object.assign({id,companyId,...}, row)`), so a column named `id` or `companyId` overrides them (for products, customers, suppliers): fix by building the record from a whitelist. Product import also creates stock dated today with no closed-month check.
- **Review 7 (Purchases): done.** Note: `money2()` turns a non-number into 0, so use `Math.round(Number(x)*100)/100` (stays NaN) when a bad value must be refused.
- Review 8 / 9: `isMethod` is now company-scoped for collections and supplier pay / refund only; Payments, Accounts, withdrawals, transfers still to check.
- Test trick: a second company can be simulated by editing `mem['dealerApp.db']` and calling `S.init()` again (see `suppliers-core.test.js`, section 17). Payment account types are `bkash|nagad|rocket|bank_transfer` and a method is written `bank_transfer:<accountId>`.

- `isMethod(method, accounts)` checks account ids without company scoping when called with `d.paymentAccounts` (all companies). Collection now filters to the company; check the same in Payments, Suppliers, Accounts (Review 8 / 9).
- New records are NOT blocked in a closed month by the journal sync (only changes to existing entries are). Every create path needs its own `assertOpenMonth`.
- A headless Chromium + Playwright is available (`NODE_PATH=$(npm root -g) node script.js`, open `file://.../index.html`, log in via `window.DealerAppStore`). Used for the Review 3 smoke test.

## Business rules agreed with the owner (follow them)

- Salesman may edit his own order **until it is assigned for delivery**; after that it is locked.
- Only owner / operator may cancel an order, only while pending.
- Orders and settlements cannot be dated in the future (backdating allowed, but never into a closed accounting month).
- Prefer **refusing safely** (nothing changes, clear message) over guessing when later activity makes an undo / edit unsafe.
- Money is in Taka, rounded to the paisa (2 decimals). Quantities may have 3 decimals.
- Everything must work in English and Bangla.

## How to work (method)

For each module:
1. **Read** the logic in `js/store.js` (data rules, permissions, tenant scoping by `companyId`), `js/app.js` (UI actions and calculations), the view in `index.html`, and the strings in `js/i18n.js`. Also check how the module posts to the ledger (`js/journal.js`) and whether it is in backup/restore (`TABLES` / `pick` whitelist in `store.js`).
2. **Look for:** wrong or missing validation; role / permission holes; one company seeing another's data; stock, dues or payments that can go out of step; double posting; rounding; edit / cancel / undo paths that lose data; screen figures that differ from the store's; closed-month and future-date handling; missing EN/BN text; backup/restore missing new fields.
3. **Prove the bug first** with a small Node test that fails on the current code, then fix, then show it passes. Tests live in `review-tests/` (see its README). Re-run **all** tests after every change.
4. **Fix** with the smallest safe change. Do not rewrite working code. Do not change a business rule without asking the owner; put such questions under "Decisions waiting".
5. **Write** `REVIEW-<MODULE>-CHANGELOG.md` (what was wrong, what changed, what was tested, anything not changed and why).
6. **Bump** `CACHE` in `sw.js` (`dealer-app-vNN`) every time files change.
7. **Update this file**, re-zip the project, and report to the owner.

## Project notes

- No build step is needed for JS/HTML edits. Tailwind CSS (`css/app.css`) only needs a rebuild if you add new Tailwind classes; prefer plain CSS in the `css/*.css` files.
- Follow `README.md` rules: every dropdown is Select2 (`x-select2`), every date is Flatpickr (`x-datepicker`), dialogs use `<div class="overlay"><form class="sheet ...">`. Future-date blocking for a date picker: set `c.max = Store.localDate()` on the picker config (see `dpOrderDate`, `dpSettleDate`).
- Errors: `throw new StoreError('code')` shows the text `e_<code>` from `js/i18n.js` (add both EN and BN). Success toasts use `ok_<name>`.
- Store writes go through `transaction(d => ...)`; the journal is re-synced inside it, and a change to a closed month is refused there.
- Reading files with Bangla text: use Python with `encoding='utf-8'`; avoid `cut -c` (it can split Bangla characters and break output).
- Not production security: all data and checks live in the browser (see README).

## Limits of what has been verified

- All tests so far are on the **store logic in Node**. No test has opened the app in a browser, so layout, buttons, dialogs, Select2 / date pickers and the Bangla screens have **not** been visually checked. Ask the owner to click through each fixed screen, or use a headless browser if one is available.
- **Review 11 (Accounts):** test `accountOpeningSave` (owner-only opening balances): it takes a month and amounts for every pocket without a closed-month check in the store; also check the journal handles an opening balance edit.
- **Review 11 (Accounts):** salary payout and advance are done (Review 10, helper `payMethodProblem(d,cid,method)` in `store.js`). Utility bills paid (`saveUtilityCost`, `payUtilityBill`) and fixed assets paid from an account must also refuse a retired / other company's account; `saveUtilityTemplate` / `saveUtilityCost` / `saveFixedAsset` / `saveDepreciationEntry` use `isMethod(x)` with no company scope and crash on empty input. Original note: Use `isRetired(d,cid,method)` or `pocketProblem(d,cid,method)` in `store.js` and the message `err_account_retired`.
