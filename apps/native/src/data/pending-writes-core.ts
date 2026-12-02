import { firstOfMonth, startOfDay } from "@outlayr/money/calendar";
import { occurrenceId } from "@outlayr/money/occurrence";
import { anchorDayOf, RECURRING_TYPE } from "@outlayr/money/recurrence";
import { and, between, desc, eq, gt, inArray, isNull, like, or, sql } from "drizzle-orm";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { Database } from "@/db/client";
import { categories, transactions } from "@/db/schema";
import { transaction } from "@/db/transaction";
import { autologExpenseCount, countsAsAutolog } from "@/domain/autolog-cap";
import type { AutologAccess, NotificationDebt, PendingWriteLedgerEntry as LedgerEntry } from "@/domain/meta-values";
import { firstLocale } from "@/i18n/device-language";
import type { NotificationReader, NotificationReads } from "@/lib/notification-read";
import type { ClaimedWrites, PendingWrite } from "@/lib/queue-file";

import { accountsRepo, getAccountById } from "./accounts-core";
import { Meta } from "./app-meta-core";
import {
    countAutologEntry,
    holdAutologWrite,
    readAutologAccess,
    readAutologUsage,
    readAutologWaiting,
    writeAutologWaiting,
} from "./autolog-cap-core";
import type { SpendDb } from "./budget-spent";
import { queueEnrichment } from "./enrichment-queue-core";
import { captureEntrySaved, usualCardFee } from "./entry-filed-core";
import { inboundEntryId } from "./inbound-entry-id";
import { readPlans } from "./installments-core";
import {
    alreadyApplied,
    AMOUNT_EPSILON,
    decidePendingWrite,
    matchInstallmentPlan,
    readDebt,
    readNotification,
    settleWindow,
    WALLET_DEDUPE_WINDOW_MS,
} from "./pending-write-decision";
import type { PendingWriteDecision, PendingWriteFacts, SettledOccurrence } from "./pending-write-decision";
import { backfillRecurring } from "./recurrence-backfill";
import { readRemoteEnrichment } from "./settings-core";
import { transactionsRepo } from "./transactions-core";
import { rememberCard, rememberNotification, rememberRepriced, rememberWalletEntry } from "./wallet-state-core";

const PendingWritesOperation = Schema.Literals(["read", "write", "account", "claim", "release"]);

class PendingWritesError extends Schema.TaggedError<PendingWritesError>()("PendingWritesError", {
    cause: Schema.Defect(),
    operation: PendingWritesOperation,
}) {
    override get message(): string {
        return `Pending writes ${this.operation} failed`;
    }
}

const attempt = <A>(operation: typeof PendingWritesOperation.Type, run: () => PromiseLike<A>) =>
    Effect.tryPromise({ catch: (cause) => new PendingWritesError({ cause, operation }), try: run });

const listBanks = (db: Database) =>
    accountsRepo
        .listBanks(db)
        .pipe(Effect.mapError((cause) => new PendingWritesError({ cause, operation: "account" })));

const attemptSync = <A>(operation: typeof PendingWritesOperation.Type, run: () => A) =>
    Effect.try({ catch: (cause) => new PendingWritesError({ cause, operation }), try: run });

export const filedNote = sql<string>`lower(${transactions.note})`;

const LEDGER_LIMIT = 100;
const LEDGER_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

// Half the ledger, so a filed chunk's ids outlive the next chunk and a crash replays only what it still knows.
const SETTLE_CHUNK = LEDGER_LIMIT / 2;

export const appliedWriteIds = Effect.fn("PendingWrites.appliedWriteIds")(function* appliedWriteIds(
    db: SpendDb,
    since: number
) {
    const ledger = yield* readLedger(db);
    return ledger.filter((entry) => entry.at >= since).map((entry) => entry.id);
});

export const writeIdsByTransaction = Effect.fn("PendingWrites.writeIdsByTransaction")(function* writeIdsByTransaction(
    db: SpendDb
) {
    const ledger = yield* readLedger(db);
    return new Map(ledger.map((entry) => [entry.txId, entry.id]));
});

