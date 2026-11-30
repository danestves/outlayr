import { describe, expect, it } from "vite-plus/test";

import { CATEGORY_PALETTE, SUGGESTED_CATEGORY_PRESETS } from "@/data/categories-core";

import { curtainShade, glyphShade, TILE_WASH_OPACITY, withAlpha } from "./shade";

/** Deliberately not imported from `color.ts`: an independent oracle checks it against the spec. */
function contrast(aHex: string, bHex: string): number {
    const toRgb = (hex: string): [number, number, number] => {
        const v = hex.replace("#", "");
        const int = Number.parseInt(v, 16);
        return [((int >> 16) & 255) / 255, ((int >> 8) & 255) / 255, (int & 255) / 255];
    };
    const lum = (c: [number, number, number]) => {
        const ch = (x: number) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
        return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
    };
    const l1 = lum(toRgb(aHex));
    const l2 = lum(toRgb(bHex));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Literals from `global.css`, so this stays independent of `shade.ts`. */
const PLANES = {
    dark: ["#0e0c08", "#17150f", "#201d15", "#2a251b"],
    light: ["#ebe8e0", "#efece4", "#f2f0ea", "#f8f6f1"],
};

function washOver(hex: string, planeHex: string): string {
    const toBytes = (value: string) => {
        const int = Number.parseInt(value.replace("#", ""), 16);
        return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
    };
    const tint = toBytes(hex);
    const sheet = toBytes(planeHex);
    const t = 1 - TILE_WASH_OPACITY;
    return `#${tint
        .map((c, i) =>
            Math.round(c * (1 - t) + (sheet[i] ?? 0) * t)
                .toString(16)
                .padStart(2, "0")
        )
        .join("")}`;
}

const PALETTE = [
    ...new Set([
        ...CATEGORY_PALETTE,
        ...[...SUGGESTED_CATEGORY_PRESETS.expense, ...SUGGESTED_CATEGORY_PRESETS.income].map((preset) => preset.color),
    ]),
];

describe("withAlpha", () => {
    it("converts #RRGGBB to rgba", () => {
        expect(withAlpha("#3AD6B2", 0.5)).toBe("rgba(58, 214, 178, 0.5)");
    });

    it("expands #RGB shorthand", () => {
        expect(withAlpha("#F00", 1)).toBe("rgba(255, 0, 0, 1)");
    });

    it("clamps alpha into 0..1", () => {
        expect(withAlpha("#000000", -3)).toBe("rgba(0, 0, 0, 0)");
        expect(withAlpha("#000000", 9)).toBe("rgba(0, 0, 0, 1)");
    });

    it("returns the input untouched when the hex is malformed", () => {
        expect(withAlpha("not-a-color", 0.4)).toBe("not-a-color");
        expect(withAlpha("#12345", 0.4)).toBe("#12345");
    });
});

describe("curtainShade", () => {
    it("always lightens in light mode and darkens in dark mode", () => {
        for (const hex of PALETTE) {
            const light = contrast(curtainShade(hex, false), "#ffffff");
            const dark = contrast(curtainShade(hex, true), "#ffffff");
            expect(light <= dark).toBeTruthy();
        }
    });

    it("returns the input untouched when the hex is malformed", () => {
        expect(curtainShade("nope", true)).toBe("nope");
    });
});

describe("glyphShade", () => {
    it("clears the contrast target on its wash over every plane of the theme, for every palette tint", () => {
        const misses: string[] = [];
        for (const isDark of [false, true]) {
            for (const hex of PALETTE) {
                const shade = glyphShade(hex, isDark);
                for (const plane of PLANES[isDark ? "dark" : "light"]) {
                    const ratio = contrast(shade, washOver(hex, plane));
                    if (ratio < 3.5) {
                        misses.push(`${hex} on ${plane}: ${ratio.toFixed(3)}`);
                    }
                }
            }
        }
        expect(misses).toStrictEqual([]);
    });

    it("leaves a tint that already contrasts untouched", () => {
        expect(glyphShade("#101010", false)).toBe("#101010");
    });

    it("returns the input untouched when the hex is malformed", () => {
        expect(glyphShade("#zzz", false)).toBe("#zzz");
    });
});
