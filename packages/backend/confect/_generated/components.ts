import { componentsGeneric } from "convex/server";

/**
 * Map from installed component names to their typed `ComponentApi` function
 * references.
 *
 * @category models
 */
export type Components = {
  "bankSyncPool": import("@convex-dev/workpool/_generated/component.js").ComponentApi<"bankSyncPool">;
  "betterAuth": import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  "emailPool": import("@convex-dev/workpool/_generated/component.js").ComponentApi<"emailPool">;
  "enrichmentPool": import("@convex-dev/workpool/_generated/component.js").ComponentApi<"enrichmentPool">;
  "mcp": import("@convex-dev/mcp/_generated/component.js").ComponentApi<"mcp">;
  "noticePool": import("@convex-dev/workpool/_generated/component.js").ComponentApi<"noticePool">;
  "rateLimiter": import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  "revenuecat": import("convex-revenuecat/_generated/component.js").ComponentApi<"revenuecat">;
  "statementStorage": import("@outlayr/storage/_generated/component.js").ComponentApi<"statementStorage">;
  "storage": import("@outlayr/storage/_generated/component.js").ComponentApi<"storage">;
};

/**
 * Function references for the components installed with `app.use` in
 * `convex/convex.config.ts`. Select a component by its installed name, then pass a
 * reference to a Convex component API or native context.
 *
 * **Details**
 *
 * The registry is available before Convex code generation. Reading a reference
 * does not invoke the component function.
 *
 * @category references
 */
export const components: Components = componentsGeneric() as any;
