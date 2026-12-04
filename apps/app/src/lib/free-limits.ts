import { FREE_CAPTURES } from "@outlayr/money/capture-allowance";
import {
    FREE_ACCOUNTS,
    FREE_BUDGETS,
    FREE_CURRENCIES,
    FREE_INSTALLMENT_APPS,
    FREE_PAYOFF_PLANS,
} from "@outlayr/money/free-limits";

export { FREE_FILLED_PER_MONTH as FREE_AUTO_LOG } from "@outlayr/money/free-limits";

/** The caps every web surface reads, so a plan row and the compare table cannot drift. */
export const FREE_LIMITS = {
    accounts: FREE_ACCOUNTS,
    budgets: FREE_BUDGETS,
    captures: FREE_CAPTURES,
    currencies: FREE_CURRENCIES,
    installmentApps: FREE_INSTALLMENT_APPS,
    payoffPlans: FREE_PAYOFF_PLANS,
} as const;

export type FreeLimits = { readonly [Key in keyof typeof FREE_LIMITS]: number };
