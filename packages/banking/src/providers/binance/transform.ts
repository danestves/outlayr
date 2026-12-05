import { decimalsFor, isUsdPegged } from "@outlayr/money/currency";
import type { UsdPeggedCode } from "@outlayr/money/currency";

import type {
    BankAccount,
    BankAccountStatus,
    BankBalance,
    BankTransaction,
    BankTransactionStatus,
} from "../../provider";
import type { BinanceAccount, Deposit, FiatPayment, FundingAsset, P2POrder, PayTransaction, Withdrawal } from "./api";

const DECIMAL = /^-?\d+(?:\.\d+)?$/;

const ABSOLUTE = (value: string) => (value.startsWith("-") ? value.slice(1) : value);

interface ExactDecimal {
    readonly scale: number;
    readonly units: bigint;
}

const decimalOf = (value: string): ExactDecimal => {
    if (!DECIMAL.test(value)) {
        throw new TypeError(`Not a decimal amount: ${value}`);
    }
    const negative = value.startsWith("-");
    const unsigned = ABSOLUTE(value);
    const [whole = "0", fraction = ""] = unsigned.split(".");
    const units = BigInt(`${whole}${fraction}` === "" ? "0" : `${whole}${fraction}`);
    return { scale: fraction.length, units: negative ? -units : units };
};

const addExact = (left: ExactDecimal, right: ExactDecimal): ExactDecimal => {
    const scale = Math.max(left.scale, right.scale);
    const units = left.units * 10n ** BigInt(scale - left.scale) + right.units * 10n ** BigInt(scale - right.scale);
    return { scale, units };
};

// The exact sum is rounded once, half away from zero, before any float touches it.
const exactToMinor = (value: ExactDecimal, currency: string): number => {
    const negative = value.units < 0n;
    let amount = negative ? -value.units : value.units;
    const decimals = decimalsFor(currency);
    if (value.scale > decimals) {
        const divisor = 10n ** BigInt(value.scale - decimals);
        const remainder = amount % divisor;
        amount /= divisor;
        if (remainder * 2n >= divisor) {
            amount += 1n;
        }
    } else if (value.scale < decimals) {
        amount *= 10n ** BigInt(decimals - value.scale);
    }
    return Number(negative ? -amount : amount);
};

export const toMinorUnits = (value: string, currency: string): number => exactToMinor(decimalOf(value), currency);

const accountIdFor = (owner: string, asset: UsdPeggedCode) => `${owner}:${asset}`;

export const assetAccount = ({
    asset,
    balance,
    connection,
    owner,
    status,
}: {
    readonly asset: UsdPeggedCode;
    readonly balance: BankBalance | null;
    readonly connection: string;
    readonly owner: string;
    readonly status: BankAccountStatus;
}): BankAccount => ({
    balance,
    balances: true,
    connection,
    currency: asset,
    id: accountIdFor(owner, asset),
    institution: "Binance",
    kind: "cash",
    last4: null,
    name: `Binance ${asset}`,
    status,
});

export const balancesFrom = (
    account: BinanceAccount | null,
    funding: readonly FundingAsset[],
    asOf: number
): BankBalance[] => {
    const totals = new Map<UsdPeggedCode, ExactDecimal>();
    const add = (asset: string, value: string) => {
        if (!isUsdPegged(asset)) {
            return;
        }
        const parsed = decimalOf(value);
        const total = totals.get(asset);
        totals.set(asset, total === undefined ? parsed : addExact(total, parsed));
    };
    for (const row of account?.balances ?? []) {
        add(row.asset, row.free);
        add(row.asset, row.locked);
    }
    for (const row of funding) {
        add(row.asset, row.free);
        add(row.asset, row.locked);
        add(row.asset, row.freeze ?? "0");
    }
    return [...totals.entries()].map(([currency, total]) => ({
        asOf,
        currency,
        currentMinor: exactToMinor(total, currency),
    }));
};

