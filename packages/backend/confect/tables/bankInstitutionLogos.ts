import { Table } from "@confect/core";
import { BankingProviderName } from "@outlayr/banking/provider";
import * as Schema from "effect/Schema";

// Logos live apart from the institution row: a list can carry ten thousand base64 images, and rewriting them
// inline on each sync would bloat the database. The hash lets a sync skip an unchanged image.
export default Table.make(() =>
    Schema.Struct({
        contentType: Schema.String,
        data: Schema.String,
        externalId: Schema.String,
        hash: Schema.String,
        provider: BankingProviderName,
    })
).index("by_provider_and_externalId", ["provider", "externalId"]);