const readLedger = (db: SpendDb) => Meta.get(db, "pendingWriteLedger");

// Replaces, not appends: `alreadyApplied` answers with the FIRST entry, so a stale one would keep re-checking a
// deleted transaction and re-writing it on every replay.
function remember(ledger: readonly LedgerEntry[], entry: LedgerEntry, at: number): LedgerEntry[] {
    return [...ledger.filter((kept) => kept.id !== entry.id), entry]
        .filter((kept) => at - kept.at <= LEDGER_RETENTION_MS)
        .slice(-LEDGER_LIMIT);
}

// The pushes a drain would still write: a replayed claim, a repeat of a logged purchase, or a second copy of one in
// the same batch would only be skipped.
export const unloggedPushes = Effect.fn("PendingWrites.unloggedPushes")(function* unloggedPushes(
    db: Database,
    jobs: readonly PendingWrite[]
) {
    const ledger = yield* readLedger(db);
    const kept: PendingWrite[] = [];
    for (const job of jobs) {
        const key = job.dedupeKey?.trim();
        const copy = kept.some(
            (other) =>
                key && other.dedupeKey?.trim() === key && Math.abs(other.date - job.date) <= WALLET_DEDUPE_WINDOW_MS
        );
        if (!(copy || alreadyApplied(ledger, job))) {
            kept.push(job);
        }
    }
    return kept;
});

// A tombstone must not block: re-running the automation after deleting a duplicate has to put the charge back.
const stillOnLedger = Effect.fn("PendingWrites.stillOnLedger")(function* stillOnLedger(db: Database, txId: string) {
    const rows = yield* attempt("read", () =>
        db
            .select({ id: transactions.id })
            .from(transactions)
            .where(and(eq(transactions.id, txId), isNull(transactions.deletedAt)))
            .limit(1)
    );
    return rows[0] != null;
});

// Another device filed this inbox row under the same id and sync brought it here, deleted or not.
const filedElsewhere = Effect.fn("PendingWrites.filedElsewhere")(function* filedElsewhere(
    db: Database,
    write: PendingWrite
) {
    const txId = inboundEntryId(write.id);
    if (txId === null) {
        return false;
    }
    const rows = yield* attempt("read", () =>
        db.select({ id: transactions.id }).from(transactions).where(eq(transactions.id, txId)).limit(1)
    );
    return rows[0] != null;
});

export const pendingWriteTxId = Effect.fn("PendingWrites.pendingWriteTxId")(function* pendingWriteTxId(
    db: Database,
    id: string
) {
    const ledger = yield* readLedger(db);
    const entry = ledger.find((kept) => kept.id === id);
    return entry && (yield* stillOnLedger(db, entry.txId)) ? entry.txId : null;
});

interface DrainResult {
    applied: number;
    autologged: number;
}

const NOTHING_DRAINED: DrainResult = { applied: 0, autologged: 0 };

const dismissed = new Set<string>();
const dismissedPurchases = new Map<string, Set<number>>();
const filedFresh = new Map<string, { date: number; key: string | undefined }>();

function rememberDismissedPurchase(key: string, date: number): void {
    const dates = dismissedPurchases.get(key);
    if (dates) {
        dates.add(date);
    } else {
        dismissedPurchases.set(key, new Set([date]));
    }
}

export function dismissPendingWrite(id: string): { date: number; key: string } | null {
    dismissed.add(id);
    const filed = filedFresh.get(id);
    if (!filed?.key) {
        return null;
    }
    rememberDismissedPurchase(filed.key, filed.date);
    return { date: filed.date, key: filed.key };
}

/** True once a dismissal names the write, so a claim can record the purchase that dismissal still lacks. */
export function isDismissedWrite(id: string): boolean {
    return dismissed.has(id);
}

/** Restores a persisted purchase dismissal, so its settlement is not filed after a relaunch. */
export function restoreDismissedPurchase(key: string, date: number): void {
    rememberDismissedPurchase(key, date);
}

export function filedThisSession(id: string): boolean {
    return filedFresh.has(id);
}

