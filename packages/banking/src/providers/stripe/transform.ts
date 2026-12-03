import type { BankAccount, BankAccountStatus, BankBalance, BankTransaction } from "../../provider";
import type { StripeAccount, StripeTransaction } from "./api";

const statusOf = (status: StripeAccount["status"]): BankAccountStatus => {
    if (status === "active") {
        return "active";
    }
    return status === "inactive" ? "relink" : "disconnected";
};

const balanceOf = (raw: StripeAccount): BankBalance | null => {
    if (raw.balance === undefined || raw.balance === null) {
        return null;
    }
    // A bank can report several currencies, so pick by code instead of trusting the response's key order.
    const [entry] = Object.entries(raw.balance.current).sort(([left], [right]) => left.localeCompare(right));
    if (entry === undefined) {
        return null;
    }
    const [currency, currentMinor] = entry;
    return { asOf: raw.balance.as_of * 1000, currency: currency.toUpperCase(), currentMinor };
};

export const toBankAccount = (raw: StripeAccount): BankAccount => ({
    balance: balanceOf(raw),
    balances: raw.permissions?.includes("balances") ?? false,
    connection: raw.id,
    id: raw.id,
    institution: raw.institution_name,
    kind: raw.category,
    last4: raw.last4,
    name: raw.display_name ?? raw.institution_name,
    status: statusOf(raw.status),
});

export const toBankTransaction = (raw: StripeTransaction): BankTransaction => {
    const base = {
        accountId: raw.account,
        amountMinor: raw.amount,
        currency: raw.currency.toUpperCase(),
        description: raw.description,
        id: raw.id,
        status: raw.status,
        transactedAt: raw.transacted_at * 1000,
    };
    if (raw.status_transitions.posted_at === null) {
        return base;
    }
    return { ...base, postedAt: raw.status_transitions.posted_at * 1000 };
};
