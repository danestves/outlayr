import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../mcpManagement.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../mcpManagement.spec")["default"]>(databaseSchema, groupLayer);

export default {
["listCategories"]: RegisteredConvexFunction.register({ ...definitions["listCategories"], handler: forward(definitions["listCategories"].handler) }),
["createCategory"]: RegisteredConvexFunction.register({ ...definitions["createCategory"], handler: forward(definitions["createCategory"].handler) }),
["updateCategory"]: RegisteredConvexFunction.register({ ...definitions["updateCategory"], handler: forward(definitions["updateCategory"].handler) }),
["createAccount"]: RegisteredConvexFunction.register({ ...definitions["createAccount"], handler: forward(definitions["createAccount"].handler) }),
["updateAccount"]: RegisteredConvexFunction.register({ ...definitions["updateAccount"], handler: forward(definitions["updateAccount"].handler) }),
["logTransfer"]: RegisteredConvexFunction.register({ ...definitions["logTransfer"], handler: forward(definitions["logTransfer"].handler) }),
["createBudget"]: RegisteredConvexFunction.register({ ...definitions["createBudget"], handler: forward(definitions["createBudget"].handler) }),
["updateBudget"]: RegisteredConvexFunction.register({ ...definitions["updateBudget"], handler: forward(definitions["updateBudget"].handler) }),
["listGoals"]: RegisteredConvexFunction.register({ ...definitions["listGoals"], handler: forward(definitions["listGoals"].handler) }),
["createGoal"]: RegisteredConvexFunction.register({ ...definitions["createGoal"], handler: forward(definitions["createGoal"].handler) }),
["updateGoal"]: RegisteredConvexFunction.register({ ...definitions["updateGoal"], handler: forward(definitions["updateGoal"].handler) }),
["setMerchantRule"]: RegisteredConvexFunction.register({ ...definitions["setMerchantRule"], handler: forward(definitions["setMerchantRule"].handler) }),
["searchMerchants"]: RegisteredConvexFunction.register({ ...definitions["searchMerchants"], handler: forward(definitions["searchMerchants"].handler) }),
["listMerchantRules"]: RegisteredConvexFunction.register({ ...definitions["listMerchantRules"], handler: forward(definitions["listMerchantRules"].handler) }),
["removeMerchantRule"]: RegisteredConvexFunction.register({ ...definitions["removeMerchantRule"], handler: forward(definitions["removeMerchantRule"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../mcpManagement.spec")["default"]>;
