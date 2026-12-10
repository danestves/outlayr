import type { Document } from "@confect/server";
import { ERASED_DATE } from "@outlayr/money/erase";
import {
    FREE_ACCOUNTS,
    FREE_BUDGETS,
    FREE_CURRENCIES,
    FREE_INSTALLMENT_APPS,
    FREE_PROFILES,
    freeLimitUsage,
} from "@outlayr/money/free-limits";
import { utcDayStart } from "@outlayr/money/ledger-zone";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { ConvexError } from "convex/values";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import type { MutationCtx as ConvexMutationCtx, QueryCtx as ConvexQueryCtx } from "../convex/_generated/server";
import type { Docs, TransactionsDoc } from "./_generated/docs";
import type { Id } from "./_generated/id";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import { DatabaseReader, DatabaseWriter, MutationCtx, QueryCtx } from "./_generated/services";
import accountsTable from "./_generated/tables/accounts";
import appMetaTable from "./_generated/tables/appMeta";
import budgetsTable from "./_generated/tables/budgets";
import convertedPaymentsTable from "./_generated/tables/convertedPayments";
import profilesTable from "./_generated/tables/profiles";
import syncStateTable from "./_generated/tables/syncState";
import transactionsTable from "./_generated/tables/transactions";
import { optionalUserId, requireUserId } from "./lib/auth";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import { dieAsConvexError } from "./lib/convexError";
import { heldBySeed, liveRows, MONEY_TABLES, openingBefore, scheduleCellRefresh } from "./lib/ledgerCells";
import type { MoneyTable, SeedHold } from "./lib/ledgerCells";
import { ownsPhotoKey, photoNameFromKey } from "./lib/photoKeys";
import { dieNotProfileMember, endSharing, isReferenced, resolveLedger } from "./lib/profileLedger";
import { refuseWhileDeleting, seqCounter } from "./lib/syncGuards";
import { SYNCED_TABLE_HANDLES } from "./lib/syncTableHandles";
import type { SyncedHandle } from "./lib/syncTableHandles";
import { incomingWins, SYNCED_TABLES } from "./lib/syncTables";
import type { SyncedTable } from "./lib/syncTables";
import { readUnion, writeUnion } from "./lib/tableUnion";
import { emitEntriesFiled } from "./lib/webhookEvents";
import type { FiledEntry } from "./lib/webhookEvents";
import { noteLoggedDay } from "./referrals";
import { isPro, requirePro } from "./revenuecat";
import {
    FREE_LIMIT_KINDS,
    FreeLimitReached,
    PULL_PAGE_LIMIT,
    PULL_PAGE_MAX,
    PUSH_BATCH_LIMIT,
    PushTooLarge,
    toWire,
    transactionPolicyTieDecision,
    versioned,
} from "./sync";
import type { FreeLimitKind, PushRow, SyncedDoc } from "./sync";
import spec from "./sync.spec";

const findExisting = Effect.fn("Sync.findExisting")(function* findExisting(userId: string, row: PushRow) {
    const reader = yield* DatabaseReader;
    if (row.table === "appMeta") {
        return yield* reader
            .table(appMetaTable)
            .get("by_user_and_key", userId, row.localId)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    }
    return yield* (yield* readUnion(SYNCED_TABLE_HANDLES[row.table]))
        .get("by_user_and_localId", userId, row.localId)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
});

const writeRow = Effect.fn("Sync.writeRow")(function* writeRow<T extends SyncedTable>(
    table: T,
    existing: SyncedDoc | null,
    doc: Document.WithoutSystemFields<Docs[T]>
) {
    const rows = yield* writeUnion<SyncedHandle>(SYNCED_TABLE_HANDLES[table]);
    yield* existing ? rows.patch(existing._id, doc) : rows.insert(doc);
});

const moneyTables = new Set<string>(MONEY_TABLES);

// Authorship is the server's: a client's value is dropped, and an editor never becomes the creator,
// not even on a row logged before the field existed. An erase keeps only what replication needs.
function createdByFor(
    written: { deletedAt: number | null; date: number },
    existing: SyncedDoc | null,
    accountId: string
): string | null {
    if (written.deletedAt !== null && written.date === ERASED_DATE.getTime()) {
        return null;
    }
    if (existing === null) {
        return accountId;
    }
    return "createdBy" in existing ? (existing.createdBy ?? null) : null;
}

