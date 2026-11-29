import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { BudgetLine, OpenLine } from "./model";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    budget: Schema.optional(Param),
    tab: Schema.optional(Param),
});

export const budgetsSearch = Schema.toStandardSchemaV1(Search);

export type BudgetsSearch = typeof Search.Type;

export type BudgetsPatch = { [Key in keyof BudgetsSearch]?: string | null };

export type SetBudgetsSearch = (patch: BudgetsPatch, options?: { replace?: boolean }) => void;

export const BUDGET_TABS = ["budgets", "over", "open"] as const;

export type BudgetTab = (typeof BUDGET_TABS)[number];

export const tabOf = (search: BudgetsSearch): BudgetTab =>
    search.tab === "over" || search.tab === "open" ? search.tab : "budgets";

export const OVERALL = "overall";

const OPEN = "open:";

export type BudgetRow =
    | { id: string; kind: "all" }
    | { id: string; kind: "limit"; line: BudgetLine }
    | { id: string; kind: "open"; line: OpenLine };

export type LimitRow = Extract<BudgetRow, { kind: "limit" }>;

/** The first row while no overall limit exists: every category limit read together. */
export const allRowOf = (): BudgetRow => ({ id: OVERALL, kind: "all" });

/** The param a row opens: the overall limit by name, a category budget by its id, an open category by its own. */
export const rowOf = (line: BudgetLine): LimitRow => ({
    id: line.categoryId === null ? OVERALL : line.id,
    kind: "limit",
    line,
});

export const openId = (categoryId: string) => `${OPEN}${categoryId}`;

export const openRowOf = (line: OpenLine): BudgetRow => ({ id: openId(line.categoryId), kind: "open", line });

/** An id this month no longer holds opens nothing. */
export const rowFor = (rows: readonly BudgetRow[], id: string | undefined) => rows.find((row) => row.id === id) ?? null;

export const patched = <Current extends BudgetsSearch>(search: Current, patch: BudgetsPatch) => ({
    ...search,
    ...Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [key, value === null || value === "" ? undefined : value])
    ),
});
