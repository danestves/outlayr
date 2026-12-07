import { describe, expect, it } from "vite-plus/test";

import {
    applyNumpadKey,
    decimalPadEntry,
    decimalPadSeed,
    numberToNumpad,
    numpadMode,
    numpadToNumber,
    wholeUnitsToNumpad,
} from "./numpad";
import type { NumpadKey, NumpadMode } from "./numpad";

function type(keys: string, minorUnits = 2, from = "", mode: NumpadMode = "explicitSeparator"): string {
    return [...keys].reduce((acc, key) => applyNumpadKey(acc, key as NumpadKey, minorUnits, mode), from);
}

function preDotted(keys: string, minorUnits = 2, from = ""): string {
    return type(keys, minorUnits, from, "preDotted");
}

describe("applyNumpadKey digits", () => {
    it("replaces a lone zero instead of prefixing it", () => {
        expect(type("05")).toBe("5");
    });

    it("caps the integer part at thirteen digits", () => {
        expect(type("12345678901234")).toBe("1234567890123");
    });
});

describe("applyNumpadKey separator", () => {
    it("admits one separator and refuses a second", () => {
        expect(type("1.5.5")).toBe("1.55");
    });

    it("refuses the separator entirely on a zero-minor-unit currency", () => {
        expect(type("1.5", 0)).toBe("15");
    });

    it("caps the fraction at the currency's minor units", () => {
        expect(type("1.239", 2)).toBe("1.23");
    });
});

describe("applyNumpadKey backspace", () => {
    it("peels one character at a time", () => {
        expect(applyNumpadKey("1.23", "back", 2, "explicitSeparator")).toBe("1.2");
    });
});

describe("applyNumpadKey pre-dotted", () => {
    it("shifts each digit through the minor units", () => {
        expect(preDotted("1")).toBe("0.01");
        expect(preDotted("123")).toBe("1.23");
    });

    it("walks back down the same ladder on backspace", () => {
        const back = (from: string) => applyNumpadKey(from, "back", 2, "preDotted");
        const three = back("12.34");
        expect(three).toBe("1.23");
        const two = back(three);
        expect(two).toBe("0.12");
        const one = back(two);
        expect(one).toBe("0.01");
        expect(back(one)).toBe("");
        expect(back("")).toBe("");
    });

    it("shifts into three minor units just as readily as two", () => {
        expect(preDotted("1234", 3)).toBe("1.234");
        expect(applyNumpadKey("1.234", "back", 3, "preDotted")).toBe("0.123");
    });

    it("leaves a zero-minor-unit currency on whole numbers", () => {
        expect(preDotted("1234", 0)).toBe("1234");
        expect(applyNumpadKey("123", "back", 0, "preDotted")).toBe("12");
    });

    it("never lets a leading zero become part of the amount", () => {
        expect(preDotted("000")).toBe("");
        expect(preDotted("0005")).toBe("0.05");
    });

    it("shifts an entry seeded from an existing amount out of its cents", () => {
        expect(applyNumpadKey("12", "5", 2, "preDotted")).toBe("120.05");
    });
});

describe("numpadToNumber", () => {
    it("treats an unset or bare-separator entry as zero", () => {
        expect(numpadToNumber("")).toBe(0);
        expect(numpadToNumber(".")).toBe(0);
    });
});

describe("numberToNumpad", () => {
    it("rounds to the currency's minor units", () => {
        expect(numberToNumpad(12.567, 2)).toBe("12.57");
        expect(numberToNumpad(12.5, 0)).toBe("13");
    });

    it("round-trips through numpadToNumber", () => {
        for (const [amount, minorUnits] of [
            [12.34, 2],
            [7, 2],
            [0.05, 2],
            [1234, 0],
            [9.999, 3],
        ] as const) {
            expect(numpadToNumber(numberToNumpad(amount, minorUnits))).toBe(Number(amount.toFixed(minorUnits)));
        }
    });
});

describe("wholeUnitsToNumpad", () => {
    it("seeds an entry the separator keypad still accepts digits on", () => {
        const mode = numpadMode(2);
        expect(applyNumpadKey(numberToNumpad(22.37, 2), "5", 2, mode)).toBe("22.37");
        expect(applyNumpadKey(wholeUnitsToNumpad(22.37), "5", 2, mode)).toBe("225");
    });
});

describe("decimalPadEntry", () => {
    it("reads a comma from a regional keyboard as the separator", () => {
        expect(numpadToNumber(decimalPadEntry("12,5", 2, "explicitSeparator"))).toBe(12.5);
    });

    it("drops the fraction for a currency without minor units", () => {
        expect(decimalPadEntry("1500,75", 0, "explicitSeparator")).toBe("1500");
    });

    it("strips pasted grouping and symbols and leading zeros", () => {
        expect(decimalPadEntry("$007", 2, "explicitSeparator")).toBe("7");
    });
});

describe("decimalPadEntry pre-dotted", () => {
    it("reads the field's own text, whichever separator the language shows", () => {
        expect(decimalPadEntry("12,345", 2, "preDotted")).toBe("123.45");
    });

    it("moves the point back on backspace, so 250.00 becomes 25.00", () => {
        const seed = decimalPadSeed(250, 2, "preDotted");
        expect(decimalPadEntry(seed.slice(0, -1), 2, "preDotted")).toBe("25.00");
    });
});

describe("decimalPadSeed", () => {
    it("keeps the zero minor units in pre-dotted mode only", () => {
        expect(decimalPadSeed(250, 2, "preDotted")).toBe("250.00");
        expect(decimalPadSeed(250, 2, "explicitSeparator")).toBe("250");
    });
});
