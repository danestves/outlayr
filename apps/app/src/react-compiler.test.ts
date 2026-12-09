import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

import { transformFileSync } from "@babel/core";
import { describe, expect, it } from "vite-plus/test";

interface CompilerEvent {
    data?: string;
    detail?: { options?: { category?: string; loc?: Loc; reason?: string } };
    kind: string;
    loc?: Loc;
    reason?: string;
}

type Loc = { start?: { line?: number } } | null;

const SRC = resolve(import.meta.dirname);
const BAILOUT_KINDS = new Set(["CompileError", "CompileSkip", "PipelineError"]);
const compilerPlugin = createRequire(import.meta.url).resolve("babel-plugin-react-compiler");

const files = readdirSync(SRC, { encoding: "utf-8", recursive: true })
    .filter((file) => /\.tsx?$/.test(file) && !/\.(?:test\.tsx?|d\.ts|gen\.ts)$/.test(file))
    .sort();

// The same plugin build the app's vite.config runs, so a bailout here is one that ships unmemoized.
const compile = (file: string) => {
    const events: CompilerEvent[] = [];
    transformFileSync(join(SRC, file), {
        babelrc: false,
        code: false,
        configFile: false,
        parserOpts: { plugins: ["typescript", "jsx"] },
        plugins: [[compilerPlugin, { logger: { logEvent: (_: string, event: CompilerEvent) => events.push(event) } }]],
    });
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

    // A plugin upgrade that stops calling the logger would otherwise pass every file.
    it("hears from the compiler", () => {
        expect(compile("components/ui/checkbox.tsx").some((event) => event.kind === "CompileSuccess")).toBe(true);
    });
});
