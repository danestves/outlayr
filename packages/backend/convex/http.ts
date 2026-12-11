import { BankingProviderName } from "@outlayr/banking/provider";
import { bankingProviders } from "@outlayr/banking/registry";
import { OfferId } from "@outlayr/money/pro-catalog";
import { RevenueCat } from "convex-revenuecat";
import { httpRouter } from "convex/server";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

import { receiveBankEvent } from "../confect/banking";
import { captureEnrich } from "../confect/captureLookup";
import { subscribe, unsubscribe } from "../confect/hookSubscriptions";
import { authComponent, createAuth } from "../confect/lib/betterAuth";
import { revenueCatWebhookAuth, siteUrl } from "../confect/lib/config";
import { runEdge, runEdgeSync } from "../confect/lib/runEdge";
import { mcp } from "../confect/mcp";
import { revenuecat } from "../confect/revenuecat";
import { receiveInbound } from "../confect/webhooks";
import { components, internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth, { cors: true });

new RevenueCat(components.revenuecat, {
    ...revenuecat.options,
    REVENUECAT_WEBHOOK_AUTH: Option.getOrUndefined(Option.map(runEdgeSync(revenueCatWebhookAuth), Redacted.value)),
}).registerRoutes(http);

mcp.registerRoutes(http);

// SAFETY: `Object.keys` widens to string[]; the registry is keyed by provider name.
for (const name of Object.keys(bankingProviders) as BankingProviderName[]) {
    http.route({
        handler: httpAction((ctx, request) => runEdge(receiveBankEvent(ctx, request, name))),
        method: "POST",
        path: `/banking/${name}`,
    });
}

const LOGO_PREFIX = "/banking/logos/";
const decodeProvider = Schema.decodeUnknownOption(BankingProviderName);

// A provider's list can carry ten thousand base64 logos, so the sync stores them once and points here instead.
http.route({
    handler: httpAction((ctx, request) =>
        runEdge(
            Effect.gen(function* serveLogo() {
                const rest = new URL(request.url).pathname.slice(LOGO_PREFIX.length);
                const separator = rest.indexOf("/");
                if (separator < 1) {
                    return new Response(null, { status: 404 });
                }
                const provider = decodeProvider(rest.slice(0, separator));
                let externalId = "";
                try {
                    externalId = decodeURIComponent(rest.slice(separator + 1));
                } catch {
                    // A malformed escape names no logo; answering 404 keeps it out of the error logs.
                }
                if (Option.isNone(provider) || externalId === "") {
                    return new Response(null, { status: 404 });
                }
                const logo = yield* Effect.promise(() =>
                    ctx.runQuery(internal.banking.institutionLogo, {
                        externalId,
                        provider: provider.value,
                    })
                );
                if (logo === null) {
                    return new Response(null, { status: 404 });
                }
                const bytes = Uint8Array.from(atob(logo.data), (char) => char.codePointAt(0) ?? 0);
                return new Response(bytes, {
                    headers: {
                        "Cache-Control": "public, max-age=31536000, immutable",
                        "Content-Type": logo.contentType,
                    },
                    status: 200,
                });
            })
        )
    ),
    method: "GET",
    pathPrefix: LOGO_PREFIX,
});

const decodeCheckoutBody = Schema.decodeUnknownOption(Schema.Struct({ offer: OfferId }));

const billingCors = async () => ({
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Origin": await runEdge(siteUrl),
    Vary: "Origin",
});

http.route({
    handler: httpAction(async () => new Response(null, { headers: await billingCors(), status: 204 })),
    method: "OPTIONS",
    path: "/billing/checkout",
});
http.route({
    handler: httpAction(async (ctx, request) => {
        const headers = await billingCors();
        const body = decodeCheckoutBody(await request.json().catch(() => null));
        if (Option.isNone(body)) {
            return Response.json({ kind: "unavailable" }, { headers, status: 400 });
        }
        const country = request.headers.get("cf-ipcountry");
        const { offer } = body.value;
        return Response.json(await ctx.runAction(internal.billing.createCheckout, { country, offer }), { headers });
    }),
    method: "POST",
    path: "/billing/checkout",
});

// The Wallet intent's only door, opened by a per-device key instead of a session: it runs on a locked phone.
http.route({
    handler: httpAction((ctx, request) => runEdge(captureEnrich(ctx, request))),
    method: "POST",
    path: "/capture/enrich",
});

http.route({
    handler: httpAction((ctx, request) => runEdge(receiveInbound(ctx, request))),
    method: "POST",
    path: "/hooks/in",
});

http.route({
    handler: httpAction((ctx, request) => runEdge(subscribe(ctx, request))),
    method: "POST",
    path: "/hooks/subscriptions",
});

http.route({
    handler: httpAction((ctx, request) => runEdge(unsubscribe(ctx, request))),
    method: "DELETE",
    pathPrefix: "/hooks/subscriptions/",
});

http.route({
    handler: httpAction(() => Promise.resolve(Response.redirect("https://github.com/tryoutlayr/outlayr", 302))),
    method: "GET",
    path: "/source",
});

export default http;
