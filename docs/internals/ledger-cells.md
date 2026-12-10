# Ledger cells: balances without reading every row

A balance is a sum over every money row an account ever had. The phone sums in SQLite and is fast. The web has no local copy, so a page that shows one balance had to pull the whole ledger first. `ledgerCells` is the server's sum, kept so a page can read balances from a document a month.

## What a cell is

`ledgerCellsOf` (`packages/money/src/ledger-cells.ts`) folds live rows into cells keyed by place, UTC day, currency and direction. An outside payment is placed by its order, not an account, because the order can change accounts later. The reader resolves it.

The table is not synced: the rows stay the truth and the cells can be dropped and rebuilt at any time.

## The rule that keeps them right

A day's cells are recomputed from that day's live rows. They are never adjusted by the difference a write made. So the upkeep after a write and a full rebuild run the same function over the same rows, in `seq` order, and write the same floats.

Every server-side write to `transactions`, `transfers`, `outsidePayments` or `outsideMoves` must call `scheduleCellRefresh` with the row's date, and with its old date when it moved. A writer that skips it leaves a wrong balance on the web that nothing will correct.

The refresh runs in a scheduled mutation after the write, not inside it. The cells are a cache, and no read limit or bug of theirs may fail a push. For a moment after a write the cells lag the rows.

## State

- A `version` other than `LEDGER_CELLS_VERSION` means older code built the cells. Bump it when a cell changes shape or meaning.
- `building: true` also covers a month that outgrew a document. A reader must use the rows. A refresh that hits the cap moves `run` on, so a rebuild still walking cannot finish and vouch for the month it could not store.
- Writes that land during a rebuild refresh their own days, and the walk overwrites those months from the rows when it reaches them. A step whose `run` is no longer current stops, so starting over a stuck rebuild is safe.

## Reading them: the opening

`sync.pullRecent({ since, tables })` gives a page the rows it draws and one figure for everything older (`opening`). It floors `since` to a UTC day and returns:

- `rows` include every live repeating transaction whatever its date, because upcoming charges are worked out from the schedule.
- `through` is the last seq at the same snapshot. The browser's first pull hands it back with `since` and the tables, so `pullSinceV2` skips the rows this answer already sent.
- `null` when the cells are absent, stale or building. The caller then pulls the whole ledger and calls `ledgerCells.build`.

The fold has one rule. A cell in the account's own currency, or any cell of a USD account, is read as stored, so those collapse to one row per currency and direction. A foreign cell in a non-USD account is converted at its day's rate and rounded, so it keeps its day and leg: merging two of them changes the cents.

Two limits a reader must accept:

- The own-currency balance of a non-USD account with foreign entries can read a few cents off where the owner's day is not the UTC day. The full ledger groups those by local day and the cells by UTC day. Every main-currency figure matches exactly (`packages/money/src/ledger-cells.test.ts`).
- The opening is as fresh as the cells, which trail a write by one scheduled mutation.

## Why not the Convex aggregate component

`@convex-dev/aggregate` keeps one sum per aggregate under one key per document. A cell needs four sums (amount, USD amount, unconverted amount, count), a transfer is two places, and the day's rate needs a sum per day, which is one range call per day. A user's ledger is small enough that forty month documents read faster than that tree, and the component needs its own backfill either way.
