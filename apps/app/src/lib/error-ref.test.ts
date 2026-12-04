import { describe, expect, it } from "vite-plus/test";

import { errorRef } from "./error-ref";

describe("errorRef", () => {
    it("keeps the same ref when only the stack differs", () => {
        const server = new Error("Query failed");
        const client = new Error("Query failed");
        server.stack = "Error: Query failed\n    at server.ts:1:1";
        client.stack = "Error: Query failed\n    at client.ts:2:2";

        expect(errorRef(client)).toBe(errorRef(server));
    });
});
