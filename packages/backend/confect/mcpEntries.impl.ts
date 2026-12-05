import { FunctionImpl, GroupImpl } from "@confect/server";
import { decimalsFor, isPickableCurrency } from "@outlayr/money/currency";
import { entryRow } from "@outlayr/money/entry-row";
import { fixedOffset, isoDay, utcOffsetOf, zoneCalendar } from "@outlayr/money/ledger-zone";
import type { RateLookup } from "@outlayr/money/rates";
import { roundMoney } from "@outlayr/money/round";
import * as Clock from "effect/Clock";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import type { CategoriesDoc, TransactionsDoc } from "./_generated/docs";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter, MutationCtx } from "./_generated/services";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import { dieAsConvexError } from "./lib/convexError";
import { scheduleCellRefresh } from "./lib/ledgerCells";
import { findMerchantRule } from "./lib/merchantRules";
import { MAX_AMOUNT } from "./lib/sanitizeLimits";
import { refuseWhileDeleting, seqCounter } from "./lib/syncGuards";
import { emitEntriesFiled } from "./lib/webhookEvents";
import {
    CategoryRequired,
    choicesOf,
    EntryNeedsPro,
    entryInstant,
    fold,
    IdempotencyKeyReused,
    LoggedEntryDeleted,
    InvalidAmount,
    keyedLocalId,
    MCP_DEVICE_ID,
    MEMORY_WINDOW,
    named,
    UnknownCurrency,
    UnknownName,
} from "./mcpEntries";
import spec from "./mcpEntries.spec";
import { setting, storedZone } from "./mcpLedger.impl";
import { isPro } from "./revenuecat";

const filedBefore = Effect.fn("McpEntries.filedBefore")(function* filedBefore(
    userId: string,
    note: string,
    income: boolean,
    live: ReadonlySet<string>
) {
    if (note === "") {
        return null;
    }
    const reader = yield* DatabaseReader;
    // ponytail: merchant memory reads the newest 500 rows; add a by_user_and_note index if that misses old merchants.
    const recent = yield* reader
        .table("transactions")
        .index("by_user_and_seq", (q) => q.eq("userId", userId), "desc")
        .take(MEMORY_WINDOW);
    const newest = recent
        .filter(
            (row) =>
                row.deletedAt === null &&
                row.income === income &&
                row.categoryId !== null &&
                live.has(row.categoryId) &&
                fold(row.note) === fold(note)
        )
        .reduce<TransactionsDoc | null>((best, row) => (best === null || row.date > best.date ? row : best), null);
    return newest?.categoryId ?? null;
});

const newestRowOffset = Effect.fn("McpEntries.newestRowOffset")(function* newestRowOffset(userId: string) {
    const reader = yield* DatabaseReader;
    const latest = yield* reader
        .table("transactions")
        .index("by_user_and_seq", (q) => q.eq("userId", userId), "desc")
        .first();
    return fixedOffset(Option.match(latest, { onNone: () => 0, onSome: (row) => utcOffsetOf(row.day) }));
});

const entryCategory = Effect.fn("McpEntries.category")(function* entryCategory(
    args: {
        category?: string;
        categoryId?: string;
        kind: "expense" | "income";
        note?: string;
        user: { userId: string };
    },
    categories: CategoriesDoc[],
    currency: string
) {
    const descriptor = args.note?.trim() ?? "";
    const rule = descriptor ? yield* findMerchantRule(args.user.userId, descriptor, currency) : null;
    const defaultCategory = categories.find((row) => row.localId === rule?.categoryId);
    let category = defaultCategory;
    if (args.categoryId !== undefined) {
        category = categories.find((row) => row.localId === args.categoryId);
    } else if (args.category) {
        category = yield* named(categories, args.category, `${args.kind} category`);
    } else if (!category) {
        const remembered = yield* filedBefore(
            args.user.userId,
            descriptor,
            args.kind === "income",
            new Set(categories.map((row) => row.localId))
        );
        category = categories.find((row) => row.localId === remembered);
    }
    if (args.categoryId !== undefined && !category) {
        return yield* new UnknownName({
            wanted: args.categoryId,
            label: `${args.kind} category`,
            choices: choicesOf(categories),
        });
    }
    if (!category) {
        return yield* new CategoryRequired({ choices: choicesOf(categories), kind: args.kind });
    }
    const ruled = defaultCategory !== undefined && category.localId === defaultCategory.localId;
    return { category, note: ruled ? (rule?.displayName ?? descriptor) : descriptor, rule: ruled ? rule : null };
});

