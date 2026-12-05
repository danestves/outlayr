import { describe, expect, it } from "vite-plus/test";

import { OG_TITLE_LIMIT, ogCard, ogImagePath } from "@/lib/og";

import { parseOgSearch } from "./params";

const searchOf = (path: string) => new URL(path, "https://tryoutlayr.com").searchParams;

describe("og.png URL", () => {
    it("parses back to the card a page built, even past the length limits", () => {
        const card = ogCard(
            `Gastos hormiga: qué son y cómo dejar de perder plata ${"sin darte cuenta ".repeat(10)}· Outlayr`,
            "El café, el delivery & la suscripción que olvidaste: 100% más de lo que crees. ".repeat(5),
            { accent: "green", kind: "blog", locale: "es" }
        );
        expect(parseOgSearch(searchOf(ogImagePath(card)))).toEqual(card);
    });

    it("gets a new URL when the title changes", () => {
        const before = ogCard("Dólar BCV hoy", "", { kind: "tool", locale: "es" });
        const after = ogCard("Dólar BCV hoy en Venezuela", "", { kind: "tool", locale: "es" });
        expect(ogImagePath(after)).not.toBe(ogImagePath(before));
    });

    it("refuses text and options the template does not draw", () => {
        const valid = { kind: "blog", locale: "es", title: "Hola" };
        const refused = [
            { ...valid, accent: "#ff0000" },
            { ...valid, kind: "admin" },
            { ...valid, locale: "xx" },
            { ...valid, title: "a".repeat(OG_TITLE_LIMIT + 1) },
            { ...valid, title: "" },
            { ...valid, title: "Hola\u0000" },
        ];
        for (const search of refused) {
            expect(parseOgSearch(new URLSearchParams(search))).toBeUndefined();
        }
    });
});
