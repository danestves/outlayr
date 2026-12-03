import { describe, expect, it, vi } from "vite-plus/test";

// The readiness probes pull in the Stripe and Expo native SDKs, which no Node test can load.
vi.mock("./plaid-link", () => ({ PLAID_READY: true }));
vi.mock("./stripe-link", () => ({ STRIPE_READY: true }));

import { repairProviders } from "./banking-providers";

describe("repairProviders", () => {
    it("searches every provider when there is nothing to repair", () => {
        expect(repairProviders(null, ["stripe", "plaid"])).toStrictEqual(["stripe", "plaid"]);
    });

    it("searches only the provider the repaired account uses", () => {
        expect(repairProviders("plaid", ["stripe", "plaid"])).toStrictEqual(["plaid"]);
    });

    it("searches nothing when the binary cannot open the repaired provider", () => {
        expect(repairProviders("plaid", ["stripe"])).toStrictEqual([]);
    });
});
