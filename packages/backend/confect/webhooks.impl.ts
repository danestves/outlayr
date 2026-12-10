import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { components } from "../convex/_generated/api";
import type { Id } from "./_generated/id";
import refs from "./_generated/refs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import {
    DatabaseReader,
    DatabaseWriter,
    DocumentIds,
    MutationCtx,
    MutationRunner,
    QueryCtx,
    QueryRunner,
    Scheduler,
} from "./_generated/services";
import inboundWritesTable from "./_generated/tables/inboundWrites";
import webhookDeliveriesTable from "./_generated/tables/webhookDeliveries";
import webhookEndpointsTable from "./_generated/tables/webhookEndpoints";
import webhookEventsTable from "./_generated/tables/webhookEvents";
import webhookTokensTable from "./_generated/tables/webhookTokens";
import { WEBHOOKS_EFFECTIVE_AT_MS } from "./legal";
import { requireUserId } from "./lib/auth";
import { dieAsConvexError } from "./lib/convexError";
import { sha256Hex } from "./lib/sha256Hex";
import { refuseWhileDeleting } from "./lib/syncGuards";
import { isoAt, queueEvent, wakePump } from "./lib/webhookEvents";
import { endpointUrl, signatureHeader } from "./lib/webhooks";
import { isPro, requirePro } from "./revenuecat";
import spec, { MAX_ENDPOINTS, MAX_FAILURES, MAX_INBOX, MAX_SECRET_LENGTH, MIN_SECRET_LENGTH } from "./webhooks.spec";

const HINT_LENGTH = 4;
const DELIVERY_TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [60_000, 300_000, 1_800_000, 7_200_000, 21_600_000];
const PUMP_BATCH = 50;
// Longer than any delivery can run, so a claim only lapses when its action died without settling.
const CLAIM_MS = 300_000;
const TEST_COOLDOWN_MS = 60_000;
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{32,128}$/;

const refusals = {
    AccountDeleting: dieAsConvexError,
    ProRequired: dieAsConvexError,
    Unauthenticated: dieAsConvexError,
} as const;

const validSecret = (secret: string) => secret.length >= MIN_SECRET_LENGTH && secret.length <= MAX_SECRET_LENGTH;

const isOk = (status: number) => status >= 200 && status < 300;

const opened = Effect.fn("Webhooks.opened")(function* opened() {
    return (yield* Clock.currentTimeMillis) >= WEBHOOKS_EFFECTIVE_AT_MS;
});

const proUser = Effect.fn("Webhooks.proUser")(function* proUser() {
    const ctx = yield* MutationCtx;
    const userId = yield* requireUserId(ctx);
    yield* requirePro(ctx, userId);
    yield* refuseWhileDeleting(userId);
    return userId;
});

const accountDeleting = (userId: string) =>
    refuseWhileDeleting(userId).pipe(
        Effect.as(false),
        Effect.catchTags({ AccountDeleting: () => Effect.succeed(true) })
    );

const endpointById = Effect.fn("Webhooks.endpointById")(function* endpointById(endpointId: Id<"webhookEndpoints">) {
    return yield* (yield* DatabaseReader)
        .table(webhookEndpointsTable)
        .get(endpointId)
        .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));
});

const deliveryById = Effect.fn("Webhooks.deliveryById")(function* deliveryById(deliveryId: Id<"webhookDeliveries">) {
    return yield* (yield* DatabaseReader)
        .table(webhookDeliveriesTable)
        .get(deliveryId)
        .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));
});

const dropDelivery = Effect.fn("Webhooks.dropDelivery")(function* dropDelivery(delivery: {
    readonly _id: Id<"webhookDeliveries">;
    readonly eventRef: Id<"webhookEvents">;
}) {
    const writer = yield* DatabaseWriter;
    yield* writer.table(webhookDeliveriesTable).delete(delivery._id);
    const sibling = yield* (yield* DatabaseReader)
        .table(webhookDeliveriesTable)
        .index("by_eventRef", (q) => q.eq("eventRef", delivery.eventRef))
        .first();
    if (Option.isNone(sibling)) {
        yield* writer.table(webhookEventsTable).delete(delivery.eventRef);
    }
});

const userTokens = Effect.fn("Webhooks.userTokens")(function* userTokens(userId: string) {
    return yield* (yield* DatabaseReader)
        .table(webhookTokensTable)
        .index("by_userId", (q) => q.eq("userId", userId))
        .collect();
});

