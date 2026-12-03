import { describe, expect, it } from "vite-plus/test";

import { readCurrencyAmount, readPastedAmount } from "./currency-amount";

const ENGLISH = "en-US";
const SPANISH = "es-419";
const GERMAN = "de-DE";

/** Feeds a figure in one keystroke at a time, the way the input does: a refused key leaves the figure as it was. */
function typeKeys(keys: string, code: string, locale: string) {
    let shown = "";
    let amount: number | null = null;
    const published: (number | null)[] = [];
    for (const key of keys) {
        const read = readCurrencyAmount(shown + key, code, locale);
        if (read === null) {
            continue;
        }
        shown = read.text;
        if (read.publish) {
            ({ amount } = read);
            published.push(read.amount);
        }
    }
    return { amount, published, shown };
}

describe("reading a currency amount", () => {
    it("reads the grouping mark as grouping from the first digit after it", () => {
        expect(typeKeys("12,345", "USD", ENGLISH).published).toStrictEqual([1, 12, 12_345]);
        expect(typeKeys("12,345", "USD", SPANISH).published).toStrictEqual([1, 12, 12_345]);
        expect(typeKeys("12.345", "USD", GERMAN).published).toStrictEqual([1, 12, 12_345]);
        expect(typeKeys("1,234.56", "USD", ENGLISH).published).toStrictEqual([1, 1234, 1234.5, 1234.56]);
        expect(typeKeys("1,234.56", "USD", SPANISH).published).toStrictEqual([1, 1234, 1234.5, 1234.56]);
        expect(typeKeys("1.234,56", "USD", GERMAN).published).toStrictEqual([1, 1234, 1234.5, 1234.56]);
    });

    it("keeps a group still being typed as a draft", () => {
        expect(readCurrencyAmount("12,3", "USD", ENGLISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12,3",
        });
        expect(readCurrencyAmount("12,3", "USD", SPANISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12,3",
        });
        expect(readCurrencyAmount("12.3", "USD", GERMAN)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12.3",
        });
        expect(readCurrencyAmount("12.", "USD", ENGLISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12.",
        });
    });

    it("refuses a fraction longer than the currency holds", () => {
        expect(typeKeys("12.345", "USD", ENGLISH)).toStrictEqual({
            amount: 12.34,
            published: [1, 12, 12.3, 12.34],
            shown: "12.34",
        });
    });

    it("keeps a lone separator as a draft", () => {
        expect(readCurrencyAmount(".", "USD", ENGLISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: ".",
        });
        expect(readCurrencyAmount(",", "USD", GERMAN)).toStrictEqual({
            amount: null,
            publish: false,
            text: ",",
        });
        expect(readCurrencyAmount("", "USD", ENGLISH)).toStrictEqual({ amount: null, publish: true, text: "" });
    });

    it("keeps a zero-decimal currency whole and takes its decimal mark only as a draft", () => {
        expect(typeKeys("12.5", "JPY", ENGLISH)).toStrictEqual({
            amount: 12,
            published: [1, 12],
            shown: "12.",
        });
        expect(readCurrencyAmount("12.", "JPY", ENGLISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12.",
        });
        expect(readCurrencyAmount("12.5", "JPY", ENGLISH)).toBeNull();
        expect(readCurrencyAmount("12,5", "JPY", ENGLISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12,5",
        });
    });

    it("takes the grouping mark in a zero-decimal currency", () => {
        expect(typeKeys("1,234", "JPY", ENGLISH)).toStrictEqual({
            amount: 1234,
            published: [1, 1234],
            shown: "1,234",
        });
        expect(readCurrencyAmount("1,234", "JPY", ENGLISH)).toStrictEqual({
            amount: 1234,
            publish: true,
            text: "1,234",
        });
    });

    it("keeps a three-decimal currency on its locale's decimal mark", () => {
        expect(typeKeys("12,345", "KWD", GERMAN)).toStrictEqual({
            amount: 12.345,
            published: [1, 12, 12.3, 12.34, 12.345],
            shown: "12,345",
        });
        expect(typeKeys("12.345", "KWD", GERMAN)).toStrictEqual({
            amount: 12_345,
            published: [1, 12, 12_345],
            shown: "12.345",
        });
    });

    it("reads a labelled paste in the locale's marks", () => {
        expect(readPastedAmount("1.234,56 €", "USD", "es-ES")).toStrictEqual({
            amount: 1234.56,
            publish: true,
            text: "1.234,56",
        });
        expect(readPastedAmount("$1,234.50", "USD", ENGLISH)).toStrictEqual({
            amount: 1234.5,
            publish: true,
            text: "1,234.50",
        });
        expect(readPastedAmount("USD 12.50", "USD", ENGLISH)?.amount).toBe(12.5);
    });

    it("holds a labelled paste whose group is still open and refuses one that can never close", () => {
        expect(readPastedAmount("USD 12.", "USD", ENGLISH)).toStrictEqual({
            amount: null,
            publish: false,
            text: "12.",
        });
        expect(readPastedAmount("USD 1,23,456", "USD", ENGLISH)).toBeNull();
    });
});
