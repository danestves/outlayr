import { FunctionSpec, GroupSpec } from "@confect/core";

import { McpUser } from "./mcpLedger";
import {
    Categories,
    Category,
    CreateBudgetInput,
    CreateCategoryInput,
    CreateGoalInput,
    Goals,
    Goal,
    ListCategoriesInput,
    ListGoalsInput,
    MerchantRule,
    MerchantRules,
    RemovedMerchantRule,
    RemoveMerchantRuleInput,
    Merchants,
    SavedBudget,
    SearchMerchantsInput,
    SetMerchantRuleInput,
    UpdateBudgetInput,
    UpdateCategoryInput,
    UpdateGoalInput,
} from "./mcpManagement";

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.internalQuery({
            name: "listCategories",
            args: () => ({ ...ListCategoriesInput, user: McpUser }),
            returns: () => Categories,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "createCategory",
            args: () => ({ ...CreateCategoryInput, user: McpUser }),
            returns: () => Category,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "updateCategory",
            args: () => ({ ...UpdateCategoryInput, user: McpUser }),
            returns: () => Category,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "createBudget",
            args: () => ({ ...CreateBudgetInput, user: McpUser }),
            returns: () => SavedBudget,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "updateBudget",
            args: () => ({ ...UpdateBudgetInput, user: McpUser }),
            returns: () => SavedBudget,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "listGoals",
            args: () => ({ ...ListGoalsInput, user: McpUser }),
            returns: () => Goals,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "createGoal",
            args: () => ({ ...CreateGoalInput, user: McpUser }),
            returns: () => Goal,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "updateGoal",
            args: () => ({ ...UpdateGoalInput, user: McpUser }),
            returns: () => Goal,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "setMerchantRule",
            args: () => ({ ...SetMerchantRuleInput, user: McpUser }),
            returns: () => MerchantRule,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "searchMerchants",
            args: () => ({ ...SearchMerchantsInput, user: McpUser }),
            returns: () => Merchants,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "listMerchantRules",
            args: () => ({ user: McpUser }),
            returns: () => MerchantRules,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "removeMerchantRule",
            args: () => ({ ...RemoveMerchantRuleInput, user: McpUser }),
            returns: () => RemovedMerchantRule,
        })
    );
