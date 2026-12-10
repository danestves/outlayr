import type { ToolCtx } from "@convex-dev/mcp";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { internal } from "../convex/_generated/api";
import type { ActionCtx } from "../convex/_generated/server";
import { mcp } from "./mcp";
import { MAX_BODY_LENGTH, readCapped } from "./webhooks";
import { MAX_ENDPOINTS, MAX_SECRET_LENGTH, MIN_SECRET_LENGTH } from "./webhooks.spec";

const READ = "ledger:read";
const PREFIX = "/hooks/subscriptions/";

const NewSubscription = Schema.Struct({ secret: Schema.String, url: Schema.String });
const decodeSubscription = Schema.decodeUnknownOption(Schema.fromJsonString(NewSubscription));

const MESSAGES = {
    insufficient_scope: "The access token needs the ledger:read scope.",
    invalid_body: 'The body must be JSON with a "url" and a "secret".',
    invalid_secret: `The secret must be between ${MIN_SECRET_LENGTH} and ${MAX_SECRET_LENGTH} characters.`,
    invalid_url: "The webhook URL must be an https URL.",
    pro_required: "Outlayr Pro is required to use webhooks.",
    too_large: "The request body is too large.",
    too_many: `You already have the maximum of ${MAX_ENDPOINTS} webhooks. Remove one in Outlayr Settings > Webhooks.`,
    unavailable: "Webhook subscriptions are not available for this account right now.",
    unauthorized: "The access token is missing or invalid.",
} as const;

type Code = keyof typeof MESSAGES;

const error = (status: number, code: Code) => Response.json({ error: code, message: MESSAGES[code] }, { status });

const unauthorized = () =>
    Response.json(
        { error: "unauthorized", message: MESSAGES.unauthorized },
        { headers: { "WWW-Authenticate": "Bearer" }, status: 401 }
    );

function segmentId(segment: string): string | null {
    if (segment === "" || segment.includes("/")) {
        return null;
    }
    try {
        return decodeURIComponent(segment);
    } catch {
        return null;
    }
}

// The library types its ctx with GenericDataModel; an HTTP action ctx is the same object with our tables.
const authenticate = (ctx: ActionCtx, request: Request) =>
    // SAFETY: an HTTP action ctx is the same object; only its data model type is erased.
    // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- Library's ctx type is not convertible.
    mcp.authenticate(ctx as unknown as ToolCtx, request);

export const subscribe = Effect.fn("HookSubscriptions.subscribe")(function* subscribe(
    ctx: ActionCtx,
    request: Request
) {
    const user = yield* Effect.promise(() => authenticate(ctx, request));
    if (user === null) {
        return unauthorized();
    }
    if (!user.scopes.includes(READ)) {
        return error(403, "insufficient_scope");
    }
    if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY_LENGTH) {
        return error(413, "too_large");
    }
    const text = yield* Effect.promise(() => readCapped(request));
    if (text === null) {
        return error(413, "too_large");
    }
    const body = decodeSubscription(text);
    if (Option.isNone(body)) {
        return error(400, "invalid_body");
    }
    const added = yield* Effect.promise(() =>
        ctx.runMutation(internal.webhooks.addEndpointForUser, {
            ...body.value,
            connectionId: user.connectionId,
            userId: user.userId,
        })
    );
    switch (added.kind) {
        case "added": {
            return Response.json({ id: added.endpointId }, { status: 201 });
        }
        case "proRequired": {
            return error(403, "pro_required");
        }
        case "invalidUrl": {
            return error(400, "invalid_url");
        }
        case "invalidSecret": {
            return error(400, "invalid_secret");
        }
        case "tooMany": {
            return error(409, "too_many");
        }
        default: {
            return error(503, "unavailable");
        }
    }
});

export const unsubscribe = Effect.fn("HookSubscriptions.unsubscribe")(function* unsubscribe(
    ctx: ActionCtx,
    request: Request
) {
    const user = yield* Effect.promise(() => authenticate(ctx, request));
    if (user === null) {
        return unauthorized();
    }
    if (!user.scopes.includes(READ)) {
        return error(403, "insufficient_scope");
    }
    const path = new URL(request.url).pathname;
    const endpointId = segmentId(path.startsWith(PREFIX) ? path.slice(PREFIX.length) : "");
    if (endpointId !== null) {
        yield* Effect.promise(() =>
            ctx.runMutation(internal.webhooks.removeEndpointForUser, { endpointId, userId: user.userId })
        );
    }
    return new Response(null, { status: 204 });
});
