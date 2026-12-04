import { analyzeSnapshot, balanceGaps } from "@outlayr/importer/analysis";
import { defaultChoices } from "@outlayr/importer/defaults";
import { skipMatchCount } from "@outlayr/importer/plan";
import { readMoneyManagerArchive } from "@outlayr/importer/sources/money-manager/archive";
import { readMoneyManagerSnapshot } from "@outlayr/importer/sources/money-manager/snapshot";
import type { SqlAll } from "@outlayr/importer/sources/money-manager/snapshot";
import type { ImportSnapshot, OutlayrLedgerState } from "@outlayr/importer/types";
import { deviceOffset } from "@outlayr/money/ledger-zone";
import BetterSqlite3 from "better-sqlite3";
import { describe, expect, it } from "vite-plus/test";

import { presetLabel } from "@/data/categories-core";

import { buildMoneyManagerFixture } from "./fixture";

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

function snapshot() {
    const archive = readMoneyManagerArchive(buildMoneyManagerFixture());
    if (!archive.ok) {
        throw new Error(archive.error.kind);
    }
    const sqlite = new BetterSqlite3(Buffer.from(archive.database));
    try {
        const all: SqlAll = (sql) => sqlite.prepare(sql).all() as Record<string, unknown>[];
        return readMoneyManagerSnapshot(all);
    } finally {
        sqlite.close();
    }
}

describe("analyzeSnapshot", () => {
    it("pairs uncategorized corrections, counts orphans, and reports only a real balance gap", () => {
        const analysis = analyzeSnapshot(snapshot(), EMPTY);
        expect(analysis.uncategorized).toMatchObject({ expense: 3, income: 1 });
        expect(analysis.uncategorized.pairs).toStrictEqual([
            expect.objectContaining({
                fromAccountUid: "cash",
                inUid: "e-pair-in",
                outUid: "e-pair-out",
                toAccountUid: "visa",
            }),
        ]);
        expect(analysis.orphanedEntryCount).toBe(1);
        expect(balanceGaps(snapshot()).map((gap) => gap.accountUid)).toStrictEqual(["spare"]);
        expect(analysis.accounts.find((account) => account.uid === "cash")?.entryCount).toBe(4);
    });

    it("counts overlap from the first Outlayr day inside the backup", () => {
        const ledger: OutlayrLedgerState = {
            ...EMPTY,
            entries: [
                {
                    accountId: null,
                    amount: 15,
                    currency: "USD",
                    date: new Date(2024, 2, 4, 10).getTime(),
                    income: false,
                },
            ],
        };
        const { overlap } = analyzeSnapshot(snapshot(), ledger);
        expect(overlap).toStrictEqual({ mmEntries: 7, outlayrEntries: 1, outlayrFirstDay: "2024-03-04" });

        const counted = (backup: ImportSnapshot) => {
            const analyzed = analyzeSnapshot(backup, ledger);
            return skipMatchCount(backup, analyzed, defaultChoices(backup, analyzed, ledger), ledger);
        };
        const base = snapshot();
        const twins = base.entries
            .filter((entry) => entry.uid === "e-transport")
            .map((entry) => ({ ...entry, uid: "twin" }));
        const doubled = { ...base, entries: [...base.entries, ...twins] };
        expect(counted(doubled)).toBe(1);

        const otherAccount = twins.map((entry) => ({ ...entry, accountUid: "cash" }));
        const ambiguous = { ...base, entries: [...base.entries, ...otherAccount] };
        expect(counted(ambiguous)).toBe(0);
    });
});
