import { describe, expect, it } from "vite-plus/test";

import { assistantForClient, connectedApps } from "./assistants";

describe("assistantForClient", () => {
    it("files OpenAI's Codex under Codex, not ChatGPT", () => {
        expect(assistantForClient("OpenAI Codex")?.id).toBe("codex");
        expect(assistantForClient("ChatGPT")?.id).toBe("chatgpt");
    });

    it("files Cursor, now Grok Build, under Grok", () => {
        expect(assistantForClient("Cursor")?.id).toBe("grok");
    });

    it("matches whole words only", () => {
        expect(assistantForClient("MaxAI")).toBeNull();
        expect(assistantForClient("Claude Code (outlayr)")?.id).toBe("claude");
    });

    it("knows no assistant for an unknown or missing name", () => {
        expect(assistantForClient("Zapier")).toBeNull();
        expect(assistantForClient(undefined)).toBeNull();
    });
});

describe("connectedApps", () => {
    it("merges one assistant's connections and lists the latest used first", () => {
        const apps = connectedApps([
            { createdAt: 1, id: "a", lastUsedAt: 10, name: "Claude" },
            { createdAt: 2, id: "b", name: "Zapier" },
            { createdAt: 3, id: "c", lastUsedAt: 50, name: "Claude Code (outlayr)" },
        ]);
        expect(apps.map((app) => [app.label, app.connections.length, app.lastAt])).toStrictEqual([
            ["Claude", 2, 50],
            ["Zapier", 1, 2],
        ]);
    });

    it("never files a personal API key under an assistant, whatever its name", () => {
        const [app] = connectedApps([{ createdAt: 1, id: "a", kind: "apiKey", name: "Claude backup" }]);
        expect(app?.assistant).toBeNull();
        expect(app?.label).toBe("Claude backup");
    });

    it("keeps a row per app under Others", () => {
        const apps = connectedApps([
            { createdAt: 1, id: "a", name: "Visual Studio Code" },
            { createdAt: 2, id: "b", name: "Some MCP app" },
        ]);
        expect(apps.map((app) => app.label)).toStrictEqual(["Some MCP app", "Visual Studio Code"]);
    });
});
