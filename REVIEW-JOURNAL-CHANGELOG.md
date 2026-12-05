# Review 13: Journal (the ledger) + new Voucher entry and Account heads (2026-12-05)

Covers: the Journal page (entries, trial balance, check tab), `journalEntries / journalTrialBalance / journalReconcile / journalOverview`, `js/journal.js`, and the two things the owner asked for: **voucher entry** and **adding account heads**.

## What was wrong
1. **Trial balance and Check tab accepted months like 2026-13 or 2026-00** (same problem as the VAT return).
2. **No way to enter a voucher.** Money that does not come from a sale, purchase, bill etc. (rent paid, commission received, a loan) could not be recorded.
3. **No way to add an account head.** The chart of accounts was fixed; nothing could be added.
4. **Journal showed English memos on the Bangla screen** ("Sale INV-12", "Opening balance" ...).
5. **A transfer line showed raw account ids** (`Transfer bank_transfer:acc_x to cash`).

Already right (guard tests added): ledger and trial balance balance; changing a record posts a reversal and keeps the first entry; only the owner can read the journal; another company's entries never show; empty input is a normal error.

## What changed
- **Month check** for trial balance and Check tab (`store.js`).
- **Account heads** (`saveLedgerHead`, `ledgerHeads`): owner only. Name in English (Bangla optional), group = asset / liability / equity / income / expense. Code is automatic (asset 16xx, liability 23xx, equity 33xx, income 41xx, expense 55xx). Same name twice, or a built-in account name, is refused. Group cannot change once a voucher uses the head. A head can be switched off (refused for new vouchers).
- **Vouchers** (`saveVoucher`, `voidVoucher`, `vouchers`): owner only.
  - Payment voucher (money out of one pocket to one or more heads), Receipt voucher (money into one pocket), Journal voucher (no cash; debits = credits, two or more lines).
  - Numbers PV-0001 / RV-0001 / JV-0001 per type, never repeat.
  - Date: empty = today, broken or non-existent day refused, future refused, closed month refused. Amounts rounded to the paisa, zero refused. The pocket must be one of the company's own and not switched off. Built-in accounts (shop dues, VAT, stock ...) cannot be used in a voucher.
  - A voucher is **never edited**. Void it (reason optional) and enter a new one. Void posts a reversing entry; refused in a closed month. The voided voucher stays in the list.
- **Statements**: Income Statement shows "Other income" and "Other expenses" (from vouchers); Balance Sheet shows other assets / liabilities / equity from heads. The Check tab compares them with an independent calculation from the records.
- **Backup / restore** includes heads and vouchers and checks them (bad group, missing head, unbalanced voucher refused).
- **Screens** (English and Bangla): Journal page has Vouchers and Account heads tabs, "New voucher" / "New account head" buttons, the voucher dialog (Select2 pickers, date picker without future days, running totals), void dialog, head dialog. Memos now translate on the Bangla screen; transfers show account names.
- `sw.js` CACHE v95 to v96.

## Tested
Node, `review-tests/journal-core.test.js` (80 checks). Before the change the month checks and everything about heads / vouchers failed. Covered: permissions for all roles, company isolation (heads and vouchers), numbers, rounding, dates, closed month, void, balance sheet still balances, Check tab matches, backup / restore. All 17 test files pass.

Browser (headless Chromium): added a head and a voucher through the dialogs, voucher shows in the list and in Entries, an unbalanced journal voucher shows its error, void works, Bangla screen and dialog render, no console errors.

## Not tested
- Picking dates with the calendar by hand, phone layout, printing the new tabs.
- The Bangla wording of the new texts has not been read by a native speaker.
- Typing 3 decimals: the browser itself blocks it (field accepts 2 decimals); the store rounds if it ever gets one.

## Left unchanged (and why)
- Old entries are not rewritten. No posting rule changed, so the ledger version stays 2.
- A head with a balance on the unusual side moves to the other side of the sheet (a loan head repaid before it was borrowed shows as an asset). Keeps the sheet balanced.
- Vouchers cannot touch built-in accounts. Needs owner's decision to open up (see below).
