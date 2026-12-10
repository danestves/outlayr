import { isPerson } from "./account-kind";
import { isInstallmentAppAccount } from "./institution-map";

/** Plain accounts and people share this cap. People never count toward {@link FREE_CURRENCIES}. */
export const FREE_ACCOUNTS = 4;
export const FREE_BUDGETS = 2;
export const FREE_CURRENCIES = 2;
/** Never counts toward {@link FREE_ACCOUNTS} nor uses up a free currency. Cards and loans are plain accounts. */
export const FREE_INSTALLMENT_APPS = 2;
/** Live payoff plans: one paid off has ended and no longer counts. */
export const FREE_PAYOFF_PLANS = 2;
/** Bank alerts, wallet, voice and receipt entries share this monthly pool. */
export const FREE_FILLED_PER_MONTH = 30;
/** Profiles and sharing are Pro only, so a free ledger holds none. */
export const FREE_PROFILES = 0;

export interface FreeLimitAccount {
    /** Absent for callers that only cap accounts and installment apps. */
    readonly currency?: string;
    readonly kind?: string | null;
    readonly name: string;
}

export interface FreeLimitUsage {
    /** Live accounts that are not installment apps, people included. */
    readonly accounts: number;
    /** Distinct currencies among live plain accounts. */
    readonly currencies: number;
    readonly installmentApps: number;
}

// The native caps and the server's push guard must count the same rows, so both call this.
export function freeLimitUsage(accounts: readonly FreeLimitAccount[]): FreeLimitUsage {
    const currencies = new Set<string>();
    let counted = 0;
    let installmentApps = 0;
    for (const account of accounts) {
        if (isInstallmentAppAccount(account)) {
            installmentApps += 1;
            continue;
        }
        counted += 1;
        if (!isPerson(account) && account.currency !== undefined) {
            currencies.add(account.currency);
        }
    }
    return { accounts: counted, currencies: currencies.size, installmentApps };
}
