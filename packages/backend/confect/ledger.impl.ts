import { isUsdValued } from "@outlayr/money/currency";
import { parseFavourites } from "@outlayr/money/favourite-currencies";
import { LEDGER_SETTING_KEYS } from "@outlayr/money/ledger-view";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import type { MarketRateType } from "@outlayr/money/rates";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import { DatabaseReader, QueryCtx } from "./_generated/services";
import accountsTable from "./_generated/tables/accounts";
import appMetaTable from "./_generated/tables/appMeta";
import budgetPlansTable from "./_generated/tables/budgetPlans";
import budgetsTable from "./_generated/tables/budgets";
import categoriesTable from "./_generated/tables/categories";
import exchangeRatesTable from "./_generated/tables/exchangeRates";
import installmentAllocationsTable from "./_generated/tables/installmentAllocations";
import installmentPlansTable from "./_generated/tables/installmentPlans";
import installmentsTable from "./_generated/tables/installments";
import mainBudgetTable from "./_generated/tables/mainBudget";
import outsideMovesTable from "./_generated/tables/outsideMoves";
import outsidePaymentsTable from "./_generated/tables/outsidePayments";
import savingsGoalsTable from "./_generated/tables/savingsGoals";
import tagsTable from "./_generated/tables/tags";
import transactionsTable from "./_generated/tables/transactions";
import transactionTagsTable from "./_generated/tables/transactionTags";
import transfersTable from "./_generated/tables/transfers";
import spec from "./ledger.spec";
import { requireUserId } from "./lib/auth";
import { dieAsConvexError } from "./lib/convexError";
import { requirePro } from "./revenuecat";

const syncedUser = Effect.fn("Ledger.syncedUser")(
    function* syncedUser() {
        const ctx = yield* QueryCtx;
        const userId = yield* requireUserId(ctx);
        yield* requirePro(ctx, userId);
        return userId;
    },
    Effect.catchTags({ ProRequired: dieAsConvexError, Unauthenticated: dieAsConvexError })
);

