import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

import { ApnsEnvironment } from "./captureKeys";

export default Table.make(() =>
    Schema.Struct({
        deviceId: Schema.String,
        environment: ApnsEnvironment,
        hideAmounts: Schema.Boolean,
        language: Schema.String,
        token: Schema.String,
        userId: Schema.String,
    })
)
    .index("by_user_and_device", ["userId", "deviceId"])
    .index("by_token", ["token"])
    .index("by_device", ["deviceId"]);
