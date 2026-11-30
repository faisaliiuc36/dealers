# Phase 23: Clean start + order focus
- Fresh data now holds ONLY the 39 products (price, reorder level). Shops, orders, payments, stock batches and all other tables start empty; users create them. Logins kept.
- After a salesman saves an order the app opens the Orders page, scrolls to that order, expands its items and highlights it for a few seconds.
- Existing browsers keep old demo data until "Reset Demo Data" is pressed.
- Files: js/store.js, js/app.js, index.html, css/orders-ui.css, sw.js (cache v46).
- Payment methods: fresh data has only Cash. bKash, Nagad, Rocket and bank accounts are created by the owner under Payment accounts (a type appears once its first account is added).
- Saving a new order no longer opens the print window; use the Cash memo button on the order.

## Phase 24: counter orders, direct sale, return / damage against a sale
- Owner and operator can take orders from customers (New order) as well as the salesman.
- **Direct sale** (owner/operator, Orders page): handed over now. Order becomes Delivered today, stock leaves oldest batches first, payment goes to the chosen account, unpaid part goes to the shop's due. No shop = Walk-in cash sale (must be paid in full).
- **Return / Damage** button on every Delivered order (owner/operator). Return: stock goes back into its batches. Damage: no restock, cost is a wastage loss. Both lower the bill; credit first lowers the shop's due, the rest is refunded from the chosen account (can refund more, never above the credit). History shows under the order.
- Accounts: refund is a negative payment (cash book "Customer refund"), so cash/bKash balances, balance sheet, customer balance, income statement (sales, COGS, wastage) all follow. Blocked if the sale's month or today's month is closed.
- Backup now keeps full order fields (discount, VAT, net bill, paid, adjustments) and refunds.
- Files: js/store.js, js/app.js, js/i18n.js, index.html, css/order-quick.css, sw.js (cache v47).
