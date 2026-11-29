import { decimalsFor } from "@outlayr/money/currency";
import { roundMoney } from "@outlayr/money/round";

export interface BankBalanceInput {
    asOf: number;
    currency: string;
    currentMinor: number;
}

export interface BankBalanceGap {
    bankAmount: number;
    difference: number;
}

export interface BankBalanceGapInput {
    bank: BankBalanceInput | null;
    computed: number;
    currency: string;
    /** Signed as the ledger counts it; the bank's figure leaves pending charges out. */
    pending: number;
}

export interface BankAccountLike {
    balance: { asOf: number } | null;
    filesInto: string | null;
    status: string;
}

/** The bank's figure against the ledger's, both signed the way the account shows them. */
export function bankBalanceGap({ bank, computed, currency, pending }: BankBalanceGapInput): BankBalanceGap | null {
    if (bank === null || bank.currency !== currency) {
        return null;
    }
    const digits = decimalsFor(currency);
    const bankAmount = roundMoney(bank.currentMinor / 10 ** digits, digits);
    const difference = roundMoney(bankAmount + pending - computed, digits);
    return difference === 0 ? null : { bankAmount, difference };
}

const freshness = (account: BankAccountLike | null) => account?.balance?.asOf ?? Number.NEGATIVE_INFINITY;

/** Ties a bank account to the ledger account it files into, preferring the freshest balance. */
export function linkedBankForAccount<T extends BankAccountLike>(accounts: readonly T[], accountId: string): T | null {
    let found: T | null = null;
    for (const account of accounts) {
        if (account.filesInto !== accountId || account.status !== "active") {
            continue;
        }
        if (freshness(account) > freshness(found)) {
            found = account;
        }
    }
    return found;
}
