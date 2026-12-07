import { describe, expect, it } from "vite-plus/test";

import { resolveMerchant } from "./merchant-resolver";

describe("longest-pattern-first (WCGW #3)", () => {
    it("matches apple music over the bare apple pattern when the name carries extra words", () => {
        const result = resolveMerchant("Apple Music Family Plan");
        expect(result?.domain).toBe("music.apple.com");
    });
});

describe("alias and token containment", () => {
    it("matches a curated pattern embedded inside a longer statement string", () => {
        const result = resolveMerchant("COSTCO WHOLESALE #482");
        expect(result?.categoryName).toBe("Groceries");
    });

    it("does not match an unrelated word that merely shares a prefix", () => {
        expect(resolveMerchant("Appliance")).toBeNull();
    });

    it("matches an exact-only entry only when the whole name is the store", () => {
        expect(resolveMerchant("Liverpool")?.domain).toBe("liverpool.com.mx");
        expect(resolveMerchant("Cafe Nero Liverpool")).toBeNull();
    });
});

describe("fuzzy matching", () => {
    it("accepts a single-character typo at least 5 characters long", () => {
        const result = resolveMerchant("Spotifi");
        expect(result?.categoryName).toBe("Entertainment");
        expect(result?.tags).toStrictEqual(["Music", "Streaming", "Subscription"]);
    });

    it("rejects short names below the 5-character floor even at distance 1", () => {
        expect(resolveMerchant("User")).toBeNull();
        expect(resolveMerchant("Ubr")).toBeNull();
    });

    it("rejects an ambiguous name equidistant from two different curated entries", () => {
        expect(resolveMerchant("canvaa")).toBeNull();
    });
});
