import { isUsdValued } from "@outlayr/money/currency";
import {
    accountBalances as accountBalancesFrom,
    budgetStatus as budgetStatusFrom,
    recentTransactions as recentTransactionsFrom,
    spendingSummary as spendingSummaryFrom,
    upcomingCharges as upcomingChargesFrom,
} from "@outlayr/money/ledger-view";
import {
    DAY_MS,
    fixedOffset,
    dayStart,
    isoDay,
    monthWindow,
    utcDayStart,
    utcOffsetOf,
    wallMidnight,
    zoneOffsets,
} from "@outlayr/money/ledger-zone";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { partsByEntry, rowsWithin } from "@outlayr/money/split";
import { transactionsToCsv } from "@outlayr/money/transaction-csv";
import type { ExportableTransaction } from "@outlayr/money/transaction-csv";
import { buildRateTable } from "@outlayr/money/valuation";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import type { TransactionTagsDoc } from "./_generated/docs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import { DatabaseReader } from "./_generated/services";
import accountsTable from "./_generated/tables/accounts";
import appMetaTable from "./_generated/tables/appMeta";
import budgetsTable from "./_generated/tables/budgets";
import categoriesTable from "./_generated/tables/categories";
import exchangeRatesTable from "./_generated/tables/exchangeRates";
import installmentPlansTable from "./_generated/tables/installmentPlans";
import mainBudgetTable from "./_generated/tables/mainBudget";
import outsideMovesTable from "./_generated/tables/outsideMoves";
import outsidePaymentsTable from "./_generated/tables/outsidePayments";
import tagsTable from "./_generated/tables/tags";
import transactionsTable from "./_generated/tables/transactions";
import transactionSplitsTable from "./_generated/tables/transactionSplits";
import transactionTagsTable from "./_generated/tables/transactionTags";
import transfersTable from "./_generated/tables/transfers";
import { dieAsConvexError } from "./lib/convexError";
import { tagKey } from "./mcpEntries";
import { EXPORT_ROW_LIMIT, InvalidExportRange, SCAN_WINDOW } from "./mcpLedger";
import spec from "./mcpLedger.spec";

export const setting = Effect.fn("McpLedger.setting")(function* setting(userId: string, key: string) {
    const reader = yield* DatabaseReader;
    const row = yield* reader
        .table(appMetaTable)
        .get("by_user_and_key", userId, key)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    return row?.value ?? null;
});

export const storedZone = Effect.fn("McpLedger.storedZone")(function* storedZone(userId: string) {
    const timeZone = yield* setting(userId, "timeZone");
    return timeZone === null ? null : zoneOffsets(timeZone);
});

export const zoneOffset = Effect.fn("McpLedger.zoneOffset")(function* zoneOffset(userId: string, now: number) {
    const zone = yield* storedZone(userId);
    if (zone !== null) {
        return zone;
    }
    const reader = yield* DatabaseReader;
    const latest = yield* reader
        .table(transactionsTable)
        .index(
            "by_user_and_deletedAt_and_date",
            (q) => q.eq("userId", userId).eq("deletedAt", null).lte("date", now),
            "desc"
        )
        .first();
    return fixedOffset(Option.match(latest, { onNone: () => 0, onSome: (row) => utcOffsetOf(row.day) }));
});

export const ratesIn = Effect.fn("McpLedger.ratesIn")(function* ratesIn(...codes: string[]) {
    const reader = yield* DatabaseReader;
    const requested = new Set(codes);
    // Any entry can be in a pegged coin, whatever the accounts hold, so VES always brings its P2P rows.
    const p2pTypes = requested.has(P2P_QUOTE) ? Object.values(P2P_RATE_TYPES) : [];
    const indices = [...requested].filter((code) => !isUsdValued(code));
    const [rows, p2pRows] = yield* Effect.all(
        [
            Effect.all(
                indices.map((code) =>
                    reader
                        .table(exchangeRatesTable)
                        .index("by_quote_and_rateType_and_date", (q) => q.eq("quote", code).eq("rateType", "official"))
                        .collect()
                ),
                { concurrency: "unbounded" }
            ),
            Effect.all(
                p2pTypes.map((rateType) =>
                    reader
                        .table(exchangeRatesTable)
                        .index("by_quote_and_rateType_and_date", (q) =>
                            q.eq("quote", P2P_QUOTE).eq("rateType", rateType)
                        )
                        .collect()
                ),
                { concurrency: "unbounded" }
            ),
        ],
        { concurrency: "unbounded" }
    );
    return buildRateTable(rows.flat(), p2pRows.flat());
});

