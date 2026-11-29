# Phase 15: Saved settlements can be edited (owner only)

## Who can do what
- **Owner**: can edit any saved settlement (Edit button on the settlement list and in the settlement view).
- **Operator**: can still create settlements, but cannot edit them. There is no Edit button, and the data layer refuses the call too (`forbidden`).
- Salesman / delivery man: no access, as before.

## How an edit works (undo first, then apply)
`Store.updateSettlement(id, input)` runs as one transaction. If any step fails, nothing changes.
1. **Undo the old settlement**
   - Each order goes back to *out for delivery* with its original lines (delivered / return / wastage figures and batch splits removed).
   - Stock that came back from returns and undelivered goods is taken out of the same batches again.
   - Shop dues move back by exactly what the settlement added (net bill - paid) and removed (old-sale amounts applied).
   - The settlement's payments are deleted. The order's `paid` is reduced by that amount.
   - Old-sale return batches (`RETURN`) are removed; old-sale wastage had no stock effect.
2. **Apply the new numbers** with the same code used for a new settlement (orders, payments, old-sale return / wastage, shop before / after, totals).
3. The settlement keeps its **number, id, date and delivery man**. It records `editedAt`, `editedBy`, `editCount` and the previous version (`history`, last 20).

## Safety checks (edit is refused, nothing changes)
- `e_settlement_stock`: stock this settlement returned was already used by later orders (batch no longer has that quantity).
- `e_settlement_locked`: one of its orders is no longer delivered / was changed after the settlement was saved, or an old order has no batch data.
- `e_settlement_closed`: the settlement's (or an order's) month has closed accounts.
- Orders unticked while editing go back to *out for delivery* (to be settled later).

## Screen
- Edit opens the settlement page in edit mode: yellow banner, delivery man and date locked, fields filled with the saved numbers, shop "before" balance shown as it was before this settlement. Button reads "Review & update". Cancel edit leaves everything untouched.
- Settlement list shows an "edited" tag; the view and print show edit count and last edit.

## Files
`js/store.js` (shared `applySettlementBody`, `reverseSettlement`, `updateSettlement`; backup fields `editedAt/editedBy/editCount/history`), `js/app.js`, `js/i18n.js`, `index.html`, `css/settlement.css`. Service worker cache v35. No Tailwind rebuild needed. Old settlements saved before this version can be edited too.
