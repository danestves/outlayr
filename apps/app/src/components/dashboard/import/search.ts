import * as Schema from "effect/Schema";

import { Param } from "@/components/dashboard/search-params";

export const importSearch = Schema.toStandardSchemaV1(
    Schema.Struct({ kind: Schema.optional(Param), tab: Schema.optional(Param) })
);
