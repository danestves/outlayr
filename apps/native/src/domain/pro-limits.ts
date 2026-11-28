import { isPerson } from "@outlayr/money/account-kind";
import { isInstallmentAppAccount } from "@outlayr/money/institution-map";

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

interface CappedAccount {
    readonly currency: string;
    readonly kind: string;
    readonly name: string;
}

export function blocksNewBudget(
    categoryId: string | null,
    budgetedCategoryIds: readonly string[],
    capped: boolean
): boolean {
    if (categoryId === null || !capped) {
        return false;
    }
    return !budgetedCategoryIds.includes(categoryId);
}

export function fullAccountCaps(accounts: readonly Omit<CappedAccount, "currency">[], locked: boolean) {
    const apps = accounts.filter(isInstallmentAppAccount).length;
    return {
        accounts: locked && accounts.length - apps >= FREE_ACCOUNTS,
        installmentApps: locked && apps >= FREE_INSTALLMENT_APPS,
    };
}

// People and plain accounts share the cap; installment apps never take a slot.
export function freeAccountsUsed(accounts: readonly Omit<CappedAccount, "currency">[], locked: boolean): number | null {
    return locked ? accounts.filter((account) => !isInstallmentAppAccount(account)).length : null;
}

const outsideCaps = (account: CappedAccount) => isPerson(account) || isInstallmentAppAccount(account);

export function countedCurrenciesUsed(accounts: readonly CappedAccount[]): number {
    return new Set(accounts.filter((account) => !outsideCaps(account)).map((account) => account.currency)).size;
}

export function blocksNewCurrency(account: CappedAccount, others: readonly CappedAccount[], locked: boolean): boolean {
    if (!locked || outsideCaps(account)) {
        return false;
    }
    const distinct = new Set(others.filter((other) => !outsideCaps(other)).map((other) => other.currency));
    return distinct.size >= FREE_CURRENCIES && !distinct.has(account.currency);
}

// An edit that moves it between plain accounts and installment apps (renaming "Cashea" to "Visa") can fill a cap.
export function fillsFullCap(
    caps: ReturnType<typeof fullAccountCaps>,
    account: Omit<CappedAccount, "currency">,
    before: Omit<CappedAccount, "currency"> | null
): boolean {
    const app = isInstallmentAppAccount(account);
    return (before === null || isInstallmentAppAccount(before) !== app) && caps[app ? "installmentApps" : "accounts"];
}

// Keeping a currency the account already holds never blocks, even on a ledger over the cap from an earlier Pro run.
// Renaming an installment app or person into a plain account claims its currency.
export function blocksSavedCurrency(
    account: CappedAccount,
    before: CappedAccount | null,
    others: readonly CappedAccount[],
    locked: boolean
): boolean {
    const kept =
        before !== null &&
        before.currency === account.currency &&
        !isPerson(before) &&
        !isInstallmentAppAccount(before);
    return !kept && blocksNewCurrency(account, others, locked);
}
