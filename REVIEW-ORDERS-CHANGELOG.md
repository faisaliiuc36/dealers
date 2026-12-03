# Review 1: Orders module (bug fixes)

1. **Delivered / cancelled orders could be dispatched again.** `assignDelivery` only refused orders already out for delivery, so assigning a delivered order set it back to out-for-delivery, took stock from the batches a second time and left the old payment and shop-due figures in place. Now only `pending` orders can be assigned.
2. **Prices were trusted from the browser.** `createOrder` / `directSell` used the price sent by the form. The price is now always read from the product's price list on the order date (same rule the form already shows).
3. **Order totals were not rounded to the paisa** (e.g. 2.9925). Subtotal, discount, VAT and total are now rounded to 2 decimals when the order is made.
4. **Order numbers could repeat.** The number uses the last 8 digits of the clock, which repeat every ~28 hours (and twice in the same millisecond). A number already used in the company is now skipped.
5. **Order list order.** Same-day orders were sorted by that clock number, so after the 28-hour wrap newer orders could appear below older ones. They now sort by creation time first.
6. **Totals disagreed on the Orders page.** Status tiles, day headers and each row showed the ordered total, while the KPI strip showed the net bill after returns / wastage. All now use one helper, `orderBill()`.
7. **Share invoice** text was HTML-escaped (a shop called `A & B` was shared as `A &amp; B`). It is plain text now.


## Added after review

8. **Edit a pending order.** A salesman can edit his own order, and owner / operator can edit any order, until it is assigned to a delivery man. After that the order is locked (stock is already allocated). Number, creator and created time stay; the order records who edited it and how many times. New button **Edit** on the order card; the order dialog opens pre-filled.
9. **Cancel a pending order** (owner / operator only). Stock, shop dues and the ledger are untouched because nothing has left the store. The order stays in the list as *Cancelled* with who, when and why. New dialog under the order's **More** menu.
10. **No future order dates.** Orders and edits dated after today are refused, and the date picker greys out future days. Backdating is still allowed (closed months stay blocked).

Backup / restore now carries the new order fields (`editedAt`, `editedBy`, `editCount`, `cancelledAt`, `cancelledBy`, `cancelReason`, `discountRate`, `vatRate`).

Service-worker cache bumped.
