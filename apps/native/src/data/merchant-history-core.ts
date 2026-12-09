import { merchantKey } from "@outlayr/money/merchant-key";
import { and, desc, eq, inArray, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { Database } from "@/db/client";
import { accounts, transactions } from "@/db/schema";
import { rememberedCategory } from "@/domain/merchant-history";
import type { HistoricalEntry } from "@/domain/merchant-history";

import { LOG_COLUMNS } from "./transactions-core";

export class MerchantHistoryError extends Schema.TaggedError<MerchantHistoryError>()("MerchantHistoryError", {
    cause: Schema.Defect(),
    income: Schema.Boolean,
}) {
    override get message(): string {
        return `Merchant history lookup failed for ${this.income ? "income" : "expense"}`;
    }
}

// A recency window, not a `LIKE`: `merchantKey` folds diacritics and punctuation and SQLite can't, so a text match
// would miss "Panadería" for "panaderia". The match runs in JS.
export const HISTORY_WINDOW = 500;

// An income on a person is a sale on credit, not a merchant; an expense on one keeps the shop in its note.
const notASale = or(eq(transactions.income, false), isNull(accounts.kind), ne(accounts.kind, "person"));

// Scoped to `income`: a refund from a shop filed under an expense category must not answer with it.
export const rememberedCategoryFor = Effect.fn("MerchantHistory.rememberedCategoryFor")(function* rememberedCategoryFor(
    db: Database,
    key: string,
    income: boolean
) {
    if (key === "") {
        return null;
    }

    const rows = yield* Effect.tryPromise({
        catch: (cause) => new MerchantHistoryError({ cause, income }),
        try: () =>
            db
                .select({ categoryId: transactions.categoryId, date: transactions.date, note: transactions.note })
                .from(transactions)
                .leftJoin(accounts, eq(accounts.id, transactions.accountId))
                .where(
                    and(
                        eq(transactions.income, income),
                        isNotNull(transactions.categoryId),
                        isNull(transactions.deletedAt),
                        isNull(transactions.feeForId),
                        isNull(transactions.installmentId),
                        isNull(transactions.transferId),
                        ne(transactions.note, ""),
                        notASale
                    )
                )
                .orderBy(desc(transactions.date))
                .limit(HISTORY_WINDOW),
    });

    const entries: HistoricalEntry[] = [];
    for (const row of rows) {
        if (row.categoryId == null) {
            continue;
        }
        entries.push({ categoryId: row.categoryId, date: row.date.getTime(), note: row.note });
    }
    return rememberedCategory(entries, key);
});

export const RECENT_MERCHANT_WINDOW = 200;

export interface MerchantNoteRow {
    note: string;
}

export function recentMerchantNotesQuery(db: Database, income: boolean) {
    return db
        .select({ note: transactions.note })
        .from(transactions)
        .leftJoin(accounts, eq(accounts.id, transactions.accountId))
        .where(
            and(
                eq(transactions.income, income),
                isNull(transactions.deletedAt),
                isNull(transactions.feeForId),
                isNull(transactions.installmentId),
                isNull(transactions.transferId),
                ne(transactions.note, ""),
                notASale
            )
        )
        .orderBy(desc(transactions.date))
        .limit(RECENT_MERCHANT_WINDOW);
}

/** A window wide enough that the entries a detail pane lists were read, before the fold narrows them. */
export const MERCHANT_DETAIL_WINDOW = 300;
export const MERCHANT_DETAIL_LIMIT = 5;

export interface MerchantDetailCriteria {
    excludeId: string;
    income: boolean;
    nowMs: number;
}

// `merchantKey` folds diacritics, which SQLite cannot, so the window is read whole and matched in JS.
// Card fees come on top of the window, or an entry at its edge would list without its own.
export function merchantDetailQuery(db: Database, criteria: MerchantDetailCriteria) {
    const window = db
        .select({ id: transactions.id })
        .from(transactions)
        .where(
            and(
                eq(transactions.income, criteria.income),
                isNull(transactions.deletedAt),
                lte(transactions.date, new Date(criteria.nowMs)),
                ne(transactions.id, criteria.excludeId),
                ne(transactions.note, ""),
                isNull(transactions.transferId),
                isNull(transactions.feeForId)
            )
        )
        .orderBy(desc(transactions.day), desc(transactions.date))
        .limit(MERCHANT_DETAIL_WINDOW);
    return db
        .select(LOG_COLUMNS)
        .from(transactions)
        .where(
            and(
                isNull(transactions.deletedAt),
                or(inArray(transactions.id, window), inArray(transactions.feeForId, window))
            )
        )
        .orderBy(desc(transactions.day), desc(transactions.date));
}

/** The matches, then their card fees, for `foldFees`. */
export function merchantDetailRows<Row extends { feeForId: string | null; id: string; note: string }>(
    rows: readonly Row[],
    key: string,
    excludeId: string,
    limit = MERCHANT_DETAIL_LIMIT
): Row[] {
    const matches: Row[] = [];
    for (const row of rows) {
        if (row.feeForId !== null || row.id === excludeId || merchantKey(row.note) !== key) {
            continue;
        }
        matches.push(row);
        if (matches.length === limit) {
            break;
        }
    }
    const ids = new Set(matches.map((row) => row.id));
    return [...matches, ...rows.filter((row) => row.feeForId !== null && ids.has(row.feeForId))];
}

// Folded on `merchantKey` for the same reason as the category lookup; the spelling kept is the most recent.
export function recentMerchants(rows: readonly MerchantNoteRow[], limit: number): string[] {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const row of rows) {
        const key = merchantKey(row.note);
        if (key === "" || seen.has(key)) {
            continue;
        }
        seen.add(key);
        names.push(row.note.trim());
        if (names.length === limit) {
            break;
        }
    }
    return names;
}
