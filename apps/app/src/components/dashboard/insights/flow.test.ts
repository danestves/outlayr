import { describe, expect, it } from "vite-plus/test";

import { flowOf } from "./flow";

const spend = (id: string, value: number) => ({
    link: { source: "hub", target: `out:${id}`, value },
    node: { color: "#e2643f", id: `out:${id}`, label: id },
});

describe("flowOf", () => {
    const spending = [
        spend("rent", 50),
        spend("food", 20),
        spend("fun", 9),
        spend("bus", 8),
        spend("gym", 2),
        spend("app", 1),
    ];
    const input = {
        links: [
            { source: "in:pay", target: "hub", value: 120 },
            { source: "hub", target: "kept", value: 30 },
            ...spending.map((each) => each.link),
        ],
        nodes: [
            { id: "hub" },
            { color: "#3a9bb5", id: "in:pay", label: "Pay" },
            { id: "kept" },
            ...spending.map((each) => each.node),
        ],
    };

    it("folds the small categories into one band without losing their money, and keeps every row", () => {
        const flow = flowOf(input);
        expect(flow.targets.map((band) => [band.id, band.amount])).toEqual([
            ["out:rent", 50],
            ["out:food", 20],
            ["out:fun", 9],
            ["out:bus", 8],
            ["other", 3],
            ["kept", 30],
        ]);
        expect(flow.rows.map((row) => row.id)).toEqual(["rent", "food", "fun", "bus", "gym", "app", "kept"]);
    });
});
