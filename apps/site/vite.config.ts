import { varlockVitePlugin } from "@varlock/vite-integration";
import { defineConfig } from "vite-plus";

// Astro builds the site from astro.config.ts; this file configures only the tests.
export default defineConfig({
    plugins: [varlockVitePlugin({ ssrInjectMode: "resolved-env" })],
    resolve: { tsconfigPaths: true },
});
