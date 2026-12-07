import { isBalanced, partsByEntry, rowsWithin } from "@outlayr/money/split";
import type { Allocation, PartsByEntry, StoredPart } from "@outlayr/money/split";
import { and, asc, eq, exists, inArray, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { SpendDb } from "@/data/budget-spent";
import type { Database } from "@/db/client";
import { transactionSplits, transactions } from "@/db/schema";
import { newId } from "@/domain/ids";

/** Failed, never written: the row and its parts would state different amounts to every category total. */
export class UnbalancedSplitError extends Schema.TaggedError<UnbalancedSplitError>()("UnbalancedSplitError", {
    allocated: Schema.Number,
    total: Schema.Number,
}) {
    override get message(): string {
        return `Split allocates ${this.allocated} of ${this.total}`;
    }
}

const SplitsOperation = Schema.Literals(["clear", "write"]);

export class SplitsError extends Schema.TaggedError<SplitsError>()("SplitsError", {
    cause: Schema.Defect(),
    operation: SplitsOperation,
}) {
    override get message(): string {
        return `Splits ${this.operation} failed`;
    }
}

const query = <A>(operation: typeof SplitsOperation.Type, run: () => PromiseLike<A>) =>
    Effect.tryPromise({ catch: (cause) => new SplitsError({ cause, operation }), try: run });

export function splitsForQuery(db: Database, transactionId: string) {
    return db
        .select({
            amount: transactionSplits.amount,
            categoryId: transactionSplits.categoryId,
            id: transactionSplits.id,
        })
        .from(transactionSplits)
        .where(and(eq(transactionSplits.transactionId, transactionId), isNull(transactionSplits.deletedAt)))
        .orderBy(asc(transactionSplits.sortOrder));
}

/** Every live part at once, for the totals that attribute an entry's amount to its categories. */
export function livePartsQuery(db: SpendDb) {
    return db
        .select({
            amount: transactionSplits.amount,
            categoryId: transactionSplits.categoryId,
            transactionId: transactionSplits.transactionId,
        })
        .from(transactionSplits)
        .where(isNull(transactionSplits.deletedAt));
}

/** A part filed under a deleted category has no category left to credit. */
export function partsByEntryIn(
    rows: readonly StoredPart[],
    categoriesWithId: { has: (id: string) => boolean }
): PartsByEntry {
    return partsByEntry(
        rows.map((row) => ({
            ...row,
            categoryId: row.categoryId !== null && categoriesWithId.has(row.categoryId) ? row.categoryId : null,
        }))
    );
}

/** Matches an entry whose own category is not in scope but a live part of it is. */
export function partInScope(db: SpendDb, categoryIds: readonly string[]): SQL {
    return exists(
        db
            .select({ one: sql<number>`1` })
            .from(transactionSplits)
            .where(
                and(
                    eq(transactionSplits.transactionId, transactions.id),
                    isNull(transactionSplits.deletedAt),
                    inArray(transactionSplits.categoryId, [...categoryIds])
                )
            )
    );
}

interface ScopedRow {
    amount: number;
    amountUsd?: number | null;
    categoryId: string | null;
    id: string;
    lent: number;
}

/**
 * One row per entry with only the amount in scope, its `lent` raised by the rest so the row still says what was paid.
 */
export function categoryScopedRows<Row extends ScopedRow>(
    rows: readonly Row[],
    parts: PartsByEntry,
    categoryIds: readonly string[]
): Row[] {
    const scope = new Set(categoryIds);
    const wholeById = new Map(rows.map((row) => [row.id, row]));
    return rowsWithin(
        rows,
        parts,
        (row) => row.id,
        (categoryId) => categoryId !== null && scope.has(categoryId)
    ).map((row) => {
        const whole = wholeById.get(row.id);
        return whole === undefined ? row : { ...row, lent: row.lent + (whole.amount - row.amount) };
    });
}

export const splitsRepo = {
    /** A live split under a tombstoned entry would keep feeding its categories forever. */
    clearForTransactions: Effect.fn("Splits.clearForTransactions")(function* clearForTransactions(
        db: Database,
        transactionIds: readonly string[]
    ) {
        if (transactionIds.length === 0) {
            return;
        }
        const now = yield* DateTime.nowAsDate;
        yield* query("clear", () =>
            db
                .update(transactionSplits)
                .set({ deletedAt: now, updatedAt: now })
                .where(
                    and(
                        inArray(transactionSplits.transactionId, [...transactionIds]),
                        isNull(transactionSplits.deletedAt)
                    )
                )
        );
    }),
    /**
     * Rewritten wholesale, not diffed like tags: a split's parts have no identity worth keeping. No rows means the
     * entry is attributed wholly to its own `categoryId`.
     */
    writeSplit: Effect.fn("Splits.writeSplit")(function* writeSplit(
        db: Database,
        transactionId: string,
        total: number,
        allocations: readonly Allocation[],
        decimals: number
    ) {
        if (allocations.length > 0 && !isBalanced(total, allocations, decimals)) {
            const allocated = allocations.reduce((sum, one) => sum + one.amount, 0);
            return yield* new UnbalancedSplitError({ allocated, total });
        }
        const now = yield* DateTime.nowAsDate;
        yield* query("write", () =>
            db
                .update(transactionSplits)
                .set({ deletedAt: now, updatedAt: now })
                .where(and(eq(transactionSplits.transactionId, transactionId), isNull(transactionSplits.deletedAt)))
        );
        if (allocations.length === 0) {
            return;
        }
        yield* query("write", () =>
            db.insert(transactionSplits).values(
                allocations.map((allocation, index) => ({
                    amount: allocation.amount,
                    categoryId: allocation.categoryId,
                    deletedAt: null,
                    id: newId(),
                    sortOrder: index,
                    transactionId,
                    updatedAt: now,
                }))
            )
        );
    }),
};
