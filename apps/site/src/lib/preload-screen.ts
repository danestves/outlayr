// The saved theme can override prefers-color-scheme. Run after THEME_SCRIPT to fetch only the visible plate.
export const PRELOAD_SCREEN = `if (matchMedia("(min-width: 64rem)").matches) {
    const { light, dark, sizes } = document.currentScript.dataset;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.fetchPriority = "high";
    link.imageSizes = sizes;
    link.imageSrcset = document.documentElement.dataset.theme === "dark" ? dark : light;
    document.head.append(link);
}`;
