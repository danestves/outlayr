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

    it("only splits when the connector names a capitalized person", () => {
        expect(readSentence("café con leche 3,50")).toMatchObject({ split: false, splitWith: null });
        expect(readSentence("café com leite 3,50")).toMatchObject({ split: false, splitWith: null });
        expect(readSentence("coffee with oat milk 4")).toMatchObject({ split: false, splitWith: null });
        expect(readSentence("cena con Ana 40")).toMatchObject({ name: "Cena", split: true, splitWith: "Ana" });
        expect(readSentence("dinner with Sam 30")).toMatchObject({ name: "Dinner", split: true, splitWith: "Sam" });
        expect(readSentence("lunch With Ana 24")).toMatchObject({ name: "Lunch", split: true, splitWith: "Ana" });
    });
});
