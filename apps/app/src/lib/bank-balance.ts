import { decimalsFor } from "@outlayr/money/currency";
import { roundMoney } from "@outlayr/money/round";

export interface BankBalanceInput {
    asOf: number;
    currency: string;
    currentMinor: number;
}

export interface BankBalanceRow {
    /** The ledger row's localId; only a filed bank charge is ever in `pendingIds`. */
    localId: string;
    /** When the row lands, in ms. */
    date: number;
    /** In the account's currency; null when no rate prices it. */
    signed: number | null;
}

export interface BankBalanceGap {
    bankAmount: number;
    difference: number;
}

export interface BankBalanceGapInput {
    bank: BankBalanceInput | null;
    currency: string;
    /** How many active bank accounts file into this ledger account. */
    linkedCount: number;
    pendingIds: readonly string[];
    /** The ledger rows the account's balance counts. */
    rows: readonly BankBalanceRow[];
    total: number;
    transactionsAsOf: number | null;
}

export interface BankAccountLike {
    balance: { asOf: number } | null;
    filesInto: string | null;
    status: string;
}

/** The bank's figure against the ledger's, both signed the way the account shows them. */
export function bankBalanceGap({
    bank,
    currency,
    linkedCount,
    pendingIds,
    rows,
    total,
    transactionsAsOf,
}: BankBalanceGapInput): BankBalanceGap | null {
    if (bank === null || bank.currency !== currency || linkedCount !== 1) {
        return null;
    }
    // The bank's figure can run ahead of the history that listed it, so a charge may be counted on one side only.
    if (transactionsAsOf === null || transactionsAsOf < bank.asOf) {
        return null;
    }
    const pending = new Set(pendingIds);
    let after = 0;
    let pendingAtSnapshot = 0;
    for (const row of rows) {
        if (row.date > bank.asOf) {
            if (row.signed === null) {
                return null;
            }
            after += row.signed;
            continue;
        }
        if (pending.has(row.localId)) {
            if (row.signed === null) {
                return null;
            }
            pendingAtSnapshot += row.signed;
        }
    }
    const digits = decimalsFor(currency);
    const bankAmount = roundMoney(bank.currentMinor / 10 ** digits, digits);
    const ledgerAtSnapshot = total - after;
    const difference = roundMoney(bankAmount + pendingAtSnapshot - ledgerAtSnapshot, digits);
    return difference === 0 ? null : { bankAmount, difference };
}

const freshness = (account: BankAccountLike | null) => account?.balance?.asOf ?? Number.NEGATIVE_INFINITY;

export interface LinkedBank<T> {
    account: T;
    count: number;
}

/** Ties a bank account to the ledger account it files into, preferring the freshest balance. */
export function linkedBankForAccount<T extends BankAccountLike>(
    accounts: readonly T[],
    accountId: string
): LinkedBank<T> | null {
    let found: T | null = null;
    let count = 0;
    for (const account of accounts) {
        if (account.filesInto !== accountId || account.status !== "active") {
            continue;
        }
        count += 1;
        if (freshness(account) > freshness(found)) {
            found = account;
        }
    }
    return found === null ? null : { account: found, count };
}
