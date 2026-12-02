# Dealer Distribution & Sales Management — Phase 2

## Run
- **Quick look:** double-click `index.html`. No internet needed: Alpine, jQuery, Select2, Flatpickr, the fonts and the compiled CSS are all bundled.
- **With PWA features:** serve over http://localhost or https, e.g. `php -S localhost:8000` inside this folder.
  Service worker and install prompt do not work from `file://`.
- **On a phone:** use an https URL. A plain `http://192.168.x.x` address will not register the service worker.
- After changing files on a live deployment, bump `CACHE` in `sw.js`.
- **Real deployment:** set `window.DEALER_CONFIG = { demo: false }` in `index.html` to hide demo-only controls (currently the top-bar Switch role). Quick login and Reset demo data on the login screen are not behind this flag yet.

## Demo logins
Password for all seeded accounts: `123456` (or use Quick login).

| Role | Alam Enterprise |
|---|---|
| Owner | 01800000001 |
| Operator | 01800000002 |
| Sales rep | 01800000003 |
| Delivery man | 01800000004 |

Super Admin: 01700000000

## Files
| File | Contents |
|---|---|
| `index.html` | All views (Alpine templates) |
| `css/app.css` | Compiled Tailwind + design system, Select2 and Flatpickr themes (generated, do not edit) |
| `build/` | `input.css` (design system source), `tailwind.config.js`, `package.json` |
| `vendor/` | jQuery 3.7.1, Select2 4.1.0-rc.0, Flatpickr 4.6.13 (+ Bangla locale), Alpine 3.14.9 |
| `fonts/` | Plus Jakarta Sans (English) and Hind Siliguri (Bangla), self-hosted |
| `js/journal.js` | `DealerJournal`: permanent double-entry ledger (chart of accounts, posting rules, append-only sync with reversals, trial balance, report reconciliation) |
| `js/store.js` | `DealerAppStore`: seed, auth, permissions, tenant scoping, supplier/purchase/import operations, backup/restore |
| `js/i18n.js` | EN/BN dictionary, Taka, number and date formatting |
| `js/app.js` | Alpine component (UI state and actions), XLSX/CSV import preview |
| `js/pwa.js` | Data-URI manifest, generated icons, service worker registration, install state |
| `sw.js` | Service worker (must be a real file) |

## Dialogs, Select2 and date pickers
- **Every dialog** uses one layer: `<div class="overlay"><form class="sheet ...">`. The overlay is a fixed, blurred, dimmed
  backdrop (z-index 1000) and the page behind it cannot scroll. Header = `.modal-head`, buttons = `.modal-foot`, fields = `.field`.
  Put new dialogs next to the others near the end of `index.html` (never inside `<main>`).
- **Never use a plain `<select>`.** Every dropdown is Select2 and always searchable through one Alpine directive:
  `<select x-select2="s2Pay(form)"></select>`. For any form field use the generic helper
  `x-select2="s2Field(obj,'key',[{id,text}],{label,placeholder,onSet})"`. Pass `search:false` only for tiny toggles such as % / ৳.
- **Never use `type="date"` / `type="month"`.** Dates use Flatpickr through `x-datepicker`:
  `x-datepicker="dpField(form,'date')"` (single date), `x-datepicker="dpMonth(form,'month')"` (month grid, value `YYYY-MM`),
  `x-datepicker="dpConfig()"` (date range filter). Pickers follow the EN/বাংলা switch (month names and digits).
- Escape closes an open list or calendar first, and only then the dialog. Clicking the backdrop closes simple dialogs
  (not long forms) and never while a list or calendar is open.

## Rebuilding the CSS
Only needed after you change classes in `index.html` / `js/app.js` or edit `build/input.css`:
```
cd build
npm install
npm run build        # writes ../css/app.css   (npm run watch while developing)
```

## Phase 2: suppliers, purchases and imports

