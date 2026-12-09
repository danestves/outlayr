import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../budgetAlerts.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../budgetAlerts.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["setTarget"]: RegisteredConvexFunction.register({ ...definitions["setTarget"], handler: forward(definitions["setTarget"].handler) }),
["clearTarget"]: RegisteredConvexFunction.register({ ...definitions["clearTarget"], handler: forward(definitions["clearTarget"].handler) }),
["claimDevice"]: RegisteredConvexFunction.register({ ...definitions["claimDevice"], handler: forward(definitions["claimDevice"].handler) }),
["targets"]: RegisteredConvexFunction.register({ ...definitions["targets"], handler: forward(definitions["targets"].handler) }),
["dropTarget"]: RegisteredConvexFunction.register({ ...definitions["dropTarget"], handler: forward(definitions["dropTarget"].handler) }),
["check"]: RegisteredConvexFunction.register({ ...definitions["check"], handler: forward(definitions["check"].handler) }),
["deliver"]: RegisteredConvexFunction.register({ ...definitions["deliver"], handler: forward(definitions["deliver"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../budgetAlerts.spec")["default"]>;
