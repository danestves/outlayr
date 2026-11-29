import { FunctionImpl } from "@confect/server";
import { frozenUsd } from "@outlayr/money/canonical-usd";
import { decimalsFor } from "@outlayr/money/currency";
import { fromWall, isoDay, wallMidnight, wallNoon } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import { goalProgress, isPayoffPlan } from "@outlayr/money/savings-goal";
import { valueExactIn } from "@outlayr/money/valuation";
import type { RateTable } from "@outlayr/money/valuation";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";

import type { SavingsGoalsDoc } from "./_generated/docs";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import { createId, handleErrors, managementError, requirePro, writeRates } from "./lib/mcpManagement";
import { MAX_AMOUNT } from "./lib/sanitizeLimits";
import { seqCounter } from "./lib/syncGuards";
import { MCP_DEVICE_ID } from "./mcpEntries";
import { accountBalancesOf, ratesIn, zoneOffset } from "./mcpLedger.impl";
import spec from "./mcpManagement.spec";

const MAX_ACTIVE_GOALS = 500;

type Account = Effect.Success<ReturnType<typeof accountBalancesOf>>["accounts"][number];
type GoalRow = Omit<SavingsGoalsDoc, "_id" | "_creationTime">;

const goalRows = Effect.fn("McpGoals.rows")(function* goalRows(userId: string) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table("savingsGoals")
        .index("by_user_and_seq", (q) => q.eq("userId", userId))
        .collect();
});

const dayAt = (instant: number, offsetAt: OffsetAt) => new Date(wallMidnight(isoDay(instant, offsetAt(instant))));

function goalView(row: GoalRow, account: Account | undefined, rates: RateTable, now: number, offsetAt: OffsetAt) {
    const dateKey = isoDay(now, 0);
    const sourceRate = account && rates.get(account.currency, dateKey);
    const amountUsd = account && sourceRate ? account.balance / sourceRate : null;
    const balance = account
        ? valueExactIn({ amount: account.balance, amountUsd, currency: account.currency, dateKey }, row.currency, rates)
        : null;
    const payoff = isPayoffPlan(row);
    // `exact` also covers conversion into the main currency, which a goal never needs.
    const exact = balance !== null && account?.exactInOwnCurrency === true;
    const span =
        row.targetDate === null
            ? undefined
            : {
                  now: dayAt(now, offsetAt),
                  startAmount: row.startAmount ?? 0,
                  startDate: dayAt(row.dateCreated, offsetAt),
                  targetDate: dayAt(row.targetDate, offsetAt),
              };
    const progress =
        exact && balance !== null && (!payoff || span !== undefined)
            ? goalProgress(balance, row.targetAmount, span, decimalsFor(row.currency))
            : null;
    const standing = progress?.standing;
    const onPace = standing ? standing.onPace || standing.against > 0 : null;
    return {
        accountId: row.accountId,
        accountName: account?.name ?? null,
        balance,
        currency: row.currency,
        exact,
        id: row.localId,
        kind: payoff ? ("payoff" as const) : ("savings" as const),
        monthlyPace: progress?.pace?.perMonth ?? null,
        name: row.name,
        onTrack: progress?.reached ? true : onPace,
        progress: progress?.fraction ?? null,
        remaining: progress?.remaining ?? null,
        startAmount: row.startAmount ?? 0,
        targetAmount: row.targetAmount,
        targetDate: row.targetDate === null ? null : isoDay(row.targetDate, offsetAt(row.targetDate)),
        version: row.seq,
    };
}

const goalViews = Effect.fn("McpGoals.views")(function* goalViews(userId: string, rows: readonly GoalRow[]) {
    if (rows.length === 0) {
        return [];
    }
    const { accounts } = yield* accountBalancesOf(userId);
    const lookup = new Map(accounts.map((row) => [row.id, row]));
    const rates = yield* ratesIn(...rows.map((row) => row.currency), ...accounts.map((row) => row.currency));
    const now = yield* Clock.currentTimeMillis;
    const offsetAt = yield* zoneOffset(userId, now);
    return rows.map((row) => goalView(row, lookup.get(row.accountId), rates, now, offsetAt));
});

