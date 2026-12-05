import { CATALOG_COUNTRIES, OFFERS, OfferId, offerPrice } from "@outlayr/money/pro-catalog";
import { expect, test } from "vite-plus/test";

import aboutTemplate from "../content/about.md?raw";
import pricingTemplate from "../content/pricing.md?raw";
import { llmsTxt as llms } from "./lib/llms-txt";
import { fillPrices } from "./lib/price-text";
import { PRICED_REGIONS } from "./lib/pro-prices";

const pricing = fillPrices(pricingTemplate);
const about = fillPrices(aboutTemplate);

const MARKET_QUOTE = /\b([A-Z]{3}) ([\d,]+(?:\.\d{2})?) a (month|year)\b/gu;

const PERIOD_WORD = { annual: "year", monthly: "month" } as const;

const catalogMarketPrices = new Set(
    CATALOG_COUNTRIES.flatMap((country) =>
        OfferId.literals.map((offer) => {
            const { amount, currency } = offerPrice(country, offer, "store");
            return `${currency} ${PERIOD_WORD[OFFERS[offer].period]} ${amount}`;
        })
    )
);

const PRICED_OUTSIDE_US = PRICED_REGIONS.filter((region) => region !== "US");

const QUOTE = /\$(\d+\.\d{2})(?: a | \| (?:[A-Z]{3} [\d.,]+ \| )*Every )(month|year)/gu;
const CAD_PRICE = /CAD (\d+[.,]\d{2})/gu;
const CA_DOLLAR = /CA\$|\$ ?CA\b/u;

function usd(offer: OfferId): string {
    return offerPrice(null, offer, "store").amount.toFixed(2);
}

const CAD_AMOUNTS = new Set([
    ...(["pro_monthly", "pro_annual", "pro_banking_monthly", "pro_banking_annual"] as const).map((offer) =>
        offerPrice("CA", offer, "store").amount.toFixed(2)
    ),
    "0.00",
]);

const CONTENT_FILES = {
    ...import.meta.glob<string>("./content/*.content.ts", { eager: true, import: "default", query: "?raw" }),
    ...import.meta.glob<string>("../content/**/*.mdx", { eager: true, import: "default", query: "?raw" }),
};

// A catalog price change would leave these files quoting the old one.
test.each([
    ["llms.txt", llms],
    ["pricing.md", pricing],
    ["about.md", about],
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

// A stale MXN or CAD price in a static agent file would send people to a price the store no longer charges.
test.each([
    ["llms.txt", llms],
    ["pricing.md", pricing],
])(
    "every code-written MXN or CAD price in %s is the catalog's for its billing period, so a stale one fails",
    (_, text) => {
        for (const [, currency, amount, period] of text.matchAll(MARKET_QUOTE)) {
            if (currency === undefined || amount === undefined || period === undefined) {
                continue;
            }
            const key = `${currency} ${period} ${Number(amount.replaceAll(",", ""))}`;
            expect(catalogMarketPrices.has(key), key).toBe(true);
        }
    }
);

test.each([
    ["llms.txt", llms],
    ["pricing.md", pricing],
])(
    "every priced market in %s quotes all four prices for their billing period, so a stale MXN price fails",
    (_, text) => {
        const quotes = [...text.matchAll(MARKET_QUOTE)].flatMap(([, currency, amount, period]) =>
            currency === undefined || amount === undefined || period === undefined
                ? []
                : [{ currency, period, price: Number(amount.replaceAll(",", "")) }]
        );
        for (const region of PRICED_OUTSIDE_US) {
            for (const offer of OfferId.literals) {
                const { amount, currency } = offerPrice(region, offer, "store");
                const period = PERIOD_WORD[OFFERS[offer].period];
                const missing = `${currency} ${amount} a ${period}`;
                expect(
                    quotes.some(
                        (quote) => quote.currency === currency && quote.period === period && quote.price === amount
                    ),
                    missing
                ).toBe(true);
            }
        }
    }
);

test("every Canadian price is a catalog amount and no CA$ spelling ships", () => {
    expect(Object.keys(CONTENT_FILES).length).toBeGreaterThan(0);
    const files = { "about.md": about, "llms.txt": llms, "pricing.md": pricing, ...CONTENT_FILES };
    for (const [name, text] of Object.entries(files)) {
        for (const [, amount = ""] of text.matchAll(CAD_PRICE)) {
            expect([...CAD_AMOUNTS], name).toContain(amount.replace(",", "."));
        }
        expect(text, name).not.toMatch(CA_DOLLAR);
    }
});
