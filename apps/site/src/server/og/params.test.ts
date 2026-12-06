import type { Locale } from "@outlayr/shared/i18n";
import { describe, expect, it, vi } from "vite-plus/test";

import og from "@/content/og.content";
import { OG_TITLE_LIMIT, ogCard, ogImagePath } from "@/lib/og";
import type { OgOptions } from "@/lib/og";

import { parseOgSearch } from "./params";

// CI runs tests without the intlayer build, so the og dictionary is read from its source.
vi.mock("intlayer", async (importOriginal) => {
    const actual = await importOriginal<typeof import("intlayer")>();
    return { ...actual, getIntlayer: (_key: "og", locale: Locale) => actual.getDictionary(og, locale) };
});

const searchOf = (path: string) => new URL(path, "https://tryoutlayr.com").searchParams;

describe("og.png URL", () => {
    it("parses one card of every detailed kind back to what the page built", () => {
        const cards = [
            ogCard(
                "Gastos hormiga: qué son y cómo controlarlos",
                "El café, el delivery y la suscripción que olvidaste.",
                {
                    accent: "green",
                    day: "2026-12-04",
                    kind: "blog",
                    locale: "es",
                    minutes: 8,
                }
            ),
            ogCard("App para controlar gastos en Venezuela", "Dólares y bolívares en un solo lugar.", {
                country: "VE",
                kind: "country",
                locale: "es",
            }),
            ogCard("Precios de Outlayr", "Plan gratis y Pro.", {
                kind: "pricing",
                locale: "es",
                monthly: "US$ 4.99",
                yearly: "US$ 29.99",
            }),
            ogCard("Dólar BCV hoy", "Tasa oficial del Banco Central.", {
                figure: "Bs. 935,48",
                kind: "tool",
                locale: "es",
                when: "4 dic 2026",
            }),
            ogCard("Política de privacidad", "Qué guarda en tu celular y cómo borrarlo.", {
                day: "2026-12-04",
                kind: "legal",
                locale: "es",
            }),
            ogCard("Bitácora", "Lo que construimos cada semana.", { kind: "blog", locale: "es" }),
            ogCard("Por país", "Monedas y tasas de cada mercado.", { kind: "country", locale: "es" }),
            ogCard("Guía para controlar tus gastos", "Cómo empezar en una tarde.", { kind: "guide", locale: "en" }),
        ];
        for (const card of cards) {
            expect(parseOgSearch(searchOf(ogImagePath(card)))).toEqual(card);
        }
    });

    it("parses back a card longer than the template draws", () => {
        const card = ogCard(
            `Gastos hormiga: qué son y cómo dejar de perder plata ${"sin darte cuenta ".repeat(10)}· Outlayr`,
            "El café, el delivery & la suscripción que olvidaste: 100% más de lo que crees. ".repeat(5),
            { accent: "green", day: "2026-12-04", kind: "blog", locale: "es", minutes: 8 }
        );
        expect(parseOgSearch(searchOf(ogImagePath(card)))).toEqual(card);
    });

    it("gets a new URL when anything the card draws changes", () => {
        const pairs = [
            [{ kind: "tool", locale: "es" }, { kind: "tool", locale: "es" }, "Dólar BCV hoy en Venezuela"],
            [
                { day: "2026-12-04", kind: "blog", locale: "es", minutes: 8 },
                { day: "2026-12-04", kind: "blog", locale: "es", minutes: 9 },
            ],
            [
                { day: "2026-12-04", kind: "blog", locale: "es", minutes: 8 },
                { day: "2026-12-05", kind: "blog", locale: "es", minutes: 8 },
            ],
            [
                { country: "VE", kind: "country", locale: "es" },
                { country: "CO", kind: "country", locale: "es" },
            ],
            [
                { day: "2026-12-04", kind: "legal", locale: "es" },
                { day: "2026-11-28", kind: "legal", locale: "es" },
            ],
            [
                { kind: "pricing", locale: "es", monthly: "US$4.99", yearly: "US$29.99" },
                { kind: "pricing", locale: "es", monthly: "US$5.99", yearly: "US$29.99" },
            ],
            [
                { kind: "pricing", locale: "es", monthly: "US$4.99", yearly: "US$29.99" },
                { kind: "pricing", locale: "es", monthly: "US$4.99", yearly: "US$39.99" },
            ],
            [
                { figure: "Bs. 935,48", kind: "tool", locale: "es", when: "4 dic 2026" },
                { figure: "Bs. 936,10", kind: "tool", locale: "es", when: "4 dic 2026" },
            ],
            [
                { figure: "Bs. 935,48", kind: "tool", locale: "es", when: "4 dic 2026" },
                { figure: "Bs. 935,48", kind: "tool", locale: "es", when: "5 dic 2026" },
            ],
        ] satisfies [OgOptions, OgOptions, string?][];
        for (const [before, after, title = "Dólar BCV hoy"] of pairs) {
            expect(ogImagePath(ogCard(title, "", after))).not.toBe(ogImagePath(ogCard("Dólar BCV hoy", "", before)));
        }
    });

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
