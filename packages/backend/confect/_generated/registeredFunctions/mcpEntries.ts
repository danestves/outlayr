import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../mcpEntries.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../mcpEntries.spec")["default"]>(databaseSchema, groupLayer);

export default {
["logEntry"]: RegisteredConvexFunction.register({ ...definitions["logEntry"], handler: forward(definitions["logEntry"].handler) }),
["listTags"]: RegisteredConvexFunction.register({ ...definitions["listTags"], handler: forward(definitions["listTags"].handler) }),
["updateEntry"]: RegisteredConvexFunction.register({ ...definitions["updateEntry"], handler: forward(definitions["updateEntry"].handler) }),
["deleteEntry"]: RegisteredConvexFunction.register({ ...definitions["deleteEntry"], handler: forward(definitions["deleteEntry"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../mcpEntries.spec")["default"]>;
