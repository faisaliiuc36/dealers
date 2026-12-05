# Feature: review before assigning + delivery plan report (2026-12-05)

Requested by the owner. Not a bug fix: this adds to Orders (assigning a delivery man).

## What was added
1. **Review before assigning.** The Assign dialog now lists every product line of the order with: ordered quantity, quantity in stock, and an editable "Sending" column (starts at the ordered quantity, or at the stock if that is less). Then delivery man, delivery day (today / tomorrow buttons, any day up to 30 days ahead), and the Assign button.
2. **Less than ordered = split.** The sent part stays on the order (own bill: subtotal, discount, VAT, total are shared in proportion and add up exactly to the original bill). The unsent part becomes a NEW pending order for the same shop and salesman, with a new number and a link (`splitFrom` / `splitTo`). It can be assigned later like any pending order. Stock goes down only for what is sent.
3. **Delivery plan report** (button "Delivery plan" on Orders / Deliveries): total of each product still out for delivery, and the same per delivery man, for a date range (Today / Tomorrow buttons), filter by delivery man, print. Owner and operator see everybody; a delivery man sees only his own.
4. New order fields in backup / restore: `deliverOn`, `splitFrom`, `splitTo`.

## Assumptions (the owner did not answer the first question, please confirm)
- Unsent quantity: split into a new pending order (chosen so nothing is lost and bills stay correct).
- The planned "delivery day" is only used by the plan report. Stock, the ledger and settlement still use the day the order was assigned (so a delivery planned for tomorrow reduces stock today).
- The report counts goods that are still out for delivery. Once the delivery man settles an order, it leaves the report.
- Old orders with no delivery day use their assign date.

## Tested
- `review-tests/delivery-plan.test.js` (41 checks): full assign unchanged; no split when all lines are sent in full; partial split (stock, bills adding up, links, batches only on the sent line, rest assignable later); refusals (more than ordered, negative, text, blank, all zero, wrong line count, bad delivery day); not enough stock still refused, but sending only what exists works; salesman / delivery cannot assign; plan totals, per-man totals, tomorrow only, empty day, default today, bad range, delivered orders leave the plan; roles; another company; backup and restore keep the new fields.
- All 15 test files pass.
- Headless browser, English and Bangla: Assign dialog shows the lines, the "less than ordered" message appears, assigning splits the order, the plan dialog shows the totals, no console errors.

## Not tested
- The print window of the plan (pop-up), phone layout, delivery-man login on screen, the calendar by hand, editing a split order by a salesman.
- Settlement of an order that was sent partially (it uses the sent bill; the store logic is unchanged).

## Left unchanged
Orders already out for delivery, settlement, ledger posting, stock rules.
