import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../voiceEntry.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../voiceEntry.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["startThread"]: RegisteredConvexFunction.register({ ...definitions["startThread"], handler: forward(definitions["startThread"].handler) }),
["expireThread"]: RegisteredConvexFunction.register({ ...definitions["expireThread"], handler: forward(definitions["expireThread"].handler) }),
["listTurns"]: definitions["listTurns"].handler,
["turns"]: RegisteredConvexFunction.register({ ...definitions["turns"], handler: forward(definitions["turns"].handler) }),
["threadOwner"]: RegisteredConvexFunction.register({ ...definitions["threadOwner"], handler: forward(definitions["threadOwner"].handler) }),
["beginTurn"]: RegisteredConvexFunction.register({ ...definitions["beginTurn"], handler: forward(definitions["beginTurn"].handler) }),
["answerTurn"]: RegisteredConvexFunction.register({ ...definitions["answerTurn"], handler: forward(definitions["answerTurn"].handler) }),
["forgetUser"]: RegisteredConvexFunction.register({ ...definitions["forgetUser"], handler: forward(definitions["forgetUser"].handler) }),
["endThread"]: RegisteredConvexFunction.register({ ...definitions["endThread"], handler: forward(definitions["endThread"].handler) }),
["admit"]: RegisteredConvexFunction.register({ ...definitions["admit"], handler: forward(definitions["admit"].handler) }),
["speak"]: RegisteredConvexFunction.register({ ...definitions["speak"], handler: forward(definitions["speak"].handler) }),
["openStream"]: RegisteredConvexFunction.register({ ...definitions["openStream"], handler: forward(definitions["openStream"].handler) }),
["speakText"]: RegisteredConvexFunction.register({ ...definitions["speakText"], handler: forward(definitions["speakText"].handler) }),
["grantStream"]: RegisteredConvexFunction.register({ ...definitions["grantStream"], handler: forward(definitions["grantStream"].handler) }),
["spendStream"]: RegisteredConvexFunction.register({ ...definitions["spendStream"], handler: forward(definitions["spendStream"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../voiceEntry.spec")["default"]>;
