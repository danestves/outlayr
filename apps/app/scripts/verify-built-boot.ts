// Boots the production server, loads public pages in headless Chrome, and fails on a boot error:
// a page that never hydrates or shows an alert, an uncaught exception, a console error, or a chunk that fails to load.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Readable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";

const PAGES = [
    { path: "/login", status: 200 },
    { path: "/boot-check-missing-page", status: 404 },
];
const TIMEOUT_MS = 20_000;
// A hung Chrome or server would otherwise hold the job until its CI timeout.
const WATCHDOG_MS = 120_000;
// Redact keeps an element's handlers in `__h`; react-dom tags adopted nodes with `__reactFiber$…`.
const HYDRATED = `[...document.body.querySelectorAll("*")].some((node) => "__h" in node || Object.keys(node).some((key) => key.startsWith("__reactFiber$")))`;
// Route error boundaries render the crash page silently in production; it is the only alert a fresh page shows.
const ALERT = `document.querySelector('[role="alert"]')?.textContent ?? null`;

const convexUrl = process.env.VITE_CONVEX_URL;
if (!convexUrl) {
    throw new Error("Set VITE_CONVEX_URL to the placeholder Convex URL the build used.");
}
// Nobody runs that Convex, so failures that name its host are expected.
const convexHost = new URL(convexUrl).host;

type CdpParams = Record<string, unknown>;
interface CdpReply {
    error?: { message: string };
    id: number;
    result?: CdpParams;
}
type CdpEvent =
    | { method: "Fetch.requestPaused"; params: { requestId: string } }
    | { method: "Log.entryAdded"; params: { entry: { level: string; text: string; url?: string } } }
    | { method: "Network.loadingFailed"; params: { canceled?: boolean; errorText: string; requestId: string } }
    | { method: "Network.requestWillBeSent"; params: { request: { url: string }; requestId: string } }
    | { method: "Network.responseReceived"; params: { response: { status: number; url: string }; type: string } }
    | { method: "Page.loadEventFired" }
    | {
          method: "Runtime.consoleAPICalled";
          params: { args: { description?: string; value?: unknown }[]; type: string };
      }
    | {
          method: "Runtime.exceptionThrown";
          params: { exceptionDetails: { exception?: { description?: string }; text: string } };
      };

async function freePort() {
    const server = createServer().listen(0);
    await once(server, "listening");
    const address = server.address();
    server.close();
    if (typeof address !== "object" || !address) {
        throw new Error("Could not reserve a port.");
    }
    return address.port;
}

async function waitForLine(stream: Readable, pattern: RegExp, what: string) {
    let output = "";
    for await (const data of stream.iterator({ destroyOnReturn: false })) {
        output += String(data);
        const match = output.match(pattern);
        if (match) {
            return match;
        }
    }
    throw new Error(`${what} exited before it started:\n${output}`);
}

const port = await freePort();
const origin = `http://localhost:${port}`;
const server = spawn(process.execPath, [resolve(import.meta.dirname, "../.output/server/index.mjs")], {
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
});
const profile = mkdtempSync(join(tmpdir(), "boot-check-"));
const chrome = spawn(
    process.env.CHROME_PATH || "google-chrome",
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] }
);
for (const child of [server, chrome]) {
    // A binary that fails to spawn ends its streams, so waitForLine reports it; this only keeps Node from crashing.
    child.on("error", (error) => console.error(error.message));
}
const watchdog = setTimeout(() => {
    console.error(`The boot check took longer than ${WATCHDOG_MS / 1000}s.`);
    server.kill();
    chrome.kill();
    process.exit(1);
}, WATCHDOG_MS);

try {
    await waitForLine(server.stdout, /Listening on/, "The production server");
    const [, browserUrl = ""] = await waitForLine(chrome.stderr, /DevTools listening on (ws:\S+)/, "Chrome");
    const failures = await checkPages(browserUrl);
    if (failures.length > 0) {
        console.error(failures.join("\n"));
        process.exitCode = 1;
    }
} finally {
    clearTimeout(watchdog);
    server.kill();
    chrome.kill();
    // Chrome still holds the profile for a moment after the signal.
    await sleep(500);
    rmSync(profile, { force: true, recursive: true });
}

