# Phase 32: input VAT on purchases + VAT return

Before: a purchase posted its full invoice amount to Inventory and Payable. Reclaimable supplier VAT therefore sat inside stock (and later COGS), and "VAT payable" was output VAT only. There was no VAT return.

1. **Purchases carry input VAT.** New field "Input VAT (reclaimable)" on the purchase / receive-PO form; `purchase.vat`. Unit costs are entered WITHOUT reclaimable VAT; invoice total = goods + VAT; the supplier is owed the whole invoice. VAT you cannot reclaim goes into the unit cost and the VAT field stays 0. Validation: 0 <= VAT <= goods value. Included in backups (`FIELDS.purchases`, restore validation).
2. **Posting.** Purchase = Dr Inventory (goods) + Dr Input VAT 1250 (new account `VATIN`) / Cr Supplier payable (invoice total). Batches are costed ex-VAT, so inventory and COGS are no longer overstated. Existing purchases have no VAT and post exactly as before (no reversals).
3. **Net VAT on the Balance Sheet.** VAT payable = output VAT less input VAT (positive = liability). If input exceeds output the difference is a new asset line "VAT recoverable". The statement still balances to 0.00. VAT payments to the government continue to reduce the output side, so a payment of the net due brings the position to nil.
4. **VAT return** (Accounts > VAT return). Per month, from the ledger: taxable sales and output VAT, purchases and input VAT, net VAT, balance brought forward, paid, balance at month end (payable / refundable), with the sales and purchase invoices behind each side (reversals show as negatives). "Pay VAT" opens the payment form pre-filled with the amount due.
5. `recordFigures()` (the control calculation) now also nets input VAT, so the Check tab still compares like with like.

Limits: a return of goods to a supplier (stock adjustment "return") still reduces payable and stock by the amount entered, with no VAT credit note; enter the VAT part separately if needed. VAT is per purchase invoice, not per line.
