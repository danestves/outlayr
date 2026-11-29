import { describe, expect, it } from "vite-plus/test";

import { bankBalanceGap, linkedBankForAccount } from "./bank-balance";

const usd = (currentMinor: number, extra: { asOf?: number; currency?: string } = {}) => ({
    asOf: extra.asOf ?? 1000,
    currency: extra.currency ?? "USD",
    currentMinor,
});

describe("the gap between the bank's balance and Outlayr's", () => {
    it("is nothing when the bank reports no balance", () => {
        expect(bankBalanceGap({ bank: null, computed: -1240.15, currency: "USD", pending: 0 })).toBeNull();
    });

    it("is nothing when the bank reports another currency", () => {
        const bank = usd(124_015, { currency: "EUR" });
        expect(bankBalanceGap({ bank, computed: -1240.15, currency: "USD", pending: 0 })).toBeNull();
    });

    it("is nothing when the two agree once rounded to minor units", () => {
        expect(bankBalanceGap({ bank: usd(124_015), computed: 1240.15000001, currency: "USD", pending: 0 })).toBeNull();
    });

    it("is nothing when a pending charge still in the ledger explains the gap", () => {
        expect(
            bankBalanceGap({ bank: usd(-100_000), computed: -1240.15, currency: "USD", pending: -240.15 })
        ).toBeNull();
    });

    it("is negative when a card owes the bank more than Outlayr says", () => {
        expect(bankBalanceGap({ bank: usd(-124_015), computed: -1000, currency: "USD", pending: 0 })).toStrictEqual({
            bankAmount: -1240.15,
            difference: -240.15,
        });
    });

    it("is positive when an asset holds more at the bank", () => {
        expect(bankBalanceGap({ bank: usd(520_000), computed: 5000, currency: "USD", pending: 0 })).toStrictEqual({
            bankAmount: 5200,
            difference: 200,
        });
    });

    it("reads a zero-decimal currency without cents", () => {
        const yen = usd(150_000, { currency: "JPY" });
        expect(bankBalanceGap({ bank: yen, computed: 120_000, currency: "JPY", pending: 0 })).toStrictEqual({
            bankAmount: 150_000,
            difference: 30_000,
        });
        expect(bankBalanceGap({ bank: yen, computed: 150_000.4, currency: "JPY", pending: 0 })).toBeNull();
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
        expect(linkedBankForAccount([newer, older], "card")).toBe(newer);
    });
});
