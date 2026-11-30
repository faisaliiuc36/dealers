# Phase 16 · Part 2 of 2: Wastage, returns to supplier, accounts

## Stock page (owner + operator)
Each batch row now has **Movements**, **Wastage** and **Return** buttons.
- **Wastage / damage**: quantity (cannot exceed what is left in the batch), a **cause from a fixed list** (Expired, Damaged in handling, Water / rain damage, Rats / pests, Broken packaging, Lost / theft, Bad quality, Other), a note (**required when the cause is Other**) and a date. Shows the loss (quantity x batch cost) before saving.
- **Return to supplier**: only for batches bought from a supplier (the Return button is hidden otherwise). The batch goes back to **its own supplier only**; the form shows who. The supplier is **credited quantity x batch cost**.
- Both reduce the batch and the product's stock straight away. Dates cannot be in the future, and a month already closed in Accounts is refused.
- The **Movements** page now also shows warehouse wastage (with cause and note) and returns to supplier (supplier and credit), each with the running balance. Two new totals appear at the top.

## Supplier ledger and payments
- A return is a **credit** line in the supplier ledger ("Return to supplier . B3 x 5"), so the outstanding amount goes down.
- "Record payment" now treats returns as already paid off, so you cannot overpay.
- Supplier report gets a **Returns** column; Payable is net of returns.

## Accounts
- **Wastage is a loss**: included in the income statement "wastage" line, so net profit goes down by quantity x batch cost, and in retained earnings.
- **Return to supplier**: stock on hand goes down, payables go down by the same amount, no profit effect.
- **Stock on hand** is adjusted, also when you reprocess an earlier month (later wastage / returns are added back correctly).

## Backup and restore
New table `stockAdjustments` is included in company backup and restore and is validated on import.
**Bug fixed (was already in the app):** restoring a backup that contained purchases stopped with an error because `suppliers` was not defined in the restore check. It now works.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `css/stock.css`, `sw.js` (cache v38). No Tailwind rebuild needed.
Note: if a settlement is edited later, the stock it returned must still be in its batch; wastage taken out of that batch in between will block the edit (same safety rule as before, nothing changes).
