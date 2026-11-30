# Phase 17: Supplier receivable (refund from supplier)

## The problem
A return already reduced what you owe the supplier. If you had paid in full first, the ledger went negative, but nothing called that a "receivable" and Accounts did not count it as an asset (it was cut to zero).

## What changed
- **Supplier list**: a supplier whose balance is negative now shows the amount in green with the word "receivable", and the **Record payment** button is replaced by **Get refund**.
- **Get refund** (new): records money received back from the supplier (amount, date, method, cheque details, reference). The amount cannot exceed the receivable; a month already closed in Accounts is refused. Payment is blocked while the supplier is in credit.
- **Supplier ledger**: a refund is a new line that brings the balance back toward zero. Negative running balances are labelled "(receivable)".
- **Purchases page**: "Outstanding" now counts only what you owe; a new "Supplier receivables" card appears when anything is owed to you.
- **Accounts / balance sheet**: each supplier is treated on its own. Debit balances are Supplier payables (liability); credit balances are **Supplier receivables (refunds due)** under assets. A refund adds to cash in the chosen method. The sheet still balances.
- **Supplier report**: new Refunds and Receivable columns; Payable no longer goes negative.
- **Backup / restore**: new table `supplierRefunds` is included and validated. Older backups without it still restore.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `sw.js` (cache v39). No Tailwind rebuild needed.
