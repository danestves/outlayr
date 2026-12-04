import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { BankTransaction } from "../../provider";
import type { PlaidAccount, PlaidSync, PlaidTransaction } from "./api";
import { toBankAccount, toBankTransaction, toBankTransactions } from "./transform";

const NOW = 1_800_000_000_000;
const decodeBankTransaction = Schema.decodeUnknownOption(BankTransaction);

const context = {
    balanceAsOf: Option.some(NOW),
    connection: "item_1",
    institution: "Test Bank",
    status: "active" as const,
};

const account = (overrides: Partial<PlaidAccount> = {}): PlaidAccount => ({
    account_id: "acc_1",
    balances: { current: 1234.56, iso_currency_code: "USD" },
    mask: "0000",
    name: "Checking",
    type: "depository",
    ...overrides,
});

const transaction = (overrides: Partial<PlaidTransaction> = {}): PlaidTransaction => ({
    account_id: "acc_1",
    amount: 12.34,
    date: "2026-12-01",
    iso_currency_code: "USD",
    name: "Coffee",
    pending: false,
    transaction_id: "tx_1",
    ...overrides,
});

describe("toBankAccount", () => {
    it("converts dollars to cents", () => {
        expect(toBankAccount(account(), context).balance).toStrictEqual({
            asOf: NOW,
            currency: "USD",
            currentMinor: 123_456,
        });
    });

    it("stamps the balance with the time Plaid says it was updated", () => {
        const stamped = account({
            balances: {
                current: 1234.56,
                iso_currency_code: "USD",
                last_updated_datetime: "2026-11-30T09:00:00Z",
            },
        });

        expect(toBankAccount(stamped, context).balance?.asOf).toBe(Date.parse("2026-11-30T09:00:00Z"));
    });

    it("uses the item's transactions update when the balance carries no time", () => {
        const updated = { ...context, balanceAsOf: Option.some(Date.parse("2026-11-29T09:00:00Z")) };

        expect(toBankAccount(account(), updated).balance?.asOf).toBe(Date.parse("2026-11-29T09:00:00Z"));
    });

    it("leaves out a balance nothing can date, so a stored snapshot is not stamped as fresh", () => {
        expect(toBankAccount(account(), { ...context, balanceAsOf: Option.none() }).balance).toBeNull();
    });

    it("uses no decimals for a currency that has none", () => {
        const yen = account({ balances: { current: 1500, iso_currency_code: "JPY" } });
        expect(toBankAccount(yen, context).balance?.currentMinor).toBe(1500);
    });

    it("negates what a credit card or loan owes", () => {
        const card = account({
            balances: { current: 45.5, iso_currency_code: "USD" },
            type: "credit",
        });
        const loan = account({
            balances: { current: 100, iso_currency_code: "USD" },
            type: "loan",
        });

        expect(toBankAccount(card, context).balance?.currentMinor).toBe(-4550);
        expect(toBankAccount(loan, context).balance?.currentMinor).toBe(-10_000);
    });

    it("reports no balance without a current amount or an ISO currency", () => {
        expect(
            toBankAccount(account({ balances: { current: null, iso_currency_code: "USD" } }), context).balance
        ).toBeNull();
        expect(
            toBankAccount(account({ balances: { current: 10, iso_currency_code: null } }), context).balance
        ).toBeNull();
    });

    it("falls back to the official name and marks investment accounts", () => {
        const mapped = toBankAccount(account({ name: "", official_name: "Brokerage", type: "brokerage" }), context);

        expect(mapped.name).toBe("Brokerage");
        expect(mapped.kind).toBe("investment");
        expect(mapped.connection).toBe("item_1");
        expect(mapped.balances).toBeTruthy();
    });
});

