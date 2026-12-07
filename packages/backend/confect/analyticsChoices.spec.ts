import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

export const SharedBy = Schema.Struct({ email: Schema.String, name: Schema.String });

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ deviceId: Schema.String, profileId: Schema.String, share: Schema.Boolean }),
            name: "set",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ deviceId: Schema.String }),
            name: "clear",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ userId: Schema.String }),
            name: "sharedBy",
            returns: () => Schema.NullOr(SharedBy),
        })
    );
