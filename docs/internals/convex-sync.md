# Convex sync for user data

## 1. Auth

Sync mutations use the validated `authComponent.getAuthUser(ctx)` and derive `userId` from it, never from a client argument. Every sync query and mutation starts by resolving it and rejects with `ConvexError("Not authenticated")` when it is null.

Sign-in is optional. The app is local-first and must keep working signed out, so it lives behind a Settings row and never as a wall in front of the Log.

### What happens to an existing local ledger at first sign-in

Three cases, decided by inspecting the local store at sign-in:

1. **Local ledger is untouched** — zero rows in `transactions` and no category edits
   beyond the seed set. → **Replace.** Wipe the replicated local tables and pull the account's
   ledger from seq 0. This is the normal second-device case, and wiping is what avoids
   the duplicate-seed-category problem in §5.
2. **Local ledger has data, server is empty** — the common first-ever sign-in after
   using the app offline. → **Adopt.** Push everything local, unmodified, as the
   account's initial ledger. No prompt.
3. **Both non-empty** — reinstall onto a used account, or a device that was used offline
   signing into an account that already has data. → **Ask, once.** "Keep this iPhone's
   ledger / Keep the account's ledger / Keep both". Silently merging double-counts money;
   silently wiping destroys it. This is the only case that warrants a prompt, and it is
   rare enough to afford one.

"Keep both" is a straight union — every row from both sides survives, and the duplicate
categories are the user's to clean up. Do not attempt automatic de-duplication by name.

## 2. Schema

The list of record is `SYNCED_TABLES` in `packages/backend/confect/lib/syncTables.ts`. `syncState` is a control table and `exchangeRates` stays server-owned and unreplicated.

One backend-only table sits outside the stream: `convertedPayments` (`userId`, `localId`,
`transferId`) records each ledger row a confirmed card payment tombstoned and the transfer it
became. It holds ids and no bank data, so disconnecting a bank leaves it and only account
deletion removes it. `push` reads it to refuse every payload for a converted original,
re-emitting the stored tombstone with a fresh `seq` so a stale backup's device pulls it again.
A transfer's fee also carries a `transferId` but has no row here, so a backup restore still
lifts it.

Nothing but `by_user_and_seq` (the pull cursor) and `by_user_and_localId` (the push upsert lookup) is indexed for sync, because every read the app performs runs against the local SQLite replica. The one exception is a server feature that must find a row by a local reference (card payments read splits, tags, attachments, photos and installment plans by `transactionId`, and child fees by `feeForId`); those indexes serve that feature only.

### Where the local schema's assumptions translate, and where they don't

| Local assumption | Translates? | Note |
|---|---|---|
| "integer cents" | no, the premise is wrong | `amount` is `real()`: float dollars, not integer cents. SQLite `REAL` and JS `number` are both IEEE-754 float64, so it round-trips bit-for-bit; sync neither introduces nor repairs the rounding that already exists locally. Do not "fix" it inside the sync layer. |
| Recurrence materialization (`recurrence-backfill.ts`) | yes | It is a *local* computation. Child ids must be deterministic so two devices sweeping the same parent write the same row instead of duplicate charges. |
| `amountUsd` / `exchangeRate` / `exchangeRateType` | yes, verbatim | Frozen at write. Never recompute them server-side; `keptCanonical` (`transactions-core.ts`) documents why re-freezing is unsafe. |
| `budgets.categoryId`, one live budget per category (`budgets_categoryId_unique`, partial on `deletedAt IS NULL`) | no Convex equivalent | Convex has no unique constraint and the schema deliberately does not fake one. Reconciled client-side, see §4. The index is partial because a pulled tombstone that still carried its `categoryId` once collided with the live budget and wedged every later pull. |
| `mainBudget` singleton | same | Convention, not a constraint. |
| `transactionTags`, one live link per `(transactionId, tagId)` (`transactionTags_pair_idx`, partial on `deletedAt IS NULL`) | same | Two devices tagging the same entry offline each mint their own link id. Reconciled client-side at the write, see §4. The index is partial because a tombstoned link once held the slot and the second link wedged every later pull. |
| `imageUri` | never, device-local | A `file://` path whose container uuid changes on every app update. Replicating it lost photos: the receiver could not resolve the path, its launch reconciliation nulled the column, and the resulting push tie-broke on `deviceId` back onto the *originating* device. |
| `imageKey` | yes, verbatim | The photo's object key. Not a url: a signed url expires, so every read re-mints from the key. The bytes travel out of band, never in a `push` batch. |
| `unreviewed` | optional, absent reads as `false` | The "to review" flag behind the web sidebar badge. Builds older than the field never send it, and push patches, so their edits keep the server's value. Reviewing bumps `updatedAt`, or the cleared flag would lose last-writer-wins to the stored `true`. |

