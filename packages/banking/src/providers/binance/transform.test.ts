import * as Option from "effect/Option";
import { describe, expect, it } from "vite-plus/test";

import type { Deposit, FiatPayment, P2POrder, PayTransaction, Withdrawal } from "./api";
import { decodeFiatPayments } from "./api";
import {
    balancesFrom,
    binanceInstant,
    depositTransactions,
    fiatTransactions,
    p2pTransactions,
    payTransactions,
    toMinorUnits,
    withdrawalTransactions,
} from "./transform";

const OWNER = "link-1:4242";
const AT = 1_800_000_000_000;

const order = (overrides: Partial<P2POrder> = {}): P2POrder => ({
    amount: "10",
    asset: "USDT",
    createTime: AT,
    fiatSymbol: "Bs",
    orderNumber: "order-1",
    orderStatus: "COMPLETED",
    payMethodName: "Pago Móvil",
    totalPrice: "100.50",
    tradeType: "BUY",
    ...overrides,
});

const pay = (overrides: Partial<PayTransaction> = {}): PayTransaction => ({
    amount: "-5",
    currency: "USDT",
    transactionId: "pay-1",
    transactionTime: AT,
    ...overrides,
});

const deposit = (overrides: Partial<Deposit> = {}): Deposit => ({
    amount: "12.34",
    coin: "USDT",
    id: "dep-1",
    insertTime: AT,
    network: "TRX",
    status: 1,
    ...overrides,
});

const withdrawal = (overrides: Partial<Withdrawal> = {}): Withdrawal => ({
    amount: "8.5",
    applyTime: "2026-12-04 10:20:30",
    coin: "USDC",
    id: "wd-1",
    network: "ETH",
    status: 6,
    transactionFee: "0.5",
    ...overrides,
});

const fiat = (overrides: Partial<FiatPayment> = {}): FiatPayment => ({
    createTime: AT,
    cryptoCurrency: "USDT",
    fiatCurrency: "VES",
    obtainAmount: "10.25",
    orderNo: "fiat-1",
    sourceAmount: "1000",
    status: "Completed",
    ...overrides,
});

describe("toMinorUnits", () => {
    it("adds decimal strings without float error", () => {
        expect(toMinorUnits("0.1", "USDT") + toMinorUnits("0.2", "USDT")).toBe(30);
    });

    it("rounds half away from zero at the currency's scale", () => {
        expect(toMinorUnits("1.23456789", "USDT")).toBe(123);
        expect(toMinorUnits("0.005", "USDT")).toBe(1);
        expect(toMinorUnits("-0.005", "USDT")).toBe(-1);
    });
});

describe("p2pTransactions", () => {
    it("signs a buy in and a sell out", () => {
        const [buy] = p2pTransactions([order({ orderNumber: "buy" })], OWNER);
        const [sell] = p2pTransactions([order({ orderNumber: "sell", tradeType: "SELL" })], OWNER);

        expect(buy?.amountMinor).toBe(1000);
        expect(sell?.amountMinor).toBe(-1000);
        expect(buy?.id).toBe("p2p:buy");
        expect(sell?.id).toBe("p2p:sell");
        expect(buy?.accountId).toBe("link-1:4242:USDT");
    });

    it("adds the commission as its own negative row", () => {
        const txs = p2pTransactions([order({ takerCommission: "0.05" })], OWNER);

        expect(txs).toHaveLength(2);
        expect(txs[1]).toMatchObject({
            amountMinor: -5,
            description: "P2P fee",
            id: "p2p:order-1:fee",
        });
    });

    it("falls back to the legacy commission when the taker commission is zero", () => {
        const txs = p2pTransactions([order({ commission: "0.07", takerCommission: "0" })], OWNER);

        expect(txs[1]).toMatchObject({ amountMinor: -7, id: "p2p:order-1:fee" });
    });

    it("skips orders that never completed", () => {
        expect(p2pTransactions([order({ orderStatus: "CANCELLED" })], OWNER)).toStrictEqual([]);
        expect(p2pTransactions([order({ orderStatus: "CANCELLED_BY_SYSTEM" })], OWNER)).toStrictEqual([]);
    });

    it("drops assets that are not dollar-pegged", () => {
        expect(p2pTransactions([order({ asset: "BTC" })], OWNER)).toStrictEqual([]);
    });
});

describe("payTransactions", () => {
    it("splits a multi-asset row with one id per leg", () => {
        const txs = payTransactions(
            [
                pay({
                    fundsDetail: [
                        { amount: "5", currency: "USDT" },
                        { amount: "3", currency: "USDC" },
                    ],
                }),
            ],
            OWNER
        );

        expect(txs.map((tx) => tx.id)).toStrictEqual(["pay:pay-1:USDT", "pay:pay-1:USDC"]);
        expect(txs.map((tx) => tx.amountMinor)).toStrictEqual([-500, -300]);
    });

    it("sums two legs in one currency before assigning the id", () => {
        const txs = payTransactions(
            [
                pay({
                    fundsDetail: [
                        { amount: "2.5", currency: "USDT" },
                        { amount: "1.25", currency: "USDT" },
                    ],
                }),
            ],
            OWNER
        );

        expect(txs).toHaveLength(1);
        expect(txs[0]).toMatchObject({ amountMinor: -375, id: "pay:pay-1:USDT" });
    });

    it("uses the counterparty name without leaking contact details", () => {
        const row = {
            ...pay(),
            receiverInfo: {
                email: "person@example.com",
                name: "Ana",
                phoneNumber: "+58 412 000 0000",
            },
        };
        const [tx] = payTransactions([row], OWNER);

        expect(tx?.description).toBe("Ana");
        expect(tx?.description).not.toContain("person@example.com");
        expect(tx?.description).not.toContain("412");
    });
});

