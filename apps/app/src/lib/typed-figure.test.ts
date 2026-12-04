import { expect, it } from "vite-plus/test";

import { readCurrencyAmount } from "./currency-amount";
import { typedFigure } from "./typed-figure";

const ENGLISH = "en-US";
const held = (figure: string) =>
    figure.trim() === "" || figure.trim() === "." || readCurrencyAmount(figure, "USD", ENGLISH) !== null;

const typeInto = (keys: string, start = "") => {
    let shown = start;
    let labelled = false;
    for (const key of keys) {
        const typed = typedFigure(shown + key, labelled);
        ({ labelled } = typed);
        if (held(typed.figure)) {
            shown = typed.figure;
        }
    }
    return readCurrencyAmount(shown, "USD", ENGLISH)?.amount ?? null;
};

it("keeps the figure when a currency label is typed before it", () => {
    expect(typeInto("Cg. 500.00")).toBe(500);
    expect(typeInto("Bs. 1250.5")).toBe(1250.5);
    expect(typeInto("$ 25")).toBe(25);
});

it("keeps the figure when a currency label is typed after it", () => {
    expect(typeInto("500 Bs")).toBe(500);
});

it("leaves ordinary typing alone", () => {
    expect(typeInto(".5")).toBe(0.5);
    expect(typeInto("12.50")).toBe(12.5);
    expect(typedFigure("1,5", false)).toStrictEqual({ figure: "1,5", labelled: false });
});

it("keeps an apostrophe so the grouping rule can read it", () => {
    expect(typedFigure("1'25'000.50", false)).toStrictEqual({
        figure: "1'25'000.50",
        labelled: false,
    });
});
