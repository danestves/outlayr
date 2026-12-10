import { WEB_ANALYTICS_AT_MS } from "@outlayr/backend/confect/legal";
import { analyticsStarted, captureConsented, identify, resetIdentity } from "@outlayr/shared/analytics";

import type { LinkResult } from "./linked-banks";
import type { PaywallTrigger, PaywallVia } from "./paywall-trigger";

export type SignInMethod = "apple" | "email" | "google";

type LaunchEvent =
    | {
          event: "bank_link_finished";
          properties: LinkResult & { relink: boolean };
      }
    | { event: "limit_hit"; properties: { limit: PaywallTrigger; via: PaywallVia } }
    | { event: "monthly_recap_dismissed"; properties: { month: string; via: "close" | "not_now" } }
    | {
          event: "monthly_recap_offer_tapped";
          properties: { month: string; offering_id: string | null; period: "annual"; product_id: string | null };
      }
    | { event: "monthly_recap_viewed"; properties: { month: string } }
    | { event: "paywall_viewed" }
    | { event: "purchase_started"; properties: { plan: string; tier: string } }
    | { event: "signed_in"; properties: { method: string } }
    | {
          event: "transaction_saved";
          properties: {
              mode: "create";
              source: "form" | "onboarding" | "voice";
              transaction_type: "expense" | "income";
          };
      };

const PENDING = "outlayr:pending-sign-in";

const live = () => Date.now() >= WEB_ANALYTICS_AT_MS;

let account: string | undefined;

export function track(launch: LaunchEvent) {
    const owner = account;
    if (!live() || owner === undefined) {
        return;
    }
    identify(owner);
    void analyticsStarted.then(() => {
        if (account === owner) {
            captureConsented(launch.event, "properties" in launch ? launch.properties : undefined);
        }
    });
}

function takePending() {
    try {
        const method = sessionStorage.getItem(PENDING);
        sessionStorage.removeItem(PENDING);
        return method;
    } catch {
        return null;
    }
}

export function rememberSignIn(method: SignInMethod) {
    if (!live()) {
        return false;
    }
    try {
        sessionStorage.setItem(PENDING, method);
        return true;
    } catch {
        return false;
    }
}

export function followSession(id: string | undefined) {
    account = id;
    if (id === undefined) {
        takePending();
        resetIdentity();
        return;
    }
    const method = takePending();
    if (!live()) {
        return;
    }
    identify(id);
    if (method !== null) {
        track({ event: "signed_in", properties: { method } });
    }
}
