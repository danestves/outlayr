import { requireOptionalNativeModule } from "expo";

export type PlaidLinkResult = { kind: "collected"; publicToken: string } | { kind: "canceled" } | { kind: "failed" };

// The package throws at import on a binary without the module, so readiness is probed by name and the SDK is loaded
// only once that says yes. An older build keeps running with Plaid banks hidden.
const MODULE_NAME = "ReactNativePlaidLinkSdk";

export const PLAID_READY = requireOptionalNativeModule(MODULE_NAME) !== null;

function collect(token: string): Promise<PlaidLinkResult> {
    return new Promise((resolve) => {
        import("react-native-plaid-link-sdk")
            .then(async ({ createPlaidLinkSession }) => {
                const session = await createPlaidLinkSession({
                    onEvent: () => undefined,
                    onExit: (exit) => resolve(exit.error ? { kind: "failed" } : { kind: "canceled" }),
                    onSuccess: (success) =>
                        resolve(
                            success.publicToken
                                ? { kind: "collected", publicToken: success.publicToken }
                                : { kind: "failed" }
                        ),
                    token,
                });
                await session.open();
            })
            .catch((error) => {
                console.warn("[outlayr] Plaid Link failed", error);
                resolve({ kind: "failed" });
            });
    });
}

export async function openPlaidLink(token: string): Promise<PlaidLinkResult> {
    if (!PLAID_READY) {
        return { kind: "failed" };
    }
    return await collect(token);
}

const SCHEME_PREFIX = /^[a-zA-Z][\w+.-]*:\/\//;
const PLAID_OAUTH_PATH = /^plaid\/oauth(?:[/?#]|$)/i;
const PLAID_OAUTH_HOST = /^(?:www\.)?tryoutlayr\.com\/plaid\/oauth(?:[/?#]|$)/i;

/** Plaid reads the OAuth return itself; the router must not turn it into a route. */
export function isPlaidOAuthReturn(path: string): boolean {
    const bare = path.replace(SCHEME_PREFIX, "").replace(/^\/+/, "");
    return PLAID_OAUTH_HOST.test(bare) || PLAID_OAUTH_PATH.test(bare);
}
