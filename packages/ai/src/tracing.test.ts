import type { ChatMiddlewareContext } from "@tanstack/ai";
import { describe, expect, it } from "vite-plus/test";

import { fakeModel } from "./testing";
import { tracingMiddleware } from "./tracing";
import type { GenerationProperties } from "./tracing";

function recorder() {
    const sent: GenerationProperties[] = [];
    const distinctIds: string[] = [];
    const send = async (distinctId: string, properties: GenerationProperties) => {
        distinctIds.push(distinctId);
        sent.push(properties);
    };
    return { distinctIds, send, sent };
}

describe("tracingMiddleware", () => {
    it("bills uncached input apart from cache reads and writes, counts web searches, and stays anonymous", async () => {
        const { distinctIds, send, sent } = recorder();
        const middleware = tracingMiddleware(fakeModel([], { feature: "receipt_scan" }).model, send);
        // SAFETY: the tracing hooks never read the context.
        const ctx = {} as ChatMiddlewareContext;

        await middleware.onChunk?.(ctx, {
            timestamp: 0,
            toolCallId: "1",
            toolCallName: "web_search",
            type: "TOOL_CALL_START",
        });
        await middleware.onFinish?.(ctx, {
            content: "ok",
            duration: 1200,
            finishReason: "stop",
            usage: {
                completionTokens: 50,
                promptTokens: 1000,
                promptTokensDetails: { cacheWriteTokens: 100, cachedTokens: 800 },
                providerUsageDetails: { serverToolUse: { webSearchRequests: 1 } },
                totalTokens: 1050,
            },
        });

        expect(sent).toStrictEqual([
            expect.objectContaining({
                $ai_cache_creation_input_tokens: 100,
                $ai_cache_read_input_tokens: 800,
                $ai_input_tokens: 100,
                $ai_is_error: false,
                $ai_latency: 1.2,
                $ai_output_tokens: 50,
                $ai_session_id: null,
                $ai_span_name: "receipt_scan",
                $ai_tool_call_count: 1,
                $ai_tools_called: "web_search",
                $ai_web_search_count: 1,
                $process_person_profile: false,
            }),
        ]);
        expect(distinctIds).toStrictEqual([sent[0]?.$ai_trace_id]);
    });
});
