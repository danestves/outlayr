import * as Effect from "effect/Effect";
import { describe, expect, it } from "vite-plus/test";

import { canonicalUsd } from "./canonical-usd";
import type { RateLookup } from "./rates";

const DATE = new Date("2026-07-15T12:00:00Z");

describe(canonicalUsd, () => {
    it("treats a pegged stablecoin as already canonical and never asks for a rate", async () => {
        let calls = 0;
        const lookup: RateLookup = () => {
            calls += 1;
            return Effect.succeed(null);
        };
        const result = await Effect.runPromise(
            canonicalUsd(lookup, { amount: 25.5, currency: "USDT", date: DATE, displayCurrency: "USDT" })
        );

        expect(result).toStrictEqual({ amountUsd: 25.5, exchangeRate: 1, exchangeRateType: null });
        expect(calls).toBe(0);
    });
});
