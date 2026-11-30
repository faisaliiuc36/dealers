# Phase 19: Transfers between accounts, partners and profit distribution

## Transfer money (owner)
Owner menu -> **Payment accounts** -> **Transfer money**. Pick From and To (cash, any bKash / Nagad / Rocket / bank account), amount, date, note. Each choice shows its current balance, and a warning appears if the amount is more than the From balance (it is not blocked, because opening balances may not be entered yet). Total cash does not change; the From account goes down and the To account goes up. The same page now lists the balance of every account and the transfer history. A month already closed in Accounts is refused.

## Partners and profit distribution (owner)
Owner menu -> **Partners & profit**.
- **Add partner**: name, phone, share in percent. Partners can be edited or made inactive. Active shares must total exactly 100%.
- The page shows profit to date, already distributed, not yet distributed, and per partner: share of profit to date, paid, still to pay.
- **Distribute profit**: choose the month, the amount (starts at that month's profit), the account it is paid from and the date. The amount is split by share, to the paisa (rounding goes to the biggest share). One payment line is saved per partner. A warning shows if the amount is more than the profit not yet distributed; it is not blocked.
- Distribution history is listed on the same page.

## Accounts
- Distributions are **not an expense**: the income statement and profit do not change.
- The balance sheet shows **Less: profit distributed to partners** under owner's equity, and the cash of the account it came from goes down. Owner's capital (the balancing figure) is not touched. The sheet still balances.
- Monthly account statement per account now includes transfers in/out and partner payments.

## Access, backup
Partners, distributions and transfers are visible to the owner only (sales reps, operators and delivery men get none of it, and their calls are refused). All three tables are in backup and restore and validated; older backups without them still restore.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `sw.js` (cache v41). No Tailwind rebuild needed.
