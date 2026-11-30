import { describe, expect, it } from "vite-plus/test";

import { interestRateText, readInterestRate } from "./interest-rate";

describe("readInterestRate", () => {
    it("reads a percent with either decimal mark as a fraction", () => {
        expect(readInterestRate("18")).toBe(0.18);
        expect(readInterestRate("18,5")).toBe(0.185);
        expect(readInterestRate("18.5")).toBe(0.185);
    });

    it("reads a trailing percent sign with or without a space before it", () => {
        expect(readInterestRate("18%")).toBe(0.18);
        expect(readInterestRate("18 %")).toBe(0.18);
        expect(readInterestRate(" 18,5 % ")).toBe(0.185);
    });

    it("reads an empty field as no rate", () => {
        expect(readInterestRate("")).toBeNull();
        expect(readInterestRate("   ")).toBeNull();
    });

    it("rejects a negative or impossible percent", () => {
        expect(readInterestRate("-4")).toBeUndefined();
        expect(readInterestRate("120")).toBeUndefined();
        expect(readInterestRate("%")).toBeUndefined();
    });

    it("rejects a space between digits", () => {
        expect(readInterestRate("1 8")).toBeUndefined();
        expect(readInterestRate("18 % 5")).toBeUndefined();
    });
});

describe("interestRateText", () => {
    it("writes the rate back in percent so it can be edited again", () => {
        expect(interestRateText(0.185, "en")).toBe("18.5");
        expect(interestRateText(0.18, "es")).toBe("18");
    });
});
