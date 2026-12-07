import { merchantKey } from "@outlayr/money/merchant-key";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { Meta } from "@/data/app-meta-core";
import { getCategoryById } from "@/data/categories-core";
import { recallMerchant, rememberMerchant } from "@/data/merchant-book-core";
import { applyMerchantToSiblings } from "@/data/merchant-siblings-core";
import { tagIdsForQuery, tagsRepo } from "@/data/tags-core";
import { getTransactionById } from "@/data/transactions-core";
import type { Database } from "@/db/client";
import { getCachedEnrichment, setCachedEnrichment } from "@/domain/enrichment-cache";
import { enableReminderStep } from "@/domain/reminder";
import { merchantWebsiteTransport } from "@/lib/convex";
import { outboundHttp } from "@/lib/http";
import { fetchMerchantImage } from "@/lib/logo-fetch";
import { Reminders } from "@/lib/reminders";
import { carriedLogo, discardStoredPhoto, entryMedia } from "@/state/entry-commands";
import { commitEntry } from "@/state/entry-commit";
import type { EntryCommit } from "@/state/entry-commit";
import { logged } from "@/state/entry-save";

export interface SaveEntryInput<E = never> {
    commit: EntryCommit<E>;
    onMissingCategory: () => void;
    onMissingRate: () => void;
    onSaveFailed: () => void;
    onSaved: () => boolean;
    onScheduleFailed: () => void;
}

export const saveEntry = Effect.fn("TransactionForm.saveEntry")(function* saveEntry<E>(input: SaveEntryInput<E>) {
    const outcome = yield* commitEntry(input.commit);
    if (outcome.kind === "failed") {
        if (outcome.missingCategory) {
            input.onMissingCategory();
        } else if (outcome.missingRate) {
            input.onMissingRate();
        } else {
            input.onSaveFailed();
        }
        return false;
    }
    if (outcome.scheduleFailed) {
        input.onScheduleFailed();
        return true;
    }
    if (input.onSaved()) {
        yield* logged("Failed to flag a review ask")(Meta.set(input.commit.db, "reviewPending", true));
    }
    return true;
});

export interface LogoPorts {
    apply: (photoUri: string, hue: string | null) => void;
    blocked: () => boolean;
    currentMerchant: () => string;
    dropSuggested: () => void;
    forced: () => boolean;
    isLatest: (ticket: number) => boolean;
    nextTicket: () => number;
}

export const attachMerchantLogo = Effect.fn("TransactionForm.attachLogo")(function* attachMerchantLogo(
    ports: LogoPorts,
    domain: string | null
) {
    if (ports.blocked()) {
        return false;
    }
    const ticket = ports.nextTicket();
    const askedFor = merchantKey(ports.currentMerchant());
    const stale = () => !ports.isLatest(ticket) || merchantKey(ports.currentMerchant()) !== askedFor || ports.blocked();
    if (domain == null) {
        ports.dropSuggested();
        return false;
    }
    const outcome = yield* fetchMerchantImage({
        domain,
        name: ports.currentMerchant(),
        refresh: ports.forced(),
    });
    if (stale()) {
        return false;
    }
    if (outcome.kind !== "logo") {
        ports.dropSuggested();
        return false;
    }
    const photoUri = yield* entryMedia
        .persistLogoBytes(outcome.bytes, domain)
        .pipe(Effect.catchCause(() => Effect.succeed(null)));
    if (photoUri === null) {
        return false;
    }
    const hues = yield* entryMedia.glowFromImage(photoUri);
    if (stale()) {
        // Nothing will name this file: the row moved on, or the form unmounted (which bumps the ticket).
        discardStoredPhoto(photoUri);
        return false;
    }
    ports.apply(photoUri, hues[0] ?? null);
    return true;
});

export interface ShareWebsiteInput {
    currency: string;
    db: Database;
    domain: string;
    forCurrency: string | null;
    forIncome: boolean;
    globalCurrency: string;
    locale: string | undefined;
    merchant: string;
    read: () => { carryCategory: boolean; carryTags: boolean; domain: string | null };
    savedId: string;
}

