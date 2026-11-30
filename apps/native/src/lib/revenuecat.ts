import { PRO_ENTITLEMENT_ID } from "@outlayr/money/contract";
import { planOfProduct, productGrantsBanking } from "@outlayr/money/pro-catalog";
import type { Entitlement } from "@outlayr/money/pro-catalog";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Platform } from "react-native";
import Purchases, { LOG_LEVEL } from "react-native-purchases";
import type { CustomerInfo, PurchasesPackage } from "react-native-purchases";

import { heldProducts, productIdOf } from "@/domain/held-products";
import { proStatusOf } from "@/domain/pro-status";
import { ENV } from "@/env";
import { duringHandoff } from "@/lib/app-handoff";
import type { AccountProfile } from "@/lib/auth-session";

const API_KEY = Platform.select({
    android: ENV.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
    ios: ENV.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
});

const BANKING_ENTITLEMENT_ID = "banking" satisfies Entitlement;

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
    const paid = term !== undefined && term.periodType !== "TRIAL";
    const productId = term === undefined ? null : productIdOf(term);
    return {
        banking: bankingAccess(customerInfo),
        held: heldProducts(customerInfo),
        manageUrl: customerInfo.managementURL,
        paidProductId: paid ? productId : null,
        productId,
        plan: planOfProduct(productId),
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
    return (offering === undefined ? current : all[offering])?.availablePackages ?? [];
});

const STOREFRONT_TIMEOUT_MS = 3000;

// Play can keep retrying a disconnected billing client, so an unknown storefront hides bank plans instead of waiting.
export const storefrontCountry = Effect.tryPromise(() => Purchases.getStorefront()).pipe(
    Effect.timeout(STOREFRONT_TIMEOUT_MS),
    Effect.map((storefront) => storefront?.countryCode ?? null),
    Effect.orElseSucceed(() => null)
);

// Play keeps both subscriptions unless told which one the new one replaces; the App Store swaps within a group itself.
// Time proration, because CHARGE_PRORATED_PRICE fails when the new plan costs less per month (yearly in Canada).
export const purchaseAndCheck = Effect.fn("RevenueCat.purchaseAndCheck")(function* purchaseAndCheck(
    pack: PurchasesPackage,
    replaces: string | null = null
) {
    const change =
        replaces === null || Platform.OS !== "android"
            ? null
            : {
                  oldProductIdentifier: replaces,
                  replacementMode: Purchases.STORE_REPLACEMENT_MODE.WITH_TIME_PRORATION,
              };
    const { customerInfo } = yield* duringHandoff(sdkCall(() => Purchases.purchasePackage(pack, null, change)));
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
