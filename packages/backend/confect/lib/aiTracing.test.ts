import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as Layer from "effect/Layer";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { captureGeneration } from "./aiTracing";
import { runEdge } from "./runEdge";

afterEach(() => {
    vi.unstubAllEnvs();
});

describe(captureGeneration, () => {
    const properties = { $ai_span_name: "receipt_scan", $ai_trace_id: "trace-1" };

    it("swallows a failed request so tracing never breaks a model call", async () => {
        vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
        const failing = Layer.succeed(
            HttpClient.HttpClient,
            HttpClient.make(() => Effect.fail(new Error("offline") as never))
        );

        await expect(
            runEdge(captureGeneration("trace-1", properties).pipe(Effect.provide(failing)))
        ).resolves.toBeUndefined();
    });
});
