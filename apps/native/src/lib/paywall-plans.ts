import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";

import { NO_PLANS, readPlans } from "@/domain/pro-plans";
import { RevenueCat } from "@/lib/revenuecat-service";
import { appRuntime } from "@/lib/runtime";

const loadPlans = Effect.fn("Paywall.loadPlans")(function* loadPlans(accountId: string | null) {
    const revenueCat = yield* RevenueCat;
    return readPlans(yield* revenueCat.getPackages(accountId));
});

export const paywallPlansAtom = Atom.family((key: { readonly accountId: string | null; readonly attempt: number }) =>
    appRuntime.atom(loadPlans(key.accountId)).pipe(Atom.withLabel("paywall:plans"))
);

export const heldPlansAtom = Atom.family((key: { readonly accountId: string | null; readonly held: boolean }) =>
    appRuntime
        .atom(key.held ? loadPlans(key.accountId) : Effect.succeed(NO_PLANS))
        .pipe(Atom.withLabel("paywall:held-plans"))
);