const isMoneyRow = (row: PushRow): row is Extract<PushRow, { table: MoneyTable }> => moneyTables.has(row.table);

// A conversion is recorded in its own backend table, so the bank entry that named the pair can be deleted by a
// disconnect and the server still knows which ledger rows it owns. A transfer's fee also carries a transferId but
// has no row here, so a backup restore must be allowed to lift it.
const convertedTransfer = Effect.fn("Sync.convertedTransfer")(function* convertedTransfer(
    userId: string,
    localId: string
) {
    const record = yield* (yield* DatabaseReader)
        .table(convertedPaymentsTable)
        .get("by_userId_and_localId", userId, localId)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    return record?.transferId ?? null;
});

// The stored tombstone is the authority: the payload is never applied, and its era is lifted past the payload's so a
// restore or a stale live copy loses on every client. The fresh seq hands the tombstone to the pushing device again.
const reEmitConvertedTombstone = Effect.fn("Sync.reEmitConvertedTombstone")(function* reEmitConvertedTombstone(
    stored: TransactionsDoc,
    transferId: string,
    incoming: { deletedAt: number | null; restoredAt?: number | null; updatedAt: number },
    stamp: { now: number; seq: number }
) {
    const incomingEra = Math.max(incoming.deletedAt ?? 0, incoming.restoredAt ?? 0);
    // Never lower the stored era: a device that already pulled a later one would reject the undo's restore.
    const storedEra = Math.max(stored.deletedAt ?? 0, stored.restoredAt ?? 0);
    yield* (yield* DatabaseWriter).table(transactionsTable).patch(stored._id, {
        deletedAt: Math.max(stamp.now, incomingEra, storedEra),
        seq: stamp.seq,
        transferId,
        updatedAt: Math.max(stored.updatedAt, incoming.updatedAt) + 1,
    });
});

const cellInstants = (row: PushRow, existing: SyncedDoc | null) =>
    isMoneyRow(row) ? [row.fields.date, ...(existing && "date" in existing ? [existing.date] : [])] : [];

