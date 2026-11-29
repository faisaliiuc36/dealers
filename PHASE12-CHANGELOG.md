# Phase 12: Products with opening stock, owner-set prices, batch-wise costing and profit

## What the owner can now do
- **Products > Add product** (Company Owner only): SKU, English/Bangla name, unit, **selling price**, reorder level, and **opening stock** (quantity, cost per unit, optional batch no., received date, expiry). Quantity 0 adds the product with no stock.
- **Edit** a product (owner): change name, unit, reorder level and the selling price. A price change is stored in `priceHistory` and only affects new orders. Stock is never typed in directly; it always equals the sum of its batches.
- **Batches** button on every product (owner and operator): every batch with received date, quantity in, quantity left, cost per unit and value. Owner can **Add stock batch** for stock that did not come from a supplier.
- **Purchases** now create a batch automatically (optional batch no. and expiry on the purchase form).
- Average cost and margin per product are shown to owner/operator only. Sales reps and delivery men never receive cost data.

## How costing works (batch-wise, FIFO)
- A batch = one lot of stock with its own unit cost (`batches` table: productId, batchNo, date, qty, remaining, unitCost, source, expiry).
- When an order is assigned for delivery, stock is taken from the **oldest batch first** and each line remembers which batches it used (`allocations`). Not enough stock in batches = the assignment is refused.
- On delivery reconciliation the line is split: accepted units become `soldBatches` (cost = what those batches cost), good returns go **back into the same batch**, wastage is costed at its batch (`wasteBatches`, `wasteCost`).
- Income statement, retained earnings, monthly statement and Reports hub all use these per-batch costs. Orders delivered before this phase still use the old average purchase cost.
- Balance sheet "stock at cost" is now the sum of batch remaining x batch cost (rebuilt as at month end from batch dates and later orders).
- New reports (Reports hub): **Batch-wise Profit** (revenue net of discount ex-VAT, COGS, wastage loss, profit per batch) and **Batch-wise Stock**. Quantity columns in reports are now shown as plain numbers instead of taka.

## Data and migration
- Schema version 4. On first load every product that has stock but no batch gets one `OPENING` batch (cost = average of its purchases, else 0). Edit its cost with a new batch if you know the real figure.
- Backup/restore includes `batches`, `priceHistory` and the per-line batch fields; backups from older versions restore and get opening batches.
- Bulk import of products: optional extra columns `cost` (or `costPrice`) and `batchNo`; imported stock becomes an opening batch. Without `cost` the batch cost is 0, so fill it in.
- Demo data: every product has two batches (B-01 cheaper, B-02 dearer) and the seeded deliveries are costed from them.
- Service worker cache v27. No Tailwind rebuild needed (two small utility classes were added to `css/hr.css`).

## Product-wise Profit & Loss report
- Reports hub > **Product-wise Profit & Loss**: for the chosen period, per product: quantity sold, revenue (net of discount, ex-VAT), COGS (from the batches used), wastage loss, profit/(loss), margin %, plus a total row. Sorted by profit.
- Fix: the Reports hub table kept stale cells when switching between reports; rows and cells are now keyed per report.

## One dealer: Alam Enterprise
- Demo data now holds a single company, **Alam Enterprise** (আলম এন্টারপ্রাইজ), with one owner, one operator, one sales rep and one delivery man (logins in README). The Karnafuli and Padma demo companies, products, shops and orders are gone. The Super Admin login stays for managing the company and backups.
- Products and shops start empty: the owner adds products (with opening stock and price) from Products > Add product.
- A browser that already has the old demo data keeps it until you press "Reset demo data" on the login page.
