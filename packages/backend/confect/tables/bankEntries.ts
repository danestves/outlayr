import { Table } from "@confect/core";
import { BankTransactionStatus } from "@outlayr/banking/provider";
import * as Schema from "effect/Schema";

import { Id } from "../_generated/id";

// What the server last wrote for one bank transaction. The ledger row is the user's once edited, so each update
// compares the row with this record and leaves a field alone when the user changed it.
export default Table.make(() =>
    Schema.Struct({
        amount: Schema.Number,
        bankAccountId: Id("bankAccounts"),
        date: Schema.Number,
        // Set when the user says the two entries are not a payment, so the pair is never suggested again.
        dismissedAt: Schema.optional(Schema.Number),
        key: Schema.String,
        localId: Schema.String,
        note: Schema.String,
        // When the bank posted it, in ms; a charge still pending at a snapshot carries none.
        postedAt: Schema.optional(Schema.Number),
        // A linked record names a row the user logged before the bank reported it, so a void must not delete it.
        origin: Schema.Literals(["filed", "linked"]),
        status: BankTransactionStatus,
        // Set when the two legs became one transfer, so a later pull neither pairs nor revives the rows.
        transferId: Schema.optional(Schema.String),
        userId: Schema.String,
        // The values the bank last wrote to the row, or reported when it linked it, compared field by field.
        written: Schema.Struct({
            amount: Schema.Number,
            date: Schema.Number,
            note: Schema.String,
        }),
    })
)
    .index("by_userId", ["userId", "key"])
    .index("by_userId_and_localId", ["userId", "localId"])
    .index("by_bankAccountId", ["bankAccountId"])
    .index("by_bankAccountId_and_date", ["bankAccountId", "date"])
    .index("by_bankAccountId_and_postedAt", ["bankAccountId", "postedAt"])
    .index("by_bankAccountId_and_status", ["bankAccountId", "status"]);
