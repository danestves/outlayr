import { describe, expect, it } from "vite-plus/test";

import { NO_PLANS } from "@/domain/pro-plans";
import type { Plan, Plans } from "@/domain/pro-plans";

import { entryModeOf, paywallModeOf, saleStateOf, tiersOf } from "./sale-state";

// SAFETY: these tests only count plans per tier.
const PLAN = {} as Plan;
const ALL: Plans = { banking: [PLAN], pro: [PLAN], pro_banking: [PLAN] };
const FREE = { banking: false, held: null, isPro: false, plans: ALL, sameStore: true };

describe("paywallModeOf", () => {
    it("sells a lifetime owner without bank sync the add-on, not another Pro", () => {
        const held = { period: "lifetime", tier: "pro" } as const;

        expect(paywallModeOf({ ...FREE, held, isPro: true })).toBe("addon");
        expect(paywallModeOf({ ...FREE, held, isPro: true, plans: { ...ALL, banking: [] } })).toBe("pro");
    });

    it("moves a Pro subscriber to Pro + Banking only where it is sold", () => {
        const held = { period: "annual", tier: "pro" } as const;

        expect(paywallModeOf({ ...FREE, held, isPro: true })).toBe("upgrade");
        expect(paywallModeOf({ ...FREE, held, isPro: true, plans: { ...ALL, pro_banking: [] } })).toBe("pro");
    });

    it("never offers a switch the subscription's own store cannot make", () => {
        const held = { period: "annual", tier: "pro" } as const;

        expect(paywallModeOf({ ...FREE, held, isPro: true, sameStore: false })).toBe("pro");
        expect(paywallModeOf({ ...FREE, held: { ...held, period: "lifetime" }, isPro: true, sameStore: false })).toBe(
            "addon"
        );
    });

    it("keeps a Pro subscriber on the loading upgrade, not You have Pro, while plans load", () => {
        const mode = paywallModeOf({ ...FREE, held: { period: "annual", tier: "pro" }, isPro: true, plans: null });

        expect(mode).toBe("upgrade");
        expect(saleStateOf({ failed: false, mode, noCloud: false, plans: null })).toBe("loading");
    });

    it("sells nothing to someone who already has bank sync or a plan outside the catalog", () => {
        const held = { period: "lifetime", tier: "pro" } as const;

        expect(paywallModeOf({ ...FREE, banking: true, held, isPro: true })).toBe("pro");
        expect(paywallModeOf({ ...FREE, isPro: true })).toBe("pro");
    });
});

describe("entryModeOf", () => {
    it("lands a Pro owner on their plan, not on a sale", () => {
        expect(entryModeOf("upgrade", true, false)).toBe("pro");
        expect(entryModeOf("addon", true, false)).toBe("pro");
    });

    it("shows the offer once it is open, or when a bank feature opened it", () => {
        expect(entryModeOf("upgrade", true, true)).toBe("upgrade");
        expect(entryModeOf("addon", true, true)).toBe("addon");
    });

    it("never changes what a non-Pro visitor sees", () => {
        expect(entryModeOf("buy", false, false)).toBe("buy");
        expect(entryModeOf("buy", false, true)).toBe("buy");
    });
});

describe("tiersOf", () => {
    it("hides Pro + Banking where the store does not sell it", () => {
        expect(tiersOf("buy", { ...NO_PLANS, pro: [PLAN] })).toStrictEqual(["pro"]);
        expect(tiersOf("buy", ALL)).toStrictEqual(["pro", "pro_banking"]);
    });
});

describe("saleStateOf", () => {
    it("counts only what an upgrade can buy", () => {
        const plans = { ...NO_PLANS, pro: [PLAN] };

        expect(saleStateOf({ failed: false, mode: "upgrade", noCloud: false, plans })).toBe("no_plans");
        expect(saleStateOf({ failed: false, mode: "buy", noCloud: false, plans })).toBe("ready");
    });

    it("names the blocker the screen shows first", () => {
        expect(saleStateOf({ failed: true, mode: "pro", noCloud: true, plans: null })).toBe("pro");
        expect(saleStateOf({ failed: true, mode: "buy", noCloud: true, plans: null })).toBe("no_cloud");
        expect(saleStateOf({ failed: true, mode: "buy", noCloud: false, plans: null })).toBe("plans_failed");
        expect(saleStateOf({ failed: false, mode: "buy", noCloud: false, plans: null })).toBe("loading");
    });
});
