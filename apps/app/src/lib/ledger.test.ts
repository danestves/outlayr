import { zoneOffsets } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { clockTime, money, moneyGroups, missingWallTime, wallTimeExists } from "./ledger";

describe("clockTime", () => {
    it("reads the 12-hour clock by default and the 24-hour one when the phone does", () => {
        expect(clockTime("14:05")).toBe("2:05 PM");
        expect(clockTime("14:05", true)).toBe("14:05");
    });

    it("keeps midnight at 00 on the 24-hour clock", () => {
        expect(clockTime("00:30", true)).toBe("00:30");
        expect(clockTime("00:30")).toBe("12:30 AM");
    });
});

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

    it("lets a field without a day or a minute stay quiet", () => {
        const offsetAt = zoneOffsets("America/New_York");
        expect(offsetAt).not.toBeNull();
        if (offsetAt === null) {
            return;
        }
        expect(missingWallTime("", 150, offsetAt)).toBe(false);
        expect(missingWallTime("2026-03-08", null, offsetAt)).toBe(false);
    });
});

describe("number locale", () => {
    it("groups and decimalises the figure as the reader's locale does", () => {
        expect(money(12_345.5, "USD", "auto", true, "es-ES")).toBe("12.345,50\u00A0US$");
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