- Supplier directory is company-scoped. Supplier records support EN/BN names, contact details and opening due.
- Purchase entry selects one supplier and one product per transaction. Saving a purchase immediately increases that product's stock.
- A purchase can be fully paid, partially paid or left due. Payments support Cash, bKash, Nagad, Rocket, Bank Cheque and Bank Transfer.
- Cheque payments require cheque number and cheque date. Later supplier payments are allocated to the oldest outstanding purchases.
- Supplier ledger shows opening balance, purchases, payments and running balance.
- Bulk import supports Products/Inventory, Customer Shops and Suppliers. Both `.csv` and `.xlsx` (first worksheet) are accepted. Each import shows a row preview and validation errors before saving valid rows.
- Downloadable CSV and Excel sample templates are in `templates/`. Keep customer phone numbers as text in Excel so the leading zero is preserved.
- Customer import validates Bangladeshi mobile numbers using `01[3-9]XXXXXXXX` after normalising Bangla digits and `+880`.
- Existing version-1 browser data is migrated to schema version 2 without deleting existing company records.

## Rules
- Phone: `01[3-9]` + 8 digits. Bangla digits, spaces, dashes and `+880` are normalised.
- One active owner per company. Replacing the owner deactivates the previous one.
- Suspending a company blocks its users' logins; no data is deleted.
- Backups contain no passwords. On restore, users already in the browser keep theirs; others get `123456`.
- Restore adds a company, or replaces the one with the same ID. It rejects other tenants' records,
  Super Admin users, ID/phone/code conflicts and broken references. Max file size 4 MB.
- Default print language and enabled payment methods remain company settings. Customer sales-payment and document-print workflows are unchanged.
- Existing sales/order workflows remain unchanged in this phase.
- Seed order dates are relative to the day the data is first created.

## Not production security
All data and checks live in the browser. Anyone with DevTools can read or change them, and demo passwords
are stored in plain text. Use only demo data. Remove `quickLogin` / `demoAccounts` for production.
`localStorage` holds only about 5 MB and can be cleared by the user, so export backups regularly.

## Laravel + Livewire porting map
| Prototype | Laravel |
|---|---|
| `BLADE:` / `LIVEWIRE:` comments in `index.html` | Layouts, partials and Livewire components |
| `x-for` / `x-if` / `x-text` | `@foreach` / `@if` / `{{ }}` |
| `x-model` | `wire:model` |
| `t('key')` | `__('app.key')` with `lang/en`, `lang/bn` |
| Flat tables with `companyId` | Migrations with `company_id` + global scope |
| `PERMISSIONS`, `authorize()` | Gates / Policies |
| `cleanCompany()` | Form Request or Livewire rules |
| `build/input.css` + `tailwind.config.js` | `resources/css/app.css` + `tailwind.config.js` (Vite) |
| `x-select2` / `x-datepicker` | Select2 / Flatpickr initialised from a Blade/Livewire `wire:ignore` wrapper |
| Export / import | Controller or job inside a DB transaction |

This is a close structural map, not a copy-paste conversion: client-side logic moves to PHP.


## Phase 3: salesman and order entry

- Salesmen see today's order value, accepted/returned counts, shops, and route visits due on or before today.
- Set a shop's `routeDueDate` (`YYYY-MM-DD`) in customer data or include it as an optional column in customer CSV imports.
- Mobile order entry loads the latest product price effective on the order date from `priceHistory` (`[{ effectiveDate: 'YYYY-MM-DD', price: 123 }]`); it falls back to the product's current `price`.
- VAT defaults to 5% and discount to 0%; either can be changed to a fixed Taka amount. The invoice is printable and shareable from the order list.
- New orders enter `pending`; stock is not decremented at order creation.


## Phase 4: dispatch, delivery reconciliation and dues

- Operators/owners assign pending orders to active Delivery Man accounts; assignment moves the order to out-for-delivery.
- Delivery users reconcile each line's accepted quantity, good returns and wastage. Good returns are added back to stock; wastage is recorded but not restocked. Both reduce the customer's bill at the order's unit price.
- Reconciliation records any payment received and updates the customer outstanding due.
- Operator and delivery roles can collect customer dues from the Due Collection page; customer balances are reduced immediately.
- Delivery Challan is printable and includes Ordered, blank Supplied/Accepted/Good Return/Wastage columns, Discount, VAT, Net Bill and Paid.
- Prototype data remains browser-local; enforce all validations and stock/ledger updates transactionally in Laravel before production.


