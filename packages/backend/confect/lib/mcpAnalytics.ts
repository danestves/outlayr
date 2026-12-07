import type { ToolDefinition } from "@convex-dev/mcp";
import { PostHogMCP } from "@posthog/mcp";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";

import { internal } from "../../convex/_generated/api";
import { postHogProjectToken } from "./config";
import { runEdgeSync } from "./runEdge";

const ANALYTICS_TIMEOUT_MS = 2000;

const posthog = Option.match(runEdgeSync(postHogProjectToken), {
    onNone: () => null,
    onSome: (token) =>
        new PostHogMCP(Redacted.value(token), {
            captureModel: false,
            enableConversationId: false,
            fetchRetryCount: 0,
            flushAt: 1,
            flushInterval: 0,
            host: "https://us.i.posthog.com",
            requestTimeout: ANALYTICS_TIMEOUT_MS,
        }),
});

// Sends who called, tool names, timing and failure only: arguments and results are ledger data and stay out.
// The account id and person properties go only when every device on it shares analytics.
export function withAnalytics(
    server: { name: string; version: string },
    tools: Record<string, ToolDefinition>
): Record<string, ToolDefinition> {
    const client = posthog;
    if (client === null) {
        return tools;
    }
    return Object.fromEntries(
        Object.entries(tools).map(([toolName, definition]) => [
            toolName,
            {
                ...definition,
                handler: async (ctx, args, user) => {
                    const startedAt = Date.now();
                    const person = ctx
                        .runQuery(internal.analyticsChoices.sharedBy, { userId: user.userId })
                        .catch(() => null);
                    let isError = true;
                    try {
                        const result = await definition.handler(ctx, args, user);
                        isError = false;
                        return result;
                    } finally {
                        const durationMs = Date.now() - startedAt;
                        const shared = await person;
                        client.captureToolCall({
                            durationMs,
                            isError,
                            properties: { $mcp_server_name: server.name, $mcp_server_version: server.version },
                            // Sharing the connection ID would tie its earlier anonymous calls to the person.
                            ...(shared === null
                                ? { sessionId: user.connectionId }
                                : {
                                      distinctId: user.userId,
                                      sessionId: `${user.userId}:${new Date(startedAt).toISOString().slice(0, 10)}`,
                                      setProperties: shared,
                                  }),
                            toolName,
                        });
                        // Convex drops unawaited work once the HTTP action returns.
                        // A PostHog outage must not fail the tool.
                        await client.flush().catch(() => undefined);
                    }
                },
            },
        ])
    );
}
