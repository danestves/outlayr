import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    account: Schema.optional(Param),
    month: Schema.optional(Param),
    plan: Schema.optional(Param),
});

export const installmentsSearch = Schema.toStandardSchemaV1(Search);

export type InstallmentsSearch = typeof Search.Type;

export interface InstallmentsPatch {
    account?: string | null;
    month?: string | null;
    plan?: string | null;
}

export type SetInstallmentsSearch = (patch: InstallmentsPatch, options?: { replace?: boolean }) => void;

export const patched = <Current extends InstallmentsSearch>(search: Current, patch: InstallmentsPatch) => ({
    ...search,
    ...Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [key, value === null || value === "" ? undefined : value])
    ),
});
