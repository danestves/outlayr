import { describe, expect, it } from "vite-plus/test";

import { readTyped } from "./typed-amount";

const ENGLISH = "en-US";
const SPANISH = "es-VE";

/** Feeds a figure in one keystroke at a time, the way the input does: a held-back key leaves the figure as it was. */
function typeKeys(keys: string, decimals: number, locale: string) {
    let shown = "";
    let amount: number | null = null;
    for (const key of keys) {
        const read = readTyped(shown + key, decimals, locale, shown);
        if (read !== null) {
            shown += key;
            ({ amount } = read);
        }
    }
    return { amount, shown };
}

describe("a typed amount", () => {
    it("reads a keypad period as the decimal in es-VE", () => {
        expect(typeKeys("10.5", 2, SPANISH)).toStrictEqual({ amount: 10.5, shown: "10.5" });
        expect(typeKeys("1,5", 2, SPANISH).amount).toBe(1.5);
    });

    it("holds back a second decimal mark instead of reading the figure as whole", () => {
        expect(typeKeys("12.3.", 2, ENGLISH)).toStrictEqual({ amount: 12.3, shown: "12.3" });
        expect(typeKeys("12,3,", 2, SPANISH)).toStrictEqual({ amount: 12.3, shown: "12,3" });
        expect(typeKeys("12.345.678", 3, ENGLISH)).toStrictEqual({ amount: 12.345, shown: "12.345" });
    });

    it("lets the other mark complete a thousands group while typing", () => {
        expect(typeKeys("1.250,50", 2, SPANISH)).toStrictEqual({ amount: 1250.5, shown: "1.250,50" });
    });

    it("holds back a third decimal in a two-decimal currency", () => {
        expect(typeKeys("1.234", 2, ENGLISH)).toStrictEqual({ amount: 1.23, shown: "1.23" });
        expect(typeKeys("1.234", 3, ENGLISH).amount).toBe(1.234);
    });

    it("has no decimal in a whole-unit currency", () => {
        expect(typeKeys("1,5", 0, ENGLISH).shown).toBe("15");
    });
});

describe("a pasted amount", () => {
    it("reads three digits after the other mark as thousands", () => {
        expect(readTyped("1.250", 2, SPANISH)?.amount).toBe(1250);
        expect(readTyped("1,234", 6, ENGLISH)?.amount).toBe(1234);
    });

    it("keeps grouped figures whole", () => {
        expect(readTyped("1,234.56", 2, ENGLISH)?.amount).toBe(1234.56);
        expect(readTyped("1.234,56", 2, SPANISH)?.amount).toBe(1234.56);
        expect(readTyped("1'250.50", 2, ENGLISH)?.amount).toBe(1250.5);
    });

    it("refuses a figure with a broken group", () => {
        expect(readTyped("1,23,4", 2, ENGLISH)).toBeNull();
    });
});
