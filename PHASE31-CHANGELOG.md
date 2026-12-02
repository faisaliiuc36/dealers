# Phase 31: the statements read the ledger only

Before: the Income Statement and Balance Sheet were calculated from the raw records (`buildAccountReports`), the journal was calculated separately, and the two were "accepted" if each line was within ৳0.50. Shop dues on the Balance Sheet could differ from the journal.

Now: **one source of truth.**

1. `buildAccountReports()` (store.js) reads `DealerJournal.figures()` and nothing else. Only labels come from records: bill names, and the list of cash / bKash / bank pockets so an empty pocket still shows. The processed snapshot, the monthly report, `pocketBalances()` and `profitSummary()` all go through it.
2. `figures()` (journal.js) now returns every field the statements show: vatCollected, grossProfit, totalExpenses, utilityLines, fixedCost, accumulated depreciation, capital opening / introduced, totalLiabilitiesEquity, `check` and `balanced`. The balance-sheet check is exact (0.00): the ledger always balances, so any other value is a bug.
3. **Old-sale returns & allowances** (settlement returns on earlier invoices) are now deducted from net sales and shown as their own line on the Income Statement. The old record-based calculation never deducted them, so profit was overstated whenever they existed.
4. Shop receivables on the Balance Sheet are the ledger balance per shop. The stored `customer.due` is only compared on the Check tab; a gap means that field needs correcting, not the statement.
5. The old calculation is kept as `recordFigures()` and is used **only** for the Check tab ("Check vs records"). It feeds no statement. The ৳0.50 tolerance applies to that control only.
6. `ensureLedger()` builds / upgrades the ledger before a statement is read the first time (and for Super Admin reprocess).

Not changed: a month's processed snapshot is still stored when processed (that is the frozen report); it is now built from the ledger.
