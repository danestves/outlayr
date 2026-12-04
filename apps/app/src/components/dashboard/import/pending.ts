import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { ImportPlan } from "@/lib/import-writes";

const PlannedAccount = Schema.Struct({
    currency: Schema.String,
    id: Schema.String,
    kind: Schema.Literals(["account", "card"]),
    name: Schema.String,
});

const PlannedCategory = Schema.Struct({ id: Schema.String, income: Schema.Boolean, name: Schema.String });

const PlannedEntry = Schema.Struct({
    accountId: Schema.NullOr(Schema.String),
    amount: Schema.Number,
    at: Schema.Number,
    categoryId: Schema.NullOr(Schema.String),
    currency: Schema.String,
    details: Schema.String,
    id: Schema.String,
    income: Schema.Boolean,
    note: Schema.String,
});

const Plan = Schema.Struct({
    accounts: Schema.Array(PlannedAccount),
    categories: Schema.Array(PlannedCategory),
    entries: Schema.Array(PlannedEntry),
});

const RowId = Schema.Struct({ id: Schema.String, index: Schema.Number });

const RowLink = Schema.Struct({ id: Schema.NullOr(Schema.String), key: Schema.String });

/** A write whose commit never settled: replaying it with these ids cannot double the rows that landed. */
export const Pending = Schema.Struct({
    /** Where each account-column value went, as the first attempt read it. */
    accountOf: Schema.Array(RowLink),
    at: Schema.Number,
    /** Whether the first attempt's statement and rows shared one currency. */
    balanceCheck: Schema.Boolean,
    /** Which category each merchant group got, as the first attempt read it. */
    categoryOf: Schema.Array(RowLink),
    draftId: Schema.String,
    duplicates: Schema.Number,
    entryOf: Schema.Array(RowId),
    plan: Plan,
});
export type Pending = typeof Pending.Type;

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Pending));

export const decodePending = (raw: string) => Option.getOrNull(decode(raw));

const links = (map: ReadonlyMap<string, string | null>) => [...map].map(([key, id]) => ({ id, key }));

export function pendingOf({
    accountOf,
    at,
    balanceCheck,
    categoryOf,
    draftId,
    duplicates,
    entryOf,
    plan,
}: {
    accountOf: ReadonlyMap<string, string | null>;
    at: number;
    balanceCheck: boolean;
    categoryOf: ReadonlyMap<string, string | null>;
    draftId: string;
    duplicates: number;
    entryOf: ReadonlyMap<number, string>;
    plan: ImportPlan;
}): Pending {
    return {
        accountOf: links(accountOf),
        at,
        balanceCheck,
        categoryOf: links(categoryOf),
        draftId,
        duplicates,
        entryOf: [...entryOf].map(([index, id]) => ({ id, index })),
        plan,
    };
}
