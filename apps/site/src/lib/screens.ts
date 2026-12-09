import { getImage } from "astro:assets";
import type { ComponentProps } from "react";

const FILES = import.meta.glob<ImageMetadata>("../assets/screens/**/*.webp", { eager: true, import: "default" });
const SPANISH = new Set(["04", "05", "06", "10", "log-an-expense"]);
const WIDTHS = [440, 880];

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

async function resized(src: ImageMetadata, sizes: string): Promise<ScreenImage> {
    const image = await getImage({ format: "webp", src, widths: WIDTHS });
    return { sizes, src: image.src, srcSet: image.srcSet.attribute };
}

export async function screenImages(name: string, locale: string, sizes: string): Promise<Screens<ScreenImage>> {
    const paths = screenPaths(name, locale);
    const [dark, light] = await Promise.all([
        resized(screenFile(paths.dark), sizes),
        resized(screenFile(paths.light), sizes),
    ]);
    return { dark, light };
}
