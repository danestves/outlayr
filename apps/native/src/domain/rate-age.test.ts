import { describe, expect, it } from "vite-plus/test";

import { EN } from "@/i18n/catalog";
import type { TranslateFn } from "@/i18n/context";
import { translate } from "@/i18n/translate";

import { rateAge } from "./rate-age";

const en: TranslateFn = (key, params) => translate(key, { catalog: EN, fallback: EN, params });
const ENTRY = new Date(2026, 8, 29, 12);
const BASE = { entryDate: ENTRY, fetchedAt: null, language: "en", now: ENTRY, use24Hour: true } as const;

describe("rateAge", () => {
    it("states how old a rate from before the entry's day is", () => {
        expect(rateAge(en, { ...BASE, rateDate: "2026-09-19" })).toStrictEqual({
            detail: "10 days old · 19 Sep",
            stale: true,
        });
    });
});
