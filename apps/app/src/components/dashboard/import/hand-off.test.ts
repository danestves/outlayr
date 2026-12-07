import { describe, expect, it } from "vite-plus/test";

import { routeOf } from "./hand-off";

const pdf = () => new File([], "Statement.pdf", { type: "application/pdf" });

describe("routeOf", () => {
    it("routes by name when no source is selected", () => {
        expect(routeOf(pdf())).toBe("/import/file");
    });

    it("routes a picked file to the selected source's own flow", () => {
        expect(routeOf(pdf(), "moneyPro")).toBe("/import/money-pro");
        expect(routeOf(pdf(), "pdf")).toBe("/import/file");
    });
});
