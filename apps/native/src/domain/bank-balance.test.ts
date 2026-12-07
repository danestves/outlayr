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
        filedSeq: null,
        linkedCount: 1,
        pendingIds: [],
        rows: [],
        syncedThrough: 0,
        total: -1000,
        transactionsAsOf: 1000,
        transferLegs: [],
        transferLegsComplete: true,
        ...overrides,
    });

describe("the gap between the bank's balance and Outlayr's", () => {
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
                rows: [{ date: 2000, foreign: false, localId: "later", signed: -240.15 }],
                total: -1240.15,
            })
        ).toBeNull();
    });

    it("is nothing when a pending charge the snapshot covers explains the gap", () => {
        expect(
            gap({
                bank: usd(-100_000),
                pendingIds: ["pending"],
                rows: [{ date: 500, foreign: false, localId: "pending", signed: -240.15 }],
                total: -1240.15,
            })
        ).toBeNull();
    });

    it("counts a split expense's loan as pending with it", () => {
        expect(
            gap({
                bank: usd(-100_000),
                pendingIds: ["dinner"],
                rows: [
                    { date: 500, foreign: false, localId: "dinner", signed: -20 },
                    { date: 500, foreign: false, localId: "dinner loan", signed: -40, splitForId: "dinner" },
                ],
                total: -1060,
            })
        ).toBeNull();
    });

    it("does not offset a pending charge dated after the snapshot twice", () => {
        expect(
            gap({
                bank: usd(-100_000),
                pendingIds: ["pending"],
                rows: [{ date: 2000, foreign: false, localId: "pending", signed: -240.15 }],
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
            gap({
                bank: usd(-100_000),
                rows: [{ date: 2000, foreign: false, localId: "later", signed: null }],
                total: -1240.15,
            })
        ).toBeNull();
        expect(gap({ rows: [{ date: 500, foreign: false, localId: "earlier", signed: null }] })).toBeNull();
    });

    it("is nothing while the device's copy trails the rows the pull filed", () => {
        expect(gap({ filedSeq: 12, syncedThrough: 11 })).toBeNull();
        expect(gap({ filedSeq: 12, syncedThrough: 12 })).not.toBeNull();
        expect(gap({ filedSeq: null, syncedThrough: 0 })).not.toBeNull();
    });

    it("is nothing when a row after the snapshot is in another currency", () => {
        expect(
            gap({
                bank: usd(-100_000),
                rows: [{ date: 2000, foreign: true, localId: "later", signed: -240.15 }],
                total: -1000,
            })
        ).toBeNull();
    });

    it("closes the gap once an adjustment dated at the snapshot is booked", () => {
        const difference = gap()?.difference ?? 0;
        expect(difference).not.toBe(0);
        expect(
            gap({
                rows: [{ date: 1000, foreign: false, localId: "adjustment", signed: difference }],
                total: -1000 + difference,
            })
        ).toBeNull();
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

    it("places a transfer leg at the bank's own date while the row still carries the converted date", () => {
        const transfer = { convertedDate: 500, foreign: false, localId: "transfer", signed: -240.15 };
        // The bank posted the leg after the snapshot, so the row stays out of the ledger's snapshot figure.
        expect(
            gap({
                bank: usd(-100_000),
                rows: [{ ...transfer, date: 500 }],
                total: -1240.15,
                transferLegs: [{ convertedDate: 500, date: 2000, transferId: "transfer" }],
            })
        ).toBeNull();
        // The reverse: the ledger dated the row after the snapshot, but the bank posted it before.
        expect(
            gap({
                bank: usd(-100_000),
                rows: [{ ...transfer, date: 2000 }],
                total: -1240.15,
                transferLegs: [{ convertedDate: 2000, date: 500, transferId: "transfer" }],
            })
        ).toStrictEqual({ bankAmount: -1000, difference: 240.15 });
    });

    it("is nothing when the leg list may be missing one", () => {
        expect(gap({ transferLegsComplete: false })).toBeNull();
        expect(gap({ transferLegsComplete: true })).not.toBeNull();
    });

    it("refuses a moved transfer whose dates disagree about the snapshot", () => {
        const moved = { convertedDate: 400, foreign: false, localId: "transfer", signed: -240.15 };
        // The bank posted the leg before the snapshot but the transfer now sits after it: neither date can place it.
        expect(
            gap({
                bank: usd(-100_000),
                rows: [{ ...moved, date: 2000 }],
                total: -1240.15,
                transferLegs: [{ convertedDate: 400, date: 500, transferId: "transfer" }],
            })
        ).toBeNull();
        // Moved, but both dates stay on the same side, so the row's own date is the safe placement.
        expect(
            gap({
                bank: usd(-100_000),
                rows: [{ ...moved, date: 2000 }],
                total: -1000,
                transferLegs: [{ convertedDate: 400, date: 1500, transferId: "transfer" }],
            })
        ).toStrictEqual({ bankAmount: -1000, difference: -240.15 });
    });

    it("reads a leg posted eight days before the snapshot once the transfer moved after it", () => {
        const day = 86_400_000;
        const asOf = 10 * day;
        const moved = { convertedDate: 2 * day, foreign: false, localId: "transfer", signed: -240.15 };
        // The old overview dropped legs older than a week, so this row looked unmoved and reported a false gap.
        expect(
            gap({
                bank: usd(-100_000, { asOf }),
                rows: [{ ...moved, date: asOf + day }],
                total: -1240.15,
                transactionsAsOf: asOf,
                transferLegs: [{ convertedDate: 2 * day, date: asOf - 8 * day, transferId: "transfer" }],
            })
        ).toBeNull();
    });
});

describe("the bank account that files into a ledger account", () => {
    const linked = (asOf: number, filesInto: string | null, status = "active") => ({
        balance: { asOf, currency: "USD", currentMinor: 0 },
        filesInto,
        id: `bank-${asOf}`,
        status,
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