type Batch = Pick<PendingWriteFacts, "access" | "captured" | "ledger" | "usage">;

const filedRows = Effect.fn("PendingWrites.filedRows")(function* filedRows(db: Database, ledger: Batch["ledger"]) {
    const ids = [...new Set(ledger.map((entry) => entry.txId))];
    if (ids.length === 0) {
        return [];
    }
    return yield* attempt("read", () =>
        db
            .select({
                accountId: transactions.accountId,
                amount: transactions.amount,
                currency: transactions.currency,
                date: transactions.date,
                id: transactions.id,
                income: transactions.income,
                note: transactions.note,
            })
            .from(transactions)
            .where(and(inArray(transactions.id, ids), isNull(transactions.deletedAt)))
    );
});

const openSubscriptions = (db: Database, write: PendingWrite) => {
    const { hi, lo } = settleWindow(write.date);
    return attempt("read", () =>
        db
            .select({
                accountId: transactions.accountId,
                amount: transactions.amount,
                currency: transactions.currency,
                date: transactions.date,
                id: transactions.id,
                note: transactions.note,
                recurringAnchorDay: transactions.recurringAnchorDay,
                recurringCoefficient: transactions.recurringCoefficient,
                recurringEndDate: transactions.recurringEndDate,
                recurringType: transactions.recurringType,
            })
            .from(transactions)
            .where(
                and(
                    eq(transactions.onceRecurring, true),
                    isNull(transactions.deletedAt),
                    isNull(transactions.feeForId),
                    eq(transactions.income, write.income),
                    or(
                        between(transactions.date, new Date(lo), new Date(hi)),
                        gt(transactions.recurringType, RECURRING_TYPE.none)
                    )
                )
            )
    );
};

const gatherFacts = Effect.fn("PendingWrites.gatherFacts")(function* gatherFacts(
    db: Database,
    write: PendingWrite,
    batch: Batch
) {
    return {
        ...batch,
        banks: yield* listBanks(db),
        cards: yield* Meta.get(db, "walletCards"),
        category: {
            fallback: yield* firstCategory(db, write.income),
            known: yield* knownCategory(db, write),
            lookups: yield* readRemoteEnrichment(db),
        },
        deviceCurrency: firstLocale()?.currencyCode ?? null,
        filed: yield* filedRows(db, batch.ledger),
        ledgerCurrency: yield* Meta.get(db, "currency"),
        subscriptions: yield* openSubscriptions(db, write),
    } satisfies PendingWriteFacts;
});

type Landing = Extract<PendingWriteDecision, { kind: "land" }>;

const writeLanding = Effect.fn("PendingWrites.writeLanding")(function* writeLanding(
    db: Database,
    { currency, landing, parentId }: Landing,
    now: Date
) {
    yield* backfillRecurring(
        db,
        parentId,
        DateTime.toDate(DateTime.makeUnsafe(Math.max(now.getTime(), landing.getTime())))
    );
    const id = occurrenceId(parentId, landing);
    const [written] = yield* attempt("read", () =>
        db
            .select({
                amount: transactions.amount,
                date: transactions.date,
                note: transactions.note,
                recurringAnchorDay: transactions.recurringAnchorDay,
            })
            .from(transactions)
            .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
            .limit(1)
    );
    return written ? { ...written, currency, id } : null;
});

const decide = Effect.fn("PendingWrites.decide")(function* decide(
    db: Database,
    write: PendingWrite,
    batch: Batch,
    now: Date
) {
    const decision = decidePendingWrite(write, yield* gatherFacts(db, write, batch));
    if (decision.kind !== "land") {
        return decision;
    }
    if (isDismissedPurchase(write)) {
        return decision.otherwise;
    }
    const occurrence = yield* writeLanding(db, decision, now);
    return occurrence ? ({ filing: decision.filing, kind: "settle", occurrence } as const) : decision.otherwise;
});

