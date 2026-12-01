import type { HeldPlan, Tier } from "@outlayr/money/pro-catalog";
import { useState } from "react";
import type { Store } from "react-native-purchases";

import { useNow } from "@/data/use-now";
import type { ProStatus } from "@/domain/pro-status";
import { PaywallView } from "@/screens/paywall";
import { DEVICE_STORE } from "@/screens/paywall/use-paywall-flow";
import type { PaywallFlow } from "@/screens/paywall/use-paywall-flow";

export const PRO_STATUS_STATES = [
    "lifetime",
    "annual",
    "trial",
    "cancelled",
    "addon",
    "unconfirmed",
    "other-store",
] as const;

export type ProStatusState = (typeof PRO_STATUS_STATES)[number];

const DAY_MS = 86_400_000;

const MANAGE_URLS = {
    APP_STORE: "https://apps.apple.com/account/subscriptions",
    PLAY_STORE: "https://play.google.com/store/account/subscriptions",
} as const;
const OTHER_STORE = DEVICE_STORE === "APP_STORE" ? "PLAY_STORE" : "APP_STORE";

const daysFrom = (now: number, days: number) => new Date(now + days * DAY_MS);

interface StateFixture {
    readonly banking: boolean;
    readonly bankingStatus: ProStatus | null;
    readonly held: HeldPlan;
    readonly isMirrored: boolean;
    readonly manageUrl: string;
    readonly offer: "addon" | "upgrade" | null;
    /** Defaults to `since`; a trial after an earlier purchase starts later. */
    readonly periodStart?: Date;
    readonly since: Date;
    readonly status: ProStatus;
    readonly store: Store;
}

// RevenueCat only reports these from a real store purchase, which a simulator cannot make.
// Bought on this device's store unless the state says otherwise, so replay steps read the same on iOS and Android.
const bought = (fields: Omit<StateFixture, "manageUrl" | "store">, store: Store = DEVICE_STORE): StateFixture => ({
    ...fields,
    manageUrl: MANAGE_URLS[store === "APP_STORE" ? "APP_STORE" : "PLAY_STORE"],
    store,
});

const FIXTURES = {
    lifetime: (now: number) =>
        bought({
            banking: false,
            bankingStatus: null,
            held: { period: "lifetime", tier: "pro" },
            isMirrored: true,
            offer: "addon",
            since: daysFrom(now, -420),
            status: { kind: "lifetime" },
        }),
    annual: (now: number) =>
        bought({
            banking: false,
            bankingStatus: null,
            held: { period: "annual", tier: "pro" },
            isMirrored: true,
            offer: "upgrade",
            since: daysFrom(now, -210),
            status: { kind: "renews", on: daysFrom(now, 150) },
        }),
    trial: (now: number) =>
        bought({
            banking: false,
            bankingStatus: null,
            held: { period: "annual", tier: "pro" },
            isMirrored: true,
            offer: "upgrade",
            periodStart: daysFrom(now, -3),
            since: daysFrom(now, -90),
            status: { kind: "trial", on: daysFrom(now, 4) },
        }),
    cancelled: (now: number) =>
        bought({
            banking: false,
            bankingStatus: null,
            held: { period: "annual", tier: "pro" },
            isMirrored: true,
            offer: "upgrade",
            since: daysFrom(now, -210),
            status: { kind: "ends", on: daysFrom(now, 21) },
        }),
    addon: (now: number) =>
        bought({
            banking: true,
            bankingStatus: { kind: "renews", on: daysFrom(now, 150) },
            held: { period: "lifetime", tier: "pro" },
            isMirrored: true,
            offer: null,
            since: daysFrom(now, -420),
            status: { kind: "lifetime" },
        }),
    unconfirmed: (now: number) =>
        bought({
            banking: false,
            bankingStatus: null,
            held: { period: "annual", tier: "pro" },
            isMirrored: false,
            offer: null,
            since: daysFrom(now, -30),
            status: { kind: "renews", on: daysFrom(now, 150) },
        }),
    "other-store": (now: number) =>
        bought(
            {
                banking: false,
                bankingStatus: null,
                held: { period: "annual", tier: "pro" },
                isMirrored: true,
                offer: null,
                since: daysFrom(now, -210),
                status: { kind: "renews", on: daysFrom(now, 120) },
            },
            OTHER_STORE
        ),
} satisfies Record<ProStatusState, (now: number) => StateFixture>;

const noop = () => undefined;

export function ProStatusFixture({ onLeave, state }: { onLeave: () => void; state: ProStatusState }) {
    const now = useNow();
    const [offerOpen, setOfferOpen] = useState(false);
    const fixture = FIXTURES[state](now);
    const mode = offerOpen && fixture.offer !== null ? fixture.offer : "pro";
    let tiers: Tier[] = [];
    if (fixture.offer === "upgrade") {
        tiers = ["pro", "pro_banking"];
    } else if (fixture.offer === "addon") {
        tiers = ["banking"];
    }
    const flow = {
        banking: fixture.banking,
        bankingStatus: fixture.bankingStatus,
        busy: null,
        buy: noop,
        canBuy: mode !== "pro",
        choices: [],
        confirm: noop,
        empty: true,
        failure: null,
        held: fixture.held,
        isMirrored: fixture.isMirrored,
        leave: onLeave,
        manageUrl: fixture.manageUrl,
        mode,
        noCloud: false,
        offer: fixture.offer,
        openOffer: () => setOfferOpen(true),
        ownsLeave: false,
        period: "annual",
        plan: null,
        plans: null,
        restore: noop,
        retry: noop,
        select: noop,
        selectTier: noop,
        periodStart: fixture.periodStart ?? fixture.since,
        since: fixture.since,
        status: fixture.status,
        store: fixture.store,
        tier: null,
        tiers,
        trigger: "unknown",
    } satisfies PaywallFlow;
    return <PaywallView flow={flow} />;
}
