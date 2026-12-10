# Web rules

Rules file new entries by merchant, description or amount. They live on the web for now: the engine is
`apps/app/src/lib/rules.ts` and the rows it writes come from `apps/app/src/lib/rule-writes.ts`.

## Where the rule book is kept

The whole book (rules in order, dismissed suggestions, settled conflicts) is one synced `appMeta` row, key `rules`. No table and no migration.

- **Native does not read it.** The key is not in the [app meta registry](./app-meta.md), so the row passes through a phone untouched. Native applies no rules until the key is registered there with the same schema.
- **The last writer wins the whole book.** Two tabs editing different rules at once keep one edit. Split
  the row per rule before rules get edited from two places at a time.
- **Text the schema rejects reads as no rules**, and the next save replaces it. A schema change must keep
  reading the stored text.

## What a rule can and cannot know

- An entry carries no record of who chose its category. "Skip entries that already have a category" is
  the closest honest switch to "entries I set by hand", and a suggestion counts every filed entry of a
  merchant. Telling the two apart needs a source field on the transaction.

## Tags

- `ledger.tags` and `ledger.transactionTags` read the personal ledger on every plan, like the rest of
  the ledger sync; profiles stay Pro. The web preloads both, so they must be deployed before a web
  build that asks for them.
- One link row per entry and tag. Native holds a unique index on live pairs (`transactionTags_pair_idx`), so tagging a pair that was untagged before must revive its row with a later `restoredAt`, as `tags-core.ts` does. One row per pair is what keeps a pull from ever colliding with the index.
