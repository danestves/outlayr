import * as Schema from "effect/Schema";

import { Param } from "@/components/dashboard/search-params";

const Search = Schema.Struct({
    finding: Schema.optional(Param),
});

export const overviewSearch = Schema.toStandardSchemaV1(Search);
