import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { frozenUsd } from "@outlayr/money/canonical-usd";
import { decimalsFor, isPickableCurrency } from "@outlayr/money/currency";
import { DAY_MS, dayStart, isoDay, monthWindow, wall, wallMidnight } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import type { BudgetsDoc, CategoriesDoc, MainBudgetDoc } from "./_generated/docs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import budgetsTable from "./_generated/tables/budgets";
import categoriesTable from "./_generated/tables/categories";
import mainBudgetTable from "./_generated/tables/mainBudget";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import {
    createId,
    handleErrors,
    localDayInstant,
    managementError,
    requirePro,
    validateArtwork,
    writeRates,
} from "./lib/mcpManagement";
import { MAX_AMOUNT } from "./lib/sanitizeLimits";
import { seqCounter } from "./lib/syncGuards";
import { createAccount, logTransfer, updateAccount } from "./mcpAccountFunctions";
import { fold, MCP_DEVICE_ID } from "./mcpEntries";
import { createGoal, listGoals, updateGoal } from "./mcpGoalFunctions";
import { budgetStatusOf, setting, zoneOffset } from "./mcpLedger.impl";
import spec from "./mcpManagement.spec";
import { listMerchantRules, removeMerchantRule, searchMerchants, setMerchantRule } from "./mcpMerchantFunctions";

const categoryRows = Effect.fn("McpManagement.categoryRows")(function* categoryRows(userId: string) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table(categoriesTable)
        .index("by_user_and_seq", (q) => q.eq("userId", userId))
        .collect();
});

const categoryView = (row: CategoriesDoc) => ({
    color: row.color,
    emoji: row.emoji,
    icon: row.icon,
    id: row.localId,
    kind: row.income ? ("income" as const) : ("expense" as const),
    name: row.name,
    parentId: row.parentId,
    version: row.seq,
});

const listCategories = FunctionImpl.make(spec, "listCategories", ({ kind, user }) =>
    categoryRows(user.userId).pipe(
        Effect.map((rows) => ({
            categories: rows
                .filter((row) => row.deletedAt === null && (kind === undefined || row.income === (kind === "income")))
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map(categoryView),
        })),
        Effect.orDie
    )
);

function categoryProblem(
    rows: readonly CategoriesDoc[],
    id: string,
    name: string | null,
    income: boolean,
    parentId: string | null
) {
    if (name !== null && (name.length === 0 || name.length > 120)) {
        return "Category names must have 1 to 120 characters.";
    }
    if (parentId !== null) {
        const parent = rows.find((row) => row.localId === parentId);
        if (!parent || parent.localId === id || parent.income !== income || parent.parentId !== null) {
            return "Choose a top-level parent category of the same kind.";
        }
        if (rows.some((row) => row.parentId === id)) {
            return "A category with subcategories must stay at the top level.";
        }
    }
    if (
        name !== null &&
        rows.some(
            (row) =>
                row.localId !== id &&
                row.income === income &&
                row.parentId === parentId &&
                row.name !== null &&
                fold(row.name) === fold(name)
        )
    ) {
        return "A category with that name already exists under this parent.";
    }
    return null;
}

function nextSortOrder(rows: readonly CategoriesDoc[], income: boolean, parentId: string | null) {
    return rows.reduce(
        (next, row) => (row.income === income && row.parentId === parentId ? Math.max(next, row.sortOrder + 1) : next),
        0
    );
}