## Phase 5: Reports hub

- Owner and Operator navigation includes a Reports hub with eight views: Daily Stock; Supplier Ledger & Payable; Salesman Performance; Delivery Man Reconciliation; Customer Collection & Due; Daily Sales & VAT/Discount; Wastage & Damage; Profit & Loss.
- Date presets: Daily, Weekly (last 7 days), Monthly (current month), and Custom Date range.
- Uses the app's EN/BN language switch. Export the active report to CSV or print it using the browser print dialog.
- Profit & Loss follows `Net Sales ex-VAT − COGS − Wastage Loss`. COGS and wastage loss use product `cost` / `purchasePrice`, falling back to the latest recorded purchase unit cost; if no cost history exists, the value is zero.
- Reset Demo Data is available on the login screen and in the Reports hub. It replaces browser demo data with the original seed and logs the user out.
- Print styles isolate the report, use landscape paper, and hide application controls.


## Phase 6 - Employee & Payroll
- Added company-scoped employee profiles (role, designation, joining date, monthly base salary and payment method).
- Added dated salary advances and outstanding advance balances.
- Added monthly salary payout with configurable full/partial advance deduction, itemized custom deductions, net payable calculation, payout method, duplicate-month protection and employee history.
- Added `employees`, `salaryAdvances` and `salaryPayouts` tenant tables to company backup/restore.
- Employee & Payroll navigation and screens are bilingual (English / Bangla).

## Phase 7 — Account Module 1: Utilities & Asset Depreciation

- Added company-scoped `utilityTemplates`, `utilityCosts`, `fixedAssets`, `depreciationEntries`, and `accountClosures` tables to `DealerAppStore`.
- Recurring utility templates generate one editable monthly cost row per active month. One-off and variable costs can also be entered with date, amount, payment method, and note.
- Fixed assets support purchase cost/date and monthly depreciation as a fixed ৳ amount or a percentage of purchase cost. Monthly depreciation rows are generated on demand and can be edited or supplemented manually.
- The owner can review monthly totals and close the active month. Closed-month utility/depreciation entries are locked against further edits.
- All records and operations are scoped to the signed-in `companyId`; backup/restore includes the new tables.
- Service-worker cache bumped to `dealer-app-v7`.


## Phase 9: Customer / Retail Shop Directory

- Shop directory with add, edit, search, view and ledger; EN/BN names, `01XXXXXXXXX` mobile, route/address, assigned salesman, opening and current due in ৳.
- Order dialog shows the selected shop's current due; Due Collection and directory share one collection dialog. See `PHASE9-CHANGELOG.md`.
- Schema version 3 (auto-migrates existing browser data); service-worker cache `dealer-app-v10`.

## Phase 12: products, batches and batch-wise profit
Owner adds products with opening stock and sets selling prices; stock is tracked in batches (FIFO) and costing/profit are calculated per batch. See `PHASE12-CHANGELOG.md`.

## Phase 14: Delivery Settlement
The `approved` order status was removed. Owner and operator get a **Delivery Settlement** menu: choose delivery man + date, enter delivered / return / wastage and payment (amount + method) per order, add old-sale return / wastage for any shop and product, check the day's totals and dues, then save. The summary is stored against the delivery man. Sold = delivered - return - wastage. See `PHASE14-CHANGELOG.md`.

## Phase 15: Edit saved settlements (owner only)
The owner can edit a saved delivery settlement; the operator can create but not edit. An edit first undoes the old settlement completely (order status and lines, returned stock, shop dues, payments, old-sale return batches), then applies the new numbers, all in one transaction. Refused safely if later activity makes the undo unsafe. See `PHASE15-CHANGELOG.md`.
