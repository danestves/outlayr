import { dinero, toDecimal, USD } from "dinero.js/bigint";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { UsdPeggedCode } from "./currency";
import { MoneyValidationError } from "./errors";
import { DECIMAL_RADIX, divideHalfEven, toScaledInt, USD_SCALE } from "./scaled-int";
import type { ScaledInt } from "./scaled-int";

/** `binance` is VES-per-USDT and `binance_usdc` VES-per-USDC market data only, never entry types. */
export const MarketRateType = Schema.Literals(["official", "eur_reference", "binance", "binance_usdc"]);
export type MarketRateType = typeof MarketRateType.Type;
/** The market types a transfer can quote; the pegged P2P types are not user-pickable rates. */
export const MARKET_RATE_TYPES = ["official", "eur_reference", "binance"] as const satisfies readonly MarketRateType[];

export const P2P_RATE_TYPES = {
    USDC: "binance_usdc",
    USDT: "binance",
} as const satisfies Record<UsdPeggedCode, MarketRateType>;
export const P2P_QUOTE = "VES";

// Not `MarketRateType`: the binance types price stablecoins, not the ledger currency, and `custom` is a user rate.
export const EntryRateType = Schema.Literals(["official", "eur_reference", "custom"]);
export type EntryRateType = typeof EntryRateType.Type;
export const ENTRY_RATE_TYPES = EntryRateType.literals;

export interface RateRow {
    date: string;
    rate: number;
}

/** Must return the newest row on or before `date`, else `null`. */
export type RateLookup<E = never> = (
    quote: string,
    rateType: MarketRateType,
    date: string
) => Effect.Effect<RateRow | null, E>;

export const resolveEntryRate = Effect.fn("Rates.resolveEntryRate")(function* resolveEntryRate<E>(
    lookup: RateLookup<E>,
    currency: string,
    rateType: EntryRateType,
    customRate: number | undefined,
    date: string
) {
    if (rateType === "custom") {
        if (customRate === undefined) {
            return yield* new MoneyValidationError({
                message: 'customRate is required when exchangeRateType is "custom"',
            });
        }
        if (!Number.isFinite(customRate) || customRate <= 0) {
            return yield* new MoneyValidationError({ message: "customRate must be a positive number" });
        }
        return customRate;
    }
    if (customRate !== undefined) {
        return yield* new MoneyValidationError({
            message: 'customRate is only allowed when exchangeRateType is "custom"',
        });
    }
    if (rateType === "eur_reference" && currency !== "VES") {
        return yield* new MoneyValidationError({
            message: "eur_reference rates are only available for VES amounts",
        });
    }
    const row = yield* lookup(currency, rateType, date);
    if (!row) {
        return yield* new MoneyValidationError({
            message: `No ${rateType} rate available for ${currency} on ${date}`,
        });
    }
    if (!isPositiveRate(row.rate)) {
        return yield* new MoneyValidationError({ message: positiveRateMessage(row.rate, currency, rateType, date) });
    }
    return row.rate;
});

function isPositiveRate(rate: number): boolean {
    return Number.isFinite(rate) && rate > 0;
}

function positiveRateMessage(rate: number, currency: string, rateType: string, date: string): string {
    return `Resolved ${rateType} rate for ${currency} on ${date} must be a positive number, got: ${rate}`;
}

function requirePositiveRate(rate: number, currency: string, rateType: string, date: string): number {
    if (!isPositiveRate(rate)) {
        throw new MoneyValidationError({ message: positiveRateMessage(rate, currency, rateType, date) });
    }
    return rate;
}

export interface ComputeAmountUSDInput {
    baseAmount: number;
    date: string;
    exchangeRate: number;
    exchangeRateType: EntryRateType;
}

function divideToUsd(numerator: ScaledInt, denominator: ScaledInt): number {
    if (denominator.amount === 0n) {
        return Number.POSITIVE_INFINITY;
    }
    const scaledNumerator = numerator.amount * DECIMAL_RADIX ** (denominator.scale + USD_SCALE);
    const scaledDenominator = denominator.amount * DECIMAL_RADIX ** numerator.scale;
    const micro = divideHalfEven(scaledNumerator, scaledDenominator);
    const money = dinero({ amount: micro, currency: USD, scale: USD_SCALE });
    return Number(toDecimal(money));
}

// Unrounded, at micro-dollar precision. A finite pair can still overflow the division, which is rejected, not stored.
export function computeAmountUSD(input: ComputeAmountUSDInput): number {
    const amountUSD = divideToUsd(
        toScaledInt(input.baseAmount),
        toScaledInt(requirePositiveRate(input.exchangeRate, "the entry", input.exchangeRateType, input.date))
    );
    if (!Number.isFinite(amountUSD)) {
        throw new MoneyValidationError({
            message: `Computed USD amount is not finite (baseAmount ${input.baseAmount} at rate ${input.exchangeRate})`,
        });
    }
    return amountUSD;
}

export interface CanonicalRateFields {
    amountUsd?: number | null;
    exchangeRate?: number | null;
    exchangeRateType?: string | null;
}

export function isTransactionRateNeeded(fields: CanonicalRateFields): boolean {
    return fields.amountUsd === null && fields.exchangeRate === null && fields.exchangeRateType === "custom";
}
