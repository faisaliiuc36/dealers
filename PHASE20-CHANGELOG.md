# Phase 20: Owner withdrawals and opening balances

## Owner withdrawal (owner)
Owner menu -> **Payment accounts** -> **Owner withdrawal**. Pick the account the money came from (cash, bKash, Nagad, Rocket, bank, each with its balance), amount, date, note. A warning shows if the amount is more than the balance (not blocked). A closed month is refused. The same page lists all withdrawals.
- It is **not an expense**: the income statement and profit do not change.
- The account balance goes down. The balance sheet shows **Less: owner withdrawals** under owner's equity, and the sheet still balances.
- The monthly account statement per account has an owner-withdrawal column (`ownerOut`) in its outflow.

## Opening balance for every head
- **New payment account**: the Add account form now has *Opening balance (optional)* and *Balance counted from month*. It is counted in the balance sheet from that month, and shows in the Accounts opening-balance form.
- **Accounts page**: the opening-balance card moved **above** the Process step and shows Saved / Required.
- **First month rule**: a month cannot be processed until opening balances are saved (use 0 where there is none) and the opening month is not later than the month being processed. Error: `opening_required`.
- Customer, supplier and stock opening balances were already kept on each record (openingDue, opening batch) and are unchanged.

## Backup, access
New table `ownerWithdrawals` is in backup/restore and validated; older backups restore. Owner only.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `sw.js` (cache v42). No Tailwind rebuild needed.

## New order: product code
The product list in the New order screen now shows each product's code / SKU, and the search box is labelled for name or code. Search matches name (EN/BN) or SKU. Files: `index.html`, `sw.js` (cache v43).
