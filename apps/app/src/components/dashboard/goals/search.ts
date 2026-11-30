import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { GoalView } from "./model";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    goal: Schema.optional(Param),
});

export const goalsSearch = Schema.toStandardSchemaV1(Search);

export type GoalsSearch = typeof Search.Type;

export interface GoalsPatch {
    goal?: string | null;
}

export type SetGoalsSearch = (patch: GoalsPatch, options?: { replace?: boolean }) => void;

/** An id no longer on the page opens nothing. */
export const goalFor = (views: readonly GoalView[], id: string | undefined) =>
    id === undefined ? null : (views.find((view) => view.id === id) ?? null);

export const patched = <Current extends GoalsSearch>(search: Current, patch: GoalsPatch) => ({
    ...search,
    ...Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [key, value === null || value === "" ? undefined : value])
    ),
});
