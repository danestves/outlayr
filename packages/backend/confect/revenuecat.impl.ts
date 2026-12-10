import { PRO_ENTITLEMENT_ID } from "@outlayr/money/contract";
import { Entitlement } from "@outlayr/money/pro-catalog";
import type { RevenueCatSubscriber } from "convex-revenuecat";
import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import refs from "./_generated/refs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import {
    ActionCtx,
    ActionRunner,
    Auth,
    DatabaseReader,
    MutationCtx,
    MutationRunner,
    QueryCtx,
    QueryRunner,
    Scheduler,
} from "./_generated/services";
import analyticsChoicesTable from "./_generated/tables/analyticsChoices";
import { PLAN_ANALYTICS_AT_MS } from "./legal";
import { sharesAnalytics } from "./lib/analyticsSharing";
import { optionalBillingId } from "./lib/auth";
import { revenueCatSecretKey } from "./lib/config";
import { outboundHttp } from "./lib/http";
import { capturePostHogEvent } from "./lib/posthog";
import { planEventBody, planProperties } from "./proAnalytics";
import { forgetRevokedGrant } from "./referrals";
import { grantedPro, isPro, listsEntitlement, revenuecat, storeSubscriber, syncLimiter } from "./revenuecat";
import spec from "./revenuecat.spec";
import type { ReportPage } from "./revenuecat.spec";

const decodeSubscriber = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));
const encodeSubscriber = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

const PLAN_CAPTURE_TIMEOUT = Duration.seconds(5);
const REPORT_PAGE = 200;

const mirrorSubscriber = FunctionImpl.make(
    spec,
    "mirrorSubscriber",
    Effect.fn("RevenueCat.mirrorSubscriber")(function* mirrorSubscriber(args) {
        const ctx = yield* MutationCtx;
        // SAFETY: the component writes this blob from its own `RevenueCatSubscriber`.
        const subscriber = decodeSubscriber(args.subscriber) as RevenueCatSubscriber;
        // `syncSubscriber` never removes, and a revoked entitlement is absent rather than expired, so the mirror is
        // cleared when it disagrees. The re-sync below runs in the same transaction.
        const unlisted = Entitlement.literals.filter((entitlementId) => !listsEntitlement(subscriber, entitlementId));
        const stale = yield* Effect.promise(() =>
            Promise.all(
                unlisted.map((entitlementId) =>
                    revenuecat.getEntitlement(ctx, { appUserId: args.appUserId, entitlementId })
                )
            )
        );
        if (stale.some((row) => row !== null)) {
            for (const row of stale) {
                if (row?.entitlementId === PRO_ENTITLEMENT_ID) {
                    yield* forgetRevokedGrant(row);
                }
            }
            yield* Effect.promise(() => revenuecat.deleteCustomer(ctx, { appUserId: args.appUserId }));
        }
        yield* Effect.promise(() => revenuecat.syncSubscriber(ctx, { appUserId: args.appUserId, subscriber }));
        return yield* isPro(ctx, args.appUserId);
    }, Effect.orDie)
);

const mirroredEntitlement = FunctionImpl.make(
    spec,
    "mirroredEntitlement",
    Effect.fn("RevenueCat.mirroredEntitlement")(function* mirroredEntitlement({ appUserId }) {
        const ctx = yield* QueryCtx;
        return yield* isPro(ctx, appUserId);
    }, Effect.orDie)
);

const sessionUserId = FunctionImpl.make(
    spec,
    "sessionUserId",
    Effect.fn("RevenueCat.sessionUserId")(function* sessionUserId() {
        const ctx = yield* QueryCtx;
        return yield* optionalBillingId(ctx);
    }, Effect.orDie)
);

const planReport = FunctionImpl.make(
    spec,
    "planReport",
    Effect.fn("RevenueCat.planReport")(function* planReport({ appUserId }) {
        if (!(yield* sharesAnalytics(appUserId))) {
            return null;
        }
        const ctx = yield* QueryCtx;
        const active = yield* Effect.promise(() => revenuecat.getActiveEntitlements(ctx, { appUserId }));
        const entitlement = active.find(({ entitlementId }) => entitlementId === PRO_ENTITLEMENT_ID) ?? null;
        if (entitlement === null) {
            return planProperties(null, null, yield* grantedPro(ctx, appUserId));
        }
        const subscriptions = yield* Effect.promise(() => revenuecat.getActiveSubscriptions(ctx, { appUserId }));
        // RevenueCat keys a Play subscription without its base plan, so productIds can differ from the entitlement's.
        const subscription =
            subscriptions.find(({ entitlementIds }) => entitlementIds?.includes(PRO_ENTITLEMENT_ID)) ??
            subscriptions.find(({ productId }) => productId === entitlement.productId) ??
            null;
        return planProperties(entitlement, subscription, false);
    }, Effect.orDie)
);

const planUnsent = (cause: unknown) =>
    Console.warn("[revenuecat] plan not sent to PostHog", cause).pipe(Effect.as(false));

const planCaptured = (status: number) => (status >= 200 && status < 300 ? Effect.succeed(true) : planUnsent(status));

