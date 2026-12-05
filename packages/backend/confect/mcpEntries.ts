import { EntryKind } from "@outlayr/money/ledger-view";
import { fromWall, isoDay, wallNoon } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { MAX_AMOUNT } from "./lib/sanitizeLimits";
import { sha256Hex } from "./lib/sha256Hex";

export const MCP_DEVICE_ID = "mcp";

export const MEMORY_WINDOW = 500;
export const TAG_NAME_LIMIT = 24;
export const MAX_TAGS = 10;
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const RepeatEvery = Schema.Literals(["day", "week", "month", "year"]);

export const REPEAT_TYPE: Record<typeof RepeatEvery.Type, number> = {
    day: RECURRING_TYPE.daily,
    month: RECURRING_TYPE.monthly,
    week: RECURRING_TYPE.weekly,
    year: RECURRING_TYPE.yearly,
};

export const repeatEvery = (type: number): typeof RepeatEvery.Type | undefined => {
    if (type === RECURRING_TYPE.daily) {
        return "day";
    }
    if (type === RECURRING_TYPE.weekly) {
        return "week";
    }
    if (type === RECURRING_TYPE.monthly) {
        return "month";
    }
    if (type === RECURRING_TYPE.yearly) {
        return "year";
    }
    return undefined;
};

export const RepeatInput = Schema.Struct({
    every: RepeatEvery,
    interval: Schema.optional(Schema.Int.check(Schema.isBetween({ maximum: 365, minimum: 1 }))),
    until: Schema.optional(Schema.String),
});

export const LoggedRepeat = Schema.Struct({
    every: RepeatEvery,
    interval: Schema.Number,
    until: Schema.NullOr(Schema.String),
});

export const LogEntryInput = {
    account: Schema.optional(Schema.String),
    amount: Schema.Number,
    category: Schema.optional(Schema.String),
    categoryId: Schema.optional(Schema.String),
    currency: Schema.optional(Schema.String),
    date: Schema.optional(Schema.String),
    idempotencyKey: Schema.optional(Schema.String),
    kind: EntryKind,
    note: Schema.optional(Schema.String),
    repeat: Schema.optional(RepeatInput),
    tags: Schema.optional(Schema.Array(Schema.String)),
};

export const LoggedEntry = Schema.Struct({
    account: Schema.NullOr(Schema.String),
    amount: Schema.Number,
    category: Schema.NullOr(Schema.String),
    categoryId: Schema.NullOr(Schema.String),
    currency: Schema.String,
    date: Schema.String,
    id: Schema.String,
    kind: EntryKind,
    note: Schema.String,
    repeat: Schema.NullOr(LoggedRepeat),
    tags: Schema.mutable(Schema.Array(Schema.String)),
    version: Schema.Number,
});

export const TagSummary = Schema.Struct({
    entries: Schema.Number,
    id: Schema.String,
    name: Schema.String,
});

export const Tags = Schema.mutable(Schema.Array(TagSummary));

export const UpdateEntryInput = {
    accountId: Schema.optional(Schema.NullOr(Schema.String)),
    amount: Schema.optional(Schema.Number),
    categoryId: Schema.optional(Schema.NullOr(Schema.String)),
    currency: Schema.optional(Schema.String),
    date: Schema.optional(Schema.String),
    entryId: Schema.String,
    expectedVersion: Schema.Number,
    kind: Schema.optional(EntryKind),
    note: Schema.optional(Schema.String),
};

export const DeleteEntryInput = {
    entryId: Schema.String,
    expectedVersion: Schema.Number,
};

export const RemovedEntryRows = Schema.Struct({
    installmentAllocations: Schema.Number,
    installmentPlans: Schema.Number,
    installments: Schema.Number,
    outsidePayments: Schema.Number,
    transactions: Schema.Number,
    transfers: Schema.Number,
});

export const DeletedEntry = Schema.Struct({
    deleted: Schema.Literal(true),
    removed: RemovedEntryRows,
});

export const fold = (name: string) => name.trim().toLowerCase();

