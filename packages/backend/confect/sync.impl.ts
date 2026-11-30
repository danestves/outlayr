import { FunctionImpl, GroupImpl } from "@confect/server";
import type { Document } from "@confect/server";
import { ERASED_DATE } from "@outlayr/money/erase";
import { utcDayStart } from "@outlayr/money/ledger-zone";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { ConvexError } from "convex/values";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import type { Docs } from "./_generated/docs";
import type { Id } from "./_generated/id";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter, MutationCtx, QueryCtx } from "./_generated/services";
import { optionalUserId, requireUserId } from "./lib/auth";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import { dieAsConvexError } from "./lib/convexError";
import { liveRows, MONEY_TABLES, openingBefore, scheduleCellRefresh } from "./lib/ledgerCells";
import type { MoneyTable } from "./lib/ledgerCells";
import { ownsPhotoKey, photoNameFromKey } from "./lib/photoKeys";
import { dieNotProfileMember, endSharing, isReferenced, resolveLedger } from "./lib/profileLedger";
import { refuseWhileDeleting, seqCounter } from "./lib/syncGuards";
import { incomingWins, SYNCED_TABLES } from "./lib/syncTables";
import type { SyncedTable } from "./lib/syncTables";
import { emitEntriesFiled } from "./lib/webhookEvents";
import type { FiledEntry } from "./lib/webhookEvents";
import { noteLoggedDay } from "./referrals";
import { requirePro } from "./revenuecat";
import {
    PULL_PAGE_LIMIT,
    PULL_PAGE_MAX,
    PUSH_BATCH_LIMIT,
    PushTooLarge,
    toWire,
    transactionPolicyTieDecision,
    versioned,
} from "./sync";
import type { PushRow, SyncedDoc } from "./sync";
import spec from "./sync.spec";

const findExisting = Effect.fn("Sync.findExisting")(function* findExisting(userId: string, row: PushRow) {
    const reader = yield* DatabaseReader;
    if (row.table === "appMeta") {
        return yield* reader
            .table("appMeta")
            .get("by_user_and_key", userId, row.localId)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    }
    return yield* reader
        .table(row.table)
        .get("by_user_and_localId", userId, row.localId)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
});

