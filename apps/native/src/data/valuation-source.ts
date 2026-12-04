import { isUsdValued } from "@outlayr/money/currency";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import { buildRateTable } from "@outlayr/money/valuation";
import type { RateTable } from "@outlayr/money/valuation";
import { and, eq, inArray } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { Meta } from "@/data/app-meta-core";
import type { SpendDb } from "@/data/budget-spent";
import { exchangeRates } from "@/db/schema";
import { DEFAULT_CURRENCY } from "@/domain/money";

export interface Valuation {
    displayCurrency: string;
    rates: RateTable;
}

/** The rate type plain entries are frozen at, so a conversion back out must use it too. */
const RATE_TYPE = "official";

// The P2P types price a pegged coin in VES only; they read through `RateTable.p2p`, never `get`.
const P2P_RATE_TYPE_VALUES = Object.values(P2P_RATE_TYPES);

export class ValuationSourceError extends Schema.TaggedError<ValuationSourceError>()("ValuationSourceError", {
    cause: Schema.Defect(),
    operation: Schema.Literal("rates"),
}) {
    override get message(): string {
        return `Loading the valuation ${this.operation} failed`;
    }
}

export const NO_VALUATION: Valuation = {
    displayCurrency: DEFAULT_CURRENCY,
    rates: buildRateTable([]),
};

/**
 * Scoped to the quotes asked for: the replica holds thousands of rows across every pair. `also` adds currencies
 * a figure is restated out of, such as an account's own.
 */
export const loadValuationIn = Effect.fn("ValuationSource.loadValuationIn")(function* loadValuationIn(
    db: SpendDb,
    code: string,
    also: readonly string[] = []
) {
    // A USD value needs no table: a canonical amount is already in it.
    const quotes = [code, ...also].filter((quote) => !isUsdValued(quote));
    if (quotes.length === 0) {
        return { displayCurrency: code, rates: buildRateTable([]) } satisfies Valuation;
    }

    const rows = yield* Effect.tryPromise({
        catch: (cause) => new ValuationSourceError({ cause, operation: "rates" }),
        try: () =>
            db
                .select({
                    date: exchangeRates.date,
                    quote: exchangeRates.quote,
                    rate: exchangeRates.rate,
                })
                .from(exchangeRates)
                .where(
                    and(
                        inArray(exchangeRates.quote, quotes),
                        // Official alone: a quote's other types price a different thing (see `p2pRows`).
                        eq(exchangeRates.rateType, RATE_TYPE)
                    )
                ),
    });

    const p2pRows = quotes.includes(P2P_QUOTE)
        ? yield* Effect.tryPromise({
              catch: (cause) => new ValuationSourceError({ cause, operation: "rates" }),
              try: () =>
                  db
                      .select({
                          date: exchangeRates.date,
                          quote: exchangeRates.quote,
                          rate: exchangeRates.rate,
                          rateType: exchangeRates.rateType,
                      })
                      .from(exchangeRates)
                      .where(
                          and(
                              eq(exchangeRates.quote, P2P_QUOTE),
                              inArray(exchangeRates.rateType, [...P2P_RATE_TYPE_VALUES])
                          )
                      ),
          })
        : [];

    return { displayCurrency: code, rates: buildRateTable(rows, p2pRows) } satisfies Valuation;
});

export const loadValuation = Effect.fn("ValuationSource.loadValuation")(function* loadValuation(db: SpendDb) {
    return yield* loadValuationIn(db, yield* Meta.get(db, "currency"));
});

export { RATE_TYPE as VALUATION_RATE_TYPE };
