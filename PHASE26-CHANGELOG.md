# Phase 26 — Purchase order and Purchase received

Purchases page now has two buttons and one combined list.

## Purchase received (direct purchase, with supplier invoice)
- Many items in one entry, quick-list dialog like a new order. Each item has its own **unit cost** (prefilled with the last cost) and optional expiry.
- **Supplier invoice no.** is required and must be unique per supplier.
- Every item becomes its own stock batch (FIFO / batch costing unchanged). Total goes to the supplier ledger; money paid now is posted from the chosen account (cash / bKash / bank / cheque).

## Purchase order
- Same quick-list as an order, but every product shows its **stock**, with "Out of stock" / "Low stock" filters and a one-tap **Add all out-of-stock items** (suggested qty = up to the reorder level).
- No stock, ledger or account effect until it is received.
- Open orders can be viewed, cancelled, or **received** (owner only): the Receive button opens Purchase received with the order's items, supplier locked; you add the invoice no., unit costs and payment. The order is then closed and linked to the purchase.

## List
- Tabs: All / Purchase orders / Purchase received. Open orders show live stock beside each item (red when out of stock).

## Technical
- `purchases` records now carry `items[]`, `invoiceNo`, `orderId`. Older single-product purchases still work (read as one line) and old backups restore.
- New table `purchaseOrders` (in backup/restore). New permission `purchases.receive` (owner). `Store.purchaseLines(p)` returns the lines of any purchase.
- New `css/purchase-ui.css` (light + dark). `sw.js` cache bumped to v55.