const lookup = <Row, E>(read: (localId: string) => Effect.Effect<Row | null, E>, localIds: readonly string[]) =>
    Effect.all(
        [...new Set(localIds)].map((localId) => read(localId)),
        { concurrency: "unbounded" }
    ).pipe(Effect.map((rows) => rows.filter((row): row is Row => row !== null)));

export const recentTransactionsOf = Effect.fn("McpLedger.recentTransactions")(function* recentTransactions(
    userId: string,
    { limit }: { readonly limit?: number | undefined } = {}
) {
    const reader = yield* DatabaseReader;
    const timeZone = yield* setting(userId, "timeZone");
    const now = yield* Clock.currentTimeMillis;
    const transactions = yield* reader
        .table(transactionsTable)
        .index("by_user_and_seq", (q) => q.eq("userId", userId), "desc")
        .take(SCAN_WINDOW);
    const shown = new Set(
        recentTransactionsFrom({ accounts: [], categories: [], transactions }, { limit, now, timeZone }).map(
            (row) => row.id
        )
    );
    const picked = transactions.filter((row) => shown.has(row.localId));
    const readCategories = (localId: string) =>
        reader
            .table(categoriesTable)
            .get("by_user_and_localId", userId, localId)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    const readAccounts = (localId: string) =>
        reader
            .table(accountsTable)
            .get("by_user_and_localId", userId, localId)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    const [categories, accounts] = yield* Effect.all(
        [
            lookup(
                readCategories,
                picked.flatMap((row) => (row.categoryId ? [row.categoryId] : []))
            ),
            lookup(
                readAccounts,
                picked.flatMap((row) => (row.accountId ? [row.accountId] : []))
            ),
        ],
        { concurrency: "unbounded" }
    );
    const rows = recentTransactionsFrom({ accounts, categories, transactions: picked }, { limit, now, timeZone });
    const seqById = new Map(picked.map((row) => [row.localId, row.seq]));
    return rows.map((row) => ({ ...row, version: seqById.get(row.id) ?? 0 }));
}, Effect.orDie);

const MAX_SEARCH_LIMIT = 200;
const DEFAULT_SEARCH_LIMIT = 50;

const categoryScope = (categories: readonly { localId: string; parentId: string | null }[], root: string) => {
    const ids = new Set([root]);
    let grew = true;
    while (grew) {
        grew = false;
        for (const row of categories) {
            if (row.parentId !== null && ids.has(row.parentId) && !ids.has(row.localId)) {
                ids.add(row.localId);
                grew = true;
            }
        }
    }
    return ids;
};

