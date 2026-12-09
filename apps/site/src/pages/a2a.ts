import type { APIRoute } from "astro";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";

import { answerA2a } from "@/lib/a2a";

export const prerender = false;

export const GET: APIRoute = () => new Response(null, { headers: { allow: "POST" }, status: 405 });

export const POST: APIRoute = ({ request }) =>
    Effect.runPromise(answerA2a(request).pipe(Effect.provide(SecureRandom.layerWebCrypto)));