describe("toBankTransaction", () => {
    it("flips Plaid's sign so money leaving the account is negative", () => {
        expect(toBankTransaction(transaction())?.amountMinor).toBe(-1234);
        expect(toBankTransaction(transaction({ amount: -250 }))?.amountMinor).toBe(25_000);
    });

    it("keeps the pending id once the transaction posts", () => {
        const pending = toBankTransaction(transaction({ pending: true, transaction_id: "tx_pending" }));
        const posted = toBankTransaction(
            transaction({
                pending: false,
                pending_transaction_id: "tx_pending",
                transaction_id: "tx_posted",
            })
        );

        expect(pending?.id).toBe("tx_pending");
        expect(pending?.status).toBe("pending");
        expect(posted?.id).toBe("tx_pending");
        expect(posted?.status).toBe("posted");
    });

    it("dates a day-only transaction at noon UTC so the date never shifts", () => {
        expect(toBankTransaction(transaction({ date: "2026-12-01" }))?.transactedAt).toBe(Date.UTC(2026, 11, 1, 12));
        expect(toBankTransaction(transaction({ date: "2026-12-01" }))?.postedAt).toBe(Date.UTC(2026, 11, 1, 12));
    });

    it("prefers the authorized instant and the posted instant when Plaid sends them", () => {
        const mapped = toBankTransaction(
            transaction({
                authorized_datetime: "2026-11-30T18:00:00Z",
                datetime: "2026-12-01T09:00:00Z",
            })
        );

        expect(mapped?.transactedAt).toBe(Date.parse("2026-11-30T18:00:00Z"));
        expect(mapped?.postedAt).toBe(Date.parse("2026-12-01T09:00:00Z"));
    });

    it("files an authorized day even when the posted instant is later", () => {
        const mapped = toBankTransaction(
            transaction({
                authorized_date: "2026-11-30",
                authorized_datetime: null,
                datetime: "2026-12-01T09:00:00Z",
            })
        );

        expect(mapped?.transactedAt).toBe(Date.UTC(2026, 10, 30, 12));
        expect(mapped?.postedAt).toBe(Date.parse("2026-12-01T09:00:00Z"));
    });

    it("skips a row without an ISO currency", () => {
        expect(toBankTransaction(transaction({ iso_currency_code: null }))).toBeNull();
    });

    it("keeps a transaction in a historical currency the ledger cannot pick", () => {
        const mapped = toBankTransaction(transaction({ iso_currency_code: "BGN" }));
        if (mapped === null) {
            throw new TypeError("expected a mapped transaction");
        }

        expect(mapped.currency).toBe("BGN");
        expect(Option.isSome(decodeBankTransaction(mapped))).toBeTruthy();
    });

    it("prefers the merchant name for the description", () => {
        expect(toBankTransaction(transaction({ merchant_name: "Coffee Shop" }))?.description).toBe("Coffee Shop");
    });
});

describe("toBankTransactions", () => {
    const page = (overrides: Partial<PlaidSync> = {}): PlaidSync => ({
        added: [],
        has_more: false,
        modified: [],
        next_cursor: "cursor_2",
        removed: [],
        ...overrides,
    });

    it("voids only removals no posted row claims", () => {
        const rows = toBankTransactions(
            page({
                added: [
                    transaction({
                        pending_transaction_id: "tx_pending",
                        transaction_id: "tx_posted",
                    }),
                ],
                removed: [
                    { account_id: "acc_1", transaction_id: "tx_pending" },
                    { account_id: "acc_1", transaction_id: "tx_dropped" },
                ],
            }),
            "acc_1",
            NOW
        );

        expect(rows.map(({ id }) => id)).toStrictEqual(["tx_pending", "tx_dropped"]);
        expect(rows[1]).toStrictEqual({
            accountId: "acc_1",
            amountMinor: 0,
            currency: "USD",
            description: "",
            id: "tx_dropped",
            status: "void",
            transactedAt: NOW,
        });
    });

    it("ignores rows that name another account", () => {
        const rows = toBankTransactions(
            page({
                added: [transaction({ account_id: "acc_2", transaction_id: "tx_2" })],
                removed: [{ account_id: "acc_2", transaction_id: "tx_3" }],
            }),
            "acc_1",
            NOW
        );

        expect(rows).toStrictEqual([]);
    });
});