describe("depositTransactions", () => {
    it("maps posted, pending and void statuses", () => {
        const [posted] = depositTransactions([deposit({ completeTime: AT + 1000, status: 1 })], OWNER);
        const [pendingSix] = depositTransactions([deposit({ id: "dep-2", status: 6 })], OWNER);
        const [pending] = depositTransactions([deposit({ id: "dep-3", status: 0 })], OWNER);
        const [voided] = depositTransactions([deposit({ id: "dep-4", status: 2 })], OWNER);
        const [voidedLate] = depositTransactions([deposit({ id: "dep-5", status: 7 })], OWNER);

        expect(posted).toMatchObject({ amountMinor: 1234, postedAt: AT + 1000, status: "posted" });
        expect(pendingSix?.status).toBe("pending");
        expect(pending).toMatchObject({ id: "dep:dep-3", status: "pending" });
        expect(pending?.postedAt).toBeUndefined();
        expect(voided?.status).toBe("void");
        expect(voidedLate?.status).toBe("void");
    });

    it("voids a deposit that was pending under the same id", () => {
        const [pending] = depositTransactions([deposit({ status: 6 })], OWNER);
        const [voided] = depositTransactions([deposit({ status: 2 })], OWNER);

        expect(pending?.status).toBe("pending");
        expect(voided?.status).toBe("void");
        expect(voided?.id).toBe(pending?.id);
    });

    it("drops coins outside USDT and USDC", () => {
        expect(depositTransactions([deposit({ coin: "FDUSD" })], OWNER)).toStrictEqual([]);
        expect(depositTransactions([deposit({ coin: "USD" })], OWNER)).toStrictEqual([]);
    });
});

describe("withdrawalTransactions", () => {
    it("maps every status band and reads Binance's UTC time", () => {
        const [posted] = withdrawalTransactions(
            [withdrawal({ completeTime: "2026-12-04 10:25:00", status: 6 })],
            OWNER
        );
        const [pending] = withdrawalTransactions([withdrawal({ id: "wd-2", status: 2 })], OWNER);
        const [voided] = withdrawalTransactions([withdrawal({ id: "wd-3", status: 3 })], OWNER);

        expect(posted?.amountMinor).toBe(-850);
        expect(posted?.status).toBe("posted");
        expect(posted?.transactedAt).toBe(Date.UTC(2026, 11, 4, 10, 20, 30));
        expect(posted?.postedAt).toBe(Date.UTC(2026, 11, 4, 10, 25, 0));
        expect(pending?.status).toBe("pending");
        expect(voided?.status).toBe("void");
        expect(voided?.amountMinor).toBe(-850);
    });

    it("adds the network fee with the same status", () => {
        const txs = withdrawalTransactions([withdrawal()], OWNER);

        expect(txs).toHaveLength(2);
        expect(txs[1]).toMatchObject({
            amountMinor: -50,
            description: "Network fee · ETH",
            id: "wd:wd-1:fee",
            status: "posted",
        });
    });

    it("describes an old withdrawal that has no network", () => {
        const txs = withdrawalTransactions([withdrawal({ network: undefined })], OWNER);

        expect(txs[0]?.description).toBe("Withdrawal");
        expect(txs[1]?.description).toBe("Network fee");
    });

    it("parses timestamps as UTC", () => {
        expect(binanceInstant("2026-01-02 03:04:05")).toBe(Date.UTC(2026, 0, 2, 3, 4, 5));
    });
});

describe("fiatTransactions", () => {
    it("treats a missing data field as an empty list", () => {
        const decoded = decodeFiatPayments({ code: "000000", message: "", success: true });

        expect(Option.isSome(decoded)).toBeTruthy();
        expect(fiatTransactions(Option.getOrThrow(decoded).data ?? [], OWNER)).toStrictEqual([]);
    });

    it("maps statuses and keeps the bought amount positive", () => {
        const [posted] = fiatTransactions([fiat()], OWNER);
        const [pending] = fiatTransactions([fiat({ orderNo: "fiat-2", status: "Processing" })], OWNER);
        const [refunded] = fiatTransactions([fiat({ orderNo: "fiat-3", status: "Refunded" })], OWNER);

        expect(posted).toMatchObject({
            amountMinor: 1025,
            description: "Card buy · VES 1000",
            id: "fiat:fiat-1",
            status: "posted",
        });
        expect(pending?.status).toBe("pending");
        expect(refunded?.status).toBe("void");
    });

    it("drops a crypto asset outside USDT and USDC", () => {
        expect(fiatTransactions([fiat({ cryptoCurrency: "BTC" })], OWNER)).toStrictEqual([]);
    });
});

describe("balancesFrom", () => {
    it("adds spot and funding balances exactly", () => {
        const balances = balancesFrom(
            { balances: [{ asset: "USDT", free: "10.1", locked: "0.2" }], uid: 1 },
            [{ asset: "USDT", free: "1.1", freeze: "0.3", locked: "0.4" }],
            AT
        );

        expect(balances).toStrictEqual([{ asOf: AT, currency: "USDT", currentMinor: 1210 }]);
    });

    it("rounds the exact sum once, not each row", () => {
        const balances = balancesFrom(
            { balances: [{ asset: "USDT", free: "0.005", locked: "0" }], uid: 1 },
            [{ asset: "USDT", free: "0.005", locked: "0" }],
            AT
        );

        expect(balances).toStrictEqual([{ asOf: AT, currency: "USDT", currentMinor: 1 }]);
    });

    it("skips unsupported assets", () => {
        expect(
            balancesFrom(
                { balances: [{ asset: "BTC", free: "1", locked: "0" }], uid: 1 },
                [{ asset: "ETH", free: "1", locked: "0" }],
                AT
            )
        ).toStrictEqual([]);
    });
});
