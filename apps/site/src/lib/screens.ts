import { getImage } from "astro:assets";
import type { ComponentProps } from "react";

// Importing download-only dark shots here makes Astro emit an extra copy of each original.
const FILES = import.meta.glob<ImageMetadata>(
    ["../assets/screens/**/*.webp", "!../assets/screens/**/{05,06,log-an-expense}-dark.webp"],
    { eager: true, import: "default" }
);
const SPANISH = new Set(["04", "05", "06", "10", "log-an-expense"]);
const FALLBACK_WIDTH = 440;

export type ScreenImage = Required<Pick<ComponentProps<"img">, "sizes" | "src" | "srcSet">>;
export interface Screens<Image> {
    dark: Image;
    light: Image;
}

function screenFile(path: string): ImageMetadata {
    const file = FILES[`../assets/screens/${path}.webp`];
    if (!file) {
        throw new Error(`src/assets/screens has no ${path}.webp`);
    }
    return file;
}

function screenPaths(name: string, locale: string): Screens<string> {
    const base = locale === "es" && SPANISH.has(name) ? `es/${name}` : name;
    return { dark: `${base}-dark`, light: base };
}

/** The full-size screenshots people download, from pages/screens. */
export function screenUrls(name: string, locale: string): Screens<string> {
    const paths = screenPaths(name, locale);
    return { dark: `/screens/${paths.dark}.webp`, light: `/screens/${paths.light}.webp` };
}

// The /screens download already serves the original, so only encode the smaller candidate.
export async function screenImage(
    name: string,
    locale: string,
    theme: keyof Screens<string>,
    sizes: string
): Promise<ScreenImage> {
    const path = screenPaths(name, locale)[theme];
    const src = screenFile(path);
    const image = await getImage({ format: "webp", src, width: FALLBACK_WIDTH });
    return { sizes, src: image.src, srcSet: `${image.src} ${FALLBACK_WIDTH}w, /screens/${path}.webp ${src.width}w` };
}

export async function screenImages(name: string, locale: string, sizes: string): Promise<Screens<ScreenImage>> {
    const [dark, light] = await Promise.all([
        screenImage(name, locale, "dark", sizes),
        screenImage(name, locale, "light", sizes),
    ]);
    return { dark, light };
}
