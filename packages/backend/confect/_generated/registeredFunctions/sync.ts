import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../sync.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../sync.spec")["default"]>(databaseSchema, groupLayer);

export default {
["push"]: RegisteredConvexFunction.register({ ...definitions["push"], handler: forward(definitions["push"].handler) }),
["pushV2"]: RegisteredConvexFunction.register({ ...definitions["pushV2"], handler: forward(definitions["pushV2"].handler) }),
["pullSince"]: RegisteredConvexFunction.register({ ...definitions["pullSince"], handler: forward(definitions["pullSince"].handler) }),
["pullSinceV2"]: RegisteredConvexFunction.register({ ...definitions["pullSinceV2"], handler: forward(definitions["pullSinceV2"].handler) }),
["pullRecent"]: RegisteredConvexFunction.register({ ...definitions["pullRecent"], handler: forward(definitions["pullRecent"].handler) }),
["currentSeq"]: RegisteredConvexFunction.register({ ...definitions["currentSeq"], handler: forward(definitions["currentSeq"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../sync.spec")["default"]>;