const accountsQuery = FunctionImpl.make(spec, "accounts", () =>
    Effect.gen(function* accounts() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(accountsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const budgetPlansQuery = FunctionImpl.make(spec, "budgetPlans", () =>
    Effect.gen(function* budgetPlans() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(budgetPlansTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const budgetsQuery = FunctionImpl.make(spec, "budgets", () =>
    Effect.gen(function* budgets() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(budgetsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const categoriesQuery = FunctionImpl.make(spec, "categories", () =>
    Effect.gen(function* categories() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(categoriesTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const installmentsQuery = FunctionImpl.make(spec, "installments", () =>
    Effect.gen(function* installments() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(installmentsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const installmentAllocationsQuery = FunctionImpl.make(spec, "installmentAllocations", () =>
    Effect.gen(function* installmentAllocations() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(installmentAllocationsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const savingsGoalsQuery = FunctionImpl.make(spec, "savingsGoals", () =>
    Effect.gen(function* savingsGoals() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(savingsGoalsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const installmentPlansQuery = FunctionImpl.make(spec, "installmentPlans", () =>
    Effect.gen(function* installmentPlans() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(installmentPlansTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const mainBudgetQuery = FunctionImpl.make(spec, "mainBudget", () =>
    Effect.gen(function* mainBudget() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(mainBudgetTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const outsideMovesQuery = FunctionImpl.make(spec, "outsideMoves", () =>
    Effect.gen(function* outsideMoves() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(outsideMovesTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const outsidePaymentsQuery = FunctionImpl.make(spec, "outsidePayments", () =>
    Effect.gen(function* outsidePayments() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(outsidePaymentsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const transactionsQuery = FunctionImpl.make(spec, "transactions", ({ paginationOpts }) =>
    Effect.gen(function* transactions() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(transactionsTable)
            .index("by_user_and_deletedAt_and_date", (q) => q.eq("userId", userId).eq("deletedAt", null))
            .paginate(paginationOpts);
    }).pipe(Effect.orDie)
);

const transfersQuery = FunctionImpl.make(spec, "transfers", ({ paginationOpts }) =>
    Effect.gen(function* transfers() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(transfersTable)
            .index("by_user_and_deletedAt_and_date", (q) => q.eq("userId", userId).eq("deletedAt", null))
            .paginate(paginationOpts);
    }).pipe(Effect.orDie)
);

const tagsQuery = FunctionImpl.make(spec, "tags", () =>
    Effect.gen(function* tags() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(tagsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
    }).pipe(Effect.orDie)
);

const transactionTagsQuery = FunctionImpl.make(spec, "transactionTags", ({ paginationOpts }) =>
    Effect.gen(function* transactionTags() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        return yield* reader
            .table(transactionTagsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .paginate(paginationOpts);
    }).pipe(Effect.orDie)
);

const appMetaQuery = FunctionImpl.make(spec, "appMeta", () =>
    Effect.gen(function* appMeta() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        const rows = yield* Effect.all(
            LEDGER_SETTING_KEYS.map((key) =>
                reader
                    .table(appMetaTable)
                    .get("by_user_and_key", userId, key)
                    .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }))
            ),
            { concurrency: "unbounded" }
        );
        return rows.filter((row) => row !== null);
    }).pipe(Effect.orDie)
);

const exchangeRatesQuery = FunctionImpl.make(spec, "exchangeRates", () =>
    Effect.gen(function* exchangeRates() {
        const userId = yield* syncedUser();
        const reader = yield* DatabaseReader;
        const setting = (key: string) =>
            reader
                .table(appMetaTable)
                .get("by_user_and_key", userId, key)
                .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
        const [currency, favourites, accounts] = yield* Effect.all(
            [
                setting("currency"),
                setting("favouriteCurrencies"),
                reader
                    .table(accountsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
            ],
            { concurrency: "unbounded" }
        );
        const quoted = new Set([
            currency?.value ?? "USD",
            ...parseFavourites(favourites?.value ?? null),
            ...accounts.filter((row) => row.deletedAt === null).map((row) => row.currency),
        ]);
        const pairs: { quote: string; rateType: MarketRateType }[] = [...quoted]
            .filter((quote) => !isUsdValued(quote))
            .map((quote) => ({ quote, rateType: "official" as const }));
        // Any entry can be in a pegged coin, whatever the accounts hold, so VES always brings its P2P rows.
        if (quoted.has(P2P_QUOTE)) {
            for (const rateType of Object.values(P2P_RATE_TYPES)) {
                pairs.push({ quote: P2P_QUOTE, rateType });
            }
        }
        const rows = yield* Effect.all(
            pairs.map(({ quote, rateType }) =>
                reader
                    .table(exchangeRatesTable)
                    .index("by_quote_and_rateType_and_date", (q) => q.eq("quote", quote).eq("rateType", rateType))
                    .collect()
            ),
            { concurrency: "unbounded" }
        );
        return rows.flat();
    }).pipe(Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(transactionsQuery),
    Layer.provide(transfersQuery),
    Layer.provide(appMetaQuery),
    Layer.provide(exchangeRatesQuery),
    Layer.provide(accountsQuery),
    Layer.provide(budgetPlansQuery),
    Layer.provide(budgetsQuery),
    Layer.provide(categoriesQuery),
    Layer.provide(installmentPlansQuery),
    Layer.provide(installmentsQuery),
    Layer.provide(installmentAllocationsQuery),
    Layer.provide(savingsGoalsQuery),
    Layer.provide(mainBudgetQuery),
    Layer.provide(outsideMovesQuery),
    Layer.provide(outsidePaymentsQuery),
    Layer.provide(tagsQuery),
    Layer.provide(transactionTagsQuery),
    GroupImpl.finalize
);
