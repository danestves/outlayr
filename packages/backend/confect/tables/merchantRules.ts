import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

export default Table.make(() =>
    Schema.Struct({
        categoryId: Schema.String,
        currency: Schema.NullOr(Schema.String),
        descriptor: Schema.String,
        displayName: Schema.String,
        icon: Schema.optional(Schema.NullOr(Schema.String)),
        imageKey: Schema.optional(Schema.NullOr(Schema.String)),
        key: Schema.String,
        userId: Schema.String,
    })
)
    .index("by_userId", ["userId"])
    .index("by_userId_and_key", ["userId", "key"])
    .index("by_user_and_imageKey", ["userId", "imageKey"]);
