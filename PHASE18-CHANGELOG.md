# Phase 18 – product unit is typeable

- **Unit field (Add / Edit product)** is now a Select2 "tags" field: pick a unit, or type a new one and choose "+ Add “…”".
- A new unit is saved with the product (in the products table, so it is also in backups). Next time it appears in the list for the whole company.
  The list = built-in units + every unit already used by one of the company's products.
- Typing a unit that already exists (any letter case, or its Bangla name) selects the existing one; no duplicates. The store also reuses the saved spelling.
- Custom units show as typed on stock / product / order screens (`unitLabel()`); built-in units stay translated.
- Files: `js/app.js` (select2 `tags` option, `unitList`, `unitLabel`), `js/store.js` (`saveProduct`), `index.html`. `sw.js` cache v54.
