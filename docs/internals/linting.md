# Linting and formatting

`vite.config.ts` holds the `lint` (oxlint) and `fmt` (oxfmt) blocks; `vp check --fix` runs both. Ultracite supplies the presets, not the CLI. The gate is green: no errors, no warnings. `*.md` and `*.html` are not formatted: `proseWrap: "never"` would rejoin every wrapped paragraph in `docs/`, and the HTML generators are reviewed as rendered pages.

## Fixes that are not safe here

`oxlint --fix` writes without asking, so a rule whose fix is unsound is off.

- `unicorn/no-useless-undefined` drops the argument, not the value: `mockResolvedValue(undefined)` becomes an arity error.
- `unicorn/catch-error-name` also rewrites a shorthand property built from the binding, so `{ cause }` silently becomes `{ error }`.
- `unicorn/prefer-set-has` swaps in `new Set(...)` and leaves the `string[]` annotation and `.includes` calls behind.
- `unicorn/throw-new-error` matches any call ending in `Error`, so it rewrites `class X extends Schema.TaggedError<X>()(...)` into a class that throws at import.
- `vitest/prefer-describe-function-title` swaps the string title for the binding, a type error when the subject is a value.
- `vitest/prefer-mock-return-shorthand` is suppressed at its one call site: it evaluates the value at setup, and `device-language.test.ts` passes a function that throws.

Before re-enabling any, run `vp run -r --no-cache test` and `check-types`. `--no-cache` matters: the root scripts pass `--cache` and can replay a cached run.

## Rules we rejected

- `no-eq-null` / `eqeqeq` on null: `x == null` is the nullish check.
- `no-redeclare`: it misses TypeScript's separate value and type namespaces, which the Effect schema-and-type idiom shares.
- `max-classes-per-file`: an Effect module declares its service tag and each `Schema.TaggedError` as a class.
- `func-style`, `react/function-component-definition`: the tree relies on `function` hoisting.
- `unicorn/prefer-module`, `node/global-require`: Metro resolves `require()` for static assets and modules that must not load at import.
- `react/jsx-handler-names`, `react/style-prop-object`, `unicorn/no-array-reduce`: DOM assumptions. `style` is a Skia `Path` mode here, handlers are named for what they do, `.reduce` writes the aggregates in `domain/`.
- `require-unicode-regexp`, `prefer-named-capture-group`: the `u` flag changes escape and `\w` semantics for every regex in the CSV, currency and i18n parsers.
- `unicorn/no-array-sort`, `no-array-reverse`: in-place on arrays the code just built is deliberate, and `.toSorted()` has a different Hermes baseline than the node tests would catch.
- `require-await`: every site is a callback satisfying a Promise-returning contract. Dropping `async` turns a rejection into a sync throw.
- `unicorn/prefer-number-coercion`: the CSV importer and numpad rely on `parseFloat` parsing a trailing-garbage cell to its leading number, not `NaN`.
- `react/hook-use-state`: `const [seed] = useState(() => ...)` is a render-stable snapshot, and `setXState` names a raw setter apart from an exported `setX` that does more.
- `promise/avoid-new`: the sites are the promise primitives themselves (`yieldToUi`, a hold that never settles so a committed CTA cannot re-enable).

## Rules we scoped

Overrides live in `vite.config.ts`; these are the ones whose reason is not visible there.

- Convex and Confect files are camelCase because the filename is the API path (`convex/exchangeRates.ts` is `api.exchangeRates.get`). `unicorn/prefer-at` is off there because Convex's generated tsconfig pins ES2021. A Confect `.spec.ts` declares a function group, not a test.
- `apps/native/src/app/**` is exempt from `filename-case`: an expo-router segment is named for the param it binds.
- `apps/native/src/widgets/**` is exempt from `consistent-function-scoping`: a widget body is stringified and evaluated in a bare `JSContext`, so a hoisted helper is a `ReferenceError` on the tile.
- `apps/site/src/**/*.astro` is exempt from `rules-of-hooks`: `useCopy` and `useLocale` are plain functions there.
- `apps/native/src/domain/**` is the pure layer. Its `no-restricted-imports` block restates `NATIVE_RESTRICTED_IMPORTS` because an override replaces the options. A domain file that needs a platform value takes it as an argument.
- The hugeicons barrels are banned because Metro does not tree-shake. Import an icon by path.
- `components/import-sheet/**` is one `BottomSheetModal`, never a route: only `import-sheet.tsx` may import the router, and step content sits on the root's paper, so `outlayr/no-sheet-repaint` bans background classes there.
- `MANUAL_MEMO_FILES` ratchets `outlayr/no-manual-memo`. Drop a file once its memoization is gone, never add one. oxlint keeps a JS plugin rule's options in an override, which this relies on.
- `lib/app-icon.android.ts` and `navigation/stack-chrome.ts` keep a `use*` name without hooks because they are platform siblings of a hook that does call them.
- `complexity` is 35 because oxlint counts cyclomatic complexity, not Biome's cognitive. The `TransactionForm` suppressions are known debt.
- `anti-slop` goes last in `extends` because it turns off two core rules that fight it. The tests scope drops eight of its rules: a test declares its own doubles, so the cast and the `unknown` argument are the fixture.
- `no-runtime-typeof` bans every `typeof`: branch on the declared member, parse wire values with a module-scope `z.number()` and read `.success`, or return a discriminated result.
- `no-shape-in-symbol-names` bans "shape" in any identifier. SwiftUI's `contentShape` is re-exported from `lib/swift-ui-geometry.ts` as `hitArea`, the one file-level disable in the tree.
- vitest overrides are re-anchored by `scopeTo()` into the preset's own blocks, because a plugin rule is only resolvable in a block that enables the plugin.

