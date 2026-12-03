import { analyzeSnapshot } from "@outlayr/money/money-manager/analysis";
import { readMoneyManagerArchive } from "@outlayr/money/money-manager/archive";
import { defaultChoices } from "@outlayr/money/money-manager/defaults";
import { buildImportPlan } from "@outlayr/money/money-manager/plan";
import { readMoneyManagerSnapshot } from "@outlayr/money/money-manager/snapshot";
import type { SqlAll } from "@outlayr/money/money-manager/snapshot";
import type { OutlayrLedgerState } from "@outlayr/money/money-manager/types";
import BetterSqlite3 from "better-sqlite3";
import { describe, expect, it } from "vite-plus/test";

import { presetLabel } from "@/data/categories-core";
import type { MoneyManagerDraft } from "@/lib/money-manager-session";

import { buildMoneyManagerFixture } from "./fixture";
import { withStatedBalance } from "./stated-balance";

const EMPTY: OutlayrLedgerState = {
    accounts: [],
    budgetCategoryIds: [],
    presetLabel: (preset) => presetLabel(preset),
    categories: [],
    currency: "USD",
    currencyChosen: false,
    entries: [],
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
function rialDraft(): MoneyManagerDraft {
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
    };
}

describe("withStatedBalance", () => {
    it("makes a gap and an opening balance that lands the account on the stated balance", () => {
        const base = rialDraft();
        const stated = withStatedBalance(base, "cash", 100);

        expect(stated.snapshot.accounts.find((account) => account.uid === "cash")?.storedBalance).toBe(100);
        expect(stated.analysis.balanceGaps).toContainEqual({
            accountUid: "cash",
            computed: -36,
            currency: "USD",
            stored: 100,
        });
        expect(stated.choices.matchBalances.cash).toBe(true);
        expect(stated.choices.accounts).toBe(base.choices.accounts);

        const plan = buildImportPlan(stated.snapshot, stated.analysis, stated.choices, stated.ledger);
        expect(plan.accounts.find((account) => account.key === "cash")?.initialBalance).toBe(136);
    });

    it("clears the gap and the matching choice when the balance is removed", () => {
        const stated = withStatedBalance(rialDraft(), "cash", 100);
        const cleared = withStatedBalance(stated, "cash", null);

        expect(cleared.snapshot.accounts.find((account) => account.uid === "cash")?.storedBalance).toBeNull();
        expect(cleared.analysis.balanceGaps.some((gap) => gap.accountUid === "cash")).toBe(false);
        expect(cleared.choices.matchBalances.cash).toBeUndefined();

        const plan = buildImportPlan(cleared.snapshot, cleared.analysis, cleared.choices, cleared.ledger);
        expect(plan.accounts.find((account) => account.key === "cash")?.initialBalance).toBe(0);
    });
});