const logEntry = FunctionImpl.make(
    databaseSchema,
    spec,
    "logEntry",
    Effect.fn("McpEntries.logEntry")(
        function* logEntry(args) {
            const ctx = yield* MutationCtx;
            const reader = yield* DatabaseReader;
            const writer = yield* DatabaseWriter;
            const { userId } = args.user;
            if (!(yield* isPro(ctx, userId))) {
                return yield* new EntryNeedsPro();
            }
            yield* refuseWhileDeleting(userId);

            const income = args.kind === "income";
            const currency = args.currency?.trim().toUpperCase() || (yield* setting(userId, "currency")) || "USD";
            if (!isPickableCurrency(currency)) {
                return yield* new UnknownCurrency({ currency });
            }
            if (!Number.isFinite(args.amount)) {
                return yield* new InvalidAmount({ reason: "notANumber" });
            }
            const amount = roundMoney(Math.abs(args.amount), decimalsFor(currency));
            if (amount === 0) {
                return yield* new InvalidAmount({ reason: "zero" });
            }
            if (amount > MAX_AMOUNT) {
                return yield* new InvalidAmount({ reason: "tooLarge" });
            }

            const [categoryRows, accountRows] = yield* Effect.all(
                [
                    reader
                        .table("categories")
                        .index("by_user_and_seq", (q) => q.eq("userId", userId))
                        .collect(),
                    reader
                        .table("accounts")
                        .index("by_user_and_seq", (q) => q.eq("userId", userId))
                        .collect(),
                ],
                { concurrency: "unbounded" }
            );
            const categories = categoryRows.filter((row) => row.deletedAt === null && row.income === income);
            const accounts = accountRows.filter((row) => row.deletedAt === null);
            const offsetAt = (yield* storedZone(userId)) ?? (yield* newestRowOffset(userId));
            const now = yield* Clock.currentTimeMillis;
            const { idempotencyKey } = args;
            const localId = idempotencyKey ? yield* keyedLocalId(userId, idempotencyKey) : SecureRandom.uuidV4Unsafe();
            const logged = yield* reader
                .table("transactions")
                .get("by_user_and_localId", userId, localId)
                .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
            if (logged) {
                if (logged.deletedAt !== null) {
                    return yield* new LoggedEntryDeleted();
                }
                if (logged.amount !== amount || logged.currency !== currency || logged.income !== income) {
                    return yield* new IdempotencyKeyReused();
                }
                return {
                    amount,
                    currency,
                    id: logged.localId,
                    kind: args.kind,
                    account: accounts.find((row) => row.localId === logged.accountId)?.name ?? null,
                    category: categories.find((row) => row.localId === logged.categoryId)?.name ?? null,
                    categoryId: logged.categoryId,
                    date: isoDay(logged.date, offsetAt(logged.date)),
                    note: logged.note,
                    version: logged.seq,
                };
            }

            const { category, note, rule } = yield* entryCategory(args, categories, currency);
            const account = args.account ? yield* named(accounts, args.account, "account") : null;

            const date = yield* entryInstant(args.date, now, offsetAt);
            const entry = {
                account: account?.name ?? null,
                amount,
                category: category.name,
                categoryId: category.localId,
                currency,
                date: isoDay(date, offsetAt(date)),
                kind: args.kind,
                note: note || (category.name ?? ""),
            };

            const lookup: RateLookup = (quote, rateType, day) =>
                Effect.promise(() =>
                    ctx.db
                        .query("exchangeRates")
                        .withIndex("by_quote_and_rateType_and_date", (q) =>
                            q.eq("quote", quote).eq("rateType", rateType).lte("date", day)
                        )
                        .order("desc")
                        .first()
                );
            const counter = yield* seqCounter(userId);
            const row = yield* entryRow(
                lookup,
                localId,
                {
                    accountId: account?.localId ?? null,
                    amount,
                    categoryId: category.localId,
                    currency,
                    date: DateTime.toDate(DateTime.makeUnsafe(date)),
                    details: null,
                    income,
                    note,
                },
                {
                    calendar: zoneCalendar(offsetAt),
                    categoryName: category.name,
                    currency,
                    now: DateTime.toDate(DateTime.makeUnsafe(now)),
                }
            );
            yield* writer.table("transactions").insert({
                accountId: row.accountId,
                amount: row.amount,
                amountUsd: row.amountUsd,
                categoryId: row.categoryId,
                createdBy: userId,
                currency: row.currency,
                customColor: row.customColor,
                date,
                day: row.day.getTime(),
                deletedAt: null,
                details: row.details,
                deviceId: MCP_DEVICE_ID,
                emoji: row.emoji,
                exchangeRate: row.exchangeRate,
                exchangeRateType: row.exchangeRateType,
                feeForId: null,
                feeRate: null,
                icon: rule?.icon ?? row.icon,
                imageColor: row.imageColor,
                imageKey: rule?.imageKey ?? null,
                income: row.income,
                installmentId: null,
                localId,
                month: row.month.getTime(),
                note: row.note,
                onceRecurring: row.onceRecurring,
                paidVia: null,
                receipt: null,
                recurringAnchorDay: row.recurringAnchorDay,
                recurringCoefficient: row.recurringCoefficient,
                recurringEndDate: null,
                recurringType: row.recurringType,
                seq: counter.nextSeq,
                transferId: null,
                uncleared: false,
                unreviewed: false,
                updatedAt: now,
                userId,
            });
            yield* counter.advanceTo(counter.nextSeq + 1);
            yield* scheduleCellRefresh(userId, counter.cells, [date]);
            yield* emitEntriesFiled(
                userId,
                [
                    {
                        accountId: row.accountId,
                        amount: row.amount,
                        categoryId: row.categoryId,
                        currency: row.currency,
                        date,
                        income: row.income,
                        localId,
                        note: row.note,
                        updatedAt: now,
                    },
                ],
                now
            );
            yield* scheduleBudgetAlertCheck(userId);
            return { ...entry, id: localId, version: counter.nextSeq };
        },
        Effect.catchTags({
            AccountDeleting: dieAsConvexError,
            AmbiguousName: dieAsConvexError,
            CategoryRequired: dieAsConvexError,
            EntryNeedsPro: dieAsConvexError,
            IdempotencyKeyReused: dieAsConvexError,
            LoggedEntryDeleted: dieAsConvexError,
            InvalidAmount: dieAsConvexError,
            InvalidDate: dieAsConvexError,
            UnknownCurrency: dieAsConvexError,
            UnknownName: dieAsConvexError,
        }),
        Effect.orDie
    )
);

export default GroupImpl.make(databaseSchema, spec).pipe(Layer.provide(logEntry), GroupImpl.finalize);
