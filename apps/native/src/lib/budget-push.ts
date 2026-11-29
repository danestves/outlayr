import { api } from "@outlayr/backend/convex/_generated/api";
import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";

import { Meta } from "@/data/app-meta-core";
import type { Database } from "@/db/client";
import { runtimeLanguage } from "@/i18n/runtime";

import { apnsDeviceId, apnsTarget } from "./apns-target";
import type { ApnsEnvironment } from "./apns-target";
import { cloudMutation, isCloudAccount } from "./convex";
import { pushRegistrationHeld } from "./push-gate";
import { sharedStore } from "./shared-store";

const BUDGET_PUSH_KEY = "budgetPush";

const BUDGET_PUSH_DEVICE_KEY = "budgetPushDevice";

// Alerts default on, so the key records the opt-out: the target is this install's, and outlives every ledger.
const BUDGET_ALERTS_OFF_KEY = "budgetAlertsOff";

const clearTarget = (deviceId: string) => cloudMutation(api.budgetAlerts.clearTarget, { deviceId });

interface BudgetTarget {
    deviceId: string;
    environment: ApnsEnvironment;
    hideAmounts: boolean;
    language: string;
    token: string;
}

const setTarget = (target: BudgetTarget) => cloudMutation(api.budgetAlerts.setTarget, target);

type Store = NonNullable<typeof sharedStore>;

// Opt-out and sign-out bump it, so a registration still waiting on APNs can't land after them.
let removals = 0;

export const budgetRemovals = (): number => removals;

export const budgetAlertsOn = (): boolean => sharedStore === null || sharedStore.get(BUDGET_ALERTS_OFF_KEY) === null;

export const setBudgetAlerts = (on: boolean): void => {
    if (sharedStore === null) {
        return;
    }
    if (on) {
        sharedStore.remove(BUDGET_ALERTS_OFF_KEY);
        return;
    }
    removals += 1;
    sharedStore.set(BUDGET_ALERTS_OFF_KEY, "1");
};

const registeredElsewhere = (store: Store, address: string, deviceId: string) =>
    store.get(BUDGET_PUSH_KEY) !== address || store.get(BUDGET_PUSH_DEVICE_KEY) !== deviceId;

const clearRegistered = Effect.fn("BudgetPush.clearRegistered")(function* clearRegistered(store: Store) {
    const deviceId = store.get(BUDGET_PUSH_DEVICE_KEY);
    if (deviceId !== null) {
        yield* clearTarget(deviceId);
    }
    store.remove(BUDGET_PUSH_KEY);
    store.remove(BUDGET_PUSH_DEVICE_KEY);
});

// Once per session: the last account's sign-out clear may never have reached the server, leaving its row here.
let claimed = false;

// One pass at a time: an older pass's undo clear would otherwise land after a newer pass's set for this install.
const syncs = Semaphore.makeUnsafe(1);

/**
 * Registers this phone for budget alerts: signed in, alerts on and notifications granted. The server builds the copy,
 * so the language and the amount preference travel with the target. Any other state clears a target it once set.
 */
export const syncBudgetPush = Effect.fn("BudgetPush.sync")(
    function* syncBudgetPush(db: Database) {
        const started = removals;
        const deviceId = apnsDeviceId();
        if (sharedStore === null || deviceId === undefined || pushRegistrationHeld()) {
            return;
        }
        const store = sharedStore;
        if (!isCloudAccount()) {
            claimed = false;
            yield* clearRegistered(store);
            return;
        }
        if (!claimed) {
            yield* cloudMutation(api.budgetAlerts.claimDevice, { deviceId });
            // A claim made by the account now signing out must not stand in for the next account's.
            if (removals !== started) {
                return;
            }
            // Nothing cached means this account's own row may outlive a sign-out made offline; the claim leaves it.
            if (store.get(BUDGET_PUSH_DEVICE_KEY) === null) {
                yield* clearTarget(deviceId);
                if (removals !== started) {
                    return;
                }
            }
            claimed = true;
        }
        if (!budgetAlertsOn()) {
            yield* clearRegistered(store);
            return;
        }
        // On demand: importing expo-notifications starts its token side effects in every suite that reaches this file.
        const notifications = yield* Effect.tryPromise(() => import("expo-notifications"));
        // Never prompts here: the background sync can't stand in front of the user, so it only clears.
        if (!(yield* Effect.tryPromise(() => notifications.getPermissionsAsync())).granted) {
            yield* clearRegistered(store);
            return;
        }
        const language = runtimeLanguage();
        const hideAmounts = yield* Meta.get(db, "hideAmounts");
        const { environment, token } = yield* apnsTarget(() => notifications.getDevicePushTokenAsync());
        // Copy is rendered server side, so a change of either has to reach the target again.
        const address = `${environment}:${token}:${language}:${hideAmounts ? "1" : "0"}`;
        if (!registeredElsewhere(store, address, deviceId) || removals !== started) {
            return;
        }
        if (yield* setTarget({ deviceId, environment, hideAmounts, language, token })) {
            // One client's mutations run in order, so this clear lands after the set it undoes.
            if (removals !== started) {
                // The device key stays until the clear lands, so the next opt-out pass retries it.
                store.remove(BUDGET_PUSH_KEY);
                store.set(BUDGET_PUSH_DEVICE_KEY, deviceId);
                yield* clearTarget(deviceId);
                store.remove(BUDGET_PUSH_DEVICE_KEY);
                return;
            }
            store.set(BUDGET_PUSH_KEY, address);
            store.set(BUDGET_PUSH_DEVICE_KEY, deviceId);
        }
    },
    Effect.catchCause((cause) => Effect.logWarning("[outlayr] budget push not synced", cause)),
    syncs.withPermits(1)
);

/** Before sign-out, while the session can still clear the target server side. */
export const forgetBudgetPush = Effect.fn("BudgetPush.forget")(
    function* forgetBudgetPush() {
        removals += 1;
        claimed = false;
        const store = sharedStore;
        if (store === null) {
            return;
        }
        const cached = store.get(BUDGET_PUSH_DEVICE_KEY);
        // The keys go first so a later account on this phone registers again instead of inheriting the old target.
        store.remove(BUDGET_PUSH_KEY);
        store.remove(BUDGET_PUSH_DEVICE_KEY);
        const installId = apnsDeviceId();
        for (const deviceId of new Set([cached, installId])) {
            if (deviceId) {
                yield* clearTarget(deviceId);
            }
        }
    },
    Effect.catchCause((cause) => Effect.logWarning("[outlayr] budget push target not cleared", cause))
);
