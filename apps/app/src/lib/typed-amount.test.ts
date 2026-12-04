import { describe, expect, it } from "vite-plus/test";

import { readTyped } from "./typed-amount";

const ENGLISH = "en-US";
const SPANISH = "es-419";
const GERMAN = "de-DE";

/** Feeds a figure in one keystroke at a time, the way the input does: a held-back key leaves the figure as it was. */
function typeKeys(keys: string, decimals: number, locale: string) {
    let shown = "";
    let amount: number | null = null;
    const published: (number | null)[] = [];
    for (const key of keys) {
        const read = readTyped(shown + key, decimals, locale);
        if (read === null) {
            continue;
        }
        shown += key;
        if (read.publish) {
            ({ amount } = read);
            published.push(read.amount);
        }
    }
    return { amount, published, shown };
}

describe("a typed amount", () => {
    it("never publishes a grouping mark as a decimal on the way", () => {
        expect(typeKeys("12,345", 2, ENGLISH).published).toStrictEqual([1, 12, 12_345]);
        expect(typeKeys("12,345", 2, SPANISH).published).toStrictEqual([1, 12, 12_345]);
        expect(typeKeys("12.345", 2, GERMAN).published).toStrictEqual([1, 12, 12_345]);
        expect(typeKeys("1,234.56", 2, ENGLISH).published).toStrictEqual([1, 1234, 1234.5, 1234.56]);
        expect(typeKeys("1,234.56", 2, SPANISH).published).toStrictEqual([1, 1234, 1234.5, 1234.56]);
        expect(typeKeys("1.234,56", 2, GERMAN).published).toStrictEqual([1, 1234, 1234.5, 1234.56]);
    });

    it("keeps a group still being typed unpublished", () => {
        expect(readTyped("12,3", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped("1,23", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped("12,", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped("12,3", 2, SPANISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped("12.3", 2, GERMAN)).toStrictEqual({ amount: null, publish: false });
    });

    it("holds back a group that can never close", () => {
        expect(readTyped("1,2345", 2, ENGLISH)).toBeNull();
        expect(readTyped("1,,2", 2, ENGLISH)).toBeNull();
        expect(readTyped("1,23,456", 2, ENGLISH)).toBeNull();
        expect(readTyped(",", 2, ENGLISH)).toBeNull();
    });

    it("keeps the fraction length instead of turning a decimal into grouping", () => {
        expect(typeKeys("12.345", 2, ENGLISH)).toStrictEqual({
            amount: 12.34,
            published: [1, 12, 12.3, 12.34],
            shown: "12.34",
        });
        expect(typeKeys("12,345", 2, GERMAN)).toStrictEqual({
            amount: 12.34,
            published: [1, 12, 12.3, 12.34],
            shown: "12,34",
        });
        expect(typeKeys("1.234", 3, ENGLISH).amount).toBe(1.234);
    });

    it("has no decimal in a whole-unit currency", () => {
        expect(typeKeys("12.5", 0, ENGLISH)).toStrictEqual({ amount: 12, published: [1, 12], shown: "12." });
        expect(readTyped("12.", 0, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(typeKeys("1,234", 0, ENGLISH)).toStrictEqual({ amount: 1234, published: [1, 1234], shown: "1,234" });
    });

    it("publishes nothing for an incomplete draft", () => {
        expect(readTyped("12.", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped(".", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped("-", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
        expect(readTyped("", 2, ENGLISH)).toStrictEqual({ amount: null, publish: true });
    });
});

describe("a pasted amount", () => {
    it("reads three digits after the grouping mark as thousands", () => {
        expect(readTyped("1.250", 2, GERMAN)?.amount).toBe(1250);
        expect(readTyped("1,234", 6, ENGLISH)?.amount).toBe(1234);
        expect(readTyped("1,234", 0, ENGLISH)?.amount).toBe(1234);
    });

    it("keeps grouped figures whole", () => {
        expect(readTyped("1,234.56", 2, ENGLISH)?.amount).toBe(1234.56);
        expect(readTyped("1.234,56", 2, GERMAN)?.amount).toBe(1234.56);
        expect(readTyped("1'250.50", 2, ENGLISH)?.amount).toBe(1250.5);
    });

    it("refuses a figure with a broken group", () => {
        expect(readTyped("1,23,4", 2, ENGLISH)).toBeNull();
        expect(readTyped("1.23.4", 2, GERMAN)).toBeNull();
        expect(readTyped("12,34", 2, ENGLISH)).toStrictEqual({ amount: null, publish: false });
    });
});
