import * as Schema from "effect/Schema";

import { Param, searchPatcher } from "@/components/dashboard/search-params";

const Search = Schema.Struct({
    account: Schema.optional(Param),
    month: Schema.optional(Param),
    plan: Schema.optional(Param),
});

export const installmentsSearch = Schema.toStandardSchemaV1(Search);

export type InstallmentsSearch = typeof Search.Type;

export type InstallmentsPatch = { [Key in keyof InstallmentsSearch]?: string | null };

export type SetInstallmentsSearch = (patch: InstallmentsPatch, options?: { replace?: boolean }) => void;

export const patched = searchPatcher<InstallmentsSearch, InstallmentsPatch>();
