/* oxlint-disable anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, anti-slop/no-unsafe-dictionary-type -- The OAuth token endpoint answers with raw JSON; the guards here turn it into tokens or a Zapier error. */
import type { Authentication, Bundle, ZObject } from "zapier-platform-core";

import { ORIGIN, SCOPES } from "./constants.js";
import { callTool } from "./mcp.js";

interface JsonRecord {
    [key: string]: unknown;
}

const isRecord = (value: unknown): value is JsonRecord =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const inputText = (bundle: Bundle, key: string): string => {
    const value = bundle.inputData[key];
    return typeof value === "string" ? value : "";
};

const clientId = (z: ZObject): string => {
    const id = process.env.CLIENT_ID;
    if (!id) {
        throw new z.errors.Error("CLIENT_ID is not set for this Outlayr integration.");
    }
    return id;
};

const tokenOf = (z: ZObject, data: unknown, key: string): string => {
    const value = isRecord(data) ? data[key] : undefined;
    if (typeof value !== "string" || value === "") {
        throw new z.errors.Error("Outlayr did not return OAuth tokens. Try connecting the account again.");
    }
    return value;
};

const tokenError = (data: unknown): string | undefined => {
    if (!isRecord(data)) {
        return undefined;
    }
    const description = data["error_description"];
    if (typeof description === "string") {
        return description;
    }
    const { error } = data;
    return typeof error === "string" ? error : undefined;
};

const getAccessToken = async (z: ZObject, bundle: Bundle) => {
    const response = await z.request({
        body: {
            client_id: clientId(z),
            code: inputText(bundle, "code"),
            code_verifier: inputText(bundle, "code_verifier"),
            grant_type: "authorization_code",
            redirect_uri: inputText(bundle, "redirect_uri"),
        },
        headers: { "content-type": "application/x-www-form-urlencoded" },
        method: "POST",
        skipThrowForStatus: true,
        url: `${ORIGIN}/mcp/oauth/token`,
    });
    const data: unknown = response.data;
    if (response.status >= 400) {
        throw new z.errors.Error(tokenError(data) ?? `Outlayr refused the sign-in (HTTP ${response.status}).`);
    }
    return {
        access_token: tokenOf(z, data, "access_token"),
        refresh_token: tokenOf(z, data, "refresh_token"),
    };
};

// Refresh tokens rotate on every refresh, so the new one always replaces the stored value.
const refreshAccessToken = async (z: ZObject, bundle: Bundle) => {
    const response = await z.request({
        body: {
            client_id: clientId(z),
            grant_type: "refresh_token",
            refresh_token: bundle.authData["refresh_token"] ?? "",
        },
        headers: { "content-type": "application/x-www-form-urlencoded" },
        method: "POST",
        skipThrowForStatus: true,
        url: `${ORIGIN}/mcp/oauth/token`,
    });
    const data: unknown = response.data;
    if (response.status === 400 || response.status === 401) {
        throw new z.errors.ExpiredAuthError(
            "Your Outlayr connection expired. Reconnect Outlayr in Zapier to continue."
        );
    }
    if (response.status >= 400) {
        throw new z.errors.Error(tokenError(data) ?? `Outlayr refused the token refresh (HTTP ${response.status}).`);
    }
    return {
        access_token: tokenOf(z, data, "access_token"),
        refresh_token: tokenOf(z, data, "refresh_token"),
    };
};

// whoami needs no Pro plan, so free users can connect even though most tools need Pro.
const test = async (z: ZObject) => callTool<{ email: string }>(z, "whoami", {});

export default {
    connectionLabel: "{{bundle.inputData.email}}",
    oauth2Config: {
        authorizeUrl: {
            params: {
                client_id: "{{process.env.CLIENT_ID}}",
                code_challenge_method: "S256",
                redirect_uri: "{{bundle.inputData.redirect_uri}}",
                response_type: "code",
                state: "{{bundle.inputData.state}}",
            },
            url: `${ORIGIN}/mcp/oauth/authorize`,
        },
        autoRefresh: true,
        enablePkce: true,
        getAccessToken,
        refreshAccessToken,
        scope: SCOPES,
    },
    test,
    type: "oauth2",
} satisfies Authentication;