const reportPlan = FunctionImpl.make(
    spec,
    "reportPlan",
    Effect.fn("RevenueCat.reportPlan")(function* reportPlan({ appUserId }) {
        if ((yield* Clock.currentTimeMillis) < PLAN_ANALYTICS_AT_MS) {
            return false;
        }
        const { runQuery } = yield* QueryRunner;
        const report = yield* runQuery(refs.internal.revenuecat.planReport, { appUserId });
        if (report === null) {
            return false;
        }
        return yield* capturePostHogEvent(
            { distinct_id: appUserId, event: "$set", properties: planEventBody(report) },
            PLAN_CAPTURE_TIMEOUT
        ).pipe(
            Effect.provide(outboundHttp),
            Effect.flatMap(
                Option.match({
                    onNone: () => planUnsent("POSTHOG_PROJECT_TOKEN is not set"),
                    onSome: ({ status }) => planCaptured(status),
                })
            ),
            Effect.catchTags({
                ConfigError: planUnsent,
                HttpClientError: planUnsent,
                HttpBodyError: planUnsent,
                TimeoutError: planUnsent,
            })
        );
    }, Effect.orDie)
);

const entitlementActivated = FunctionImpl.make(
    spec,
    "entitlementActivated",
    Effect.fn("RevenueCat.entitlementActivated")(function* entitlementActivated(args) {
        const scheduler = yield* Scheduler;
        yield* scheduler.runAfter(Duration.zero, refs.internal.mail.claimPro, args);
        yield* scheduler.runAfter(Duration.zero, refs.internal.revenuecat.reportPlan, { appUserId: args.appUserId });
        return null;
    }, Effect.orDie)
);

const entitlementDeactivated = FunctionImpl.make(
    spec,
    "entitlementDeactivated",
    Effect.fn("RevenueCat.entitlementDeactivated")(function* entitlementDeactivated(args) {
        const scheduler = yield* Scheduler;
        yield* scheduler.runAfter(Duration.zero, refs.internal.referrals.revoked, args);
        yield* scheduler.runAfter(Duration.zero, refs.internal.revenuecat.reportPlan, { appUserId: args.appUserId });
        return null;
    }, Effect.orDie)
);

const planReportUsers = FunctionImpl.make(
    spec,
    "planReportUsers",
    Effect.fn("RevenueCat.planReportUsers")(function* planReportUsers({ cursor }) {
        const page = yield* (yield* DatabaseReader)
            .table(analyticsChoicesTable)
            .index("by_userId")
            .paginate({ cursor, numItems: REPORT_PAGE });
        return {
            continueCursor: page.continueCursor,
            isDone: page.isDone,
            userIds: page.page.map(({ userId }) => userId),
        };
    }, Effect.orDie)
);

const backfillPlans = FunctionImpl.make(
    spec,
    "backfillPlans",
    Effect.fn("RevenueCat.backfillPlans")(function* backfillPlans() {
        const { runQuery } = yield* QueryRunner;
        const { runAction } = yield* ActionRunner;
        const seen = new Set<string>();
        let sent = 0;
        let cursor: string | null = null;
        let isDone = false;
        while (!isDone) {
            const {
                continueCursor,
                isDone: done,
                userIds,
            }: ReportPage = yield* runQuery(refs.internal.revenuecat.planReportUsers, { cursor });
            isDone = done;
            cursor = continueCursor;
            for (const userId of userIds) {
                if (seen.has(userId)) {
                    continue;
                }
                seen.add(userId);
                if (yield* runAction(refs.internal.revenuecat.reportPlan, { appUserId: userId })) {
                    sent += 1;
                }
            }
        }
        return { sent, users: seen.size };
    }, Effect.orDie)
);

// The store is asked whenever possible: only it can remove an entitlement whose refund webhook was missed. The
// mirror is the fallback when it cannot be asked, since refusing would strand a customer the webhook covered.
const syncFromStore = FunctionImpl.make(
    spec,
    "syncFromStore",
    Effect.fn("RevenueCat.syncFromStore")(function* syncFromStore() {
        const ctx = yield* ActionCtx;
        const auth = yield* Auth;
        const { runQuery } = yield* QueryRunner;
        const { runMutation } = yield* MutationRunner;
        const identity = yield* auth.getUserIdentity.pipe(
            Effect.catchTags({ NoUserIdentityFoundError: () => Effect.succeed(null) })
        );
        if (identity === null) {
            return false;
        }
        const userId = yield* runQuery(refs.internal.revenuecat.sessionUserId, {});
        if (userId === null) {
            return false;
        }
        const mirrored = runQuery(refs.internal.revenuecat.mirroredEntitlement, { appUserId: userId });
        const schedulePlanReport = (yield* Scheduler).runAfter(Duration.zero, refs.internal.revenuecat.reportPlan, {
            appUserId: userId,
        });
        if (Option.isNone(yield* revenueCatSecretKey)) {
            yield* schedulePlanReport;
            return yield* mirrored;
        }
        const allowed = yield* Effect.promise(() =>
            syncLimiter.limit(ctx, "revenuecatSync", { key: identity.tokenIdentifier })
        );
        // The limiter bounds the PostHog capture too, since a client can call this action in a loop.
        if (!allowed.ok) {
            return yield* mirrored;
        }
        const subscriber = yield* storeSubscriber(userId).pipe(Effect.provide(outboundHttp));
        const pro =
            subscriber === null
                ? yield* mirrored
                : yield* runMutation(refs.internal.revenuecat.mirrorSubscriber, {
                      appUserId: userId,
                      subscriber: encodeSubscriber(subscriber),
                  });
        yield* schedulePlanReport;
        return pro;
    }, Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(mirrorSubscriber),
    Layer.provide(mirroredEntitlement),
    Layer.provide(sessionUserId),
    Layer.provide(planReport),
    Layer.provide(reportPlan),
    Layer.provide(entitlementActivated),
    Layer.provide(entitlementDeactivated),
    Layer.provide(planReportUsers),
    Layer.provide(backfillPlans),
    Layer.provide(syncFromStore),
    GroupImpl.finalize
);
