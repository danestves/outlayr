import * as Effect from "effect/Effect";

import type { MarketRateType, RateLookup } from "./rates";

export interface RateTableRow {
    date: string;
    quote: string;
    rate: number;
    rateType: MarketRateType;
}

// Mirrors the backend `resolveRateOnDate`: the newest row on or before the date wins, else null.
export function makeRateLookup(rows: readonly RateTableRow[]): RateLookup {
    return (quote, rateType, date) => {
        const [match] = rows
            .filter((r) => r.quote === quote && r.rateType === rateType && r.date <= date)
            .sort((a, b) => b.date.localeCompare(a.date));
        return Effect.succeed(match ? { date: match.date, rate: match.rate } : null);
    };
}
