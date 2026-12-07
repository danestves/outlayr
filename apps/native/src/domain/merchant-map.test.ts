import { merchantKey } from "@outlayr/money/merchant-key";
import { describe, expect, it } from "vite-plus/test";

import { capitalizeCategoryName, SUGGESTED_CATEGORY_PRESETS } from "@/data/categories-core";

import { MERCHANTS } from "./merchant-map";

const VALID_CATEGORY_NAMES = new Set(
    [...SUGGESTED_CATEGORY_PRESETS.expense, ...SUGGESTED_CATEGORY_PRESETS.income].map((preset) => preset.name)
);

describe("seeding the curated merchant map", () => {
    it("stores every categoryName already capitalized and drawn from a suggested preset", () => {
        for (const entry of MERCHANTS) {
            expect(capitalizeCategoryName(entry.categoryName)).toBe(entry.categoryName);
            expect(VALID_CATEGORY_NAMES.has(entry.categoryName)).toBe(true);
        }
    });

    it("keeps every pattern's matching key unique across every entry", () => {
        const keys = MERCHANTS.flatMap((entry) => entry.patterns.map((pattern) => merchantKey(pattern)));
        expect(new Set(keys).size).toBe(keys.length);
    });
});
