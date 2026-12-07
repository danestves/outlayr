import type { Locale } from "@outlayr/shared/i18n";
import { describe, expect, it, vi } from "vite-plus/test";

import og from "@/content/og.content";
import { OG_TITLE_LIMIT } from "@/lib/og";

import { parseOgSearch } from "./params";

// CI runs tests without the intlayer build, so the og dictionary is read from its source.
vi.mock("intlayer", async (importOriginal) => {
    const actual = await importOriginal<typeof import("intlayer")>();
    return { ...actual, getIntlayer: (_key: "og", locale: Locale) => actual.getDictionary(og, locale) };
});

describe("og.png URL", () => {
    it("refuses text, days and options the template does not draw", () => {
        const valid = { day: "2026-12-04", kind: "blog", locale: "es", minutes: "8", title: "Hola" };
        const refused: Record<string, string>[] = [
            { ...valid, accent: "#ff0000" },
            { ...valid, kind: "admin" },
            { ...valid, locale: "xx" },
            { ...valid, title: "a".repeat(OG_TITLE_LIMIT + 1) },
            { ...valid, title: "" },
            { ...valid, title: "Hola\u0000" },
            { ...valid, day: "2026-02-31" },
            { ...valid, minutes: "0" },
            { ...valid, minutes: "abc" },
            { country: "ve", kind: "country", locale: "es", title: "Hola" },
            { kind: "legal", locale: "es", title: "Hola" },
            { kind: "pricing", locale: "es", title: "Hola", yearly: "US$29.99" },
        ];
        for (const search of refused) {
            expect(parseOgSearch(new URLSearchParams(search))).toBeUndefined();
        }
    });
});
