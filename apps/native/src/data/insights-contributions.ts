import { allocationsFor } from "@outlayr/money/split";
import { valueDatedRowsIn } from "@outlayr/money/valuation";
import { and, isNull, lte } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { categories, transactions } from "@/db/schema";
import type { InsightsContribution } from "@/domain/insights";

import type { SpendDb } from "./budget-spent";
import { livePartsQuery, partsByEntryIn } from "./splits-core";
import { NO_VALUATION } from "./valuation-source";
import type { Valuation } from "./valuation-source";

export class InsightsError extends Schema.TaggedError<InsightsError>()("InsightsError", {
    cause: Schema.Defect(),
    currency: Schema.String,
}) {
    override get message(): string {
        return `Loading the contributions valued in ${this.currency} failed`;
    }
}

export type LedgerContribution = InsightsContribution & { id: string };

export interface ContributionLedger {
    /** One row per entry, so counts, lookups and category-blind sums read these. */
    entries: LedgerContribution[];
    /** One row per part, sharing an id: only the totals by category read these. */
    rows: LedgerContribution[];
    /** An entry's whole valued amount, which the Ledger's rows look up by id. */
    wholeById: ReadonlyMap<string, number>;
}

// The reactive hook builds this same query itself and this async form feeds the tests, so keep them in step.
export const loadContributionLedger = Effect.fn("Insights.loadContributionLedger")(function* loadContributionLedger(
    db: SpendDb,
    now: Date,
    valuation: Valuation = NO_VALUATION
) {
    const [rows, categoryRows, partRows] = yield* Effect.all(
        [
            Effect.tryPromise({
                catch: (cause) => new InsightsError({ cause, currency: valuation.displayCurrency }),
                try: () =>
                    db
                        .select({
                            amount: transactions.amount,
                            amountUsd: transactions.amountUsd,
                            categoryId: transactions.categoryId,
                            currency: transactions.currency,
                            date: transactions.date,
                            exchangeRate: transactions.exchangeRate,
                            exchangeRateType: transactions.exchangeRateType,
                            id: transactions.id,
                            income: transactions.income,
                        })
                        .from(transactions)
                        .where(and(isNull(transactions.deletedAt), lte(transactions.date, now))),
            }),
            Effect.tryPromise({
                catch: (cause) => new InsightsError({ cause, currency: valuation.displayCurrency }),
                try: () =>
                    db
                        .select({ deletedAt: categories.deletedAt, id: categories.id, parentId: categories.parentId })
                        .from(categories),
            }),
            Effect.tryPromise({
                catch: (cause) => new InsightsError({ cause, currency: valuation.displayCurrency }),
                try: () => livePartsQuery(db),
            }),
        ],
        { concurrency: "unbounded" }
    );

    const parents = new Map(categoryRows.map((row) => [row.id, row.parentId]));
    const liveCategories = new Set(categoryRows.filter((row) => row.deletedAt === null).map((row) => row.id));
    const parts = partsByEntryIn(partRows, liveCategories);
    const valued = valueDatedRowsIn(rows, valuation.displayCurrency, valuation.rates);
    const wholeById = new Map(rows.map((row, index) => [row.id, valued[index] ?? 0]));

    const entries: LedgerContribution[] = rows.map((row, index) => ({
        // `amount` is the valued amount from here down, not the row's stored one.
        amount: valued[index] ?? 0,
        categoryId: row.categoryId,
        date: row.date,
        id: row.id,
        income: row.income,
        parentId: row.categoryId ? (parents.get(row.categoryId) ?? null) : null,
    }));

    const expanded: LedgerContribution[] = rows.flatMap((row, index) => {
        const whole = { amount: valued[index] ?? 0, categoryId: row.categoryId };
        return allocationsFor(whole, parts.get(row.id) ?? []).map(({ amount, categoryId }) => ({
            amount,
            categoryId,
            date: row.date,
            id: row.id,
            income: row.income,
            parentId: categoryId ? (parents.get(categoryId) ?? null) : null,
        }));
    });

    return { entries, rows: expanded, wholeById };
});

export const loadContributions = Effect.fn("Insights.loadContributions")(function* loadContributions(
    db: SpendDb,
    now: Date,
    valuation: Valuation = NO_VALUATION
) {
    return (yield* loadContributionLedger(db, now, valuation)).rows;
});
