# Feature: Delivery Start (plan -> confirm -> stock out -> return -> accounts) (2026-12-05)

## New flow
1. **Assign = plan only.** Orders get a delivery man and a delivery day (today / tomorrow / up to 30 days). New status **Planned** (`assigned`). Stock is only checked, NOT reduced.
2. **Delivery Start page** (Sell > Delivery Start; owner and operator). One card per delivery man with planned orders due today (or late): total of each product to load, stock in hand, shortage in red, shops/orders list, Print loading sheet.
3. **Start delivery** opens a confirm dialog (orders can be unticked). **Confirm & send out** takes the stock out (oldest batches first) and turns the orders into Out for delivery. All or nothing: if stock is short for the ticked orders, nothing moves.
4. **He comes back:** "Out on the road now" on the same page has **He is back: settle** (opens Delivery Settlement for him). Settlement is unchanged: returned / undelivered goods go back to stock, payments, shop dues and the ledger are posted there.
5. **Take back**: a planned order can be returned to Pending (button on the Orders list). Nothing to undo because stock never moved.

## Store (js/store.js)
- `assignDelivery` now plans only (status `assigned`, fields `plannedAt`, `deliverOn`). Splitting an order when sending less still works.
- New: `dispatchSummary`, `startDelivery`, `unassignDelivery`. Delivery plan report counts planned and out orders.
- `startDelivery` sets `assignedAt / assignedDate / dispatchedAt / dispatchedBy`, so the stock report, ledger and settlement keep using the day stock really left.
- Backup / restore keep `plannedAt`, `dispatchedAt`, `dispatchedBy`; `assigned` is a valid status.

## Tests
- New `review-tests/dispatch-start.test.js` (30 checks). `delivery-plan.test.js` updated (43). Other test files use a helper that plans then confirms. All 16 files pass.
- Headless browser: assign leaves stock unchanged, Delivery Start card shows, confirm reduces stock, no console errors.

## Notes / assumptions
- A planned order for tomorrow appears on the start page tomorrow (a missed day shows as late).
- Planned orders can't be edited or cancelled; take them back first.
- A delivery man still sees only orders that are out for delivery (not planned ones); he can see planned goods in Delivery plan.
- Not tested: phone layout, print window, Bangla screenshots.

## Addendum: Delivery Plan menu (Sell > Delivery Plan, between Orders and Delivery Start)
Process is now four screens: **Orders** (take) -> **Delivery Plan** (plan) -> **Delivery Start** (confirm, stock out) -> **Delivery Settlement** (complete: returns refill stock, payments, accounts).
- Delivery Plan page: pending orders with tick boxes + Select all; chosen orders' product totals against stock; one delivery man and one day (Today / Tomorrow / date) for all ticked orders; "Assign". Below: what is planned for the chosen day per delivery man (products to load, stock, shortage), with **Change** (other man / day) and **Take back**. Day chips show counts. "Review" opens the old dialog to send less than ordered.
- Store: `planDelivery` (bulk, all or nothing, stock checked per order, not taken) and `replanDelivery` (change man and/or day of planned orders).
- The Orders page "Delivery plan" button now opens this page (a delivery man still gets the small report).
- Tests: dispatch-start.test.js now 39 checks; all 16 files pass. Browser: plan 2 orders -> change -> start -> stock down, no console errors.

## Addendum 2: planned goods are reserved (cannot be planned twice)
- Planned (assigned) quantities are still in the godown but now count as promised. **Free to plan = stock in hand - already planned.**
- Delivery Plan page: new panel "Products: stock and what is already planned" (In stock / Already planned / Free to plan). Ticked orders are checked against the FREE quantity; the Assign button is disabled when one order is bigger than what is free. The Review (assign) dialog also shows Free to plan (and the planned amount) and defaults "Sending" to the free quantity.
- Store: `assignDelivery` and `planDelivery` check against free stock (bulk now checks the ticked orders together). New read `planAvailability()`. Taking an order back, or starting it, frees / uses the reservation. Reservation counts planned orders of every day (conservative); take an order back to release it.
- Delivery Start still checks real stock again, so a shortage that appears after planning is caught there (all or nothing).
- Tests: delivery-plan 44, dispatch-start 46; all 16 files pass.

## Addendum 3
- Removed the all-products stock table from the Delivery Plan page (too long). The ticked-orders panel and the Review dialog show stock, already planned and free for the products being planned.
