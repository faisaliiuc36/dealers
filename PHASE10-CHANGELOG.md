# Phase 10: Employees & Payroll redesign
- Root cause of the broken look: the page used a `data-table` class that no stylesheet defined, so tables rendered unstyled.
- New `css/hr.css` (plain CSS, no Tailwind rebuild needed). Compact 13px density, registered in `index.html` and `sw.js` (cache v12).
- Page: KPI strip, salary-month picker, search + All/Unpaid/Paid filter, compact directory with Paid/Unpaid status and one-click Pay.
- Side panel (Salary / Advance / History tabs) with live net-pay breakdown, duplicate-month and over-deduction guards.
- All labels moved to i18n (`hr_*` keys), so EN/বাংলা switch works. Added missing `e_salary_already_paid` message.
- Fixes: custom deductions leaking between employees, stale pickers after save, unsorted history, generic "Supplier saved" toast.
- Employee dialog: compact, adds Active toggle (inactive staff are dimmed and excluded from payroll totals).

## Utilities & Depreciation redesign + Monthly Accounts menu
- Utilities & Depreciation now uses the same compact design: KPI strip, month picker, Open/Closed tag, tabs (Monthly costs, Recurring, Assets, Depreciation), totals row.
- Add/Edit moved into compact dialogs (fixes stale Select2/date pickers after save). Recurring bills and assets get an Active toggle.
- Monthly statement and month closing removed from that page and moved to the new **Monthly Accounts** menu (owner only): profit KPIs, expenses, payment-method balances, print, review check and Close month.
- All text is in i18n (`ut_*`, `ma_*`), the close confirmation follows the selected language.

## Utilities as entities (fixed / monthly)
- Each utility (Rent, Electricity, Staff food…) is now its own entity: name, Bangla name, description, type, default amount, payment method, active.
- **Fixed** utilities are added automatically to every month from their "starts from" month (so old months are not back-filled). Amount can still be adjusted for one month.
- **Monthly** utilities are not auto-added; the owner adds an entry each month (many per month allowed) with a note.
- "Other (one-time cost)" remains for ad-hoc expenses. Cost entries are tagged Fixed / Monthly / One-time and link to their utility.
- Store: `utilityTemplates` gained `description`, `type`, `startMonth` (included in backup/restore); `saveUtilityCost` links `templateId`. Older data keeps working (missing type = fixed).

## Fix: adding a fixed asset did nothing
- The hidden depreciation field (Fixed ৳ or Percent %) was still validated by the browser, so Save was blocked silently ("invalid form control is not focusable"). The hidden field is now disabled, so only the visible one is validated.
