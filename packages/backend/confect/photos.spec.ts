import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

import { ProfileId } from "./sync";

const PhotoUrl = Schema.Struct({ key: Schema.String, url: Schema.String });

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.publicMutation({
            name: "requestUpload",
            args: () => ({
                bytes: Schema.optional(Schema.Number),
                name: Schema.String,
                profileId: Schema.optional(ProfileId),
            }),
            returns: () =>
                Schema.Struct({
                    key: Schema.String,
                    method: Schema.Literals(["POST", "PUT"]),
                    url: Schema.String,
                }),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "callerId",
            args: () => ({}),
            returns: () => Schema.String,
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            name: "confirmUpload",
            // A component storage id is not an app `_storage` id, so it cannot be typed as one.
            args: () => ({ key: Schema.String, storageId: Schema.optional(Schema.String) }),
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "recordPhotoSize",
            args: () => ({ bytes: Schema.Number, key: Schema.String }),
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "isUnweighed",
            args: () => ({ key: Schema.String }),
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "discardPhotoSize",
            args: () => ({ key: Schema.String }),
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "discardUnweighedPhotoSize",
            args: () => ({ key: Schema.String }),
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalAction({
            name: "weighUpload",
            args: () => ({ key: Schema.String }),
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            name: "readUrls",
            args: () => ({ keys: Schema.Array(Schema.String) }),
            returns: () => Schema.Array(PhotoUrl),
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            name: "releaseUnreferenced",
            args: () => ({ key: Schema.String, profileId: Schema.optional(ProfileId) }),
            returns: () => Schema.Struct({ released: Schema.Boolean }),
        })
    );
