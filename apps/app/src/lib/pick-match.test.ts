import { describe, expect, it } from "vite-plus/test";

import type { PickOption } from "@/components/ui/pick";

import { pickMatches } from "./pick-match";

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
});
