import { cp, glob, readFile, realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, gzip } from "node:zlib";

import type { AstroIntegration } from "astro";

const COMPRESSIBLE = "**/*.{css,js,json,svg,txt,xml}";
const RESVG = "@resvg/resvg-js";

// Google cuts snippets by width, not count; these limits keep most results whole.
const TITLE_MAX = 65;
const DESCRIPTION_MAX = 165;
const TITLE = /<title>([^<]*)<\/title>/u;
const DESCRIPTION = /<meta content="([^"]*)" name="description"/u;
const ENTITY = /&(?:amp|quot|#39|lt|gt);/gu;
const ENTITIES: Record<string, string> = { "&#39;": "'", "&amp;": "&", "&gt;": ">", "&lt;": "<", "&quot;": '"' };

const brotli = promisify(brotliCompress);
const gz = promisify(gzip);

async function precompress(client: string) {
    for await (const file of glob(COMPRESSIBLE, { cwd: client })) {
        const full = path.join(client, file);
        const content = await readFile(full);
        await Promise.all([
            brotli(content).then((data) => writeFile(`${full}.br`, data)),
            gz(content).then((data) => writeFile(`${full}.gz`, data)),
        ]);
    }
}

const text = (html: string, pattern: RegExp) =>
    html.match(pattern)?.[1]?.replaceAll(ENTITY, (entity) => ENTITIES[entity] ?? entity);

async function checkSnippets(client: string) {
    const long: string[] = [];
    for await (const file of glob("**/*.html", { cwd: client })) {
        const html = await readFile(path.join(client, file), "utf-8");
        const title = text(html, TITLE) ?? "";
        const description = text(html, DESCRIPTION) ?? "";
        if (title.length > TITLE_MAX) {
            long.push(`${file}: title is ${title.length} characters: ${title}`);
        }
        if (description.length > DESCRIPTION_MAX) {
            long.push(`${file}: description is ${description.length} characters: ${description}`);
        }
    }
    if (long.length > 0) {
        throw new Error(
            `Titles over ${TITLE_MAX} or descriptions over ${DESCRIPTION_MAX} characters:\n${long.join("\n")}`
        );
    }
}

const packageRoot = (from: string, name: string) => path.dirname(createRequire(from).resolve(`${name}/package.json`));

// The image ships dist alone, so the one native package the server loads travels inside it.
async function copyResvg(server: string) {
    const resvg = await realpath(packageRoot(import.meta.url, RESVG));
    const manifest = path.join(resvg, "package.json");
    const { optionalDependencies }: { optionalDependencies: Record<string, string> } = JSON.parse(
        await readFile(manifest, "utf-8")
    );
    const installed = Object.keys(optionalDependencies).flatMap((name) => {
        try {
            return [[name, packageRoot(manifest, name)] as const];
        } catch {
            return [];
        }
    });
    for (const [name, from] of [[RESVG, resvg] as const, ...installed]) {
        await cp(from, path.join(server, "node_modules", name), { dereference: true, recursive: true });
    }
}

/** Makes dist complete: compressed copies of the public files, and the server's native package. */
export function buildOutput(): AstroIntegration {
    let server = "";
    return {
        hooks: {
            "astro:build:done": async ({ dir }) => {
                const client = fileURLToPath(dir);
                await Promise.all([checkSnippets(client), precompress(client), copyResvg(server)]);
            },
            "astro:config:done": ({ config }) => {
                server = fileURLToPath(config.build.server);
            },
        },
        name: "outlayr:build-output",
    };
}
