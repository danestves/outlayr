import { DEFAULT_MONEY_DECIMALS } from "./currency";
import { roundMoney } from "./round";

const MONTHS_PER_YEAR = 12;
// A float lands a hair under the exact minor unit on a payment that is already whole.
const CEIL_TOLERANCE = 1e-6;

/** Display only: what a month of interest costs today. The balance itself never moves with it. */
export function monthlyInterest(
    balance: number,
    annualRate: number | null,
    minorUnits: number = DEFAULT_MONEY_DECIMALS
): number {
    if (annualRate === null || annualRate <= 0) {
        return 0;
    }
    return roundMoney((Math.abs(balance) * annualRate) / MONTHS_PER_YEAR, minorUnits);
}

/** What each of `payments` equal payments must be to clear the debt with interest, rounded up. */
export function paymentToFinish(
    balance: number,
    annualRate: number | null,
    payments: number,
    minorUnits: number = DEFAULT_MONEY_DECIMALS
): number {
    const owed = Math.abs(balance);
    if (owed === 0 || payments < 1) {
        return 0;
    }
    if (annualRate === null || annualRate <= 0) {
        return ceilToMinorUnits(owed / payments, minorUnits);
    }
    const rate = annualRate / MONTHS_PER_YEAR;
    // Grown instead of discounted: `1 - (1 + r)^-n` loses its precision on long, low-rate plans.
    const growth = (1 + rate) ** payments;
    return ceilToMinorUnits((owed * rate * growth) / (growth - 1), minorUnits);
}

function ceilToMinorUnits(value: number, minorUnits: number): number {
    const factor = 10 ** minorUnits;
    return Math.ceil(value * factor - CEIL_TOLERANCE) / factor;
}
