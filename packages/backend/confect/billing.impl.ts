import { FunctionImpl, GroupImpl } from "@confect/server";
import { isoDay } from "@outlayr/money/ledger-zone";
import { offerPrice, planOfProduct, webPriceKey } from "@outlayr/money/pro-catalog";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import refs from "./_generated/refs";
import databaseSchema from "./_generated/schema";
import { ActionCtx, MutationRunner, QueryRunner } from "./_generated/services";
import spec from "./billing.spec";
import { authComponent } from "./lib/betterAuth";
import { revenueCatSecretKey, siteUrl } from "./lib/config";
import { outboundHttp } from "./lib/http";
import { zoneOffset } from "./mcpLedger.impl";
import type { ProTerm } from "./proTerm";
import { decodeProSubscriber, proTermOf } from "./proTerm";
import { isPro, storeSubscriber, syncLimiter } from "./revenuecat";
import {
    catalogPrice,
    createCheckoutSession,
    ensureCustomer,
    findCustomer,
    paidSession,
    paidSessionIds,
    portalUrl,
    postReceipt,
    priceIdForKey,
    recentPayments,
} from "./stripe";

const HELD = new Set(["renews", "trial", "ends", "lifetime"]);

// `RevenueCatSubscriber` is the component's own type; this only guards the JSON it came in as.
const encodeSubscriber = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

const billingUser = Effect.fn("Billing.user")(function* billingUser() {
    const ctx = yield* ActionCtx;
    const user = yield* Effect.promise(() => authComponent.safeGetAuthUser(ctx));
    // Stripe is web only, and a guest exists only on a phone.
    return user && user.isAnonymous !== true ? { email: user.email, id: String(user._id), name: user.name } : null;
});

const withinLimit = Effect.fn("Billing.withinLimit")(function* withinLimit(userId: string) {
    const ctx = yield* ActionCtx;
    const { ok } = yield* Effect.promise(() => syncLimiter.limit(ctx, "billing", { key: userId }));
    return ok;
});

const mirrorFromStore = Effect.fn("Billing.mirrorFromStore")(function* mirrorFromStore(userId: string) {
    const { runMutation } = yield* MutationRunner;
    const subscriber = yield* storeSubscriber(userId);
    if (subscriber === null) {
        return false;
    }
    return yield* runMutation(refs.internal.revenuecat.mirrorSubscriber, {
        appUserId: userId,
        subscriber: encodeSubscriber(subscriber),
    });
});

const readProSubscriber = Effect.fn("Billing.readProSubscriber")(function* readProSubscriber(userId: string) {
    const subscriber = yield* storeSubscriber(userId);
    return subscriber === null ? null : Option.getOrNull(decodeProSubscriber(subscriber));
});

const unbilledPlan = Effect.fn("Billing.unbilledPlan")(function* unbilledPlan(userId: string) {
    if (Option.isSome(yield* revenueCatSecretKey)) {
        return null;
    }
    const pro = yield* isPro(yield* ActionCtx, userId);
    return {
        addOn: null,
        expiresAtMs: null,
        expiresDay: null,
        payments: [],
        plan: null,
        price: null,
        state: pro ? ("granted" as const) : ("unbilled" as const),
        store: null,
        tier: null,
    };
});

// RevenueCat names a web purchase by its Stripe price id, so only the price's lookup key says what it is.
const priced = Effect.fn("Billing.priced")(function* priced(term: ProTerm) {
    if (term.store === "stripe" && term.productId !== null) {
        return yield* catalogPrice(term.productId);
    }
    return { plan: planOfProduct(term.productId), price: term.price };
});

// The add-on is the one way to hold bank sync from another product than Pro's.
const addOnOf = Effect.fn("Billing.addOnOf")(function* addOnOf(banking: ProTerm, pro: ProTerm) {
    if (banking.state === "none" || banking.productId === pro.productId) {
        return null;
    }
    const { price } = yield* priced(banking);
    return { expiresAtMs: banking.expiresAtMs, price, state: banking.state, store: banking.store };
});

const createCheckout = FunctionImpl.make(
    databaseSchema,
    spec,
    "createCheckout",
    Effect.fn("Billing.createCheckout")(
        function* createCheckout({ country, offer }) {
            const user = yield* billingUser();
            if (user === null) {
                return { kind: "signedOut" as const };
            }
            if (!(yield* withinLimit(user.id))) {
                return { kind: "unavailable" as const };
            }
            const subscriber = yield* readProSubscriber(user.id);
            if (subscriber === null) {
                return { kind: "unavailable" as const };
            }
            const nowMs = yield* Clock.currentTimeMillis;
            const pro = proTermOf(subscriber, nowMs);
            if (HELD.has(pro.state)) {
                return { kind: "alreadyPro" as const };
            }
            const price = offerPrice(country, offer, "web");
            const priceId = yield* priceIdForKey(webPriceKey(price));
            if (priceId === null) {
                return { kind: "unavailable" as const };
            }
            const url = yield* createCheckoutSession({
                appUserId: user.id,
                customerId: yield* ensureCustomer(user),
                priceId,
                siteUrl: yield* siteUrl,
            });
            return { kind: "redirect" as const, url };
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            ConfigError: () => Effect.succeed({ kind: "unavailable" as const }),
            StripeError: (error) =>
                Effect.logWarning("[billing] checkout failed", error).pipe(Effect.as({ kind: "unavailable" as const })),
        }),
        Effect.orDie
    )
);

