# Review 14: Reports hub (2026-12-05)

Covers the Reports page (`reportRows / reportView / reportExportCsv / printReport` in `js/app.js`), its print layout, and the new **Delivery Summary** report.

## What was wrong
1. **Cancelled orders counted as sales** in "Daily Sales & VAT/Discount" and "Sales Representative Performance" (orders, subtotal, VAT, net sales all too high).
2. **Profit & Loss counted orders that were not delivered** (waiting, assigned, cancelled): sales were overstated and cost was guessed for goods not yet sold. It did not match the Income Statement or the product-wise report.
3. **Walk-in customer showed in the Customer Collection report** (it is not a shop).
4. **CSV download was not compact or safe:** it ignored the search box, had no totals row, was not rounded, and the file name had no dates. A shop name starting with `=`, `+`, `-` or `@` would run as a formula when opened in Excel.
5. **A reversed range** (From later than To) silently showed nothing.
6. **Printing was bulky:** big tiles, sticky columns, wide padding, large blank space.

## What changed
- Sales and Sales Representative reports skip cancelled orders. Profit & Loss uses delivered orders only (same rule as the ledger and the Product-wise report). Waiting orders still show in the two sales reports (booked orders).
- Collection report no longer lists the Walk-in customer.
- **CSV:** exactly what the screen shows (search applied), a totals row, money rounded to the paisa and quantities to 3 places, text cells that start with `= + - @` get a leading `'`, file name `dealer-report-<report>-<from>_<to>.csv`.
- **Reversed range** is put the right way round (screen label, rows, CSV, store calls).
- **Compact print / PDF:** small type, tight rows, no sticky columns, header repeated on every page, one-line summary tiles, report title and period printed, controls hidden.
- **New report: Delivery Summary (by day and delivery man)** in the People group (owner and operator). One row per delivery day and delivery man: orders sent, delivered, still out, sent value, delivered value, good return, wastage, collected, unpaid, with a totals row, search, CSV, print, English and Bangla. Cancelled and waiting orders are not "sent". Day = settlement date once settled, otherwise the delivery day. Store method `deliverySummary({from,to,deliveryManId})` (owner / operator only, company-scoped, broken date refused).
- `sw.js` CACHE v96 to v97.

## Tested
- Node `reports-core.test.js` (15 checks): delivery summary figures, rounding, cancelled / waiting excluded, ranges, filter, permissions (owner, operator yes; salesman, delivery man no), another company's deliveries never show.
- Headless Chromium `reports-browser.test.js` (18 checks): on your original code 13 of them fail; with the changes all pass. Covers the sales / profit / collection fixes, reversed range, CSV content and file name, delivery summary rows, Bangla columns, totals row, no console errors.
- All other test files still pass.
- Looked at the screen, print view and Bangla view in a headless browser: no console errors.

## Not tested
- A real printer or "Save as PDF" in each browser (only print-mode emulation was looked at).
- Opening the CSV in Excel / Google Sheets.
- Phone layout of the 11-column delivery summary (it scrolls sideways on narrow screens).
- The other reports' figures were read, not re-derived one by one: Daily Stock, Supplier Ledger, Delivery Man Reconciliation, Wastage, Product-wise / Batch-wise profit, Cash Book, aging reports.

## Left unchanged (and why)
- The two sales reports still count waiting (not yet delivered) orders as booked sales. Owner to decide (see progress file).
- Operators can still open Profit & Loss and the profit reports (existing design).
- Report calculations stay in `app.js` (moving them to the store would be a rewrite); only the new report lives in the store.
