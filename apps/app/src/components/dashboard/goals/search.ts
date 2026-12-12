import * as Schema from "effect/Schema";

import { Param, searchPatcher } from "@/components/dashboard/search-params";

import type { GoalView } from "./model";

const Search = Schema.Struct({
    goal: Schema.optional(Param),
});

export const goalsSearch = Schema.toStandardSchemaV1(Search);

export type GoalsSearch = typeof Search.Type;

export type GoalsPatch = { [Key in keyof GoalsSearch]?: string | null };

export type SetGoalsSearch = (patch: GoalsPatch, options?: { replace?: boolean }) => void;

/** An id no longer on the page opens nothing. */
export const goalFor = (views: readonly GoalView[], id: string | undefined) =>
    id === undefined ? null : (views.find((view) => view.id === id) ?? null);

export const patched = searchPatcher<GoalsSearch, GoalsPatch>();
