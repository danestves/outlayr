import { describe, expect, it } from "vite-plus/test";

import { alsoHeadingFor, alsoRowsFor, meterSegments, topBlockOf } from "./top-block";

describe("topBlockOf", () => {
    it("opens with the limit the person hit", () => {
        expect(topBlockOf("currencies", 0)).toBe("currencies");
        expect(topBlockOf("installment_apps", 0)).toBe("installment_apps");
        expect(topBlockOf("autolog", 30)).toBe("autolog");
    });

    it("does not claim auto-logged purchases when none were logged this month", () => {
        expect(topBlockOf("autolog", 0)).toBe("generic");
    });

    it("leads with sync where no feature opened the paywall", () => {
        expect(topBlockOf("settings", 12)).toBe("sync");
        expect(topBlockOf("unknown", 12)).toBe("sync");
    });

    it("shows the shared account cap when a person was the one blocked", () => {
        expect(topBlockOf("people", 0)).toBe("accounts");
    });

    it("keeps a gated feature off the sync lead", () => {
        expect(topBlockOf("webhooks", 0)).toBe("generic");
    });
});

describe("alsoRowsFor", () => {
    it("skips the row the top block already covers and keeps three", () => {
        expect(alsoRowsFor("currencies")).toStrictEqual(["autolog", "installments", "sync"]);
        expect(alsoRowsFor("autolog")).toStrictEqual(["currencies", "installments", "sync"]);
        expect(alsoRowsFor("installment_apps")).toStrictEqual(["autolog", "currencies", "sync"]);
    });

    it("shows only what the shared account top leaves out", () => {
        expect(alsoRowsFor("accounts")).toStrictEqual(["autolog", "currencies"]);
    });

    it("sells the four unlimited rows where no feature opened the paywall", () => {
        expect(alsoRowsFor("generic")).toStrictEqual(["accounts", "autolog", "currencies", "sync"]);
        expect(alsoRowsFor("sync")).toStrictEqual(["accounts", "autolog", "currencies", "sync"]);
        expect(alsoRowsFor("first_entry")).toStrictEqual(["accounts", "autolog", "currencies", "sync"]);
    });
});

describe("alsoHeadingFor", () => {
    it("promises no limits on the generic lead and all unlimited behind a feature", () => {
        expect(alsoHeadingFor("generic")).toBe("pro.also.gives");
        expect(alsoHeadingFor("sync")).toBe("pro.also.gives");
        expect(alsoHeadingFor("first_entry")).toBe("pro.also.gives");
        expect(alsoHeadingFor("accounts")).toBe("pro.also.all");
        expect(alsoHeadingFor("autolog")).toBe("pro.also.all");
    });
});

describe("meterSegments", () => {
    it("splits segments by share and always shows a waiting entry", () => {
        expect(meterSegments(30, 9)).toStrictEqual({ filled: 9, waiting: 3 });
        expect(meterSegments(300, 1)).toStrictEqual({ filled: 11, waiting: 1 });
    });

    it("fills the meter when nothing waits", () => {
        expect(meterSegments(30, 0)).toStrictEqual({ filled: 12, waiting: 0 });
    });
});
