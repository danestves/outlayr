import { describe, expect, it } from "vite-plus/test";

import type { ImportPlan } from "@/lib/import-writes";

import { attemptedRepair, reconciledRepair, reconciledUndo, recoveredImport, repairDestination } from "./repair";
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
    transferIds: [],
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
    it("keeps every attempted id and clears the pending flag", () => {
        const attempted = attemptedRepair(record, plan);
        const next = reconciledRepair(attempted);

        expect(next.entryIds).toStrictEqual(["saved-entry", "new-entry"]);
        expect(next.createdCategoryIds).toStrictEqual(["new-category"]);
        expect(next.repairPending).toBe(false);
    });
});

describe("reconciledUndo", () => {
    it("keeps undo available only when one of its entries is still live", () => {
        const present = (live: readonly string[]) => ({
            accountIds: new Set<string>(),
            categoryIds: new Set<string>(),
            entryIds: new Set(live),
        });

        expect(reconciledUndo(record, present(["saved-entry"]))).toStrictEqual({
            undoPending: false,
            undoneAt: null,
        });
        expect(reconciledUndo(record, present([]))).toStrictEqual({ undoPending: false });
    });
});

describe("recoveredImport", () => {
    it("keeps a record for a created category whose entries never landed", () => {
        const recovered = recoveredImport(
            plan,
            {
                at: 1,
                currency: "USD",
                duplicates: 0,
                id: "draft-1",
                name: "statement.csv",
                source: "csv",
                statement: null,
            },
            { accountIds: new Set(), categoryIds: new Set(["new-category"]), entryIds: new Set() }
        );

        expect(recovered).toStrictEqual({
            accountIds: [],
            at: 1,
            createdAccountIds: [],
            createdCategoryIds: ["new-category"],
            currency: "USD",
            duplicates: 0,
            entryIds: [],
            id: "draft-1",
            in: 0,
            inCount: 0,
            name: "statement.csv",
            out: 0,
            outCount: 0,
            repairPending: false,
            source: "csv",
            statement: null,
            transferIds: [],
            undoPending: false,
            undoneAt: null,
        });
    });
});

describe("repairDestination", () => {
    const targets = {
        accountChoices: new Map([
            ["Cash VND", { id: "vnd", kind: "existing" as const }],
            ["Chase", { kind: "new" as const, type: "account" as const }],
            ["Old card", { kind: "new" as const, type: "card" as const }],
        ]),
        accountOf: new Map([
            ["", "into"],
            ["Chase", "chase-made"],
        ]),
        intoAccountId: "into",
        madeAccounts: new Map([["Old card", "card-made"]]),
    };

    it("sends a repaired row to its own account, not the file's", () => {
        expect(repairDestination("Cash VND", targets)).toBe("vnd");
        expect(repairDestination("Chase", targets)).toBe("chase-made");
        expect(repairDestination("Old card", targets)).toBe("card-made");
        expect(repairDestination(null, targets)).toBe("into");
    });

    it("leaves a new account no write has made yet without one", () => {
        expect(repairDestination("Chase", { ...targets, accountOf: new Map(), madeAccounts: new Map() })).toBeNull();
    });
});
