import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { DIMENSIONS, METRICS } from "./options";
import type { Dimension, Metric } from "./options";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    by: Schema.optional(Param),
    show: Schema.optional(Param),
    tag: Schema.optional(Param),
});

export const breakdownSearch = Schema.toStandardSchemaV1(Search);

export type BreakdownSearch = typeof Search.Type;

const oneOf = <const Value extends string>(values: readonly Value[], value: string | undefined) =>
    values.find((each) => each === value);

export interface BreakdownView {
    dimension: Dimension;
    metric: Metric;
    tag: string | null;
}

/** The page's own params as the model reads them, anything malformed falling back to the default. */
export const viewOf = (search: BreakdownSearch): BreakdownView => ({
    dimension: oneOf(DIMENSIONS, search.by) ?? "category",
    metric: oneOf(METRICS, search.show) ?? "spent",
    tag: search.tag ?? null,
});

/** The page's own params, plus the category that lives with the other dashboard filters. */
export type ViewPatch = { [Key in keyof BreakdownSearch]?: string | null } & { category?: string | null };

export const patched = (prev: BreakdownSearch, patch: ViewPatch): BreakdownSearch => {
    // Links saved before the pivot replaced the comparison still carry its basis, which nothing reads now.
    const next: Record<string, string | undefined> = Object.fromEntries(
        Object.entries(prev).filter(([key]) => key !== "compare")
    );
    for (const [key, value] of Object.entries(patch)) {
        if (key === "by" || key === "show" || key === "tag" || key === "category") {
            next[key] = value ?? undefined;
        }
    }
    return next;
};
