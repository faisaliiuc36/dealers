# Feature: Delivery Plan report in Reports (2026-12-05)

Requested by the owner: a daily delivery plan summary - which product, how much - for one delivery man or all. Every report has the same shape: **first a summary table of each product, then one table per delivery man.**

## Where
Reports > People > **Delivery Plan (product-wise)** (owner and operator).

## What it shows
- Uses the Reports period (Daily / Weekly / Monthly / Custom) plus **Today** and **Tomorrow** buttons for this report.
- **Delivery Man** filter: All delivery men, or one man.
- Tiles: Orders, Products, Delivery men.
- Table 1: Summary of all products (product, quantity + unit).
- Then one table per delivery man, headed with his name and order count.
- Counts orders that are **Planned** or **Out for delivery**, by the planned delivery day. Delivered, cancelled and pending (not planned) orders are not counted.
- Search box matches a product or a delivery man. English and Bangla. Print / PDF is compact (filters hidden, tables kept together).
- **CSV**: columns Delivery Man, Product, Unit, Quantity - the summary rows first (labelled "All delivery men (summary)"), then each delivery man's rows.

## Files changed
- `js/app.js`: report definition + People group, `planReport()`, `s2ReportDriver()`, `setReportDay()`, CSV rows, `reportDriver` state. No store change (uses the existing `Store.deliveryPlan`).
- `index.html`: filter bar and the summary / per-man tables in the Reports hub.
- `css/reports-ui.css`: styles for the new tables and print.
- `sw.js`: CACHE v97 to v98.
- New test `review-tests/delivery-plan-report.test.js` (24 checks, headless Chromium).

## Tested
- New test: totals and per-man tables, planned + out counted, delivered / pending not counted, one man filter, Tomorrow, empty day, range and reversed range, search, CSV, Bangla, print view, no console errors.
- All other test files still pass (reports-browser 18, all 17 store tests).

## Not tested
- A real printer / "Save as PDF" in each browser, phone layout, opening the CSV in Excel.

## Notes
- A multi-day range adds the days together (per product); it does not split by day.
- Quantities of different units are never added together (there is no grand total row).
