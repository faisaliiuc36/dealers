# Phase 8 – Monthly Account Closing & Print

- Added company-scoped monthly account statement calculations for net sales excluding VAT, weighted-average purchase-cost COGS, wastage inventory loss, salary payouts, utilities, depreciation, and net profit/loss.
- Added payment-method movement summary using each company's configured payment methods: customer collections, supplier payments/stock purchases, salary payouts, salary advances, and utility payments.
- Restricted statement access and month-close operation to the Company Owner in the store API; the close control is owner-only in the interface.
- Added a bilingual monthly account print sheet and print-specific layout.
- Existing utility and depreciation edits remain available while the month is open and are blocked after closure.
- Updated PWA cache version to v8.

## Accounting notes
- Net sales use delivered orders' subtotal less discount; VAT is excluded because VAT is stored separately from subtotal.
- COGS and wastage loss use weighted average unit cost from company-scoped purchases dated on or before the statement month, falling back to the product cost price when no purchase history exists.
- Payment method balances show monthly net movement (inflows less recorded outflows), not an opening-to-closing ledger balance; opening balances are not currently modeled in company settings.
- The current data model has no separate payment-method stock purchase ledger beyond recorded supplier payments, so only paid supplier amounts are cash outflows in the payment-method table.
