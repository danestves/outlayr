import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

import { transformFileSync } from "@babel/core";
import { describe, expect, it } from "vite-plus/test";

import { COMPILED } from "../react-compiler";

interface CompilerEvent {
    data?: string;
    fnLoc?: Loc;
    fnName?: string | null;
    detail?: { options?: { category?: string; loc?: Loc; reason?: string } };
    kind: string;
    loc?: Loc;
    reason?: string;
}

type Loc = { start?: { line?: number } } | null;

const SRC = resolve(import.meta.dirname);
const DECLARED =
    /^(?:export )?(?:function ((?:use|[A-Z])[A-Za-z0-9]*)\b|const ((?:use[A-Z]|[A-Z][a-z])[A-Za-z0-9]*) = (?:async )?(?:\(|function\b|[a-z]\w* =>))/gm;
const BAILOUT_KINDS = new Set(["CompileError", "CompileSkip", "PipelineError"]);
const compilerPlugin = createRequire(import.meta.url).resolve("babel-plugin-react-compiler");

const files = readdirSync(SRC, { encoding: "utf-8", recursive: true })
    .filter((file) => COMPILED.test(join(SRC, file)) && !/\.test\.tsx?$/.test(file))
    .sort();

// The same plugin build the app's vite.config runs, so a bailout here is one that ships unmemoized.
const eventsByFile = new Map<string, CompilerEvent[]>();
const compile = (file: string) => {
    const kept = eventsByFile.get(file);
    if (kept !== undefined) {
        return kept;
    }
    const events: CompilerEvent[] = [];
    transformFileSync(join(SRC, file), {
        babelrc: false,
        code: false,
        configFile: false,
        // The build parses .ts without JSX, where `<number>value` is a cast.
        parserOpts: { plugins: file.endsWith(".tsx") ? ["typescript", "jsx"] : ["typescript"] },
        plugins: [[compilerPlugin, { logger: { logEvent: (_: string, event: CompilerEvent) => events.push(event) } }]],
    });
    eventsByFile.set(file, events);
    return events;
};

// Lint misses some bailouts (`??=` or `?.` inside try/catch), and a skipped component still builds.
describe("React Compiler", () => {
    it.each(files)("compiles %s", (file) => {
        const bailouts = compile(file)
            .filter((event) => BAILOUT_KINDS.has(event.kind))
            .map((event) => {
                const {
                    category = event.kind,
                    loc = event.loc,
                    reason = event.reason ?? event.data,
                } = event.detail?.options ?? {};
                return `${file}:${loc?.start?.line ?? "?"} ${category}: ${reason}`;
            });
        expect(bailouts).toEqual([]);
    });

    // The compiler skips a `use*` function that calls no hook, and logs nothing for it. It logs arrow
    // functions without a name, so a declaration also counts as compiled by the line it starts on.
    it.each(files)("memoizes every component and hook in %s", (file) => {
        const source = readFileSync(join(SRC, file), "utf-8");
        const declared = [...source.matchAll(DECLARED)].map((match) => ({
            line: source.slice(0, match.index).split("\n").length,
            name: match[1] ?? match[2],
        }));
        const compiled = compile(file).filter((event) => event.kind === "CompileSuccess");
        const names = new Set(compiled.map((event) => event.fnName));
        const lines = new Set(compiled.map((event) => event.fnLoc?.start?.line));
        expect(
            declared.filter(({ line, name }) => !names.has(name) && !lines.has(line)).map(({ name }) => name)
        ).toEqual([]);
    });

    // Route components build from these ids, and a miss ships them uncompiled with no memo left.
    it("covers the modules TanStack Router splits route components into", () => {
        expect(COMPILED.test(join(SRC, "routes/_account/_app.tsx?tsr-split=component"))).toBe(true);
    });

    // A plugin upgrade that stops calling the logger would otherwise pass every file.
    it("hears from the compiler", () => {
        expect(
            compile("components/dashboard/transactions/page-bar.tsx").some((event) => event.kind === "CompileSuccess")
        ).toBe(true);
    });
});
