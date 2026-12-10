import { readConsent, subscribeConsent } from "./analytics";

const TAG = "https://go.klibon.com/klibon.js?p=a21d5513-b178-4d5d-a6e1-87964170375f";
// The landing page is tryoutlayr.com and signup happens on app.tryoutlayr.com.
const COOKIE_DOMAIN = ".tryoutlayr.com";

declare global {
    interface Window {
        Klibon?: { signup: (email: string) => void };
    }
}

function findTag() {
    return document.querySelector<HTMLScriptElement>(`script[src="${TAG}"]`);
}

function applyConsent() {
    const consent = readConsent();
    if (consent === "denied") {
        // Runs on every page, so a tag that loaded after the visitor declined
        // loses its cookie on the next one.
        void window.cookieStore?.delete({ domain: COOKIE_DOMAIN, name: "_klb", path: "/" }).catch(() => undefined);
        return;
    }
    if (consent !== "granted" || findTag()) {
        return;
    }
    const script = document.createElement("script");
    script.async = true;
    script.src = TAG;
    script.dataset.cookieDomain = COOKIE_DOMAIN;
    document.head.append(script);
}

/** Klibon's affiliate tag rides the analytics cookie choice, so it loads only once the visitor allowed it. */
export function startAffiliateTag() {
    applyConsent();
    return subscribeConsent(applyConsent);
}

export function reportAffiliateSignup(email: string) {
    const report = () => {
        if (readConsent() === "granted") {
            window.Klibon?.signup(email);
        }
    };
    if (window.Klibon) {
        report();
        return;
    }
    findTag()?.addEventListener("load", report, { once: true });
}