// A switch: a runtime table name erases the per-table type that catches a payload drifting from tables/.
const upsert = Effect.fn("Sync.upsert")(function* upsert(
    row: PushRow,
    existing: SyncedDoc | null,
    stamp: { accountId: string; userId: string; deviceId: string; seq: number }
) {
    if (row.table === "appMeta") {
        const writer = yield* DatabaseWriter;
        const doc = {
            deviceId: stamp.deviceId,
            key: row.localId,
            seq: stamp.seq,
            updatedAt: row.updatedAt,
            userId: stamp.userId,
            value: row.fields.value,
        };
        // SAFETY: `existing` was looked up by `row.table`, which this case matched against "appMeta".
        yield* existing
            ? writer.table(appMetaTable).patch(existing._id as Id<"appMeta">, doc)
            : writer.table(appMetaTable).insert(doc);
        return;
    }

    const envelope = {
        deletedAt: row.deletedAt,
        deviceId: stamp.deviceId,
        localId: row.localId,
        restoredAt: row.restoredAt ?? null,
        seq: stamp.seq,
        updatedAt: row.updatedAt,
        userId: stamp.userId,
    };

    const { fields, table } = row;

    switch (table) {
        case "categories": {
            return yield* writeRow("categories", existing, { ...envelope, ...fields });
        }
        case "transactions": {
            return yield* writeRow("transactions", existing, {
                ...envelope,
                ...fields,
                createdBy: createdByFor({ date: fields.date, deletedAt: row.deletedAt }, existing, stamp.accountId),
            });
        }
        case "budgets": {
            return yield* writeRow("budgets", existing, { ...envelope, ...fields });
        }
        case "mainBudget": {
            return yield* writeRow("mainBudget", existing, { ...envelope, ...fields });
        }
        case "budgetPlans": {
            return yield* writeRow("budgetPlans", existing, { ...envelope, ...fields });
        }
        case "tags": {
            return yield* writeRow("tags", existing, { ...envelope, ...fields });
        }
        case "transactionTags": {
            return yield* writeRow("transactionTags", existing, { ...envelope, ...fields });
        }
        case "transactionAttachments": {
            return yield* writeRow("transactionAttachments", existing, { ...envelope, ...fields });
        }
        case "transactionPhotos": {
            return yield* writeRow("transactionPhotos", existing, { ...envelope, ...fields });
        }
        case "transactionSplits": {
            return yield* writeRow("transactionSplits", existing, { ...envelope, ...fields });
        }
        case "accounts": {
            return yield* writeRow("accounts", existing, { ...envelope, ...fields });
        }
        case "transfers": {
            return yield* writeRow("transfers", existing, {
                ...envelope,
                ...fields,
                createdBy: createdByFor({ date: fields.date, deletedAt: row.deletedAt }, existing, stamp.accountId),
            });
        }
        case "installmentPlans": {
            return yield* writeRow("installmentPlans", existing, { ...envelope, ...fields });
        }
        case "installments": {
            return yield* writeRow("installments", existing, { ...envelope, ...fields });
        }
        case "outsidePayments": {
            return yield* writeRow("outsidePayments", existing, { ...envelope, ...fields });
        }
        case "installmentAllocations": {
            return yield* writeRow("installmentAllocations", existing, { ...envelope, ...fields });
        }
        case "outsideMoves": {
            return yield* writeRow("outsideMoves", existing, { ...envelope, ...fields });
        }
        case "profiles": {
            return yield* writeRow("profiles", existing, { ...envelope, ...fields });
        }
        case "savingsGoals": {
            // An older client omits `exchangeRate` but values a moved target at the edit date, so the stale rate is
            // cleared. A rename leaves the target alone and keeps the precise rate.
            // SAFETY: this branch is reached only for `savingsGoals`, whose fields declare both targets.
            const priced = existing as { targetAmount?: number; targetAmountUsd?: number | null } | null;
            const targetMoved =
                priced == null ||
                priced.targetAmount !== fields.targetAmount ||
                priced.targetAmountUsd !== fields.targetAmountUsd;
            const rateless = !("exchangeRate" in fields) && fields.targetAmountUsd != null && targetMoved;
            return yield* writeRow("savingsGoals", existing, {
                ...envelope,
                ...fields,
                ...(rateless && { exchangeRate: null }),
            });
        }
        default: {
            return yield* Effect.die(new ConvexError(`Unknown sync table: ${String(table)}`));
        }
    }
});

// A row names another person's photo only where its ledger already does, so only the uploader brings a photo into a
// ledger and a shared ledger's references are safe to read by.
const withoutForeignPhoto = Effect.fn("Sync.withoutForeignPhoto")(function* withoutForeignPhoto<Row extends PushRow>(
    accountId: string,
    ledgerKey: string,
    row: Row
) {
    const key = "imageKey" in row.fields ? row.fields.imageKey : null;
    if (key === null || photoNameFromKey(key) === null || ownsPhotoKey(accountId, key)) {
        return row;
    }
    if (yield* isReferenced(ledgerKey, key)) {
        return row;
    }
    // SAFETY: only `imageKey` changes, to null, which every table that has the field accepts.
    return { ...row, fields: { ...row.fields, imageKey: null } } as Row;
});

interface PushArgs {
    readonly deviceId: string;
    readonly profileId?: string;
    readonly rows: readonly PushRow[];
}

const FREE_LIMITS = {
    accounts: FREE_ACCOUNTS,
    budgets: FREE_BUDGETS,
    currencies: FREE_CURRENCIES,
    installmentApps: FREE_INSTALLMENT_APPS,
    profiles: FREE_PROFILES,
} satisfies Readonly<Record<FreeLimitKind, number>>;

interface FreeLimitCounts {
    readonly accounts: number;
    readonly budgets: number;
    readonly currencies: number;
    readonly installmentApps: number;
    readonly profiles: number;
}