async function checkPages(browserUrl: string) {
    const socket = new WebSocket(browserUrl);
    await once(socket, "open");
    let nextId = 0;
    const replies = new Map<number, PromiseWithResolvers<CdpReply>>();
    const listeners = new Set<(event: CdpEvent) => void>();
    socket.addEventListener("message", ({ data }) => {
        const message: CdpReply | CdpEvent = JSON.parse(String(data));
        if ("id" in message) {
            if (typeof message.id === "number") {
                replies.get(message.id)?.resolve(message);
            }
            return;
        }
        for (const listener of listeners) {
            listener(message);
        }
    });
    const send = async <Result>(method: string, params: CdpParams = {}, sessionId?: string) => {
        nextId += 1;
        const id = nextId;
        const reply = Promise.withResolvers<CdpReply>();
        replies.set(id, reply);
        socket.send(JSON.stringify({ id, method, params, sessionId }));
        const { error, result } = await reply.promise;
        replies.delete(id);
        if (error) {
            throw new Error(`${method}: ${error.message}`);
        }
        // CDP replies are JSON whose shape the protocol fixes per method.
        return result as Result;
    };

    const { targetId } = await send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send<{ sessionId: string }>("Target.attachToTarget", { flatten: true, targetId });
    const page = <Result>(method: string, params?: CdpParams) => send<Result>(method, params, sessionId);
    await Promise.all(["Log.enable", "Network.enable", "Page.enable", "Runtime.enable"].map((method) => page(method)));
    // Answer the session lookup as signed out, so the pages render without a backend behind the auth proxy.
    listeners.add((event) => {
        if (event.method === "Fetch.requestPaused") {
            // A navigation can cancel the request first, which rejects the fulfil harmlessly.
            page("Fetch.fulfillRequest", {
                body: btoa("null"),
                requestId: event.params.requestId,
                responseCode: 200,
                responseHeaders: [{ name: "content-type", value: "application/json" }],
            }).catch(() => undefined);
        }
    });
    await page("Fetch.enable", { patterns: [{ urlPattern: `${origin}/api/auth/*` }] });

    const failures: string[] = [];
    for (const { path, status } of PAGES) {
        const url = origin + path;
        const problems: string[] = [];
        const requests = new Map<string, string>();
        const expected = (text: string) => text.includes(convexHost);
        let documentStatus = 0;
        let loaded = false;
        const listener = (event: CdpEvent) => {
            switch (event.method) {
                case "Page.loadEventFired": {
                    // The blank tab's own load event can land here; only count it once this page's document arrived.
                    loaded = documentStatus !== 0;
                    break;
                }
                case "Runtime.exceptionThrown": {
                    const { exception, text } = event.params.exceptionDetails;
                    problems.push(`uncaught ${exception?.description ?? text}`);
                    break;
                }
                case "Runtime.consoleAPICalled": {
                    const { args, type } = event.params;
                    const text = args.map((arg) => arg.description ?? String(arg.value)).join(" ");
                    if ((type === "error" || type === "assert") && !expected(text)) {
                        problems.push(`console.${type}: ${text}`);
                    }
                    break;
                }
                case "Log.entryAdded": {
                    const { level, text, url: source = "" } = event.params.entry;
                    const ownStatus = source === url && status !== 200;
                    if (level === "error" && !ownStatus && !expected(text + source)) {
                        problems.push(`${text} ${source}`);
                    }
                    break;
                }
                case "Network.requestWillBeSent": {
                    requests.set(event.params.requestId, event.params.request.url);
                    break;
                }
                case "Network.responseReceived": {
                    const { response, type } = event.params;
                    if (type === "Document" && response.url === url) {
                        documentStatus = response.status;
                    } else if (response.status >= 400 && response.url.startsWith(origin)) {
                        problems.push(`HTTP ${response.status} ${response.url}`);
                    }
                    break;
                }
                case "Network.loadingFailed": {
                    const failedUrl = requests.get(event.params.requestId) ?? event.params.requestId;
                    if (!event.params.canceled && !expected(failedUrl)) {
                        problems.push(`${event.params.errorText} ${failedUrl}`);
                    }
                    break;
                }
                default: {
                    break;
                }
            }
        };
        listeners.add(listener);
        await page("Page.navigate", { url });

        const evaluate = async (expression: string) =>
            (await page<{ result: { value?: unknown } }>("Runtime.evaluate", { expression, returnByValue: true }))
                .result.value;
        let hydrated = false;
        for (const deadline = Date.now() + TIMEOUT_MS; !hydrated && Date.now() < deadline;) {
            await sleep(250);
            // The execution context can be swapped mid-navigation, which rejects the probe until the next poll.
            hydrated = loaded && (await evaluate(HYDRATED).catch(() => false)) === true;
        }
        // Lazy chunks and effects that run after hydration get a moment to fail.
        await sleep(1500);
        listeners.delete(listener);

        const alert = await evaluate(ALERT);
        if (typeof alert === "string") {
            problems.unshift(`shows an alert: ${alert}`);
        }
        if (documentStatus !== status) {
            problems.unshift(`expected HTTP ${status}, got ${documentStatus}`);
        }
        if (!hydrated) {
            problems.unshift(`never hydrated within ${TIMEOUT_MS / 1000}s`);
        }
        console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${path}`);
        failures.push(...problems.map((problem) => `${path}: ${problem}`));
    }
    socket.close();
    return failures;
}
