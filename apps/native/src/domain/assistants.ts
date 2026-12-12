import type { AssistantMarkId } from "@/components/assistant-marks";
import type { TranslationKey } from "@/i18n/catalog";

export const MCP_SERVER_URL = "https://edge.tryoutlayr.com/mcp";

/** `chat` opens the assistant's own settings; `cli` hands the user a setup prompt and a command to paste. */
export type AssistantSurface =
    | {
          readonly id: string;
          readonly kind: "chat";
          readonly label: string;
          readonly openUrl?: string;
          readonly steps: readonly AssistantStep[];
      }
    | {
          readonly id: string;
          readonly kind: "cli";
          readonly label: string;
          /** Translated label, for a surface that isn't a product name. */
          readonly labelKey?: TranslationKey;
          readonly command?: string;
          /** What to do once the agent has the server, usually how to sign in. */
          readonly signIn: TranslationKey;
      };

export interface AssistantStep {
    readonly text: TranslationKey;
    /** The step shows the server URL with a copy action. */
    readonly url?: true;
}

export interface Assistant {
    readonly id: AssistantId;
    readonly mark: AssistantMarkId | null;
    readonly name: string;
    /** Translated name, for a row that isn't a product name. */
    readonly nameKey?: TranslationKey;
    /** Lowercase words of the client name an app registers when it signs in. */
    readonly matches: readonly string[];
    readonly surfaces: readonly AssistantSurface[];
}

const SIGN_IN: AssistantStep = { text: "settings.assistants.step.signIn" };

const ASSISTANT_LIST = [
    {
        id: "claude",
        mark: "claude",
        matches: ["claude"],
        name: "Claude",
        surfaces: [
            {
                id: "app",
                kind: "chat",
                label: "Claude",
                openUrl: "https://claude.ai/settings/connectors",
                steps: [
                    { text: "settings.assistants.claude.connectors" },
                    { text: "settings.assistants.step.nameAndPaste", url: true },
                    SIGN_IN,
                ],
            },
            {
                command: `claude mcp add --transport http outlayr ${MCP_SERVER_URL}`,
                id: "code",
                kind: "cli",
                label: "Claude Code",
                signIn: "settings.assistants.claudeCode.signIn",
            },
        ],
    },
    {
        id: "chatgpt",
        mark: "chatgpt",
        matches: ["chatgpt", "openai"],
        name: "ChatGPT",
        surfaces: [
            {
                id: "app",
                kind: "chat",
                label: "ChatGPT",
                openUrl: "https://chatgpt.com/#settings/Connectors",
                steps: [
                    { text: "settings.assistants.chatgpt.connectors" },
                    { text: "settings.assistants.step.nameAndPaste", url: true },
                    SIGN_IN,
                ],
            },
        ],
    },
    {
        id: "gemini",
        mark: "gemini",
        matches: ["gemini"],
        name: "Gemini",
        surfaces: [
            {
                command: `gemini mcp add --transport http outlayr ${MCP_SERVER_URL}`,
                id: "cli",
                kind: "cli",
                label: "Gemini CLI",
                signIn: "settings.assistants.gemini.signIn",
            },
        ],
    },
    {
        id: "grok",
        mark: "grok",
        // Grok Build was Cursor, and an app keeps the client name it registered with.
        matches: ["grok", "cursor"],
        name: "Grok",
        surfaces: [
            {
                id: "app",
                kind: "chat",
                label: "Grok",
                openUrl: "https://grok.com",
                steps: [
                    { text: "settings.assistants.grok.connectors" },
                    { text: "settings.assistants.step.nameAndPaste", url: true },
                    SIGN_IN,
                ],
            },
            {
                id: "build",
                kind: "chat",
                label: "Grok Build",
                steps: [
                    { text: "settings.assistants.grokBuild.settings" },
                    { text: "settings.assistants.step.nameAndPaste", url: true },
                    SIGN_IN,
                ],
            },
            {
                command: `grok mcp add --transport http outlayr ${MCP_SERVER_URL}`,
                id: "cli",
                kind: "cli",
                label: "Grok Build CLI",
                signIn: "settings.assistants.grokCli.signIn",
            },
        ],
    },
    {
        id: "codex",
        mark: "codex",
        matches: ["codex"],
        name: "Codex",
        surfaces: [
            {
                command: `codex mcp add outlayr --url ${MCP_SERVER_URL}`,
                id: "cli",
                kind: "cli",
                label: "Codex",
                signIn: "settings.assistants.codex.signIn",
            },
        ],
    },
    {
        id: "others",
        mark: "vscode",
        matches: ["visual studio code", "vscode", "vs code"],
        name: "Others",
        nameKey: "settings.hub.others",
        surfaces: [
            {
                id: "vscode",
                kind: "chat",
                label: "VS Code",
                steps: [
                    { text: "settings.assistants.vscode.palette" },
                    { text: "settings.assistants.vscode.http", url: true },
                    SIGN_IN,
                ],
            },
            {
                id: "other",
                kind: "cli",
                label: "Other",
                labelKey: "settings.assistants.other.label",
                signIn: "settings.assistants.other.signIn",
            },
        ],
    },
] as const satisfies readonly (Omit<Assistant, "id"> & { id: string })[];

