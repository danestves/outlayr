import { readConsent, subscribeConsent } from "./analytics";

const TAG = "https://go.klibon.com/klibon.js?p=a21d5513-b178-4d5d-a6e1-87964170375f";
// The landing page is tryoutlayr.com and signup happens on app.tryoutlayr.com.
const COOKIE_DOMAIN = ".tryoutlayr.com";
const CODE = /^[A-Za-z0-9_-]{1,64}$/u;

declare global {
    interface Window {
        Klibon?: { signup: (email: string) => void };
    }
}

function findTag() {
    return document.querySelector<HTMLScriptElement>(`script[src="${TAG}"]`);
}

// Klibon's own loader rule: an affiliate link, Uneed's featured placement, or a code kept from an earlier visit.
function referred() {
    const params = new URLSearchParams(location.search);
    const via = params.get("via");
    return (
        (via !== null && CODE.test(via)) ||
        (params.get("ref") === "uneed.best" && params.get("utm_campaign") === "uneed-picks") ||
        document.cookie.split("; ").some((cookie) => cookie.startsWith("_klb="))
    );
}

function applyConsent() {
    const consent = readConsent();
    if (consent === "denied") {
        // Runs on every page, so a tag that loaded after the visitor declined
        // loses its cookie on the next one. Safari before 18.4 has no Cookie Store.
        // oxlint-disable-next-line unicorn/no-document-cookie
        document.cookie = `_klb=; max-age=0; path=/; domain=${COOKIE_DOMAIN}`;
        return;
    }
    if (consent !== "granted" || findTag() || !referred()) {
        return;
    }
    const script = document.createElement("script");
    script.async = true;
    script.src = TAG;
    script.dataset.cookieDomain = COOKIE_DOMAIN;
    document.head.append(script);
}

/** Klibon's affiliate tag rides the analytics cookie choice, and loads only for a visitor an affiliate sent. */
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
