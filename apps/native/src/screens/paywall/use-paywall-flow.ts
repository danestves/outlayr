import { useAtomValue } from "@effect/atom-react/Hooks";
import type { Period, SoldTier } from "@outlayr/money/pro-catalog";
import * as Effect from "effect/Effect";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Platform } from "react-native";

import { useRevenueCat } from "@/contexts/revenuecat-context";
import { paywallTriggerOf } from "@/domain/paywall-trigger";
import type { PaywallTrigger } from "@/domain/paywall-trigger";
import type { Plan, Plans } from "@/domain/pro-plans";
import { proSellable } from "@/hooks/use-pro-locked";
import type { TranslationKey } from "@/i18n/catalog";
import { useAuthSession } from "@/lib/auth-session";
import { useOnUnmount, useWhen } from "@/lib/lifecycle";
import { paywallPlansAtom } from "@/lib/paywall-plans";
import { posthog } from "@/lib/posthog";
import { proTermAtom, UNKNOWN_PRO_TERM } from "@/lib/pro-status";
import { trackPaywallImpression } from "@/lib/revenuecat";
import { SILENT } from "@/state/atom-command";
import { buyPlanCommand, confirmEntitlementCommand, restorePlanCommand } from "@/state/settings-flow-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { purchaseNext, restoreNext } from "./purchase-result";
import { buyableTiers, entryModeOf, paywallModeOf, saleStateOf, tiersOf } from "./sale-state";

function purchaseProperties(plan: Plan | null, trigger: typeof PaywallTrigger.Type) {
    return {
        offering_id: plan?.offer.presentedOfferingContext?.offeringIdentifier ?? null,
        period: plan?.period ?? null,
        product_id: plan?.offer.product.identifier ?? null,
        tier: plan?.tier ?? null,
        trial_days: plan?.trial?.days ?? null,
        trigger,
    };
}

// All plans come from one offering, so any loaded plan names it.
const offeringIdOf = (plans: Plans | null) => {
    const first = plans?.pro[0] ?? plans?.pro_banking[0];
    return first?.offer.presentedOfferingContext?.offeringIdentifier ?? null;
};

const reportImpression = () => {
    Effect.runFork(
        trackPaywallImpression().pipe(
            Effect.catchTags({
                PurchasesError: (error) => Effect.logWarning("[outlayr] paywall impression failed", error),
            })
        )
    );
    return undefined;
};

// By tier and period, not list position: a guest made at checkout reloads the plans,
// and a cancelled sheet keeps the pick.
function pickTier(
    pick: SoldTier | null,
    buyable: readonly SoldTier[],
    trigger: typeof PaywallTrigger.Type
): SoldTier | null {
    if (pick !== null && buyable.includes(pick)) {
        return pick;
    }
    const preferred = trigger === "banks" ? "pro_banking" : "pro";
    return buyable.includes(preferred) ? preferred : (buyable[0] ?? null);
}

function pickPeriod(pick: Period | null, choices: readonly Plan[], preferred: Period): Period | null {
    if (pick !== null && choices.some((choice) => choice.period === pick)) {
        return pick;
    }
    return (choices.find((choice) => choice.period === preferred) ?? choices[0])?.period ?? null;
}

export const DEVICE_STORE = Platform.OS === "ios" ? "APP_STORE" : "PLAY_STORE";

const subscriptionOf = (productId: string | null) => productId?.split(":")[0] ?? null;

// pro_banking: the purchase or restore included bank sync, so a bank can be linked next.
export type LeaveOutcome = "dismissed" | "pro" | "pro_banking";

export interface PaywallFlowOptions {
    /** Replaces closing the route, for a paywall shown as a step instead of a modal. */
    onLeave?: (outcome: LeaveOutcome) => void;
    trigger?: typeof PaywallTrigger.Type;
}

