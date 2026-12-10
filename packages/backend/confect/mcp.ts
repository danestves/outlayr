import { SchemaToValidator } from "@confect/core";
import { McpServer, tool } from "@convex-dev/mcp";
import type { Auth } from "convex/server";
import { ConvexError } from "convex/values";
import * as Schema from "effect/Schema";

import { components, internal } from "../convex/_generated/api";
import type { ActionCtx, MutationCtx, QueryCtx } from "../convex/_generated/server";
import { optionalUserId } from "./lib/auth";
import { mcpConsentUrl } from "./lib/config";
import { withAnalytics } from "./lib/mcpAnalytics";
import { writesNeedPro } from "./lib/mcpProGate";
import { runEdge, runEdgeSync } from "./lib/runEdge";
import { DeleteEntryInput, DeletedEntry, LogEntryInput, LoggedEntry, Tags, UpdateEntryInput } from "./mcpEntries";
import {
    AccountBalances,
    BudgetStatus,
    ExportCsv,
    ExportCsvInput,
    NetWorthHistory,
    NetWorthHistoryInput,
    RecentTransactions,
    RecentTransactionsInput,
    SearchTransactions,
    SearchTransactionsInput,
    SpendingSummary,
    SpendingSummaryInput,
    SpendingTrend,
    SpendingTrendInput,
    UpcomingCharges,
} from "./mcpLedger";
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

const READ = "ledger:read";
const WRITE = "ledger:write";
const MANAGE = "ledger:manage";
const EDIT = "ledger:edit";
const GOALS = "ledger:goals:read";
const SERVER = { name: "com.tryoutlayr/ledger", version: "0.1.0" };
const Whoami = Schema.Struct({ email: Schema.String });

function requireScopes(user: { scopes: string[] }, ...scopes: string[]) {
    if (!scopes.every((scope) => user.scopes.includes(scope))) {
        throw new ConvexError(`This tool also requires ${scopes.join(" and ")}.`);
    }
}

function hasRunQuery(ctx: { auth: Auth }): ctx is ActionCtx | MutationCtx | QueryCtx {
    return "runQuery" in ctx;
}

