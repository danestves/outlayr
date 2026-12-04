import { describe, expect, it } from "vite-plus/test";

import type { PickOption } from "@/components/ui/pick";

import { foldPickText, pickMarkRange, pickMatches } from "./pick-match";

const option = (label: string, extra: Partial<PickOption> = {}): PickOption => ({ label, value: label, ...extra });

describe("pickMatches", () => {
    it("ignores accents and case", () => {
        expect(pickMatches(option("Alimentación"), "alimentacion")).toBe(true);
        expect(pickMatches(option("Bolívar"), "BOLIVAR")).toBe(true);
    });

    it("matches the secondary line and the short code", () => {
        expect(pickMatches(option("Bolívar", { secondary: "VES · Venezuela" }), "venezuela")).toBe(true);
        expect(pickMatches(option("Venezuelan Bolívar", { short: "VES" }), "ves")).toBe(true);
    });

    it("keeps every option while the query is empty", () => {
        expect(pickMatches(option("Alimentación"), "   ")).toBe(true);
    });
});

describe("pickMarkRange", () => {
    it("points at the accented slice of the original label", () => {
        expect(pickMarkRange("Alimentación", "alimentacion")).toStrictEqual({ end: 12, start: 0 });
        expect(pickMarkRange("Bolívar", "bolivar")).toStrictEqual({ end: 7, start: 0 });
    });

    it("marks a match in the middle", () => {
        expect(pickMarkRange("Peso boliviano", "bol")).toStrictEqual({ end: 8, start: 5 });
    });

    it("returns null when the folded query is absent", () => {
        expect(pickMarkRange("Bolívar", "vet")).toBeNull();
        expect(pickMarkRange("Bolívar", "  ")).toBeNull();
    });
});

describe("foldPickText", () => {
    it("drops combining marks", () => {
        expect(foldPickText("Alimentación")).toBe("alimentacion");
    });
});
