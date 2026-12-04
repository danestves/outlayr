import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    debt: Schema.optional(Param),
    tab: Schema.optional(Param),
});

export const debtsSearch = Schema.toStandardSchemaV1(Search);

export type DebtsSearch = typeof Search.Type;

export interface DebtsPatch {
    debt?: string | null;
    tab?: string | null;
}

export type SetDebtsSearch = (patch: DebtsPatch, options?: { replace?: boolean }) => void;

/** An id no longer on the page opens nothing. */
export const debtFor = (rows: readonly { account: { id: string } }[], id: string | undefined) =>
    id === undefined ? null : (rows.find((row) => row.account.id === id) ?? null);

export const patched = <Current extends DebtsSearch>(search: Current, patch: DebtsPatch) => ({
    ...search,
    ...Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [key, value === null || value === "" ? undefined : value])
    ),
});
