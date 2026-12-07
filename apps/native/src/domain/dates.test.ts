import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { formatDueDay } from "./dates";

describe("formatDueDay", () => {
    const FIRE = new Date(2026, 9, 8, 8, 0);

    it("counts calendar days from the moment it is read, not elapsed hours", () => {
        expect(formatDueDay(new Date(2026, 9, 8), FIRE, "en")).toBe("Today");
        expect(formatDueDay(new Date(2026, 9, 9), FIRE, "en")).toBe("Tomorrow");
        expect(formatDueDay(new Date(2026, 9, 9), FIRE, "es")).toBe("Mañana");
    });
});

function headerInMadrid(...parts: number[]): string {
    const probe = join(import.meta.dirname, "dst-probe.ts");
    return execFileSync(process.execPath, ["--import", "tsx", probe, "header", ...parts.map(String)], {
        encoding: "utf-8",
        env: { ...process.env, TZ: "Europe/Madrid" },
    });
}

describe("naming yesterday across a clock shift", () => {
    it("still says YESTERDAY the day after springing forward", () => {
        expect(headerInMadrid(2025, 2, 30, 9, 0, 2025, 2, 31, 10, 0)).toBe("YESTERDAY");
    });

    it("still says YESTERDAY the day after falling back", () => {
        expect(headerInMadrid(2025, 9, 26, 9, 0, 2025, 9, 27, 10, 0)).toBe("YESTERDAY");
    });
});
