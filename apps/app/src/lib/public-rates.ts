import { ANCHOR_PAIR_CATALOG, PAIRS_PER_PAGE } from "@outlayr/backend/confect/exchangeRates";
import { isUsdValued } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { parseFavourites } from "@outlayr/money/favourite-currencies";
import { settingsOf } from "@outlayr/money/ledger-view";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";

import type { LedgerBooks, RateRow } from "./ledger-books";

export const rateWindowAt = () => Date.parse(utcDateString(Date.now()));

export const publicRateRow = (
    row: Pick<RateRow, "date" | "fetchedAt" | "quote" | "rate" | "rateType" | "source">
): RateRow => ({
    ...row,
    _creationTime: row.fetchedAt,
    _id: `${row.quote}:${row.rateType}:${row.date}`,
});

export function quotedCurrencies(books: Pick<LedgerBooks, "accounts" | "appMeta">): readonly string[] {
    const favourites = books.appMeta.find((row) => row.key === "favouriteCurrencies")?.value ?? null;
    return [
        ...new Set(
            [
                settingsOf(books.appMeta).currency,
                ...parseFavourites(favourites),
                ...books.accounts.filter((row) => row.deletedAt === null).map((row) => row.currency),
            ].filter((code) => !isUsdValued(code))
        ),
    ];
}

const P2P_TYPES: ReadonlySet<string> = new Set(Object.values(P2P_RATE_TYPES));

/** Official rows price their own code; VES P2P rows price the pegged coins, so they ride along when VES is wanted. */
export function keepRateRow(row: { quote: string; rateType: string }, wanted: ReadonlySet<string>): boolean {
    if (row.rateType === "official") {
        return wanted.has(row.quote);
    }
    return wanted.has(P2P_QUOTE) && row.quote === P2P_QUOTE && P2P_TYPES.has(row.rateType);
}

const pageOf = (index: number) => Math.floor(index / PAIRS_PER_PAGE) * PAIRS_PER_PAGE;

export function rateCursors(quotes: Iterable<string>): readonly number[] {
    const wanted = new Set(quotes);
    const wantsP2p = wanted.has(P2P_QUOTE);
    return [
        ...new Set(
            ANCHOR_PAIR_CATALOG.flatMap((pair, index) => {
                const official = pair.rateType === "official" && wanted.has(pair.quote);
                const p2p = wantsP2p && pair.quote === P2P_QUOTE && P2P_TYPES.has(pair.rateType);
                return official || p2p ? [pageOf(index)] : [];
            })
        ),
    ];
}
