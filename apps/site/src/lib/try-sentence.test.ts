import { describe, expect, it } from "vite-plus/test";

import { readSentence } from "./try-sentence";

describe("readSentence", () => {
    it("reads a comma as the decimal separator", () => {
        expect(readSentence("café 3,50")).toMatchObject({
            amount: 3.5,
            category: "coffee",
            currency: null,
            name: "Café",
        });
    });

    it("keeps thousands separators out of the amount", () => {
        expect(readSentence("$1,200.50 flight to Lisbon")).toMatchObject({
            amount: 1200.5,
            currency: "USD",
        });
        expect(readSentence("rent 1.200 eur").amount).toBe(1200);
    });

    it("leaves the amount empty when there is no number", () => {
        expect(readSentence("groceries at Lidl")).toMatchObject({ amount: null, category: "groceries" });
    });

    it("takes the person out of the name when a split names them", () => {
        expect(readSentence("lunch with Ana 24, split")).toMatchObject({
            amount: 24,
            name: "Lunch",
            split: true,
            splitWith: "Ana",
        });
        expect(readSentence("Mittagessen mit Anna 24, teilen")).toMatchObject({
            name: "Mittagessen",
            splitWith: "Anna",
        });
    });

    it("keeps a multi-letter capitalized name whole", () => {
        expect(readSentence("lunch with McKenna 24, split")).toMatchObject({
            amount: 24,
            name: "Lunch",
            splitWith: "McKenna",
        });
    });

    it("only splits when the connector names a capitalized person", () => {
        expect(readSentence("café con leche 3,50")).toMatchObject({ split: false, splitWith: null });
        expect(readSentence("café com leite 3,50")).toMatchObject({ split: false, splitWith: null });
        expect(readSentence("coffee with oat milk 4")).toMatchObject({ split: false, splitWith: null });
        expect(readSentence("cena con Ana 40")).toMatchObject({ name: "Cena", split: true, splitWith: "Ana" });
        expect(readSentence("dinner with Sam 30")).toMatchObject({ name: "Dinner", split: true, splitWith: "Sam" });
        expect(readSentence("lunch With Ana 24")).toMatchObject({ name: "Lunch", split: true, splitWith: "Ana" });
    });

    it("reads R$ as the Brazilian real", () => {
        expect(readSentence("R$ 20 almoço")).toMatchObject({ amount: 20, currency: "BRL", name: "Almoço" });
    });

    it("reads the day and the repeat in other languages", () => {
        expect(readSentence("uber 14 ayer")).toMatchObject({ category: "transport", day: "yesterday", name: "Uber" });
        expect(readSentence("netflix 12,99 chaque mois")).toMatchObject({
            amount: 12.99,
            category: "subscriptions",
            name: "Netflix",
            repeats: true,
        });
    });

    it("does not match a keyword inside a longer word", () => {
        expect(readSentence("steak 18").category).toBeNull();
    });
});