export type AssistantId = (typeof ASSISTANT_LIST)[number]["id"];

export const ASSISTANTS: readonly Assistant[] = ASSISTANT_LIST;

export function assistantById(id: string): Assistant | undefined {
    return ASSISTANTS.find((assistant) => assistant.id === id);
}

// Codex comes before ChatGPT: "OpenAI Codex" would otherwise match ChatGPT's "openai".
const MATCH_ORDER: readonly AssistantId[] = ["codex", "claude", "chatgpt", "gemini", "grok", "others"];

/** The assistant an MCP client name belongs to, or null for an app this list doesn't know. */
export function assistantForClient(clientName: string | undefined): Assistant | null {
    const name = clientName?.toLowerCase() ?? "";
    if (name === "") {
        return null;
    }
    for (const id of MATCH_ORDER) {
        const assistant = assistantById(id);
        if (assistant?.matches.some((words) => new RegExp(`\\b${words}\\b`, "u").test(name))) {
            return assistant;
        }
    }
    return null;
}

export interface McpConnection {
    readonly createdAt: number;
    readonly id: string;
    /** A personal API key is named by its owner, so its name says nothing about the app using it. */
    readonly kind?: "apiKey" | "oauth";
    readonly lastUsedAt?: number;
    readonly name?: string;
}

export interface ConnectedApp {
    /** Null for a client name the list doesn't know; the row then shows that name. */
    readonly assistant: Assistant | null;
    readonly connections: readonly McpConnection[];
    readonly key: string;
    readonly label: string;
    /** The latest use across its connections, falling back to when the newest was made. */
    readonly lastAt: number;
    /** Undefined until one of its connections has been used. */
    readonly lastUsedAt: number | undefined;
}

/** Groups connections by assistant, most recently used first. Unknown clients keep a row per name. */
export function connectedApps(connections: readonly McpConnection[]): readonly ConnectedApp[] {
    const groups = new Map<
        string,
        { assistant: Assistant | null; connections: McpConnection[]; key: string; label: string }
    >();
    for (const connection of connections) {
        const assistant = connection.kind === "apiKey" ? null : assistantForClient(connection.name);
        // "Others" covers many apps, so each keeps its own name and row.
        const named = assistant !== null && assistant.id !== "others";
        const label = named ? assistant.name : (connection.name?.trim() ?? "");
        const key = named ? `assistant:${assistant.id}` : `client:${label.toLowerCase()}`;
        const group = groups.get(key) ?? { assistant, connections: [], key, label };
        group.connections.push(connection);
        groups.set(key, group);
    }
    return [...groups.values()]
        .map((group) => {
            const used = group.connections.flatMap((connection) =>
                connection.lastUsedAt === undefined ? [] : [connection.lastUsedAt]
            );
            return {
                ...group,
                lastAt: Math.max(
                    ...group.connections.map((connection) => connection.lastUsedAt ?? connection.createdAt)
                ),
                lastUsedAt: used.length === 0 ? undefined : Math.max(...used),
            };
        })
        .sort((a, b) => b.lastAt - a.lastAt);
}
