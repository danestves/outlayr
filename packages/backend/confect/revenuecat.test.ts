/// <reference types="vite/client" />

import rateLimiterTest from "@convex-dev/rate-limiter/test";
import workpoolTest from "@convex-dev/workpool/test";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, test, vi } from "vite-plus/test";

import { api, components } from "../convex/_generated/api";
import schema from "../convex/schema";
import { PLAN_ANALYTICS_AT_MS } from "./legal";
import { runEdge } from "./lib/runEdge";
import { isPro } from "./revenuecat";
import { authenticatedAs, grantPro, seedAuthUser } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

const WEBHOOK_PATH = "/webhooks/revenuecat";

function initialPurchase(appUserId: string, overrides?: { environment?: string; store?: string }) {
    const now = Date.now();
    return {
        api_version: "1.0",
        event: {
            app_user_id: appUserId,
            entitlement_ids: ["pro"],
            environment: overrides?.environment ?? "SANDBOX",
            event_timestamp_ms: now,
            expiration_at_ms: now + 86_400_000,
            id: `evt-${appUserId}`,
            original_transaction_id: `otx-${appUserId}`,
            period_type: "NORMAL",
            product_id: "com.tryoutlayr.app.pro.monthly",
            purchased_at_ms: now,
            store: overrides?.store ?? "APP_STORE",
            transaction_id: `tx-${appUserId}`,
            type: "INITIAL_PURCHASE",
        },
    };
}

describe("webhook route", () => {
    it("rejects a delivery without the shared secret and mirrors nothing", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const identity = await seedAuthUser(t);

        const response = await t.fetch(WEBHOOK_PATH, {
            body: JSON.stringify(initialPurchase(identity.userId)),
            headers: { Authorization: "Bearer not-the-secret" },
            method: "POST",
        });

        expect(response.status).toBe(401);
        await expect(t.run((ctx) => runEdge(isPro(ctx, identity.userId)))).resolves.toBeFalsy();
    });

    it("an authorised INITIAL_PURCHASE makes the user Pro", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const identity = await seedAuthUser(t);
        const other = await seedAuthUser(t);

        const response = await t.fetch(WEBHOOK_PATH, {
            body: JSON.stringify(initialPurchase(identity.userId)),
            headers: { Authorization: `Bearer ${process.env.REVENUECAT_WEBHOOK_AUTH}` },
            method: "POST",
        });

        expect(response.status).toBe(200);
        await expect(t.run((ctx) => runEdge(isPro(ctx, identity.userId)))).resolves.toBeTruthy();
        await expect(t.run((ctx) => runEdge(isPro(ctx, other.userId)))).resolves.toBeFalsy();
    });
});

