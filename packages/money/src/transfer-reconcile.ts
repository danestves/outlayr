import { roundMoney } from "./round";
import { divideHalfEven, toScaledInt } from "./scaled-int";

export type FeeSide = "source" | "destination";
export type TransferField = "arrived" | "rate" | "sent" | FeeSide;

/** A fee per side, each in its own account's currency and zero when that side charged nothing. */
export type TransferFees = Readonly<Record<FeeSide, number>>;

export interface TransferValues {
    arrived: number;
    fees: TransferFees;
    rate: number;
    sent: number;
}

export interface TransferLegs {
    fromAmount: number;
    toAmount: number;
}

// Enough for any real per-USD rate, few enough that `97.3 + 2.7` stops being `100.00000000000001`.
const NOISE_DECIMALS = 10;

function finitePositive(value: number): boolean {
    return Number.isFinite(value) && value > 0;
}

function moneyOf(value: Decimal, decimals: number): number | null {
    return value.units < 0n ? null : roundDecimal(value, decimals);
}

export const NO_FEES: TransferFees = { destination: 0, source: 0 };

// Exact decimal arithmetic: the solve and the gap read the rate's decimal string, so a half-unit tie is a tie in
// integers rather than in whichever double the multiplication landed on.
interface Decimal {
    scale: number;
    units: bigint;
}

const TEN = 10n;

function decimalOf(value: number): Decimal {
    const { amount, scale } = toScaledInt(value);
    return { scale: Number(scale), units: amount };
}

function rescale(value: Decimal, scale: number): bigint {
    return value.units * TEN ** BigInt(scale - value.scale);
}

function addDecimals(left: Decimal, right: Decimal): Decimal {
    const scale = Math.max(left.scale, right.scale);
    return { scale, units: rescale(left, scale) + rescale(right, scale) };
}

function subtractDecimals(left: Decimal, right: Decimal): Decimal {
    const scale = Math.max(left.scale, right.scale);
    return { scale, units: rescale(left, scale) - rescale(right, scale) };
}

function multiplyDecimals(left: Decimal, right: Decimal): Decimal {
    return { scale: left.scale + right.scale, units: left.units * right.units };
}

function fromMinor(units: bigint, scale: number): number {
    return Number(`${units}e-${scale}`);
}

function roundDecimal(value: Decimal, decimals: number): number {
    const shift = decimals - value.scale;
    return shift >= 0
        ? fromMinor(value.units * TEN ** BigInt(shift), decimals)
        : fromMinor(divideHalfEven(value.units, TEN ** BigInt(-shift)), decimals);
}

// Callers only reach this with a positive divisor, so the sign and zero guards are not repeated here.
function roundQuotient(numerator: Decimal, denominator: Decimal, decimals: number): number {
    const shift = denominator.scale + decimals - numerator.scale;
    let { units } = numerator;
    let divisor = denominator.units;
    if (shift >= 0) {
        units *= TEN ** BigInt(shift);
    } else {
        divisor *= TEN ** BigInt(-shift);
    }
    return fromMinor(divideHalfEven(units, divisor), decimals);
}

function allFinite(values: TransferValues): boolean {
    return (
        Number.isFinite(values.arrived) &&
        Number.isFinite(values.fees.destination) &&
        Number.isFinite(values.fees.source) &&
        Number.isFinite(values.rate) &&
        Number.isFinite(values.sent)
    );
}

function convertedPortion(values: TransferValues): Decimal {
    return subtractDecimals(decimalOf(values.sent), decimalOf(values.fees.source));
}

function preFeeArrival(values: TransferValues): Decimal {
    return addDecimals(decimalOf(values.arrived), decimalOf(values.fees.destination));
}

function solveArrived(values: TransferValues, decimals: number): number | null {
    if (!allFinite(values)) {
        return null;
    }
    const expected = subtractDecimals(
        multiplyDecimals(convertedPortion(values), decimalOf(values.rate)),
        decimalOf(values.fees.destination)
    );
    return expected.units < 0n ? null : roundDecimal(expected, decimals);
}

