import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

// A confirmed card payment owns the two ledger rows it tombstoned. The bank entry that recorded the pair is deleted
// on disconnect, so this backend-only table is the authority; it holds ids only, never bank data.
export default Table.make(() =>
    Schema.Struct({
        localId: Schema.String,
        transferId: Schema.String,
        userId: Schema.String,
    })
)
    .index("by_userId", ["userId"])
    .index("by_userId_and_localId", ["userId", "localId"]);
