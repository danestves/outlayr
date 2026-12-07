import { decimalsFor } from "@outlayr/money/currency";
import { roundMoney } from "@outlayr/money/round";

export interface BankBalanceView {
    asOf: number;
    currency: string;
    currentMinor: number;
}

export interface BankAccountLike {
    balance: BankBalanceView | null;
    filesInto: string | null;
    status: string;
}

export interface BankBalanceRow {
    /** The ledger row's localId; only a filed bank charge is ever in `pendingIds`. */
    localId: string;
    /** When the row lands, in ms. */
    date: number;
    /** Whether the row is in another currency, where per-row rounding can invent a cent. */
    foreign: boolean;
    /** In the account's currency; null when no rate prices it. */
    signed: number | null;
    /** A loan waits with the split expense it belongs to. */
    splitForId?: string | null;
}

export interface BankBalanceGap {
    bankAmount: number;
    difference: number;
}

export interface BankBalanceGapInput {
    bank: BankBalanceView | null;
    currency: string;
    /** The highest seq a pull wrote for this bank account; null when none has filed yet. */
    filedSeq: number | null;
    /** How many active bank accounts file into this ledger account. */
    linkedCount: number;
    pendingIds: readonly string[];
    /** The ledger rows the account's balance counts. */
    rows: readonly BankBalanceRow[];
    /** The seq this device's ledger copy has reached. */
    syncedThrough: number;
    total: number;
    transactionsAsOf: number | null;
    /** Each synthetic transfer leg the bank reports, with the date the transfer was created with. */
    transferLegs: readonly { convertedDate: number; date: number; transferId: string }[];
    /** False when the server may have missed a leg, so a comparison that places legs cannot trust them. */
    transferLegsComplete: boolean;
}

/** The bank's figure against the ledger's, both signed the way the account shows them. */
export function bankBalanceGap({
    bank,
    currency,
    filedSeq,
    linkedCount,
    pendingIds,
    rows,
    syncedThrough,
    total,
    transactionsAsOf,
    transferLegs,
    transferLegsComplete,
}: BankBalanceGapInput): BankBalanceGap | null {
    if (bank === null || bank.currency !== currency || linkedCount !== 1 || !transferLegsComplete) {
        return null;
    }
    // Comparing before the filed rows arrive would bake a charge the device has not seen into the difference.
    if (filedSeq !== null && syncedThrough < filedSeq) {
        return null;
    }
    // The bank's figure can run ahead of the history that listed it, so a charge may be counted on one side only.
    if (transactionsAsOf === null || transactionsAsOf < bank.asOf) {
        return null;
    }
    const pending = new Set(pendingIds);
    const legOf = new Map(transferLegs.map((leg) => [leg.transferId, leg]));
    let after = 0;
    let pendingAtSnapshot = 0;
    for (const row of rows) {
        // An unpriced row is missing from the total, so Match would bake its absence into the opening.
        if (row.signed === null) {
            return null;
        }
        // A transfer keeps the ledger's date, while the bank may have posted its leg on another day. That date is
        // known for the converted date only; a moved transfer is placed by its own date when both agree on the side.
        const leg = legOf.get(row.localId);
        let { date } = row;
        if (leg !== undefined) {
            const { convertedDate, date: posted } = leg;
            if (row.date === convertedDate) {
                date = posted;
            } else if (row.date > bank.asOf !== posted > bank.asOf) {
                return null;
            }
        }
        if (date > bank.asOf) {
            // A foreign row is rounded per row, so reconstructing the snapshot from it can disagree by a cent.
            if (row.foreign) {
                return null;
            }
            after += row.signed;
        } else if (pending.has(row.localId) || (row.splitForId != null && pending.has(row.splitForId))) {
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