function solveSent(values: TransferValues, decimals: number): number | null {
    if (!allFinite(values) || !finitePositive(values.rate)) {
        return null;
    }
    const rate = decimalOf(values.rate);
    const need = addDecimals(preFeeArrival(values), multiplyDecimals(decimalOf(values.fees.source), rate));
    return need.units < 0n ? null : roundQuotient(need, rate, decimals);
}

/** `sent - preFee / rate` as an exact fraction, or null when the rate cannot divide it. */
function sourceNeed(values: TransferValues): readonly [Decimal, Decimal] | null {
    if (!allFinite(values) || !finitePositive(values.rate)) {
        return null;
    }
    const rate = decimalOf(values.rate);
    return [subtractDecimals(multiplyDecimals(decimalOf(values.sent), rate), preFeeArrival(values)), rate];
}

function solveFee(values: TransferValues, side: FeeSide, decimals: number): number | null {
    if (side === "source") {
        const need = sourceNeed(values);
        return need === null || need[0].units < 0n ? null : roundQuotient(need[0], need[1], decimals);
    }
    if (!allFinite(values) || !finitePositive(values.rate)) {
        return null;
    }
    const needed = subtractDecimals(
        multiplyDecimals(convertedPortion(values), decimalOf(values.rate)),
        decimalOf(values.arrived)
    );
    return needed.units < 0n ? null : roundDecimal(needed, decimals);
}

function solveRate(values: TransferValues, decimals: number): number | null {
    if (!allFinite(values)) {
        return null;
    }
    const converted = convertedPortion(values);
    const preFee = preFeeArrival(values);
    if (converted.units <= 0n || preFee.units <= 0n) {
        return null;
    }
    const rounded = roundQuotient(preFee, converted, decimals);
    return rounded > 0 ? rounded : null;
}

function solveField(values: TransferValues, solveFor: TransferField, decimals: number): number | null {
    switch (solveFor) {
        case "arrived": {
            return solveArrived(values, decimals);
        }
        case "sent": {
            return solveSent(values, decimals);
        }
        case "source":
        case "destination": {
            return solveFee(values, solveFor, decimals);
        }
        default: {
            return solveRate(values, decimals);
        }
    }
}

export function solveTransfer(values: TransferValues, solveFor: TransferField, decimals: number): number | null {
    const solved = solveField(values, solveFor, decimals);
    // The exact quotient can overflow a double on the way back from bigint.
    return solved !== null && Number.isFinite(solved) ? solved : null;
}

export function transferLegs(
    values: TransferValues,
    sourceDecimals: number,
    destinationDecimals: number
): TransferLegs | null {
    if (!allFinite(values)) {
        return null;
    }
    const fromAmount = moneyOf(convertedPortion(values), sourceDecimals);
    const toAmount = moneyOf(preFeeArrival(values), destinationDecimals);
    if (fromAmount === null || toAmount === null || !finitePositive(fromAmount) || !finitePositive(toAmount)) {
        return null;
    }
    return { fromAmount, toAmount };
}

export function savedRate(fromAmount: number, toAmount: number, stored: number | null): number | null {
    if (stored === null || !finitePositive(fromAmount)) {
        return stored;
    }
    const blended = toAmount / fromAmount;
    return roundMoney(blended, NOISE_DECIMALS) === stored ? blended : stored;
}

/** Always in the sender's currency: a loss is read in the money that left, whichever side ends up charging it. */
export function transferGap(values: TransferValues, sourceDecimals: number, arrivalDecimals: number): number {
    const need = sourceNeed(values);
    if (need === null || solveArrived(values, arrivalDecimals) === values.arrived) {
        return 0;
    }
    const rounded = roundQuotient(need[0], need[1], sourceDecimals);
    return roundMoney(rounded - values.fees.source, sourceDecimals) || 0;
}
