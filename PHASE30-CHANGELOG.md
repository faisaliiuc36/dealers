# Phase 30: permanent ledger (append-only journal)

The journal used to be a view of the records: it was rebuilt, overwritten and wiped on a posting-rule upgrade, entries did not say who made them, and backups left it out. It is now a permanent ledger.

1. **Append-only.** Stored entries are never edited or deleted. Each entry has a company-wide number `seq`, `postedBy` (user) and `postedAt`.
2. **Corrections by reversal.** When a record changes or is deleted, `sync()` posts a reversing entry (`kind: 'reversal'`, debits and credits swapped, `reverses` = original entry id) and, if the record still exists, a new entry (`rev` + 1). In an open month both carry the original date, so that month's figures are corrected and the full history stays visible.
3. **Closed months are protected.** A change that would alter a closed month is refused: the whole save is cancelled with error `ledger_closed` and nothing is written. (Most closed-month edits were already refused by `account_closed`; this closes the remaining gaps.)
4. **Posting-rule upgrades no longer wipe.** `VERSION` 1 -> 2. Differences between old and new rules are posted as reversing + new entries dated today (`adjustment`), so closed months keep their figures. Existing journals are kept, numbered once in posting order and marked `legacy`.
5. **Backups include the ledger.** Export writes the `journal` table; restore brings it back as it was (validated: valid accounts, balanced entries). A backup made before this phase has no ledger, so one starts at restore. Differences between restored ledger and records are posted as adjustments dated today.
6. **No more "Rebuild journal"** (button, `Store.journalRebuild`, strings removed).
7. **Journal page:** shows #seq, who posted, Reversal / Reversed / Adjustment tags, struck-through memo on reversed entries, and a warning when changes were blocked.

Known limits: a month counts as closed only for its own entries (a late fix dated in an open month earlier than a closed one still moves later cumulative balances). Costs that recalculate in a closed month (for example COGS after a batch cost edit) will now block the save instead of silently restating. `sw.js` cache v70.

Laravel port: `journal_entries` with unique (company_id, seq), `reverses` FK, `posted_by`; grant INSERT and SELECT only.
