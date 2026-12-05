import { FunctionSpec, GroupSpec } from "@confect/core";

import { McpUser } from "./mcpLedger";
import {
    Account,
    Categories,
    Category,
    CreateAccountInput,
    CreateBudgetInput,
    CreateCategoryInput,
    CreateGoalInput,
    CreatedAccount,
    Goals,
    Goal,
    ListCategoriesInput,
    ListGoalsInput,
    LoggedTransfer,
    LogTransferInput,
    MerchantRule,
    MerchantRules,
    RemovedMerchantRule,
    RemoveMerchantRuleInput,
    Merchants,
    SavedBudget,
    SearchMerchantsInput,
    SetMerchantRuleInput,
    UpdateAccountInput,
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
            name: "createAccount",
            args: () => ({ ...CreateAccountInput, user: McpUser }),
            returns: () => CreatedAccount,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "updateAccount",
            args: () => ({ ...UpdateAccountInput, user: McpUser }),
            returns: () => Account,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "logTransfer",
            args: () => ({ ...LogTransferInput, user: McpUser }),
            returns: () => LoggedTransfer,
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
