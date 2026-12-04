import { analyzeSnapshot } from "@outlayr/importer/analysis";
import { defaultChoices } from "@outlayr/importer/defaults";
import { buildImportPlan } from "@outlayr/importer/plan";
import { readMoneyManagerArchive } from "@outlayr/importer/sources/money-manager/archive";
import { readMoneyManagerSnapshot } from "@outlayr/importer/sources/money-manager/snapshot";
import type { SqlAll } from "@outlayr/importer/sources/money-manager/snapshot";
import type { OutlayrLedgerState } from "@outlayr/importer/types";
import { deviceOffset } from "@outlayr/money/ledger-zone";
import BetterSqlite3 from "better-sqlite3";
import { describe, expect, it } from "vite-plus/test";

import { presetLabel } from "@/data/categories-core";
import type { AppImportDraft } from "@/lib/app-import-session";

import { buildMoneyManagerFixture } from "./fixture";
import { typedBalance, withStatedBalance } from "./stated-balance";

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

function opened() {
    const archive = readMoneyManagerArchive(buildMoneyManagerFixture());
    if (!archive.ok) {
        throw new Error(archive.error.kind);
    }
    const sqlite = new BetterSqlite3(Buffer.from(archive.database));
    const all: SqlAll = (sql) => sqlite.prepare(sql).all() as Record<string, unknown>[];
    const snapshot = readMoneyManagerSnapshot(all);
    sqlite.close();
    return snapshot;
}

/** Rial's export carries no balances, so every account starts from its movements. */
function rialDraft(): AppImportDraft {
    const base = opened();
    const snapshot = {
        ...base,
        accounts: base.accounts.map((account) => ({ ...account, storedBalance: null })),
    };
    const analysis = analyzeSnapshot(snapshot, EMPTY);
    return {
        analysis,
        choices: defaultChoices(snapshot, analysis, EMPTY),
        fileName: "rial-movimientos.csv",
        ledger: EMPTY,
        snapshot,
        source: { app: "rial", name: "rial-movimientos.csv", uri: "file:///rial-movimientos.csv" },
        unresolvedAccounts: [],
    };
}

describe("withStatedBalance", () => {
    it("makes a gap and an opening balance that lands the account on the stated balance", () => {
        const base = rialDraft();
        const stated = withStatedBalance(base, "cash", 100);

        expect(stated.snapshot.accounts.find((account) => account.uid === "cash")?.storedBalance).toBe(100);
        expect(stated.choices).toBe(base.choices);

        const plan = buildImportPlan(stated.snapshot, stated.analysis, stated.choices, stated.ledger);
        expect(plan.accounts.find((account) => account.key === "cash")?.initialBalance).toBe(136);
    });

    it("opens the account on its movements again when the balance is removed", () => {
        const stated = withStatedBalance(rialDraft(), "cash", 100);
        const cleared = withStatedBalance(stated, "cash", null);

        expect(cleared.snapshot.accounts.find((account) => account.uid === "cash")?.storedBalance).toBeNull();

        const plan = buildImportPlan(cleared.snapshot, cleared.analysis, cleared.choices, cleared.ledger);
        expect(plan.accounts.find((account) => account.key === "cash")?.initialBalance).toBe(0);
    });
});

describe(typedBalance, () => {
    it("reads a pasted amount's last separator as the decimal one", () => {
        expect(typedBalance("", "1,234.56", 2)).toBe("1234.56");
        expect(typedBalance("", "1.234,56", 2)).toBe("1234.56");
    });

    it("reads a paste that replaces a longer amount as a paste", () => {
        expect(typedBalance("100000000", "1,234.56", 2)).toBe("1234.56");
        expect(typedBalance("1234.56", "1,234.56", 2)).toBe("1234.56");
    });

    it("keeps a typed decimal when a second separator is tapped", () => {
        expect(typedBalance("12.34", "12.34.", 2)).toBe("12.34");
    });
});
