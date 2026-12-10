import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

// Raise a limit on purpose when a change earns it; keep about 5% headroom over the measured size.
// A route's closure is what a signed-in visitor downloads before the page works: the entry plus its route chunks.
const BUDGETS = [
    { chunks: 61, gzipKb: 394, name: "entry" },
    { chunks: 214, gzipKb: 823, name: "/", routeId: "/_account/_app/" },
    { chunks: 254, gzipKb: 1022, name: "/transactions", routeId: "/_account/_app/transactions" },
];
const CSS_BUDGET_GZIP_KB = 51;

const OUTPUT = resolve(import.meta.dirname, "../.output");
const ASSETS = join(OUTPUT, "public/assets");
// Static `import … from "./x.js"`, `import "./x.js"` and `export … from "./x.js"`; `import("./x.js")` never matches.
const STATIC_IMPORT = /(?:import|export)\s*(?:[\w$*{},\s]*?from\s*)?["']\.\/(?<chunk>[^"']+\.js)["']/g;

interface StartManifest {
    routes: Record<string, { children?: string[]; preloads?: string[]; scripts?: { attrs: { src?: string } }[] }>;
}

const manifestFile = readdirSync(join(OUTPUT, "server")).find((file) => file.startsWith("_tanstack-start-manifest"));
if (!manifestFile) {
    throw new Error("No TanStack Start manifest in .output/server. Run `vp build` first.");
}
const { tsrStartManifest }: { tsrStartManifest: () => StartManifest } = await import(
    pathToFileURL(join(OUTPUT, "server", manifestFile)).href
);
const { routes } = tsrStartManifest();
const entrySrc = routes.__root__?.scripts?.[0]?.attrs.src;
if (!entrySrc) {
    throw new Error(`${manifestFile} names no client entry script.`);
}
const parents = new Map(
    Object.entries(routes).flatMap(([id, route]) => (route.children ?? []).map((child) => [child, id] as const))
);

const asChunk = (src: string) => src.replace(/^\/assets\//, "");
const visit = (chunk: string, graph: Set<string>) => {
    if (graph.has(chunk)) {
        return;
    }
    graph.add(chunk);
    for (const { groups } of readFileSync(join(ASSETS, chunk), "utf-8").matchAll(STATIC_IMPORT)) {
        if (groups?.chunk) {
            visit(groups.chunk, graph);
        }
    }
};
const closure = (routeId?: string) => {
    const graph = new Set<string>();
    visit(asChunk(entrySrc), graph);
    for (let id = routeId; id !== undefined; id = parents.get(id)) {
        const route = routes[id];
        if (!route) {
            throw new Error(`${manifestFile} has no route ${id}.`);
        }
        for (const src of route.preloads ?? []) {
            if (src.endsWith(".js")) {
                visit(asChunk(src), graph);
            }
        }
    }
    return graph;
};

const gzipCache = new Map<string, number>();
const gzipBytes = (file: string) => {
    const bytes = gzipCache.get(file) ?? gzipSync(readFileSync(join(ASSETS, file)), { level: 9 }).length;
    gzipCache.set(file, bytes);
    return bytes;
};
const kb = (bytes: number) => Math.round(bytes / 102.4) / 10;
const totalKb = (files: Iterable<string>) => kb([...files].reduce((sum, file) => sum + gzipBytes(file), 0));

const entry = closure();
console.log(`Entry ${entrySrc}, largest chunks:`);
for (const chunk of [...entry].toSorted((a, b) => gzipBytes(b) - gzipBytes(a)).slice(0, 8)) {
    console.log(`  ${kb(gzipBytes(chunk)).toFixed(1).padStart(7)} KB  ${chunk}`);
}

const rows = BUDGETS.map(({ chunks, gzipKb, name, routeId }) => {
    const graph = routeId ? closure(routeId) : entry;
    return { budgetChunks: chunks, budgetKb: gzipKb, chunks: graph.size, js: name, kbGz: totalKb(graph) };
});
const cssKb = totalKb(readdirSync(ASSETS).filter((file) => file.endsWith(".css")));
const over = [
    ...rows.filter((row) => row.kbGz > row.budgetKb || row.chunks > row.budgetChunks).map((row) => row.js),
    ...(cssKb > CSS_BUDGET_GZIP_KB ? ["css"] : []),
];
console.table([...rows, { budgetChunks: "", budgetKb: CSS_BUDGET_GZIP_KB, chunks: "", js: "css (all)", kbGz: cssKb }]);

if (over.length > 0) {
    console.error(`Over budget: ${over.join(", ")}. Shrink it, or raise the budget in ${import.meta.filename}.`);
    process.exitCode = 1;
}
