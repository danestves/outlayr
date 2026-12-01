# Ultracite Code Standards

This project enforces strict code quality standards through automated formatting and linting. **Vite+** (`vp`) is the toolchain: it runs Oxlint and Oxfmt from the `lint` and `fmt` blocks in `vite.config.ts`, and runs workspace tasks in place of Turborepo. Ultracite supplies the rule presets those blocks extend, but is no longer the CLI.

## Quick Reference

- **Format code**: `vp fmt`
- **Check for issues**: `vp check`
- **Fix what is fixable**: `vp check --fix`
- **Show the toolchain**: `vp toolchain`
- **Run a workspace task**: `vp run -r <task>` (add `--no-cache` to force a real run)

Most issues are automatically fixable. See `docs/internals/linting.md` for which rules are off and why.

## Documentation

`docs/` is markdown only. `docs/internals/` keeps decisions, constraints and traps the source does not explain; `docs/operations/` keeps runbooks. Most changes need neither. Design mocks, screenshots and implementation plans are review material: share them in the PR or a rendered preview, never commit them. List a new doc in `docs/README.md`. A correction a lint rule, test or hook can enforce becomes one; prose here, in `docs/` or in agent memory holds only what no check can.

Before filing a PR, merging, or deploying, run the `policy-notice` skill and report its verdict. It decides whether a change needs a policy email, in-app notice or new consent.

Comments say why: a constraint, a platform or library quirk, a race, or an invariant another file relies on. One line, three at most, no em dashes. Don't restate names, narrate steps, or record history; reasoning about how the code got here goes in the commit message. `outlayr/no-low-value-comments` and `outlayr/no-slop-comments` enforce the mechanical part.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Use arrow functions for callbacks and short functions
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- Never call `useEffect`, `useLayoutEffect` or `useInsertionEffect`; use the named hooks in `@/lib/lifecycle` (native) or `@outlayr/shared/lifecycle` (web). Read `docs/internals/react-effects.md` first
- Specify all dependencies in hook dependency arrays correctly
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- Use semantic HTML and ARIA attributes for accessibility:
  - Provide meaningful alt text for images
  - Use proper heading hierarchy
  - Add labels for form inputs
  - Include keyboard event handlers alongside mouse events
  - Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting
- Prefer simple conditionals over nested ternary operators
- Group related code together and separate concerns

### Security

- Add `rel="noopener"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops
- Prefer specific imports over namespace imports
- Avoid barrel files (index files that re-export everything)
- Use proper image components (e.g., Next.js `<Image>`) over `<img>` tags

### Framework-Specific Guidance

**Next.js:**

- Use Next.js `<Image>` component for images
- Use `next/head` or App Router metadata API for head elements
- Use Server Components for async data fetching instead of async Client Components

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

**Web app (`apps/app`):**

- Server rendered: a load paints the real page from a ledger the server read with the visitor's token, and a click never waits on the network. Read `docs/internals/web-rendering.md` before adding a route, a loader, or a data source under `apps/app`
- Read `docs/internals/web-taste.md` before changing anything a person sees under `apps/app`, and cite its rule numbers in review

**Effect (v4):**

- Import modules by subpath (`import * as Schema from "effect/Schema"`), never from `"effect"`: its root entry re-exports all 143 modules and Metro does not tree-shake
- Errors are `Schema.TaggedError` classes; they stay `instanceof Error` and can be declared as typed errors on Confect functions
- Domain enums are schemas (`Schema.Literals([...])`); derive the type with `typeof X.Type` instead of writing a parallel union
- Name reusable effectful functions with `Effect.fn("Module.operation")`, and run an effect only at an edge (a Convex handler, an event handler, a service start), never inside another effect

**Solid/Svelte/Vue/Qwik:**

- Use `class` and `for` attributes (not `className` or `htmlFor`)

---

## Testing

Only write a test if it would actually fail when the code is broken in a way that matters. Everything else is slop.

Before writing one, name the bug it catches. If you cannot, skip it. Slop looks like:

- Restating the source: a constant, config value, cron schedule, or copy string asserted equal to what the code already says
- Testing React, Intl, zod, Convex, or anything TypeScript already enforces
- Pinning implementation details (internal component types, modifier arrays, mock call counts) instead of what a user or caller sees
- Smoke tests: renders without crashing, `toBeDefined()`, `toBeTruthy()` and nothing else
- Regression tests for removed features ("no longer shows X")
- Duplicates: another test walking the same branch with different numbers
- Mocks doing the work, so the assertion only checks the mock

What earns a test: money math, dates and time zones, sync and conflict resolution, parsers and imports, auth, data deletion, and bugs that actually shipped.

No render tests for components, screens, navigation, widgets, hooks or contexts in `apps/native`. Move the logic into a pure function and test that, and check the UI on the simulator. The only `.test.tsx` files left are `renderHook` tests under `lib`, `data`, `i18n` and `theme` that guard auth, sync or data reset.

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- No per-test timeout or retry: the runner's default is the ceiling, so await what the test is waiting for. `outlayr/no-test-timeout-or-retry` enforces it; only `*.live.test.ts` model probes are exempt
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Oxlint + Oxfmt Can't Help

Oxlint + Oxfmt's linter will catch most issues automatically. Focus your attention on:

1. **Business logic correctness** - Oxlint + Oxfmt can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Documentation** - Prefer self-documenting code; comment only the why (see Documentation above)

---

Most formatting and common issues are automatically fixed by Oxlint + Oxfmt. Run `vp check --fix` before committing to ensure compliance; the pre-commit hook runs `vp staged` over staged files anyway.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
