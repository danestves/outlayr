import { describe, expect, it } from "vite-plus/test";

import { dashboardSearch, periodKeyOr } from "./filters";

describe("periodKeyOr", () => {
    it("falls back to the current period for a malformed or future month", () => {
        expect(periodKeyOr("2026-13", "2026-10")).toBe("2026-10");
        expect(periodKeyOr("October", "2026-10")).toBe("2026-10");
        expect(periodKeyOr("2027-01", "2026-10")).toBe("2026-10");
        expect(periodKeyOr(undefined, "2026-10")).toBe("2026-10");
    });
});

describe("dashboardSearch", () => {
    const read = (input: unknown) => dashboardSearch["~standard"].validate(input);

    it("drops a filter the address parsed into a number or a flag instead of failing the screen", async () => {
        const result = await read({ accounts: 123, category: true, period: false });

        expect(result).toStrictEqual({ value: { accounts: undefined, category: undefined, period: undefined } });
    });

    it("reads a bare year, which the address parses into a number, as a period", async () => {
        const result = await read({ period: 2025 });

        expect(result).toStrictEqual({ value: { period: "2025" } });
    });
});