const sharedCategoryName = (db: Database, savedId: string) => {
    const categoryId = getTransactionById(db, savedId)?.categoryId ?? null;
    const category = categoryId === null ? null : getCategoryById(db, categoryId);
    return category?.preset ?? null;
};

class CarriedLogoError extends Schema.TaggedError<CarriedLogoError>()("CarriedLogoError", {
    cause: Schema.Defect(),
}) {}

export interface CarryInput {
    db: Database;
    forCurrency: string | null;
    forIncome: boolean;
    globalCurrency: string;
    merchant: string;
    read: () => { carryCategory: boolean; carryTags: boolean; domain: string | null };
    savedId: string;
}

export const carryLookup = Effect.fn("TransactionForm.carryLookup")(function* carryLookup(input: CarryInput) {
    const { db, merchant, savedId } = input;
    const saved = getTransactionById(db, savedId);
    const { carryCategory, carryTags, domain } = input.read();
    const persistLogo =
        domain == null
            ? null
            : carriedLogo(domain, merchant).pipe(
                  Effect.map((imageUri) => ({ imageColor: saved?.imageColor ?? null, imageUri })),
                  Effect.provide(outboundHttp),
                  Effect.catchCause((cause) => Effect.fail(new CarriedLogoError({ cause: Cause.squash(cause) })))
              );
    const carriedTags = carryTags ? yield* Effect.tryPromise(() => tagIdsForQuery(db, savedId)) : [];
    yield* applyMerchantToSiblings(db, {
        categoryId: carryCategory ? (saved?.categoryId ?? null) : null,
        currency: input.forCurrency,
        defaultCurrency: input.globalCurrency,
        discard: discardStoredPhoto,
        excludeId: savedId,
        income: input.forIncome,
        key: merchantKey(merchant),
        persistLogo,
        tagIds: carriedTags.map((row) => row.tagId),
    });
});

export const shareMerchantWebsite = Effect.fn("TransactionForm.shareWebsite")(function* shareMerchantWebsite(
    input: ShareWebsiteInput
) {
    const { currency, db, domain, forIncome, merchant, savedId } = input;
    const key = merchantKey(merchant);
    const categoryName = sharedCategoryName(db, savedId);
    const answer = {
        categoryName,
        domain,
        emoji: null,
        grounding: false,
        isNewCategory: false,
        merchantName: merchant,
        parentCategoryName: null,
        tags: [],
    };
    const cached = getCachedEnrichment(key, currency);
    setCachedEnrichment(key, { ...answer, ...(cached.hit ? cached.value : null), domain }, currency);
    const remembered = yield* recallMerchant(db, merchant, currency);
    yield* rememberMerchant(db, merchant, currency, { ...answer, ...remembered, domain });
    const submit = merchantWebsiteTransport();
    yield* Effect.all(
        [
            carryLookup(input).pipe(Effect.ignore({ log: true })),
            submit === null
                ? Effect.void
                : submit({
                      categoryName,
                      currency,
                      domain,
                      income: forIncome,
                      locale: input.locale,
                      name: merchant,
                  }).pipe(Effect.ignore({ log: true })),
        ],
        { concurrency: "unbounded", discard: true }
    );
});

export const createTagEntry = Effect.fn("TransactionForm.createTag")(function* createTagEntry(
    db: Database,
    name: string,
    onCreated: (id: string) => void
) {
    const id = yield* tagsRepo.ensureTag(db, name);
    if (id) {
        onCreated(id);
    }
    return id;
});

export interface ReminderChoice {
    onDeclined: () => void;
    onDenied: () => void;
}

// Picking a lead here is the intent behind the master switch: a ledger whose owner never opened the notifications
// screen would otherwise arm nothing.
export const confirmRemindersAllowed = Effect.fn("TransactionForm.confirmReminders")(function* confirmRemindersAllowed(
    db: Database,
    choice: ReminderChoice
) {
    const reminders = yield* Reminders;
    const existing = yield* reminders.permission();
    if (enableReminderStep(existing) === "open-settings") {
        choice.onDenied();
        return;
    }
    const granted = existing === "granted" || (yield* reminders.request()) === "granted";
    if (!granted) {
        choice.onDeclined();
        return;
    }
    yield* Meta.set(db, "subscriptionReminders", true);
});
