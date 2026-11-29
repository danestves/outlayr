import { describe, expect, it } from "vite-plus/test";

import { bankBalanceGap, linkedBankForAccount } from "./bank-balance";

const usd = (currentMinor: number, extra: { asOf?: number; currency?: string } = {}) => ({
    asOf: extra.asOf ?? 1000,
    currency: extra.currency ?? "USD",
    currentMinor,
});

const gap = (overrides: Partial<Parameters<typeof bankBalanceGap>[0]> = {}) =>
    bankBalanceGap({
        bank: usd(-124_015),
        currency: "USD",
        linkedCount: 1,
        pendingIds: [],
        rows: [],
        total: -1000,
        transactionsAsOf: 1000,
        ...overrides,
    });

describe("the gap between the bank's balance and Outlayr's", () => {
    it("is nothing when the bank reports no balance", () => {
        expect(gap({ bank: null })).toBeNull();
    });

    it("is nothing when the bank reports another currency", () => {
        expect(gap({ bank: usd(124_015, { currency: "EUR" }) })).toBeNull();
    });

    it("is nothing when the two agree once rounded to minor units", () => {
        expect(gap({ bank: usd(124_015), rows: [], total: 1240.15000001 })).toBeNull();
    });

    it("leaves a posted charge dated after the snapshot out of the ledger's figure", () => {
        expect(
            gap({
                bank: usd(-100_000),
                rows: [{ date: 2000, localId: "later", signed: -240.15 }],
                total: -1240.15,
            })
        ).toBeNull();
    });

    it("is nothing when a pending charge the snapshot covers explains the gap", () => {
        expect(
            gap({
                bank: usd(-100_000),
                pendingIds: ["pending"],
                rows: [{ date: 500, localId: "pending", signed: -240.15 }],
                total: -1240.15,
            })
        ).toBeNull();
    });

    it("does not offset a pending charge dated after the snapshot twice", () => {
        expect(
            gap({
                bank: usd(-100_000),
                pendingIds: ["pending"],
                rows: [{ date: 2000, localId: "pending", signed: -240.15 }],
                total: -1240.15,
            })
        ).toBeNull();
    });

    it("is nothing while the transaction history trails the snapshot it would explain", () => {
        expect(gap({ transactionsAsOf: 999 })).toBeNull();
        expect(gap({ transactionsAsOf: null })).toBeNull();
    });

    it("is nothing when two bank accounts file into one ledger account", () => {
        expect(gap({ linkedCount: 2 })).toBeNull();
    });

    it("is nothing when any row has no rate to value it", () => {
        expect(
            gap({ bank: usd(-100_000), rows: [{ date: 2000, localId: "later", signed: null }], total: -1240.15 })
        ).toBeNull();
        expect(gap({ rows: [{ date: 500, localId: "earlier", signed: null }] })).toBeNull();
    });

    it("reads a deleted charge as more owed on a card and more held in an asset", () => {
        expect(gap()).toStrictEqual({ bankAmount: -1240.15, difference: -240.15 });
        expect(gap({ bank: usd(520_000), total: 5000 })).toStrictEqual({ bankAmount: 5200, difference: 200 });
    });

    it("reads a zero-decimal currency without cents", () => {
        const yen = usd(150_000, { currency: "JPY" });
        expect(gap({ bank: yen, currency: "JPY", total: 120_000 })).toStrictEqual({
            bankAmount: 150_000,
            difference: 30_000,
        });
        expect(gap({ bank: yen, currency: "JPY", total: 150_000.4 })).toBeNull();
    });
});

describe("the bank account that files into a ledger account", () => {
    const linked = (asOf: number, filesInto: string | null, status = "active") => ({
        balance: { asOf, currency: "USD", currentMinor: 0 },
        filesInto,
        id: `bank-${asOf}`,
        status,
    });

    it("is none when no bank account files into it", () => {
        expect(linkedBankForAccount([linked(1000, "other")], "card")).toBeNull();
    });

    it("skips a link that needs signing in again", () => {
        expect(linkedBankForAccount([linked(1000, "card", "relink")], "card")).toBeNull();
    });

    it("takes the newest balance when several file into the same account", () => {
        const older = linked(1000, "card");
        const newer = linked(2000, "card");
        expect(linkedBankForAccount([older, newer], "card")).toStrictEqual({ account: newer, count: 2 });
    });
});