export const normalizeTagName = (raw: string) =>
    raw.replace(/^#+/, "").trim().replaceAll(/\s+/g, " ").slice(0, TAG_NAME_LIMIT);

export const tagKey = (name: string) => normalizeTagName(name).toLocaleLowerCase();

/** The live tag names on one entry, each once, in the order `liveTags` sorts them. */
export const linkedTagNames = (
    tags: readonly { deletedAt: number | null; localId: string; name: string }[],
    links: readonly { deletedAt: number | null; tagId: string }[]
) => {
    const live = new Map(
        tags.filter((tag) => tag.deletedAt === null && tag.name !== "").map((tag) => [tag.localId, tag.name])
    );
    const names = new Set<string>();
    for (const link of links) {
        const name = link.deletedAt === null ? live.get(link.tagId) : undefined;
        if (name !== undefined) {
            names.add(name);
        }
    }
    return [...names].toSorted((a, b) => tagKey(a).localeCompare(tagKey(b)));
};

export const choicesOf = (rows: readonly { name: string | null }[]) => [
    ...new Set(rows.flatMap((row) => (row.name ? [row.name] : []))),
];

const choiceHint = (choices: readonly string[]) => `Use one of: ${choices.join(", ") || "none"}.`;

export class EntryNeedsPro extends Schema.TaggedError<EntryNeedsPro>()("EntryNeedsPro", {
    message: Schema.String.pipe(
        Schema.withConstructorDefault(
            Effect.succeed(
                "Adding entries needs Outlayr Pro: only Pro syncs, so the user's devices would never receive it."
            )
        )
    ),
}) {}

export class UnknownCurrency extends Schema.TaggedError<UnknownCurrency>()("UnknownCurrency", {
    currency: Schema.String,
}) {
    override get message(): string {
        return `"${this.currency}" is not a currency Outlayr knows. Use an ISO 4217 code such as USD, or USDT and USDC for the stablecoins Tether and USD Coin.`;
    }
}

export class InvalidAmount extends Schema.TaggedError<InvalidAmount>()("InvalidAmount", {
    reason: Schema.Literals(["notANumber", "tooLarge", "zero"]),
}) {
    override get message(): string {
        return {
            notANumber: "amount must be a number.",
            tooLarge: `amount must be at most ${MAX_AMOUNT.toLocaleString("en-US")}.`,
            zero: "amount must not be zero.",
        }[this.reason];
    }
}

export class AmbiguousName extends Schema.TaggedError<AmbiguousName>()("AmbiguousName", {
    label: Schema.String,
    wanted: Schema.String,
}) {
    override get message(): string {
        return `More than one ${this.label} is named "${this.wanted}". Ask the user to rename one in Outlayr.`;
    }
}

export class UnknownName extends Schema.TaggedError<UnknownName>()("UnknownName", {
    choices: Schema.Array(Schema.String),
    label: Schema.String,
    wanted: Schema.String,
}) {
    override get message(): string {
        return `No ${this.label} is named "${this.wanted}". ${choiceHint(this.choices)}`;
    }
}

export class CategoryRequired extends Schema.TaggedError<CategoryRequired>()("CategoryRequired", {
    choices: Schema.Array(Schema.String),
    kind: EntryKind,
}) {
    override get message(): string {
        return `Pass a category for this ${this.kind}. ${choiceHint(this.choices)}`;
    }
}

export class InvalidDate extends Schema.TaggedError<InvalidDate>()("InvalidDate", { date: Schema.String }) {
    override get message(): string {
        return `date must be a calendar day as YYYY-MM-DD; got "${this.date}".`;
    }
}

export class LoggedEntryDeleted extends Schema.TaggedError<LoggedEntryDeleted>()("LoggedEntryDeleted", {
    message: Schema.String.pipe(
        Schema.withConstructorDefault(Effect.succeed("The entry saved with this idempotency key was deleted."))
    ),
}) {}

export class IdempotencyKeyReused extends Schema.TaggedError<IdempotencyKeyReused>()("IdempotencyKeyReused", {
    message: Schema.String.pipe(
        Schema.withConstructorDefault(Effect.succeed("This idempotencyKey was already used for a different entry."))
    ),
}) {}

export class TooManyTags extends Schema.TaggedError<TooManyTags>()("TooManyTags", {
    message: Schema.String.pipe(Schema.withConstructorDefault(Effect.succeed("Pass at most 10 tags."))),
}) {}

export class InvalidTagName extends Schema.TaggedError<InvalidTagName>()("InvalidTagName", {
    name: Schema.String,
}) {
    override get message(): string {
        return `"${this.name}" is not a usable tag name.`;
    }
}

export class RepeatUntilBeforeDate extends Schema.TaggedError<RepeatUntilBeforeDate>()("RepeatUntilBeforeDate", {
    date: Schema.String,
}) {
    override get message(): string {
        return `until must not be before the entry's date; got "${this.date}".`;
    }
}

export function named<T extends { name: string | null }>(
    rows: readonly T[],
    wanted: string,
    label: string
): Effect.Effect<T, AmbiguousName | UnknownName> {
    const matches = rows.filter((row) => row.name !== null && fold(row.name) === fold(wanted));
    const [match] = matches;
    if (matches.length === 1 && match) {
        return Effect.succeed(match);
    }
    if (matches.length > 1) {
        return Effect.fail(new AmbiguousName({ label, wanted }));
    }
    return Effect.fail(new UnknownName({ choices: choicesOf(rows), label, wanted }));
}

export function entryInstant(
    date: string | undefined,
    now: number,
    offsetAt: OffsetAt
): Effect.Effect<number, InvalidDate> {
    const wanted = date?.trim();
    if (!wanted || wanted === isoDay(now, offsetAt(now))) {
        return Effect.succeed(now);
    }
    const noon = wallNoon(wanted);
    if (!ISO_DATE.test(wanted) || Number.isNaN(noon) || isoDay(noon, 0) !== wanted) {
        return Effect.fail(new InvalidDate({ date: wanted }));
    }
    return Effect.succeed(fromWall(noon, offsetAt));
}

export function dayInstant(day: string, offsetAt: OffsetAt): Effect.Effect<number, InvalidDate> {
    const wanted = day.trim();
    const noon = wallNoon(wanted);
    if (!ISO_DATE.test(wanted) || Number.isNaN(noon) || isoDay(noon, 0) !== wanted) {
        return Effect.fail(new InvalidDate({ date: wanted }));
    }
    return Effect.succeed(fromWall(noon, offsetAt));
}

export const keyedLocalId = Effect.fn("McpEntries.keyedLocalId")(function* keyedLocalId(userId: string, key: string) {
    const hex = yield* sha256Hex(`${userId}:${key}`);
    const variant = ((Number.parseInt(hex.charAt(16), 16) % 4) + 8).toString(16);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
});
