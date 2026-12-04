import { DEFAULT_MONEY_DECIMALS } from "./currency";
import { roundMoney } from "./round";

const DAYS_PER_YEAR = 365;
const MONTHS_PER_YEAR = 12;

/** An APY, so a whole year is one application of the rate. Display only: the balance never moves with it. */
export function grownBalance(
    balance: number,
    annualYield: number | null,
    days: number,
    minorUnits: number = DEFAULT_MONEY_DECIMALS
): number {
    if (annualYield === null || annualYield <= 0 || days <= 0) {
        return balance;
    }
    return roundMoney(balance * (1 + annualYield) ** (days / DAYS_PER_YEAR), minorUnits);
}

/** What one month of the year's yield adds today, as a twelfth of the year in compound terms. */
export function monthlyYield(
    balance: number,
    annualYield: number | null,
    minorUnits: number = DEFAULT_MONEY_DECIMALS
): number {
    if (annualYield === null || annualYield <= 0 || balance <= 0) {
        return 0;
    }
    return roundMoney(balance * ((1 + annualYield) ** (1 / MONTHS_PER_YEAR) - 1), minorUnits);
}
