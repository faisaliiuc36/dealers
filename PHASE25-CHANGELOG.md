# Phase 25: double-entry journal (stage 1: post + reconcile)

## Why
Monthly and cumulative figures, the Cash Book, shop dues and the monthly statement each re-add the same records in their own code. One missing line in one copy and the figures drift. A journal where every money event is posted as balanced debit and credit gives one place to read from.

## What was already shared
Month profit, cumulative profit and balance-sheet retained earnings already come from one function (`profitOf` in `buildAccountReports`). This phase also moves the sales and cost rules (`orderFig`, `lineCogs`, `lineWaste`, unit-cost fallback) into one shared `reportRules()` that both the reports and the journal call.

## What was added
- `js/journal.js` (new): 23 accounts (cash by pocket, shop receivables, inventory, goods in transit, employee advances, fixed assets, accumulated depreciation, supplier payable, VAT, accrued expenses, owner capital, drawings, partner payouts, sales, discounts, old-sale returns, COGS, wastage, salaries, utilities, depreciation, bad debts) and one posting rule per record type: opening position, sales (delivered), out for delivery, old-sale returns, collections and refunds, bad debts, purchases, supplier payments / refunds / returns, stock wastage, salary advances / payroll / payment, bills, fixed assets, depreciation, capital, withdrawals, partner payouts, VAT payments, transfers.
- Entries are posted automatically after every save (inside `transaction()` in store.js). Each entry has a stable `ref` such as `pay:<id>`; an edited or deleted record replaces or removes only its own entry, so settlement edits, returns and refunds need no hand-written reversal.
- An entry that changes or disappears after its month was closed in Accounts is flagged "changed after close" and counted.
- Existing data is backfilled the first time the owner opens the Journal page (or on the next save). Backups do not contain the journal; it is rebuilt after a restore. "Rebuild journal" re-posts everything from the records.
- Owner page **Journal** (EN / বাংলা): Entries (filter by month, account, type, search), Trial balance, and **Check vs reports** (every Income Statement and Balance Sheet line, per-account cash, and shops whose stored due differs from the journal).
- Store API (owner): `journalOverview`, `journalRebuild`, `journalEntries`, `journalTrialBalance`, `journalReconcile`.
- Files: js/journal.js (new), js/store.js, js/app.js, js/i18n.js, index.html, css/journal.css (new), sw.js (cache v48), README.md.

## What the check found in this code (reports not changed in this phase)
Old-sale **returns and wastage entered in a delivery settlement** lower the shop's stored due and (for returns) put goods back in stock. The Income Statement and Balance Sheet ignore them, so:
- shop dues on the Balance Sheet are higher than the stored due and the journal;
- profit ignores the allowance and the reversed cost of goods;
- the Balance Sheet check line is not 0 (it equals the cost of the returned goods).
The journal posts them (Dr Old-sale returns, Cr Shop receivables; Dr Inventory, Cr COGS). Once the reports read from the journal, this gap closes.

## Not in this phase (next)
- Switch the Income Statement, Balance Sheet, Cash Book, aging and shop ledgers to read from the journal, and delete the duplicate code (`cashBook` movement list, the dead calculations in `monthlyAccountStatement`, stored `customer.due`).
- Make closed months immutable: reject or reverse-post instead of replacing.
