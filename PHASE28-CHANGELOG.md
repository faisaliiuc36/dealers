# Phase 28 — Empty states, "Needs attention", tappable cards

1. **Empty states say what to do next.** Orders, Shops, Products, Stock, Payments, Suppliers and Purchases show a short title, one line of help and a button when there is no data yet ("No orders yet" → *Create your first order*). When data exists but filters hide it, the page says "Nothing matches these filters" with a *Clear filters* button instead. The dashboard of a new dealer shows the one next step (first product → first shop → first order) in place of the empty chart, and hides the ৳0 total, the empty status bar and the "all products well stocked" line until there is something to show.
2. **Needs attention strip** (owner and operator dashboards). Each item appears only when it has something to do, and one tap opens the page with the right filter already set:
   - Overdue customer dues (unpaid for more than 30 days, same ageing as the report) — owner, opens Due Collection
   - Purchase orders waiting to be received — opens Purchases on the Orders tab
   - Out-of-stock products — opens Stock filtered to "Out of stock"
   - Supplier payables — owner, opens Suppliers
   When nothing is pending it says so.
3. **Whole KPI card is tappable.** The "View details" text is gone; the card is a button (keyboard: Enter / Space) and the corner arrow is just a hint. Super Admin cards behave the same.

New code: `attentionItems()`, `nextStep()`, `goWith(page, filters)`, `emptyAdd(kind)` in `js/app.js`; `route()` applies the filters from `goWith` after it clears the old ones. New strings `att_*` and `es_*` (EN/BN) in `js/i18n.js`. Styles at the end of `css/ux-fixes.css` (plain CSS, no Tailwind rebuild). `sw.js` cache bumped to v57.
