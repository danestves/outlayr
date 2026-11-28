import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

// Debounce: one pending check per ledger, rewritten rather than stacked.
export default Table.make(() =>
    Schema.Struct({
        dueAt: Schema.Number,
        ledgerKey: Schema.String,
    })
).index("by_ledger", ["ledgerKey"]);
