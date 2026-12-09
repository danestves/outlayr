import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../revenuecat.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../revenuecat.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["mirrorSubscriber"]: RegisteredConvexFunction.register({ ...definitions["mirrorSubscriber"], handler: forward(definitions["mirrorSubscriber"].handler) }),
["mirroredEntitlement"]: RegisteredConvexFunction.register({ ...definitions["mirroredEntitlement"], handler: forward(definitions["mirroredEntitlement"].handler) }),
["sessionUserId"]: RegisteredConvexFunction.register({ ...definitions["sessionUserId"], handler: forward(definitions["sessionUserId"].handler) }),
["syncFromStore"]: RegisteredConvexFunction.register({ ...definitions["syncFromStore"], handler: forward(definitions["syncFromStore"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../revenuecat.spec")["default"]>;
