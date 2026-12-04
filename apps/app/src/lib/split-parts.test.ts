import { describe, expect, it } from "vite-plus/test";

import { settleParts } from "./split-parts";
import type { PartRow } from "./split-parts";

const row = (amount: number, text: string | null, categoryId: string | null = null): PartRow => ({
    amount,
    categoryId,
    text,
});

describe("settling split parts", () => {
    it("holds every part whose text is still a draft and names it", () => {
        const settled = settleParts([row(10, "7,5"), row(90, null)], 100, "USD", 2, "en-US");
        expect(settled.pending).toStrictEqual([0]);
        expect(settled.rows).toStrictEqual([row(10, "7,5"), row(90, null)]);
    });

    it("refuses a text it cannot read and keeps the settled amount", () => {
        const settled = settleParts([row(10, "1,23,456"), row(90, null)], 100, "USD", 2, "en-US");
        expect(settled.pending).toStrictEqual([0]);
        expect(settled.rows[0]).toStrictEqual(row(10, "1,23,456"));
    });

    it("settles every readable part in order and clears its text", () => {
        const settled = settleParts([row(10, "40"), row(90, "60")], 100, "USD", 2, "en-US");
        expect(settled.pending).toStrictEqual([]);
        expect(settled.rows).toStrictEqual([row(40, null), row(60, null)]);
    });

    it("settles one part and rebalances the other, keeping only a pending text", () => {
        const settled = settleParts([row(10, "40"), row(90, "5,")], 100, "USD", 2, "en-US");
        expect(settled.pending).toStrictEqual([1]);
        expect(settled.rows).toStrictEqual([row(40, null), row(60, "5,")]);
    });

    it("reads each part in the number locale's decimal mark", () => {
        const settled = settleParts([row(10, "40,5"), row(90, null)], 100, "USD", 2, "de-DE");
        expect(settled.pending).toStrictEqual([]);
        expect(settled.rows).toStrictEqual([row(40.5, null), row(59.5, null)]);
    });
});