## React Compiler

`apps/native` runs the compiler. `apps/app` runs the Rust port on all of its own client code, not the workspace packages (the `compiler` option in `apps/app/vite.config.ts`); `no-manual-memo` is an error in `apps/app/src` and `src/react-compiler.test.ts` fails on any compiler diagnostic or a rendering component or hook left without a cache. `apps/site` does not. oxlint's compiler rules are a port and miss bailouts: `??=`, `||=` and value blocks (`?.`, `??`) inside `try`/`catch` pass lint and still make the real compiler skip the component. `vp run --filter @outlayr/native test:compiler` compiles every `src` file with the app's own babel config and fails on any bailout. It is slow, so it runs in CI on native changes, not in `vp run test`.

## outlayr

`packages/config/oxlint/plugin.mjs` is the repo's own plugin, `outlayr/*`. The rule's message and fixtures in `packages/config/oxlint/rules*.test.ts` are its doc.

- `locked-rules` rejects a disable directive naming `no-react-effects`, `no-manual-memo` or itself. A blanket directive silences every check, this one included, and `scripts/no-blanket-disable.mjs` rejects it in CI because no lint rule can see it.
- `options.reportUnusedDisableDirectives` is `"error"`. Delete a directive that reports; do not move it to a rule that is off.
- `no-manual-memo` is off in `apps/site`: without the compiler there, nothing replaces the memoization.
- The t3code ports skip `no-manual-effect-runtime-in-tests`, `no-wall-clock-in-tests` and `no-real-time-wait-in-tests`: they assume `@effect/vitest`, and `apps/native` drives time with `vi.useFakeTimers`.

## Effect diagnostics

`@effect/language-service` is a TypeScript plugin. Plain `tsc` ignores plugins, so locally the diagnostics show in the editor and from `vp exec effect-language-service diagnostics --project <tsconfig> --strict`, not in `check-types`. `apps/native` and `packages/backend` start from Expo's and Convex's tsconfig bases, so each repeats the plugin block.

CI's `Types` job patches `tsc` (`effect-language-service patch`), so an error or warning fails `check-types`. It copies `typescript.js` and `_tsc.js` first to break pnpm's hardlinks into the cached store. Local `tsc` stays unpatched for the same reason: the write would change `typescript` for every worktree on the machine.

## Tailwind

`oxlint-tailwindcss` lints class strings against the real Uniwind theme in `apps/native/global.css`. `apps/screenshots` is ignored: it is scaffolded Tailwind v3 against that v4 entry. `apps/site/src/stageshow` is the vendored Stageshow frame, kept near upstream. `ph-no-capture` is allowed though the theme lacks it: PostHog's opt-out for web calculators, a no-op in `apps/native`. The allowlist sits on the root rule because oxlint drops a JS plugin rule's options in an override.

## Suppressing at a call site

The reason after `--` names the actual constraint. `intentional` and `by design` are not reasons.

- Several rules can share one directive. Stacking two `disable-next-line` comments does not work: the first points at the second comment.
- `oxlint-disable-next-line` applies to the line the diagnostic is reported on, which for `promise/no-callback-in-promise` is the inner call, not the `.then(`.
- For a whole loop, wrap it in `oxlint-disable` / `oxlint-enable` instead of annotating each `await`. `oxlint-enable` is not scoped to its block, so a nested pair re-enables the rule for the rest of the outer loop. Use one block at the outermost loop.
