import { knowledgeKey, merchantKey } from "@outlayr/money/merchant-key";
import * as Effect from "effect/Effect";

import type { MerchantRulesDoc } from "../_generated/docs";
import { DatabaseReader } from "../_generated/services";
import merchantRulesTable from "../_generated/tables/merchantRules";

export const merchantRuleView = (row: MerchantRulesDoc) => ({
    categoryId: row.categoryId,
    currency: row.currency,
    descriptor: row.descriptor,
    displayName: row.displayName,
    id: row._id,
    icon: row.icon ?? null,
    imageKey: row.imageKey ?? null,
    match: merchantKey(row.descriptor),
});

export const findMerchantRule = Effect.fn("MerchantRules.find")(function* findMerchantRule(
    userId: string,
    descriptor: string,
    currency?: string
) {
    const reader = yield* DatabaseReader;
    const find = (code?: string) =>
        reader
            .table(merchantRulesTable)
            .get("by_userId_and_key", userId, knowledgeKey(descriptor, code))
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    if (currency !== undefined) {
        const specific = yield* find(currency);
        if (specific !== null) {
            return specific;
        }
    }
    return yield* find();
});