export const searchTransactionsOf = Effect.fn("McpLedger.searchTransactions")(function* searchTransactions(
    userId: string,
    {
        accountId,
        categoryId,
        cursor,
        from,
        kind,
        limit,
        maxAmount,
        minAmount,
        query,
        tag,
        to,
    }: {
        readonly accountId?: string | undefined;
        readonly categoryId?: string | undefined;
        readonly cursor?: string | undefined;
        readonly from?: string | undefined;
        readonly kind?: "expense" | "income" | undefined;
        readonly limit?: number | undefined;
        readonly maxAmount?: number | undefined;
        readonly minAmount?: number | undefined;
        readonly query?: string | undefined;
        readonly tag?: string | undefined;
        readonly to?: string | undefined;
    } = {}
) {
    const reader = yield* DatabaseReader;
    const timeZone = yield* setting(userId, "timeZone");
    const zone = timeZone === null ? null : zoneOffsets(timeZone);
    const numItems = Number.isFinite(limit)
        ? Math.max(1, Math.min(MAX_SEARCH_LIMIT, Math.trunc(limit ?? DEFAULT_SEARCH_LIMIT)))
        : DEFAULT_SEARCH_LIMIT;
    const [categories, accounts, tags] = yield* Effect.all(
        [
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(accountsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(tagsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    const liveTags = tags.filter((row) => row.deletedAt === null && row.name !== "");
    const tagNames = new Map(liveTags.map((row) => [row.localId, row.name]));
    const wantedTag = tag === undefined ? null : tagKey(tag);
    const tagId = wantedTag === null ? null : (liveTags.find((row) => tagKey(row.name) === wantedTag)?.localId ?? null);
    const categoryIds = categoryId === undefined ? null : categoryScope(categories, categoryId);
    const categoryNames = new Map(categories.map((row) => [row.localId, row.name]));
    const accountNames = new Map(accounts.map((row) => [row.localId, row.name]));
    const term = query?.trim().toLowerCase() ?? "";
    const fromMs = from === undefined ? Number.NaN : Date.parse(from);
    const toMs = to === undefined ? Number.NaN : Date.parse(to);
    const { page, isDone, continueCursor } = yield* reader
        .table(transactionsTable)
        .index(
            "by_user_and_deletedAt_and_date",
            (q) => {
                const live = q.eq("userId", userId).eq("deletedAt", null);
                // A day slack either side covers any zone offset; the exact day check runs per row below.
                const after = Number.isNaN(fromMs) ? live : live.gte("date", fromMs - DAY_MS);
                return Number.isNaN(toMs) ? after : after.lt("date", toMs + 2 * DAY_MS);
            },
            "desc"
        )
        .paginate({ cursor: cursor ?? null, numItems });
    const pageLinks: readonly (readonly TransactionTagsDoc[])[] = yield* Effect.all(
        page.map((row) =>
            reader
                .table(transactionTagsTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .collect()
        ),
        { concurrency: "unbounded" }
    );
    const linksByEntry = new Map(page.map((row, index) => [row.localId, pageLinks[index] ?? []]));
    const entries = page.flatMap((row) => {
        const date = isoDay(row.day, utcOffsetOf(row.day, zone?.(row.day)));
        if (term !== "" && !row.note.toLowerCase().includes(term)) {
            return [];
        }
        if (categoryIds !== null && (row.categoryId === null || !categoryIds.has(row.categoryId))) {
            return [];
        }
        if (accountId !== undefined && row.accountId !== accountId) {
            return [];
        }
        if (from !== undefined && date < from) {
            return [];
        }
        if (to !== undefined && date > to) {
            return [];
        }
        const amount = Math.abs(row.amount);
        if (minAmount !== undefined && amount < minAmount) {
            return [];
        }
        if (maxAmount !== undefined && amount > maxAmount) {
            return [];
        }
        if (kind !== undefined && row.income !== (kind === "income")) {
            return [];
        }
        const links = linksByEntry.get(row.localId) ?? [];
        if (tagId === null && tag !== undefined) {
            return [];
        }
        if (tagId !== null && !links.some((link) => link.deletedAt === null && link.tagId === tagId)) {
            return [];
        }
        const entryTags = links
            .filter((link) => link.deletedAt === null && tagNames.has(link.tagId))
            .map((link) => tagNames.get(link.tagId) ?? "")
            .toSorted((a, b) => tagKey(a).localeCompare(tagKey(b)));
        return [
            {
                account: row.accountId ? (accountNames.get(row.accountId) ?? null) : null,
                accountId: row.accountId ?? null,
                amount: row.amount,
                category: row.categoryId ? (categoryNames.get(row.categoryId) ?? null) : null,
                categoryId: row.categoryId,
                currency: row.currency,
                date,
                id: row.localId,
                kind: row.income ? ("income" as const) : ("expense" as const),
                note: row.note,
                tags: entryTags,
                version: row.seq,
            },
        ];
    });
    return { entries, nextCursor: isDone ? null : continueCursor };
}, Effect.orDie);

const ledgerClock = Effect.fn("McpLedger.ledgerClock")(function* ledgerClock(userId: string) {
    const now = yield* Clock.currentTimeMillis;
    return { now, offsetAt: yield* zoneOffset(userId, now) };
});

export const spendingSummaryOf = Effect.fn("McpLedger.spendingSummary")(function* spendingSummary(
    userId: string,
    { monthsAgo = 0 }: { readonly monthsAgo?: number | undefined } = {}
) {
    const reader = yield* DatabaseReader;
    const currency = (yield* setting(userId, "currency")) ?? "USD";
    const firstDayOfMonth = Number(yield* setting(userId, "firstDayOfMonth")) || 1;
    const clock = yield* ledgerClock(userId);
    const window = monthWindow(clock.now, clock.offsetAt, firstDayOfMonth, Math.max(0, Math.trunc(monthsAgo)));
    const [transactions, transactionSplits, categories, rates] = yield* Effect.all(
        [
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_date", (q) =>
                    q
                        .eq("userId", userId)
                        .eq("deletedAt", null)
                        .gte("date", utcDayStart(window.start))
                        .lt("date", utcDayStart(window.end - 1) + DAY_MS)
                )
                .collect(),
            reader
                .table(transactionSplitsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            ratesIn(currency),
        ],
        { concurrency: "unbounded" }
    );
    return spendingSummaryFrom(
        { categories, transactionSplits, transactions },
        { currency, firstDayOfMonth, timeZone: null },
        rates,
        clock,
        monthsAgo
    );
}, Effect.orDie);

const trendMonths = (months: number | undefined) =>
    Number.isFinite(months) ? Math.max(1, Math.min(24, Math.trunc(months ?? 6))) : 6;

export const spendingTrendOf = Effect.fn("McpLedger.spendingTrend")(function* spendingTrend(
    userId: string,
    { categoryId, months }: { readonly categoryId?: string | undefined; readonly months?: number | undefined } = {}
) {
    const reader = yield* DatabaseReader;
    const currency = (yield* setting(userId, "currency")) ?? "USD";
    const firstDayOfMonth = Number(yield* setting(userId, "firstDayOfMonth")) || 1;
    const clock = yield* ledgerClock(userId);
    const count = trendMonths(months);
    const oldest = monthWindow(clock.now, clock.offsetAt, firstDayOfMonth, count - 1);
    const newest = monthWindow(clock.now, clock.offsetAt, firstDayOfMonth, 0);
    const [transactions, transactionSplits, categories, rates] = yield* Effect.all(
        [
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_date", (q) =>
                    q
                        .eq("userId", userId)
                        .eq("deletedAt", null)
                        .gte("date", utcDayStart(oldest.start))
                        .lt("date", utcDayStart(newest.end - 1) + DAY_MS)
                )
                .collect(),
            reader
                .table(transactionSplitsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            ratesIn(currency),
        ],
        { concurrency: "unbounded" }
    );
    const scope =
        categoryId === undefined
            ? null
            : categoryScope(
                  categories.filter((row) => row.deletedAt === null),
                  categoryId
              );
    const scoped =
        scope === null
            ? transactions
            : rowsWithin(
                  transactions,
                  partsByEntry(transactionSplits),
                  (row) => row.localId,
                  (id) => id !== null && scope.has(id)
              );
    const monthsOf = [];
    for (let monthsAgo = count - 1; monthsAgo >= 0; monthsAgo -= 1) {
        const view = spendingSummaryFrom(
            // `scoped` already holds only the parts in scope.
            { categories, transactionSplits: [], transactions: scoped },
            { currency, firstDayOfMonth, timeZone: null },
            rates,
            clock,
            monthsAgo
        );
        monthsOf.push({ earned: view.income, month: view.from.slice(0, 7), spent: view.spent });
    }
    return { currency, months: monthsOf };
}, Effect.orDie);

const historyMonths = (months: number | undefined) =>
    Number.isFinite(months) ? Math.max(1, Math.min(24, Math.trunc(months ?? 12))) : 12;

export const netWorthHistoryOf = Effect.fn("McpLedger.netWorthHistory")(function* netWorthHistory(
    userId: string,
    { months }: { readonly months?: number | undefined } = {}
) {
    const reader = yield* DatabaseReader;
    const currency = (yield* setting(userId, "currency")) ?? "USD";
    const firstDayOfMonth = Number(yield* setting(userId, "firstDayOfMonth")) || 1;
    const clock = yield* ledgerClock(userId);
    const count = historyMonths(months);
    const [accounts, transactions, transfers, installmentPlans, outsidePayments, outsideMoves] = yield* Effect.all(
        [
            reader
                .table(accountsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_date", (q) => q.eq("userId", userId).eq("deletedAt", null))
                .collect(),
            reader
                .table(transfersTable)
                .index("by_user_and_deletedAt_and_date", (q) => q.eq("userId", userId).eq("deletedAt", null))
                .collect(),
            reader
                .table(installmentPlansTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(outsidePaymentsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(outsideMovesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    const rates = yield* ratesIn(
        currency,
        ...accounts.filter((row) => row.deletedAt === null).map((row) => row.currency)
    );
    const books = { accounts, installmentPlans, outsideMoves, outsidePayments, transactions, transfers };
    const monthsOf = [];
    for (let monthsAgo = count - 1; monthsAgo >= 0; monthsAgo -= 1) {
        const window = monthWindow(clock.now, clock.offsetAt, firstDayOfMonth, monthsAgo);
        const now = monthsAgo === 0 ? clock.now : window.end - 1;
        const day = isoDay(now, clock.offsetAt(now));
        // Like the app's net worth chart, a past month leaves out an account opened after it.
        const opened =
            monthsAgo === 0
                ? accounts
                : accounts.filter(
                      (row) =>
                          row.initialBalance === 0 ||
                          isoDay(row.initialBalanceDate, clock.offsetAt(row.initialBalanceDate)) <= day
                  );
        const view = accountBalancesFrom({ ...books, accounts: opened }, currency, rates, {
            now,
            offsetAt: clock.offsetAt,
        });
        monthsOf.push({
            exact: view.accounts.every((row) => row.exact),
            month: window.from.slice(0, 7),
            net: view.net,
            owed: view.owed,
            owned: view.owned,
        });
    }
    return { currency, months: monthsOf };
}, Effect.orDie);

export const accountBalancesOf = Effect.fn("McpLedger.accountBalances")(function* accountBalances(userId: string) {
    const reader = yield* DatabaseReader;
    const currency = (yield* setting(userId, "currency")) ?? "USD";
    const clock = yield* ledgerClock(userId);
    const [accounts, transactions, transfers, installmentPlans, outsidePayments, outsideMoves] = yield* Effect.all(
        [
            reader
                .table(accountsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_date", (q) =>
                    q.eq("userId", userId).eq("deletedAt", null).lte("date", clock.now)
                )
                .collect(),
            reader
                .table(transfersTable)
                .index("by_user_and_deletedAt_and_date", (q) =>
                    q.eq("userId", userId).eq("deletedAt", null).lte("date", clock.now)
                )
                .collect(),
            reader
                .table(installmentPlansTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(outsidePaymentsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(outsideMovesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    const rates = yield* ratesIn(
        currency,
        ...accounts.filter((row) => row.deletedAt === null).map((row) => row.currency)
    );
    const balances = accountBalancesFrom(
        { accounts, installmentPlans, outsideMoves, outsidePayments, transactions, transfers },
        currency,
        rates,
        clock
    );
    const versions = new Map(accounts.map((row) => [row.localId, row.seq]));
    return {
        ...balances,
        accounts: balances.accounts.map((account) => ({ ...account, version: versions.get(account.id) ?? 0 })),
    };
}, Effect.orDie);

export const budgetStatusOf = Effect.fn("McpLedger.budgetStatus")(function* budgetStatus(
    userId: string,
    budgetId?: string
) {
    const reader = yield* DatabaseReader;
    const currency = (yield* setting(userId, "currency")) ?? "USD";
    const clock = yield* ledgerClock(userId);
    const [mainBudget, budgets, transactions, transactionSplits, categories, rates] = yield* Effect.all(
        [
            reader
                .table(mainBudgetTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(budgetsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_date", (q) =>
                    q.eq("userId", userId).eq("deletedAt", null).lte("date", clock.now)
                )
                .collect(),
            reader
                .table(transactionSplitsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            ratesIn(currency),
        ],
        { concurrency: "unbounded" }
    );
    return budgetStatusFrom(
        {
            budgets: budgetId === undefined ? budgets : budgets.filter((row) => row.localId === budgetId),
            categories,
            mainBudget: budgetId === undefined ? mainBudget : mainBudget.filter((row) => row.localId === budgetId),
            transactionSplits,
            transactions,
        },
        currency,
        rates,
        clock
    );
}, Effect.orDie);

export const upcomingChargesOf = Effect.fn("McpLedger.upcomingCharges")(function* upcomingCharges(userId: string) {
    const reader = yield* DatabaseReader;
    const currency = (yield* setting(userId, "currency")) ?? "USD";
    const clock = yield* ledgerClock(userId);
    const [recurring, future, categories, rates] = yield* Effect.all(
        [
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_recurringType", (q) =>
                    q.eq("userId", userId).eq("deletedAt", null).gt("recurringType", RECURRING_TYPE.none)
                )
                .collect(),
            reader
                .table(transactionsTable)
                .index("by_user_and_deletedAt_and_date", (q) =>
                    q.eq("userId", userId).eq("deletedAt", null).gt("date", clock.now)
                )
                .collect(),
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            ratesIn(currency),
        ],
        { concurrency: "unbounded" }
    );
    // A future recurring entry is in both reads.
    const transactions = [...new Map([...recurring, ...future].map((row) => [row._id, row])).values()];
    return upcomingChargesFrom({ categories, transactions }, currency, rates, clock);
}, Effect.orDie);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const EXPORT_SLACK = 500;

const validDay = (day: string) =>
    ISO_DAY.test(day) && !Number.isNaN(Date.parse(day)) && new Date(Date.parse(day)).toISOString().slice(0, 10) === day;

export const exportCsvOf = Effect.fn("McpLedger.exportCsv")(function* exportCsv(
    userId: string,
    { from, to }: { readonly from: string; readonly to: string },
    limit = EXPORT_ROW_LIMIT
) {
    const low = from.trim();
    const high = to.trim();
    if (!validDay(low) || !validDay(high) || low > high) {
        return yield* new InvalidExportRange({ message: "Use YYYY-MM-DD dates with from on or before to." });
    }
    const reader = yield* DatabaseReader;
    const timeZone = yield* setting(userId, "timeZone");
    const zone = timeZone === null ? null : zoneOffsets(timeZone);
    const ledgerCurrency = (yield* setting(userId, "currency")) ?? "USD";
    const fromMs = Date.parse(low);
    const toMs = Date.parse(high);
    const startMs = zone === null ? fromMs - DAY_MS : dayStart(wallMidnight(low), zone);
    const endMs = zone === null ? toMs + 2 * DAY_MS : dayStart(wallMidnight(high) + DAY_MS, zone);
    const [categories, rows] = yield* Effect.all(
        [
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(transactionsTable)
                .index(
                    "by_user_and_deletedAt_and_date",
                    (q) => q.eq("userId", userId).eq("deletedAt", null).gte("date", startMs).lt("date", endMs),
                    "desc"
                )
                .take(zone === null ? limit + 1 + EXPORT_SLACK : limit + 1),
        ],
        { concurrency: "unbounded" }
    );
    const categoryNames = new Map(
        categories.filter((row) => row.deletedAt === null).map((row) => [row.localId, row.name])
    );
    const matched: ExportableTransaction[] = rows.flatMap((row) => {
        const day = isoDay(row.day, utcOffsetOf(row.day, zone?.(row.day)));
        if (day < low || day > high) {
            return [];
        }
        return [
            {
                amount: row.amount,
                categoryName: row.categoryId ? (categoryNames.get(row.categoryId) ?? null) : null,
                currency: row.currency,
                date: new Date(row.date),
                exchangeRate: row.exchangeRate ?? null,
                exchangeRateType: row.exchangeRateType ?? null,
                income: row.income,
                note: row.note,
            },
        ];
    });
    const picked = matched.slice(0, limit);
    return {
        csv: transactionsToCsv(picked, ledgerCurrency),
        rows: picked.length,
        truncated: matched.length > limit,
    };
});

const recentTransactions = FunctionImpl.make(spec, "recentTransactions", ({ user, ...args }) =>
    recentTransactionsOf(user.userId, args)
);

const spendingSummary = FunctionImpl.make(spec, "spendingSummary", ({ user, ...args }) =>
    spendingSummaryOf(user.userId, args)
);

const accountBalances = FunctionImpl.make(spec, "accountBalances", ({ user }) =>
    accountBalancesOf(user.userId).pipe(
        Effect.map((view) => ({
            ...view,
            accounts: view.accounts.map(({ exactInOwnCurrency: _own, ...account }) => account),
        }))
    )
);

const budgetStatus = FunctionImpl.make(spec, "budgetStatus", ({ user }) => budgetStatusOf(user.userId));

const upcomingCharges = FunctionImpl.make(spec, "upcomingCharges", ({ user }) => upcomingChargesOf(user.userId));

const searchTransactions = FunctionImpl.make(spec, "searchTransactions", ({ user, ...args }) =>
    searchTransactionsOf(user.userId, args)
);

const exportCsv = FunctionImpl.make(spec, "exportCsv", ({ user, ...args }) =>
    exportCsvOf(user.userId, args).pipe(Effect.catchTags({ InvalidExportRange: dieAsConvexError }), Effect.orDie)
);

const spendingTrend = FunctionImpl.make(spec, "spendingTrend", ({ user, ...args }) =>
    spendingTrendOf(user.userId, args)
);

const netWorthHistory = FunctionImpl.make(spec, "netWorthHistory", ({ user, ...args }) =>
    netWorthHistoryOf(user.userId, args)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(recentTransactions),
    Layer.provide(spendingSummary),
    Layer.provide(accountBalances),
    Layer.provide(budgetStatus),
    Layer.provide(upcomingCharges),
    Layer.provide(searchTransactions),
    Layer.provide(exportCsv),
    Layer.provide(spendingTrend),
    Layer.provide(netWorthHistory),
    GroupImpl.finalize
);
