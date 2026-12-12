import { glob, readFile } from "node:fs/promises";

import type { APIRoute, GetStaticPaths } from "astro";

const FOLDER = "src/assets/screens";

// Importing the downloads through Vite also emits hashed copies of the original files.
export const getStaticPaths = (async () => {
    const paths = [];
    for await (const file of glob("**/*.webp", { cwd: FOLDER })) {
        paths.push({ params: { path: file.slice(0, -".webp".length) } });
    }
    return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => new Response(await readFile(`${FOLDER}/${params.path}.webp`));
