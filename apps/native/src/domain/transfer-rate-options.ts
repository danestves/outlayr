import { isUsdPegged, isUsdValued } from "@outlayr/money/currency";
import type { UsdPeggedCode } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { ENTRY_RATE_TYPES, P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import type { EntryRateType, MarketRateType } from "@outlayr/money/rates";
import type { RateTable } from "@outlayr/money/valuation";

/** The only currency `resolveEntryRate` accepts `eur_reference` for. */
const EUR_REFERENCE_CURRENCY = "VES";

export type TransferRateChoice = EntryRateType | "binance";

function bolivarCounterpart(from: string, to: string): string | null {
    if (from === P2P_QUOTE) {
        return to;
    }
    if (to === P2P_QUOTE) {
        return from;
    }
    return null;
}

// The coin a Binance reference prices: the pegged side, or USDT when the pair is only dollars and bolívares.
export function binanceCoinOf(from: string, to: string): UsdPeggedCode | null {
    if (from === to) {
        return null;
    }
    const counterpart = bolivarCounterpart(from, to);
    if (counterpart === null || !isUsdValued(counterpart)) {
        return null;
    }
    if (isUsdPegged(from)) {
        return from;
    }
    if (isUsdPegged(to)) {
        return to;
    }
    return "USDT";
}

/** Which stored rate type the pair's "binance" choice reads. */
export function binanceRateTypeOf(from: string, to: string): MarketRateType | null {
    const coin = binanceCoinOf(from, to);
    return coin === null ? null : P2P_RATE_TYPES[coin];
}

// `binance` is never an entry type (USDT is not USD); the transfer editor offers it as a reference saved as `custom`.
export function rateTypeOptions(currency: string): EntryRateType[] {
    return ENTRY_RATE_TYPES.filter((type) => type !== "eur_reference" || currency === EUR_REFERENCE_CURRENCY);
}

export function transferRateOptions(from: string, to: string): TransferRateChoice[] {
    const binance = binanceCoinOf(from, to) !== null;
    return rateTypeOptions(to).flatMap<TransferRateChoice>((type) =>
        binance && type === "custom" ? ["binance", type] : [type]
    );
}

function perUsd(currency: string, dateKey: string, rates: RateTable): number | null {
    if (isUsdValued(currency)) {
        return 1;
    }
    const rate = rates.get(currency, dateKey);
    return rate !== null && Number.isFinite(rate) && rate > 0 ? rate : null;
}

export function marketRateFor(from: string, to: string, date: Date, rates: RateTable): number | null {
    if (from === to) {
        return 1;
    }
    const dateKey = utcDateString(date.getTime());
    const fromRate = perUsd(from, dateKey, rates);
    const toRate = perUsd(to, dateKey, rates);
    if (fromRate === null || toRate === null) {
        return null;
    }
    const rate = toRate / fromRate;
    return Number.isFinite(rate) && rate > 0 ? rate : null;
}
