import { parseCsvAmount, parseCsvDate } from "@outlayr/money/csv-read";
import { describe, expect, it } from "vite-plus/test";

import type { ParsedImportFile } from "@/data/transfer-core";
import type { ColumnMapping } from "@/domain/import-header";

import { buildClassificationPayload, scrubLabel } from "./import-ai-payload";

const DRAFT: Record<keyof ColumnMapping, number | null> = {
    amount: 2,
    category: 1,
    currency: null,
    date: 0,
    exchangeRate: null,
    exchangeRateType: null,
    note: 1,
    type: null,
};

const CATEGORY_TREE = [{ children: ["Coffee"], name: "Food" }];

const PARSED: ParsedImportFile = {
    header: ["date", "description", "amount"],
    rows: [
        ["03/08/2026", "Coffee Shop", "12,50"],
        ["04/08/2026", "Unknown Store 12345", "99,99"],
    ],
    width: 3,
};

describe("scrubLabel", () => {
    it("strips a run of 4 or more digits", () => {
        expect(scrubLabel("Card ending 1234 purchase")).toBe("Card ending purchase");
    });

    it("strips a run of 4+ fullwidth digits", () => {
        expect(scrubLabel("Card ending ４５６７ purchase")).toBe("Card ending purchase");
    });
});

describe("buildClassificationPayload", () => {
    it("no raw CSV date or amount string appears anywhere in the stringified payload", () => {
        const payload = buildClassificationPayload({
            categoryTree: CATEGORY_TREE,
            draft: DRAFT,
            parsed: PARSED,
            unresolvedLabels: ["Coffee Shop", "Unknown Store 12345"],
        });

        expect(payload).not.toBeNull();
        const json = JSON.stringify(payload);

        const rawDate = "03/08/2026";
        const rawAmount = "12,50";
        expect(parseCsvDate(rawDate, "dd/MM/yyyy")).not.toBeNull();
        expect(parseCsvAmount(rawAmount, ",")).not.toBeNull();
        expect(json).not.toContain(rawDate);
        expect(json).not.toContain(rawAmount);
    });
});