describe("the plan in PostHog", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    // A purchase in production also mails the receipt, so the pools the app mounts have to exist here.
    const planTest = () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        workpoolTest.register(t, "emailPool");
        workpoolTest.register(t, "noticePool");
        return t;
    };

    const stubPostHog = () => {
        const captures: { body: unknown; url: string }[] = [];
        vi.stubGlobal(
            "fetch",
            vi.fn(async (input: URL, init?: RequestInit) => {
                if (!String(input).includes("/i/v0/e/")) {
                    return Response.json({ errors: [], success: true });
                }
                captures.push({ body: JSON.parse(String(init?.body)), url: String(input) });
                return Response.json({ status: 1 });
            })
        );
        return captures;
    };

    const stripePurchaseFromSharingUser = async (now: number) => {
        vi.useFakeTimers({ now });
        const t = planTest();
        const identity = await seedAuthUser(t);
        await authenticatedAs(t, identity).mutation(api.analyticsChoices.set, {
            deviceId: "device-1",
            profileId: "profile-1",
            share: true,
        });
        vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
        const captures = stubPostHog();

        const response = await t.fetch(WEBHOOK_PATH, {
            body: JSON.stringify(initialPurchase(identity.userId, { environment: "PRODUCTION", store: "STRIPE" })),
            headers: { Authorization: `Bearer ${process.env.REVENUECAT_WEBHOOK_AUTH}` },
            method: "POST",
        });
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        expect(response.status).toBe(200);
        return { captures, t, userId: identity.userId };
    };

    it("carries a Stripe purchase to the person once a device shares analytics", async () => {
        const { captures, userId } = await stripePurchaseFromSharingUser(PLAN_ANALYTICS_AT_MS);

        expect(captures).toHaveLength(1);
        expect(captures[0]?.body).toMatchObject({
            distinct_id: userId,
            event: "$set",
            properties: { $set: { plan: "pro", pro_source: "stripe" } },
        });
    });

    it("unsets the old plan once the subscription expires", async () => {
        const { captures, t, userId } = await stripePurchaseFromSharingUser(PLAN_ANALYTICS_AT_MS);
        const purchase = initialPurchase(userId, { environment: "PRODUCTION", store: "STRIPE" });
        const now = Date.now();

        await t.fetch(WEBHOOK_PATH, {
            body: JSON.stringify({
                ...purchase,
                event: {
                    ...purchase.event,
                    event_timestamp_ms: now,
                    expiration_at_ms: now - 1000,
                    expiration_reason: "UNSUBSCRIBE",
                    id: `evt-expired-${userId}`,
                    type: "EXPIRATION",
                },
            }),
            headers: { Authorization: `Bearer ${process.env.REVENUECAT_WEBHOOK_AUTH}` },
            method: "POST",
        });
        await t.finishAllScheduledFunctions(vi.runAllTimers);

        expect(captures.at(-1)?.body).toMatchObject({
            properties: { $set: { plan: "free" }, $unset: expect.arrayContaining(["pro_source", "pro_expires_at"]) },
        });
    });

    it("sends nothing before the privacy notice that announces it takes effect", async () => {
        const { captures } = await stripePurchaseFromSharingUser(PLAN_ANALYTICS_AT_MS - 86_400_000);

        expect(captures).toStrictEqual([]);
    });

    it("sends nothing while a second device withholds analytics", async () => {
        vi.useFakeTimers({ now: PLAN_ANALYTICS_AT_MS });
        const t = planTest();
        const identity = await seedAuthUser(t);
        const asUser = authenticatedAs(t, identity);
        await asUser.mutation(api.analyticsChoices.set, {
            deviceId: "device-1",
            profileId: "profile-1",
            share: true,
        });
        await asUser.mutation(api.analyticsChoices.set, {
            deviceId: "device-2",
            profileId: "profile-2",
            share: false,
        });
        vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
        const captures = stubPostHog();

        await t.fetch(WEBHOOK_PATH, {
            body: JSON.stringify(initialPurchase(identity.userId, { environment: "PRODUCTION", store: "STRIPE" })),
            headers: { Authorization: `Bearer ${process.env.REVENUECAT_WEBHOOK_AUTH}` },
            method: "POST",
        });
        await t.finishAllScheduledFunctions(vi.runAllTimers);

        expect(captures).toStrictEqual([]);
    });
});

describe("PRO_ACCOUNTS on a deployment without RevenueCat", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    const setup = () => {
        const t = convexTest(schema, modules);
        revenuecatTest.register(t);
        const pro = (userId: string) => t.run((ctx) => runEdge(isPro(ctx, userId)));
        return { pro, t };
    };

    it("grants Pro to listed emails only once they are verified", async () => {
        const { pro, t } = setup();
        const ana = await seedAuthUser(t, { email: "ana@example.com" });
        const ben = await seedAuthUser(t);
        const impostor = await t.run(async (ctx) => {
            const user = await ctx.runMutation(components.betterAuth.adapter.create, {
                input: {
                    data: { createdAt: 0, email: "luis@example.com", emailVerified: false, name: "", updatedAt: 0 },
                    model: "user",
                },
            });
            return String(user._id);
        });
        vi.stubEnv("PRO_ACCOUNTS", " Ana@Example.com, luis@example.com ");

        await expect(pro(ana.userId)).resolves.toBeTruthy();
        await expect(pro(ben.userId)).resolves.toBeFalsy();
        await expect(pro(impostor)).resolves.toBeFalsy();
    });

    it("grants Pro to every account with all", async () => {
        const { pro, t } = setup();
        const ana = await seedAuthUser(t);
        await expect(pro(ana.userId)).resolves.toBeFalsy();

        vi.stubEnv("PRO_ACCOUNTS", "all");

        await expect(pro(ana.userId)).resolves.toBeTruthy();
    });
});

