import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../photos.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../photos.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["requestUpload"]: RegisteredConvexFunction.register({ ...definitions["requestUpload"], handler: forward(definitions["requestUpload"].handler) }),
["callerId"]: RegisteredConvexFunction.register({ ...definitions["callerId"], handler: forward(definitions["callerId"].handler) }),
["confirmUpload"]: RegisteredConvexFunction.register({ ...definitions["confirmUpload"], handler: forward(definitions["confirmUpload"].handler) }),
["recordPhotoSize"]: RegisteredConvexFunction.register({ ...definitions["recordPhotoSize"], handler: forward(definitions["recordPhotoSize"].handler) }),
["isUnweighed"]: RegisteredConvexFunction.register({ ...definitions["isUnweighed"], handler: forward(definitions["isUnweighed"].handler) }),
["discardPhotoSize"]: RegisteredConvexFunction.register({ ...definitions["discardPhotoSize"], handler: forward(definitions["discardPhotoSize"].handler) }),
["discardUnweighedPhotoSize"]: RegisteredConvexFunction.register({ ...definitions["discardUnweighedPhotoSize"], handler: forward(definitions["discardUnweighedPhotoSize"].handler) }),
["weighUpload"]: RegisteredConvexFunction.register({ ...definitions["weighUpload"], handler: forward(definitions["weighUpload"].handler) }),
["readUrls"]: RegisteredConvexFunction.register({ ...definitions["readUrls"], handler: forward(definitions["readUrls"].handler) }),
["releaseUnreferenced"]: RegisteredConvexFunction.register({ ...definitions["releaseUnreferenced"], handler: forward(definitions["releaseUnreferenced"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../photos.spec")["default"]>;
