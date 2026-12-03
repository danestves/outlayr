import * as Option from "effect/Option";

import type { BankAccount, BankAccountKind, BankAccountStatus, BankBalance, BankTransaction } from "../../provider";
import type { PlaidAccount, PlaidSync, PlaidTransaction } from "./api";

const MINOR_DIGITS = new Map<string, number>();
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const fractionDigits = (currency: string) => {
    const cached = MINOR_DIGITS.get(currency);
    if (cached !== undefined) {
        return cached;
    }
    let digits = 2;
    try {
        digits =
            new Intl.NumberFormat("en", { currency, style: "currency" }).resolvedOptions().maximumFractionDigits ?? 2;
    } catch {
        // A code outside ISO 4217 still arrives as three letters; two decimals keeps it fileable.
    }
    MINOR_DIGITS.set(currency, digits);
    return digits;
};

const instantOf = (value: string | null | undefined) => {
    if (value === null || value === undefined || value === "") {
        return null;
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
};

// Noon UTC keeps a calendar day on the same date whichever zone reads it back.
const dayOf = (value: string | null | undefined) => {
    const match = value === null || value === undefined ? null : DAY.exec(value);
    return match === null ? null : Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
};

const kindOf = (type: string): BankAccountKind => {
    if (type === "depository") {
        return "cash";
    }
    if (type === "credit") {
        return "credit";
    }
    return type === "investment" || type === "brokerage" ? "investment" : "other";
};

const balanceOf = (raw: PlaidAccount, balanceAsOf: Option.Option<number>): BankBalance | null => {
    const { current, iso_currency_code: code, last_updated_datetime: updatedAt } = raw.balances;
    if (current === null || current === undefined || code === null || code === undefined || code === "") {
        return null;
    }
    const currency = code.toUpperCase();
    const currentMinor = Math.round(current * 10 ** fractionDigits(currency));
    // Plaid's cached figure can predate the read, and anchoring counts history only up to the snapshot.
    const asOf = instantOf(updatedAt) ?? Option.getOrNull(balanceAsOf);
    // A balance nothing can date is left out, so a stored snapshot is not replaced by a stale one read as fresh.
    if (asOf === null) {
        return null;
    }
    return {
        asOf,
        currency,
        // Plaid reports what a credit line or loan owes as positive, while the contract keeps debt negative.
        currentMinor: raw.type === "credit" || raw.type === "loan" ? -currentMinor : currentMinor,
    };
};

export interface AccountContext {
    // Some when the balance has no stamp of its own: the Item's last update, or this read while the Item has none
    // yet. None means the Item read failed, so the balance is left out and a stored one stays.
    readonly balanceAsOf: Option.Option<number>;
    readonly connection: string;
    readonly institution: string;
    readonly status: BankAccountStatus;
}

export const toBankAccount = (
    raw: PlaidAccount,
    { balanceAsOf, connection, institution, status }: AccountContext
): BankAccount => ({
    balance: balanceOf(raw, balanceAsOf),
    balances: true,
    connection,
    id: raw.account_id,
    institution,
    kind: kindOf(raw.type),
    last4: raw.mask ?? null,
    name: raw.name || raw.official_name || raw.name,
    // Plaid carries the sign-in problem on the Item, not on each account, so every account shares it.
    status,
});

export const toBankTransaction = (raw: PlaidTransaction): BankTransaction | null => {
    const code = raw.iso_currency_code;
    if (code === null || code === undefined || code === "") {
        return null;
    }
    const currency = code.toUpperCase();
    const occurredAt =
        instantOf(raw.authorized_datetime) ?? dayOf(raw.authorized_date) ?? instantOf(raw.datetime) ?? dayOf(raw.date);
    if (occurredAt === null) {
        return null;
    }
    const base = {
        accountId: raw.account_id,
        // Plaid's positive amount is money leaving the account; the contract keeps that negative.
        amountMinor: -Math.round(raw.amount * 10 ** fractionDigits(currency)),
        currency,
        description: raw.merchant_name ?? raw.name,
        // The posted row carries a new id, so its `pending_transaction_id` keeps pending and posted as one entry.
        id: raw.pending_transaction_id ?? raw.transaction_id,
        status: raw.pending ? ("pending" as const) : ("posted" as const),
        transactedAt: occurredAt,
    };
    if (raw.pending) {
        return base;
    }
    const postedAt = instantOf(raw.datetime) ?? dayOf(raw.date);
    return postedAt === null ? base : { ...base, postedAt };
};

export const toBankTransactions = (page: PlaidSync, accountId: string, nowMs: number): readonly BankTransaction[] => {
    const byId = new Map<string, BankTransaction>();
    for (const raw of [...page.added, ...page.modified]) {
        if (raw.account_id !== accountId) {
            continue;
        }
        const mapped = toBankTransaction(raw);
        if (mapped === null) {
            continue;
        }
        const existing = byId.get(mapped.id);
        if (existing === undefined || existing.status !== "posted") {
            byId.set(mapped.id, mapped);
        }
    }
    const claimed = new Set(
        [...page.added, ...page.modified]
            .map((raw) => raw.pending_transaction_id)
            .filter((id): id is string => id !== null && id !== undefined)
    );
    for (const removed of page.removed) {
        if (
            removed.account_id !== accountId ||
            claimed.has(removed.transaction_id) ||
            byId.has(removed.transaction_id)
        ) {
            continue;
        }
        byId.set(removed.transaction_id, {
            accountId,
            amountMinor: 0,
            // A removed row names no currency; the ledger voids by id and ignores the amount.
            currency: "USD",
            description: "",
            id: removed.transaction_id,
            status: "void",
            transactedAt: nowMs,
        });
    }
    return [...byId.values()];
};
