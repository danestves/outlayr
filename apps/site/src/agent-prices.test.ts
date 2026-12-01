import { offerPrice } from "@outlayr/money/pro-catalog";
import { expect, test } from "vite-plus/test";

import llms from "../public/llms.txt?raw";
import pricing from "../public/pricing.md?raw";

const QUOTE = /\$(\d+\.\d{2})(?: a | \| Every )(month|year)/gu;

function usd(offer: Parameters<typeof offerPrice>[1]): string {
    return offerPrice(null, offer, "store").amount.toFixed(2);
}

// These files are static, so a catalog price change would leave AI engines quoting the old one.
test.each([
    ["llms.txt", llms],
    ["pricing.md", pricing],
])("every US price quoted in %s is the catalog's for its billing period", (_, text) => {
    const allowed = {
        month: [usd("pro_monthly"), usd("pro_banking_monthly")],
        year: [usd("pro_annual"), usd("pro_banking_annual")],
    } as const;
    const quotes = [...text.matchAll(QUOTE)].map(([, price, period]) => ({ period, price }));
    for (const price of [...allowed.month, ...allowed.year]) {
        expect(quotes.map((quote) => quote.price)).toContain(price);
    }
    for (const { period, price } of quotes) {
        expect(allowed[period === "year" ? "year" : "month"]).toContain(price);
    }
});
