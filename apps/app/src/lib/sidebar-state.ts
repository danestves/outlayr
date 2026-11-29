import { createIsomorphicFn, createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";

const COOKIE = "outlayr-sidebar";
const LEGACY_KEY = "outlayr-nav-rail";
const A_YEAR_S = 60 * 60 * 24 * 365;
let persisting: Promise<unknown> = Promise.resolve();

function asCollapsed(value: string | null | undefined): boolean | null {
    if (value === "collapsed") {
        return true;
    }
    if (value === "open") {
        return false;
    }
    return null;
}

function readCookie(): boolean | null {
    if (typeof document === "undefined") {
        return null;
    }
    for (const part of document.cookie.split(";")) {
        const [name, ...rest] = part.trim().split("=");
        if (name === COOKIE) {
            return asCollapsed(rest.join("="));
        }
    }
    return null;
}

export const currentSidebarCollapsed = createIsomorphicFn()
    .server(() => asCollapsed(getCookie(COOKIE)))
    .client(readCookie);

const saveSidebarCollapsed = createServerFn({ method: "POST" })
    .validator((collapsed: boolean): boolean => collapsed)
    .handler(({ data }) => {
        setCookie(COOKIE, data ? "collapsed" : "open", {
            maxAge: A_YEAR_S,
            path: "/",
            sameSite: "lax",
            secure: import.meta.env.PROD,
        });
    });

/** A toggle never waits on the network; chaining makes the last answer the one the cookie keeps. */
export function rememberSidebarCollapsed(collapsed: boolean, onSaved?: () => void) {
    persisting = persisting
        .then(() => saveSidebarCollapsed({ data: collapsed }))
        .then(onSaved)
        .catch(() => undefined);
}

/** The fold lived in `localStorage`, which a server render cannot read: hand it to the cookie once it is saved. */
export function adoptLegacySidebarCollapsed(): boolean | null {
    try {
        const stored = asCollapsed(window.localStorage.getItem(LEGACY_KEY));
        if (stored !== null) {
            rememberSidebarCollapsed(stored, () => {
                try {
                    window.localStorage.removeItem(LEGACY_KEY);
                } catch {
                    // The cookie now outranks a key that blocked storage keeps.
                }
            });
        }
        return stored;
    } catch {
        return null;
    }
}
