import { describe, expect, it } from "vite-plus/test";

import { lint } from "./test-harness";

const messages = (diagnostics: { message: string }[]) => diagnostics.map(({ message }) => message);
const MESSAGE =
    'Use Effect.fn("Module.operation") for reusable Effect functions. Reserve Effect.fnUntraced for documented hot paths or an existing span; keep Effect.gen for inline programs.';

describe("prefer-effect-fn", () => {
    const effectFn = (source: string) => lint("prefer-effect-fn", "packages/money/src/rates.ts", source);

    it("reports a reusable arrow that only returns Effect.gen", () => {
        const source = `import { Effect } from "effect";
export const load = () => Effect.gen(function* () {
    return 1;
});
`;
        expect(messages(effectFn(source))).toStrictEqual([MESSAGE]);
    });
});

describe("prefer-catch-tags", () => {
    const catchTags = (source: string) => lint("prefer-catch-tags", "packages/money/src/rates.ts", source);

    it("reports a catchTag import", () => {
        expect(
            messages(catchTags('import { catchTag } from "effect/Effect";\nexport const handler = catchTag;\n'))
        ).toStrictEqual(["Catch known tags with `Effect.catchTags({ Tag: handler })`, even for one tag."]);
    });
});

describe("no-inline-schema-compile", () => {
    const schema = (source: string) => lint("no-inline-schema-compile", "packages/money/src/person.ts", source);

    it("reports a decoder compiled inside a function", () => {
        const source = `import * as Schema from "effect/Schema";
const Person = Schema.Struct({ name: Schema.String });
export function parse(input) {
    return Schema.decodeUnknownSync(Person)(input);
}
`;
        expect(messages(schema(source))).toStrictEqual([
            "Hoist Schema.decodeUnknownSync(...) to module scope: the compiled function is rebuilt on every call. Move it to a module-level const.",
        ]);
    });
});
