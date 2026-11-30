# Phase 21: Accounts audit, Phase A (making the numbers right)

## What was wrong and what changed
1. **Sales were overstated.** The income statement used the ordered subtotal and discount. It now uses what was actually sold (accepted quantity x price) with the order discount scaled to match. Returned and undelivered goods are no longer revenue.
2. **VAT was mixed into customer bills but not into sales.** VAT collected is now separated: it is not income, and the balance sheet shows **VAT payable** (VAT collected, not yet paid).
3. **Salary expense was understated.** It is now gross pay (net pay + recovered advance). **Employee advances not yet recovered** show as an asset, so an advance is no longer a hidden cash loss.
4. **Fixed assets did not reduce any account.** The asset form now asks **Paid from**: a cash/bank/bKash account (cash goes down on the purchase date), the owner personally (counted as capital introduced) or already owned before the app (opening). Existing assets stay as "opening".
5. **Stock on a delivery vehicle disappeared.** It now shows as **Stock on delivery vehicles** until the order is delivered.
6. **Owner's capital was a balancing figure.** It is now built from records: opening position (opening cash, customer and supplier opening balances, opening stock, opening assets) plus **capital introduced** (new entry under Payment accounts -> Capital introduced, owner-paid assets, stock added without a purchase). The balance sheet shows a real check: "Reconciled" or the **unreconciled difference**.
7. **Closed months are now fully locked.** Purchases, supplier payments, customer due collections, delivery collections, new orders, salary advances and payouts, and fixed-asset changes are refused in a month that is closed (`account_closed`). Before, only transfers, utilities, depreciation and stock adjustments were.

## Also
- One profit calculation is used for the month and for the cumulative figure, and the monthly account statement now takes its income figures from the same calculation.
- Customer and supplier opening balances count from the date the customer / supplier was created, so past months stay consistent.
- New table `ownerCapital` is in backup/restore (validated, owner only). Fixed assets keep `payMode` / `payMethod`.
- Old processed reports keep their old figures until reprocessed.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `sw.js` (cache v44). No Tailwind rebuild needed.
