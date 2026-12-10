import { analyticsStarted, captureConsented } from "@outlayr/shared/analytics";
import type { Properties } from "posthog-js";

// Our names come from lib/server-timing.ts; Cloudflare adds its own (earlyhints, cfL4) to the same header.
const TIMING_NAME = /^[A-Za-z][\w-]{0,31}$/;

const LANDING_CAP_MS = 20_000;

export interface LedgerLanding {
    bytes: number;
    landedMs: number;
    pages: number;
}

let ledgerLanding: Promise<LedgerLanding | null> | null = null;

// The ledger hands its first landing here, so the root route reports it without importing the ledger.
export function noteLedgerLanding(landing: Promise<LedgerLanding | null>) {
    ledgerLanding ??= landing;
}

function pageLoadProperties(entry: PerformanceNavigationTiming, hydratedMs: number, route: string): Properties {
    const properties: Properties = {
        html_bytes: entry.decodedBodySize,
        html_transfer_bytes: entry.transferSize,
        hydrated_ms: Math.round(hydratedMs),
        navigation_type: entry.type,
        page_route: route,
        response_end_ms: Math.round(entry.responseEnd),
        ttfb_ms: Math.round(entry.responseStart),
    };
    // Descriptions carry exact row counts, which the privacy policy does not list; durations are page speed.
    for (const { duration, name } of entry.serverTiming) {
        if (TIMING_NAME.test(name)) {
            properties[`server_${name.replaceAll("-", "_").toLowerCase()}_ms`] = Math.round(duration);
        }
    }
    return properties;
}

/**
 * Call once, right after hydration: web vitals carry no server time, so this is how a slow load is explained.
 * `route` is the matched template: invite codes and ids stay out, and a later client route cannot relabel it.
 */
export function reportPageLoad(route: string) {
    const hydratedMs = performance.now();
    const [entry] = performance.getEntriesByType("navigation");
    if (!(entry instanceof PerformanceNavigationTiming)) {
        return;
    }
    // A sync that never lands must not swallow the report; the timer resolves null and the stats stay out.
    const settled = Promise.race([
        ledgerLanding ?? Promise.resolve(null),
        new Promise<null>((resolve) => {
            setTimeout(resolve, LANDING_CAP_MS, null);
        }),
    ]).catch(() => null);
    void settled.then((stats) => {
        const properties = pageLoadProperties(entry, hydratedMs, route);
        if (stats !== null) {
            properties.sync_kb = Math.round(stats.bytes / 1024);
            properties.sync_pages = stats.pages;
            properties.landed_ms = stats.landedMs;
        }
        return analyticsStarted.then(() => captureConsented("page_load_timing", properties));
    });
}
