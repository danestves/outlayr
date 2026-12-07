import { describe, expect, it } from "vite-plus/test";

import { endpointState, INBOUND_TOKEN_PREFIX, mintWebhookSecret, SIGNING_SECRET_PREFIX } from "./webhook-settings";
import type { WebhookEndpoint } from "./webhook-settings";

const SECRET_FORMAT = /^[A-Za-z0-9_-]{32,128}$/;
const BYTES = new Uint8Array(32).fill(251);

function endpoint(overrides: Omit<Partial<WebhookEndpoint>, "_id"> = {}): WebhookEndpoint {
    return {
        _id: "endpoint" as WebhookEndpoint["_id"],
        createdAt: 0,
        failures: 0,
        url: "https://example.com/hooks",
        ...overrides,
    };
}

describe("webhook secrets", () => {
    it("mints a token the backend accepts, with no padding or plus signs", () => {
        const token = mintWebhookSecret(INBOUND_TOKEN_PREFIX, BYTES);
        expect(token.startsWith(INBOUND_TOKEN_PREFIX)).toBe(true);
        expect(token.slice(INBOUND_TOKEN_PREFIX.length)).not.toMatch(/[=+/]/);
        expect(token).toMatch(SECRET_FORMAT);
        expect(mintWebhookSecret(SIGNING_SECRET_PREFIX, BYTES)).toMatch(SECRET_FORMAT);
    });
});

describe("endpoint state", () => {
    it("reads off before a failure, so a turned-off endpoint never looks active", () => {
        expect(endpointState(endpoint({ disabledAt: 10, lastDelivery: { at: 5, status: 200 } }))).toBe("off");
    });
});
