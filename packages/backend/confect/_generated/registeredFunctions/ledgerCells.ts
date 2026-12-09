import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../ledgerCells.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../ledgerCells.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["build"]: RegisteredConvexFunction.register({ ...definitions["build"], handler: forward(definitions["build"].handler) }),
["refresh"]: RegisteredConvexFunction.register({ ...definitions["refresh"], handler: forward(definitions["refresh"].handler) }),
["rebuild"]: RegisteredConvexFunction.register({ ...definitions["rebuild"], handler: forward(definitions["rebuild"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../ledgerCells.spec")["default"]>;
