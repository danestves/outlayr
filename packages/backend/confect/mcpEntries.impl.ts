import { FunctionImpl, GroupImpl } from "@confect/server";
import { decimalsFor, isPickableCurrency } from "@outlayr/money/currency";
import { entryRow } from "@outlayr/money/entry-row";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { fixedOffset, isoDay, utcOffsetOf, zoneCalendar } from "@outlayr/money/ledger-zone";
import type { RateLookup } from "@outlayr/money/rates";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { roundMoney } from "@outlayr/money/round";
import * as Clock from "effect/Clock";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import type { CategoriesDoc, TagsDoc, TransactionTagsDoc, TransactionsDoc } from "./_generated/docs";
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
    dayInstant,
    EntryNeedsPro,
    entryInstant,
    fold,
    IdempotencyKeyReused,
    InvalidAmount,
    InvalidTagName,
    keyedLocalId,
    LoggedEntryDeleted,
    linkedTagNames,
    MAX_TAGS,
    MCP_DEVICE_ID,
    MEMORY_WINDOW,
    named,
    normalizeTagName,
    repeatEvery,
    RepeatUntilBeforeDate,
    REPEAT_TYPE,
    tagKey,
    TooManyTags,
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

interface RepeatRequest {
    every: keyof typeof REPEAT_TYPE;
    interval: number;
    type: number;
    until: string | null;
}

const repeatRequest = (
    repeat: { every: keyof typeof REPEAT_TYPE; interval?: number | undefined; until?: string | undefined } | undefined
): RepeatRequest | null => {
    if (repeat === undefined) {
        return null;
    }
    const until = repeat.until?.trim() || null;
    return {
        every: repeat.every,
        interval: repeat.interval ?? 1,
        type: REPEAT_TYPE[repeat.every],
        until,
    };
};

const repeatOutput = (repeat: RepeatRequest | null) =>
    repeat === null ? null : { every: repeat.every, interval: repeat.interval, until: repeat.until };

const repeatView = (row: TransactionsDoc, offsetAt: OffsetAt) =>
    row.recurringType === RECURRING_TYPE.none
        ? null
        : {
              every: repeatEvery(row.recurringType) ?? "month",
              interval: row.recurringCoefficient,
              until:
                  row.recurringEndDate === null ? null : isoDay(row.recurringEndDate, offsetAt(row.recurringEndDate)),
          };

const sameRepeat = (row: TransactionsDoc, repeat: RepeatRequest | null, offsetAt: OffsetAt) => {
    if (repeat === null) {
        return row.recurringType === RECURRING_TYPE.none;
    }
    if (row.recurringType !== repeat.type || row.recurringCoefficient !== repeat.interval) {
        return false;
    }
    const until = row.recurringEndDate === null ? null : isoDay(row.recurringEndDate, offsetAt(row.recurringEndDate));
    return until === repeat.until;
};

const sameLoggedEntry = (
    row: TransactionsDoc,
    amount: number,
    currency: string,
    income: boolean,
    repeat: RepeatRequest | null,
    offsetAt: OffsetAt
) => row.amount === amount && row.currency === currency && row.income === income && sameRepeat(row, repeat, offsetAt);

const repeatEnd = Effect.fn("McpEntries.repeatEnd")(function* repeatEnd(
    repeat: RepeatRequest | null,
    entryDay: string,
    offsetAt: OffsetAt
) {
    if (repeat === null || repeat.until === null) {
        return null;
    }
    const instant = yield* dayInstant(repeat.until, offsetAt);
    if (repeat.until < entryDay) {
        return yield* new RepeatUntilBeforeDate({ date: repeat.until });
    }
    return instant;
});

const tagRequest = (
    names: readonly string[]
): Effect.Effect<readonly (readonly [string, string])[], TooManyTags | InvalidTagName> => {
    if (names.length > MAX_TAGS) {
        return Effect.fail(new TooManyTags());
    }
    const wanted = new Map<string, string>();
    for (const raw of names) {
        const name = normalizeTagName(raw);
        const key = tagKey(name);
        if (!wanted.has(key)) {
            wanted.set(key, name);
        }
    }
    const entries = [...wanted.entries()];
    if (entries.some(([, name]) => name === "")) {
        return Effect.fail(new InvalidTagName({ name: "" }));
    }
    return Effect.succeed(entries);
};

interface TagLinkPlan {
    created: boolean;
    id: string;
    name: string;
}

const planTags = (live: readonly TagsDoc[], wanted: readonly (readonly [string, string])[]): TagLinkPlan[] =>
    wanted.map(([key, name]) => {
        const existing = live.find((tag) => tagKey(tag.name) === key);
        return existing
            ? { created: false, id: existing.localId, name: existing.name }
            : { created: true, id: SecureRandom.uuidV4Unsafe(), name };
    });

const writeTags = Effect.fn("McpEntries.writeTags")(function* writeTags(
    userId: string,
    transactionId: string,
    tags: readonly TagLinkPlan[],
    start: number,
    now: number
) {
    const writer = yield* DatabaseWriter;
    let next = start;
    for (const tag of tags) {
        if (tag.created) {
            yield* writer.table("tags").insert({
                color: null,
                deletedAt: null,
                deviceId: MCP_DEVICE_ID,
                localId: tag.id,
                name: tag.name,
                seq: next,
                sortOrder: 0,
                updatedAt: now,
                userId,
            });
            next += 1;
        }
    }
    for (const tag of tags) {
        yield* writer.table("transactionTags").insert({
            deletedAt: null,
            deviceId: MCP_DEVICE_ID,
            localId: SecureRandom.uuidV4Unsafe(),
            restoredAt: null,
            seq: next,
            tagId: tag.id,
            transactionId,
            updatedAt: now,
            userId,
        });
        next += 1;
    }
    return next;
});

