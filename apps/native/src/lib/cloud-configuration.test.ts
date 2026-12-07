import { describe, expect, it } from "vite-plus/test";

import { readConvexUrl } from "./cloud-configuration";

describe("readConvexUrl", () => {
    it("strips pasted tabs and newlines", () => {
        expect(readConvexUrl("K", " https://a.convex.\tcloud\r\n", "example.convex.cloud")).toBe(
            "https://a.convex.cloud"
        );
    });

    it("rejects the placeholder host with a message that says what to replace", () => {
        expect(() => readConvexUrl("K", "https://example.convex.cloud", "example.convex.cloud")).toThrow(
            "Replace the example.convex.cloud placeholder before running the app"
        );
    });
});
