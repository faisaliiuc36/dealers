# Orders page – simplified layout

Only the Orders / Deliveries screen changed. No data, store or logic changes.

- **One set of counts**: status tabs (All / Pending / Planned / Out for delivery / Delivered / Cancelled). Removed the 4 KPI cards and the status tiles, the "N results" line and the "N orders" on each day heading.
- **Money line**: Sales · Collected · Outstanding · In progress as one quiet line under the tabs.
- **Toolbar**: search + Today/7 days/This month + date range in one row. The status dropdown is gone (tabs do the job). দৈনিক হিসাব moved to the header.
- **Rows**: flat list, shop + area · order no., items, amount with status text (and due), one main button (Assign / Take back / Cash memo) + ⋯ menu (Edit, Cash memo, Share invoice, Challan, Return / Damage, Cancel order).
- **Delivery man view**: unchanged cards (Reconcile & collect / Call / Map / More); only tabs + toolbar are shared.

Files: index.html (Orders section), css/orders-simple.css (new, loaded last), sw.js (cache v95 + new file).
