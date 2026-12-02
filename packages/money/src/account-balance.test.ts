import { describe, expect, it } from "vite-plus/test";

import { accountBalance, accountRowValues, clearedBalance } from "./account-balance";
import type { BalanceRowInput } from "./account-balance";
import { toCells } from "./currency-totals";
import { buildRateTable } from "./valuation";

const RATES = buildRateTable([]);
const ACCOUNT = { currency: "USD", initialBalance: 0 };
const DATE = new Date(Date.UTC(2026, 0, 15));
const DATE_KEY = "2026-01-15";

type Row = BalanceRowInput & { uncleared: boolean };

function row(amount: number, income: boolean, uncleared: boolean): Row {
    return { amount, amountUsd: amount, currency: "USD", dateKey: DATE_KEY, income, uncleared };
}

function balanceOf(rows: readonly Row[]): number {
    return accountBalance(ACCOUNT, toCells(rows.map((entry) => ({ ...entry, date: DATE }))), RATES).total;
}

function clearedOf(rows: readonly Row[]): number {
    return clearedBalance(balanceOf(rows), rows, accountRowValues(rows, ACCOUNT.currency, RATES));
}

describe("clearedBalance", () => {
    it("adds an uncleared expense back, so it asks the bank the cleared figure", () => {
        const rows = [row(1000, true, false), row(200, false, false), row(75, false, true)];
        // 725 is ledger balance; the bank has only posted the paycheck and the card, so 800 is cleared.
        expect(balanceOf(rows)).toBe(725);
        expect(clearedOf(rows)).toBe(800);
    });

    it("subtracts an uncleared income, with the same sign the balance gave it", () => {
        const rows = [row(200, false, false), row(500, true, true)];
        expect(balanceOf(rows)).toBe(300);
        expect(clearedOf(rows)).toBe(-200);
    });
});