export const listGoals = FunctionImpl.make(databaseSchema, spec, "listGoals", ({ accountId, user }) =>
    Effect.gen(function* run() {
        const rows = yield* goalRows(user.userId);
        const live = rows
            .filter((row) => row.deletedAt === null && (accountId === undefined || accountId === row.accountId))
            .sort((a, b) => a.sortOrder - b.sortOrder);
        const goals = yield* goalViews(user.userId, live);
        return { goals };
    }).pipe(Effect.orDie)
);

const savedGoal = Effect.fn("McpGoals.saved")(function* savedGoal(userId: string, row: GoalRow) {
    const [result] = yield* goalViews(userId, [row]);
    if (!result) {
        return yield* managementError("Goal not found.");
    }
    return result;
});

function nameOf(name: string) {
    const trimmed = name.trim();
    return trimmed.length > 0 && trimmed.length <= 120
        ? Effect.succeed(trimmed)
        : Effect.fail(managementError("Goal names must have 1 to 120 characters."));
}

function targetOf(amount: number | undefined, currency: string, payoff: boolean) {
    if (payoff) {
        return amount === undefined || amount === 0
            ? Effect.succeed(0)
            : Effect.fail(managementError("A payoff plan has a target of zero."));
    }
    if (amount === undefined || !Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
        return Effect.fail(managementError("Use a positive target amount within the ledger limit."));
    }
    const rounded = roundMoney(amount, decimalsFor(currency));
    return rounded > 0
        ? Effect.succeed(rounded)
        : Effect.fail(managementError("The target rounds to zero in this currency."));
}

function targetDateOf(date: string, now: number, offsetAt: OffsetAt) {
    const midnight = wallMidnight(date);
    const today = isoDay(now, offsetAt(now));
    const invalid = Effect.fail(managementError("Use a future target date in YYYY-MM-DD form."));
    if (!Number.isFinite(midnight) || isoDay(midnight, 0) !== date || date <= today) {
        return invalid;
    }
    // A clock change at midnight (America/Santiago) skips local 00:00, so fromWall lands on the day before.
    const instant = [
        fromWall(midnight, offsetAt),
        midnight - offsetAt(midnight),
        fromWall(wallNoon(date), offsetAt),
    ].find((candidate) => isoDay(candidate, offsetAt(candidate)) === date);
    return instant === undefined ? invalid : Effect.succeed(instant);
}

export const createGoal = FunctionImpl.make(databaseSchema, spec, "createGoal", (args) =>
    Effect.gen(function* run() {
        const {
            accountId,
            user: { userId },
        } = args;
        yield* requirePro(userId);
        if (args.targetAmount !== undefined && !Number.isFinite(args.targetAmount)) {
            return yield* managementError("Use a finite target amount.");
        }
        const id = yield* createId(userId, "goal", args.idempotencyKey, [
            accountId,
            args.kind,
            args.name.trim(),
            args.targetAmount ?? null,
            args.targetDate,
        ]);
        const rows = yield* goalRows(userId);
        const existing = rows.find((row) => row.localId === id);
        const payoff = args.kind === "payoff";
        const now = yield* Clock.currentTimeMillis;
        const offsetAt = yield* zoneOffset(userId, now);
        const name = yield* nameOf(args.name);
        if (existing) {
            if (existing.deletedAt !== null) {
                return yield* managementError("This goal was deleted.");
            }
            return yield* savedGoal(userId, existing);
        }
        if (rows.filter((row) => row.deletedAt === null).length >= MAX_ACTIVE_GOALS) {
            return yield* managementError("Remove a goal before adding another.");
        }
        const { accounts } = yield* accountBalancesOf(userId);
        const account = accounts.find((row) => row.id === accountId);
        const owesOrOwed =
            account?.kind === "person" ? account.balance !== 0 : account?.kind === "liability" && account.balance < 0;
        if (!account || (payoff ? !owesOrOwed : account.kind !== "asset")) {
            return yield* managementError(
                payoff
                    ? "Choose a liability with a debt, or a person account that owes or is owed money."
                    : "Choose an asset account for a savings goal."
            );
        }
        if (payoff && rows.some((row) => row.deletedAt === null && row.accountId === accountId && isPayoffPlan(row))) {
            return yield* managementError(
                "This account already has a payoff plan. Change it with update_goal, or set a new plan in the Outlayr app if it was paid off."
            );
        }
        if (!account.exactInOwnCurrency) {
            return yield* managementError("The linked account balance needs an exchange rate before creating a goal.");
        }
        const { currency } = account;
        const targetAmount = yield* targetOf(args.targetAmount, currency, payoff);
        const targetDate = yield* targetDateOf(args.targetDate, now, offsetAt);
        const startAmount = account.balance;
        const lookup = yield* writeRates();
        const [start, target] = yield* Effect.all([
            frozenUsd(lookup, startAmount, currency, new Date(now)),
            frozenUsd(lookup, targetAmount, currency, new Date(now)),
        ]);
        if (start.amountUsd === null || target.amountUsd === null) {
            return yield* managementError("The goal currency needs an exchange rate before saving.");
        }
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        const row = {
            accountId,
            currency,
            dateCreated: now,
            deletedAt: null,
            deviceId: MCP_DEVICE_ID,
            exchangeRate: target.exchangeRate ?? start.exchangeRate,
            localId: id,
            name,
            seq: counter.nextSeq,
            sortOrder: rows.reduce((next, item) => Math.max(next, item.sortOrder + 1), 0),
            startAmount,
            startAmountUsd: start.amountUsd,
            targetAmount,
            targetAmountUsd: target.amountUsd,
            targetDate,
            updatedAt: now,
            userId,
        };
        yield* writer.table("savingsGoals").insert(row);
        yield* counter.advanceTo(counter.nextSeq + 1);
        return yield* savedGoal(userId, row);
    }).pipe(handleErrors, Effect.orDie)
);