| `appMeta` key/value | partly | No `updatedAt`/`deletedAt` locally. Only the meta keys whose sync scope is `synced` in the registry (`app-meta-registry.ts`) sync: the currency and how the ledger reads, which belong to the person. `colorScheme` stays local because an OLED phone at night and a tablet in daylight want different answers; `numberEntryType` because a phone typed one-handed and a tablet typed with both do (syncing it let a second device reverse a choice). `biometricLock` and `notification*` describe a permission this handset holds; `sync*` and `ledgerAdoption` are this device's replication identity; `firstLaunch`, `onboardingComplete` and `recurrenceRepaired` record this install's first run. `timeZone` is the one synced key a device writes on its own: the MCP tools need it to date entries. Each device writes it only when its own zone changes, tracked in the device-local `timeZoneMirrored`, so a zone pulled from another device is never written back and two devices in different zones don't trade it on every foreground. |
| `exchangeRates` local replica | never | One-way server to device, wiped and replaced. Not user data. |

## 3. Sync protocol

Local-first, offline-usable, never blocking a write. SQLite stays the source of truth for every read; Convex is a replication target.

### The watermark

One counter per user, `syncState.nextSeq`. The push mutation stamps each row it writes
with `seq = nextSeq + i` and then patches `nextSeq += n` — **one counter write per batch,
not per row**. A three-device household is nowhere near the write contention that makes a
single hot document a problem in Convex.

Rejected alternative: ordering by `updatedAt`. That is a *client* wall clock and cannot
totally order two devices; a phone whose clock jumps backwards would silently lose
writes. Rejected alternative: `_creationTime` — it does not move on patch.

Because one counter spans every replicated table, the pull can merge-sort the streams into one causally-ordered log.

### Push