const userEndpoints = Effect.fn("Webhooks.userEndpoints")(function* userEndpoints(userId: string) {
    return yield* (yield* DatabaseReader)
        .table(webhookEndpointsTable)
        .index("by_userId", (q) => q.eq("userId", userId))
        .collect();
});

const ownEndpoint = Effect.fn("Webhooks.ownEndpoint")(function* ownEndpoint(
    userId: string,
    endpointId: Id<"webhookEndpoints">
) {
    const endpoint = yield* endpointById(endpointId);
    return endpoint?.userId === userId ? endpoint : null;
});

const webhookStatus = FunctionImpl.make(
    spec,
    "status",
    Effect.fn("Webhooks.status")(
        function* status() {
            const userId = yield* requireUserId(yield* QueryCtx);
            const [token] = yield* userTokens(userId);
            const endpoints = yield* userEndpoints(userId);
            return {
                endpoints: endpoints.map(({ _id, createdAt, disabledAt, failures, lastDelivery, url }) => ({
                    _id,
                    createdAt,
                    disabledAt,
                    failures,
                    lastDelivery,
                    url,
                })),
                inbound:
                    token === undefined
                        ? null
                        : { createdAt: token.createdAt, hint: token.hint, lastUsedAt: token.lastUsedAt },
            };
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const setInboundToken = FunctionImpl.make(
    spec,
    "setInboundToken",
    Effect.fn("Webhooks.setInboundToken")(
        function* setInboundToken({ token }) {
            const userId = yield* proUser();
            if (!TOKEN_FORMAT.test(token) || !(yield* opened())) {
                return false;
            }
            const tokenHash = yield* sha256Hex(token);
            const taken = yield* (yield* DatabaseReader)
                .table(webhookTokensTable)
                .index("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
                .first();
            if (Option.isSome(taken) && taken.value.userId !== userId) {
                return false;
            }
            const writer = yield* DatabaseWriter;
            for (const old of yield* userTokens(userId)) {
                yield* writer.table(webhookTokensTable).delete(old._id);
            }
            yield* writer.table(webhookTokensTable).insert({
                createdAt: yield* Clock.currentTimeMillis,
                hint: token.slice(-HINT_LENGTH),
                tokenHash,
                userId,
            });
            return true;
        },
        Effect.catchTags(refusals),
        Effect.orDie
    )
);

const revokeInboundToken = FunctionImpl.make(
    spec,
    "revokeInboundToken",
    Effect.fn("Webhooks.revokeInboundToken")(
        function* revokeInboundToken() {
            const userId = yield* requireUserId(yield* MutationCtx);
            const writer = yield* DatabaseWriter;
            for (const old of yield* userTokens(userId)) {
                yield* writer.table(webhookTokensTable).delete(old._id);
            }
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const addEndpointFor = Effect.fn("Webhooks.addEndpointFor")(function* addEndpointFor(
    userId: string,
    args: { readonly connectionId?: string; readonly secret: string; readonly url: string }
) {
    if (!(yield* opened())) {
        return { kind: "unavailable" as const };
    }
    const url = endpointUrl(args.url);
    if (Option.isNone(url)) {
        return { kind: "invalidUrl" as const };
    }
    if (!validSecret(args.secret)) {
        return { kind: "invalidSecret" as const };
    }
    const writer = yield* DatabaseWriter;
    const endpoints = yield* userEndpoints(userId);
    const existing = endpoints.find((endpoint) => endpoint.url === url.value);
    if (existing !== undefined) {
        const change = { disabledAt: undefined, failures: 0, secret: args.secret };
        yield* writer
            .table(webhookEndpointsTable)
            .patch(
                existing._id,
                args.connectionId === undefined ? change : { ...change, connectionId: args.connectionId }
            );
        return { endpointId: existing._id, kind: "added" as const };
    }
    if (endpoints.length >= MAX_ENDPOINTS) {
        return { kind: "tooMany" as const };
    }
    const endpoint = {
        createdAt: yield* Clock.currentTimeMillis,
        failures: 0,
        secret: args.secret,
        url: url.value,
        userId,
    };
    const endpointId = yield* writer
        .table(webhookEndpointsTable)
        .insert(args.connectionId === undefined ? endpoint : { ...endpoint, connectionId: args.connectionId });
    return { endpointId, kind: "added" as const };
});

const addEndpoint = FunctionImpl.make(
    spec,
    "addEndpoint",
    Effect.fn("Webhooks.addEndpoint")(
        function* addEndpoint(args) {
            const userId = yield* proUser();
            return yield* addEndpointFor(userId, args);
        },
        Effect.catchTags(refusals),
        Effect.orDie
    )
);

const addEndpointForUser = FunctionImpl.make(
    spec,
    "addEndpointForUser",
    Effect.fn("Webhooks.addEndpointForUser")(function* addEndpointForUser({ connectionId, secret, url, userId }) {
        if (yield* accountDeleting(userId)) {
            return { kind: "unavailable" as const };
        }
        if (!(yield* isPro(yield* MutationCtx, userId))) {
            return { kind: "proRequired" as const };
        }
        return yield* addEndpointFor(userId, { connectionId, secret, url });
    }, Effect.orDie)
);

const removeEndpointFor = Effect.fn("Webhooks.removeEndpointFor")(function* removeEndpointFor(
    userId: string,
    endpointId: Id<"webhookEndpoints">
) {
    const endpoint = yield* ownEndpoint(userId, endpointId);
    if (endpoint !== null) {
        yield* (yield* DatabaseWriter).table(webhookEndpointsTable).delete(endpointId);
    }
});

const removeEndpoint = FunctionImpl.make(
    spec,
    "removeEndpoint",
    Effect.fn("Webhooks.removeEndpoint")(
        function* removeEndpoint({ endpointId }) {
            const userId = yield* requireUserId(yield* MutationCtx);
            yield* removeEndpointFor(userId, endpointId);
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const removeEndpointForUser = FunctionImpl.make(
    spec,
    "removeEndpointForUser",
    Effect.fn("Webhooks.removeEndpointForUser")(function* removeEndpointForUser({ endpointId, userId }) {
        const ids = yield* DocumentIds;
        const parsed = yield* ids.parse("webhookEndpoints", endpointId);
        if (Option.isSome(parsed)) {
            yield* removeEndpointFor(userId, parsed.value);
        }
        return null;
    }, Effect.orDie)
);

const setEndpointSecret = FunctionImpl.make(
    spec,
    "setEndpointSecret",
    Effect.fn("Webhooks.setEndpointSecret")(
        function* setEndpointSecret({ endpointId, secret }) {
            const userId = yield* proUser();
            const endpoint = validSecret(secret) ? yield* ownEndpoint(userId, endpointId) : null;
            if (endpoint === null) {
                return false;
            }
            yield* (yield* DatabaseWriter).table(webhookEndpointsTable).patch(endpointId, { secret });
            return true;
        },
        Effect.catchTags(refusals),
        Effect.orDie
    )
);

const testEndpoint = FunctionImpl.make(
    spec,
    "testEndpoint",
    Effect.fn("Webhooks.testEndpoint")(
        function* testEndpoint({ endpointId }) {
            const userId = yield* proUser();
            const endpoint = yield* ownEndpoint(userId, endpointId);
            if (endpoint === null) {
                return false;
            }
            const now = yield* Clock.currentTimeMillis;
            if (endpoint.testedAt !== undefined && now - endpoint.testedAt < TEST_COOLDOWN_MS) {
                return false;
            }
            const live = { ...endpoint, disabledAt: undefined, failures: 0, testedAt: now };
            yield* (yield* DatabaseWriter)
                .table(webhookEndpointsTable)
                .patch(endpointId, { disabledAt: undefined, failures: 0, testedAt: now });
            yield* queueEvent([live], { createdAt: isoAt(now), data: {}, id: `evt_ping_${now}`, type: "ping" }, now);
            yield* wakePump(Duration.zero);
            return true;
        },
        Effect.catchTags(refusals),
        Effect.orDie
    )
);

const inbox = FunctionImpl.make(
    spec,
    "inbox",
    Effect.fn("Webhooks.inbox")(
        function* inbox() {
            const ctx = yield* QueryCtx;
            const userId = yield* requireUserId(ctx);
            const rows = yield* (yield* DatabaseReader)
                .table(inboundWritesTable)
                .index("by_userId", (q) => q.eq("userId", userId))
                .take(MAX_INBOX);
            return rows.map(({ _id, receivedAt, write }) => ({ id: _id, receivedAt, write }));
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const ackInbox = FunctionImpl.make(
    spec,
    "ackInbox",
    Effect.fn("Webhooks.ackInbox")(
        function* ackInbox({ ids }) {
            const userId = yield* requireUserId(yield* MutationCtx);
            const reader = yield* DatabaseReader;
            const writer = yield* DatabaseWriter;
            for (const id of ids) {
                const row = yield* reader
                    .table(inboundWritesTable)
                    .get(id)
                    .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));
                if (row?.userId === userId) {
                    yield* writer.table(inboundWritesTable).delete(id);
                }
            }
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const receive = FunctionImpl.make(
    spec,
    "receive",
    Effect.fn("Webhooks.receive")(function* receive({ tokenHash, write }) {
        const reader = yield* DatabaseReader;
        const found = yield* reader
            .table(webhookTokensTable)
            .index("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
            .first();
        if (Option.isNone(found)) {
            return { kind: "unknownToken" as const };
        }
        const token = found.value;
        const ctx = yield* MutationCtx;
        if ((yield* accountDeleting(token.userId)) || !(yield* opened()) || !(yield* isPro(ctx, token.userId))) {
            return { kind: "refused" as const };
        }
        const queued = yield* reader
            .table(inboundWritesTable)
            .index("by_userId", (q) => q.eq("userId", token.userId))
            .take(MAX_INBOX);
        if (queued.length >= MAX_INBOX) {
            return { kind: "full" as const };
        }
        const now = yield* Clock.currentTimeMillis;
        const writer = yield* DatabaseWriter;
        yield* writer.table(webhookTokensTable).patch(token._id, { lastUsedAt: now });
        const id = yield* writer.table(inboundWritesTable).insert({ receivedAt: now, userId: token.userId, write });
        return { id, kind: "queued" as const };
    }, Effect.orDie)
);

const pump = FunctionImpl.make(
    spec,
    "pump",
    Effect.fn("Webhooks.pump")(function* pump() {
        if (!(yield* opened())) {
            return null;
        }
        const now = yield* Clock.currentTimeMillis;
        const due = yield* (yield* DatabaseReader)
            .table(webhookDeliveriesTable)
            .index("by_dueAt", (q) => q.lte("dueAt", now))
            .take(PUMP_BATCH);
        const writer = yield* DatabaseWriter;
        const scheduler = yield* Scheduler;
        const ctx = yield* MutationCtx;
        const entitled = new Map<string, boolean>();
        const stillPro = Effect.fn("Webhooks.stillPro")(function* stillPro(userId: string) {
            const known = entitled.get(userId);
            if (known !== undefined) {
                return known;
            }
            const pro = yield* isPro(ctx, userId);
            entitled.set(userId, pro);
            return pro;
        });
        const granted = new Map<string, Set<string>>();
        const grantsFor = Effect.fn("Webhooks.grantsFor")(function* grantsFor(userId: string) {
            const known = granted.get(userId);
            if (known !== undefined) {
                return known;
            }
            const rows = yield* Effect.promise(() => ctx.runQuery(components.mcp.grants.list, { userId }));
            const ids = new Set(rows.map((grant) => grant._id));
            granted.set(userId, ids);
            return ids;
        });
        for (const row of due) {
            const endpoint = yield* endpointById(row.endpointId);
            if (
                endpoint !== null &&
                endpoint.connectionId !== undefined &&
                !(yield* grantsFor(row.userId)).has(endpoint.connectionId)
            ) {
                yield* writer.table(webhookEndpointsTable).delete(endpoint._id);
                yield* dropDelivery(row);
                continue;
            }
            const spent = row.attempt > RETRY_DELAYS_MS.length;
            if (
                endpoint === null ||
                endpoint.disabledAt !== undefined ||
                spent ||
                (yield* accountDeleting(row.userId)) ||
                !(yield* stillPro(row.userId))
            ) {
                yield* dropDelivery(row);
                continue;
            }
            const attempt = row.attempt + 1;
            yield* writer.table(webhookDeliveriesTable).patch(row._id, { attempt, dueAt: now + CLAIM_MS });
            yield* scheduler.runAfter(Duration.zero, refs.internal.webhooks.deliver, { attempt, deliveryId: row._id });
        }
        if (due.length === PUMP_BATCH) {
            yield* wakePump(Duration.zero);
        }
        return null;
    }, Effect.orDie)
);

const delivery = FunctionImpl.make(
    spec,
    "delivery",
    Effect.fn("Webhooks.delivery")(function* delivery({ attempt, deliveryId }) {
        const row = yield* deliveryById(deliveryId);
        if (row === null || row.attempt !== attempt) {
            return null;
        }
        const endpoint = yield* endpointById(row.endpointId);
        const event = yield* (yield* DatabaseReader)
            .table(webhookEventsTable)
            .get(row.eventRef)
            .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));
        if (endpoint === null || endpoint.disabledAt !== undefined || event === null) {
            return null;
        }
        // A send scheduled before Pro lapsed stays claimed instead, and the next pump drops it.
        if (!(yield* isPro(yield* QueryCtx, row.userId))) {
            return null;
        }
        return {
            body: event.body,
            eventId: event.eventId,
            secret: endpoint.secret,
            type: event.type,
            url: endpoint.url,
        };
    }, Effect.orDie)
);

const settleDelivery = FunctionImpl.make(
    spec,
    "settleDelivery",
    Effect.fn("Webhooks.settleDelivery")(function* settleDelivery({ attempt, deliveryId, status }) {
        const row = yield* deliveryById(deliveryId);
        if (row === null || row.attempt !== attempt) {
            return null;
        }
        const endpoint = yield* endpointById(row.endpointId);
        if (endpoint === null || endpoint.disabledAt !== undefined) {
            yield* dropDelivery(row);
            return null;
        }
        const writer = yield* DatabaseWriter;
        const now = yield* Clock.currentTimeMillis;
        const lastDelivery = { at: now, status };
        if (isOk(status)) {
            yield* writer.table(webhookEndpointsTable).patch(endpoint._id, { failures: 0, lastDelivery });
            yield* dropDelivery(row);
            return null;
        }
        const failures = endpoint.failures + 1;
        const disabled = failures >= MAX_FAILURES;
        yield* writer.table(webhookEndpointsTable).patch(endpoint._id, {
            ...(disabled && { disabledAt: now }),
            failures,
            lastDelivery,
        });
        const wait = RETRY_DELAYS_MS[attempt - 1];
        if (disabled || wait === undefined) {
            yield* dropDelivery(row);
            return null;
        }
        yield* writer.table(webhookDeliveriesTable).patch(deliveryId, { dueAt: now + wait });
        yield* wakePump(Duration.millis(wait));
        return null;
    }, Effect.orDie)
);

const post = (url: string, init: Parameters<typeof fetch>[1]) => fetch(url, init);

const deliver = FunctionImpl.make(
    spec,
    "deliver",
    Effect.fn("Webhooks.deliver")(
        function* deliver({ attempt, deliveryId }) {
            const { runQuery } = yield* QueryRunner;
            const { runMutation } = yield* MutationRunner;
            const pending = yield* runQuery(refs.internal.webhooks.delivery, { attempt, deliveryId });
            if (pending === null) {
                return null;
            }
            const nowSeconds = Math.floor((yield* Clock.currentTimeMillis) / 1000);
            const signature = yield* signatureHeader(pending.secret, nowSeconds, pending.body);
            const status = yield* Effect.tryPromise(async () => {
                const response = await post(pending.url, {
                    body: pending.body,
                    headers: {
                        "Content-Type": "application/json",
                        "User-Agent": "Outlayr-Webhooks/1",
                        "Outlayr-Delivery": deliveryId,
                        "Outlayr-Event": pending.type,
                        "Outlayr-Event-Id": pending.eventId,
                        "Outlayr-Signature": signature,
                    },
                    method: "POST",
                    redirect: "manual",
                    signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
                });
                return response.status;
            }).pipe(Effect.catchCause(() => Effect.succeed(0)));
            yield* runMutation(refs.internal.webhooks.settleDelivery, { attempt, deliveryId, status });
            return null;
        },
        Effect.catchCause((cause) => Console.warn("[webhooks] delivery not settled", cause).pipe(Effect.as(null)))
    )
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(webhookStatus),
    Layer.provide(setInboundToken),
    Layer.provide(revokeInboundToken),
    Layer.provide(addEndpoint),
    Layer.provide(addEndpointForUser),
    Layer.provide(removeEndpoint),
    Layer.provide(removeEndpointForUser),
    Layer.provide(setEndpointSecret),
    Layer.provide(testEndpoint),
    Layer.provide(inbox),
    Layer.provide(ackInbox),
    Layer.provide(receive),
    Layer.provide(pump),
    Layer.provide(delivery),
    Layer.provide(settleDelivery),
    Layer.provide(deliver),
    GroupImpl.finalize
);
