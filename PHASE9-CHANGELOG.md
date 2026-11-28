# Phase 9 – Customer / Retail Shop Directory

## What's new
- **Customer / Shop Directory** (`#/customers`, existing page upgraded). Owner and Operator can **add, edit, search and view** shops.
  Fields: Shop Name (EN / বাংলা), Proprietor Name, Mobile (`01[3-9]XXXXXXXX`; Bangla digits and `+880` are normalised), Route / Address (EN / বাংলা),
  Assigned Salesman, Opening Due (৳). The table shows Opening Due and Current Due, with summary tiles (shops, shops with due, total due).
  Filters: search (shop, proprietor, mobile, route; Bangla digits work), route, salesman, balance (all / with due / no due).
- **Shop view dialog**: profile, Opening / Billed / Collected / Current due, and a ledger (opening balance → delivered bills → collections, with running balance).
- **Order taking**: the shop picker shows each shop's due, and the order dialog shows the shop's mobile, route, salesman and **current due**, plus
  "due after this order (if unpaid)". Salesmen still see only their own shops.
- **Due tracking / collection**: "Collect due" is available from the directory, the shop dialog and the Due Collection page (now also in the Owner menu).
  The Due Collection page shows the total outstanding, route and salesman per shop, sorts the largest due first, and opens the shop ledger.
- All records live in `DealerAppStore.customers` with `companyId`; every read/write is tenant-scoped.

## Data model (customers)
`id, companyId, shopEn, shopBn, contact (proprietor), phone, area / areaBn (route / address), salesmanId, openingDue, due (current), routeDueDate, createdAt`
- New shop: `due = openingDue`. Editing `openingDue` moves `due` by the same difference (never below 0).
- Delivery reconciliation and due collection keep updating `due` exactly as before.
- Schema version 3. Existing browser data is migrated automatically: each shop's `openingDue` is set to its current `due`; nothing is deleted.
- Company backups now carry `openingDue`, `routeDueDate`, `createdAt`. Version 1 and 2 backups still restore (missing `openingDue` = `due`).
- Bulk CSV / Excel customer import sets `openingDue` from the `due` column.

## Store API
`DealerAppStore.saveCustomer(input)` (permission `customers.manage`: owner, operator) · `DealerAppStore.customerLedger(customerId)`.
Validation: shop name, valid unique mobile per company, active salesman of the same company, opening due ≥ 0.

## Fixes found while testing
- Super Admin **Restore preview** was failing with "forbidden" because two store methods were both named `previewImport`. The backup one is now `previewBackup`; `previewImport(payload)` still dispatches to it.
- Sidebar label for Reports showed the raw key `nav_reports`; added the EN/বাংলা text. Added `nav_dues` the same way.

## Notes
- Salesmen can view their shops and take orders but cannot add or edit shops (Owner / Operator manage the directory).
- Service-worker cache bumped to `dealer-app-v10`. CSS was rebuilt (`build/`).
- Laravel porting: `customers` table gets `opening_due`, `due_balance` (or compute from ledger), unique `(company_id, phone)`.