const createCategory = FunctionImpl.make(spec, "createCategory", (args) =>
    Effect.gen(function* run() {
        const {
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const name = args.name.trim();
        const parentId = args.parentId ?? null;
        const income = args.kind === "income";
        const { color = null, emoji = null, icon = null } = args;
        const artworkError = validateArtwork({ color, emoji, icon });
        if (artworkError) {
            return yield* artworkError;
        }
        if (icon !== null && emoji !== null) {
            return yield* managementError("Choose either an icon or an emoji.");
        }
        const input = [name, args.kind, parentId];
        const artwork = color !== null || emoji !== null || icon !== null ? [color, emoji, icon] : [];
        const id = yield* createId(userId, "category", args.idempotencyKey, [...input, ...artwork]);
        const rows = yield* categoryRows(userId);
        const existing = rows.find((row) => row.localId === id);
        if (existing) {
            return existing.deletedAt === null
                ? categoryView(existing)
                : yield* managementError("This category was deleted.");
        }
        const live = rows.filter((row) => row.deletedAt === null);
        if (live.length >= 5000) {
            return yield* managementError("Remove a category before adding another.");
        }
        const problem = categoryProblem(live, id, name, income, parentId);
        if (problem !== null) {
            return yield* managementError(problem);
        }
        const now = yield* Clock.currentTimeMillis;
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        yield* writer.table(categoriesTable).insert({
            color,
            customName: true,
            dateCreated: now,
            deletedAt: null,
            deviceId: MCP_DEVICE_ID,
            emoji,
            icon,
            income,
            localId: id,
            name,
            parentId,
            seq: counter.nextSeq,
            sortOrder: nextSortOrder(live, income, parentId),
            updatedAt: now,
            userId,
        });
        yield* counter.advanceTo(counter.nextSeq + 1);
        return { color, emoji, icon, id, kind: args.kind, name, parentId, version: counter.nextSeq };
    }).pipe(handleErrors, Effect.orDie)
);

const updateCategory = FunctionImpl.make(spec, "updateCategory", (args) =>
    Effect.gen(function* run() {
        const {
            categoryId,
            expectedVersion,
            patch,
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const live = (yield* categoryRows(userId)).filter((row) => row.deletedAt === null);
        const row = live.find((item) => item.localId === categoryId);
        if (!row) {
            return yield* managementError("Category not found.");
        }
        if (row.seq !== expectedVersion) {
            return yield* managementError("Category changed. Read its current version and try again.");
        }
        const name = patch.name === undefined ? row.name : patch.name.trim();
        const parentId = patch.parentId === undefined ? row.parentId : patch.parentId;
        const artworkError = validateArtwork(patch);
        if (artworkError) {
            return yield* artworkError;
        }
        if (patch.icon != null && patch.emoji != null) {
            return yield* managementError("Choose either an icon or an emoji.");
        }
        const color = patch.color === undefined ? row.color : patch.color;
        const defaultIcon = patch.emoji == null ? row.icon : null;
        const defaultEmoji = patch.icon == null ? row.emoji : null;
        const icon = patch.icon === undefined ? defaultIcon : patch.icon;
        const emoji = patch.emoji === undefined ? defaultEmoji : patch.emoji;
        if (
            name === row.name &&
            parentId === row.parentId &&
            color === row.color &&
            icon === row.icon &&
            emoji === row.emoji
        ) {
            return categoryView(row);
        }
        const moved = name !== row.name || parentId !== row.parentId;
        const problem = moved ? categoryProblem(live, categoryId, name, row.income, parentId) : null;
        if (problem !== null) {
            return yield* managementError(problem);
        }
        const counter = yield* seqCounter(userId);
        const now = yield* Clock.currentTimeMillis;
        const writer = yield* DatabaseWriter;
        const change = {
            color,
            emoji,
            icon,
            deviceId: MCP_DEVICE_ID,
            name,
            parentId,
            seq: counter.nextSeq,
            updatedAt: Math.max(now, row.updatedAt + 1),
            customName: name === row.name ? row.customName : true,
            sortOrder: parentId === row.parentId ? row.sortOrder : nextSortOrder(live, row.income, parentId),
        };
        yield* writer.table(categoriesTable).patch(row._id, change);
        yield* counter.advanceTo(counter.nextSeq + 1);
        yield* scheduleBudgetAlertCheck(userId);
        return categoryView({ ...row, ...change });
    }).pipe(handleErrors, Effect.orDie)
);

const budgetRows = Effect.fn("McpManagement.budgetRows")(function* budgetRows(userId: string) {
    const reader = yield* DatabaseReader;
    const [overall, categories] = yield* Effect.all(
        [
            reader
                .table(mainBudgetTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(budgetsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    return { categories, overall };
});

const savedBudget = Effect.fn("McpManagement.savedBudget")(function* savedBudget(userId: string, id: string) {
    const { categories, currency, overall } = yield* budgetStatusOf(userId, id);
    if (overall?.id === id) {
        return { ...overall, categoryId: null, currency, scope: "overall" as const };
    }
    const category = categories.find((row) => row.id === id);
    if (!category) {
        return yield* managementError("Budget not found.");
    }
    const { category: _category, subcategories: _subcategories, ...standing } = category;
    return { ...standing, currency, scope: "category" as const };
});

const budgetAnchor = Effect.fn("McpManagement.budgetAnchor")(function* budgetAnchor(
    userId: string,
    now: number,
    type: number,
    requested: string | undefined
) {
    const offsetAt = yield* zoneOffset(userId, now);
    if (requested !== undefined) {
        const instant = wallMidnight(requested);
        if (!Number.isFinite(instant) || isoDay(instant, 0) !== requested || requested < "1900-01-01") {
            return yield* managementError("Use a start date in YYYY-MM-DD form on or after 1900-01-01.");
        }
        if (requested > isoDay(now, offsetAt(now))) {
            return yield* managementError("Use a start date no later than today.");
        }
        const anchor = localDayInstant(requested, offsetAt);
        if (anchor === undefined) {
            return yield* managementError("The start date does not exist in the ledger time zone.");
        }
        return anchor;
    }
    const today = wall(now, offsetAt(now));
    if (type === BUDGET_TYPE.month) {
        const day = Number(yield* setting(userId, "firstDayOfMonth")) || 1;
        return monthWindow(now, offsetAt, Math.min(28, Math.max(1, day)), 0).start;
    }
    if (type === BUDGET_TYPE.week) {
        const day = Math.min(7, Math.max(1, Number(yield* setting(userId, "firstWeekday")) || 1));
        const back = (today.getUTCDay() - (day - 1) + 7) % 7;
        return dayStart(wallMidnight(isoDay(now, offsetAt(now))) - back * DAY_MS, offsetAt);
    }
    const anchor =
        type === BUDGET_TYPE.year ? Date.UTC(today.getUTCFullYear(), 0, 1) : wallMidnight(isoDay(now, offsetAt(now)));
    return dayStart(anchor, offsetAt);
});

const budgetLimit = Effect.fn("McpManagement.budgetLimit")(function* budgetLimit(
    amount: number,
    code: string,
    anchor: number
) {
    const currency = code.trim().toUpperCase();
    if (!isPickableCurrency(currency)) {
        return yield* managementError("Use a supported currency code.");
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
        return yield* managementError("Use a positive budget amount within the ledger limit.");
    }
    const rounded = roundMoney(amount, decimalsFor(currency));
    if (rounded <= 0) {
        return yield* managementError("Use a positive budget amount within the ledger limit.");
    }
    const lookup = yield* writeRates();
    const rateDate = DateTime.toDate(DateTime.makeUnsafe(anchor));
    const { amountUsd } = yield* frozenUsd(lookup, rounded, currency, rateDate);
    return { amount: rounded, amountUsd, currency };
});

const createBudget = FunctionImpl.make(spec, "createBudget", (args) =>
    Effect.gen(function* run() {
        const {
            user: { userId },
            categoryId,
            scope,
        } = args;
        yield* requirePro(userId);
        if (!Number.isFinite(args.amount)) {
            return yield* managementError("Use a finite budget amount.");
        }
        const id = yield* createId(userId, "budget", args.idempotencyKey, [
            scope,
            categoryId ?? null,
            args.amount,
            args.currency.trim().toUpperCase(),
            args.period,
            args.rollover,
            args.startDate ?? null,
        ]);
        const { categories, overall } = yield* budgetRows(userId);
        const existing = [...overall, ...categories].find((row) => row.localId === id);
        const type = BUDGET_TYPE[args.period];
        const now = yield* Clock.currentTimeMillis;
        if (existing) {
            if (existing.deletedAt !== null) {
                return yield* managementError("This budget was deleted.");
            }
            return yield* savedBudget(userId, id);
        }
        if (scope === "category") {
            const category = (yield* categoryRows(userId)).find((row) => row.localId === categoryId);
            if (!category || category.deletedAt !== null || category.income) {
                return yield* managementError("Choose an existing expense category.");
            }
            if (categories.some((row) => row.deletedAt === null && row.categoryId === categoryId)) {
                return yield* managementError("This category already has a budget.");
            }
        } else if (categoryId !== undefined || overall.some((row) => row.deletedAt === null)) {
            return yield* managementError("An overall budget has no category and only one can be active.");
        }
        const startDate = yield* budgetAnchor(userId, now, type, args.startDate);
        const limit = yield* budgetLimit(args.amount, args.currency, startDate);
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        const row = {
            ...limit,
            dateCreated: now,
            deletedAt: null,
            deviceId: MCP_DEVICE_ID,
            green: false,
            localId: id,
            name: null,
            rollover: args.rollover,
            seq: counter.nextSeq,
            startDate,
            type,
            updatedAt: now,
            userId,
        };
        yield* scope === "category"
            ? writer.table(budgetsTable).insert({ ...row, categoryId: categoryId ?? null })
            : writer.table(mainBudgetTable).insert(row);
        yield* counter.advanceTo(counter.nextSeq + 1);
        yield* scheduleBudgetAlertCheck(userId);
        return yield* savedBudget(userId, id);
    }).pipe(handleErrors, Effect.orDie)
);

const changeBudget = Effect.fn("McpManagement.changeBudget")(function* changeBudget(
    userId: string,
    row: BudgetsDoc | MainBudgetDoc,
    patch: typeof import("./mcpManagement").UpdateBudgetInput.patch.Type,
    now: number
) {
    const type = patch.period === undefined ? row.type : BUDGET_TYPE[patch.period];
    const reanchor = patch.startDate !== undefined || type !== row.type;
    const startDate = reanchor ? yield* budgetAnchor(userId, now, type, patch.startDate) : row.startDate;
    // A null currency means the ledger currency when the budget was set, which today's setting may not be.
    const legacy = (row.currency ?? null) === null;
    const revalue = patch.amount !== undefined || patch.currency !== undefined || (reanchor && !legacy);
    const limit = revalue
        ? yield* budgetLimit(
              patch.amount ?? row.amount,
              patch.currency ?? row.currency ?? (yield* setting(userId, "currency")) ?? "USD",
              startDate ?? now
          )
        : {};
    return { ...limit, rollover: patch.rollover ?? row.rollover, startDate, type };
});

const updateBudget = FunctionImpl.make(spec, "updateBudget", (args) =>
    Effect.gen(function* run() {
        const {
            budgetId,
            expectedVersion,
            patch,
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const { categories, overall } = yield* budgetRows(userId);
        const category = categories.find((row) => row.deletedAt === null && row.localId === budgetId);
        const main = overall.find((row) => row.deletedAt === null && row.localId === budgetId);
        const row = category ?? main;
        if (!row) {
            return yield* managementError("Budget not found.");
        }
        if (row.seq !== expectedVersion) {
            return yield* managementError("Budget changed. Read its current version and try again.");
        }
        if (Object.keys(patch).length === 0) {
            return yield* savedBudget(userId, budgetId);
        }
        const now = yield* Clock.currentTimeMillis;
        const change = yield* changeBudget(userId, row, patch, now);
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        const update = {
            ...change,
            deviceId: MCP_DEVICE_ID,
            seq: counter.nextSeq,
            updatedAt: Math.max(now, row.updatedAt + 1),
        };
        if (category) {
            yield* writer.table(budgetsTable).patch(category._id, update);
        } else if (main) {
            yield* writer.table(mainBudgetTable).patch(main._id, update);
        }
        yield* counter.advanceTo(counter.nextSeq + 1);
        yield* scheduleBudgetAlertCheck(userId);
        return yield* savedBudget(userId, budgetId);
    }).pipe(handleErrors, Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(createCategory),
    Layer.provide(updateCategory),
    Layer.provide(listCategories),
    Layer.provide(createAccount),
    Layer.provide(updateAccount),
    Layer.provide(logTransfer),
    Layer.provide(createBudget),
    Layer.provide(updateBudget),
    Layer.provide(listGoals),
    Layer.provide(createGoal),
    Layer.provide(updateGoal),
    Layer.provide(searchMerchants),
    Layer.provide(listMerchantRules),
    Layer.provide(removeMerchantRule),
    Layer.provide(setMerchantRule),
    GroupImpl.finalize
);
