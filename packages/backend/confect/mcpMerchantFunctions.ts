import { isPickableCurrency } from "@outlayr/money/currency";
import { isoDay } from "@outlayr/money/ledger-zone";
import { knowledgeKey, merchantKey } from "@outlayr/money/merchant-key";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { FunctionImpl } from "./_generated/server";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import categoriesTable from "./_generated/tables/categories";
import merchantRulesTable from "./_generated/tables/merchantRules";
import photoObjectsTable from "./_generated/tables/photoObjects";
import photoSizesTable from "./_generated/tables/photoSizes";
import transactionsTable from "./_generated/tables/transactions";
import { handleErrors, managementError, requirePro, validateArtwork } from "./lib/mcpManagement";
import { findMerchantRule, merchantRuleView } from "./lib/merchantRules";
import { ownsPhotoKey } from "./lib/photoKeys";
import { refuseWhileDeleting } from "./lib/syncGuards";
import { setting, zoneOffset } from "./mcpLedger.impl";
import type { Merchants } from "./mcpManagement";
import spec from "./mcpManagement.spec";

const MAX_MERCHANT_RULES = 500;

const rulesByUser = Effect.fn("McpMerchants.rulesByUser")(function* rulesByUser(userId: string) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table(merchantRulesTable)
        .index("by_userId", (q) => q.eq("userId", userId))
        .take(MAX_MERCHANT_RULES);
});

export const listMerchantRules = FunctionImpl.make(spec, "listMerchantRules", ({ user }) =>
    rulesByUser(user.userId).pipe(
        Effect.map((rows) => ({ rules: rows.map(merchantRuleView) })),
        Effect.orDie
    )
);

export const removeMerchantRule = FunctionImpl.make(spec, "removeMerchantRule", ({ ruleId, user }) =>
    Effect.gen(function* remove() {
        // No Pro check: after Pro lapses, a user can still delete their own rule.
        yield* refuseWhileDeleting(user.userId);
        const rules = yield* rulesByUser(user.userId);
        const match = rules.find((row) => row._id === ruleId);
        if (!match) {
            return { removed: false };
        }
        const writer = yield* DatabaseWriter;
        yield* writer.table(merchantRulesTable).delete(match._id);
        return { removed: true };
    }).pipe(handleErrors, Effect.orDie)
);

export const setMerchantRule = FunctionImpl.make(spec, "setMerchantRule", (args) =>
    Effect.gen(function* run() {
        const {
            categoryId,
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const descriptor = args.descriptor.trim();
        const displayName = args.displayName.trim();
        if (
            merchantKey(descriptor).length === 0 ||
            descriptor.length > 200 ||
            displayName.length === 0 ||
            displayName.length > 120
        ) {
            return yield* managementError(
                "Provide a statement description (up to 200 characters) and a display name (up to 120)."
            );
        }
        const currency = args.currency?.trim().toUpperCase() ?? null;
        if (currency !== null && !isPickableCurrency(currency)) {
            return yield* managementError("Use a supported currency code.");
        }
        const reader = yield* DatabaseReader;
        const category = yield* reader
            .table(categoriesTable)
            .get("by_user_and_localId", userId, categoryId)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
        if (!category || category.deletedAt !== null) {
            return yield* managementError("Choose an existing category.");
        }
        const key = knowledgeKey(descriptor, currency ?? undefined);
        const existing = yield* reader
            .table(merchantRulesTable)
            .get("by_userId_and_key", userId, key)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
        if (!existing && (yield* rulesByUser(userId)).length >= MAX_MERCHANT_RULES) {
            return yield* managementError("Remove a merchant rule before adding another.");
        }
        const icon = args.icon === undefined ? (existing?.icon ?? null) : args.icon;
        const imageKey = args.imageKey === undefined ? (existing?.imageKey ?? null) : args.imageKey;
        const artworkError = validateArtwork({ icon });
        if (artworkError) {
            return yield* artworkError;
        }
        if (imageKey !== null) {
            if (!ownsPhotoKey(userId, imageKey)) {
                return yield* managementError("Use a photo uploaded to your Outlayr account.");
            }
            const [photo, legacy] = yield* Effect.all([
                reader
                    .table(photoSizesTable)
                    .index("by_key", (q) => q.eq("key", imageKey))
                    .first(),
                reader
                    .table(photoObjectsTable)
                    .index("by_key", (q) => q.eq("key", imageKey))
                    .first(),
            ]);
            if (!Option.exists(photo, (row) => row.bytes > 0) && Option.isNone(legacy)) {
                return yield* managementError("Upload and confirm the photo in Outlayr before using it.");
            }
        }
        const writer = yield* DatabaseWriter;
        const row = { categoryId, currency, descriptor, displayName, icon, imageKey, key, userId };
        const id = existing ? existing._id : yield* writer.table(merchantRulesTable).insert(row);
        if (existing) {
            yield* writer.table(merchantRulesTable).patch(id, row);
        }
        return { categoryId, currency, descriptor, displayName, icon, id, imageKey, match: merchantKey(descriptor) };
    }).pipe(handleErrors, Effect.orDie)
);

export const searchMerchants = FunctionImpl.make(spec, "searchMerchants", ({ cursor, limit, query, user }) =>
    Effect.gen(function* run() {
        const { userId } = user;
        const seesRules = user.scopes.includes("ledger:manage");
        const mainCurrency = (yield* setting(userId, "currency")) ?? "USD";
        const reader = yield* DatabaseReader;
        const now = yield* Clock.currentTimeMillis;
        const offsetAt = yield* zoneOffset(userId, now);
        const numItems = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.trunc(limit ?? 50))) : 50;
        const { page, isDone, continueCursor } = yield* reader
            .table(transactionsTable)
            .index("by_user_and_deletedAt_and_date", (q) => q.eq("userId", userId).eq("deletedAt", null), "desc")
            .paginate({ cursor: cursor ?? null, numItems });
        const words = merchantKey(query).split(" ");
        const merchants = new Map<string, (typeof Merchants.Type)["merchants"][number]>();
        const found = new Map<string, ReturnType<typeof merchantRuleView> | null>();
        for (const row of page) {
            const note = row.note.trim();
            if (note === "" || row.date > now) {
                continue;
            }
            const key = merchantKey(note);
            const code = row.currency ?? mainCurrency;
            const ruleKey = knowledgeKey(note, code);
            if (seesRules && !found.has(ruleKey)) {
                const rule = yield* findMerchantRule(userId, note, code);
                found.set(ruleKey, rule === null ? null : merchantRuleView(rule));
            }
            const rule = found.get(ruleKey) ?? null;
            const displayName = rule?.displayName ?? note;
            if (!words.every((word) => key.includes(word) || merchantKey(displayName).includes(word))) {
                continue;
            }
            const groupKey = rule?.id ?? key;
            const existing = merchants.get(groupKey);
            if (!existing) {
                merchants.set(groupKey, {
                    descriptors: [note],
                    displayName,
                    lastSeen: isoDay(row.date, offsetAt(row.date)),
                    rule,
                });
            } else if (!existing.descriptors.includes(note)) {
                existing.descriptors.push(note);
            }
        }
        return { merchants: [...merchants.values()], nextCursor: isDone ? null : continueCursor };
    }).pipe(Effect.orDie)
);