const transaction = ({
    amountMinor,
    currency,
    description,
    id,
    owner,
    postedAt,
    status,
    transactedAt,
}: {
    readonly amountMinor: number;
    readonly currency: UsdPeggedCode;
    readonly description: string;
    readonly id: string;
    readonly owner: string;
    readonly postedAt?: number;
    readonly status: BankTransactionStatus;
    readonly transactedAt: number;
}): BankTransaction => {
    const base = {
        accountId: accountIdFor(owner, currency),
        amountMinor,
        currency,
        description,
        id,
        status,
        transactedAt,
    };
    return postedAt === undefined ? base : { ...base, postedAt };
};

export const p2pTransactions = (rows: readonly P2POrder[], owner: string): BankTransaction[] => {
    const txs: BankTransaction[] = [];
    for (const row of rows) {
        if (row.orderStatus !== "COMPLETED" || !isUsdPegged(row.asset)) {
            continue;
        }
        const currency = row.asset;
        const amountMinor = toMinorUnits(row.amount, currency) * (row.tradeType === "SELL" ? -1 : 1);
        txs.push(
            transaction({
                amountMinor,
                currency,
                description: `P2P · ${row.fiatSymbol} ${row.totalPrice} · ${row.payMethodName ?? ""}`,
                id: `p2p:${row.orderNumber}`,
                owner,
                postedAt: row.createTime,
                status: "posted",
                transactedAt: row.createTime,
            })
        );
        const commissionMinor = (value: string | undefined) =>
            value === undefined ? 0 : Math.abs(toMinorUnits(value, currency));
        const taker = commissionMinor(row.takerCommission);
        const fee = taker > 0 ? taker : commissionMinor(row.commission);
        if (fee > 0) {
            txs.push(
                transaction({
                    amountMinor: -fee,
                    currency,
                    description: "P2P fee",
                    id: `p2p:${row.orderNumber}:fee`,
                    owner,
                    postedAt: row.createTime,
                    status: "posted",
                    transactedAt: row.createTime,
                })
            );
        }
    }
    return txs;
};

const payDescription = (row: PayTransaction, outgoing: boolean) => {
    const name = (outgoing ? row.receiverInfo?.name : row.payerInfo?.name)?.trim() ?? "";
    if (name !== "") {
        return name;
    }
    const note = row.note?.trim() ?? "";
    return note === "" ? "Binance Pay" : note;
};

export const payTransactions = (rows: readonly PayTransaction[], owner: string): BankTransaction[] => {
    const txs: BankTransaction[] = [];
    for (const row of rows) {
        const outgoing = row.amount.startsWith("-");
        const sign = outgoing ? -1 : 1;
        const description = payDescription(row, outgoing);
        const legs =
            row.fundsDetail === undefined || row.fundsDetail.length === 0
                ? [{ amount: row.amount, currency: row.currency }]
                : row.fundsDetail;
        const totals = new Map<UsdPeggedCode, ExactDecimal>();
        for (const leg of legs) {
            if (!isUsdPegged(leg.currency)) {
                continue;
            }
            const parsed = decimalOf(leg.amount);
            const total = totals.get(leg.currency);
            totals.set(leg.currency, total === undefined ? parsed : addExact(total, parsed));
        }
        for (const [currency, total] of totals) {
            txs.push(
                transaction({
                    amountMinor: Math.abs(exactToMinor(total, currency)) * sign,
                    currency,
                    description,
                    id: `pay:${row.transactionId}:${currency}`,
                    owner,
                    postedAt: row.transactionTime,
                    status: "posted",
                    transactedAt: row.transactionTime,
                })
            );
        }
    }
    return txs;
};

const depositStatus = (status: number): BankTransactionStatus | null => {
    if (status === 1) {
        return "posted";
    }
    if (status === 0 || status === 6 || status === 8) {
        return "pending";
    }
    return status === 2 || status === 7 ? "void" : null;
};