const writeRow = Effect.fn("Sync.writeRow")(function* writeRow<T extends SyncedTable>(
    table: T,
    existing: SyncedDoc | null,
    doc: Document.WithoutSystemFields<Docs[T]>
) {
    const rows = (yield* DatabaseWriter).table<SyncedTable>(table);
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

// The bank record, not the transaction, says a confirmed payment converted this row: a transfer's fee also carries
// a transferId but has no bank entry, so a backup restore must be allowed to lift it.
const convertedOriginal = Effect.fn("Sync.convertedOriginal")(function* convertedOriginal(
    userId: string,
    localId: string
) {
    const record = yield* (yield* DatabaseReader)
        .table("bankEntries")
        .get("by_userId_and_localId", userId, localId)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    return record?.transferId ?? null;
});

// A converted original is decided by the bank record. A live restore is answered with a newer tombstone, and an
// incoming tombstone keeps the bank's transfer id; every other row is left to the normal conflict rules.
const conversionOutcome = Effect.fn("Sync.conversionOutcome")(function* conversionOutcome(
    row: PushRow,
    existing: SyncedDoc | null,
    candidate: { deletedAt: number | null; deviceId: string; restoredAt?: number | null; updatedAt: number },
    stamp: { now: number; nextSeq: number; userId: string }
) {
    if (
        row.table !== "transactions" ||
        existing === null ||
        (row.deletedAt === null && !("deletedAt" in existing && existing.deletedAt !== null))
    ) {
        return { kind: "none" as const };
    }
    const transferId = yield* convertedOriginal(stamp.userId, row.localId);
    if (transferId === null) {
        return { kind: "none" as const };
    }
    if (row.deletedAt !== null) {
        return { kind: "tombstone" as const, transferId };
    }
    // A restore that loses anyway converges on the pull, so only one that wins needs an answer.
    if (!incomingWins(candidate, versioned(existing))) {
        return { kind: "revive" as const, wrote: false };
    }
    // SAFETY: the lookup used `row.table`, which this branch matched against "transactions".
    const stored = existing as Docs["transactions"];
    // At the same era a tombstone wins, so keeping the restore's stamp is enough to converge every client.
    yield* (yield* DatabaseWriter).table("transactions").patch(stored._id, {
        deletedAt: stamp.now,
        restoredAt: Math.max(stored.restoredAt ?? 0, row.restoredAt ?? 0),
        seq: stamp.nextSeq,
        transferId,
        updatedAt: Math.max(stored.updatedAt, row.updatedAt) + 1,
    });
    return { kind: "revive" as const, wrote: true };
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
            ? writer.table("appMeta").patch(existing._id as Id<"appMeta">, doc)
            : writer.table("appMeta").insert(doc);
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

const push = FunctionImpl.make(
    databaseSchema,
    spec,
    "push",
    Effect.fn("Sync.push")(
        function* push(args) {
            const ctx = yield* MutationCtx;
            const writer = yield* DatabaseWriter;
            const accountId = yield* requireUserId(ctx);
            const ledger = yield* resolveLedger(accountId, args.profileId);
            // A joined profile rides on its owner's Pro, and goes with the owner's account.
            yield* requirePro(ctx, ledger.ownerId);
            yield* refuseWhileDeleting(accountId);
            if (ledger.joined) {
                yield* refuseWhileDeleting(ledger.ownerId);
            }

            if (args.rows.length > PUSH_BATCH_LIMIT) {
                return yield* new PushTooLarge({ limit: PUSH_BATCH_LIMIT, rows: args.rows.length });
            }

            const userId = ledger.key;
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

            // Rows are applied in order: `seq` is handed out one per accepted row, and two rows for the same localId
            // in one batch require the second lookup to observe the first row's upsert.
            for (const pushed of args.rows) {
                let row = yield* withoutForeignPhoto(accountId, userId, pushed);
                const existing = yield* findExisting(userId, row);
                const candidate = {
                    deletedAt: row.deletedAt,
                    deviceId: args.deviceId,
                    restoredAt: "restoredAt" in row ? row.restoredAt : undefined,
                    updatedAt: row.updatedAt,
                };
                // Both a revive and a tombstone need the bank record, and both are rare next to a live edit, so the
                // extra read stays off the common path.
                const conversion = yield* conversionOutcome(row, existing, candidate, { now, nextSeq, userId });
                if (conversion.kind === "revive") {
                    if (conversion.wrote) {
                        nextSeq += 1;
                    }
                    skipped += 1;
                    continue;
                }
                if (conversion.kind === "tombstone" && row.table === "transactions") {
                    // An offline delete must not drop the link that hides the row from Recently Deleted.
                    row = { ...row, fields: { ...row.fields, transferId: conversion.transferId } };
                }
                const policyTieDecision = transactionPolicyTieDecision(row, existing);
                if (policyTieDecision === "existing") {
                    const key = `${row.table}:${row.localId}`;
                    if (!reEmittedPolicyWinners.has(key)) {
                        // SAFETY: the tie decision is null for every table but "transactions", where `existing`
                        // came from.
                        const winner = existing as Docs["transactions"];
                        yield* writer.table("transactions").patch(winner._id, { seq: nextSeq });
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
        },
        Effect.catchTags({
            AccountDeleting: dieAsConvexError,
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            PushTooLarge: dieAsConvexError,
            Unauthenticated: dieAsConvexError,
        }),
        Effect.orDie
    )
);

// How many seq ranges a page reads before one unbounded read finishes it.
const PULL_SEQ_SPANS = 6;

const readSeqRange = Effect.fn("Sync.readSeqRange")(function* readSeqRange(
    table: SyncedTable,
    userId: string,
    range: { after: number; through: number | null; take: number }
) {
    const docs = yield* (yield* DatabaseReader)
        .table(table)
        .index("by_user_and_seq", (q) => {
            const from = q.eq("userId", userId).gt("seq", range.after);
            return range.through === null ? from : from.lte("seq", range.through);
        })
        .take(range.take);
    return docs.map((doc) => toWire(table, doc));
});

// One counter stamps every table, so a range `need` wide costs about `need` reads; capping each table at `need` keeps
// truncation safe. Pages are in seq order, not foreign-key order, so the applier runs with foreign keys off. A
// `tables` walk's cursor cannot vouch for the tables it omits.
const pullSince = FunctionImpl.make(
    databaseSchema,
    spec,
    "pullSince",
    Effect.fn("Sync.pullSince")(
        function* pullSince(args) {
            const ctx = yield* QueryCtx;
            const accountId = yield* requireUserId(ctx);
            const ledger = yield* resolveLedger(accountId, args.profileId);
            yield* requirePro(ctx, ledger.ownerId);
            const userId = ledger.key;
            const limit = Math.min(Math.max(Math.trunc(args.limit ?? PULL_PAGE_LIMIT), 1), PULL_PAGE_MAX);
            const tables: readonly SyncedTable[] = args.tables ?? SYNCED_TABLES;

            const rows: ReturnType<typeof toWire>[] = [];
            let after = args.cursor;
            let span = limit;
            let bounded = tables.length > 1;
            for (let step = 0; ; step += 1) {
                const need = limit - rows.length;
                const through = bounded && step < PULL_SEQ_SPANS ? after + span : null;
                const range = { after, take: need, through };
                const pages = yield* Effect.all(
                    tables.map((table) => readSeqRange(table, userId, range)),
                    { concurrency: "unbounded" }
                );
                const merged = pages.flat().sort((a, b) => a.seq - b.seq);
                rows.push(...merged.slice(0, need));
                if (through === null || merged.length >= need) {
                    const last = rows.at(-1);
                    return { cursor: last ? last.seq : args.cursor, hasMore: merged.length >= need, rows };
                }
                // An empty range is the head of the log or a wide gap; the unbounded read answers either.
                bounded = merged.length > 0;
                after = through;
                // Sized by the density seen so far, the next range holds about the rows still missing.
                span = Math.ceil(((limit - rows.length) * (after - args.cursor)) / Math.max(rows.length, 1));
            }
        },
        Effect.catchTags({
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            Unauthenticated: dieAsConvexError,
        }),
        Effect.orDie
    )
);

const pullRecent = FunctionImpl.make(
    databaseSchema,
    spec,
    "pullRecent",
    Effect.fn("Sync.pullRecent")(
        function* pullRecent(args) {
            const ctx = yield* QueryCtx;
            const reader = yield* DatabaseReader;
            const accountId = yield* requireUserId(ctx);
            const ledger = yield* resolveLedger(accountId, args.profileId);
            yield* requirePro(ctx, ledger.ownerId);
            const userId = ledger.key;
            const since = utcDayStart(args.since);
            const opening = yield* openingBefore(userId, since);
            if (opening === null) {
                return null;
            }
            const recent = yield* liveRows(userId, since, Number.POSITIVE_INFINITY);
            const [whole, outsideMoves, outsidePayments, transactions, transfers, recurring] = yield* Effect.all(
                [
                    Effect.all(
                        args.tables
                            .filter((table) => !moneyTables.has(table))
                            .map((table) =>
                                reader
                                    .table(table)
                                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                                    .collect()
                                    .pipe(Effect.map((docs) => docs.map((doc) => toWire(table, doc))))
                            ),
                        { concurrency: "unbounded" }
                    ),
                    recent.outsideMoves.collect(),
                    recent.outsidePayments.collect(),
                    recent.transactions.collect(),
                    recent.transfers.collect(),
                    reader
                        .table("transactions")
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
    databaseSchema,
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
            .table("syncState")
            .get("by_user", ledger.key)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
        return state?.nextSeq ?? 0;
    }, Effect.orDie)
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(push),
    Layer.provide(pullSince),
    Layer.provide(pullRecent),
    Layer.provide(currentSeq),
    GroupImpl.finalize
);
