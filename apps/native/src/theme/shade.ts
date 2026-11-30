/** Falls back to the raw input on a malformed hex. */
export function withAlpha(hex: string, alpha: number): string {
    const parsed = parseHex(hex);
    if (!parsed) {
        return hex;
    }
    const clamped = Math.max(0, Math.min(1, alpha));
    return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${clamped})`;
}

function byteToHex(v: number): string {
    return Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, "0");
}

export function curtainShade(hex: string, isDark: boolean): string {
    const parsed = parseHex(hex);
    if (!parsed) {
        return hex;
    }
    const mix = (channel: number) => (isDark ? channel * 0.55 : channel * 0.5 + 255 * 0.5);
    return `#${byteToHex(mix(parsed.r))}${byteToHex(mix(parsed.g))}${byteToHex(mix(parsed.b))}`;
}

/** `CategoryTileShading.washOpacity`: the tint's alpha behind a category glyph. */
export const TILE_WASH_OPACITY = 0.22;
/** `CategoryTileShading.targetContrast`: WCAG graphics minimum, with headroom. */
const TARGET_CONTRAST = 3.5;

/** Normalized sRGB triple, each channel 0–1. */
export type Rgb = readonly [number, number, number];

/** Restated from `global.css`, not read from `useColors`: no hook mid-bisection. */
const PAPER_GROUND: Rgb = [0.949, 0.941, 0.918];
const DARK_GROUND: Rgb = [0.09, 0.082, 0.059];
/** The lightest and darkest planes a tile sits on per theme: `--surface`, then the
 *  light `--color-surface-tertiary` and the dark `--grouped-background`. */
const LIGHT_PLANES = ["#f8f6f1", "#ebe8e0"].map(hexToRgb);
const DARK_PLANES = ["#2a251b", "#0e0c08"].map(hexToRgb);

/** Shades a tint until it clears the target on its wash over every plane of the theme. */
export function glyphShade(hex: string, isDark: boolean): string {
    const parsed = parseHex(hex);
    if (!parsed) {
        return hex;
    }
    const tint: Rgb = [parsed.r / 255, parsed.g / 255, parsed.b / 255];
    // Checking one ground let a tile on dark `--surface` drop to 2.9:1. Both sides are measured as the 8-bit
    // pixels the screen composites, since rounding alone can land a glyph under the target.
    const washes = (isDark ? DARK_PLANES : LIGHT_PLANES).map((plane) =>
        toBytes(mixRgb(tint, plane, 1 - TILE_WASH_OPACITY))
    );
    const worstContrast = (glyph: Rgb) => Math.min(...washes.map((wash) => contrastRatio(toBytes(glyph), wash)));

    if (worstContrast(tint) >= TARGET_CONTRAST) {
        return hex;
    }

    const anchor = worstContrast(DARK_GROUND) >= worstContrast(PAPER_GROUND) ? DARK_GROUND : PAPER_GROUND;

    let lo = 0;
    let hi = 1;
    for (let index = 0; index < 10; index += 1) {
        const mid = (lo + hi) / 2;
        if (worstContrast(mixRgb(tint, anchor, mid)) >= TARGET_CONTRAST) {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    const shaded = mixRgb(tint, anchor, hi);
    return rgbToHex(worstContrast(shaded) >= TARGET_CONTRAST ? shaded : anchor);
}

function hexToRgb(hex: string): Rgb {
    const parsed = parseHex(hex) ?? { b: 0, g: 0, r: 0 };
    return [parsed.r / 255, parsed.g / 255, parsed.b / 255];
}

function byteUnit(v: number): number {
    return Math.round(Math.max(0, Math.min(1, v)) * 255) / 255;
}

function toBytes(c: Rgb): Rgb {
    return [byteUnit(c[0]), byteUnit(c[1]), byteUnit(c[2])];
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
    return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
}

function linearChannel(v: number): number {
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(c: Rgb): number {
    return 0.2126 * linearChannel(c[0]) + 0.7152 * linearChannel(c[1]) + 0.0722 * linearChannel(c[2]);
}

function contrastRatio(a: Rgb, b: Rgb): number {
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function unitToHex(v: number): string {
    return Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, "0");
}

export function rgbToHex(c: Rgb): string {
    return `#${unitToHex(c[0])}${unitToHex(c[1])}${unitToHex(c[2])}`;
}

function parseHex(hex: string): { r: number; g: number; b: number } | null {
    let value = hex.replace("#", "").trim();
    if (value.length === 3) {
        value = [...value].map((c) => c + c).join("");
    }
    if (value.length !== 6) {
        return null;
    }
    const int = Number.parseInt(value, 16);
    if (Number.isNaN(int)) {
        return null;
    }
    return {
        // oxlint-disable-next-line no-bitwise -- `int` is the hex parsed as one packed 24-bit word; the channels are its bytes
        b: int & 255,
        // oxlint-disable-next-line no-bitwise -- `int` is the hex parsed as one packed 24-bit word; the channels are its bytes
        g: (int >> 8) & 255,
        // oxlint-disable-next-line no-bitwise -- `int` is the hex parsed as one packed 24-bit word; the channels are its bytes
        r: (int >> 16) & 255,
    };
}