const settleOccurrence = Effect.fn("PendingWrites.settleOccurrence")(function* settleOccurrence(
    db: Database,
    write: PendingWrite,
    settled: SettledOccurrence,
    now: Date
) {
    if (settled.date.getTime() !== write.date) {
        const date = DateTime.toDate(DateTime.makeUnsafe(write.date));
        yield* attempt("write", () =>
            db
                .update(transactions)
                .set({
                    amountUsd: null,
                    date,
                    day: startOfDay(date),
                    month: firstOfMonth(date),
                    recurringAnchorDay: anchorDayOf(settled),
                    updatedAt: now,
                })
                .where(eq(transactions.id, settled.id))
        );
    }
    if (Math.abs(settled.amount - write.amount) > AMOUNT_EPSILON) {
        yield* attempt("write", () =>
            db
                .update(transactions)
                .set({ amount: write.amount, amountUsd: null, updatedAt: now })
                .where(eq(transactions.id, settled.id))
        );
        yield* rememberRepriced(db, {
            currency: settled.currency,
            from: settled.amount,
            note: settled.note,
            to: write.amount,
        });
    }
    return settled.id;
});

type Filed = Extract<PendingWriteDecision, { kind: "file" | "merge" | "settle" }>;

const createEntry = Effect.fn("PendingWrites.createEntry")(function* createEntry(
    db: Database,
    write: PendingWrite,
    { account, autolog, categoryId, currency, logoCandidate, lookup, note }: Extract<Filed, { kind: "file" }>
) {
    const fee = yield* attemptSync("read", () =>
        usualCardFee(db, { account, categoryId, currency, income: write.income, merchant: note })
    );
    const id = yield* transactionsRepo.create(
        db,
        {
            accountId: account?.id ?? null,
            amount: write.amount,
            categoryId,
            currency,
            date: DateTime.toDate(DateTime.makeUnsafe(write.date)),
            details: null,
            fee,
            income: write.income,
            note,
        },
        { id: write.captureId ?? inboundEntryId(write.id) ?? undefined, logoCandidate }
    );
    if (lookup) {
        yield* queueEnrichment(db, id);
    }
    if (countsAsAutolog(autolog)) {
        yield* attempt("write", () => db.update(transactions).set({ unreviewed: true }).where(eq(transactions.id, id)));
    }
    return id;
});

const filedRow = Effect.fn("PendingWrites.filedRow")(function* filedRow(
    db: Database,
    write: PendingWrite,
    decision: Filed,
    now: Date
) {
    if (decision.kind === "merge") {
        return decision.txId;
    }
    if (decision.kind === "settle") {
        return yield* settleOccurrence(db, write, decision.occurrence, now);
    }
    return yield* createEntry(db, write, decision);
});

const fileDecision = Effect.fn("PendingWrites.fileDecision")(function* fileDecision(
    db: Database,
    write: PendingWrite,
    decision: Filed,
    batch: Pick<Batch, "ledger" | "usage">,
    now: Date
) {
    const at = now.getTime();
    const { card, key, source, wallet } = decision.filing;
    return yield* transaction(
        db,
        Effect.gen(function* file() {
            const txId = yield* filedRow(db, write, decision, now);
            const counted = decision.kind === "file" && countsAsAutolog(decision.autolog);
            const usage = counted ? yield* countAutologEntry(db, batch.usage, write.date) : batch.usage;
            const ledger = remember(batch.ledger, { at, date: write.date, id: write.id, key, source, txId }, at);
            yield* Meta.set(db, "pendingWriteLedger", ledger);
            if (wallet) {
                yield* rememberWalletEntry(db, txId, at, wallet.push);
            }
            if (card) {
                yield* rememberCard(db, card.text, write.date, card.waits ? txId : null);
            }
            return { ledger, usage };
        }),
        (cause) => new PendingWritesError({ cause, operation: "write" })
    );
});

const openPlans = (db: Database, now: Date) =>
    readPlans(db, now).map(({ plan, purchase, standing }) => ({
        currency: plan.currency,
        id: plan.id,
        installmentsTotal: standing.installmentsTotal,
        note: purchase?.note ?? "",
        rows: standing.rows.map(({ owed, remaining, row, status }) => ({
            owed,
            remaining,
            sequence: row.sequence,
            status,
        })),
    }));

