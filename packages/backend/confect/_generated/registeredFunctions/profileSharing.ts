import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../profileSharing.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../profileSharing.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["enabled"]: RegisteredConvexFunction.register({ ...definitions["enabled"], handler: forward(definitions["enabled"].handler) }),
["createInvite"]: RegisteredConvexFunction.register({ ...definitions["createInvite"], handler: forward(definitions["createInvite"].handler) }),
["invite"]: RegisteredConvexFunction.register({ ...definitions["invite"], handler: forward(definitions["invite"].handler) }),
["claim"]: RegisteredConvexFunction.register({ ...definitions["claim"], handler: forward(definitions["claim"].handler) }),
["joined"]: RegisteredConvexFunction.register({ ...definitions["joined"], handler: forward(definitions["joined"].handler) }),
["joinedV2"]: RegisteredConvexFunction.register({ ...definitions["joinedV2"], handler: forward(definitions["joinedV2"].handler) }),
["members"]: RegisteredConvexFunction.register({ ...definitions["members"], handler: forward(definitions["members"].handler) }),
["removeMember"]: RegisteredConvexFunction.register({ ...definitions["removeMember"], handler: forward(definitions["removeMember"].handler) }),
["leave"]: RegisteredConvexFunction.register({ ...definitions["leave"], handler: forward(definitions["leave"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../profileSharing.spec")["default"]>;
