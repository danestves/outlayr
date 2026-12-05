import type { ToolDefinition } from "@convex-dev/mcp";
import { ConvexError } from "convex/values";

import { isPro } from "../revenuecat";
import { runEdge } from "./runEdge";

export const MCP_NEEDS_PRO =
    "This Outlayr account is on the free plan, and using Outlayr through an AI assistant needs Outlayr Pro, a paid plan. Tell the user to upgrade in the Outlayr app or at https://tryoutlayr.com/pricing, then try again.";

// Every tool needs Pro unless named in `free`, so a tool added later is gated by default.
export function proOnly<const Tools extends Record<string, ToolDefinition>>(
    tools: Tools,
    ...free: (keyof Tools & string)[]
): Record<string, ToolDefinition> {
    return Object.fromEntries(
        Object.entries(tools).map(([name, definition]) => [
            name,
            free.includes(name)
                ? definition
                : {
                      ...definition,
                      handler: async (ctx, args, user) => {
                          if (!(await runEdge(isPro(ctx, user.userId)))) {
                              throw new ConvexError(MCP_NEEDS_PRO);
                          }
                          return definition.handler(ctx, args, user);
                      },
                  },
        ])
    );
}
