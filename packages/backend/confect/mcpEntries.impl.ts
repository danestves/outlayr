import { decimalsFor, isPickableCurrency } from "@outlayr/money/currency";
import { deletionPlan } from "@outlayr/money/entry-deletion";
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

import type { AccountsDoc, CategoriesDoc, TagsDoc, TransactionTagsDoc, TransactionsDoc } from "./_generated/docs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import { DatabaseReader, DatabaseWriter, MutationCtx } from "./_generated/services";
import accountsTable from "./_generated/tables/accounts";
import categoriesTable from "./_generated/tables/categories";
import installmentAllocationsTable from "./_generated/tables/installmentAllocations";
import installmentPlansTable from "./_generated/tables/installmentPlans";
import installmentsTable from "./_generated/tables/installments";
import outsidePaymentsTable from "./_generated/tables/outsidePayments";
import tagsTable from "./_generated/tables/tags";
import transactionsTable from "./_generated/tables/transactions";
import transactionTagsTable from "./_generated/tables/transactionTags";
import transfersTable from "./_generated/tables/transfers";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import { dieAsConvexError } from "./lib/convexError";
import { scheduleCellRefresh } from "./lib/ledgerCells";
import { handleErrors, managementError, requirePro, writeRates } from "./lib/mcpManagement";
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
        .table(transactionsTable)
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
        .table(transactionsTable)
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
            yield* writer.table(tagsTable).insert({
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
        yield* writer.table(transactionTagsTable).insert({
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
        .table(transactionTagsTable)
        .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", entryId))
        .collect();
    return linkedTagNames(tags, links);
});

const listTags = FunctionImpl.make(spec, "listTags", ({ user }) =>
    Effect.gen(function* listTagsOf() {
        const reader = yield* DatabaseReader;
        const { userId } = user;
        const [tags, links, transactions] = yield* Effect.all(
            [
                reader
                    .table(tagsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(transactionTagsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(transactionsTable)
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
            const categories = categoryRows.filter((row) => row.deletedAt === null && row.income === income);
            const accounts = accountRows.filter((row) => row.deletedAt === null);
            const offsetAt = (yield* storedZone(userId)) ?? (yield* newestRowOffset(userId));
            const now = yield* Clock.currentTimeMillis;
            const { idempotencyKey } = args;
            const localId = idempotencyKey ? yield* keyedLocalId(userId, idempotencyKey) : SecureRandom.uuidV4Unsafe();
            const logged = yield* reader
                .table(transactionsTable)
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
            yield* writer.table(transactionsTable).insert({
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

interface EntryEdit {
    account: AccountsDoc | null;
    accountId: string | null;
    amount: number;
    category: CategoriesDoc | null;
    categoryId: string | null;
    currency: string;
    date: number;
    income: boolean;
    kind: "expense" | "income";
    note: string;
}

interface EntryEditArgs {
    accountId?: string | null | undefined;
    amount?: number | undefined;
    categoryId?: string | null | undefined;
    currency?: string | undefined;
    date?: string | undefined;
    kind?: "expense" | "income" | undefined;
    note?: string | undefined;
}

interface FrozenEdit {
    amountUsd: number | null;
    day: Date;
    exchangeRate: number | null;
    exchangeRateType: string | null;
    month: Date;
}

function entryEditRefusal(row: TransactionsDoc, expectedVersion: number) {
    if (row.deletedAt !== null) {
        return "Entry not found.";
    }
    if (row.transferId != null) {
        return "This entry is part of a transfer. Edit it in the Outlayr app.";
    }
    if (row.feeForId != null) {
        return "This entry is a card fee. Edit it in the Outlayr app.";
    }
    if (row.installmentId != null) {
        return "This entry is an installment. Edit it in the Outlayr app.";
    }
    // The app splits a schedule before changing one charge, so editing the carrier here would rewrite every charge.
    if ((row.recurringType ?? 0) > 0) {
        return "This entry repeats. Change or stop the schedule in the Outlayr app.";
    }
    if (row.seq !== expectedVersion) {
        return "Entry changed. Read its current version and try again.";
    }
    return null;
}

// The app rewrites a purchase's fee and locks a plan purchase's account and currency, which this tool can't follow.
const linkedRowRefusal = Effect.fn("McpEntries.linkedRowRefusal")(function* linkedRowRefusal(
    userId: string,
    row: TransactionsDoc
) {
    const reader = yield* DatabaseReader;
    const [fees, plans] = yield* Effect.all(
        [
            reader
                .table(transactionsTable)
                .index("by_user_and_feeForId", (q) => q.eq("userId", userId).eq("feeForId", row.localId))
                .collect(),
            reader
                .table(installmentPlansTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    if (fees.some((fee) => fee.deletedAt === null)) {
        return "This entry has a card fee. Edit it in the Outlayr app.";
    }
    if (plans.some((plan) => plan.deletedAt === null)) {
        return "This entry is paid in installments. Edit it in the Outlayr app.";
    }
    return null;
});

// A custom or EUR reference rate is the user's choice, so a re-freeze keeps it while the currency stays.
const keptRate = (row: TransactionsDoc, currency: string) => {
    if (currency !== row.currency) {
        return {};
    }
    if (row.exchangeRateType === "custom") {
        return { exchangeRate: row.exchangeRate, exchangeRateType: "custom" as const };
    }
    return row.exchangeRateType === "eur_reference" ? { exchangeRateType: "eur_reference" as const } : {};
};

const editedCurrency = (row: TransactionsDoc, requested: string | undefined, mainCurrency: string) => {
    const stored = row.currency?.trim().toUpperCase() || mainCurrency;
    return requested === undefined ? stored : requested.trim().toUpperCase();
};

function editedAmount(
    requested: number | undefined,
    current: number,
    currency: string,
    currencyChanged: boolean
): Effect.Effect<number, InvalidAmount> {
    if (requested === undefined && !currencyChanged) {
        return Effect.succeed(current);
    }
    if (requested !== undefined && !Number.isFinite(requested)) {
        return Effect.fail(new InvalidAmount({ reason: "notANumber" }));
    }
    const amount = roundMoney(Math.abs(requested ?? current), decimalsFor(currency));
    if (amount === 0) {
        return Effect.fail(new InvalidAmount({ reason: "zero" }));
    }
    if (amount > MAX_AMOUNT) {
        return Effect.fail(new InvalidAmount({ reason: "tooLarge" }));
    }
    return Effect.succeed(amount);
}

const editedDate = Effect.fn("McpEntries.editedDate")(function* editedDate(
    requested: string | undefined,
    current: number,
    now: number,
    offsetAt: OffsetAt
) {
    if (requested === undefined) {
        return current;
    }
    const wanted = yield* entryInstant(requested, now, offsetAt);
    // The agent names a day, so an unchanged local day keeps the entry's original instant.
    return isoDay(wanted, offsetAt(wanted)) === isoDay(current, offsetAt(current)) ? current : wanted;
});

const resolveEntryEdit = Effect.fn("McpEntries.resolveEntryEdit")(function* resolveEntryEdit(
    row: TransactionsDoc,
    args: EntryEditArgs,
    userId: string,
    now: number,
    offsetAt: OffsetAt
) {
    const reader = yield* DatabaseReader;
    const mainCurrency = (yield* setting(userId, "currency")) ?? "USD";
    const storedCurrency = editedCurrency(row, undefined, mainCurrency);
    const currency = editedCurrency(row, args.currency, mainCurrency);
    if (!isPickableCurrency(currency)) {
        return yield* new UnknownCurrency({ currency });
    }
    const amount = yield* editedAmount(args.amount, row.amount, currency, currency !== storedCurrency);
    const income = args.kind === undefined ? row.income : args.kind === "income";
    const kind = income ? ("income" as const) : ("expense" as const);
    const date = yield* editedDate(args.date, row.date, now, offsetAt);
    const [categoryRows, accountRows] = yield* Effect.all(
        [
            reader
                .table(categoriesTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
            reader
                .table(accountsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect(),
        ],
        { concurrency: "unbounded" }
    );
    const categories = categoryRows.filter((item) => item.deletedAt === null && item.income === income);
    const accounts = accountRows.filter((item) => item.deletedAt === null);
    const categoryId = args.categoryId === undefined ? row.categoryId : args.categoryId;
    const category = categoryId === null ? null : (categoryRows.find((item) => item.localId === categoryId) ?? null);
    const liveCategory = categoryId === null ? null : (categories.find((item) => item.localId === categoryId) ?? null);
    if ((args.categoryId !== undefined || income !== row.income) && categoryId !== null && liveCategory === null) {
        return yield* new UnknownName({
            choices: choicesOf(categories),
            label: `${kind} category`,
            wanted: categoryId,
        });
    }
    const accountId = args.accountId === undefined ? (row.accountId ?? null) : args.accountId;
    const account = accountId === null ? null : (accounts.find((item) => item.localId === accountId) ?? null);
    if (args.accountId != null && account === null) {
        return yield* managementError("Account not found.");
    }
    if (account !== null && accountId !== (row.accountId ?? null) && (account.archivedAt ?? null) !== null) {
        return yield* managementError(`${account.name} is archived. Unarchive it before moving entries to it.`);
    }
    const note = args.note === undefined ? row.note : args.note.trim() || (category?.name ?? "");
    return { account, accountId, amount, category, categoryId, currency, date, income, kind, note };
});

const canonicalMoved = (row: TransactionsDoc, edit: EntryEdit) =>
    edit.amount !== row.amount || edit.currency !== row.currency || edit.date !== row.date;

const entryChanged = (row: TransactionsDoc, edit: EntryEdit) =>
    canonicalMoved(row, edit) ||
    edit.income !== row.income ||
    edit.categoryId !== row.categoryId ||
    edit.accountId !== (row.accountId ?? null) ||
    edit.note !== row.note;

const entryView = (row: TransactionsDoc, edit: EntryEdit, offsetAt: OffsetAt, version: number, tags: string[]) => ({
    account: edit.account?.name ?? null,
    amount: edit.amount,
    category: edit.category?.deletedAt === null ? edit.category.name : null,
    categoryId: edit.categoryId,
    currency: edit.currency,
    date: isoDay(edit.date, offsetAt(edit.date)),
    id: row.localId,
    kind: edit.kind,
    note: edit.note,
    // Repeating entries are refused before any edit.
    repeat: null,
    tags,
    version,
});

const entryPatch = (row: TransactionsDoc, edit: EntryEdit, frozen: FrozenEdit | null, seq: number, now: number) => ({
    accountId: edit.accountId,
    amount: edit.amount,
    amountUsd: frozen === null ? row.amountUsd : frozen.amountUsd,
    categoryId: edit.categoryId,
    currency: edit.currency,
    date: edit.date,
    day: frozen === null ? row.day : frozen.day.getTime(),
    deviceId: MCP_DEVICE_ID,
    exchangeRate: frozen === null ? row.exchangeRate : frozen.exchangeRate,
    exchangeRateType: frozen === null ? row.exchangeRateType : frozen.exchangeRateType,
    income: edit.income,
    month: frozen === null ? row.month : frozen.month.getTime(),
    note: edit.note,
    seq,
    updatedAt: Math.max(now, row.updatedAt + 1),
});

const updateEntry = FunctionImpl.make(
    spec,
    "updateEntry",
    Effect.fn("McpEntries.updateEntry")(
        function* updateEntry(args) {
            const { userId } = args.user;
            yield* requirePro(userId);
            const reader = yield* DatabaseReader;
            const writer = yield* DatabaseWriter;
            const row = yield* reader
                .table(transactionsTable)
                .get("by_user_and_localId", userId, args.entryId)
                .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
            if (!row) {
                return yield* managementError("Entry not found.");
            }
            const refusal = entryEditRefusal(row, args.expectedVersion) ?? (yield* linkedRowRefusal(userId, row));
            if (refusal !== null) {
                return yield* managementError(refusal);
            }
            const now = yield* Clock.currentTimeMillis;
            const offsetAt = (yield* storedZone(userId)) ?? (yield* newestRowOffset(userId));
            const edit = yield* resolveEntryEdit(row, args, userId, now, offsetAt);
            const tagRows = yield* reader
                .table(tagsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", userId))
                .collect();
            const tags = yield* entryTagNames(userId, row.localId, tagRows);
            if (!entryChanged(row, edit)) {
                return entryView(row, edit, offsetAt, row.seq, tags);
            }
            let frozen: FrozenEdit | null = null;
            if (canonicalMoved(row, edit)) {
                const entry = yield* entryRow(
                    yield* writeRates(),
                    row.localId,
                    {
                        accountId: edit.accountId,
                        amount: edit.amount,
                        categoryId: edit.categoryId,
                        currency: edit.currency,
                        date: DateTime.toDate(DateTime.makeUnsafe(edit.date)),
                        details: row.details,
                        income: edit.income,
                        note: edit.note,
                        ...keptRate(row, edit.currency),
                    },
                    {
                        calendar: zoneCalendar(offsetAt),
                        categoryName: edit.category?.name ?? null,
                        currency: edit.currency,
                        now: DateTime.toDate(DateTime.makeUnsafe(now)),
                    }
                );
                frozen = {
                    amountUsd: entry.amountUsd,
                    day: entry.day,
                    exchangeRate: entry.exchangeRate,
                    exchangeRateType: entry.exchangeRateType,
                    month: entry.month,
                };
            }
            const counter = yield* seqCounter(userId);
            yield* writer.table(transactionsTable).patch(row._id, entryPatch(row, edit, frozen, counter.nextSeq, now));
            yield* counter.advanceTo(counter.nextSeq + 1);
            yield* scheduleCellRefresh(userId, counter.cells, [row.date, edit.date]);
            yield* scheduleBudgetAlertCheck(userId);
            return entryView(row, edit, offsetAt, counter.nextSeq, tags);
        },
        handleErrors,
        Effect.catchTags({
            InvalidAmount: dieAsConvexError,
            InvalidDate: dieAsConvexError,
            UnknownCurrency: dieAsConvexError,
            UnknownName: dieAsConvexError,
        }),
        Effect.orDie
    )
);

const entryDeletionBooks = Effect.fn("McpEntries.deletionBooks")(function* entryDeletionBooks(userId: string) {
    const reader = yield* DatabaseReader;
    const [transactions, transfers, installmentPlans, installments, outsidePayments, installmentAllocations] =
        yield* Effect.all(
            [
                reader
                    .table(transactionsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(transfersTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(installmentPlansTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(installmentsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(outsidePaymentsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
                reader
                    .table(installmentAllocationsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect(),
            ],
            { concurrency: "unbounded" }
        );
    return {
        books: {
            installmentAllocations: installmentAllocations.map((item) => ({ ...item, id: item.localId })),
            installmentPlans: installmentPlans.map((item) => ({ ...item, id: item.localId })),
            installments: installments.map((item) => ({ ...item, id: item.localId })),
            outsidePayments: outsidePayments.map((item) => ({ ...item, id: item.localId })),
            transactions: transactions.map((item) => ({ ...item, id: item.localId })),
            transfers: transfers.map((item) => ({ ...item, id: item.localId })),
        },
        documents: { installmentAllocations, installmentPlans, installments, outsidePayments, transactions, transfers },
    };
});

const deleteEntry = FunctionImpl.make(
    spec,
    "deleteEntry",
    Effect.fn("McpEntries.deleteEntry")(
        function* deleteEntry(args) {
            const { userId } = args.user;
            yield* requirePro(userId);
            const reader = yield* DatabaseReader;
            const writer = yield* DatabaseWriter;
            const row = yield* reader
                .table(transactionsTable)
                .get("by_user_and_localId", userId, args.entryId)
                .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
            if (!row || row.deletedAt !== null) {
                return yield* managementError("Entry not found.");
            }
            if ((row.recurringType ?? 0) > 0) {
                return yield* managementError("This entry repeats. Change or stop the schedule in the Outlayr app.");
            }
            if (row.seq !== args.expectedVersion) {
                return yield* managementError("Entry changed. Read its current version and try again.");
            }

            const { books, documents } = yield* entryDeletionBooks(userId);
            const gone = deletionPlan(books, [args.entryId]);
            const now = yield* Clock.currentTimeMillis;
            const counter = yield* seqCounter(userId);
            let seq = counter.nextSeq;
            const dates: number[] = [];
            const removed = {
                installmentAllocations: 0,
                installmentPlans: 0,
                installments: 0,
                outsidePayments: 0,
                transactions: 0,
                transfers: 0,
            };
            const tombstone = (item: { updatedAt: number }) => {
                const stamp = {
                    deletedAt: now,
                    deviceId: MCP_DEVICE_ID,
                    seq,
                    updatedAt: Math.max(now, item.updatedAt + 1),
                };
                seq += 1;
                return stamp;
            };
            for (const item of documents.transactions) {
                if (item.deletedAt === null && gone.transactions.has(item.localId)) {
                    yield* writer.table(transactionsTable).patch(item._id, tombstone(item));
                    dates.push(item.date);
                    removed.transactions += 1;
                }
            }
            for (const item of documents.transfers) {
                if (item.deletedAt === null && gone.transfers.has(item.localId)) {
                    yield* writer.table(transfersTable).patch(item._id, tombstone(item));
                    dates.push(item.date);
                    removed.transfers += 1;
                }
            }
            for (const item of documents.installments) {
                if (item.deletedAt === null && gone.installments.has(item.localId)) {
                    yield* writer.table(installmentsTable).patch(item._id, tombstone(item));
                    removed.installments += 1;
                }
            }
            for (const item of documents.outsidePayments) {
                if (item.deletedAt === null && gone.outsidePayments.has(item.localId)) {
                    yield* writer.table(outsidePaymentsTable).patch(item._id, tombstone(item));
                    dates.push(item.date);
                    removed.outsidePayments += 1;
                }
            }
            for (const item of documents.installmentAllocations) {
                if (item.deletedAt === null && gone.installmentAllocations.has(item.localId)) {
                    yield* writer.table(installmentAllocationsTable).patch(item._id, tombstone(item));
                    removed.installmentAllocations += 1;
                }
            }
            for (const item of documents.installmentPlans) {
                if (item.deletedAt === null && gone.installmentPlans.has(item.localId)) {
                    yield* writer.table(installmentPlansTable).patch(item._id, tombstone(item));
                    removed.installmentPlans += 1;
                }
            }
            yield* counter.advanceTo(seq);
            yield* scheduleCellRefresh(userId, counter.cells, dates);
            yield* scheduleBudgetAlertCheck(userId);
            return { deleted: true as const, removed };
        },
        handleErrors,
        Effect.orDie
    )
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(logEntry),
    Layer.provide(listTags),
    Layer.provide(updateEntry),
    Layer.provide(deleteEntry),
    GroupImpl.finalize
);
