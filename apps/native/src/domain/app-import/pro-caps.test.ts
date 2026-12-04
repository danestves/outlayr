import type { ImportPlan, OutlayrLedgerState, PlannedAccount } from "@outlayr/importer/types";
import { deviceOffset } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { presetLabel } from "@/data/categories-core";

import { importCapsPassed } from "./pro-caps";

const EMPTY: OutlayrLedgerState = {
    accounts: [],
    budgetCategoryIds: [],
    presetLabel: (preset) => presetLabel(preset),
    categories: [],
    currency: "USD",
    currencyChosen: false,
    entries: [],
    offsetAt: deviceOffset,
};

function account(name: string, currency: string, existingId: string | null = null): PlannedAccount {
    return {
        color: "#339475",
        currency,
        existingId,
        expectedBalance: null,
        icon: "Wallet01",
        initialBalance: 0,
        initialBalanceDate: new Date(2024, 0, 1),
        key: name,
        kind: "asset",
        name,
    };
}

function plan(accounts: PlannedAccount[], budgets = 0): ImportPlan {
    return {
        accounts,
        budgets: Array.from({ length: budgets }, (_, index) => ({ amount: 10, categoryKey: `mm:${index}` })),
        categories: [],
        entries: [],
        ledgerCurrency: null,
        transfers: [],
    };
}

describe("importCapsPassed", () => {
    it("names every free cap a large backup passes, and none for a small one", () => {
        const big = plan(
            [
                account("Cash", "USD"),
                account("Bank", "USD"),
                account("Card", "EUR"),
                account("Pesos", "COP"),
                account("Savings", "USD"),
            ],
            3
        );
        expect(importCapsPassed(big, EMPTY)).toStrictEqual([
            { cap: "accounts", count: 5, free: 4 },
            { cap: "budgets", count: 3, free: 2 },
            { cap: "currencies", count: 3, free: 2 },
        ]);
        expect(
            importCapsPassed(plan([account("Cash", "USD"), account("Bank", "USD"), account("Card", "USD")], 2), EMPTY)
        ).toStrictEqual([]);
    });

    it("counts what the ledger already holds, but never blocks an import that adds nothing to a cap", () => {
        const ledger: OutlayrLedgerState = {
            ...EMPTY,
            accounts: [
                { currency: "USD", id: "a1", kind: "asset", name: "Cash" },
                { currency: "EUR", id: "a2", kind: "asset", name: "Euros" },
                { currency: "GBP", id: "a3", kind: "asset", name: "Savings" },
                { currency: "USD", id: "p1", kind: "person", name: "Ana" },
            ],
        };
        expect(importCapsPassed(plan([account("Bank", "USD")]), ledger)).toStrictEqual([
            { cap: "accounts", count: 5, free: 4 },
        ]);
        expect(importCapsPassed(plan([account("Cash", "USD", "a1")]), ledger)).toStrictEqual([]);
    });

    it("holds installment apps to their own free cap", () => {
        const app = (name: string): PlannedAccount => ({ ...account(name, "USD"), kind: "liability" });
        expect(importCapsPassed(plan([app("Cashea"), app("Krece"), app("Lysto")]), EMPTY)).toStrictEqual([
            { cap: "installmentApps", count: 3, free: 2 },
        ]);
    });
});
