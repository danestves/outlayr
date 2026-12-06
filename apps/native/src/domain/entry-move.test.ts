import { describe, expect, it } from "vite-plus/test";

import { moveBlock, remapCategories } from "./entry-move";
import type { MoveBlockInput, MoveCategoryTarget } from "./entry-move";

const OPEN = {
    creating: false,
    draftInstalls: false,
    draftRepeats: false,
    feeChildren: false,
    feeForId: null,
    installmentId: null,
    installmentPurchase: false,
    recurringType: 0,
    transferId: null,
} satisfies MoveBlockInput;

describe("moveBlock", () => {
    it("lets a plain saved entry move", () => {
        expect(moveBlock(OPEN)).toBeNull();
    });

    it("hides a new entry, a transfer, a fee and an entry with fees", () => {
        expect(moveBlock({ ...OPEN, creating: true })).toBe("hidden");
        expect(moveBlock({ ...OPEN, transferId: "transfer" })).toBe("hidden");
        expect(moveBlock({ ...OPEN, feeForId: "purchase" })).toBe("hidden");
        expect(moveBlock({ ...OPEN, feeChildren: true })).toBe("hidden");
    });

    it("blocks installments while a plan touches the entry", () => {
        expect(moveBlock({ ...OPEN, installmentId: "installment" })).toBe("installments");
        expect(moveBlock({ ...OPEN, installmentPurchase: true })).toBe("installments");
        expect(moveBlock({ ...OPEN, draftInstalls: true })).toBe("installments");
    });

    it("blocks a repeating entry, stored or about to be", () => {
        expect(moveBlock({ ...OPEN, recurringType: 2 })).toBe("repeat");
        expect(moveBlock({ ...OPEN, draftRepeats: true })).toBe("repeat");
    });
});

const TARGETS: readonly MoveCategoryTarget[] = [
    { id: "by-name", income: false, name: "Comida", preset: null },
    { id: "by-preset", income: false, name: "Supermercado", preset: "Groceries" },
    { id: "income", income: true, name: "Salary", preset: "Paycheck" },
];

describe("remapCategories", () => {
    it("prefers the preset over a differently named row", () => {
        const plan = remapCategories({
            allocations: [],
            main: { income: false, name: "Comida", preset: "Groceries" },
            targets: TARGETS,
        });
        expect(plan.mainId).toBe("by-preset");
        expect(plan.missing).toStrictEqual([]);
    });

    it("matches a name case-insensitively", () => {
        const plan = remapCategories({
            allocations: [],
            main: { income: false, name: "comida", preset: null },
            targets: TARGETS,
        });
        expect(plan.mainId).toBe("by-name");
    });

    it("nulls and reports a category the target lacks", () => {
        const plan = remapCategories({
            allocations: [],
            main: { income: false, name: "Mascotas", preset: "Pets" },
            targets: TARGETS,
        });
        expect(plan.mainId).toBeNull();
        expect(plan.missing).toStrictEqual(["Mascotas"]);
    });

    it("remaps each split allocation on its own", () => {
        const plan = remapCategories({
            allocations: [
                { amount: 10, category: { income: false, name: "Comida", preset: null } },
                { amount: 5, category: { income: false, name: "Mascotas", preset: "Pets" } },
            ],
            main: { income: false, name: "Comida", preset: null },
            targets: TARGETS,
        });
        expect(plan.allocations).toStrictEqual([
            { amount: 10, categoryId: "by-name" },
            { amount: 5, categoryId: null },
        ]);
        expect(plan.missing).toStrictEqual(["Mascotas"]);
    });
});