const draftDebt = Effect.fn("PendingWrites.draftDebt")(function* draftDebt(
    db: Database,
    write: PendingWrite,
    found: NotificationDebt,
    ledger: LedgerEntry[],
    now: Date
) {
    if (alreadyApplied(ledger, write)) {
        return ledger;
    }
    const at = now.getTime();
    const plans = found.installment === null ? [] : yield* attemptSync("read", () => openPlans(db, now));
    const draft = { ...found, planId: matchInstallmentPlan(plans, found) };
    return yield* transaction(
        db,
        Effect.gen(function* file() {
            const drafts = yield* Meta.get(db, "notificationDebts");
            yield* Meta.set(db, "notificationDebts", [...drafts.filter((kept) => kept.id !== draft.id), draft]);
            const key = write.dedupeKey?.trim() || null;
            const next = remember(ledger, { at, date: write.date, id: write.id, key, txId: draft.id }, at);
            yield* Meta.set(db, "pendingWriteLedger", next);
            return next;
        }),
        (cause) => new PendingWritesError({ cause, operation: "write" })
    );
});

const isDismissedPurchase = (job: PendingWrite) => {
    if (dismissed.has(job.id)) {
        return true;
    }
    const key = job.dedupeKey?.trim();
    const dates = key ? dismissedPurchases.get(key) : undefined;
    return dates !== undefined && [...dates].some((date) => Math.abs(date - job.date) <= WALLET_DEDUPE_WINDOW_MS);
};

const rememberDismissedPurchases = (jobs: readonly PendingWrite[]) => {
    for (const job of jobs) {
        const key = job.dedupeKey?.trim();
        if (key && dismissed.has(job.id)) {
            rememberDismissedPurchase(key, job.date);
        }
    }
};

// Each pending write is recorded against its row in the same SQLite transaction as the insert, which collapses the
// queue's at-least-once delivery to exactly once.
export const applyPendingWrites = Effect.fn("PendingWrites.applyPendingWrites")(function* applyPendingWrites(
    db: Database,
    jobs: PendingWrite[],
    now: Date = new Date(),
    knownAccess?: AutologAccess,
    reads?: NotificationReads,
    captured?: ReadonlySet<string>
) {
    if (jobs.length === 0) {
        return NOTHING_DRAINED;
    }
    rememberDismissedPurchases(jobs);
    const at = now.getTime();
    let ledger = yield* readLedger(db);
    let applied = 0;
    let autologged = 0;
    const access = knownAccess ?? (yield* readAutologAccess(db));
    let usage = yield* readAutologUsage(db);

    // Exactly-once depends on this pending write seeing the ledger row the previous one's SQLite transaction
    // committed, so they must land one at a time.
    for (const queued of jobs) {
        if (isDismissedPurchase(queued)) {
            continue;
        }
        const debt = readDebt(queued, reads);
        if (debt) {
            yield* rememberNotification(
                db,
                { amountText: debt.amountText, at: queued.date, text: debt.text },
                WALLET_DEDUPE_WINDOW_MS
            );
            ledger = yield* draftDebt(db, queued, debt, ledger, now);
            continue;
        }
        const write = readNotification(queued, reads);
        if (queued.text) {
            yield* rememberNotification(
                db,
                { amountText: write?.amountText ?? null, at: queued.date, text: queued.text },
                WALLET_DEDUPE_WINDOW_MS
            );
        }
        if (!write) {
            continue;
        }
        if (yield* filedElsewhere(db, write)) {
            continue;
        }
        const decision = yield* decide(db, write, { access, captured, ledger, usage }, now);
        if (isDismissedPurchase(queued)) {
            continue;
        }
        if (decision.kind === "duplicate") {
            if (decision.relink) {
                const entry = { at, date: write.date, id: write.id, key: null, txId: decision.txId };
                ledger = remember(ledger, entry, at);
                yield* Meta.set(db, "pendingWriteLedger", ledger);
            }
            continue;
        }
        if (decision.kind === "drop") {
            // Dropping beats inventing a category the user never made.
            yield* Effect.logWarning("[outlayr] dropped a queued entry with no category");
            continue;
        }
        if (decision.kind === "hold") {
            // Parsed fields are final: the sheet and the settle re-read `text` with different notifications.
            const { text: _text, ...held } = write;
            usage = yield* holdAutologWrite(db, usage, held, write.date);
            continue;
        }
        ({ ledger, usage } = yield* fileDecision(db, write, decision, { ledger, usage }, now));
        if (decision.kind === "file") {
            filedFresh.set(write.id, { date: queued.date, key: queued.dedupeKey?.trim() });
            captureEntrySaved({ income: write.income, mode: "create", source: decision.autolog });
            autologged += autologExpenseCount(decision.autolog, write.income);
        }
        if (decision.kind === "merge" && decision.attach !== null) {
            const { attach, txId } = decision;
            const opened = yield* attemptSync("account", () => getAccountById(db, attach));
            if (opened) {
                yield* transactionsRepo.attachAccount(db, txId, opened, now);
            }
        }
        applied += 1;
    }

    return { applied, autologged } satisfies DrainResult;
});

