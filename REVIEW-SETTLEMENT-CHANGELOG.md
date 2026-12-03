# Review 2: Delivery Settlement (bug fixes)

1. **Editing a settlement after a Return / Damage corrupted stock.** If an order from a settlement later had a Return / Damage recorded (the "Return / Damage" action on a delivered order), the owner could still edit the settlement. The undo then removed the returned units from stock, never put them back, and left the old refund / adjustment record on the order. Example from the test: 3 returned units vanished from stock. Such a settlement is now refused with "one of its orders was changed after it was saved" and nothing changes.
2. **A settlement could be dated in the future** (and its payments with it). It is now refused, and the date picker greys out future days.
3. **A settlement could be saved into a closed accounting month.** Creating one now checks the month first and gives the normal "month is closed" message (only editing checked this before).
4. **Screen and store disagreed on the net bill** by up to a paisa on partial deliveries: the store caps the bill at the order total, the settlement screen did not. Both use the same cap now.
5. `settleDelivery` no longer crashes if called with no input.

Tested: save, edit (stock, shop due, payments replaced), old-sale return / wastage rows, edit refused when returned stock was already used (nothing changes), empty settlement, delivered order settled twice, operator cannot edit, ledger balanced with no shop-due gaps after save and after edit.

Service-worker cache bumped.
