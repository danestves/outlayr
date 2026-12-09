import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../sync.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../sync.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["push"]: RegisteredConvexFunction.register({ ...definitions["push"], handler: forward(definitions["push"].handler) }),
["pushV2"]: RegisteredConvexFunction.register({ ...definitions["pushV2"], handler: forward(definitions["pushV2"].handler) }),
["pullSince"]: RegisteredConvexFunction.register({ ...definitions["pullSince"], handler: forward(definitions["pullSince"].handler) }),
["pullSinceV2"]: RegisteredConvexFunction.register({ ...definitions["pullSinceV2"], handler: forward(definitions["pullSinceV2"].handler) }),
["pullRecent"]: RegisteredConvexFunction.register({ ...definitions["pullRecent"], handler: forward(definitions["pullRecent"].handler) }),
["currentSeq"]: RegisteredConvexFunction.register({ ...definitions["currentSeq"], handler: forward(definitions["currentSeq"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../sync.spec")["default"]>;
