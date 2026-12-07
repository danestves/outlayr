import { describe, expect, it } from "vite-plus/test";

import { lint } from "./test-harness";

const messages = (diagnostics: { message: string }[]) => diagnostics.map(({ message }) => message);

describe("no-react-effects", () => {
    const effects = (source: string) => messages(lint("no-react-effects", "apps/site/src/Panel.tsx", source));

    it.each([
        ["a named import", 'import { useEffect } from "react";'],
        ["an aliased import", 'import { useLayoutEffect as useBeforePaint } from "react";'],
        ["an effect event", 'import { useEffectEvent } from "react";'],
        ["a namespace call", 'import * as React from "react";\nReact.useInsertionEffect(() => {});'],
        ["a computed member with a string key", 'import * as React from "react";\nReact["useEffect"](() => {});'],
        [
            "a computed member with a template key",
            'import * as React from "react";\nReact[`useLayoutEffect`](() => {});',
        ],
        ["a destructured hook", 'import * as React from "react";\nconst { useEffect } = React;'],
        ["an aliased destructured hook", 'import * as React from "react";\nconst { useLayoutEffect: later } = React;'],
        ["a re-export", 'export { useEffect } from "react";'],
        ["an aliased re-export", 'export { useEffect as u } from "react";'],
    ])("reports %s", (_, source) => {
        expect(effects(source)).toHaveLength(1);
    });
});

describe("no-raw-timers", () => {
    const timers = (source: string) => messages(lint("no-raw-timers", "apps/site/src/Panel.tsx", source));

    it.each([
        ["a component declaration", "export function Panel() {\n    setTimeout(() => {}, 10);\n}\n"],
        ["a hook declaration", "export function usePanel() {\n    setInterval(() => {}, 10);\n}\n"],
        ["an arrow component", "export const Panel = () => {\n    requestAnimationFrame(() => {});\n};\n"],
        ["a function expression component", "export const Panel = function () {\n    setTimeout(() => {}, 10);\n};\n"],
        [
            "a nested callback",
            "export function Panel() {\n    return items.map(() => {\n        clearTimeout(handle);\n    });\n}\n",
        ],
        ["a global member", "export function Panel() {\n    globalThis.clearInterval(handle);\n}\n"],
        [
            "a reference passed to a promise",
            "export function Panel() {\n    return new Promise(requestAnimationFrame);\n}\n",
        ],
        [
            "a global member reference",
            "export function usePanel() {\n    return new Promise(window.requestAnimationFrame);\n}\n",
        ],
        [
            "a computed member with a string key",
            'export function Panel() {\n    window["requestAnimationFrame"](() => {});\n}\n',
        ],
        [
            "a computed member with a template key",
            "export function Panel() {\n    globalThis[`setTimeout`](() => {}, 10);\n}\n",
        ],
    ])("reports a timer inside %s", (_, source) => {
        expect(timers(source)).toStrictEqual([expect.stringContaining("in a component or hook outlives it")]);
    });
});

describe("locked-rules", () => {
    const locked = (source: string) =>
        lint("locked-rules", "apps/site/src/Panel.tsx", source, { rules: ["outlayr/no-react-effects"] }).filter(
            ({ code }) => code?.includes("locked-rules")
        );

    it.each([
        [
            "a next-line directive with a reason",
            "// oxlint-disable-next-line no-bitwise, outlayr/no-react-effects -- why",
        ],
        ["a file directive", "/* eslint-disable outlayr/no-react-effects */"],
        ["a directive whose reason wraps to the next line", "/* oxlint-disable outlayr/no-react-effects\n   -- why */"],
        ["rules separated by a line break", "/* oxlint-disable no-bitwise\n   outlayr/no-react-effects -- why */"],
    ])("reports %s", (_, directive) => {
        expect(locked(`${directive}\nexport const value = 1 | 2;\n`)).toHaveLength(1);
    });
});

describe("no-em-dash-copy", () => {
    const dash = (source: string) => lint("no-em-dash-copy", "apps/site/src/Example.tsx", source);

    it.each([
        ["a string literal", 'export const label = "Refresh failed \u2014 retry";'],
        ["an escaped string literal", 'export const label = "Refresh failed \\u2014 retry";'],
        ["a template literal", "export const label = `Refresh failed \u2014 retry`;"],
        ["JSX text", "export const node = <p>Run a prompt \u2014 on an interval</p>;"],
    ])("reports %s", (_, source) => {
        expect(messages(dash(source))).toStrictEqual([
            "No em dashes in product copy. Use a period, comma, colon, or parentheses instead.",
        ]);
    });
});

describe("no-misread-copy", () => {
    const misread = (source: string) => lint("no-misread-copy", "apps/site/src/content/example.content.ts", source);

    it.each([
        ["a language key", 't({ en: "in a sentence", es: "en una oración" });'],
        ["a regional key", 't({ "es-ES": "Oraciones cortas" });'],
        ["a template literal", "t({ es: `con una oración` });"],
    ])("reports the word under %s", (_, source) => {
        expect(messages(misread(source))).toStrictEqual([expect.stringContaining("Write “frase”")]);
    });
});

describe("app-text-scale", () => {
    const scale = (source: string) => messages(lint("app-text-scale", "apps/app/src/components/Panel.tsx", source));

    it("reports each on-scale pixel size in a className", () => {
        expect(scale('export const node = <p className="text-[13px] max-sm:text-[15px]" />;')).toStrictEqual([
            "`text-[13px]` is on the type scale: use `text-app-label` (docs/internals/web-taste.md rule 1).",
            "`text-[15px]` is on the type scale: use `text-app-title` (docs/internals/web-taste.md rule 1).",
        ]);
    });
});

describe("no-test-in-loop", () => {
    const loop = (source: string, filename = "apps/native/src/Example.test.ts") =>
        lint("no-test-in-loop", filename, source);

    it.each([
        ["it", "for (const n of [1, 2]) {\n    it('case', () => {});\n}\n"],
        ["describe", "for (const n of [1, 2]) {\n    describe('case', () => {});\n}\n"],
        ["it.skip", "for (let n = 0; n < 2; n += 1) {\n    it.skip('case', () => {});\n}\n"],
    ])("reports %s declared in a for loop", (name, source) => {
        expect(messages(loop(source))).toStrictEqual([
            `Do not call ${name}(...) inside a for loop. Use ${name}.each(cases)(name, ...) instead.`,
        ]);
    });
});

describe("no-polling-loop-in-tests", () => {
    const polling = (source: string, filename = "apps/native/src/Example.test.ts") =>
        lint("no-polling-loop-in-tests", filename, source);
    const tick = "await new Promise((resolve) => setTimeout(resolve, 10));";

    it.each([
        ["a predicate test", `while (!done()) {\n    ${tick}\n}\n`],
        ["a conditional exit", `for (;;) {\n    ${tick}\n    if (done()) {\n        break;\n    }\n}\n`],
        ["a resolved-promise spin", "while (calls.length < 1) {\n    await Promise.resolve();\n}\n"],
    ])("reports a loop spinning on a tick with %s", (_, body) => {
        expect(polling(`export async function wait() {\n${body}}\n`)).toHaveLength(1);
    });
});
