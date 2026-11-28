# Phase 11: Accounts - process first, then Income Statement / Balance Sheet
- Owner menu "Monthly Accounts" is now **Accounts** with two reports: **Income Statement** and **Balance Sheet**.
- A month must be **processed** before either report can be viewed. Processing saves a snapshot (`accountReports`), so the report stays stable until it is reprocessed.
- **Reprocess rule:** the owner can process/reprocess a month until the last day of the FOLLOWING month (Nov accounts: through 31 Dec). From 1 Jan only **Super Admin** can reprocess (new Super Admin menu "Reprocess Accounts": pick company + month). Future months cannot be processed.
- Enforced in `store.js` (`processAccountReports`, `adminReprocessAccounts`, `reprocessDeadline`), not only in the UI. Each run keeps who/when/how many times.
- Income Statement: gross sales, discounts, net sales, COGS, gross profit, wastage, salaries, utilities, depreciation, net profit (same basis as the old statement).
- Balance Sheet (cumulative to month end): cash per payment method, customer receivables, stock at cost, fixed assets net of depreciation | supplier payables, owner's capital (balancing figure), retained earnings.
- "Close month" (locks utilities/depreciation edits) is unchanged and still on the Accounts page. Service worker cache v16.

## Opening balance + mobile "More" menu (cache v17)
- Accounts page: **Opening balance** card (owner). Enter the starting cash / bKash / bank balance per payment method and the opening month; it is added to the Balance Sheet cash from that month onward. Reprocess a month to apply a change. Stored in `accountOpening`.
- Phone bottom bar shows 4 tabs plus **More**; More opens a sheet with the remaining menu items (plain CSS in `hr.css`, no Tailwind rebuild needed). Menus with 5 or fewer items show all.
