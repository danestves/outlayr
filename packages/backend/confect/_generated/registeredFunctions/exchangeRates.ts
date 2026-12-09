import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../exchangeRates.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../exchangeRates.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["upsertRates"]: RegisteredConvexFunction.register({ ...definitions["upsertRates"], handler: forward(definitions["upsertRates"].handler) }),
["pruneStaleBatch"]: RegisteredConvexFunction.register({ ...definitions["pruneStaleBatch"], handler: forward(definitions["pruneStaleBatch"].handler) }),
["pruneStale"]: RegisteredConvexFunction.register({ ...definitions["pruneStale"], handler: forward(definitions["pruneStale"].handler) }),
["pullRates"]: RegisteredConvexFunction.register({ ...definitions["pullRates"], handler: forward(definitions["pullRates"].handler) }),
["pullRecentRates"]: RegisteredConvexFunction.register({ ...definitions["pullRecentRates"], handler: forward(definitions["pullRecentRates"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../exchangeRates.spec")["default"]>;
