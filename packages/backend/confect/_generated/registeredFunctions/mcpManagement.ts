import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../mcpManagement.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../mcpManagement.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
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
} as RegisteredFunctions.FromGroupSpec<typeof import("../../mcpManagement.spec")["default"]>;
