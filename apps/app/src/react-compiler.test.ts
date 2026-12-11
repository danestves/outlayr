import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { transformSync } from "oxc-transform-react";
import { describe, expect, it } from "vite-plus/test";

import { REACT_COMPILER } from "../react-compiler";

const SRC = resolve(import.meta.dirname);
const DECLARED =
    /^(?:export (?:default )?)?(?:function ((?:use|[A-Z])[A-Za-z0-9]*)\b|const ((?:use[A-Z]|[A-Z][a-z])[A-Za-z0-9]*) = (?:async )?(?:\(|function\b|[a-z]\w* =>))/gm;
const TOP_LEVEL = /\n(?:export |function |const |let |class |\})/;
const MEMO_CACHE = /\b_c\(\d+\)/;

const files = readdirSync(SRC, { encoding: "utf-8", recursive: true })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .sort();

// The compiler build and options vite.config hands the app, so a bailout here is one that ships unmemoized.
const outputs = new Map<string, ReturnType<typeof transformSync>>();
const compile = (file: string) => {
    const kept = outputs.get(file);
    if (kept !== undefined) {
        return kept;
    }
    const path = join(SRC, file);
    const output = transformSync(path, readFileSync(path, "utf-8"), {
        reactCompiler: { ...REACT_COMPILER, reportDiagnostics: true },
    });
    outputs.set(file, output);
    return output;
};

const compiledBody = (code: string, name: string) => {
    const starts = [`function ${name}(`, `const ${name} = `].map((head) => code.indexOf(head)).filter((at) => at >= 0);
    if (starts.length === 0) {
        return "";
    }
    const start = Math.min(...starts);
    const end = code.slice(start + 1).search(TOP_LEVEL);
    return end === -1 ? code.slice(start) : code.slice(start, start + 1 + end);
};

// Lint misses some bailouts (`??=` or `?.` inside try/catch), and a skipped component still builds.
describe("React Compiler", () => {
    it.each(files)("compiles %s", (file) => {
        const { errors, fatal } = compile(file);
        expect(errors.map((error) => `${file} ${error.severity}: ${error.message}`)).toEqual([]);
        expect(fatal).toBe(false);
    });

    // The compiler skips a component it doesn't recognize, such as one returning `items.map(...)`, without a
    // diagnostic. A thin hook with nothing to cache also gets no cache, so only what renders JSX must have one.
    it.each(files)("memoizes every component and hook that renders in %s", (file) => {
        const { code } = compile(file);
        const source = readFileSync(join(SRC, file), "utf-8");
        const skipped = [...source.matchAll(DECLARED)]
            .flatMap((match) => match[1] ?? match[2] ?? [])
            .filter((name) => {
                const body = compiledBody(code, name);
                return /\b_(?:jsxs?|Fragment)\b/.test(body) && !MEMO_CACHE.test(body);
            });
        expect(skipped).toEqual([]);
    });

    // An upgrade that stops compiling, or a `sources` path that no longer matches, would otherwise pass every file.
    it("hears from the compiler", () => {
        expect(compile("components/dashboard/transactions/page-bar.tsx").code).toMatch(MEMO_CACHE);
    });
});
