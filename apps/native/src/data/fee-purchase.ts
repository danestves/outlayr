import { roundMoney } from "@outlayr/money/round";

const USD_DECIMALS = 6;

interface FrozenAmount {
    amount: number;
    amountUsd?: number | null;
    exchangeRate?: number | null;
}

/** The stored rate first: scaling a small share's rounded USD would multiply its rounding. */
export function usdAtEntryRate(entry: FrozenAmount, amount: number): number | null {
    const amountUsd = entry.amountUsd ?? null;
    if (amountUsd === null || entry.amount === 0 || entry.amount === amount) {
        return amountUsd;
    }
    const usd = entry.exchangeRate == null ? (amountUsd * amount) / entry.amount : amount / entry.exchangeRate;
    return roundMoney(usd, USD_DECIMALS);
}

/** A percent fee is charged on what the card paid, not on the share the split left on the row. */
export function feePurchase<T extends FrozenAmount>(purchase: T, paidTotal: number | undefined) {
    if (paidTotal === undefined || paidTotal === purchase.amount) {
        return purchase;
    }
    return { ...purchase, amount: paidTotal, amountUsd: usdAtEntryRate(purchase, paidTotal) };
}
