# Phase 7 — Account Module 1

### Utilities
- Recurring fixed monthly utility templates with default amount and payment method.
- Monthly snapshots generated once per active month; edit monthly amounts before close.
- One-off and variable costs with date, amount, method, and note.

### Asset depreciation
- Fixed asset register with purchase cost/date.
- Monthly depreciation by fixed ৳ amount or percentage rate.
- Idempotent monthly auto-generation, with accumulated depreciation capped at remaining purchase cost for generated entries.
- Manual depreciation entries and editing of generated entries before close.

### Month control and tenancy
- Active-month utility/depreciation totals and month close action.
- Closed month blocks entry edits and further generation.
- Every record carries `companyId`; every API query/write filters by the authenticated company.
- New tables participate in company backup/restore and deletion.
