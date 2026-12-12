import { api } from "@outlayr/backend/convex/_generated/api";
import { useQueries } from "convex/react";

import { connectedApps } from "@/domain/assistants";
import type { ConnectedApp, McpConnection } from "@/domain/assistants";
import { useCloudAccount } from "@/lib/convex";

const CONNECTIONS_REQUEST = { connections: { args: {}, query: api.mcp.listConnections } };
const NO_REQUEST = {};

export type McpConnectionsResult =
    | { kind: "error" }
    | { kind: "loading" }
    | { kind: "ready"; apps: readonly ConnectedApp[] };

export function useMcpConnections(): McpConnectionsResult {
    // Like the bank overview: only a token Convex accepted opens the subscription, and signed out has none.
    const signedIn = useCloudAccount();
    const result: readonly McpConnection[] | Error | undefined = useQueries(
        signedIn ? CONNECTIONS_REQUEST : NO_REQUEST
    ).connections;
    if (!signedIn) {
        return { kind: "ready", apps: [] };
    }
    if (result instanceof Error) {
        return { kind: "error" };
    }
    if (result === undefined) {
        return { kind: "loading" };
    }
    return { kind: "ready", apps: connectedApps(result) };
}
