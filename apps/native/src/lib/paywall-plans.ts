import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";

import { forStorefront, NO_PLANS, readPlans } from "@/domain/pro-plans";
import { storefrontCountry } from "@/lib/revenuecat";
import { RevenueCat } from "@/lib/revenuecat-service";
import { appRuntime } from "@/lib/runtime";

const loadPlans = Effect.fn("Paywall.loadPlans")(function* loadPlans(accountId: string | null) {
    const revenueCat = yield* RevenueCat;
    return readPlans(yield* revenueCat.getPackages(accountId));
});

// Held plans keep every product, so a Pro + Banking owner outside the US and Canada still sees their renewal.
const loadPlansForSale = Effect.fn("Paywall.loadPlansForSale")(function* loadPlansForSale(accountId: string | null) {
    const revenueCat = yield* RevenueCat;
    const [packages, country] = yield* Effect.all([revenueCat.getPackages(accountId), storefrontCountry]);
    return readPlans(forStorefront(packages, country));
});

export const paywallPlansAtom = Atom.family((key: { readonly accountId: string | null; readonly attempt: number }) =>
    appRuntime.atom(loadPlansForSale(key.accountId)).pipe(Atom.withLabel("paywall:plans"))
);

export const heldPlansAtom = Atom.family((key: { readonly accountId: string | null; readonly held: boolean }) =>
    appRuntime
        .atom(key.held ? loadPlans(key.accountId) : Effect.succeed(NO_PLANS))
        .pipe(Atom.withLabel("paywall:held-plans"))
);
