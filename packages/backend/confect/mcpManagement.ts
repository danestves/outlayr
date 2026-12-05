import { EntryKind } from "@outlayr/money/ledger-view";
import * as Schema from "effect/Schema";

import { BudgetStanding } from "./mcpLedger";

const Id = Schema.String;
const Version = Schema.Number;
const Name = Schema.String;
const OptionalKind = Schema.optional(EntryKind);
const ParentId = Schema.optional(Schema.NullOr(Id));
const Period = Schema.Literals(["day", "week", "month", "year"]);
const Scope = Schema.Literals(["overall", "category"]);

export const ListCategoriesInput = { kind: OptionalKind };
const ArtworkValue = Schema.optional(Schema.NullOr(Schema.String));
const CategoryArtwork = { color: ArtworkValue, emoji: ArtworkValue, icon: ArtworkValue };

export const CreateCategoryInput = {
    ...CategoryArtwork,
    idempotencyKey: Schema.String,
    kind: EntryKind,
    name: Name,
    parentId: ParentId,
};
export const UpdateCategoryInput = {
    categoryId: Id,
    expectedVersion: Version,
    patch: Schema.Struct({ ...CategoryArtwork, name: Schema.optional(Name), parentId: ParentId }),
};
export const Category = Schema.Struct({
    color: Schema.NullOr(Schema.String),
    emoji: Schema.NullOr(Schema.String),
    icon: Schema.NullOr(Schema.String),
    id: Id,
    kind: EntryKind,
    name: Schema.NullOr(Name),
    parentId: Schema.NullOr(Id),
    version: Version,
});
export const Categories = Schema.Struct({ categories: Schema.mutable(Schema.Array(Category)) });

export const CreateBudgetInput = {
    amount: Schema.Number,
    categoryId: Schema.optional(Id),
    currency: Schema.String,
    idempotencyKey: Schema.String,
    period: Period,
    rollover: Schema.Boolean,
    scope: Scope,
    startDate: Schema.optional(Schema.String),
};
export const UpdateBudgetInput = {
    budgetId: Id,
    expectedVersion: Version,
    patch: Schema.Struct({
        amount: Schema.optional(Schema.Number),
        currency: Schema.optional(Schema.String),
        period: Schema.optional(Period),
        rollover: Schema.optional(Schema.Boolean),
        startDate: Schema.optional(Schema.String),
    }),
};
export const SavedBudget = Schema.Struct({
    ...BudgetStanding,
    categoryId: Schema.NullOr(Id),
    currency: Schema.String,
    scope: Scope,
    name: Schema.NullOr(Name),
});

const AccountKind = Schema.Literals(["asset", "liability", "person"]);
const CreatedAccountKind = Schema.Literals(["asset", "liability"]);

export const CreateAccountInput = {
    currency: Schema.String,
    idempotencyKey: Schema.optional(Schema.String),
    initialBalance: Schema.optional(Schema.Number),
    kind: CreatedAccountKind,
    name: Name,
};
export const UpdateAccountInput = {
    accountId: Id,
    archived: Schema.optional(Schema.Boolean),
    expectedVersion: Version,
    name: Schema.optional(Name),
};
export const Account = Schema.Struct({
    archived: Schema.Boolean,
    currency: Schema.String,
    id: Id,
    initialBalance: Schema.Number,
    kind: AccountKind,
    name: Name,
    version: Version,
});
export const CreatedAccount = Schema.Struct({
    currency: Schema.String,
    id: Id,
    initialBalance: Schema.Number,
    kind: AccountKind,
    name: Name,
    version: Version,
});

export const LogTransferInput = {
    amount: Schema.Number,
    date: Schema.optional(Schema.String),
    fromAccountId: Id,
    idempotencyKey: Schema.optional(Schema.String),
    note: Schema.optional(Schema.String),
    toAccountId: Id,
    toAmount: Schema.optional(Schema.Number),
};
export const LoggedTransfer = Schema.Struct({
    amount: Schema.Number,
    currency: Schema.String,
    date: Schema.String,
    from: Name,
    id: Id,
    note: Schema.String,
    to: Name,
    toAmount: Schema.Number,
    toCurrency: Schema.String,
    version: Version,
});

const GoalKind = Schema.Literals(["savings", "payoff"]);
export const CreateGoalInput = {
    accountId: Id,
    idempotencyKey: Schema.String,
    kind: GoalKind,
    name: Name,
    targetAmount: Schema.optional(Schema.Number),
    targetDate: Schema.String,
};
export const UpdateGoalInput = {
    expectedVersion: Version,
    goalId: Id,
    patch: Schema.Struct({
        name: Schema.optional(Name),
        targetAmount: Schema.optional(Schema.Number),
        targetDate: Schema.optional(Schema.String),
    }),
};

export const ListGoalsInput = { accountId: Schema.optional(Id) };
export const Goal = Schema.Struct({
    accountId: Id,
    accountName: Schema.NullOr(Name),
    balance: Schema.NullOr(Schema.Number),
    currency: Schema.String,
    exact: Schema.Boolean,
    id: Id,
    kind: GoalKind,
    monthlyPace: Schema.NullOr(Schema.Number),
    name: Name,
    onTrack: Schema.NullOr(Schema.Boolean),
    progress: Schema.NullOr(Schema.Number),
    remaining: Schema.NullOr(Schema.Number),
    startAmount: Schema.Number,
    targetAmount: Schema.Number,
    targetDate: Schema.NullOr(Schema.String),
    version: Version,
});
export const Goals = Schema.Struct({ goals: Schema.mutable(Schema.Array(Goal)) });

export const SetMerchantRuleInput = {
    icon: ArtworkValue,
    imageKey: ArtworkValue,
    categoryId: Id,
    currency: Schema.optional(Schema.String),
    descriptor: Schema.String,
    displayName: Schema.String,
};
export const MerchantRule = Schema.Struct({
    icon: Schema.NullOr(Schema.String),
    imageKey: Schema.NullOr(Schema.String),
    categoryId: Id,
    currency: Schema.NullOr(Schema.String),
    descriptor: Schema.String,
    displayName: Schema.String,
    id: Id,
    match: Schema.String,
});
export const MerchantRules = Schema.Struct({ rules: Schema.mutable(Schema.Array(MerchantRule)) });
export const RemoveMerchantRuleInput = { ruleId: Id };
export const RemovedMerchantRule = Schema.Struct({ removed: Schema.Boolean });
export const SearchMerchantsInput = {
    cursor: Schema.optional(Id),
    limit: Schema.optional(Schema.Number),
    query: Schema.String,
};
export const Merchants = Schema.Struct({
    merchants: Schema.mutable(
        Schema.Array(
            Schema.Struct({
                descriptors: Schema.mutable(Schema.Array(Schema.String)),
                displayName: Schema.String,
                lastSeen: Schema.String,
                rule: Schema.NullOr(MerchantRule),
            })
        )
    ),
    nextCursor: Schema.NullOr(Id),
});

export class ManagementError extends Schema.TaggedError<ManagementError>()("ManagementError", {
    message: Schema.String,
}) {}
