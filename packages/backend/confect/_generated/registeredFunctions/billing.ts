import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../billing.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../billing.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["createCheckout"]: RegisteredConvexFunction.register({ ...definitions["createCheckout"], handler: forward(definitions["createCheckout"].handler) }),
["confirmCheckout"]: RegisteredConvexFunction.register({ ...definitions["confirmCheckout"], handler: forward(definitions["confirmCheckout"].handler) }),
["restore"]: RegisteredConvexFunction.register({ ...definitions["restore"], handler: forward(definitions["restore"].handler) }),
["openPortal"]: RegisteredConvexFunction.register({ ...definitions["openPortal"], handler: forward(definitions["openPortal"].handler) }),
["plan"]: RegisteredConvexFunction.register({ ...definitions["plan"], handler: forward(definitions["plan"].handler) }),
["ledgerDay"]: RegisteredConvexFunction.register({ ...definitions["ledgerDay"], handler: forward(definitions["ledgerDay"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../billing.spec")["default"]>;
