import { deviceOffset } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { analyzeSnapshot } from "../analysis";
import { defaultChoices } from "../defaults";
import { buildImportPlan } from "../plan";
import type {
    SourceAccount,
    SourceCategory,
    ImportChoices,
    SourceEntry,
    ImportSnapshot,
    OutlayrLedgerState,
} from "../types";
import { readRialExport } from "./rial";

const LEDGER: OutlayrLedgerState = {
    accounts: [],
    budgetCategoryIds: [],
    categories: [],
    currency: "USD",
    currencyChosen: true,
    entries: [],
    offsetAt: deviceOffset,
    presetLabel: (preset) => preset,
};

function category(uid: string, title: string, position: number, parentUid: string | null): SourceCategory {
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

const SNAPSHOT: ImportSnapshot = {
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

const CHOICES: ImportChoices = {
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

function account(uid: string, title: string, storedBalance: number | null): SourceAccount {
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

function incomeEntry(uid: string, accountUid: string, amount: number): SourceEntry {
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
        const snapshot: ImportSnapshot = {
            ...SNAPSHOT,
            accounts: [account("source", "Source", null), account("target", "Target", 120)],
            categories: [],
            entries: [incomeEntry("e1", "source", 50)],
        };
        const choices: ImportChoices = {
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
        const snapshot: ImportSnapshot = {
            ...SNAPSHOT,
            accounts: [account("source", "Source", null), account("target", "Target", 120)],
            categories: [],
            entries: [incomeEntry("e1", "source", 50)],
        };
        const choices: ImportChoices = {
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

    it("keeps by default an account that only receives transfers, so the transfer lands as one", () => {
        const reading = readRialExport(
            [
                "Fecha,Hora,Tipo,Categoría,Subcategoría,Descripción,Cuenta,Monto (Bs),Monto (USD),Compartido,Tu parte (Bs),Tu parte (USD),Tasa,Moneda,Comprobante",
                "2026-03-01,08:00,Egreso,Casa,,Gas,Banco,730.00,,No,730.00,,365.00,VES,",
                "2026-03-02,12:00,Transferencia,,,Ahorro,Banco,3650.00,,No,3650.00,,365.00,VES,",
                "2026-03-02,12:00,Transferencia,,,Ahorro,Billetera,,10.00,No,,10.00,365.00,USD,",
            ].join("\n")
        );
        if (!reading.ok) {
            throw new Error(reading.error.kind);
        }
        const analysis = analyzeSnapshot(reading.snapshot, LEDGER);
        const plan = buildImportPlan(
            reading.snapshot,
            analysis,
            defaultChoices(reading.snapshot, analysis, LEDGER),
            LEDGER
        );

        expect(plan.transfers).toMatchObject([
            { fromAmount: 3650, fromCurrency: "VES", toAmount: 10, toCurrency: "USD" },
        ]);
        expect(plan.entries).toHaveLength(1);
    });
});
