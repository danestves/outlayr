import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

export default Table.make(() =>
    Schema.Struct({
        deviceId: Schema.String,
        profileId: Schema.String,
        share: Schema.Boolean,
        userId: Schema.String,
    })
)
    .index("by_userId", ["userId"])
    .index("by_user_device_and_profile", ["userId", "deviceId", "profileId"]);
