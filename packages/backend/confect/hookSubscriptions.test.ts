/// <reference types="vite/client" />

import mcpTest from "@convex-dev/mcp/test";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { api, components, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { subscribe, unsubscribe } from "./hookSubscriptions";
import { WEBHOOKS_EFFECTIVE_AT_MS } from "./legal";
import { runEdge } from "./lib/runEdge";
import { authenticatedAs, seedAuthUser, seedProUser } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

const OPEN_AT = WEBHOOKS_EFFECTIVE_AT_MS + 86_400_000;
const SECRET = "s".repeat(40);
const URL = "https://hooks.example.com/outlayr";
const APP_URL = "https://hooks.example.com/outlayr-app";
const SITE = "https://example.convex.site";

function setup() {
    const t = convexTest(schema, modules);
    mcpTest.register(t);
    revenuecatTest.register(t);
    return t;
}

type Client = ReturnType<typeof setup>;

interface Reply {
    body: unknown;
    status: number;
}

async function reply(response: Response): Promise<Reply> {
    return { body: response.status === 204 ? null : ((await response.json()) as unknown), status: response.status };
}

async function tokenFor(t: Client, userId: string, scopes = ["ledger:read"]) {
    const { apiKey } = await t.action(internal.mcp.createApiKeyForUser, { scopes, userId });
    return apiKey;
}

async function post(t: Client, token: string, body: unknown): Promise<Reply> {
    return await t.action(async (ctx) => {
        const request = new Request(`${SITE}/hooks/subscriptions`, {
            body: JSON.stringify(body),
            headers: { Authorization: `Bearer ${token}` },
            method: "POST",
        });
        return await reply(await runEdge(subscribe(ctx, request)));
    });
}

async function remove(t: Client, token: string, endpointId: string): Promise<Reply> {
    return await t.action(async (ctx) => {
        const request = new Request(`${SITE}/hooks/subscriptions/${encodeURIComponent(endpointId)}`, {
            headers: { Authorization: `Bearer ${token}` },
            method: "DELETE",
        });
        return await reply(await runEdge(unsubscribe(ctx, request)));
    });
}

beforeEach(() => {
    vi.stubEnv("CONVEX_SITE_URL", SITE);
    vi.useFakeTimers({ now: OPEN_AT });
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
});

describe("webhook subscriptions", () => {
    it("never deletes another user's endpoint", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        const created = await post(t, await tokenFor(t, owner.userId), { secret: SECRET, url: URL });
        const { id } = created.body as { id: string };
        expect(created.status).toBe(201);

        await expect(remove(t, await tokenFor(t, stranger.userId), id)).resolves.toMatchObject({ status: 204 });

        const rows = await t.run((ctx) => ctx.db.query("webhookEndpoints").collect());
        expect(rows.map((row) => row.userId)).toStrictEqual([owner.userId]);
    });

    it("refuses a token without ledger:read on both routes", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const token = await tokenFor(t, owner.userId, ["ledger:write"]);

        const created = await post(t, token, { secret: SECRET, url: URL });
        const deleted = await remove(t, token, "endpoint");

        expect(created).toMatchObject({ body: { error: "insufficient_scope" }, status: 403 });
        expect(deleted).toMatchObject({ body: { error: "insufficient_scope" }, status: 403 });
        await expect(t.run((ctx) => ctx.db.query("webhookEndpoints").collect())).resolves.toStrictEqual([]);
    });

    it("refuses the free plan before writing an endpoint", async () => {
        const t = setup();
        const user = await seedAuthUser(t);

        const created = await post(t, await tokenFor(t, user.userId), { secret: SECRET, url: URL });

        expect(created).toMatchObject({ body: { error: "pro_required" }, status: 403 });
        await expect(t.run((ctx) => ctx.db.query("webhookEndpoints").collect())).resolves.toStrictEqual([]);
    });

    it("creates an endpoint for the token's owner and deletes it", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const token = await tokenFor(t, owner.userId);

        const created = await post(t, token, { secret: SECRET, url: URL });
        expect(created.status).toBe(201);
        const endpointId = (created.body as { id: string }).id as Id<"webhookEndpoints">;

        const again = await post(t, token, { secret: "x".repeat(40), url: URL });
        expect(again.status).toBe(201);
        expect((again.body as { id: string }).id).toBe(endpointId);
        const rows = await t.run((ctx) => ctx.db.query("webhookEndpoints").collect());
        expect(rows).toHaveLength(1);
        await expect(t.run((ctx) => ctx.db.get(endpointId))).resolves.toMatchObject({
            secret: "x".repeat(40),
            url: URL,
            userId: owner.userId,
        });
        await expect(remove(t, token, endpointId)).resolves.toMatchObject({ body: null, status: 204 });
        await expect(t.run((ctx) => ctx.db.get(endpointId))).resolves.toBeNull();
    });

    it("removes a revoked connection's subscription while an app endpoint of the same user keeps delivering", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const token = await tokenFor(t, owner.userId);

        const app = await authenticatedAs(t, owner).mutation(api.webhooks.addEndpoint, {
            secret: SECRET,
            url: APP_URL,
        });
        if (app.kind !== "added") {
            throw new Error(`endpoint not added: ${app.kind}`);
        }
        const created = await post(t, token, { secret: SECRET, url: URL });
        const subscribed = (created.body as { id: string }).id as Id<"webhookEndpoints">;

        await authenticatedAs(t, owner).mutation(api.webhooks.testEndpoint, { endpointId: app.endpointId });
        await authenticatedAs(t, owner).mutation(api.webhooks.testEndpoint, { endpointId: subscribed });

        const [grant] = await t.run((ctx) => ctx.runQuery(components.mcp.grants.list, { userId: owner.userId }));
        if (grant === undefined) {
            throw new Error("no connection to revoke");
        }
        await t.run((ctx) =>
            ctx.runMutation(components.mcp.grants.revoke, { grantId: grant._id, userId: owner.userId })
        );

        await t.mutation(internal.webhooks.pump, {});

        await expect(t.run((ctx) => ctx.db.get(subscribed))).resolves.toBeNull();
        await expect(t.run((ctx) => ctx.db.get(app.endpointId))).resolves.toBeDefined();
        const deliveries = await t.run((ctx) => ctx.db.query("webhookDeliveries").collect());
        expect(deliveries).toHaveLength(1);
        expect(deliveries[0]?.endpointId).toBe(app.endpointId);
    });
});
