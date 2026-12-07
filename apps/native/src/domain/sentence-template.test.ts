import { describe, expect, it } from "vite-plus/test";

import { parseSentence, sentenceSlotNames } from "./sentence-template";

const words = (template: string) => parseSentence(template).map((cluster) => cluster.atoms.map((a) => a.value));

describe("parseSentence", () => {
    it("reads a placeholder as a slot atom", () => {
        expect(parseSentence("Spent {amount}")).toStrictEqual([
            { atoms: [{ kind: "text", value: "Spent" }] },
            { atoms: [{ kind: "slot", value: "amount" }] },
        ]);
    });

    it("keeps Spanish opening punctuation in the following cluster", () => {
        expect(words("¿{amount}?")).toStrictEqual([["¿", "amount", "?"]]);
    });

    it("preserves the template's own slot order", () => {
        expect(sentenceSlotNames("{a} then {b}")).toStrictEqual(["a", "b"]);
        expect(sentenceSlotNames("{b} then {a}")).toStrictEqual(["b", "a"]);
    });

    it("does not carry regex state between calls", () => {
        const template = "{a} {b}";
        expect(sentenceSlotNames(template)).toStrictEqual(sentenceSlotNames(template));
    });
});
