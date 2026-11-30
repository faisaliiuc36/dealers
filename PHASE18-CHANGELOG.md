# Phase 18: Several bank / bKash / Nagad / Rocket accounts per dealer

## How the owner adds them
Owner menu -> **Payment accounts** -> **Add account**. Pick the type (bKash, Nagad, Rocket, Bank transfer), give it a name (for example "Personal", "Agent", "City Bank Current") and a number. Add as many as needed. Edit to rename or mark inactive. The type cannot be changed after creation. Adding an account of a type the company did not have switches that type on automatically.

## Where they show up
- **Every payment picker** (customer collection, delivery settlement, due collection, supplier payment and refund, purchase payment, salary, advances, utilities) lists one entry per active account, e.g. "bKash . Agent". A type with no accounts still works as a single plain method.
- **Accounts / balance sheet**: cash is shown per account, so each bank, bKash and Rocket balance is separate. The opening-balance form takes one figure per account.
- **Payments list, ledgers and settlement summaries** show the account name; the payment filter can filter by one account.
- Old records made before accounts existed stay as the plain type and appear as "bKash . no account" until you decide what to do with that balance.

## Under the hood
A record keeps `method` as before; with an account it is stored as `type:accountId` (for example `bkash:pa_x1`), so reports and backups keep working. New table `paymentAccounts` is included in backup and restore; backups with an unknown account are refused, and older backups still restore.

## Bug fixed
Paying a supplier in instalments could be refused too early: the "cannot exceed the due" check counted earlier payments twice. It now uses the same balance the supplier ledger shows.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `sw.js` (cache v40). No Tailwind rebuild needed.
