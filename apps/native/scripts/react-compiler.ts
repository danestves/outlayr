import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

interface Finding {
    loc?: { start?: { line?: number } } | null;
    reason?: string;
}

interface CompilerEvent extends Finding {
    data?: string;
    detail?: { options?: Finding & { category?: string } };
    kind: string;
}

const NATIVE_ROOT = resolve(import.meta.dirname, "..");
const SOURCE = /\.tsx?$/;
const NOT_SHIPPED = /\.(?:test\.tsx?|d\.ts)$/;
const BAILOUT_KINDS = new Set(["CompileError", "CompileSkip", "PipelineError"]);

const presetPath = createRequire(join(NATIVE_ROOT, "package.json")).resolve("babel-preset-expo");

let events: CompilerEvent[] = [];
const options = {
    babelrc: false,
    caller: {
        bundler: "metro",
        isDev: false,
        isNodeModule: false,
        isServer: false,
        name: "metro",
        platform: "ios",
        supportsReactCompiler: true,
        supportsStaticESM: true,
    },
    code: false,
    configFile: join(NATIVE_ROOT, "babel.config.js"),
    cwd: NATIVE_ROOT,
    envName: "production",
    presets: [
        [
            presetPath,
            {
                "react-compiler": {
                    logger: {
                        logEvent: (_file: string, event: CompilerEvent) => {
                            events.push(event);
                        },
                    },
                },
            },
        ],
    ],
};

const babel: { transformFileSync: (file: string, babelOptions: typeof options) => unknown } =
    createRequire(presetPath)("@babel/core");

const files = readdirSync(join(NATIVE_ROOT, "src"), { encoding: "utf-8", recursive: true })
    .filter((file) => SOURCE.test(file) && !NOT_SHIPPED.test(file))
    .map((file) => join("src", file))
    .sort();

let compiled = 0;
const bailouts: string[] = [];
for (const file of files) {
    events = [];
    babel.transformFileSync(join(NATIVE_ROOT, file), options);
    for (const event of events) {
        if (BAILOUT_KINDS.has(event.kind)) {
            const {
                category = event.kind,
                loc = event.loc,
                reason = event.reason ?? event.data,
            } = event.detail?.options ?? {};
            bailouts.push(`${file}:${loc?.start?.line ?? "?"} ${category}: ${reason}`);
        } else if (event.kind === "CompileSuccess") {
            compiled += 1;
        }
    }
}

// An Expo or compiler upgrade that stops passing the logger through would otherwise look like a clean run.
if (compiled === 0) {
    throw new Error("The React Compiler reported nothing, so this check is not reaching it.");
}
if (bailouts.length > 0) {
    console.error(`The React Compiler skips these, so they ship unmemoized:\n${bailouts.join("\n")}`);
    process.exit(1);
}
console.log(`The React Compiler compiled all ${compiled} components and hooks in ${files.length} files.`);
