import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../referrals.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../referrals.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["inviter"]: RegisteredConvexFunction.register({ ...definitions["inviter"], handler: forward(definitions["inviter"].handler) }),
["ensureCode"]: RegisteredConvexFunction.register({ ...definitions["ensureCode"], handler: forward(definitions["ensureCode"].handler) }),
["overview"]: RegisteredConvexFunction.register({ ...definitions["overview"], handler: forward(definitions["overview"].handler) }),
["redeem"]: RegisteredConvexFunction.register({ ...definitions["redeem"], handler: forward(definitions["redeem"].handler) }),
["claim"]: RegisteredConvexFunction.register({ ...definitions["claim"], handler: forward(definitions["claim"].handler) }),
["pendingGrant"]: RegisteredConvexFunction.register({ ...definitions["pendingGrant"], handler: forward(definitions["pendingGrant"].handler) }),
["revoked"]: RegisteredConvexFunction.register({ ...definitions["revoked"], handler: forward(definitions["revoked"].handler) }),
["grant"]: RegisteredConvexFunction.register({ ...definitions["grant"], handler: forward(definitions["grant"].handler) }),
["releaseBanked"]: RegisteredConvexFunction.register({ ...definitions["releaseBanked"], handler: forward(definitions["releaseBanked"].handler) }),
["bankedMonths"]: RegisteredConvexFunction.register({ ...definitions["bankedMonths"], handler: forward(definitions["bankedMonths"].handler) }),
["sweepGrants"]: RegisteredConvexFunction.register({ ...definitions["sweepGrants"], handler: forward(definitions["sweepGrants"].handler) }),
["rewardPaidFriends"]: RegisteredConvexFunction.register({ ...definitions["rewardPaidFriends"], handler: forward(definitions["rewardPaidFriends"].handler) }),
["creditBanked"]: RegisteredConvexFunction.register({ ...definitions["creditBanked"], handler: forward(definitions["creditBanked"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../referrals.spec")["default"]>;
