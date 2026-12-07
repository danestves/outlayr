import { describe, expect, it } from "vite-plus/test";

import { categoryPush } from "../../../../lib/category-writes";
import { UNCATEGORIZED_ID } from "../../../../lib/dashboard-series-ledger";
import type { LedgerRow } from "../../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../../lib/dashboard-series-period";
import { categoryProblem, categoryShare, categoryTree } from "./model";
import type { Category } from "./model";

const category = (localId: string, extra: Partial<Category> = {}): Category =>
    // SAFETY: a fixture with live query keys, which the row type omits.
    ({
        _creationTime: 1,
        _id: `id-${localId}`,
        $key: `id-${localId}`,
        $origin: "remote",
        color: "#B56858",
        dateCreated: 1,
        deletedAt: null,
        deviceId: "phone",
        emoji: null,
        icon: `icon-${localId}`,
        income: false,
        localId,
        name: localId,
        parentId: null,
        seq: 3,
        sortOrder: 0,
        updatedAt: 2,
        userId: "owner",
        ...extra,
    }) as unknown as Category;

describe("checking a category", () => {
    const rows = [
        category("Food", { emoji: "🍎️", icon: null, name: "Food" }),
        category("Rent", { icon: "Home01", name: "Rent" }),
        category("Pay", { icon: "MoneyBag01", income: true, name: "Pay" }),
        category("Old", { deletedAt: 3, icon: "Bus01", name: "Old" }),
    ];
    const draft = { emoji: null, icon: "Bus01", income: false, name: "Transit" };

    it("collides across the namespace ignoring case and emoji presentation, never with deleted rows", () => {
        expect(categoryProblem(rows, { ...draft, name: "RENT" }, null)).toBe("duplicateName");
        expect(categoryProblem(rows, { ...draft, icon: "Home01" }, null)).toBe("duplicateIcon");
        expect(categoryProblem(rows, { ...draft, emoji: "🍎", icon: null }, null)).toBe("duplicateEmoji");
        expect(categoryProblem(rows, { ...draft, icon: "Home01", name: "rent" }, null)).toBe("duplicate");
        expect(categoryProblem(rows, draft, null)).toBeNull();
        expect(categoryProblem(rows, { ...draft, icon: "MoneyBag01", name: "Pay" }, null)).toBeNull();
    });
});

describe("the category list", () => {
    it("pushes a row from the table without the tree's children, which sync.push rejects", () => {
        const [node] = categoryTree([category("a"), category("a1", { parentId: "a" })], false);
        expect(node && Object.keys(categoryPush(node).fields)).not.toContain("children");
    });
});

describe("a category's share", () => {
    const row = (id: string, day: string, amount: number, fields: Partial<LedgerRow> = {}): LedgerRow => ({
        accountId: "chase",
        amount,
        at: 0,
        categoryId: null,
        day,
        feeFor: null,
        id,
        income: false,
        note: "",
        original: amount,
        parentId: null,
        topId: UNCATEGORIZED_ID,
        ...fields,
    });
    const december = periodOf("2026-12", 1);

    it("divides by the whole period, so uncategorized spending lowers the share", () => {
        const ledger = {
            currency: "USD",
            rows: [
                row("food", "2026-12-02", 10, { categoryId: "food", topId: "food" }),
                row("loose", "2026-12-03", 90),
                row("older", "2026-11-03", 500, { categoryId: "food", topId: "food" }),
            ],
        };

        expect(categoryShare(ledger, false, december, 10)).toBeCloseTo(0.1);
    });
});
