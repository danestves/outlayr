// Exact decimal arithmetic for the rates, rounding and totals oracles. It shares no code with production:
// a number is read from its shortest round-trip string, as `scaled-int.ts` documents, and divided in plain bigints.

const DECIMAL_STRING = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/;
const MICRO = 6;
const DAY_MS = 86_400_000;

/** `units * 10^-scale`; the scale is negative for a number with trailing zeros before the point. */
export interface Decimal {
    scale: number;
    units: bigint;
}

export function decimalOf(value: number): Decimal {
    const match = DECIMAL_STRING.exec(String(value));
    if (!match) {
        throw new Error(`not a finite decimal: ${value}`);
    }
    const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
    return { scale: fraction.length - Number(exponent), units: BigInt(`${sign}${whole}${fraction}`) };
}

const pow10 = (exponent: number): bigint => 10n ** BigInt(exponent);

// Quotient of two integers with a positive divisor, to the nearest integer, ties to the even one.
export function divideHalfEven(numerator: bigint, divisor: bigint): bigint {
    const magnitude = numerator < 0n ? -numerator : numerator;
    const quotient = magnitude / divisor;
    const twiceRemainder = 2n * (magnitude - quotient * divisor);
    const up = twiceRemainder > divisor || (twiceRemainder === divisor && quotient % 2n === 1n);
    const rounded = up ? quotient + 1n : quotient;
    return numerator < 0n ? -rounded : rounded;
}

/** `units * 10^-scale` rounded to `decimals` places, as an integer count of 10^-decimals. */
export function roundTo(units: bigint, scale: number, decimals: number): bigint {
    const shift = decimals - scale;
    return shift >= 0 ? units * pow10(shift) : divideHalfEven(units, pow10(-shift));
}

/** The product of two numbers, rounded to `decimals` places. */
export function productTo(left: number, right: number, decimals: number): bigint {
    const a = decimalOf(left);
    const b = decimalOf(right);
    return roundTo(a.units * b.units, a.scale + b.scale, decimals);
}

/** `amount / rate` as an integer fraction of 10^-decimals units. The rate must be positive. */
export function quotientFraction(amount: number, rate: number, decimals: number): readonly [bigint, bigint] {
    const a = decimalOf(amount);
    const r = decimalOf(rate);
    const shift = decimals + r.scale - a.scale;
    return shift >= 0 ? [a.units * pow10(shift), r.units] : [a.units, r.units * pow10(-shift)];
}

export function quotientTo(amount: number, rate: number, decimals: number): bigint {
    const [numerator, divisor] = quotientFraction(amount, rate, decimals);
    return divideHalfEven(numerator, divisor);
}

/** Whether the fraction lies exactly halfway between two integers. */
export function isHalfway([numerator, divisor]: readonly [bigint, bigint]): boolean {
    const magnitude = numerator < 0n ? -numerator : numerator;
    return 2n * (magnitude % divisor) === divisor;
}

export function microQuotient(amount: number, rate: number): bigint {
    return quotientTo(amount, rate, MICRO);
}

/** The double nearest to `count * 10^-decimals`; Infinity past the finite range. */
export function numberOf(count: bigint, decimals: number): number {
    const negative = count < 0n;
    const digits = String(negative ? -count : count).padStart(decimals + 1, "0");
    const split = digits.length - decimals;
    const text = decimals === 0 ? digits : `${digits.slice(0, split)}.${digits.slice(split)}`;
    return Number(negative && count !== 0n ? `-${text}` : text);
}

export function isPositiveFinite(value: number): boolean {
    return Number.isFinite(value) && value > 0;
}

/** The UTC `YYYY-MM-DD` of an epoch, by civil-calendar arithmetic on whole days. */
export function utcDay(epochMs: number): string {
    const days = Math.floor(epochMs / DAY_MS) + 719_468;
    const era = Math.floor(days / 146_097);
    const dayOfEra = days - era * 146_097;
    const yearOfEra = Math.floor(
        (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36_524) - Math.floor(dayOfEra / 146_096)) / 365
    );
    const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
    const shifted = Math.floor((5 * dayOfYear + 2) / 153);
    const day = dayOfYear - Math.floor((153 * shifted + 2) / 5) + 1;
    const month = shifted < 10 ? shifted + 3 : shifted - 9;
    const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
