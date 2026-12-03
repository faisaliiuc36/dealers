# Review 10: Employees & Payroll, Team

Date: 2026-12-03. Test file: `review-tests/employees-core.test.js` (70 checks; 35 failed before the fixes, all pass now). Service worker cache: `dealer-app-v84`.

## What was wrong
1. **Everyone could load the salaries.** The data sent to the browser for the operator, salesman and delivery man included every employee, advance and salary payout. Now only the owner gets them.
2. **Empty input crashed** (employee save, advance, salary payout) with a program error instead of a normal message.
3. **Salary advance:** could be dated in the future; a broken date silently became today; 0.004 was accepted; amounts were not rounded to the paisa; another company's payment account and a switched-off account were accepted.
4. **Salary payout:** salary for a month that has not started was accepted; future payout date and broken date (broken became today) accepted; deduction amounts not rounded (net like 9969.421 was saved); a deduction of 0.004 accepted; a broken deduction line crashed; the salary base was taken from the screen instead of the employee's record; another company's / switched-off account accepted; a missing method was not refused.
5. **Employee record:** salary not rounded; blank salary saved as 0; a broken joining date silently became today; another company's / switched-off account accepted as the default payout method; refusals named no field, so the dialog could not show what was wrong.
6. **Restore from backup** accepted any employee, advance and salary rows with no checks (an employee that does not exist, an unknown account, bad amounts, a net that does not add up).
7. **Dialogs** (employee, salary tab, advance tab) did not show refusals; the date pickers allowed future days and months.

## What changed
- `js/store.js`: `saveEmployee`, `recordSalaryAdvance`, `recordSalaryPayout` rewritten with field-by-field checks (same style as Review 9); new helper `payMethodProblem` (unknown / other company's / switched-off account); `tenantData` gives payroll data to the owner only; `parseBackup` checks employees, advances and payouts.
- `js/i18n.js`: new message `err_month_future` (English + Bangla).
- `js/app.js`, `index.html`: errors shown in the employee dialog and the salary and advance tabs; no future day or month in the pickers; errors cleared when you switch employee or tab.
- `sw.js`: v83 → v84. (The prompt said v76; the file was already at v83.)

## What was tested
- Node: all 12 test files pass (`employees-core` 70, accounts 79, customers 41, orders 9 + 22, payments 27, products 35, purchases 67, settlement 13 + 10, stock 29, suppliers 46).
- Guard tests added for things that already worked: duplicate salary month refused, advance deduction above the outstanding refused, closed month refused for advance / salary month / payout date, other company's employee cannot be read, edited, paid, no passwords in the Team list, salary and advances appear as their own ledger lines, good backup restores fully.
- Browser (headless Chromium, `file://`, English and Bangla): Employees page opens; employee saved; advance saved; a future salary month shows the new message in both languages; operator loads 0 employees / 0 payouts; Team page shows the 4 people in both languages. No console errors.

## What was NOT tested
- Layout was not inspected closely (only screenshots of the dialog were looked at once); Select2 / date picker behaviour was only exercised lightly.
- A salesman or delivery man opening the app in a browser (checked in Node only).
- Real phones / small screens.

## Left unchanged (and why)
- Salary can still be paid for a month before the employee's joining date, and a payout date can be earlier than its month (no agreed rule).
- Salary payout for an inactive employee is still allowed (a final pay is legitimate).
- A deduction line with amount 0 is now refused (it did nothing and hid a typing mistake).
- Utility bills, fixed assets and the opening balance share `employee.manage` but belong to Review 11 (Accounts); not touched here.
- The Team page is read only (no add / edit / switch off), so there was nothing to change except the data it receives.

## Added after the owner's answer (2026-12-03)
A new advance for a switched-off employee is refused (`err_emp_inactive`, English + Bangla); his final salary can still be paid. Tests 4i-4k. Cache v85.
