# Phase 16 · Part 1 of 2: Stock menu (owner + operator)

## What is new
- **Stock** menu (owner and operator only), placed after Products.
- Search by product name or SKU, and a **No stock / In stock** filter.
- One summary line at the top: products with stock, total quantity, total value at cost.
- Products with **no stock** show **Add initial stock**: quantity, then cost per item *or* full value (typing one fills the other), plus the selling price. Saved as a batch (B1 for a product with no batches). The selling price is updated and kept in the price history.
- Products **with stock** show their batches under them, **newest date first**. Finished batches are hidden unless "Show finished batches" is ticked.
- Each batch has a **Movements** page, line by line with a running warehouse balance:
  initial stock / purchase received / stock added, sent out for delivery, came back, and what was sold and damaged at delivery (those two are already out of the warehouse, so the balance does not move on them).
- New batches are named **B1, B2, B3** per product (next number after the highest one used). Existing batch names are not changed.

## Coming in Part 2
Wastage / damage (fixed causes), Return to supplier (credit in supplier ledger), accounts (wastage loss, payable reduction, stock adjusted), and the Wastage and Return buttons on each batch row. The Movements page will then also list warehouse wastage and supplier returns.

## Files
`js/store.js` (permissions `stock.view` / `stock.manage`, `addInitialStock`, `stockMovements`, B-numbering), `js/app.js`, `js/i18n.js`, `index.html`, `css/stock.css` (new), `sw.js` (cache v37).
No new tables, so backup and restore are unchanged. No Tailwind rebuild needed. Existing pages, data and the Products > Batches window are untouched.
