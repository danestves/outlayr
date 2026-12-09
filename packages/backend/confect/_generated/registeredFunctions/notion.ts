import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../notion.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../notion.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["connected"]: RegisteredConvexFunction.register({ ...definitions["connected"], handler: forward(definitions["connected"].handler) }),
["sources"]: RegisteredConvexFunction.register({ ...definitions["sources"], handler: forward(definitions["sources"].handler) }),
["tables"]: RegisteredConvexFunction.register({ ...definitions["tables"], handler: forward(definitions["tables"].handler) }),
["disconnect"]: RegisteredConvexFunction.register({ ...definitions["disconnect"], handler: forward(definitions["disconnect"].handler) }),
["forget"]: RegisteredConvexFunction.register({ ...definitions["forget"], handler: forward(definitions["forget"].handler) }),
["revoke"]: RegisteredConvexFunction.register({ ...definitions["revoke"], handler: forward(definitions["revoke"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../notion.spec")["default"]>;
