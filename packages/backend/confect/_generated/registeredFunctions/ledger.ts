import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../ledger.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../ledger.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["installments"]: RegisteredConvexFunction.register({ ...definitions["installments"], handler: forward(definitions["installments"].handler) }),
["installmentAllocations"]: RegisteredConvexFunction.register({ ...definitions["installmentAllocations"], handler: forward(definitions["installmentAllocations"].handler) }),
["savingsGoals"]: RegisteredConvexFunction.register({ ...definitions["savingsGoals"], handler: forward(definitions["savingsGoals"].handler) }),
["transactions"]: RegisteredConvexFunction.register({ ...definitions["transactions"], handler: forward(definitions["transactions"].handler) }),
["transfers"]: RegisteredConvexFunction.register({ ...definitions["transfers"], handler: forward(definitions["transfers"].handler) }),
["transactionTags"]: RegisteredConvexFunction.register({ ...definitions["transactionTags"], handler: forward(definitions["transactionTags"].handler) }),
["tags"]: RegisteredConvexFunction.register({ ...definitions["tags"], handler: forward(definitions["tags"].handler) }),
["accounts"]: RegisteredConvexFunction.register({ ...definitions["accounts"], handler: forward(definitions["accounts"].handler) }),
["appMeta"]: RegisteredConvexFunction.register({ ...definitions["appMeta"], handler: forward(definitions["appMeta"].handler) }),
["budgetPlans"]: RegisteredConvexFunction.register({ ...definitions["budgetPlans"], handler: forward(definitions["budgetPlans"].handler) }),
["budgets"]: RegisteredConvexFunction.register({ ...definitions["budgets"], handler: forward(definitions["budgets"].handler) }),
["categories"]: RegisteredConvexFunction.register({ ...definitions["categories"], handler: forward(definitions["categories"].handler) }),
["exchangeRates"]: RegisteredConvexFunction.register({ ...definitions["exchangeRates"], handler: forward(definitions["exchangeRates"].handler) }),
["installmentPlans"]: RegisteredConvexFunction.register({ ...definitions["installmentPlans"], handler: forward(definitions["installmentPlans"].handler) }),
["mainBudget"]: RegisteredConvexFunction.register({ ...definitions["mainBudget"], handler: forward(definitions["mainBudget"].handler) }),
["outsideMoves"]: RegisteredConvexFunction.register({ ...definitions["outsideMoves"], handler: forward(definitions["outsideMoves"].handler) }),
["outsidePayments"]: RegisteredConvexFunction.register({ ...definitions["outsidePayments"], handler: forward(definitions["outsidePayments"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../ledger.spec")["default"]>;
