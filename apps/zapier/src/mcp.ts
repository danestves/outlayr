/* oxlint-disable anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, anti-slop/no-unsafe-dictionary-type -- This module is the JSON boundary: MCP responses arrive untyped, and the guards here are what turn them into named results. */
import type { HttpResponse, ZObject } from "zapier-platform-core";

import { MCP_PROTOCOL_VERSION, ORIGIN } from "./constants.js";

interface JsonRecord {
    [key: string]: unknown;
}

interface ErrorFactory {
    errors: { Error: new (message: string) => Error };
}

const isRecord = (value: unknown): value is JsonRecord =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

const firstText = (content: unknown): string | undefined => {
    if (!Array.isArray(content)) {
        return undefined;
    }
    const [first] = content;
    return isRecord(first) ? textOf(first["text"]) : undefined;
};

const unwrapRpc = (z: ErrorFactory, payload: unknown): JsonRecord => {
    if (!isRecord(payload)) {
        throw new z.errors.Error("Outlayr returned an unexpected response.");
    }
    const { error } = payload;
    if (isRecord(error)) {
        throw new z.errors.Error(textOf(error["message"]) ?? "Outlayr returned an error.");
    }
    const { result } = payload;
    if (!isRecord(result)) {
        throw new z.errors.Error("Outlayr returned an unexpected response.");
    }
    return result;
};

/** Unwraps a JSON-RPC response, turning both transport and tool errors into Zapier errors. */
export const unwrapResult = <T>(z: ErrorFactory, payload: unknown): T => {
    const result = unwrapRpc(z, payload);
    if (result["isError"] === true) {
        throw new z.errors.Error(firstText(result["content"]) ?? "Outlayr refused this request.");
    }
    const structured = result["structuredContent"];
    if (structured !== undefined) {
        // SAFETY: each tool's declared result schema is the contract; callers name its type.
        return structured as T;
    }
    const text = firstText(result["content"]);
    if (text === undefined) {
        throw new z.errors.Error("Outlayr returned an empty result.");
    }
    // SAFETY: the fallback text is JSON for the same tool result schema the caller names.
    return JSON.parse(text) as T;
};

const call = async (z: ZObject, method: string, params: JsonRecord, name?: string): Promise<HttpResponse> => {
    const common = {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
        "Mcp-Method": method,
    };
    const headers = name === undefined ? common : { ...common, "Mcp-Name": name };
    return z.request({
        body: {
            id: 1,
            jsonrpc: "2.0",
            method,
            params: {
                ...params,
                _meta: {
                    "io.modelcontextprotocol/clientCapabilities": {},
                    "io.modelcontextprotocol/protocolVersion": MCP_PROTOCOL_VERSION,
                },
            },
        },
        headers,
        method: "POST",
        url: `${ORIGIN}/mcp`,
    });
};

const isBlank = (value: unknown): boolean =>
    value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

// flags.cleanInputData is off, so a field left empty in the Zap arrives as "" or [] and is dropped here.
export const withoutBlanks = (args: JsonRecord): JsonRecord =>
    Object.fromEntries(
        Object.entries(args)
            .map(([key, value]): [string, unknown] => [
                key,
                Array.isArray(value) ? value.filter((item) => !isBlank(item)) : value,
            ])
            .filter(([, value]) => !isBlank(value))
    );

export const callTool = async <T>(z: ZObject, name: string, args: JsonRecord): Promise<T> => {
    const response = await call(z, "tools/call", { arguments: withoutBlanks(args), name }, name);
    return unwrapResult<T>(z, response.data);
};
