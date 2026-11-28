# Phase 3 — Salesman workflow and mobile order entry

- Salesman dashboard adds today's accepted/returned counts, quick order entry, and route visit due alerts.
- Shop directory shows route visit dates; customer CSV import accepts an optional `routeDueDate` column.
- Order entry supports multiple products, effective-date price lookup (`product.priceHistory` entries with `effectiveDate` and `price`), percentage or fixed-Taka VAT/discount, and a live total.
- New orders are saved as pending and linked to the signed-in salesman / selected shop.
- Invoice output is branded with company identity and supports browser printing and native share / clipboard fallback.
- Browser demo only: persist the same fields server-side and enforce permissions in Laravel before production use.
