import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../enrichment.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../enrichment.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["groundedConsent"]: RegisteredConvexFunction.register({ ...definitions["groundedConsent"], handler: forward(definitions["groundedConsent"].handler) }),
["merchantNames"]: RegisteredConvexFunction.register({ ...definitions["merchantNames"], handler: forward(definitions["merchantNames"].handler) }),
["suggest"]: RegisteredConvexFunction.register({ ...definitions["suggest"], handler: forward(definitions["suggest"].handler) }),
["submitWebsite"]: RegisteredConvexFunction.register({ ...definitions["submitWebsite"], handler: forward(definitions["submitWebsite"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../enrichment.spec")["default"]>;
