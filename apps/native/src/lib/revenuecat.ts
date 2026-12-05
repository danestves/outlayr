import { PRO_ENTITLEMENT_ID } from "@outlayr/money/contract";
import { planOfProduct, productGrantsBanking } from "@outlayr/money/pro-catalog";
import type { Entitlement } from "@outlayr/money/pro-catalog";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Platform } from "react-native";
import Purchases, { INTRO_ELIGIBILITY_STATUS, LOG_LEVEL } from "react-native-purchases";
import type { CustomerInfo, IntroEligibility, PurchasesPackage, SubscriptionOption } from "react-native-purchases";

import { heldProducts, productIdOf } from "@/domain/held-products";
import { dateOf, proStatusOf } from "@/domain/pro-status";
import { ENV } from "@/env";
import { duringHandoff } from "@/lib/app-handoff";
import type { AccountProfile } from "@/lib/auth-session";

const API_KEY = Platform.select({
    android: ENV.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
    ios: ENV.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
});

const BANKING_ENTITLEMENT_ID = "banking" satisfies Entitlement;

export interface OfferingPackages {
    readonly metadata: unknown;
    readonly offeringId: string | null;
    readonly packages: PurchasesPackage[];
}

export interface TrialMetadata {
    readonly annualTrialDays: number | null;
    readonly playOfferTag: string | null;
}

const TrialMetadataJson = Schema.Struct({
    annual_trial_days: Schema.optional(Schema.Int.check(Schema.isGreaterThan(0))),
    play_offer_tag: Schema.optional(Schema.String),
});

const decodeTrialMetadata = Schema.decodeUnknownOption(TrialMetadataJson);
const NO_TRIAL: TrialMetadata = { annualTrialDays: null, playOfferTag: null };

// Unreadable metadata degrades to control: the store will not honor a trial the app guessed at.
export function trialMetadataOf({ metadata }: OfferingPackages): TrialMetadata {
    const decoded = decodeTrialMetadata(metadata);
    return Option.isSome(decoded)
        ? {
              annualTrialDays: decoded.value.annual_trial_days ?? null,
              playOfferTag: decoded.value.play_offer_tag ?? null,
          }
        : NO_TRIAL;
}

let configured = false;

type CustomerInfoListener = (customerInfo: CustomerInfo) => void;

export function hasProEntitlement(customerInfo: CustomerInfo | null): boolean {
    return customerInfo?.entitlements.active[PRO_ENTITLEMENT_ID] !== undefined;
}

function bankingAccess(customerInfo: CustomerInfo): boolean {
    const { active } = customerInfo.entitlements;
    const term = active[PRO_ENTITLEMENT_ID];
    return active[BANKING_ENTITLEMENT_ID] !== undefined || productGrantsBanking(term ? productIdOf(term) : null);
}

export interface PurchaseCheck {
    /** The account now holds what the package sells. */
    readonly confirmed: boolean;
    readonly pro: boolean;
}

// Pro alone cannot confirm an upgrade or the add-on: the account already held it before buying.
function checkPurchase(customerInfo: CustomerInfo, pack: PurchasesPackage): PurchaseCheck {
    const pro = hasProEntitlement(customerInfo);
    const needsBanking = productGrantsBanking(pack.product.identifier);
    return { confirmed: pro && (!needsBanking || bankingAccess(customerInfo)), pro };
}

export function configureRevenueCat(): boolean {
    if (configured) {
        return true;
    }
    if (!API_KEY) {
        return false;
    }
    Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.WARN : LOG_LEVEL.ERROR);
    Purchases.configure({ apiKey: API_KEY });
    configured = true;
    return true;
}

export function onCustomerInfoUpdated(listener: CustomerInfoListener): () => void {
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => {
        Purchases.removeCustomerInfoUpdateListener(listener);
    };
}

export class PurchasesError extends Schema.TaggedError<PurchasesError>()("PurchasesError", {
    cause: Schema.Defect(),
}) {
    // oxlint-disable-next-line class-methods-use-this -- one cause, no attribute: the message has nothing on the instance to read
    override get message(): string {
        return "RevenueCat could not complete the request";
    }
}

const sdkCall = <A>(run: () => Promise<A>) =>
    Effect.tryPromise({ catch: (cause) => new PurchasesError({ cause }), try: run });

export const refreshProEntitlement = Effect.fn("RevenueCat.refreshProEntitlement")(function* refreshProEntitlement() {
    return hasProEntitlement(yield* sdkCall(() => Purchases.getCustomerInfo()));
});

export const refreshPurchase = Effect.fn("RevenueCat.refreshPurchase")(function* refreshPurchase(
    pack: PurchasesPackage
) {
    return checkPurchase(yield* sdkCall(() => Purchases.getCustomerInfo()), pack);
});

export const reloadProEntitlement = Effect.fn("RevenueCat.reloadProEntitlement")(function* reloadProEntitlement() {
    yield* sdkCall(() => Purchases.invalidateCustomerInfoCache());
    return yield* refreshProEntitlement();
});

/** Null with no active subscription, which includes the one-time lifetime purchase. */
export const managementUrl = Effect.fn("RevenueCat.managementUrl")(function* managementUrl() {
    const customerInfo = yield* sdkCall(() => Purchases.getCustomerInfo());
    return customerInfo.managementURL;
});

