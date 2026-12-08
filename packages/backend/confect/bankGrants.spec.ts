import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.internalMutation({
            name: "seal",
            args: () => ({ grant: Schema.String }),
            returns: () => Schema.String,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "open",
            args: () => ({ sealed: Schema.String }),
            returns: () => Schema.String,
        })
    );
