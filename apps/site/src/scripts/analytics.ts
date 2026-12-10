import { startAffiliateTag } from "@outlayr/shared/affiliate";
import { chooseConsent, readConsent, startAnalytics, subscribeConsent } from "@outlayr/shared/analytics";
import * as Effect from "effect/Effect";

import { ENV } from "@/env";

const TOKEN = import.meta.env.PROD ? ENV.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN : undefined;

function visitorCountry() {
    const [navigation] = performance.getEntriesByType("navigation");
    return navigation instanceof PerformanceNavigationTiming
        ? (navigation.serverTiming.find(({ name }) => name === "geo")?.description ?? null)
        : null;
}

const banner = document.querySelector<HTMLElement>('[data-consent="banner"]');
const choice = document.querySelector<HTMLElement>('[data-consent="switch"]');
const select = choice?.querySelector("select");

function showConsent() {
    const consent = readConsent();
    if (banner) {
        banner.hidden = consent !== "pending";
    }
    if (choice && select) {
        choice.hidden = consent === null;
        select.value = consent === "granted" ? "granted" : "denied";
    }
}

banner?.addEventListener("click", ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>("[data-consent-choice]") : null;
    if (button) {
        chooseConsent(button.dataset.consentChoice === "granted");
    }
});
select?.addEventListener("change", () => chooseConsent(select.value === "granted"));
subscribeConsent(showConsent);
startAffiliateTag();
Effect.runFork(startAnalytics(TOKEN, visitorCountry()).pipe(Effect.ignoreCause));