// The intent's category (case-insensitive: Siri picks the casing), else where this merchant was filed last time.
const knownCategory = Effect.fn("PendingWrites.knownCategory")(function* knownCategory(
    db: Database,
    job: PendingWrite
) {
    if (job.categoryId) {
        const { categoryId } = job;
        const byId = yield* attempt("read", () =>
            db
                .select({ id: categories.id })
                .from(categories)
                .where(
                    and(eq(categories.id, categoryId), eq(categories.income, job.income), isNull(categories.deletedAt))
                )
                .limit(1)
        );
        if (byId[0]) {
            return byId[0].id;
        }
    }
    if (job.category) {
        const { category } = job;
        const named = yield* attempt("read", () =>
            db
                .select({ id: categories.id })
                .from(categories)
                .where(
                    and(
                        like(categories.name, category),
                        eq(categories.income, job.income),
                        isNull(categories.deletedAt)
                    )
                )
                .limit(1)
        );
        if (named[0]) {
            return named[0].id;
        }
    }

    const note = job.note.trim();
    if (note) {
        const seenBefore = yield* attempt("read", () =>
            db
                .select({ categoryId: transactions.categoryId })
                .from(transactions)
                .where(
                    and(
                        eq(filedNote, sql`lower(${note})`),
                        eq(transactions.income, job.income),
                        isNull(transactions.deletedAt)
                    )
                )
                .orderBy(desc(transactions.date))
                .limit(1)
        );
        const previous = seenBefore[0]?.categoryId;
        if (previous) {
            return previous;
        }
    }
    return null;
});

const firstCategory = Effect.fn("PendingWrites.firstCategory")(function* firstCategory(db: Database, income: boolean) {
    const fallback = yield* attempt("read", () =>
        db
            .select({ id: categories.id })
            .from(categories)
            .where(and(eq(categories.income, income), isNull(categories.parentId), isNull(categories.deletedAt)))
            .limit(1)
    );
    return fallback[0]?.id ?? null;
});

let draining: Deferred.Deferred<DrainResult, DrainFailure> | null = null;
let rerun = false;

// The settle pass is a drain for everyone waiting, but it never consumes `rerun`, so a join must not treat it as one.
let settlement: Deferred.Deferred<DrainResult, DrainFailure> | null = null;

// A switch keeps the drains shut until its reload: a pass claiming after the strict drain would commit into the old
// ledger, and the reload kills it before release, so the next launch files the same capture again.
let closed = false;

export const closeDrains = Effect.fn("PendingWrites.closeDrains")(function* closeDrains() {
    // Closed before the wait: a pass starting while it waits must not claim into the ledger being left.
    closed = true;
    for (let pass = draining; pass !== null; pass = draining) {
        yield* Deferred.await(pass).pipe(Effect.ignore);
    }
});

export function reopenDrains(): void {
    closed = false;
}

/** Check and close in one synchronous step, so two transitions can never both believe they own the gate. */
export function acquireDrains(): boolean {
    if (closed) {
        return false;
    }
    closed = true;
    return true;
}

