import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../mail.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../mail.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["claimWelcome"]: RegisteredConvexFunction.register({ ...definitions["claimWelcome"], handler: forward(definitions["claimWelcome"].handler) }),
["rememberLanguage"]: RegisteredConvexFunction.register({ ...definitions["rememberLanguage"], handler: forward(definitions["rememberLanguage"].handler) }),
["welcomeRecipient"]: RegisteredConvexFunction.register({ ...definitions["welcomeRecipient"], handler: forward(definitions["welcomeRecipient"].handler) }),
["claimPro"]: RegisteredConvexFunction.register({ ...definitions["claimPro"], handler: forward(definitions["claimPro"].handler) }),
["recipient"]: RegisteredConvexFunction.register({ ...definitions["recipient"], handler: forward(definitions["recipient"].handler) }),
["noticeRecipients"]: RegisteredConvexFunction.register({ ...definitions["noticeRecipients"], handler: forward(definitions["noticeRecipients"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../mail.spec")["default"]>;