1. **Outbox.** A local `outbox` table is populated by `AFTER INSERT` / `AFTER UPDATE` SQLite triggers on the replicated user tables, plus an `AFTER DELETE` trigger that drops the row's entry.

   No migration declares these triggers. `ensureOutboxTriggers` builds them from `SYNCED_SPECS` after `migrate` and before the first-launch seed, so a table added there replicates with no trigger migration and a table drizzle-kit rebuilt gets its triggers back. The migrations up to `0044` that declared triggers by hand stay as shipped.

   **A migration queues what it writes.** The triggers are built after the whole pending
   batch commits (`migrate` runs every pending migration in one transaction), so a new table
   has no trigger during its own migration, a rebuilt table has none for the rest of the
   batch, and an install that skipped a build runs two releases' migrations as one batch.
   Never count on a trigger inside a migration: one that inserts, updates or tombstones a
   replicated row enqueues those rows itself, gated on `syncEnabled` as the triggers are and
   skipping rows already queued so a pending edit keeps its `seq`:

   ```sql
   INSERT INTO `outbox` (`tableName`, `localId`, `enqueuedAt`)
   SELECT 'tags', `id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000
   FROM `tags`
   WHERE (SELECT `value` FROM `appMeta` WHERE `key` = 'syncEnabled') = '1'
     AND NOT EXISTS (SELECT 1 FROM `outbox` WHERE `tableName` = 'tags' AND `localId` = `tags`.`id`);
   ```

   Where a trigger does exist it has already queued the row and the `NOT EXISTS` skips it.
   The same holds for a meta key whose sync scope becomes `synced`: the rebuilt trigger sees later
   writes only, so a value already stored is pushed on its next change unless a migration
   queues it.

   Triggers, not repo calls, because writes already happen outside the repos:
   `recurrence-backfill.ts`, `canonicalize-backfill.ts`, and the App Intents drain in `system-sync.ts`. A repo-level outbox would have to
   touch every one of them and would silently miss the next one.

2. **Drain.** Idempotent: a row re-pushed with an unchanged `updatedAt` is a no-op at the server. The batch size is chosen against Convex's per-transaction limits, and the binding one is the 4 096 index ranges a mutation may read: it does one `by_user_and_localId` lookup per row.

3. **Durability.** Do **not** rely on `ConvexReactClient`'s in-flight mutation queue: it is in-memory and does not survive an app restart. The outbox table is the durable queue. This is the whole reason it exists.

### Pull

The applier writes a page in **one local transaction**, then deletes the outbox rows its own writes created (the triggers fire on them, and leaving them would echo the page back as a push), then writes the new cursor. Crash-safe: the cursor only advances after the rows land.

The applier must also run the batch with `PRAGMA foreign_keys = OFF` and restore it after. Apply order within a page does **not** guarantee that a category precedes a transaction referencing it: `seq` is *last-modified* order, so a category edited today has a higher `seq` than a transaction created against it last year. This is cheap: FK enforcement is already opportunistic (`src/db/client.ts`) and the declared cascades are already done by hand (`src/data/deletion-plan.ts`).

### 3.5 Photos — a second channel, not another row in the stream

A JPEG cannot ride the `push`/`pullSince` stream: it would blow the mutation size limit
and stall every other table behind it. So a photo is split.

- **The pointer** is the `imageKey` column on the row that owns the photo (`transactions`,
  `accounts`, `transactionAttachments`), an ordinary replicated column that converges by the
  same last-write-wins rule as everything else. `transactionPhotos` holds a copy migration 0011
  backfilled once; nothing reads or writes it yet, so the device's photo pass skips it
  (`dormantPhotos` in `src/data/sync-tables.ts`) while the server still counts its keys. It is a **key, not a url** —
  the bucket adapter re-signs on every call, so a stored url is a reference that rots. Reads re-mint.
- **The bytes** move device ↔ storage directly over signed POST/PUT/GET urls. Only the three small
  calls that mint and account for those urls go through Convex
  (`packages/backend/confect/photos.ts`); the payload never does.

The key is `transaction-photos/<userId>/<device file name>`. The user id half is written by
the server and never accepted as an argument, so ownership is enforced by re-deriving the
prefix from the session. The name half makes the key **derivable rather than allocated**,
which is the only safe retry when the store has no transaction to roll back: an upload that
dies mid-PUT retries onto the same key and overwrites instead of orphaning bytes.

Ordering is chosen for which half is survivable when the two systems disagree — and they
will, because they cannot be made transactional with each other:

| Situation | Outcome |
| --- | --- |
| Row arrives before its bytes | `imageKey` set, `imageUri` null. The identity tile's existing fallback renders. The next photo pass fetches. |
| Upload interrupted | Nothing recorded, bytes possibly half-written. The retry re-derives the same key. |
| Delete races a device mid-download | The GET 404s, the key **stays** on the row, and the next pass retries. Clearing it would make a transient miss permanent loss. |
| Tombstoned row | The object is **kept**. The undo window restores from a tombstone and a device that has not pulled the delete is still rendering it. |
| Release crashes after the metadata row goes | An object leaks. Deliberate: a leak costs storage, the reverse order costs a photo. |


Photo storage is free and ungated, matching replication. `checkPhotoQuota` refuses before an upload url is minted, summing one `photoSizes` row per object because a bucket takes no prefix. Refusing at url-mint time is the only refusal a client cannot route around. `docs/internals/storage.md` collects the storage traps.

### 3.6 Profiles: one ledger per profile

Personal is the ledger every install has. A Pro user can add profiles (Work, Family), and each
is a whole ledger of its own: its own SQLite file (`outlayr-<profileId>.db`) and its own owner on the server.

- **Server owner.** Sync functions take an optional `profileId` and store
  rows under `${userId}:${profileId}` (`syncOwner`). The user half comes
  from the session and the profile half must be a UUID, so a profile id only namespaces rows the
  caller already owns, and every existing `userId` index scopes a profile with no new index.
  Account deletion walks the `userId:` key range for rows and counters.
- **Sharing.** A member joins through a `profileInvites` code, and `resolveLedger`
  (`confect/lib/profileLedger.ts`) hands them the owner's key off their `profileMembers` row, so
  the owner's rows never move. With no membership row the profile is the caller's own, because
  its registry row can reach the server after its ledger does. A member who leaves keeps the row
  with `leftAt` set, so their device is refused (`NOT_PROFILE_MEMBER`) instead of syncing into an
  empty ledger under the same id; deleting the owner's account leaves the rows as anonymous
  markers for the same reason. Devices pick profile ids, so the first account to share an id
  keeps it. Pro and account deletion follow the owner. Another person's photo is readable only
  where a shared ledger names it and its uploader belongs to that profile (`sharedPhotoKeys`).
  Keys are client-written, so a push drops another person's key unless that ledger already names
  it (`withoutForeignPhoto` in `confect/sync.impl.ts`); membership covers keys stored before that,
  such as a restored archive's.
- **The registry** is the synced `profiles` table, and only Personal's file holds rows. Another
  profile reads it over a second connection (`src/data/profile-registry.ts`); edits made there
  queue in Personal's outbox and push on the next launch into Personal.
- **Switching** writes the active id to a file the database open reads synchronously, then
  reloads the app: every atom, live query and sync loop holds the old ledger. A new profile's
  ledger is seeded before its registry row exists, carrying the person's preferences and
  finished onboarding but none of Personal's sync bookkeeping (`CARRIED_META_KEYS`).
- **Photos** share one device directory across ledgers, and the orphan sweep reads only the
  active ledger, so it purges nothing once a device has a second profile.
- **Not scoped yet:** server features that read the ledger (MCP, recap) still read Personal
  only, and an enrichment answer that lands while another profile is open is acked unapplied. A
  deleted profile's server rows stay until the account is deleted.

## 4. Conflict resolution

Three rules, in order.

### R1 — A tombstone wins unless the row was restored after it

Every replicated row carries `restoredAt` in its envelope: when it was last lifted from a
tombstone, or null. A version's **era** is `restoredAt` for a live row and
`max(deletedAt, restoredAt)` for a tombstone (null reads as 0). Compare eras first and
the later one wins outright; at the same era a tombstone beats a live row; only then
does R2 run. The rule is `incomingWins` (backend) and `incomingWinsLocally` (native), and both test
files run the same cases.

- Device A deletes at t=10; device B, offline, edits at t=12. B's row has era 0 against
  the tombstone's 10, so the row stays deleted. `updatedAt` never enters into it.
- A restore from Recently Deleted stamps `restoredAt` past the era of the tombstone it
  lifts (`restoreStamp`: now, or the tombstone's era + 1 when this clock is behind), so a
  restore always beats the delete it undoes, on the server and on every device.
- A delete made after a restore wins: its tombstone keeps the row's `restoredAt`, so its
  era is never earlier than that restore, whatever the deleting device's clock says.
- A delete that never saw the restore (made offline on a live copy) is judged by wall
  clock: it wins only if its `deletedAt` is later than the `restoredAt`. A tie goes to
  the tombstone.
- An edit that raced the original delete loses to the restore too (era 0 against the
  restore's), so the restored entry is the one that was deleted, not an edit the
  delete had already beaten.

The era is a total order, which is why tombstones compare on it as well: two tombstones
of the same row are ordered by `max(deletedAt, restoredAt)` before `updatedAt`. That
differs from comparing `updatedAt` alone only for two different deletes of one row, and
it is what keeps the outcome independent of push order.

*Defence.* A deleted expense reappearing on a phone weeks later reads as a
data-integrity bug and silently changes every total that row is in, so nothing but an
explicit restore may beat a tombstone. Before Recently Deleted shipped the rule was
simply "a tombstone is absorbing"; once the app could restore, that rule left a restored
entry live on the one device that restored it and deleted everywhere else.

**What writes `restoredAt`.** `transactionsRepo.restore`: the entry, the card fees
lifted with it, its split loans, and its installment plans, installments and outside
payments (`restorePlansForTransaction`), all with the entry's stamp. Also the two
places a retired tag link is revived by re-adding its tag (`tagsRepo.setTags`,
`merchant-siblings-core`), which had the same bug. Splits and photos are never
tombstoned with their entry, and a plain transfer still cannot be restored. The local
column exists on those six tables only; the wire and Convex carry it on every table, so
a table that becomes restorable needs the column, the stamp and an entry in
`RESTORABLE`. Keeping the account's ledger over this device's (`discardAccountLedger`)
copies the account's `restoredAt` onto the lifted local row, or the lift would lose on
era.

**Split loans.** A loan's id is derived from `(expenseId, personId)`, so two devices
splitting the same expense offline write one row, and re-adding a removed person revives
its tombstone instead of minting a second loan. A pull also tombstones every live loan
whose `splitForId` points at a locally tombstoned entry, stamped with that entry's
`deletedAt`, so the entry's undo lifts the pair together even when the writer that deleted
the expense never knew its loans. The entry is the authority on its date, so a pull that
changes an entry moves each live loan beside its own without changing what the friend owes.
The move stamps the loan one tick past its own `updatedAt`, so it loses to any later edit.

**Builds that predate it.** An old build pushes no `restoredAt` and keeps the absorbing
rule. It rejects a restored row it pulls and moves its cursor past it, so it shows the
entry deleted; its own restores still never land. Migration 0034 sets
`syncRestoresReread` on a device that synced, and the next pull folds it into the
one-time re-read `syncReread` already drives: one walk from the start of the log over
the tables either asks for, after the main walk. Tables `syncReread` names are read
whole; `transactions` and `transactionTags` apply only rows that carry `restoredAt`. A
full cursor reset is not used because it would hand back the tombstone of every entry
restored before the fix. `replaceLocalFromAccount` clears the flag, having just read
the whole log under the new rule.

**Restores made before the fix.** They are live on the restoring device and deleted on
the server. The re-read runs after the main walk has served every tombstone the device
had not read, and a tombstone always won locally under the old rule, so a row live
here against a tombstone in the log was brought back here. When its `updatedAt` is
past the tombstone's `deletedAt`, which a restore always moved it to, the re-read
stamps `restoredAt` and the next push carries the restore. A row an archive restore put
back carries an older `updatedAt` and is left live on this device only, as is a restore
made on a clock running behind the deleter's: both as before the fix. Nothing is deleted
by the repair; the cost is that a restore made before an Erase data on another device
comes back, because the erase skipped it as already deleted.

**Neighbours.** The undo window lives before the write, so it never makes a tombstone.
Recently Deleted has no purge window and tombstones live forever, so there is no
purge to race. Purging early is how you get resurrections. Erase data tombstones live rows with `deletedAt: now`, which beats any
earlier restore. An archive carries `restoredAt` like any other column. A replicated row is
never hard-deleted: the `AFTER DELETE` triggers drop its outbox entry, so the delete never
reaches a peer, which keeps the row and pushes it back on its next write to it (a budget's
period rollover is one). Tombstone instead, as `budgets-core.ts` and `erase-core.ts` do.

### R2 — Row-level last-writer-wins, not field-level

Greater `updatedAt` wins the **whole row**. Equal `updatedAt` breaks on lexicographic
`deviceId`, so both devices independently compute the same winner.

*Defence.* Fields on a transaction are not independently meaningful.
`amount`, `currency`, `date`, `amountUsd`, `exchangeRate` and `exchangeRateType` are a
frozen tuple — `keptCanonical` (`src/data/transactions-core.ts`) exists precisely to
keep them moving together, and its comment spells out that re-deriving the canonical USD
figure later is unsafe. A field-level merge would happily pair device A's new `amount` with
device B's stale `amountUsd`, silently misstating the figure every cross-currency total is
built from. The row is also the unit the user edits: one form, one Save, one `updatedAt`.

### R3 — Invariants Convex cannot hold are restored on the client

- `budgets`: if two non-deleted rows share a `categoryId`, keep the winner by
  (`updatedAt`, `localId`) and release the loser — `categoryId: null` plus a tombstone —
  which then pushes back and converges the other device. Resolved at the write
  (`resolveBudgetCategory`), because the local UNIQUE index would refuse the second row
  before any pass afterwards could run.
- `transactionTags`: same rule on `(transactionId, tagId)` (`resolveTagLink`). The loser
  cannot be released by nulling a column — both halves are NOT NULL — so it is written
  tombstoned, which the partial index accepts, and stays queued so the device pushes its
  own correction.
- `mainBudget`: same, on the whole table, as a reconcile pass after the batch — it is a
  singleton by convention only, so two live rows can coexist long enough to compare.

The tie-break is `keepsTheSlot` (`src/data/sync-engine-core.ts`): later `updatedAt` wins,
then the greater id. Both devices hold the same pair and so pick the same survivor, which is
the only property the rule needs. They are the client's job because they are *local*
constraints (`src/db/schema.ts`, `src/data/budgets-core.ts`) and because tombstoning
through the normal path keeps the tombstone in the same replication stream as everything
else.

---

## 5. Identity of a row across devices

**Local ids are usable as global keys. No separate sync id is needed.**

`newId()` returns a v4 UUID.
Every user table's primary key is one,
minted on the device before the row is ever saved, so collision across devices is not a
practical concern and a row keeps its identity from creation through a first sync that may
be months later. That is exactly the property a sync id would have been introduced to
provide. The Convex `_id` is an implementation detail of the replica; `localId` is the key.

One real caveat, and it is not solved by ids:

**Seeded categories get fresh UUIDs on every device.** `seedCategories`
(`src/data/categories-core.ts`) calls `newId()` per seeded row at first launch
(`src/data/bootstrap.ts`). Device A's "Groceries" and device B's "Groceries" are
therefore *different rows* with the same name. A naive merge produces a doubled default
category list on the second device. This is why case 1 in §1 is **replace, not merge** —
wiping the untouched local store is what makes the second device inherit the account's
categories instead of stacking its own on top. Do not try to reconcile them by name.