const entryTagNames = Effect.fn("McpEntries.entryTagNames")(function* entryTagNames(
    userId: string,
    entryId: string,
    tags: readonly TagsDoc[]
) {
    const reader = yield* DatabaseReader;
    const links: readonly TransactionTagsDoc[] = yield* reader
        .table("transactionTags")
        .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", entryId))
        .collect();
    return linkedTagNames(tags, links);
});

const listTags = FunctionImpl.make(databaseSchema, spec, "listTags", ({ user }) =>
    Effect.gen(function* listTagsOf() {
        const reader = yield* DatabaseReader;
        const { userId } = user;
        const [tags, links, transactions] = yield* Effect.all(
            [
                reader
                    .table("tags")
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table("transactionTags")
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table("transactions")
                    .index("by_user_and_deletedAt_and_date", (q) => q.eq("userId", userId).eq("deletedAt", null))
                    .collect(),
            ],
            { concurrency: "unbounded" }
        );
        const live = new Set(tags.filter((tag) => tag.deletedAt === null && tag.name !== "").map((tag) => tag.localId));
        const alive = new Set(transactions.map((row) => row.localId));
        const counted = new Map<string, Set<string>>();
        for (const link of links) {
            if (link.deletedAt !== null || !live.has(link.tagId) || !alive.has(link.transactionId)) {
                continue;
            }
            const seen = counted.get(link.tagId) ?? new Set<string>();
            seen.add(link.transactionId);
            counted.set(link.tagId, seen);
        }
        return tags
            .filter((tag) => live.has(tag.localId))
            .toSorted((a, b) => tagKey(a.name).localeCompare(tagKey(b.name)))
            .map((tag) => ({
                entries: counted.get(tag.localId)?.size ?? 0,
                id: tag.localId,
                name: tag.name,
            }));
    }).pipe(Effect.orDie)
);

const entryAmount = Effect.fn("McpEntries.entryAmount")(function* entryAmount(raw: number, currency: string) {
    if (!Number.isFinite(raw)) {
        return yield* new InvalidAmount({ reason: "notANumber" });
    }
    const amount = roundMoney(Math.abs(raw), decimalsFor(currency));
    if (amount === 0) {
        return yield* new InvalidAmount({ reason: "zero" });
    }
    if (amount > MAX_AMOUNT) {
        return yield* new InvalidAmount({ reason: "tooLarge" });
    }
    return amount;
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
            const amount = yield* entryAmount(args.amount, currency);

            const repeat = repeatRequest(args.repeat);
            const wantedTags = yield* tagRequest(args.tags ?? []);

            const [categoryRows, accountRows, tagRows] = yield* Effect.all(
                [
                    reader
                        .table("categories")
                        .index("by_user_and_seq", (q) => q.eq("userId", userId))
                        .collect(),
                    reader
                        .table("accounts")
                        .index("by_user_and_seq", (q) => q.eq("userId", userId))
                        .collect(),
                    reader
                        .table("tags")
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
                if (!sameLoggedEntry(logged, amount, currency, income, repeat, offsetAt)) {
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
                    repeat: repeatView(logged, offsetAt),
                    tags: yield* entryTagNames(userId, logged.localId, tagRows),
                    version: logged.seq,
                };
            }

            const { category, note, rule } = yield* entryCategory(args, categories, currency);
            const account = args.account ? yield* named(accounts, args.account, "account") : null;

            const date = yield* entryInstant(args.date, now, offsetAt);
            const entryDay = isoDay(date, offsetAt(date));
            const endInstant = yield* repeatEnd(repeat, entryDay, offsetAt);
            const liveTags = tagRows.filter((tag) => tag.deletedAt === null && tag.name !== "");
            const tagLinks = planTags(liveTags, wantedTags);
            const tags = tagLinks.map((tag) => tag.name).toSorted((a, b) => tagKey(a).localeCompare(tagKey(b)));
            const entry = {
                account: account?.name ?? null,
                amount,
                category: category.name,
                categoryId: category.localId,
                currency,
                date: entryDay,
                kind: args.kind,
                note: note || (category.name ?? ""),
                repeat: repeatOutput(repeat),
                tags,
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
                    onceRecurring: repeat !== null,
                    recurringCoefficient: repeat?.interval ?? 1,
                    recurringEndDate: endInstant === null ? null : DateTime.toDate(DateTime.makeUnsafe(endInstant)),
                    recurringType: repeat?.type ?? RECURRING_TYPE.none,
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
                recurringEndDate: row.recurringEndDate === null ? null : row.recurringEndDate.getTime(),
                recurringType: row.recurringType,
                seq: counter.nextSeq,
                transferId: null,
                uncleared: false,
                unreviewed: false,
                updatedAt: now,
                userId,
            });
            const nextSeq = yield* writeTags(userId, localId, tagLinks, counter.nextSeq + 1, now);
            yield* counter.advanceTo(nextSeq);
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
            InvalidTagName: dieAsConvexError,
            RepeatUntilBeforeDate: dieAsConvexError,
            TooManyTags: dieAsConvexError,
            UnknownCurrency: dieAsConvexError,
            UnknownName: dieAsConvexError,
        }),
        Effect.orDie
    )
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(logEntry),
    Layer.provide(listTags),
    GroupImpl.finalize
);
