import { describe, expect, it } from "vite-plus/test";

import { partsByEntry, rowsByPart, rowsWithin } from "./split";

const run = { amount: 4000, amountUsd: 100, categoryId: "food", id: "run", note: "groceries run" };
const taxi = { amount: 800, amountUsd: 20, categoryId: "taxi", id: "taxi", note: "taxi" };
const parts = partsByEntry([
    { amount: 2000, categoryId: "food", deletedAt: null, transactionId: "run" },
    { amount: 1000, categoryId: "snacks", deletedAt: null, transactionId: "run" },
    { amount: 1000, categoryId: "home", deletedAt: null, transactionId: "run" },
]);
const idOf = ({ id }: { id: string }) => id;

describe("rowsByPart", () => {
    it("shares the dollars along with the amount", () => {
        expect(rowsByPart([run, taxi], parts, idOf)).toStrictEqual([
            { ...run, amount: 2000, amountUsd: 50 },
            { ...run, amount: 1000, amountUsd: 25, categoryId: "snacks" },
            { ...run, amount: 1000, amountUsd: 25, categoryId: "home" },
            taxi,
        ]);
    });

    it("shares the amount a bank correction left when the parts still hold the old one", () => {
        expect(rowsByPart([{ ...run, amount: 4400, amountUsd: 110 }], parts, idOf)).toStrictEqual([
            { ...run, amount: 2200, amountUsd: 55 },
            { ...run, amount: 1100, amountUsd: 27.5, categoryId: "snacks" },
            { ...run, amount: 1100, amountUsd: 27.5, categoryId: "home" },
        ]);
    });
});

describe("rowsWithin", () => {
    it("lists an entry once, for what its parts in scope come to", () => {
        const scope = new Set<string | null>(["food", "snacks"]);
        expect(rowsWithin([run, taxi], parts, idOf, (id) => scope.has(id))).toStrictEqual([
            { ...run, amount: 3000, amountUsd: 75 },
        ]);
    });
});