export const mcp: McpServer = new McpServer(components.mcp, {
    consentUrl: runEdgeSync(mcpConsentUrl),
    instructions:
        "Read the signed-in user's Outlayr ledger, and, with permission, log, change or delete entries or manage categories, budgets, goals, and merchant rules. Amounts are in each entry's own currency unless a tool says main currency. Everything reflects what the user's devices last synced. Reading is free. Every tool that changes the ledger needs Outlayr Pro, a paid plan, except remove_merchant_rule; when a tool says the account is on the free plan, tell the user they need Pro and where to upgrade instead of retrying.",
    name: SERVER.name,
    scopes: {
        [READ]: "See your email address and read your accounts, balances, categories, budgets and entries",
        [MANAGE]: "Create and change categories, budgets and goals, and manage merchant rules",
        [GOALS]: "Read your savings goals and debt payoff plans",
        [WRITE]: "Add expenses and income for you",
        [EDIT]: "Change or delete your entries, add transfers, and create, rename or archive accounts",
    },
    title: "Outlayr ledger",
    tools: withAnalytics(
        SERVER,
        writesNeedPro(
            {
                account_balances: tool({
                    annotations: { readOnlyHint: true },
                    description:
                        "Every account's balance today, as on Outlayr's Accounts screen: in the account's own currency and in the user's main currency, with its kind and what the user owns, owes and is worth in total. A kind is `asset`, `liability`, or `person`: someone the user lent to or borrowed from, positive when they owe the user and negative when the user owes them, so it counts as owned or owed by its sign. People are listed here though the Accounts screen leaves them out. Entries and transfers dated later than now are not counted. `exact` is false when a rate was missing and part of a figure stayed at face value. Pass an account's `version` as `expectedVersion` to update_account.",
                    handler: (ctx, _args, user) => ctx.runQuery(internal.mcpLedger.accountBalances, { user }),
                    returns: SchemaToValidator.compileSchema(AccountBalances),
                    scope: READ,
                }),
                create_account: tool({
                    annotations: { destructiveHint: false, idempotentHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(CreateAccountInput)).fields,
                    description:
                        "Create an asset or liability account. `currency` is an ISO 4217 code, or USDT or USDC. `initialBalance` is the opening balance in that currency, default 0, and may be negative for an overdraft. A live account with the same name, any case, is refused. Reuse idempotencyKey on retry; a key stays matched to its request.",
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.createAccount, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(CreatedAccount),
                    scope: EDIT,
                }),
                update_account: tool({
                    annotations: { openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(UpdateAccountInput)).fields,
                    description:
                        "Rename an account or archive and restore it without changing its ID. Use accountId and expectedVersion from account_balances. `archived` true hides it from accounts and balances; false restores it. Person accounts cannot be changed here.",
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.updateAccount, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(Account),
                    scope: EDIT,
                }),
                budget_status: tool({
                    annotations: { readOnlyHint: true },
                    description:
                        "Where the user's budgets stand in the current window, as on Outlayr's Budgets screen, in their main currency: the overall budget and each category budget with its period, window dates (`from` and `to`, inclusive), limit, carry-over from earlier windows when rollover is on, the effective limit, spent, remaining and whether it is over. A category budget counts its subcategories, which are listed.",
                    handler: (ctx, _args, user) => ctx.runQuery(internal.mcpLedger.budgetStatus, { user }),
                    returns: SchemaToValidator.compileSchema(BudgetStatus),
                    scope: READ,
                }),
                list_categories: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(ListCategoriesInput)).fields,
                    description:
                        "List the user's categories with stable IDs, income or expense kind, parent IDs and versions. Omit kind to list both kinds.",
                    handler: (ctx, args, user) =>
                        ctx.runQuery(internal.mcpManagement.listCategories, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(Categories),
                    scope: READ,
                }),
                list_tags: tool({
                    annotations: { readOnlyHint: true },
                    description:
                        "The signed-in user's tags, each with its stable ID and how many live entries carry it. Deleted tags, deleted links and deleted entries are not counted. Names come back sorted, ignoring case.",
                    handler: (ctx, _args, user) => ctx.runQuery(internal.mcpEntries.listTags, { user }),
                    returns: SchemaToValidator.compileSchema(Tags),
                    scope: READ,
                }),
                create_category: tool({
                    annotations: { destructiveHint: false, idempotentHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(CreateCategoryInput)).fields,
                    description:
                        "Create an income or expense category. Supply parentId to make it a subcategory of the same kind. Optional color is #RRGGBB. Choose an Outlayr icon name or an emoji. Reuse idempotencyKey on retry; a key stays matched to its request for 30 days.",
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.createCategory, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(Category),
                    scope: MANAGE,
                }),
                update_category: tool({
                    annotations: { openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(UpdateCategoryInput)).fields,
                    description:
                        "Rename, move or change the artwork of a category without changing its ID. Set color, icon or emoji to null to clear it. Use categoryId and expectedVersion from list_categories. In patch, parentId null moves it to the top level.",
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.updateCategory, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(Category),
                    scope: MANAGE,
                }),
                create_budget: tool({
                    annotations: { destructiveHint: false, idempotentHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(CreateBudgetInput)).fields,
                    description:
                        "Create an overall or expense category budget. Amount is in the specified currency. Period is day, week, month or year. Optional startDate is YYYY-MM-DD in the user's time zone, default the start of the current period. Reuse idempotencyKey on retry; a key stays matched to its request for 30 days. Requires ledger:read.",
                    handler: (ctx, args, user) => {
                        requireScopes(user, READ);
                        return ctx.runMutation(internal.mcpManagement.createBudget, { ...args, user });
                    },
                    returns: SchemaToValidator.compileSchema(SavedBudget),
                    scope: MANAGE,
                }),
                update_budget: tool({
                    annotations: { openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(UpdateBudgetInput)).fields,
                    description:
                        "Change the limit, currency, period, start date or rollover of an existing budget. Use budgetId and expectedVersion from budget_status. Requires ledger:read. An amount without a currency uses the budget's configured currency. A currency change without an amount keeps the same number in the new currency. Changing period starts a new window unless startDate is supplied.",
                    handler: (ctx, args, user) => {
                        requireScopes(user, READ);
                        return ctx.runMutation(internal.mcpManagement.updateBudget, { ...args, user });
                    },
                    returns: SchemaToValidator.compileSchema(SavedBudget),
                    scope: MANAGE,
                }),
                list_goals: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(ListGoalsInput)).fields,
                    description:
                        "List savings goals and debt payoff plans with linked account, target, progress and monthly pace. Amounts are in each goal's currency. Use accountId from account_balances to filter. Progress can be null when rates or the linked account are unavailable.",
                    handler: (ctx, args, user) => ctx.runQuery(internal.mcpManagement.listGoals, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(Goals),
                    scope: GOALS,
                }),
                create_goal: tool({
                    annotations: { destructiveHint: false, idempotentHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(CreateGoalInput)).fields,
                    description:
                        "Create a savings goal for an asset account, or a payoff plan for a liability with a debt or a person account with any balance. An account has one payoff plan; change it with update_goal. Use accountId from account_balances. The targetDate is a future YYYY-MM-DD in the user's time zone. Savings targetAmount is in the account currency; payoff targets zero. Requires ledger:read and ledger:goals:read. Reuse idempotencyKey on retry; a key stays matched to its request for 30 days.",
                    handler: (ctx, args, user) => {
                        requireScopes(user, READ, GOALS);
                        return ctx.runMutation(internal.mcpManagement.createGoal, { ...args, user });
                    },
                    returns: SchemaToValidator.compileSchema(Goal),
                    scope: MANAGE,
                }),
                update_goal: tool({
                    annotations: { openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(UpdateGoalInput)).fields,
                    description:
                        "Change a goal's name, target or deadline while preserving its starting balance. Use goalId and expectedVersion from list_goals. An updated deadline must be a future YYYY-MM-DD. Requires ledger:read and ledger:goals:read.",
                    handler: (ctx, args, user) => {
                        requireScopes(user, READ, GOALS);
                        return ctx.runMutation(internal.mcpManagement.updateGoal, { ...args, user });
                    },
                    returns: SchemaToValidator.compileSchema(Goal),
                    scope: MANAGE,
                }),
                search_merchants: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(SearchMerchantsInput)).fields,
                    description:
                        "Find merchant notes and statement descriptions in the user's synced entries, grouped by merchant within each page. Returns personal rules when the connection has management access. An empty query lists all merchants in the page. Limit controls the number of entries examined per page (1 to 100, default 50). A page with no match can still have a nextCursor; pass it as cursor with the same query to continue.",
                    handler: (ctx, args, user) =>
                        ctx.runQuery(internal.mcpManagement.searchMerchants, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(Merchants),
                    scope: READ,
                }),
                list_merchant_rules: tool({
                    annotations: { readOnlyHint: true },
                    description:
                        "List all personal merchant rules, including rules that have never matched an entry. Requires ledger:read and ledger:manage.",
                    handler: (ctx, _args, user) => {
                        requireScopes(user, MANAGE);
                        return ctx.runQuery(internal.mcpManagement.listMerchantRules, { user });
                    },
                    returns: SchemaToValidator.compileSchema(MerchantRules),
                    scope: READ,
                }),
                remove_merchant_rule: tool({
                    annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(RemoveMerchantRuleInput)).fields,
                    description:
                        "Remove a personal merchant rule by its ID from list_merchant_rules. Existing entries keep their saved fields. Unlike other changes, this does not require Pro, so users keep control of their own rules after Pro ends.",
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.removeMerchantRule, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(RemovedMerchantRule),
                    scope: MANAGE,
                }),
                set_merchant_rule: tool({
                    annotations: { idempotentHint: true, openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(SetMerchantRuleInput)).fields,
                    description:
                        "Set a rule that renames a matching statement description and suggests a category on future log_entry calls. Supply the categoryId from list_categories. Optional currency narrows the match. Optional icon and imageKey set artwork for future entries. imageKey must identify a confirmed photo in your Outlayr account. Omit artwork to keep it or pass null to clear it. Repeating the descriptor and currency updates that rule. Existing entries keep their saved fields.",
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.setMerchantRule, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(MerchantRule),
                    scope: MANAGE,
                }),
                log_entry: tool({
                    annotations: { destructiveHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(LogEntryInput)).fields,
                    description: [
                        "Adds one expense or income to the signed-in user's Outlayr ledger. Their devices receive it on the next sync, as if they had logged it in the app. Returns the entry as saved.",
                        "`amount` is positive; `kind` says which way the money moved.",
                        "`currency` is an ISO 4217 code, default the user's main currency. The stablecoins Tether and USD Coin use USDT and USDC.",
                        "`categoryId` accepts a stable ID from list_categories and takes precedence over the category name.",
                        "`category` is one of the user's category names for that kind, any case. Omitted, Outlayr uses a matching merchant rule or files it where the same note went last time. A wrong or missing category fails and lists the names.",
                        "`note` is the merchant or a short description.",
                        "`date` is YYYY-MM-DD in the user's time zone, default now.",
                        "`account` is an account name, optional.",
                        "`repeat` makes it recurring: `every` is day, week, month or year, optional `interval` is how many of those between charges (1 to 365, default 1), and optional `until` is the last YYYY-MM-DD, which cannot be before the entry's date. It then appears in upcoming_charges.",
                        "`tags` is up to 10 tag names; a name that does not exist is created.",
                        "`idempotencyKey` is any unique string for this entry: send the same one on a retry so it is not logged twice. A retry with a different amount, currency, kind or repeat is refused.",
                        "`id` and `version` identify the saved entry for the update and delete tools.",
                    ].join(" "),
                    handler: (ctx, args, user) => ctx.runMutation(internal.mcpEntries.logEntry, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(LoggedEntry),
                    scope: WRITE,
                }),
                update_entry: tool({
                    annotations: { openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(UpdateEntryInput)).fields,
                    description: [
                        "Changes one entry in the signed-in user's Outlayr ledger, as if they had edited it in the app. Only the fields you pass change. Returns the entry as saved, with its new version.",
                        "`entryId` and `expectedVersion` come from recent_transactions or search_transactions. A stale version fails with a message to read the entry again.",
                        "`amount` is positive; `kind` says which way the money moved.",
                        "`currency` is an ISO 4217 code, or USDT or USDC.",
                        "`categoryId` accepts a stable ID from list_categories; null clears it, and a category of the wrong kind for the entry is refused.",
                        "`accountId` accepts a stable ID from account_balances; null clears it.",
                        "`note` is the merchant or a short description; an empty note falls back to the category name.",
                        "`date` is YYYY-MM-DD in the user's time zone.",
                        "When `amount`, `currency` or `date` changes, the USD value and exchange rate are frozen again like a new entry.",
                        "Transfer legs, card fees, installments, purchases with a card fee or an installment plan, and repeating entries must be edited in the Outlayr app.",
                    ].join(" "),
                    handler: (ctx, args, user) => ctx.runMutation(internal.mcpEntries.updateEntry, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(LoggedEntry),
                    scope: EDIT,
                }),
                delete_entry: tool({
                    annotations: { destructiveHint: true, openWorldHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(DeleteEntryInput)).fields,
                    description: [
                        "Deletes one entry from the signed-in user's Outlayr ledger, as if they had deleted it in the app. Confirm with the user before deleting; this cannot be undone from here.",
                        "`entryId` and `expectedVersion` come from recent_transactions or search_transactions. A stale version fails with a message to read the entry again.",
                        "Deletion also removes the rows that go with the entry, as the app's delete does: a linked transfer with its entries and card fees, or an installment purchase's plan, installments, outside payments and allocations. Already-deleted rows are skipped.",
                        "A repeating entry is refused; the user stops or changes its schedule in the Outlayr app.",
                        "Returns `deleted: true` and the number of rows removed in each table.",
                    ].join(" "),
                    handler: (ctx, args, user) => ctx.runMutation(internal.mcpEntries.deleteEntry, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(DeletedEntry),
                    scope: EDIT,
                }),
                log_transfer: tool({
                    annotations: { destructiveHint: false },
                    args: SchemaToValidator.compileSchema(Schema.Struct(LogTransferInput)).fields,
                    description: [
                        "Moves money between two of the signed-in user's Outlayr accounts. Their devices receive it on the next sync, as if they had logged it in the app. Returns the transfer as saved.",
                        "`fromAccountId` and `toAccountId` come from account_balances; they must differ and neither may be archived or deleted.",
                        "`amount` is positive and in the from account's currency.",
                        "`toAmount` is the amount that arrives in the to account's currency, required when the currencies differ; with one currency omit it or repeat `amount`.",
                        "`date` is YYYY-MM-DD in the user's time zone, default now.",
                        "`note` is optional.",
                        "`idempotencyKey` is any unique string for this transfer: send the same one on a retry so it is not logged twice.",
                    ].join(" "),
                    handler: (ctx, args, user) =>
                        ctx.runMutation(internal.mcpManagement.logTransfer, { ...args, user }),
                    returns: SchemaToValidator.compileSchema(LoggedTransfer),
                    scope: EDIT,
                }),
                recent_transactions: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(RecentTransactionsInput)).fields,
                    description:
                        "The signed-in user's most recent Outlayr entries, newest first: date, amount, currency, category, note, and whether each is an expense or income. `id` and `version` identify the entry for the update and delete tools. Reads what the user's devices last synced; scheduled entries that have not happened yet are in upcoming_charges instead. `limit` defaults to 20, at most 50.",
                    handler: (ctx, args, user) =>
                        ctx.runQuery(internal.mcpLedger.recentTransactions, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(RecentTransactions),
                    scope: READ,
                }),
                export_csv: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(ExportCsvInput)).fields,
                    description:
                        "The signed-in user's entries between `from` and `to`, inclusive YYYY-MM-DD dates in their time zone, as the same CSV the Outlayr app exports. Newest first, with the header row. At most 2000 rows; `rows` counts what came back and `truncated` is true when more matched. Reads what the user's devices last synced.",
                    handler: (ctx, args, user) => ctx.runQuery(internal.mcpLedger.exportCsv, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(ExportCsv),
                    scope: READ,
                }),
                search_transactions: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(SearchTransactionsInput)).fields,
                    description:
                        "Search the signed-in user's entries, newest first, with their IDs, versions and tags. `query` matches the note, ignoring case. `categoryId` includes that category and its subcategories. `accountId` and `kind` narrow to one account or to expense or income. `tag` narrows to entries carrying that tag name, ignoring case. `from` and `to` are YYYY-MM-DD in the user's time zone and inclusive. `minAmount` and `maxAmount` compare the absolute amount in the entry's own currency. `limit` is 1 to 200, default 50, and counts the rows examined per page, so a page can return fewer entries than that or none. Pass `nextCursor` as `cursor` and follow it until it is null.",
                    handler: (ctx, args, user) =>
                        ctx.runQuery(internal.mcpLedger.searchTransactions, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(SearchTransactions),
                    scope: READ,
                }),
                spending_summary: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(SpendingSummaryInput)).fields,
                    description:
                        "What the signed-in user spent and earned in one budgeting month, in their main currency, with spending by category: the same figures as Outlayr's Insights screen. A month starts on the user's payday setting. `monthsAgo` is 0 for the current month (default), 1 for the previous one, and so on. Reads what the user's devices last synced.",
                    handler: (ctx, args, user) => ctx.runQuery(internal.mcpLedger.spendingSummary, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(SpendingSummary),
                    scope: READ,
                }),
                spending_trend: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(SpendingTrendInput)).fields,
                    description:
                        "What the signed-in user spent and earned in each of the last `months` budgeting months, oldest first and the current month last, in their main currency. `months` is 1 to 24, default 6. A month starts on the user's payday setting. `categoryId` narrows to that category and its subcategories. Figures convert like spending_summary. Reads what the user's devices last synced.",
                    handler: (ctx, args, user) => ctx.runQuery(internal.mcpLedger.spendingTrend, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(SpendingTrend),
                    scope: READ,
                }),
                net_worth_history: tool({
                    annotations: { readOnlyHint: true },
                    args: SchemaToValidator.compileSchema(Schema.Struct(NetWorthHistoryInput)).fields,
                    description:
                        "The signed-in user's net worth at the end of each of the last `months` budgeting months, oldest first and the current month last, in their main currency: `net`, what they `owned`, what they `owed`, and whether `exact` (false when a rate was missing). `months` is 1 to 24, default 12. The current month uses now. Entries and transfers dated after each moment are not counted.",
                    handler: (ctx, args, user) => ctx.runQuery(internal.mcpLedger.netWorthHistory, { user, ...args }),
                    returns: SchemaToValidator.compileSchema(NetWorthHistory),
                    scope: READ,
                }),
                upcoming_charges: tool({
                    annotations: { readOnlyHint: true },
                    description:
                        "The user's recurring and future-dated entries, soonest first, as on Outlayr's Upcoming list: the date each next lands, its amount and currency, category, note, cadence and end date. `monthlyCost` is what the recurring expenses cost per month, per currency, converted into the main currency where a rate allows.",
                    handler: (ctx, _args, user) => ctx.runQuery(internal.mcpLedger.upcomingCharges, { user }),
                    returns: SchemaToValidator.compileSchema(UpcomingCharges),
                    scope: READ,
                }),
                whoami: tool({
                    annotations: { readOnlyHint: true },
                    description:
                        "The email address of the Outlayr account this connection belongs to, so an app can show which account it is connected to.",
                    handler: async (ctx, _args, user) => {
                        const account = await ctx.runQuery(components.betterAuth.session.userById, {
                            userId: user.userId,
                        });
                        if (!account) {
                            throw new ConvexError("This Outlayr account no longer exists.");
                        }
                        return { email: account.email };
                    },
                    returns: SchemaToValidator.compileSchema(Whoami),
                    scope: READ,
                }),
            },
            "remove_merchant_rule"
        )
    ),
    version: SERVER.version,
});

export const { authorize, createApiKey, findAuthRequest, getAuthRequest, listConnections, revokeConnection } = mcp.api({
    getUserId: async (ctx) => (hasRunQuery(ctx) ? await runEdge(optionalUserId(ctx)) : null),
});

export const { createApiKeyForUser } = mcp.internalApi();
