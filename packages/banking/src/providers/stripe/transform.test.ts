import { describe, expect, it } from "vite-plus/test";

import type { StripeAccount, StripeTransaction } from "./api";
import { toBankAccount, toBankTransaction } from "./transform";

const ACCOUNT: StripeAccount = {
    category: "cash",
    display_name: "Everyday Checking",
    id: "fca_1",
    institution_name: "Test Bank",
    last4: "4242",
    status: "active",
    transaction_refresh: { id: "trr_1", last_attempted_at: 1_800_000_000, status: "succeeded" },
};

const TRANSACTION: StripeTransaction = {
    account: "fca_1",
    amount: -1000,
    currency: "usd",
    description: "COFFEE SHOP",
    id: "fctxn_1",
    status: "posted",
    status_transitions: { posted_at: 1_800_000_100, void_at: null },
    transacted_at: 1_800_000_000,
};

describe("toBankTransaction", () => {
    it("keeps money leaving the account negative and money arriving positive", () => {
        expect(toBankTransaction(TRANSACTION).amountMinor).toBe(-1000);
        expect(toBankTransaction({ ...TRANSACTION, amount: 250_000 }).amountMinor).toBe(250_000);
    });

    it("uppercases the currency and moves seconds to milliseconds", () => {
        const transaction = toBankTransaction(TRANSACTION);
        expect(transaction.currency).toBe("USD");
        expect(transaction.transactedAt).toBe(1_800_000_000_000);
    });

    it("carries when the bank posted it, and nothing while it is pending", () => {
        expect(toBankTransaction(TRANSACTION).postedAt).toBe(1_800_000_100_000);
        expect(
            toBankTransaction({
                ...TRANSACTION,
                status: "pending",
                status_transitions: { posted_at: null, void_at: null },
            }).postedAt
        ).toBeUndefined();
    });
});

describe("toBankAccount", () => {
    it("maps an inactive account to relink", () => {
        expect(toBankAccount({ ...ACCOUNT, status: "inactive" }).status).toBe("relink");
    });

    it("falls back to the institution name when the account has no display name", () => {
        expect(toBankAccount({ ...ACCOUNT, display_name: null }).name).toBe("Test Bank");
    });

    it("keeps a credit card's negative balance, which is money owed by the holder", () => {
        const account = toBankAccount({
            ...ACCOUNT,
            balance: { as_of: 1_800_000_000, current: { usd: -45_000 } },
            category: "credit",
        });

        expect(account.balance).toStrictEqual({ asOf: 1_800_000_000_000, currency: "USD", currentMinor: -45_000 });
    });

    it("picks the same currency whichever order the response lists them in", () => {
        const entries = { as_of: 1_800_000_000, current: { eur: 1000, usd: -45_000 } };

        expect(toBankAccount({ ...ACCOUNT, balance: entries }).balance).toStrictEqual({
            asOf: 1_800_000_000_000,
            currency: "EUR",
            currentMinor: 1000,
        });
        expect(
            toBankAccount({ ...ACCOUNT, balance: { ...entries, current: { usd: -45_000, eur: 1000 } } }).balance
        ).toStrictEqual(toBankAccount({ ...ACCOUNT, balance: entries }).balance);
    });

    it("reports no balance when the bank gives none or the currency map is empty", () => {
        expect(toBankAccount({ ...ACCOUNT, balance: null }).balance).toBeNull();
        expect(toBankAccount({ ...ACCOUNT, balance: { as_of: 1_800_000_000, current: {} } }).balance).toBeNull();
        expect(toBankAccount(ACCOUNT).balance).toBeNull();
    });

    it("marks balances granted only when the permission is present", () => {
        expect(toBankAccount({ ...ACCOUNT, permissions: ["transactions", "balances"] }).balances).toBeTruthy();
        expect(toBankAccount({ ...ACCOUNT, permissions: ["transactions"] }).balances).toBeFalsy();
        expect(toBankAccount({ ...ACCOUNT, permissions: null }).balances).toBeFalsy();
    });
});