const liveCount = (rows: readonly { deletedAt: number | null }[]) =>
    rows.filter((row) => row.deletedAt === null).length;

// Only live rows take a slot, and the account counts come from the same helper the native caps use.
const freeLimitCounts = Effect.fn("Sync.freeLimitCounts")(function* freeLimitCounts(userId: string) {
    const reader = yield* DatabaseReader;
    const [accounts, budgets, profiles] = yield* Effect.all(
        [
            reader
                .table(accountsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(budgetsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(profilesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    const live = accounts.filter((row) => row.deletedAt === null);
    return {
        ...freeLimitUsage(live),
        budgets: liveCount(budgets),
        profiles: liveCount(profiles),
    };
});

// A lapsed Pro ledger may already sit over a cap: it may edit and delete, so only a rise past the cap refuses.
const exceededLimit = (before: FreeLimitCounts, after: FreeLimitCounts): FreeLimitKind | null =>
    FREE_LIMIT_KINDS.find((kind) => after[kind] > FREE_LIMITS[kind] && after[kind] > before[kind]) ?? null;

const guardFreeLimits = Effect.fn("Sync.guardFreeLimits")(function* guardFreeLimits(
    userId: string,
    before: FreeLimitCounts | null
) {
    if (before === null) {
        return;
    }
    const limit = exceededLimit(before, yield* freeLimitCounts(userId));
    if (limit !== null) {
        return yield* new FreeLimitReached({ limit });
    }
});

const pushFor = Effect.fn("Sync.pushFor")(function* pushFor(ctx: ConvexMutationCtx, accountId: string, args: PushArgs) {
    const writer = yield* DatabaseWriter;
    const ledger = yield* resolveLedger(accountId, args.profileId);
    // Profiles stay Pro, and a joined one rides on its owner's entitlement; the personal ledger syncs on every plan.
    if (args.profileId !== undefined) {
        yield* requirePro(ctx, ledger.ownerId);
    }
    yield* refuseWhileDeleting(accountId);
    if (ledger.joined) {
        yield* refuseWhileDeleting(ledger.ownerId);
    }

    if (args.rows.length > PUSH_BATCH_LIMIT) {
        return yield* new PushTooLarge({ limit: PUSH_BATCH_LIMIT, rows: args.rows.length });
    }

    const userId = ledger.key;
    const capped = args.profileId === undefined && !(yield* isPro(ctx, ledger.ownerId));
    const before = capped ? yield* freeLimitCounts(userId) : null;
    const now = yield* Clock.currentTimeMillis;
    const counter = yield* seqCounter(userId);
    let { nextSeq } = counter;
    let accepted = 0;
    let skipped = 0;
    let loggedEntry = false;
    let budgetTouched = false;
    const filed = new Map<string, FiledEntry>();
    const movedCells: number[] = [];
    const reEmittedPolicyWinners = new Set<string>();
    const reEmittedConverted = new Map<string, number>();

    // Rows are applied in order: `seq` is handed out one per accepted row, and two rows for the same localId
    // in one batch require the second lookup to observe the first row's upsert.
    for (const pushed of args.rows) {
        const row = yield* withoutForeignPhoto(accountId, userId, pushed);
        // Before every other rule: a converted original belongs to the server, so no payload (live, edit or
        // tombstone) may overwrite or lift it. The stored tombstone is re-emitted once per batch, even when
        // the payload would have lost, because the pushing device's cursor has to see it again.
        if (row.table === "transactions") {
            const transferId = yield* convertedTransfer(userId, row.localId);
            if (transferId !== null) {
                const stored = yield* (yield* DatabaseReader)
                    .table(transactionsTable)
                    .get("by_user_and_localId", userId, row.localId)
                    .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
                if (stored !== null) {
                    // A repeat in the same batch keeps its seq but may still lift the era.
                    const seq = reEmittedConverted.get(row.localId) ?? nextSeq;
                    yield* reEmitConvertedTombstone(stored, transferId, row, { now, seq });
                    if (seq === nextSeq) {
                        nextSeq += 1;
                        reEmittedConverted.set(row.localId, seq);
                    }
                }
                skipped += 1;
                continue;
            }
        }
        const existing = yield* findExisting(userId, row);
        const candidate = {
            deletedAt: row.deletedAt,
            deviceId: args.deviceId,
            restoredAt: "restoredAt" in row ? row.restoredAt : undefined,
            updatedAt: row.updatedAt,
        };
        const policyTieDecision = transactionPolicyTieDecision(row, existing);
        if (policyTieDecision === "existing") {
            const key = `${row.table}:${row.localId}`;
            if (!reEmittedPolicyWinners.has(key)) {
                // SAFETY: the tie decision is null for every table but "transactions", where `existing`
                // came from.
                const winner = existing as Docs["transactions"];
                yield* writer.table(transactionsTable).patch(winner._id, { seq: nextSeq });
                movedCells.push(winner.date);
                nextSeq += 1;
                reEmittedPolicyWinners.add(key);
            }
            skipped += 1;
            continue;
        }
        if (policyTieDecision === null && !incomingWins(candidate, existing ? versioned(existing) : null)) {
            // The pull hands the winner back, so the losing device converges without pushing again.
            skipped += 1;
            continue;
        }

        yield* upsert(row, existing, {
            accountId,
            deviceId: args.deviceId,
            seq: nextSeq,
            userId,
        });
        movedCells.push(...cellInstants(row, existing));
        nextSeq += 1;
        accepted += 1;
        if (
            row.table === "transactions" ||
            row.table === "transactionSplits" ||
            row.table === "budgets" ||
            row.table === "mainBudget" ||
            row.table === "categories"
        ) {
            budgetTouched = true;
        }
        if (row.table === "profiles" && row.deletedAt !== null && args.profileId === undefined) {
            yield* endSharing(accountId, row.localId, now);
        }
        if (row.table === "transactions" && row.deletedAt === null) {
            // A later row for an entry filed earlier in this batch replaces it, so the event shows what
            // was kept.
            if (existing === null || filed.has(row.localId)) {
                filed.set(row.localId, { ...row.fields, localId: row.localId, updatedAt: row.updatedAt });
            }
            if (existing === null) {
                loggedEntry = true;
            }
        } else if (row.table === "transactions") {
            filed.delete(row.localId);
        }
    }

    yield* guardFreeLimits(userId, before);

    yield* counter.advanceTo(nextSeq);
    yield* scheduleCellRefresh(userId, counter.cells, movedCells);
    if (loggedEntry) {
        yield* noteLoggedDay(accountId);
    }
    yield* emitEntriesFiled(userId, [...filed.values()], now);
    if (budgetTouched) {
        yield* scheduleBudgetAlertCheck(userId);
    }

    return { accepted, nextSeq, skipped };
});

// The device branches on the code and the limit, never on the prose.
const rejectFreeLimit = ({ limit }: FreeLimitReached) =>
    Effect.die(new ConvexError({ code: "FREE_LIMIT_REACHED", limit }));

const push = FunctionImpl.make(
    spec,
    "push",
    Effect.fn("Sync.push")(
        function* push(args) {
            const ctx = yield* MutationCtx;
            const accountId = yield* requireUserId(ctx);
            return yield* pushFor(ctx, accountId, args);
        },
        Effect.catchTags({
            AccountDeleting: dieAsConvexError,
            FreeLimitReached: rejectFreeLimit,
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            PushTooLarge: dieAsConvexError,
            Unauthenticated: dieAsConvexError,
        }),
        Effect.orDie
    )
);

// A dead session answers null, so the device keeps its queue instead of reading the refusal as an accepted push.
const pushV2 = FunctionImpl.make(
    spec,
    "pushV2",
    Effect.fn("Sync.pushV2")(
        function* pushV2(args) {
            const ctx = yield* MutationCtx;
            const accountId = yield* optionalUserId(ctx);
            if (accountId === null) {
                return null;
            }
            return yield* pushFor(ctx, accountId, args);
        },
        Effect.catchTags({
            AccountDeleting: dieAsConvexError,
            FreeLimitReached: rejectFreeLimit,
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            PushTooLarge: dieAsConvexError,
        }),
        Effect.orDie
    )
);

// How many seq ranges a page reads before one unbounded read finishes it.
const PULL_SEQ_SPANS = 6;

const readSeqRange = Effect.fn("Sync.readSeqRange")(function* readSeqRange(
    table: SyncedTable,
    userId: string,
    range: { after: number; through: number | null; take: number },
    seeded: SeedHold | undefined
) {
    const docs = yield* (yield* readUnion(SYNCED_TABLE_HANDLES[table]))
        .index("by_user_and_seq", (q) => {
            const from = q.eq("userId", userId).gt("seq", range.after);
            return range.through === null ? from : from.lte("seq", range.through);
        })
        .take(range.take);
    // The predicate needs the stored doc's date, so it is decided here rather than on the wire row.
    return docs.map((doc) => ({
        held: seeded !== undefined && heldBySeed(seeded, table, doc),
        row: toWire(table, doc),
    }));
});

interface PullSinceArgs {
    readonly cursor: number;
    readonly limit?: number;
    readonly profileId?: string;
    readonly seeded?: SeedHold;
    readonly tables?: readonly SyncedTable[];
}

const pullSinceFor = Effect.fn("Sync.pullSinceFor")(function* pullSinceFor(
    ctx: ConvexQueryCtx,
    accountId: string,
    args: PullSinceArgs
) {
    const ledger = yield* resolveLedger(accountId, args.profileId);
    // Only a profile is Pro; the personal ledger pulls on every plan.
    if (args.profileId !== undefined) {
        yield* requirePro(ctx, ledger.ownerId);
    }
    const userId = ledger.key;
    const limit = Math.min(Math.max(Math.trunc(args.limit ?? PULL_PAGE_LIMIT), 1), PULL_PAGE_MAX);
    const tables: readonly SyncedTable[] = args.tables ?? SYNCED_TABLES;

    // One counter stamps every table, so a range `need` wide costs about `need` reads; capping each table at `need`
    // keeps truncation safe. Pages are in seq order, not foreign-key order, so the applier runs with foreign keys off.
    // A `tables` walk's cursor cannot vouch for the tables it omits.
    const rows: { held: boolean; row: ReturnType<typeof toWire> }[] = [];
    let after = args.cursor;
    let span = limit;
    let bounded = tables.length > 1;
    for (let step = 0; ; step += 1) {
        const need = limit - rows.length;
        const through = bounded && step < PULL_SEQ_SPANS ? after + span : null;
        const range = { after, take: need, through };
        const pages = yield* Effect.all(
            tables.map((table) => readSeqRange(table, userId, range, args.seeded)),
            { concurrency: "unbounded" }
        );
        const merged = pages.flat().sort((a, b) => a.row.seq - b.row.seq);
        rows.push(...merged.slice(0, need));
        if (through === null || merged.length >= need) {
            const last = rows.at(-1)?.row;
            return {
                // The cursor is the last scanned row's seq even when every scanned row was dropped; otherwise a
                // page that skips everything never advances and the client loops.
                cursor: last ? last.seq : args.cursor,
                hasMore: merged.length >= need,
                rows: rows.flatMap((entry) => (entry.held ? [] : [entry.row])),
            };
        }
        // An empty range is the head of the log or a wide gap; the unbounded read answers either.
        bounded = merged.length > 0;
        after = through;
        // Sized by the density seen so far, the next range holds about the rows still missing.
        span = Math.ceil(((limit - rows.length) * (after - args.cursor)) / Math.max(rows.length, 1));
    }
});

const pullSince = FunctionImpl.make(
    spec,
    "pullSince",
    Effect.fn("Sync.pullSince")(
        function* pullSince(args) {
            const ctx = yield* QueryCtx;
            const accountId = yield* requireUserId(ctx);
            return yield* pullSinceFor(ctx, accountId, args);
        },
        Effect.catchTags({
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            Unauthenticated: dieAsConvexError,
        }),
        Effect.orDie
    )
);

// A dead session answers null, never an empty page a device would read as having nothing left to pull.
const pullSinceV2 = FunctionImpl.make(
    spec,
    "pullSinceV2",
    Effect.fn("Sync.pullSinceV2")(
        function* pullSinceV2(args) {
            const ctx = yield* QueryCtx;
            const accountId = yield* optionalUserId(ctx);
            if (accountId === null) {
                return null;
            }
            return yield* pullSinceFor(ctx, accountId, args);
        },
        Effect.catchTags({
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
        }),
        Effect.orDie
    )
);

const pullRecent = FunctionImpl.make(
    spec,
    "pullRecent",
    Effect.fn("Sync.pullRecent")(
        function* pullRecent(args) {
            const ctx = yield* QueryCtx;
            const reader = yield* DatabaseReader;
            const accountId = yield* requireUserId(ctx);
            const ledger = yield* resolveLedger(accountId, args.profileId);
            // Same rule as a pull: profiles are Pro, the personal ledger is free to read.
            if (args.profileId !== undefined) {
                yield* requirePro(ctx, ledger.ownerId);
            }
            const userId = ledger.key;
            const since = utcDayStart(args.since);
            const opening = yield* openingBefore(userId, since);
            if (opening === null) {
                return null;
            }
            const recent = yield* liveRows(userId, since, Number.POSITIVE_INFINITY);
            // Same snapshot as the rows below, so every seq up to `through` is already in this answer.
            const state = yield* reader
                .table(syncStateTable)
                .get("by_user", userId)
                .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
            const [whole, outsideMoves, outsidePayments, transactions, transfers, recurring] = yield* Effect.all(
                [
                    Effect.all(
                        args.tables
                            .filter((table) => !moneyTables.has(table))
                            .map((table) =>
                                readUnion(SYNCED_TABLE_HANDLES[table]).pipe(
                                    Effect.flatMap((rows) =>
                                        rows.index("by_user_and_seq", (q) => q.eq("userId", userId)).collect()
                                    ),
                                    Effect.map((docs) => docs.map((doc) => toWire(table, doc)))
                                )
                            ),
                        { concurrency: "unbounded" }
                    ),
                    recent.outsideMoves.collect(),
                    recent.outsidePayments.collect(),
                    recent.transactions.collect(),
                    recent.transfers.collect(),
                    reader
                        .table(transactionsTable)
                        .index("by_user_and_deletedAt_and_recurringType", (q) =>
                            q.eq("userId", userId).eq("deletedAt", null).gt("recurringType", RECURRING_TYPE.none)
                        )
                        .collect(),
                ],
                { concurrency: "unbounded" }
            );
            const entries = new Map([...recurring, ...transactions].map((doc) => [doc._id, doc]));
            return {
                opening,
                rows: [
                    ...whole.flat(),
                    ...outsideMoves.map((doc) => toWire("outsideMoves", doc)),
                    ...outsidePayments.map((doc) => toWire("outsidePayments", doc)),
                    ...[...entries.values()].map((doc) => toWire("transactions", doc)),
                    ...transfers.map((doc) => toWire("transfers", doc)),
                ].sort((a, b) => a.seq - b.seq),
                since,
                through: (state?.nextSeq ?? 1) - 1,
            };
        },
        Effect.catchTags({
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            Unauthenticated: dieAsConvexError,
        }),
        Effect.orDie
    )
);

const currentSeq = FunctionImpl.make(
    spec,
    "currentSeq",
    Effect.fn("Sync.currentSeq")(function* currentSeq(args) {
        const ctx = yield* QueryCtx;
        const reader = yield* DatabaseReader;
        const accountId = yield* optionalUserId(ctx);
        if (accountId === null) {
            return 0;
        }
        const ledger = yield* resolveLedger(accountId, args.profileId).pipe(
            Effect.catchTags({ NotProfileMember: () => Effect.succeed(null) })
        );
        if (ledger === null) {
            return 0;
        }
        const state = yield* reader
            .table(syncStateTable)
            .get("by_user", ledger.key)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
        return state?.nextSeq ?? 0;
    }, Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(push),
    Layer.provide(pushV2),
    Layer.provide(pullSince),
    Layer.provide(pullSinceV2),
    Layer.provide(pullRecent),
    Layer.provide(currentSeq),
    GroupImpl.finalize
);
