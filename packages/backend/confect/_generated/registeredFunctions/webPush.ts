import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../webPush.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../webPush.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["config"]: RegisteredConvexFunction.register({ ...definitions["config"], handler: forward(definitions["config"].handler) }),
["mine"]: RegisteredConvexFunction.register({ ...definitions["mine"], handler: forward(definitions["mine"].handler) }),
["save"]: RegisteredConvexFunction.register({ ...definitions["save"], handler: forward(definitions["save"].handler) }),
["remove"]: RegisteredConvexFunction.register({ ...definitions["remove"], handler: forward(definitions["remove"].handler) }),
["due"]: RegisteredConvexFunction.register({ ...definitions["due"], handler: forward(definitions["due"].handler) }),
["markSent"]: RegisteredConvexFunction.register({ ...definitions["markSent"], handler: forward(definitions["markSent"].handler) }),
["drop"]: RegisteredConvexFunction.register({ ...definitions["drop"], handler: forward(definitions["drop"].handler) }),
["sendDue"]: RegisteredConvexFunction.register({ ...definitions["sendDue"], handler: forward(definitions["sendDue"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../webPush.spec")["default"]>;
