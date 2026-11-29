import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

export default Table.make(() =>
    Schema.Struct({
        fingerprint: Schema.String,
        localId: Schema.String,
        userId: Schema.String,
    })
)
    .index("by_userId", ["userId"])
    .index("by_userId_and_localId", ["userId", "localId"]);