const confirmCheckout = FunctionImpl.make(
    databaseSchema,
    spec,
    "confirmCheckout",
    Effect.fn("Billing.confirmCheckout")(
        function* confirmCheckout({ sessionId }) {
            const user = yield* billingUser();
            if (user === null || !(yield* withinLimit(user.id))) {
                return "unconfirmed" as const;
            }
            if (!(yield* paidSession(sessionId, user.id))) {
                return (yield* mirrorFromStore(user.id)) ? ("unlocked" as const) : ("unpaid" as const);
            }
            yield* postReceipt(user.id, sessionId);
            return (yield* mirrorFromStore(user.id)) ? ("unlocked" as const) : ("unconfirmed" as const);
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            StripeError: (error) =>
                Effect.logWarning("[billing] confirm failed", error).pipe(Effect.as("unconfirmed" as const)),
        }),
        Effect.orDie
    )
);

const restore = FunctionImpl.make(
    databaseSchema,
    spec,
    "restore",
    Effect.fn("Billing.restore")(
        function* restore() {
            const user = yield* billingUser();
            if (user === null || !(yield* withinLimit(user.id))) {
                return "failed" as const;
            }
            const customerId = yield* findCustomer(user.id);
            for (const sessionId of customerId === null ? [] : yield* paidSessionIds(customerId)) {
                yield* postReceipt(user.id, sessionId);
            }
            return (yield* mirrorFromStore(user.id)) ? ("restored" as const) : ("nothing" as const);
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            StripeError: (error) =>
                Effect.logWarning("[billing] restore failed", error).pipe(Effect.as("failed" as const)),
        }),
        Effect.orDie
    )
);

const openPortal = FunctionImpl.make(
    databaseSchema,
    spec,
    "openPortal",
    Effect.fn("Billing.openPortal")(
        function* openPortal({ country, flow }) {
            const user = yield* billingUser();
            if (user === null || !(yield* withinLimit(user.id))) {
                return null;
            }
            const customerId = yield* findCustomer(user.id);
            return customerId === null
                ? null
                : yield* portalUrl(
                      customerId,
                      yield* siteUrl,
                      flow === "upgrade" ? { country: country ?? null } : null
                  );
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            ConfigError: () => Effect.succeed(null),
            StripeError: (error) => Effect.logWarning("[billing] portal failed", error).pipe(Effect.as(null)),
        }),
        Effect.orDie
    )
);

const plan = FunctionImpl.make(
    databaseSchema,
    spec,
    "plan",
    Effect.fn("Billing.plan")(
        function* plan() {
            const user = yield* billingUser();
            if (user === null) {
                return null;
            }
            const stored = yield* readProSubscriber(user.id);
            if (stored === null) {
                return yield* unbilledPlan(user.id);
            }
            const nowMs = yield* Clock.currentTimeMillis;
            // A store's lifetime Pro can carry a Stripe add-on, whose payments and portal live in Stripe.
            const isStripe = [proTermOf(stored, nowMs), proTermOf(stored, nowMs, "banking")].some(
                ({ store }) => store === "stripe"
            );
            const customerId = isStripe ? yield* findCustomer(user.id) : null;
            if (customerId !== null && (yield* withinLimit(user.id))) {
                for (const sessionId of yield* paidSessionIds(customerId)) {
                    yield* postReceipt(user.id, sessionId);
                }
            }
            const subscriber = customerId === null ? stored : ((yield* readProSubscriber(user.id)) ?? stored);
            const now = yield* Clock.currentTimeMillis;
            const term = proTermOf(subscriber, now);
            const catalog = yield* priced(term);
            const { runQuery } = yield* QueryRunner;
            const expiresDay =
                term.expiresAtMs === null
                    ? null
                    : yield* runQuery(refs.internal.billing.ledgerDay, {
                          atMs: term.expiresAtMs,
                          nowMs: now,
                          userId: user.id,
                      });
            return {
                addOn: yield* addOnOf(proTermOf(subscriber, now, "banking"), term),
                expiresAtMs: term.expiresAtMs,
                expiresDay,
                payments: customerId === null ? [] : yield* recentPayments(customerId),
                plan: catalog.plan?.period ?? null,
                price: catalog.price,
                state: term.state,
                store: term.store,
                tier: catalog.plan?.tier ?? null,
            };
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            StripeError: (error) => Effect.logWarning("[billing] plan failed", error).pipe(Effect.as(null)),
        }),
        Effect.orDie
    )
);

// The paywall has no ledger to read, so the server names the day with the same zone rule Settings uses.
const ledgerDay = FunctionImpl.make(
    databaseSchema,
    spec,
    "ledgerDay",
    Effect.fn("Billing.ledgerDay")(function* ledgerDay({ atMs, nowMs, userId }) {
        const offsetAt = yield* zoneOffset(userId, nowMs);
        return isoDay(atMs, offsetAt(atMs));
    }, Effect.orDie)
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(createCheckout),
    Layer.provide(confirmCheckout),
    Layer.provide(restore),
    Layer.provide(openPortal),
    Layer.provide(plan),
    Layer.provide(ledgerDay),
    GroupImpl.finalize
);
