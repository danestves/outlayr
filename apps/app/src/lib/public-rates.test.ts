import { ANCHOR_PAIR_CATALOG, PAIRS_PER_PAGE } from "@outlayr/backend/confect/exchangeRates";
import { P2P_RATE_TYPES } from "@outlayr/money/rates";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "./ledger-books";
import { keepRateRow, quotedCurrencies, rateCursors } from "./public-rates";

type RateBooks = Pick<LedgerBooks, "accounts" | "appMeta">;

const booksWith = (currency: string, accounts: readonly string[], favourites?: string): RateBooks =>
    ({
        accounts: accounts.map((code, index) => ({ currency: code, deletedAt: null, localId: `a${index}` })),
        appMeta: [
            { key: "currency", value: currency },
            ...(favourites === undefined ? [] : [{ key: "favouriteCurrencies", value: favourites }]),
        ],
    }) as unknown as RateBooks;

describe("quoted currencies", () => {
    it("names each non-USD account currency once", () => {
        expect(quotedCurrencies(booksWith("USD", ["USD", "EUR", "EUR"]))).toStrictEqual(["EUR"]);
    });

    it("leaves out USD but keeps the display currency", () => {
        expect(quotedCurrencies(booksWith("EUR", ["USD", "VES"]))).toStrictEqual(["EUR", "VES"]);
    });

    it("includes favourites and the profile's own display currency", () => {
        expect(quotedCurrencies(booksWith("JPY", ["USD"], "GBP,JPY"))).toStrictEqual(["JPY", "GBP"]);
    });
});

describe("rate rows and pages", () => {
    it("keeps VES P2P rows only while VES is quoted", () => {
        const p2p = { quote: "VES", rateType: P2P_RATE_TYPES.USDT };
        expect(keepRateRow(p2p, new Set(["VES", "EUR"]))).toBe(true);
        expect(keepRateRow(p2p, new Set(["EUR"]))).toBe(false);
        expect(keepRateRow({ quote: "EUR", rateType: "official" }, new Set(["EUR"]))).toBe(true);
        expect(keepRateRow({ quote: "EUR", rateType: "eur_reference" }, new Set(["EUR"]))).toBe(false);
    });

    it("asks for the VES P2P page when VES is quoted", () => {
        const index = ANCHOR_PAIR_CATALOG.findIndex(
            (pair) => pair.quote === "VES" && pair.rateType === P2P_RATE_TYPES.USDT
        );
        expect(rateCursors(["VES"])).toContain(Math.floor(index / PAIRS_PER_PAGE) * PAIRS_PER_PAGE);
    });
});
