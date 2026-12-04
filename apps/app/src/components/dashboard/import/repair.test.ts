import { describe, expect, it } from "vite-plus/test";

import type { ImportPlan } from "@/lib/import-writes";

import { attemptedRepair, reconciledRepair } from "./repair";
import type { ImportRecord } from "./store";

const plan: ImportPlan = {
    accounts: [{ currency: "USD", id: "new-account", kind: "account", name: "Chase" }],
    categories: [{ id: "new-category", income: false, name: "Food" }],
    entries: [
        {
            accountId: "new-account",
            amount: 3,
            at: Date.UTC(2026, 6, 29),
            categoryId: "new-category",
            currency: "USD",
            details: "Coffee",
            id: "new-entry",
            income: false,
            note: "Coffee",
        },
    ],
};

const record: ImportRecord = {
    accountIds: ["checking"],
    at: 1,
    createdAccountIds: [],
    createdCategoryIds: [],
    currency: "USD",
    duplicates: 0,
    entryIds: ["saved-entry"],
    id: "draft-1",
    in: 0,
    inCount: 0,
    name: "statement.csv",
    out: 3,
    outCount: 1,
    repairPending: false,
    source: "csv",
    statement: null,
    undoPending: false,
    undoneAt: null,
};

describe("attemptedRepair", () => {
    it("adds every id a repair may have written, so Undo covers a partial batch", () => {
        const next = attemptedRepair(record, plan);

        expect(next.entryIds).toStrictEqual(["saved-entry", "new-entry"]);
        expect(next.accountIds).toStrictEqual(["checking", "new-account"]);
        expect(next.createdAccountIds).toStrictEqual(["new-account"]);
        expect(next.createdCategoryIds).toStrictEqual(["new-category"]);
        // Undo stays blocked until the commit settles true.
        expect(next.repairPending).toBe(true);
    });

    it("is idempotent when the same plan is replayed", () => {
        expect(attemptedRepair(attemptedRepair(record, plan), plan)).toStrictEqual(attemptedRepair(record, plan));
    });
});

describe("reconciledRepair", () => {
    it("keeps only the ids the synced ledger holds and clears the pending flag", () => {
        const attempted = attemptedRepair(record, plan);
        const next = reconciledRepair(attempted, {
            accountIds: new Set(["checking"]),
            categoryIds: new Set<string>(),
            entryIds: new Set(["saved-entry"]),
        });

        expect(next.entryIds).toStrictEqual(["saved-entry"]);
        expect(next.createdCategoryIds).toStrictEqual([]);
        expect(next.repairPending).toBe(false);
    });
});
