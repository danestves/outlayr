import type { ReactCompilerOptions } from "@vitejs/plugin-react";

// `sources` matches a substring of the absolute module id. Workspace packages also serve apps/native and keep
// their own memoization, so only this app's src compiles. The coverage test reads this same object.
export const REACT_COMPILER = { sources: [`${import.meta.dirname}/src/`] } satisfies ReactCompilerOptions;
