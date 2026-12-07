import { describe, expect, it } from "vite-plus/test";

import { EN } from "@/i18n/catalog";
import type { TranslateFn } from "@/i18n/context";
import { translate } from "@/i18n/translate";

import { rateDeltaLine, transactionWhenLabel } from "./transaction-form-labels";

const en: TranslateFn = (key, params) => translate(key, { catalog: EN, fallback: EN, params });

describe("rateDeltaLine", () => {
    const line = (code: string, difference: number) =>
        rateDeltaLine(en, { bcv: false, code, difference, language: "en", percent: 0.01 });

    it("names a difference only when it survives the currency's own rounding", () => {
        expect(line("JPY", 0.3)).toBe("Same as official");
        expect(line("JPY", 0.6)).toBe("Same as official · ¥1 more than at official");
        expect(line("USD", 0.3)).toBe("Same as official · $0.30 more than at official");
    });
});

describe("transactionWhenLabel", () => {
    const now = new Date(2026, 7, 18, 14, 30);

    it("says today for any time on the current day", () => {
        expect(transactionWhenLabel(en, { date: new Date(2026, 7, 18, 1), interval: null, language: "en", now })).toBe(
            "today"
        );
    });

    it("says yesterday for the day before", () => {
        expect(transactionWhenLabel(en, { date: new Date(2026, 7, 17, 23), interval: null, language: "en", now })).toBe(
            "yesterday"
        );
    });

    it("says yesterday across a daylight-saving boundary", () => {
        const originalTimezone = process.env.TZ;
        process.env.TZ = "America/New_York";
        try {
            expect(
                transactionWhenLabel(en, {
                    date: new Date(2026, 2, 8, 23),
                    interval: null,
                    language: "en",
                    now: new Date(2026, 2, 9, 14),
                })
            ).toBe("yesterday");
        } finally {
            process.env.TZ = originalTimezone;
        }
    });
});
