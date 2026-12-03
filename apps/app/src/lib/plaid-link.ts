export type PlaidLinkResult = { kind: "collected"; publicToken: string } | { kind: "canceled" } | { kind: "failed" };

// Plaid forbids bundling the Link script, so it loads from their CDN on first use.
const SCRIPT_SRC = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";

// Nothing on the client gates Plaid: the token comes from the server and Link loads on demand.
export const PLAID_READY = true;

interface PlaidError {
    error_code?: string;
    error_message?: string;
}

interface PlaidLinkMetadata {
    institution?: { name: string };
    link_session_id?: string;
}

interface PlaidHandler {
    destroy: () => void;
    open: () => void;
}

interface Plaid {
    create: (config: {
        onExit: (error: PlaidError | null, metadata: PlaidLinkMetadata) => void;
        onSuccess: (publicToken: string, metadata: PlaidLinkMetadata) => void;
        token: string;
    }) => PlaidHandler;
}

declare global {
    interface Window {
        Plaid?: Plaid;
    }
}

let loaded: Promise<Plaid> | null = null;

function injectPlaid(): Promise<Plaid> {
    return new Promise((resolve, reject) => {
        const present = window.Plaid;
        if (present) {
            resolve(present);
            return;
        }
        const script = document.createElement("script");
        script.async = true;
        script.addEventListener("error", () => reject(new Error("Plaid Link could not load")), { once: true });
        script.addEventListener(
            "load",
            () => {
                if (window.Plaid) {
                    resolve(window.Plaid);
                } else {
                    reject(new Error("Plaid Link loaded without Plaid.create"));
                }
            },
            { once: true }
        );
        script.src = SCRIPT_SRC;
        document.head.append(script);
    });
}

function loadPlaid(): Promise<Plaid> {
    loaded ??= injectPlaid().catch((error) => {
        loaded = null;
        throw error;
    });
    return loaded;
}

export async function openPlaidLink(token: string): Promise<PlaidLinkResult> {
    try {
        const plaid = await loadPlaid();
        return await new Promise<PlaidLinkResult>((resolve) => {
            let settled = false;
            const settle = (result: PlaidLinkResult) => {
                if (settled) {
                    return;
                }
                settled = true;
                handler.destroy();
                resolve(result);
            };
            const handler = plaid.create({
                onExit: (error) => settle(error ? { kind: "failed" } : { kind: "canceled" }),
                onSuccess: (publicToken) =>
                    settle(publicToken ? { kind: "collected", publicToken } : { kind: "failed" }),
                token,
            });
            handler.open();
        });
    } catch (error) {
        console.warn("[outlayr] Plaid Link failed", error);
        return { kind: "failed" };
    }
}
