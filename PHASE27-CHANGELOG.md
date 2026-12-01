# Phase 27 — Phone fix, stock states, opening stock sheet, grouped menu

1. **Phone dashboard cut-off fixed.** `.dx` / `.dx-stack` grids now use `minmax(0,1fr)` so long product names cannot widen the page. Same fix for the Stock page filter row.
2. **Out of stock vs Low stock are separate.** Dashboard shows two cards and two lists (5 each + "N more"). Products table, product status filter, stock bar and order picker use one rule: `stockState(p)` = out (0) / low (<= reorder level) / ok.
3. **Opening stock sheet.** Stock page has one banner + one button. Sheet lists products that never had stock: quantity + cost per item, one date, one Save (all-or-nothing). New `Store.addInitialStockBulk`. The one-product dialog was removed.
4. **Grouped menu.** Sell / Stock / Money / Employees / Accounts / Reports & import, collapsible on desktop (remembered in `dealerApp.navClosed`), grouped "More" sheet on phones. Menus of 8 items or fewer stay flat.

New file `css/ux-fixes.css` (plain CSS, no Tailwind rebuild). `sw.js` cache bumped to v56.

5. **Desktop dashboard shape.** Stock alerts moved under Orders by status (right column, 4 items); the chart fills the left side to match; KPI cards are less tall.