/** Plans, purchase, restore and the entitlement states the paywall renders. */
export function usePaywallFlow(options: PaywallFlowOptions = {}) {
    const router = useRouter();
    const navigation = useNavigation();
    const entitlement = useRevenueCat();
    const isPro = entitlement.kind === "pro";
    const isMirrored = isPro && entitlement.mirrored;
    const term = AsyncResult.getOrElse(
        useAtomValue(proTermAtom(entitlement.kind !== "unconfigured")),
        () => UNKNOWN_PRO_TERM
    );
    const { accountId, billingId } = useAuthSession();
    const { trigger: triggerParam } = useLocalSearchParams<{ trigger?: string }>();
    const trigger = options.trigger ?? paywallTriggerOf(triggerParam);
    const [busy, setBusy] = useState<"buy" | "confirm" | "restore" | null>(null);
    const [attempt, setAttempt] = useState(0);
    const loaded = useAtomValue(paywallPlansAtom({ accountId: billingId, attempt }));
    const plans: Plans | null = AsyncResult.isSuccess(loaded) ? loaded.value : null;
    const failed = AsyncResult.isFailure(loaded);
    const offer = paywallModeOf({
        banking: term.banking,
        held: term.plan,
        isPro,
        plans,
        sameStore: term.store === DEVICE_STORE,
    });
    // A bank feature opened the paywall, so that owner asked for the offer, not for a status page.
    const [offerOpen, setOfferOpen] = useState(trigger === "banks");
    const mode = entryModeOf(offer, isPro, offerOpen);
    const openOffer = () => {
        setOfferOpen(true);
    };
    const tiers = tiersOf(mode, plans);
    const buyable = buyableTiers(mode, plans);
    const [tierPick, setTierPick] = useState<SoldTier | null>(null);
    const tier = pickTier(tierPick, buyable, trigger);
    const choices = (tier === null || plans === null ? [] : plans[tier]).map((choice) =>
        mode === "buy" ? choice : { ...choice, trial: null }
    );
    const [periodPick, setPeriodPick] = useState<Period | null>(null);
    // A switch keeps the billing period the subscriber chose; a new buyer starts on yearly.
    const period = pickPeriod(periodPick, choices, mode === "upgrade" ? (term.plan?.period ?? "annual") : "annual");
    const plan = choices.find((choice) => choice.period === period) ?? null;
    const [failure, setFailure] = useState<TranslationKey | null>(null);
    const sale = useRef(purchaseProperties(null, trigger));
    const heldAtRestore = useRef(false);

    const retry = () => {
        setAttempt((count) => count + 1);
    };

    const selectTier = (next: SoldTier) => {
        if (buyable.includes(next)) {
            setTierPick(next);
        }
    };

    const select = (next: Period) => {
        setPeriodPick(next);
    };

    const leave = (outcome: LeaveOutcome = "dismissed") => {
        if (options.onLeave) {
            options.onLeave(outcome);
        } else if (navigation.isFocused()) {
            router.back();
        }
    };

    /** For a customer the store calls Pro whose account has not been told yet. */
    const confirmEntitlement = useAtomAction(
        confirmEntitlementCommand,
        {
            onSettled: () => setBusy(null),
            onSuccess: (mirrored) => {
                if (!mirrored) {
                    setFailure("pro.syncPendingBody");
                }
            },
        },
        SILENT
    );
    const buyPlan = useAtomAction(
        buyPlanCommand,
        {
            onFailure: () => {
                posthog?.capture("purchase_finished", { ...sale.current, outcome: "failed" });
                setFailure("pro.failedBody");
            },
            onSettled: () => setBusy(null),
            onSuccess: ({ mirrored, outcome }) => {
                posthog?.capture("purchase_finished", { ...sale.current, outcome });
                const next = purchaseNext(outcome, mirrored);
                if (next.failure !== null) {
                    setFailure(next.failure);
                }
                if (next.leave) {
                    leave(sale.current.tier === null || sale.current.tier === "pro" ? "pro" : "pro_banking");
                }
            },
        },
        SILENT
    );
    const restorePlan = useAtomAction(
        restorePlanCommand,
        {
            onFailure: () => setFailure("pro.restoreFailedBody"),
            onSettled: () => setBusy(null),
            onSuccess: ({ mirrored, restored }) => {
                const next = restoreNext(restored, mirrored, heldAtRestore.current);
                if (next.failure !== null) {
                    setFailure(next.failure);
                }
                if (next.leave) {
                    leave(term.banking ? "pro_banking" : "pro");
                }
            },
        },
        SILENT
    );

    const confirm = () => {
        setBusy("confirm");
        setFailure(null);
        confirmEntitlement(billingId);
    };

    // A build without a backend cannot deliver Pro, so it takes no money for it.
    const noCloud = !proSellable();

    const buy = () => {
        if (plan === null) {
            return;
        }
        setBusy("buy");
        setFailure(null);
        sale.current = purchaseProperties(plan, trigger);
        posthog?.capture("purchase_started", sale.current);
        const replaces = mode === "upgrade" ? subscriptionOf(term.productId) : null;
        buyPlan({
            accountId,
            billingId,
            offer: plan.offer,
            option: plan.trial?.option ?? null,
            replaces,
        });
    };

    const restore = () => {
        // Restoring a Pro the owner already has proves nothing about Banking, so they stay on the screen.
        heldAtRestore.current = isPro;
        setBusy("restore");
        setFailure(null);
        restorePlan({ accountId, billingId });
    };

    const saleState = saleStateOf({ failed, mode, noCloud, plans });
    const canBuy = mode !== "pro" && !noCloud;
    // A guest made at checkout reloads the plans, which must not count the same presentation twice.
    const impressionReported = useRef(false);
    useWhen(saleState === "ready", () => {
        if (!impressionReported.current) {
            impressionReported.current = true;
            reportImpression();
        }
        return undefined;
    });

    useOnUnmount(() => {
        if (saleState !== "pro") {
            posthog?.capture("paywall_dismissed", {
                mode,
                offering_id: offeringIdOf(plans),
                sale_state: saleState,
                trigger,
            });
        }
    });

    return {
        banking: term.banking,
        bankingStatus: term.bankingStatus,
        busy,
        buy,
        canBuy,
        choices,
        confirm,
        empty: saleState === "plans_failed" || saleState === "no_plans",
        failure,
        /** The plan the owner holds; `plan` is the one picked in the sale. */
        held: term.plan,
        isMirrored,
        leave,
        manageUrl: term.manageUrl,
        mode,
        noCloud,
        // paywallModeOf assumes an offer until plans load; the row waits for them,
        // and after a failed load it opens the sale's own retry.
        offer: (plans !== null || failed) && offer === "upgrade" ? offer : null,
        openOffer,
        ownsLeave: options.onLeave !== undefined,
        period,
        plan,
        plans,
        restore,
        retry,
        select,
        selectTier,
        periodStart: term.periodStart,
        since: term.since,
        status: term.status,
        store: term.store,
        tier,
        tiers,
        trigger,
    };
}

export type PaywallFlow = ReturnType<typeof usePaywallFlow>;
