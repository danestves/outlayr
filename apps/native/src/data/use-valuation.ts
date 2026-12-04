import { isUsdValued } from "@outlayr/money/currency";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import { buildRateTable } from "@outlayr/money/valuation";
import { and, eq, inArray } from "drizzle-orm";

import type { Database } from "@/db/client";
import { exchangeRates } from "@/db/schema";

import { useGlobalCurrency } from "./app-meta";
import { useRatesRead } from "./live-query";
import type { Valuation } from "./valuation-source";
import { VALUATION_RATE_TYPE } from "./valuation-source";

const NO_OTHERS: readonly string[] = [];
const P2P_RATE_TYPE_VALUES = Object.values(P2P_RATE_TYPES);

/** Reactive `loadValuationIn`; keep `also` stable across renders. */
export function useValuationIn(db: Database, code: string, also: readonly string[] = NO_OTHERS): Valuation {
    const quotes = [code, ...also].filter((quote) => !isUsdValued(quote));
    const quoteKey = quotes.join(",");
    const wantsP2p = quotes.includes(P2P_QUOTE);
    const rows = useRatesRead(
        () =>
            quotes.length === 0
                ? []
                : db
                      .select({
                          date: exchangeRates.date,
                          quote: exchangeRates.quote,
                          rate: exchangeRates.rate,
                      })
                      .from(exchangeRates)
                      .where(and(inArray(exchangeRates.quote, quotes), eq(exchangeRates.rateType, VALUATION_RATE_TYPE)))
                      .all(),
        [db, quoteKey]
    );
    const p2pRows = useRatesRead(
        () =>
            wantsP2p
                ? db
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
                      )
                      .all()
                : [],
        [db, wantsP2p]
    );

    return { displayCurrency: code, rates: buildRateTable(rows, p2pRows) };
}

export function useValuation(db: Database): Valuation {
    return useValuationIn(db, useGlobalCurrency(db));
}
