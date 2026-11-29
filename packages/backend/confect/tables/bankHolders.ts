import { Table } from "@confect/core";
import { BankLinkIntent, BankingProviderName } from "@outlayr/banking/provider";
import * as Schema from "effect/Schema";

import { Id } from "../_generated/id";

export default Table.make(() =>
    Schema.Struct({
        holder: Schema.String,
        // The sign-in still in flight, so finishLink judges it by why it started and not by a later status read.
        pendingLink: Schema.optional(
            Schema.Struct({
                intent: BankLinkIntent,
                repair: Id("bankAccounts"),
                sessionId: Schema.String,
            })
        ),
        provider: BankingProviderName,
        userId: Schema.String,
    })
).index("by_userId_and_provider", ["userId", "provider"]);