// One drain at a time: `claimPendingWrites` re-returns an unreleased claim (crash recovery), so overlapping drains
// get the same jobs, both pass `alreadyApplied`, and insert twice. Mount and a cold launch's first "active" overlap.
// "join" settles on another caller's pass, so its callbacks run too; "own" waits one out so its own callbacks run.
export type DrainMode = "join" | "own";

export const drainPendingWrites = Effect.fn("PendingWrites.drainPendingWrites")(function* drainPendingWrites(
    db: Database,
    claim: () => ClaimedWrites,
    release: (claimed: ClaimedWrites) => void,
    reader?: NotificationReader,
    mode: DrainMode = "join"
) {
    // "own" is the strict pass a switch settles with: it runs past a close, where a "join" must not claim.
    if (closed && mode === "join") {
        return NOTHING_DRAINED;
    }
    if (mode === "own") {
        for (let pass = draining; pass !== null; pass = draining) {
            yield* Deferred.await(pass).pipe(Effect.ignore);
        }
    } else {
        // A settle never reads `rerun`, so a join that waited on one has to start its own pass.
        for (let pass = draining; pass !== null && pass === settlement; pass = draining) {
            yield* Deferred.await(pass).pipe(Effect.ignore);
        }
        if (closed) {
            return NOTHING_DRAINED;
        }
        if (draining !== null) {
            rerun = true;
            return yield* Deferred.await(draining);
        }
    }
    const pass = Deferred.makeUnsafe<DrainResult, DrainFailure>();
    draining = pass;
    return yield* Effect.gen(function* drainUntilSettled() {
        let applied = 0;
        let autologged = 0;
        do {
            rerun = false;
            const drained = yield* runDrain(db, claim, release, reader);
            applied += drained.applied;
            autologged += drained.autologged;
        } while (rerun);
        return { applied, autologged } satisfies DrainResult;
    }).pipe(
        Effect.onExit((exit) =>
            Effect.suspend(() => {
                draining = null;
                return Deferred.done(pass, exit);
            })
        ),
        Effect.uninterruptible
    );
});

type DrainFailure = Effect.Error<ReturnType<typeof runDrain>>;

// A settle chunk commits its filings before dropping its holds: a crash in that gap leaves held ids the ledger already
// has, and a retry would file them again once they aged out of it.
const reconcileHeldCaptures = Effect.fn("PendingWrites.reconcileHeldCaptures")(function* reconcileHeldCaptures(
    db: Database
) {
    const waiting = yield* readAutologWaiting(db);
    if (waiting.length === 0) {
        return waiting;
    }
    const filed = new Set((yield* readLedger(db)).map((entry) => entry.id));
    const kept = waiting.filter((write) => !filed.has(write.id));
    if (kept.length < waiting.length) {
        yield* writeAutologWaiting(db, kept);
    }
    return kept;
});

function settlesHeldPurchase(job: PendingWrite, waiting: readonly PendingWrite[]): boolean {
    const key = job.dedupeKey?.trim();
    if (!key) {
        return false;
    }
    return waiting.some((write) => {
        const held = write.dedupeKey?.trim();
        return held === key && Math.abs(write.date - job.date) <= WALLET_DEDUPE_WINDOW_MS;
    });
}

const runDrain = Effect.fn("PendingWrites.runDrain")(function* runDrain(
    db: Database,
    claim: () => ClaimedWrites,
    release: (claimed: ClaimedWrites) => void,
    reader?: NotificationReader
) {
    const waiting = yield* reconcileHeldCaptures(db);
    const claimed = yield* attemptSync("claim", claim);
    if (claimed.names.length === 0 && claimed.jobs.length === 0) {
        return NOTHING_DRAINED;
    }
    const held = new Set(waiting.map((write) => write.id));
    // A crash between the hold and the claim's release replays that capture; filing it now would enter it twice.
    const jobs: PendingWrite[] = [];
    const apart: PendingWrite[] = [];
    for (const job of claimed.jobs) {
        if (held.has(job.id)) {
            continue;
        }
        if (settlesHeldPurchase(job, waiting)) {
            apart.push(job);
        } else {
            jobs.push(job);
        }
    }
    if (apart.length > 0) {
        yield* writeAutologWaiting(db, [...waiting, ...apart]);
    }
    const access = yield* readAutologAccess(db);
    const reads = reader ? yield* reader(db, jobs) : undefined;
    const now = yield* DateTime.nowAsDate;
    const fresh = yield* applyPendingWrites(db, jobs, now, access, reads, claimed.captured);
    if (fresh.autologged > 0) {
        yield* Meta.set(db, "reviewPending", true);
    }
    yield* attemptSync("release", () => {
        release(claimed);
    });
    return fresh;
});

