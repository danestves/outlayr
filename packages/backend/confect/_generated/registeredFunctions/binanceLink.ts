import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../binanceLink.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../binanceLink.spec")["default"]>(databaseSchema, groupLayer);

export default {
["link"]: RegisteredConvexFunction.register({ ...definitions["link"], handler: forward(definitions["link"].handler) }),
["nextRound"]: RegisteredConvexFunction.register({ ...definitions["nextRound"], handler: forward(definitions["nextRound"].handler) }),
["report"]: RegisteredConvexFunction.register({ ...definitions["report"], handler: forward(definitions["report"].handler) }),
["unlink"]: RegisteredConvexFunction.register({ ...definitions["unlink"], handler: forward(definitions["unlink"].handler) }),
["state"]: RegisteredConvexFunction.register({ ...definitions["state"], handler: forward(definitions["state"].handler) }),
["linkFor"]: RegisteredConvexFunction.register({ ...definitions["linkFor"], handler: forward(definitions["linkFor"].handler) }),
["assetAccounts"]: RegisteredConvexFunction.register({ ...definitions["assetAccounts"], handler: forward(definitions["assetAccounts"].handler) }),
["saveAssetAccounts"]: RegisteredConvexFunction.register({ ...definitions["saveAssetAccounts"], handler: forward(definitions["saveAssetAccounts"].handler) }),
["finishVerify"]: RegisteredConvexFunction.register({ ...definitions["finishVerify"], handler: forward(definitions["finishVerify"].handler) }),
["reject"]: RegisteredConvexFunction.register({ ...definitions["reject"], handler: forward(definitions["reject"].handler) }),
["markRelink"]: RegisteredConvexFunction.register({ ...definitions["markRelink"], handler: forward(definitions["markRelink"].handler) }),
["setBackoff"]: RegisteredConvexFunction.register({ ...definitions["setBackoff"], handler: forward(definitions["setBackoff"].handler) }),
["clearRound"]: RegisteredConvexFunction.register({ ...definitions["clearRound"], handler: forward(definitions["clearRound"].handler) }),
["growRecvWindow"]: RegisteredConvexFunction.register({ ...definitions["growRecvWindow"], handler: forward(definitions["growRecvWindow"].handler) }),
["finishRound"]: RegisteredConvexFunction.register({ ...definitions["finishRound"], handler: forward(definitions["finishRound"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../binanceLink.spec")["default"]>;
