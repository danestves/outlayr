import { isPerson } from "@outlayr/money/account-kind";
import { isInstallmentAppAccount } from "@outlayr/money/institution-map";
import type { MmImportPlan, OutlayrLedgerState } from "@outlayr/money/money-manager/types";

import { FREE_ACCOUNTS, FREE_BUDGETS, FREE_CURRENCIES, FREE_INSTALLMENT_APPS } from "@/domain/pro-limits";

export type ImportCap = "accounts" | "budgets" | "currencies" | "installmentApps";

const CAPS = ["accounts", "budgets", "currencies", "installmentApps"] as const satisfies readonly ImportCap[];

const FREE = {
    accounts: FREE_ACCOUNTS,
    budgets: FREE_BUDGETS,
    currencies: FREE_CURRENCIES,
    installmentApps: FREE_INSTALLMENT_APPS,
} as const;

// Mirrors `pro-limits`: people share the account cap, but never claim a currency. Installment apps sit outside both.
const countedAccount = (account: { kind: string; name: string }) => !isInstallmentAppAccount(account);
const countedCurrency = (account: { kind: string; name: string }) =>
    !isPerson(account) && !isInstallmentAppAccount(account);

/**
 * The free caps this import would push past, with the count it would leave behind. A ledger already over a cap from
 * an earlier Pro run is not held back by an import that adds nothing to it.
 */
export function importCapsPassed(plan: MmImportPlan, ledger: OutlayrLedgerState) {
    const created = plan.accounts.filter((account) => account.existingId === null);
    const held = ledger.accounts.filter(countedAccount);
    const added = created.filter(countedAccount);
    const heldCurrency = ledger.accounts.filter(countedCurrency);
    const addedCurrency = created.filter(countedCurrency);
    const heldApps = ledger.accounts.filter(isInstallmentAppAccount).length;
    const before = {
        accounts: held.length,
        budgets: ledger.budgetCategoryIds.length,
        currencies: new Set(heldCurrency.map((account) => account.currency)).size,
        installmentApps: heldApps,
    };
    const after = {
        accounts: held.length + added.length,
        budgets: before.budgets + plan.budgets.length,
        currencies: new Set([...heldCurrency, ...addedCurrency].map((account) => account.currency)).size,
        installmentApps: heldApps + created.filter(isInstallmentAppAccount).length,
    };
    return CAPS.filter((cap) => after[cap] > FREE[cap] && after[cap] > before[cap]).map((cap) => ({
        cap,
        count: after[cap],
        free: FREE[cap],
    }));
}