describe("syncFromStore", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("mirrors the store's answer so a fresh purchase does not wait for the webhook", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const identity = await seedAuthUser(t);
        const now = Date.now();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () =>
                Response.json({
                    subscriber: {
                        entitlements: {
                            pro: {
                                expires_date: new Date(now + 86_400_000).toISOString(),
                                product_identifier: "com.tryoutlayr.app.pro.monthly",
                                purchase_date: new Date(now).toISOString(),
                            },
                        },
                    },
                })
            )
        );

        await expect(authenticatedAs(t, identity).action(api.revenuecat.syncFromStore, {})).resolves.toBeTruthy();
        await expect(t.run((ctx) => runEdge(isPro(ctx, identity.userId)))).resolves.toBeTruthy();
    });

    it("mirrors a subscriber carrying RevenueCat's reserved $ attributes", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const identity = await seedAuthUser(t);
        const now = Date.now();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () =>
                Response.json({
                    subscriber: {
                        entitlements: {
                            pro: {
                                expires_date: new Date(now + 86_400_000).toISOString(),
                                product_identifier: "com.tryoutlayr.app.pro.monthly",
                                purchase_date: new Date(now).toISOString(),
                            },
                        },
                        subscriber_attributes: { $attConsentStatus: { updated_at_ms: now, value: "authorized" } },
                    },
                })
            )
        );

        await expect(authenticatedAs(t, identity).action(api.revenuecat.syncFromStore, {})).resolves.toBeTruthy();
    });

    it("mirrors nothing when the store call fails, and stays false", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const identity = await seedAuthUser(t);
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response(null, { status: 500 }))
        );

        await expect(authenticatedAs(t, identity).action(api.revenuecat.syncFromStore, {})).resolves.toBeFalsy();
        await expect(t.run((ctx) => runEdge(isPro(ctx, identity.userId)))).resolves.toBeFalsy();
    });

    it("a token whose session is gone mirrors nothing, even with a valid subject", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const identity = await seedAuthUser(t);
        const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);

        const revoked = t.withIdentity({ sessionId: "session-no-longer-exists", subject: identity.subject });
        await expect(revoked.action(api.revenuecat.syncFromStore, {})).resolves.toBeFalsy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("an unauthenticated caller mirrors nothing", async () => {
        const t = convexTest(schema, modules);
        rateLimiterTest.register(t);
        revenuecatTest.register(t);
        const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);

        await expect(t.action(api.revenuecat.syncFromStore, {})).resolves.toBeFalsy();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

test("falls back to the mirrored entitlement when the store cannot be reached", async () => {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    revenuecatTest.register(t);
    const identity = await seedAuthUser(t);
    await grantPro(t, identity);
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 500 }))
    );

    await expect(authenticatedAs(t, identity).action(api.revenuecat.syncFromStore, {})).resolves.toBeTruthy();

    vi.unstubAllGlobals();
});

test("lets the store remove an entitlement the mirror still holds", async () => {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    revenuecatTest.register(t);
    const identity = await seedAuthUser(t);
    await grantPro(t, identity);
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ subscriber: { entitlements: {} } }))
    );

    await expect(authenticatedAs(t, identity).action(api.revenuecat.syncFromStore, {})).resolves.toBeFalsy();
    await expect(t.run((ctx) => runEdge(isPro(ctx, identity.userId)))).resolves.toBeFalsy();
    vi.unstubAllGlobals();
});

test("expires an entitlement the store now reports as lapsed", async () => {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    revenuecatTest.register(t);
    const identity = await seedAuthUser(t);
    await grantPro(t, identity);
    vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
            Response.json({
                subscriber: {
                    entitlements: {
                        pro: {
                            expires_date: new Date(Date.now() - 86_400_000).toISOString(),
                            product_identifier: "com.tryoutlayr.app.pro.monthly",
                            purchase_date: new Date(Date.now() - 2 * 86_400_000).toISOString(),
                        },
                    },
                },
            })
        )
    );

    await expect(authenticatedAs(t, identity).action(api.revenuecat.syncFromStore, {})).resolves.toBeFalsy();
    await expect(t.run((ctx) => runEdge(isPro(ctx, identity.userId)))).resolves.toBeFalsy();
    vi.unstubAllGlobals();
});

test("stops asking the store when one account hammers the sync", async () => {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    revenuecatTest.register(t);
    const identity = await seedAuthUser(t);
    // Counts upstream calls, not answers: nothing is ever mirrored here, so without the limiter it would be 14.
    const fetchMock = vi.fn(async () => Response.json({ subscriber: { entitlements: {} } }));
    vi.stubGlobal("fetch", fetchMock);
    const caller = authenticatedAs(t, identity);

    for (let attempt = 0; attempt < 14; attempt += 1) {
        await caller.action(api.revenuecat.syncFromStore, {});
    }

    expect(fetchMock).toHaveBeenCalledTimes(12);
    vi.unstubAllGlobals();
});