export const proTerm = Effect.fn("RevenueCat.proTerm")(function* proTerm() {
    const customerInfo = yield* sdkCall(() => Purchases.getCustomerInfo());
    const term = customerInfo.entitlements.active[PRO_ENTITLEMENT_ID];
    const bank = customerInfo.entitlements.active[BANKING_ENTITLEMENT_ID];
    const paid = term !== undefined && term.periodType !== "TRIAL";
    const productId = term === undefined ? null : productIdOf(term);
    return {
        banking: bankingAccess(customerInfo),
        bankingStatus: proStatusOf(bank),
        held: heldProducts(customerInfo),
        manageUrl: customerInfo.managementURL,
        paidProductId: paid ? productId : null,
        productId,
        plan: planOfProduct(productId),
        periodStart: dateOf(term?.latestPurchaseDateMillis),
        since: dateOf(term?.originalPurchaseDateMillis),
        status: proStatusOf(term),
        store: term?.store ?? null,
    };
});

export const identifyUser = Effect.fn("RevenueCat.identifyUser")(function* identifyUser(userId: string) {
    const { customerInfo } = yield* sdkCall(() => Purchases.logIn(userId));
    return hasProEntitlement(customerInfo);
});

export const setCustomerProfile = Effect.fn("RevenueCat.setCustomerProfile")(function* setCustomerProfile({
    email,
    name,
}: AccountProfile) {
    yield* Effect.all(
        [sdkCall(() => Purchases.setEmail(email)), sdkCall(() => Purchases.setDisplayName(name.trim() || null))],
        { concurrency: "unbounded", discard: true }
    );
});

export const logOutUser = Effect.fn("RevenueCat.logOutUser")(function* logOutUser() {
    if (yield* sdkCall(() => Purchases.isAnonymous())) {
        return yield* refreshProEntitlement();
    }
    return hasProEntitlement(yield* sdkCall(() => Purchases.logOut()));
});

export const getPackages = Effect.fn("RevenueCat.getPackages")(function* getPackages(offering?: string) {
    const { all, current } = yield* sdkCall(() => Purchases.getOfferings());
    const found = offering === undefined ? current : all[offering];
    const packages: OfferingPackages = {
        metadata: found?.metadata ?? null,
        offeringId: found?.identifier ?? null,
        packages: found?.availablePackages ?? [],
    };
    return packages;
});

// A custom paywall's views reach RevenueCat (and its experiment results) only when reported;
// with no offering passed, the SDK names the cached current one, which is what getPackages shows.
export const trackPaywallImpression = Effect.fn("RevenueCat.trackPaywallImpression")(
    function* trackPaywallImpression() {
        yield* sdkCall(() => Purchases.trackCustomPaywallImpression());
    }
);

const INTRO_RULED_OUT = new Set([
    INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE,
    INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS,
]);

// A store that cannot answer rules nobody out; StoreKit's own sheet and Play's sheet name the real charge,
// so an unknown status leans to showing the trial rather than hiding one the store may grant.
export const trialIneligible = Effect.fn("RevenueCat.trialIneligible")(function* trialIneligible(
    productIds: readonly string[]
) {
    const answers = yield* sdkCall(() => Purchases.checkTrialOrIntroductoryPriceEligibility([...productIds])).pipe(
        Effect.orElseSucceed((): Record<string, IntroEligibility> => ({}))
    );
    return new Set(
        Object.entries(answers)
            .filter(([, eligibility]) => INTRO_RULED_OUT.has(eligibility.status))
            .map(([productId]) => productId)
    );
});

const basePlanOf = (pack: PurchasesPackage) =>
    pack.product.subscriptionOptions?.find((option) => option.isBasePlan) ?? null;

// Play keeps both subscriptions unless told which one replaces which; the App Store swaps within a group itself.
// Time proration, because CHARGE_PRORATED_PRICE fails when the new plan costs less per month (yearly in Canada).
// Play also offers a free phase by itself, so Android names its option: the trial on a buy, the base plan otherwise.
export const purchaseAndCheck = Effect.fn("RevenueCat.purchaseAndCheck")(function* purchaseAndCheck(
    pack: PurchasesPackage,
    replaces: string | null = null,
    trialOption: SubscriptionOption | null = null
) {
    const change =
        replaces === null || Platform.OS !== "android"
            ? null
            : {
                  oldProductIdentifier: replaces,
                  replacementMode: Purchases.STORE_REPLACEMENT_MODE.WITH_TIME_PRORATION,
              };
    const option = Platform.OS === "android" ? (trialOption ?? basePlanOf(pack)) : null;
    const purchase =
        option === null
            ? sdkCall(() => Purchases.purchasePackage(pack, null, change))
            : sdkCall(() => Purchases.purchaseSubscriptionOption(option, change));
    const { customerInfo } = yield* duringHandoff(purchase);
    return checkPurchase(customerInfo, pack);
});

export const restoreAndCheckPro = Effect.fn("RevenueCat.restoreAndCheckPro")(function* restoreAndCheckPro() {
    return hasProEntitlement(yield* sdkCall(() => Purchases.restorePurchases()));
});

export const syncAndCheckPro = Effect.fn("RevenueCat.syncAndCheckPro")(function* syncAndCheckPro() {
    const { customerInfo } = yield* sdkCall(() => Purchases.syncPurchasesForResult());
    return hasProEntitlement(customerInfo);
});

export const purchaseCancelled = Schema.Struct({ userCancelled: Schema.Literal(true) });
