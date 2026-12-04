import { describe, expect, it } from "vite-plus/test";

import { heldViewOf } from "./paywall-held";

describe("heldViewOf", () => {
    it("keeps a Pro plan with a held banking add-on off the switch and off the whole column's price", () => {
        expect(
            heldViewOf({ addOn: { state: "renews" }, period: "annual", store: "stripe", tier: "pro" })
        ).toStrictEqual({
            canSwitch: false,
            column: "pro_banking",
            period: "annual",
            priceCoversColumn: false,
        });
    });

    it("marks no column for a legacy Play Pro whose tier and period are unknown", () => {
        expect(heldViewOf({ addOn: null, period: null, store: "play_store", tier: null })).toStrictEqual({
            canSwitch: false,
            column: null,
            period: null,
            priceCoversColumn: true,
        });
    });
});
