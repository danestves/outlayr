import { describe, expect, it } from "vite-plus/test";

import { errorRef, failureOf, shieldError } from "./error-ref";

describe("errorRef", () => {
    it("keeps the same ref when only the stack differs", () => {
        const server = new Error("Query failed");
        const client = new Error("Query failed");
        server.stack = "Error: Query failed\n    at server.ts:1:1";
        client.stack = "Error: Query failed\n    at client.ts:2:2";

        expect(errorRef(client)).toBe(errorRef(server));
    });

    it("sends only the ref when a server error is shielded, and the client shows the same ref", () => {
        const raw = new TypeError("secret detail");
        const hydrated = new Error(shieldError(raw).message);

        expect(hydrated.message).not.toContain("secret");
        expect(errorRef(hydrated)).toBe(errorRef(raw));
    });

    it("keeps a shielded timeout a timeout", () => {
        const raw = new Error("Request timed out after 10s");
        const hydrated = new Error(shieldError(raw).message);

        expect(failureOf(hydrated)).toBe("timeout");
        expect(errorRef(hydrated)).toBe(errorRef(raw));
    });
});
