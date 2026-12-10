import { readConsent, subscribeConsent } from "./analytics";

const TAG = "https://go.klibon.com/klibon.js?p=a21d5513-b178-4d5d-a6e1-87964170375f";

declare global {
    interface Window {
        Klibon?: { signup: (email: string) => void };
    }
}

function loadTag() {
    if (readConsent() !== "granted" || document.querySelector(`script[src="${TAG}"]`)) {
        return;
    }
    const script = document.createElement("script");
    script.async = true;
    script.src = TAG;
    // The landing page is tryoutlayr.com and signup happens on app.tryoutlayr.com.
    script.dataset.cookieDomain = ".tryoutlayr.com";
    document.head.append(script);
}

/** Klibon's affiliate tag rides the analytics cookie choice, so it loads only once the visitor allowed it. */
export function startAffiliateTag() {
    loadTag();
    return subscribeConsent(loadTag);
}

export function reportAffiliateSignup(email: string) {
    window.Klibon?.signup(email);
}
