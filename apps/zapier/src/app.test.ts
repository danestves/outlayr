import { expect, test } from "vite-plus/test";
import type { Bundle, ZObject } from "zapier-platform-core";

import { unwrapResult, withoutBlanks } from "./mcp.js";
import { perform } from "./triggers/new-entry.js";

class FakeError extends Error {
    override name = "FakeError";
}

const fake = { errors: { Error: FakeError } };

const hook = (body: unknown) => perform({} as ZObject, { cleanedRequest: body } as unknown as Bundle);

test("reads structuredContent without parsing text", () => {
    const payload = { jsonrpc: "2.0", id: 1, result: { structuredContent: { ok: true } } };
    expect(unwrapResult(fake, payload)).toEqual({ ok: true });
});

test("parses content text when structuredContent is missing", () => {
    const payload = { result: { content: [{ text: '{"id":"entry-1"}', type: "text" }] } };
    expect(unwrapResult(fake, payload)).toEqual({ id: "entry-1" });
});

test("throws the server message for an isError result", () => {
    const payload = { result: { content: [{ text: "Adding entries needs Outlayr Pro." }], isError: true } };
    expect(() => unwrapResult(fake, payload)).toThrow("Adding entries needs Outlayr Pro.");
});

test("throws the JSON-RPC error message", () => {
    expect(() => unwrapResult(fake, { error: { code: -32_600, message: "Bad request." } })).toThrow("Bad request.");
});

test("a ping webhook produces no entries", () => {
    expect(hook({ id: "evt_1", type: "ping", createdAt: "2026-07-01T14:32:00.000Z", data: {} })).toEqual([]);
});

test("an entry.filed webhook produces the mapped entry", () => {
    const body = {
        createdAt: "2026-07-01T14:32:00.000Z",
        data: {
            entry: {
                account: "Checking",
                amount: 24.5,
                category: "Groceries",
                currency: "USD",
                date: "2026-07-01T14:31:58.000Z",
                id: "entry-1",
                income: false,
                note: "Whole Foods",
            },
        },
        id: "evt_entry-1",
        type: "entry.filed",
    };
    expect(hook(body)).toEqual([
        {
            account: "Checking",
            amount: 24.5,
            category: "Groceries",
            currency: "USD",
            date: "2026-07-01T14:31:58.000Z",
            id: "entry-1",
            income: false,
            note: "Whole Foods",
        },
    ]);
});

test("empty Zap fields are dropped but zero amounts are kept", () => {
    const args = {
        amount: 0,
        date: "",
        note: null,
        tags: ["", "food"],
        toAmount: undefined,
        categoryId: "c1",
        empty: [""],
    };
    expect(withoutBlanks(args)).toEqual({ amount: 0, categoryId: "c1", tags: ["food"] });
});