const refreezeTarget = Effect.fn("McpGoals.refreezeTarget")(function* refreezeTarget(row: GoalRow, amount: number) {
    if (row.currency === "USD") {
        return amount;
    }
    if (row.exchangeRate && row.exchangeRate > 0) {
        return amount / row.exchangeRate;
    }
    if (row.targetAmountUsd && row.targetAmount > 0) {
        return (amount * row.targetAmountUsd) / row.targetAmount;
    }
    const lookup = yield* writeRates();
    const { amountUsd } = yield* frozenUsd(lookup, amount, row.currency, new Date(row.dateCreated));
    if (amountUsd === null) {
        return yield* managementError("The goal currency needs an exchange rate before saving.");
    }
    return amountUsd;
});

export const updateGoal = FunctionImpl.make(databaseSchema, spec, "updateGoal", (args) =>
    Effect.gen(function* run() {
        const {
            expectedVersion,
            goalId,
            patch,
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const rows = yield* goalRows(userId);
        const row = rows.find((item) => item.localId === goalId && item.deletedAt === null);
        if (!row) {
            return yield* managementError("Goal not found.");
        }
        if (row.seq !== expectedVersion) {
            return yield* managementError("Goal changed. Read its current version and try again.");
        }
        const now = yield* Clock.currentTimeMillis;
        const name = patch.name === undefined ? row.name : yield* nameOf(patch.name);
        const targetAmount =
            patch.targetAmount === undefined
                ? row.targetAmount
                : yield* targetOf(patch.targetAmount, row.currency, isPayoffPlan(row));
        const targetDate =
            patch.targetDate === undefined
                ? row.targetDate
                : yield* targetDateOf(patch.targetDate, now, yield* zoneOffset(userId, now));
        if (name === row.name && targetAmount === row.targetAmount && targetDate === row.targetDate) {
            return yield* savedGoal(userId, row);
        }
        const targetAmountUsd =
            targetAmount === row.targetAmount ? row.targetAmountUsd : yield* refreezeTarget(row, targetAmount);
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        const update = {
            deviceId: MCP_DEVICE_ID,
            name,
            seq: counter.nextSeq,
            targetAmount,
            targetAmountUsd,
            targetDate,
            updatedAt: Math.max(now, row.updatedAt + 1),
        };
        yield* writer.table("savingsGoals").patch(row._id, update);
        yield* counter.advanceTo(counter.nextSeq + 1);
        return yield* savedGoal(userId, { ...row, ...update });
    }).pipe(handleErrors, Effect.orDie)
);
