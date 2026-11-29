# Phase 14: "Approved" removed; Delivery Settlement for owner / operator

## Approved status removed
- Order flow is now `pending -> out for delivery -> delivered` (or `cancelled`). Nothing ever set `approved`, so the status, tile, filter, badge and the dashboard card "Ready to dispatch" are gone.
- Old browser data and old backups: `approved` orders become `pending` automatically.
- The operator dashboard order list shows pending and out-for-delivery orders.

## New menu: Delivery Settlement (owner and operator)
1. Pick a **delivery man** (searchable) and a **date**. All his out-for-delivery orders for that date appear ("All dates" shows every open order of his).
2. For each order, every product line has **Delivered**, **Return**, **Wastage**. Return + wastage cannot exceed delivered; delivered cannot exceed ordered.
   **Sold = Delivered - Return - Wastage.** Bill = order total x (sold value / order subtotal), so discount and VAT shrink in proportion.
3. Per order: **payment received** (any amount up to the net bill, "Full" button) and **method** (cash, bKash, Nagad, Rocket, cheque, bank transfer). Untick an order to leave it for later.
4. **Old-sale return / wastage**: add rows for any shop and any product (price defaults to the product's price, editable). The amount is deducted from that shop's due (never below 0). Returned goods go back to stock as a new batch at the latest batch cost; wastage does not go back to stock.
5. A live **summary** shows return, wastage, not delivered, net bill, payment collected (by method), dues from the orders, old-sale amounts, and each shop's balance before / after.
6. **Review & save -> OK**: the orders become Delivered, stock, shop dues and payments are updated in one transaction, and the whole summary is stored as a **settlement** (e.g. AE-S0001) against the delivery man. Saved settlements are listed under the delivery man, can be viewed and printed. (Phase 15: the owner can now edit them; the operator cannot.)

## Details
- Payments from a settlement are recorded as collected by the delivery man and recorded by the office user.
- The delivery man's own **Reconcile** button on the Orders page still works for his own orders; once an order is delivered it no longer appears in a settlement.
- Reports: the Wastage report lists old-sale wastage (at cost); the daily Profit & Loss reverses sales by old-sale return/wastage amounts and reverses cost for returned stock. Other reports and the monthly account statements do not include old-sale returns yet.
- New table `settlements` (included in company backup / restore). Dispatch date is stored on assignment (`assignedDate`).
- New `css/settlement.css`; no Tailwind rebuild needed. Service worker cache v34.
