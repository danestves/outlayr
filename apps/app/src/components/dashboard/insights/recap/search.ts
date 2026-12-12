import * as Schema from "effect/Schema";

import { Param } from "@/components/dashboard/search-params";

const Search = Schema.Struct({
    offer: Schema.optional(Param),
});

export const recapSearch = Schema.toStandardSchemaV1(Search);

export type RecapSearch = typeof Search.Type;

/** The row opens the recap with the offer footer; any value in the address means it was asked for. */
export const offerAsked = (search: RecapSearch) => search.offer !== undefined;
