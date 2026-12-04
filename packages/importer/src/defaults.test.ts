import { deviceOffset } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { analyzeSnapshot } from "./analysis";
import { defaultChoices, keepModeCategories } from "./defaults";
import { buildImportPlan } from "./plan";
import type { ImportSnapshot, OutlayrLedgerState } from "./types";

const LEDGER: OutlayrLedgerState = {
    accounts: [],
    budgetCategoryIds: [],
    categories: [
        {
            color: null,
            customName: true,
            icon: null,
            id: "food",
            income: false,
            name: "食費",
            parentId: null,
            preset: null,
        },
        {
            color: null,
            customName: true,
            icon: null,
            id: "transport",
            income: false,
            name: "交通費",
            parentId: null,
            preset: null,
        },
    ],
    currency: "JPY",
    currencyChosen: true,
    entries: [],
    offsetAt: deviceOffset,
    presetLabel: (preset) => preset,
};

const SNAPSHOT: ImportSnapshot = {
    accounts: [],
    categories: [
        {
            income: false,
            limit: 8000,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: 0,
            removed: false,
            title: "食費",
            uid: "c-food",
        },
        {
            income: false,
            limit: 4000,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: 1,
            removed: false,
            title: "交通費",
            uid: "c-transport",
        },
    ],
    defaultCurrency: "JPY",
    entries: [],
    reminderCount: 0,
    removedEntryCount: 0,
    transfers: [],
    unreadRowCount: 0,
    version: 1,
};

describe(defaultChoices, () => {
    it("matches a Japanese category to its own row, not the first label that folds the same", () => {
        const choices = defaultChoices(SNAPSHOT, analyzeSnapshot(SNAPSHOT, LEDGER), LEDGER);
        expect(choices.categories["c-transport"]).toStrictEqual({ kind: "existing", categoryId: "transport" });
    });

    it("keeps two accounts whose titles differ only in case apart", () => {
        const account = (uid: string, title: string, position: number) => ({
            currency: "USD",
            hidden: false,
            mmColor: null,
            mmIcon: null,
            position,
            removed: false,
            storedBalance: 10,
            title,
            uid,
        });
        const snapshot: ImportSnapshot = {
            ...SNAPSHOT,
            accounts: [
                account("a-upper", "Efectivo", 0),
                account("a-lower", "efectivo", 1),
                account("a-same", "Efectivo", 2),
            ],
            defaultCurrency: "USD",
        };
        const ledger = { ...LEDGER, currency: "USD" };
        const { accounts } = defaultChoices(snapshot, analyzeSnapshot(snapshot, ledger), ledger);
        expect(accounts["a-upper"]?.kind).toBe("new");
        expect(accounts["a-lower"]?.kind).toBe("new");
        expect(accounts["a-same"]).toStrictEqual({ intoUid: "a-upper", kind: "merge" });
    });
});

const TREE_LEDGER: OutlayrLedgerState = {
    ...LEDGER,
    categories: [],
    currency: "USD",
    currencyChosen: false,
};

function entry(uid: string, day: string, amount: number, categoryUid: string) {
    return {
        accountAmount: null,
        accountUid: "a-wallet",
        amount,
        categoryUid,
        createdAt: new Date(`${day}T12:00:00`).getTime(),
        currency: "USD",
        day,
        defaultAmount: amount,
        income: false,
        note: uid,
        uid,
    };
}

const TREE: ImportSnapshot = {
    accounts: [
        {
            currency: "USD",
            hidden: false,
            mmColor: null,
            mmIcon: null,
            position: 0,
            removed: false,
            storedBalance: null,
            title: "Wallet",
            uid: "a-wallet",
        },
    ],
    categories: [
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: 0,
            removed: false,
            title: "Alimentación",
            uid: "p-food",
        },
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: "p-food",
            position: 1,
            removed: false,
            title: "Comer fuera",
            uid: "c-out",
        },
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: 2,
            removed: false,
            title: "Chucherías",
            uid: "p-snacks",
        },
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: "p-snacks",
            position: 3,
            removed: false,
            title: "Chocolates",
            uid: "c-choc",
        },
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: 4,
            removed: true,
            title: "Casa",
            uid: "p-home",
        },
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: "p-home",
            position: 5,
            removed: false,
            title: "Mantenimiento",
            uid: "c-maint",
        },
        {
            income: false,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: 6,
            removed: false,
            title: "Sin uso",
            uid: "p-unused",
        },
    ],
    defaultCurrency: "USD",
    entries: [
        entry("rial:1", "2026-01-05", 25, "c-out"),
        entry("rial:2", "2026-01-06", 10, "c-choc"),
        entry("rial:3", "2026-01-07", 40, "c-maint"),
    ],
    reminderCount: 0,
    removedEntryCount: 0,
    transfers: [],
    unreadRowCount: 0,
    version: 0,
};

describe("subcategories in default choices", () => {
    it("keeps a parent that only exists for its children, and nests each child under it", () => {
        const analysis = analyzeSnapshot(TREE, TREE_LEDGER);
        const choices = defaultChoices(TREE, analysis, TREE_LEDGER);
        expect(choices.categories["p-food"]).toStrictEqual({ kind: "preset", presetName: "Groceries" });
        expect(choices.categories["c-out"]).toStrictEqual({ kind: "sub", parent: { mmUid: "p-food" } });
        expect(choices.categories["p-snacks"]).toStrictEqual({ kind: "new" });
        expect(choices.categories["c-choc"]).toStrictEqual({ kind: "sub", parent: { mmUid: "p-snacks" } });
        expect(choices.categories["p-unused"]).toStrictEqual({ kind: "skip" });
    });

    it("falls back to normal matching when the parent was removed in the source app", () => {
        const analysis = analyzeSnapshot(TREE, TREE_LEDGER);
        const choices = defaultChoices(TREE, analysis, TREE_LEDGER);
        expect(choices.categories["c-maint"]).toStrictEqual({ kind: "new" });
        expect(choices.categories["p-home"]).toBeUndefined();
    });

    it("plans each child after its parent, nested under the parent's key", () => {
        const analysis = analyzeSnapshot(TREE, TREE_LEDGER);
        const plan = buildImportPlan(TREE, analysis, defaultChoices(TREE, analysis, TREE_LEDGER), TREE_LEDGER);
        const food = plan.categories.findIndex((category) => category.name === "Alimentación");
        const out = plan.categories.findIndex((category) => category.name === "Comer fuera");
        const snacks = plan.categories.findIndex((category) => category.name === "Chucherías");
        const chocolates = plan.categories.findIndex((category) => category.name === "Chocolates");
        expect(food).toBeGreaterThanOrEqual(0);
        expect(out).toBeGreaterThan(food);
        expect(plan.categories[out]?.parent).toStrictEqual({ key: plan.categories[food]?.key });
        expect(snacks).toBeGreaterThanOrEqual(0);
        expect(chocolates).toBeGreaterThan(snacks);
        expect(plan.categories[chocolates]?.parent).toStrictEqual({ key: plan.categories[snacks]?.key });
        expect(plan.entries.find((planned) => planned.note === "rial:1")?.categoryKey).toBe("mm:c-out");
    });

    it("keeps the tree in keep mode too", () => {
        const kept = keepModeCategories(TREE, analyzeSnapshot(TREE, TREE_LEDGER), TREE_LEDGER);
        expect(kept["c-choc"]).toStrictEqual({ kind: "sub", parent: { mmUid: "p-snacks" } });
        expect(kept["p-snacks"]).toStrictEqual({ kind: "new" });
        expect(kept["p-unused"]).toStrictEqual({ kind: "skip" });
    });
});
