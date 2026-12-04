import { CURRENCY_DECIMALS, CURRENCY_META, PICKABLE_CURRENCY_CODES } from "./catalog.generated";
import type { PickableCode } from "./catalog.generated";

// A labeled subset of the generated catalog, not an exclusion: metals canonicalize through USD like any fiat code.
export const METAL_CURRENCY_CODES = ["XAU", "XAG", "XPT", "XPD"] as const;

export const USD_PEGGED_CODES = ["USDC", "USDT"] as const;
export type UsdPeggedCode = (typeof USD_PEGGED_CODES)[number];

export const DEFAULT_MONEY_DECIMALS = 2;

const PICKABLE_CURRENCY_SET: ReadonlySet<string> = new Set(PICKABLE_CURRENCY_CODES);
const USD_PEGGED_SET: ReadonlySet<string> = new Set(USD_PEGGED_CODES);

export function isPickableCurrency(code: string): code is PickableCode {
    return PICKABLE_CURRENCY_SET.has(code);
}

// Pegged 1:1 to USD, so an amount is already its USD value and no provider quotes it.
export function isUsdPegged(code: string | null | undefined): code is UsdPeggedCode {
    return code != null && USD_PEGGED_SET.has(code);
}

export function isUsdValued(code: string | null | undefined): boolean {
    return code === "USD" || isUsdPegged(code);
}

export function currencyDisplayFor(code: string): {
    name: string;
    symbol: string;
} {
    return isPickableCurrency(code) ? CURRENCY_META[code] : { name: code, symbol: code };
}

export function decimalsFor(code: string): 0 | 2 | 3 | 6 {
    return isPickableCurrency(code) ? CURRENCY_DECIMALS[code] : DEFAULT_MONEY_DECIMALS;
}
