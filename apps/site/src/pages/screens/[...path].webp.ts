import { readFile } from "node:fs/promises";

import type { APIRoute, GetStaticPaths } from "astro";

const FOLDER = "src/assets/screens";

const FILES = import.meta.glob("../../assets/screens/**/*.webp");

// The brand page's downloads keep one address, which Astro's hashed image names would not.
export const getStaticPaths = (() =>
    Object.keys(FILES).map((file) => ({
        params: { path: file.slice("../../assets/screens/".length, -".webp".length) },
    }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => new Response(await readFile(`${FOLDER}/${params.path}.webp`));
