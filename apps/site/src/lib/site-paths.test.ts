import { readdirSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vite-plus/test";

import tools from "../content/tools.content";
import { SITE_PATHS } from "./site-paths";

const EXTENSION = /\.(?:mdx|yaml)$/u;

function slugs(folder: string): string[] {
    const files = readdirSync(join(import.meta.dirname, "../../content", folder), {
        recursive: true,
        encoding: "utf-8",
    });
    return files
        .filter((file) => EXTENSION.test(file))
        .map((file) => file.split("/").at(-1)?.replace(EXTENSION, "") ?? file);
}

it.each([
    ["compare", slugs("compare")],
    ["countries", slugs("countries")],
    ["guides", slugs("guides")],
    ["tools", Object.keys(tools.content.pages)],
])("lists every page under /%s", (hub, written) => {
    const listed = SITE_PATHS.filter((path) => path.startsWith(`/${hub}/`));
    expect(listed.toSorted()).toEqual([...new Set(written)].map((slug) => `/${hub}/${slug}`).toSorted());
});
