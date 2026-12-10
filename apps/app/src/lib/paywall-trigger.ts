import { freeLimitOf } from "@outlayr/money/sync-limit";
import type { SyncLimit } from "@outlayr/money/sync-limit";
import * as Schema from "effect/Schema";
import { useSyncExternalStore } from "react";

import { track } from "./launch-analytics";

export const PaywallTrigger = Schema.Literals([
    "accounts",
    "budgets",
    "captures",
    "currencies",
    "import",
    "installment_apps",
    "payoff_plans",
    "people",
    "profiles",
    "unknown",
]);

export type PaywallTrigger = typeof PaywallTrigger.Type;

/** How the paywall arrived: the plan page, or the dialog over the page a refused write came from. */
export const PaywallVia = Schema.Literals(["plan", "refused"]);

export type PaywallVia = typeof PaywallVia.Type;

export interface PaywallOpen {
    readonly trigger: PaywallTrigger;
    readonly via: PaywallVia;
}

let open: PaywallOpen | null = null;
const listeners = new Set<() => void>();

const emit = () => {
    for (const listener of listeners) {
        listener();
    }
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** One entry point for every cap: the trigger picks the paywall's words, and analytics sees the same name. */
export function openPaywall(trigger: PaywallTrigger, via: PaywallVia = "plan") {
    track({ event: "limit_hit", properties: { limit: trigger, via } });
    open = { trigger, via };
    emit();
}

export function closePaywall() {
    if (open === null) {
        return;
    }
    open = null;
    emit();
}

export const usePaywallTrigger = () =>
    useSyncExternalStore(
        subscribe,
        () => open,
        () => null
    );

export const currentPaywall = () => open;

const TRIGGER_OF_LIMIT = {
    accounts: "accounts",
    budgets: "budgets",
    currencies: "currencies",
    installmentApps: "installment_apps",
    profiles: "profiles",
} as const satisfies Record<SyncLimit, PaywallTrigger>;

export function limitTriggerOf(cause: unknown): PaywallTrigger | null {
    const limit = freeLimitOf(cause);
    return limit === null ? null : TRIGGER_OF_LIMIT[limit];
}
