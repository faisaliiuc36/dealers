# Phase 22: Accounts audit, Phase B (missing reports and heads)

## New reports (Reports page, owner only)
- **Cash Book (per account)**: pick an account and a date range. Every movement in date order with a running balance, brought forward from before the range. Its closing balance matches the account's balance in the Balance Sheet.
- **Customer Dues by Age** and **Supplier Payables by Age**: 0-30, 31-60, 61-90 and over 90 days, as at the report's "To" date. Payments are applied to the oldest bills first. The customer total equals Receivables in the Balance Sheet.

## New entries / heads
- **VAT payment** (Payment accounts -> VAT payment): cash goes out of an account and **VAT payable** falls. Not an expense.
- **Write off bad debt** (Due Collection -> Write off, owner): the customer's due goes down and the amount is a **Bad debts written off** expense. No cash moves.
- **Unpaid bills**: a utility bill can be recorded as "Not paid yet". It is an expense in its month and shows as **Unpaid bills and salary** (liability) until you press **Pay** and choose the account and date.
- **Accrued / prepaid**: salary and bills are an expense in their own month, but cash now leaves on the day actually paid. Paid later = liability, paid ahead = prepaid asset. Balance sheets for past months no longer shift when a bill is paid later.
- **Customer advances**: a customer paid more than billed is shown as a liability (customer advance), not netted into receivables.
- Month close now says what it locks (everything dated in that month), and VAT payments and write-offs are blocked in a closed month.

## Backup / data
New tables `vatPayments` and `badDebts` (backup/restore, owner only). Utility costs keep `status` and `paidDate`.

## Files
`js/store.js`, `js/app.js`, `js/i18n.js`, `index.html`, `sw.js` (cache v45). No Tailwind rebuild needed.
