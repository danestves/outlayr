import { describe, expect, it } from "vite-plus/test";

import { analyzeSnapshot } from "./analysis";
import { buildImportPlan } from "./plan";
import type { MmAccount, MmCategory, MmChoices, MmEntry, MmSnapshot, OutlayrLedgerState } from "./types";

const LEDGER: OutlayrLedgerState = {
    accounts: [],
    budgetCategoryIds: [],
    categories: [],
    currency: "USD",
    currencyChosen: true,
    entries: [],
    presetLabel: (preset) => preset,
};

function category(uid: string, title: string, position: number, parentUid: string | null): MmCategory {
    return {
        income: false,
        limit: null,
        mmColor: null,
        mmIcon: null,
        parentUid,
        position,
        removed: false,
        title,
        uid,
    };
}

const SNAPSHOT: MmSnapshot = {
    accounts: [],
    categories: [
        category("casa", "Casa", 0, null),
        category("casa-otros", "Otros", 1, "casa"),
        category("transporte", "Transporte", 2, null),
        category("transporte-otros", "Otros", 3, "transporte"),
    ],
    defaultCurrency: "USD",
    entries: [],
    reminderCount: 0,
    removedEntryCount: 0,
    transfers: [],
    unreadRowCount: 0,
    version: 0,
};

const CHOICES: MmChoices = {
    accounts: {},
    budgets: {},
    categories: {
        casa: { kind: "new" },
        "casa-otros": { kind: "sub", parent: { mmUid: "casa" } },
        transporte: { kind: "new" },
        "transporte-otros": { kind: "sub", parent: { mmUid: "transporte" } },
    },
    categoryMode: "keep",
    matchBalances: {},
    pairsAsTransfers: false,
    start: { kind: "all" },
    uncategorized: "leave",
};

function account(uid: string, title: string, storedBalance: number | null): MmAccount {
    return {
        currency: "USD",
        hidden: false,
        mmColor: null,
        mmIcon: null,
        position: 0,
        removed: false,
        storedBalance,
        title,
        uid,
    };
}

function incomeEntry(uid: string, accountUid: string, amount: number): MmEntry {
    return {
        accountAmount: null,
        accountUid,
        amount,
        categoryUid: null,
        createdAt: 0,
        currency: "USD",
        day: "2026-01-05",
        defaultAmount: amount,
        income: true,
        note: "",
        uid,
    };
}

describe(buildImportPlan, () => {
    it("gives subcategories with one title under different parents distinct names", () => {
        const analysis = analyzeSnapshot(SNAPSHOT, LEDGER);
        const plan = buildImportPlan(SNAPSHOT, analysis, CHOICES, LEDGER);
        const names = plan.categories.filter((row) => !row.income).map((row) => row.name);

        expect(names).toStrictEqual(["Casa", "Otros", "Transporte", "Otros (Transporte)"]);
    });

    it("lands a merged account with no stored balance on the stated total", () => {
        const snapshot: MmSnapshot = {
            ...SNAPSHOT,
            accounts: [account("source", "Source", null), account("target", "Target", 120)],
            categories: [],
            entries: [incomeEntry("e1", "source", 50)],
        };
        const choices: MmChoices = {
            ...CHOICES,
            accounts: {
                source: { kind: "merge", intoUid: "target" },
                target: { kind: "new", accountKind: "asset" },
            },
            categories: {},
            matchBalances: { target: true },
        };
        const analysis = analyzeSnapshot(snapshot, LEDGER);
        const plan = buildImportPlan(snapshot, analysis, choices, LEDGER);
        const target = plan.accounts.find((row) => row.key === "target");

        expect(target?.expectedBalance).toBe(120);
        expect(target?.initialBalance).toBe(70);
    });

    it("leaves a merged account at zero when balance matching is off", () => {
        const snapshot: MmSnapshot = {
            ...SNAPSHOT,
            accounts: [account("source", "Source", null), account("target", "Target", 120)],
            categories: [],
            entries: [incomeEntry("e1", "source", 50)],
        };
        const choices: MmChoices = {
            ...CHOICES,
            accounts: {
                source: { kind: "merge", intoUid: "target" },
                target: { kind: "new", accountKind: "asset" },
            },
            categories: {},
            matchBalances: { target: false },
        };
        const analysis = analyzeSnapshot(snapshot, LEDGER);
        const plan = buildImportPlan(snapshot, analysis, choices, LEDGER);
        const target = plan.accounts.find((row) => row.key === "target");

        expect(target?.initialBalance).toBe(0);
    });
});
