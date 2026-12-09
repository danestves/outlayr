import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

// Raise a limit on purpose when a change earns it; keep about 5% headroom over the measured size.
const BUDGETS = {
    entryGzipKb: 345,
    entryChunks: 61,
    cssGzipKb: 51,
};

const OUTPUT = resolve(import.meta.dirname, "../.output");
const ASSETS = join(OUTPUT, "public/assets");
// Static `import … from "./x.js"`, `import "./x.js"` and `export … from "./x.js"`; `import("./x.js")` never matches.
const STATIC_IMPORT = /(?:import|export)\s*(?:[\w$*{},\s]*?from\s*)?["']\.\/(?<chunk>[^"']+\.js)["']/g;

interface StartManifest {
    routes: { __root__: { scripts?: { attrs: { src?: string } }[] } };
}

const manifestFile = readdirSync(join(OUTPUT, "server")).find((file) => file.startsWith("_tanstack-start-manifest"));
if (!manifestFile) {
    throw new Error("No TanStack Start manifest in .output/server. Run `vp build` first.");
}
const { tsrStartManifest }: { tsrStartManifest: () => StartManifest } = await import(
    pathToFileURL(join(OUTPUT, "server", manifestFile)).href
);
const entrySrc = tsrStartManifest().routes.__root__.scripts?.[0]?.attrs.src;
if (!entrySrc) {
    throw new Error(`${manifestFile} names no client entry script.`);
}

const gzipBytes = (file: string) => gzipSync(readFileSync(file), { level: 9 }).length;

const graph = new Set<string>();
const visit = (chunk: string) => {
    if (graph.has(chunk)) {
        return;
    }
    graph.add(chunk);
    for (const { groups } of readFileSync(join(ASSETS, chunk), "utf-8").matchAll(STATIC_IMPORT)) {
        if (groups?.chunk) {
            visit(groups.chunk);
        }
    }
};
visit(entrySrc.replace(/^\/assets\//, ""));

const sizes = [...graph]
    .map((chunk) => ({ chunk, gzip: gzipBytes(join(ASSETS, chunk)) }))
    .toSorted((a, b) => b.gzip - a.gzip);
const kb = (bytes: number) => Math.round(bytes / 102.4) / 10;
const entryGzipKb = kb(sizes.reduce((sum, { gzip }) => sum + gzip, 0));
const cssGzipKb = kb(
    readdirSync(ASSETS)
        .filter((file) => file.endsWith(".css"))
        .reduce((sum, file) => sum + gzipBytes(join(ASSETS, file)), 0)
);

const rows = [
    { metric: "Entry graph JS (KB gz)", actual: entryGzipKb, budget: BUDGETS.entryGzipKb },
    { metric: "Entry graph chunks", actual: graph.size, budget: BUDGETS.entryChunks },
    { metric: "CSS (KB gz)", actual: cssGzipKb, budget: BUDGETS.cssGzipKb },
];
console.log(`Entry ${entrySrc}, largest chunks:`);
for (const { chunk, gzip } of sizes.slice(0, 8)) {
    console.log(`  ${kb(gzip).toFixed(1).padStart(7)} KB  ${chunk}`);
}
console.table(rows.map((row) => ({ ...row, ok: row.actual <= row.budget ? "yes" : "OVER" })));

const over = rows.filter((row) => row.actual > row.budget);
if (over.length > 0) {
    console.error(
        `Over budget: ${over.map((row) => row.metric).join(", ")}. Shrink it, or raise BUDGETS in ${import.meta.filename}.`
    );
    process.exitCode = 1;
}
