# Outlayr

Vite+ (`vp`) is the toolchain, with pnpm underneath: never call pnpm directly. Oxlint and Oxfmt run from the `lint` and `fmt` blocks in `vite.config.ts`, with the custom rules in `packages/config/oxlint/plugin.mjs`; `docs/internals/linting.md` says which rules are off and why.

- `vp install` after pulling. `vp check --fix` formats and lints. `vp test` runs the suites next to what you touched.
- `vp <name>` is a built-in; `vp run <name>` runs a `package.json` script or `vite.config.ts` task. `vp run -r <task>` runs it across the workspace (`--no-cache` for a real run).
- `vpx <file>` runs a TypeScript script.

A rule a lint, test or hook can enforce becomes one. This file holds only what no check can.

## Documentation

`docs/internals/` keeps decisions, constraints and traps the source does not explain; `docs/operations/` keeps runbooks. Most changes need neither. Mocks, screenshots and plans go in the PR, never the repo.

Before filing a PR, merging, or deploying, run the `policy-notice` skill and report its verdict.

## Comments

Say why: a constraint, a platform or library quirk, a race, or an invariant another file relies on. One line, three at most. Don't restate names, narrate steps, or record history; that goes in the commit message.

## Effect (v4)

- Errors are `Schema.TaggedError` classes, so they stay `instanceof Error` and can be typed errors on Confect functions.
- Domain enums are `Schema.Literals([...])`; derive the type with `typeof X.Type`, never a parallel union.
- Run an effect only at an edge (a Convex handler, an event handler, a service start), never inside another effect.

## Testing

Write a test only if it would fail when the code breaks in a way that matters. Name the bug it catches first; if you can't, skip it. Slop: restating a constant or copy string, testing a library or what TypeScript enforces, pinning implementation details or mock call counts, smoke tests, tests for removed features, duplicates of a covered branch.

What earns a test: money math, dates and time zones, sync and conflict resolution, parsers and imports, auth, data deletion, and bugs that shipped.