/**
 * Files the held captures the person picked and drops the rest. A drain must never release them by itself: a Pro
 * upgrade would otherwise enter every held charge at once and rewrite balances nobody reviewed.
 */
export const settleHeldCaptures = Effect.fn("PendingWrites.settleHeldCaptures")(function* settleHeldCaptures(
    db: Database,
    { add, shown }: { add: ReadonlySet<string>; shown: ReadonlySet<string> },
    reader?: NotificationReader,
    discard?: (writes: readonly PendingWrite[]) => void
) {
    if (closed) {
        return NOTHING_DRAINED;
    }
    for (let pass = draining; pass !== null; pass = draining) {
        yield* Deferred.await(pass).pipe(Effect.ignore);
    }
    // Re-checked after the wait: a ledger switch during it leaves no pass to join, and this one must not claim.
    if (closed) {
        return NOTHING_DRAINED;
    }
    const pass = Deferred.makeUnsafe<DrainResult, DrainFailure>();
    draining = pass;
    settlement = pass;
    return yield* Effect.gen(function* settle() {
        yield* reconcileHeldCaptures(db);
        const access = yield* readAutologAccess(db);
        if (access !== "open") {
            return NOTHING_DRAINED;
        }
        const waiting = yield* readAutologWaiting(db);
        const chosen = waiting
            .filter((write) => shown.has(write.id) && add.has(write.id))
            .sort((a, b) => a.date - b.date);
        const reads = reader && chosen.length > 0 ? yield* reader(db, chosen) : undefined;
        const now = yield* DateTime.nowAsDate;
        let applied = 0;
        let autologged = 0;
        let stopped = false;
        for (let start = 0; start < chosen.length; start += SETTLE_CHUNK) {
            // Access can close under the sheet; the rest stay held for a later choice.
            if ((yield* readAutologAccess(db)) !== "open") {
                stopped = true;
                break;
            }
            const chunk = chosen.slice(start, start + SETTLE_CHUNK);
            const filed = yield* applyPendingWrites(db, chunk, now, "open", reads);
            applied += filed.applied;
            autologged += filed.autologged;
            const ids = new Set(chunk.map((write) => write.id));
            yield* writeAutologWaiting(
                db,
                (yield* readAutologWaiting(db)).filter((write) => !ids.has(write.id))
            );
        }
        if (!stopped && (yield* readAutologAccess(db)) === "open") {
            const waitingNow = yield* readAutologWaiting(db);
            const dropped = waitingNow.filter((write) => shown.has(write.id) && !add.has(write.id));
            // Dismissed before the drop: a replayed claim would otherwise file a capture the person skipped.
            discard?.(dropped);
            for (const write of dropped) {
                dismissPendingWrite(write.id);
                const key = write.dedupeKey?.trim();
                if (key) {
                    restoreDismissedPurchase(key, write.date);
                }
            }
            yield* writeAutologWaiting(
                db,
                waitingNow.filter((write) => !shown.has(write.id))
            );
        }
        if (applied > 0) {
            yield* Meta.set(db, "reviewPending", true);
        }
        return { applied, autologged } satisfies DrainResult;
    }).pipe(
        Effect.onExit((exit) =>
            Effect.suspend(() => {
                draining = null;
                settlement = null;
                return Deferred.done(pass, exit);
            })
        ),
        Effect.uninterruptible
    );
});
