import { contributionsOf } from "@outlayr/money/budget-spent";
import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import type { BudgetWindow } from "@outlayr/money/budget-window";
import { describe, expect, it } from "vite-plus/test";

import { EN } from "@/i18n/catalog";
import type { TranslateFn } from "@/i18n/context";
import { translate } from "@/i18n/translate";

import { buildDaySlots, dayVerdictSentence } from "./budget-day-slots";

const TODAY: BudgetWindow = {
    end: new Date(2026, 6, 26),
    start: new Date(2026, 6, 25),
};

const NOW = new Date(2026, 6, 25, 18, 30);

const COFFEE = "coffee";

function expense(
    day: number,
    amount: number,
    categoryId: string | null = COFFEE,
    parentId: string | null = null
): ExpenseContribution {
    return { amount, categoryId, date: new Date(2026, 6, day, 9), parentId };
}

const t: TranslateFn = (key, params) => translate(key, { catalog: EN, fallback: EN, params });

describe("buildDaySlots", () => {
    it("lays today's purchases out at what they actually cost", () => {
        const rows = [expense(24, 6), expense(25, 4), expense(25, 9)];

        const slots = buildDaySlots(rows, {
            categoryId: COFFEE,
            limit: 20,
            now: NOW,
            window: TODAY,
        });

        expect(slots.blocks.map((block) => [block.start, block.amount, block.over])).toStrictEqual([
            [0, 4, false],
            [4, 9, false],
        ]);
        expect(slots.spent).toBe(13);
        expect(slots.remaining).toBe(7);
    });

    it("counts the purchases that landed past the limit", () => {
        const rows = [expense(25, 10), expense(25, 8), expense(25, 9)];

        const slots = buildDaySlots(rows, {
            categoryId: COFFEE,
            limit: 20,
            now: NOW,
            window: TODAY,
        });

        expect(slots.blocks.map((block) => block.over)).toStrictEqual([false, false, true]);
        expect(slots.overflow).toBe(1);
        expect(slots.remaining).toBe(-7);
        expect(slots.verdict).toBe("over");
        expect(dayVerdictSentence(slots, "Coffee", t)).toBe("One purchase too many in Coffee.");
    });

    it("keeps a split purchase whole in an overall day and by part in its categories", () => {
        const rows: ExpenseContribution[] = [
            { amount: 40, categoryId: "food", date: new Date(2026, 6, 25, 9), parentId: null, whole: 100 },
            { amount: 60, categoryId: "home", date: new Date(2026, 6, 25, 9), parentId: null, whole: 0 },
        ];
        const overall = buildDaySlots(rows, { categoryId: null, limit: 200, now: NOW, window: TODAY });

        expect(overall.blocks.map((block) => block.amount)).toStrictEqual([100]);
        expect(overall.median).toBe(100);
        expect(
            buildDaySlots(rows, { categoryId: "food", limit: 200, now: NOW, window: TODAY }).blocks.map(
                (block) => block.amount
            )
        ).toStrictEqual([40]);
        expect(
            buildDaySlots(rows, { categoryId: "home", limit: 200, now: NOW, window: TODAY }).blocks.map(
                (block) => block.amount
            )
        ).toStrictEqual([60]);
    });

    it("counts a purchase split between two subcategories once in their parent's day", () => {
        const rows = contributionsOf(
            { amount: 100, categoryId: "food", date: new Date(2026, 6, 25, 9), id: "lunch" },
            [
                { amount: 55, categoryId: "eating-out" },
                { amount: 45, categoryId: "groceries" },
            ],
            () => "food"
        );

        const slots = buildDaySlots(rows, { categoryId: "food", limit: 50, now: NOW, window: TODAY });

        expect(slots.blocks.map((block) => block.amount)).toStrictEqual([100]);
        expect(slots.overflow).toBe(1);
        expect(slots.median).toBe(100);
    });
});
