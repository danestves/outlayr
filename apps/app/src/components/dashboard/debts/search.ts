import * as Schema from "effect/Schema";

import { Param, searchPatcher } from "@/components/dashboard/search-params";

const Search = Schema.Struct({
    debt: Schema.optional(Param),
    tab: Schema.optional(Param),
});

export const debtsSearch = Schema.toStandardSchemaV1(Search);

export type DebtsSearch = typeof Search.Type;

export type DebtsPatch = { [Key in keyof DebtsSearch]?: string | null };

export type SetDebtsSearch = (patch: DebtsPatch, options?: { replace?: boolean }) => void;

export const patched = searchPatcher<DebtsSearch, DebtsPatch>();
