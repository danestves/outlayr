/* oxlint-disable anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, anti-slop/no-unsafe-dictionary-type -- Subscription responses arrive as raw JSON; the guards here surface the server's message. */
import { randomBytes } from "node:crypto";

import type { ZObject } from "zapier-platform-core";

import { ORIGIN } from "./constants.js";

interface JsonRecord {
    [key: string]: unknown;
}

const isRecord = (value: unknown): value is JsonRecord =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const messageOf = (data: unknown): string | undefined => {
    if (!isRecord(data)) {
        return undefined;
    }
    const { message } = data;
    return typeof message === "string" ? message : undefined;
};

// 48 random bytes encode to 64 base64url characters, inside the server's 32-128 range.
const secret = () => randomBytes(48).toString("base64url");

export const subscribe = async (z: ZObject, url: string): Promise<string> => {
    const response = await z.request({
        body: { secret: secret(), url },
        headers: { "Content-Type": "application/json" },
        method: "POST",
        skipThrowForStatus: true,
        url: `${ORIGIN}/hooks/subscriptions`,
    });
    // A 401 never reaches here: core's autoRefresh middleware turns it into RefreshAuthError first.
    const data: unknown = response.data;
    if (response.status >= 400) {
        throw new z.errors.Error(messageOf(data) ?? `Outlayr refused the subscription (HTTP ${response.status}).`);
    }
    if (!isRecord(data) || typeof data["id"] !== "string") {
        throw new z.errors.Error("Outlayr did not return a subscription ID.");
    }
    return data["id"];
};

export const unsubscribe = async (z: ZObject, id: string): Promise<void> => {
    const response = await z.request({
        method: "DELETE",
        skipThrowForStatus: true,
        url: `${ORIGIN}/hooks/subscriptions/${encodeURIComponent(id)}`,
    });
    // A 401 never reaches here: core's autoRefresh middleware turns it into RefreshAuthError first.
    if (response.status >= 400) {
        throw new z.errors.Error(messageOf(response.data) ?? `Outlayr refused the request (HTTP ${response.status}).`);
    }
};
