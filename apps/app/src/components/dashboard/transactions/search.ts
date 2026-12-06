import { wallMidnight } from "@outlayr/money/ledger-zone";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { LedgerQuery } from "./model";
import { SORTS, SPANS, TABS } from "./options";
import type { Range, Sort, Span, Tab } from "./options";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    by: Schema.optional(Param),
    entry: Schema.optional(Param),
    from: Schema.optional(Param),
    max: Schema.optional(Param),
    min: Schema.optional(Param),
    merchant: Schema.optional(Param),
    q: Schema.optional(Param),
    sort: Schema.optional(Param),
    span: Schema.optional(Param),
    tags: Schema.optional(Param),
    to: Schema.optional(Param),
    type: Schema.optional(Param),
    view: Schema.optional(Param),
});

export const transactionsSearch = Schema.toStandardSchemaV1(Search);

export type PageSearch = typeof Search.Type;

// Accounts, categories and the month are the dashboard's own params, shared with home.
export type SearchPatch = { [Key in keyof PageSearch | "accounts" | "category" | "period"]?: string | null };

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

const oneOf = <const Value extends string>(values: readonly Value[], value: string | undefined) =>
    values.find((each) => each === value);

const amountOf = (value: string | undefined) => {
    const parsed = value === undefined || value === "" ? Number.NaN : Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

export interface PageQuery extends Omit<LedgerQuery, "accounts" | "categories" | "range" | "sort" | "type"> {
    custom: Partial<Range>;
    loggedBy: readonly string[];
    merchants: readonly string[];
    sort: Sort;
    span: Span | undefined;
    tab: Tab;
    tags: readonly string[];
}

const decoded = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

const listOf = (value: string | undefined) => value?.split(",").filter((each) => each !== "") ?? [];

const realDay = (value: string) => {
    const time = wallMidnight(value);
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

const dayOf = (value: string | undefined) =>
    value !== undefined && DAY.test(value) && realDay(value) ? value : undefined;

/** Reads the page's own search params, dropping anything malformed instead of failing the route. */
export function pageQueryOf(search: PageSearch): PageQuery {
    const from = dayOf(search.from);
    const to = dayOf(search.to);
    return {
        custom: { ...(from !== undefined && { from }), ...(to !== undefined && { to }) },
        loggedBy: listOf(search.by),
        max: amountOf(search.max),
        min: amountOf(search.min),
        merchants: listOf(search.merchant).map(decoded),
        q: search.q ?? "",
        sort: oneOf(SORTS, search.sort) ?? "newest",
        span: oneOf(SPANS, search.span),
        tab: oneOf(TABS, search.type) ?? "all",
        tags: listOf(search.tags),
    };
}

export const merchantParam = (names: readonly string[]) =>
    names.length === 0 ? null : names.map(encodeURIComponent).join(",");

/** Patches the page's params; `null` or an empty string drops one from the URL. */
export const patched = <Search extends PageSearch>(search: Search, patch: SearchPatch) => ({
    ...search,
    ...Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [key, value === null || value === "" ? undefined : value])
    ),
});