export const depositTransactions = (rows: readonly Deposit[], owner: string): BankTransaction[] => {
    const txs: BankTransaction[] = [];
    for (const row of rows) {
        const status = depositStatus(row.status);
        if (status === null || !isUsdPegged(row.coin)) {
            continue;
        }
        txs.push(
            transaction({
                amountMinor: Math.abs(toMinorUnits(row.amount, row.coin)),
                currency: row.coin,
                description: row.network === undefined ? "Deposit" : `Deposit · ${row.network}`,
                id: `dep:${row.id}`,
                owner,
                postedAt: status === "posted" ? row.completeTime : undefined,
                status,
                transactedAt: row.insertTime,
            })
        );
    }
    return txs;
};

// Binance sends withdrawal times as `YYYY-MM-DD HH:mm:ss` in UTC, which Date.parse reads as local on some engines.
export const binanceInstant = (value: string): number | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(value.trim());
    if (match === null) {
        return null;
    }
    const [, year, month, day, hour, minute, second] = match;
    if (
        year === undefined ||
        month === undefined ||
        day === undefined ||
        hour === undefined ||
        minute === undefined ||
        second === undefined
    ) {
        return null;
    }
    return Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
};

const withdrawalStatus = (status: number): BankTransactionStatus | null => {
    if (status === 6) {
        return "posted";
    }
    if (status === 0 || status === 2 || status === 4) {
        return "pending";
    }
    if (status === 1 || status === 3 || status === 5) {
        return "void";
    }
    return null;
};

export const withdrawalTransactions = (rows: readonly Withdrawal[], owner: string): BankTransaction[] => {
    const txs: BankTransaction[] = [];
    for (const row of rows) {
        const status = withdrawalStatus(row.status);
        const transactedAt = binanceInstant(row.applyTime);
        if (status === null || transactedAt === null || !isUsdPegged(row.coin)) {
            continue;
        }
        const postedAt =
            status === "posted" && row.completeTime !== undefined ? binanceInstant(row.completeTime) : null;
        txs.push(
            transaction({
                amountMinor: -Math.abs(toMinorUnits(row.amount, row.coin)),
                currency: row.coin,
                description: row.network === undefined ? "Withdrawal" : `Withdrawal · ${row.network}`,
                id: `wd:${row.id}`,
                owner,
                postedAt: postedAt ?? undefined,
                status,
                transactedAt,
            })
        );
        const fee = Math.abs(toMinorUnits(row.transactionFee ?? "0", row.coin));
        if (fee > 0) {
            txs.push(
                transaction({
                    amountMinor: -fee,
                    currency: row.coin,
                    description: row.network === undefined ? "Network fee" : `Network fee · ${row.network}`,
                    id: `wd:${row.id}:fee`,
                    owner,
                    postedAt: postedAt ?? undefined,
                    status,
                    transactedAt,
                })
            );
        }
    }
    return txs;
};

const fiatStatus = (status: string): BankTransactionStatus | null => {
    if (status === "Completed") {
        return "posted";
    }
    if (status === "Processing") {
        return "pending";
    }
    return status === "Failed" || status === "Refunded" ? "void" : null;
};

export const fiatTransactions = (rows: readonly FiatPayment[], owner: string): BankTransaction[] => {
    const txs: BankTransaction[] = [];
    for (const row of rows) {
        const status = fiatStatus(row.status);
        if (status === null || !isUsdPegged(row.cryptoCurrency)) {
            continue;
        }
        txs.push(
            transaction({
                amountMinor: Math.abs(toMinorUnits(row.obtainAmount, row.cryptoCurrency)),
                currency: row.cryptoCurrency,
                description: `Card buy · ${row.fiatCurrency} ${row.sourceAmount}`,
                id: `fiat:${row.orderNo}`,
                owner,
                postedAt: status === "posted" ? row.updateTime : undefined,
                status,
                transactedAt: row.createTime,
            })
        );
    }
    return txs;
};
