import { describe, expect, it } from "vite-plus/test";

import { planOf } from "@/lib/import-plan";
import type { PlanRow } from "@/lib/import-plan";

import { decodePending, pendingOf } from "./pending";

const row = (index: number, fileAccount: string | null): PlanRow => ({
    amount: 3,
    at: Date.UTC(2026, 6, 29),
    category: { kind: "none" },
    currency: "USD",
    fileAccount,
    income: false,
    index,
    label: "Coffee",
    name: "Coffee",
});

describe("pending import plan", () => {
    it("survives storage with the same entry ids and row mapping", () => {
        let made = 0;
        const newId = () => `made-${(made += 1)}`;
        const { entryOf, plan } = planOf({
            accounts: new Map([["Chase", { kind: "new", type: "account" as const }]]),
            intoAccountId: "checking",
            newId,
            rows: [row(0, "Chase"), row(1, "Chase")],
        });
        const pending = pendingOf({
            accountOf: new Map([
                ["Chase", "checking"],
                ["", null],
            ]),
            at: 123,
            balanceCheck: false,
            categoryOf: new Map([["coffee", "food"]]),
            draftId: "draft-1",
            duplicates: 2,
            entryOf,
            plan,
        });

        const decoded = decodePending(JSON.stringify(pending));

        expect(decoded?.plan).toStrictEqual(plan);
        expect(decoded?.entryOf).toStrictEqual([...entryOf].map(([index, id]) => ({ id, index })));
        expect(decoded?.plan.entries.map((entry) => entry.id)).toStrictEqual(plan.entries.map((entry) => entry.id));
        // The Done screen's context as the first attempt read it: a replay must not recompute it from the ledger.
        expect(decoded?.accountOf).toStrictEqual([
            { id: "checking", key: "Chase" },
            { id: null, key: "" },
        ]);
        expect(decoded?.categoryOf).toStrictEqual([{ id: "food", key: "coffee" }]);
        expect(decoded?.duplicates).toBe(2);
        expect(decoded?.balanceCheck).toBe(false);
    });

    it("ignores a stored payload that is not a plan", () => {
        expect(decodePending('{"plan":{}}')).toBeNull();
    });
});
