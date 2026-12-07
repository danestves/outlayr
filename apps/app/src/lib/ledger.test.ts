import { zoneOffsets } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { money, moneyGroups, missingWallTime, wallTimeExists } from "./ledger";

describe("showCents off", () => {
    it("rounds to whole units", () => {
        expect(money(1214.6, "USD", "auto", false)).toBe("$1,215");
    });

    it("keeps the cents of an amount that would round to nothing", () => {
        expect(money(0.3, "USD", "auto", false)).toBe("$0.30");
    });
});

describe("wallTimeExists", () => {
    it("refuses a wall time inside the New York spring-forward gap", () => {
        const offsetAt = zoneOffsets("America/New_York");
        expect(offsetAt).not.toBeNull();
        if (offsetAt === null) {
            return;
        }
        expect(wallTimeExists("2026-03-08T02:30", offsetAt)).toBe(false);
        expect(wallTimeExists("2026-03-08T03:30", offsetAt)).toBe(true);
        expect(wallTimeExists("2026-03-09T02:30", offsetAt)).toBe(true);
    });
});

describe("missingWallTime", () => {
    it("judges the gap from the minute it is given, not the one it replaced", () => {
        const offsetAt = zoneOffsets("America/New_York");
        expect(offsetAt).not.toBeNull();
        if (offsetAt === null) {
            return;
        }
        expect(missingWallTime("2026-03-08", 150, offsetAt)).toBe(true);
        expect(missingWallTime("2026-03-08", 210, offsetAt)).toBe(false);
    });
});

describe("moneyGroups", () => {
    it("breaks only after a group separator or the symbol's space, keeping the cents and the bolivar symbol", () => {
        expect(moneyGroups(-1_234_567.89, "VES")).toEqual(["-Bs\u00A0", "1,", "234,", "567.89"]);
        expect(money(1234.5, "VES", "auto", true, "es-VE")).toBe("Bs\u00A01.234,50");
        expect(moneyGroups(1_234_567.89, "USD", "always", true, "es-ES")).toEqual([
            "+1.",
            "234.",
            "567,89\u00A0",
            "US$",
        ]);
        expect(moneyGroups(1234.56, "USD", "auto", true, "es-ES")).toEqual(["1234,56\u00A0", "US$"]);
    });

    it("writes a code Intl rejects beside the figure instead of throwing", () => {
        expect(money(12.5, "USDT")).toBe("USDT\u00A012.50");
        expect(moneyGroups(1234.5, "USDT")).toEqual(["USDT\u00A0", "1,", "234.50"]);
    });
});
