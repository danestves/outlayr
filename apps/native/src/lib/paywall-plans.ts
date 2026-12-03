import { planOfProduct } from "@outlayr/money/pro-catalog";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import { Platform } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";

import { NO_PLANS, readPlans } from "@/domain/pro-plans";
import { trialEligibility, trialMetadataOf } from "@/lib/revenuecat";
import type { TrialMetadata } from "@/lib/revenuecat";
import { RevenueCat } from "@/lib/revenuecat-service";
import { appRuntime } from "@/lib/runtime";

const annualProductIds = (packages: readonly PurchasesPackage[]) =>
    packages
        .map((pack) => pack.product.identifier)
        .filter((productId) => planOfProduct(productId)?.period === "annual");

const eligibilityOf = Effect.fn("Paywall.trialEligibility")(function* eligibilityOf(
    packages: readonly PurchasesPackage[],
    trial: TrialMetadata
) {
    const productIds = annualProductIds(packages);
    if (Platform.OS !== "ios" || trial.annualTrialDays === null || productIds.length === 0) {
        return new Set<string>();
    }
    // A store that cannot answer reads as no eligible buyer: the paywall shows control rather than fail to load.
    return yield* trialEligibility(productIds).pipe(Effect.orElseSucceed(() => new Set<string>()));
});

const loadPlans = Effect.fn("Paywall.loadPlans")(function* loadPlans(accountId: string | null) {
    const revenueCat = yield* RevenueCat;
    const offering = yield* revenueCat.getPackages(accountId);
    const trial = trialMetadataOf(offering);
    return readPlans(offering.packages, { ...trial, iosEligible: yield* eligibilityOf(offering.packages, trial) });
});

export const paywallPlansAtom = Atom.family((key: { readonly accountId: string | null; readonly attempt: number }) =>
    appRuntime.atom(loadPlans(key.accountId)).pipe(Atom.withLabel("paywall:plans"))
);

export const heldPlansAtom = Atom.family((key: { readonly accountId: string | null; readonly held: boolean }) =>
    appRuntime
        .atom(key.held ? loadPlans(key.accountId) : Effect.succeed(NO_PLANS))
        .pipe(Atom.withLabel("paywall:held-plans"))
);
