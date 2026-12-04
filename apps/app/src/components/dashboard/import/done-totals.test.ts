import { describe, expect, it } from "vite-plus/test";

import { balanceCheckOf, totalsByCurrency } from "./done-totals";

const rows = [
    { amount: 10, categoryId: "food", currency: "USD", income: false },
    { amount: 5, categoryId: "food", currency: "USD", income: false },
    { amount: 3, categoryId: "pay", currency: "USD", income: true },
    { amount: 300, categoryId: "food", currency: "VES", income: false },
    { amount: 200, categoryId: "pay", currency: "VES", income: true },
];

describe("totalsByCurrency", () => {
    it("keeps each currency's spent, received, net and shares apart", () => {
        const [usd, ves] = totalsByCurrency(rows);
        if (!usd || !ves) {
            throw new Error("expected both currencies");
        }
        expect(usd.currency).toBe("USD");
        expect(usd.out).toBe(15);
        expect(usd.in).toBe(3);
        expect(usd.net).toBe(-12);
        expect(usd.categories[0]).toMatchObject({ amount: 15, count: 2, id: "food", share: 1 });

        expect(ves.currency).toBe("VES");
        expect(ves.out).toBe(300);
        expect(ves.in).toBe(200);
        expect(ves.net).toBe(-100);
        expect(ves.categories.map((category) => category.share)).toEqual([1]);
    });

    it("splits spending shares inside one currency", () => {
        const [usd] = totalsByCurrency([
            ...rows.slice(0, 2),
            { amount: 5, categoryId: null, currency: "USD", income: false },
        ]);
        if (!usd) {
            throw new Error("expected USD");
        }
        expect(usd.out).toBe(20);
        expect(usd.categories.map((category) => [category.id, category.share])).toEqual([
            ["food", 0.75],
            [null, 0.25],
        ]);
    });
});

describe("balanceCheckOf", () => {
    it("takes the balance check away for a repaired row that already landed in another currency", () => {
        // The row is no longer pending after the repair succeeds, so only the saved rows can still see it.
        expect(balanceCheckOf([{ currency: "VES" }], [], "USD")).toBe(false);
        expect(balanceCheckOf([{ currency: "USD" }], [{ currency: null }], "USD")).toBe(true);
    });
});
