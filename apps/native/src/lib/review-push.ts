import { api } from "@outlayr/backend/convex/_generated/api";
import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";

import { apnsDeviceId, apnsTarget } from "./apns-target";
import { cloudMutation, cloudQuery, isCloudAccount } from "./convex";
import { pushRegistrationHeld } from "./push-gate";
import { sharedStore } from "./shared-store";

const REVIEW_PUSH_KEY = "reviewPush";

const REVIEW_PUSH_DEVICE_KEY = "reviewPushDevice";

// The target is this install's APNs token, so the opt-out has to outlive every ledger on the phone.
const REVIEW_ALERTS_OFF_KEY = "reviewAlertsOff";

const clearTarget = (deviceId: string) => cloudMutation(api.reviewPush.clearTarget, { deviceId });

type Store = NonNullable<typeof sharedStore>;

// Opt-out and sign-out bump it, so a registration still waiting on APNs can't land after them.
let removals = 0;

export const reviewRemovals = (): number => removals;

export const reviewAlertsOn = (): boolean => sharedStore === null || sharedStore.get(REVIEW_ALERTS_OFF_KEY) === null;

export const setReviewAlerts = (on: boolean): void => {
    if (sharedStore === null) {
        return;
    }
    if (on) {
        sharedStore.remove(REVIEW_ALERTS_OFF_KEY);
        return;
    }
    removals += 1;
    sharedStore.set(REVIEW_ALERTS_OFF_KEY, "1");
};

const registeredElsewhere = (store: Store, address: string, deviceId: string) =>
    store.get(REVIEW_PUSH_KEY) !== address || store.get(REVIEW_PUSH_DEVICE_KEY) !== deviceId;

const clearRegistered = Effect.fn("ReviewPush.clearRegistered")(function* clearRegistered(store: Store) {
    const deviceId = store.get(REVIEW_PUSH_DEVICE_KEY);
    if (deviceId !== null) {
        yield* clearTarget(deviceId);
    }
    store.remove(REVIEW_PUSH_KEY);
    store.remove(REVIEW_PUSH_DEVICE_KEY);
});

// Once per session: the last account's sign-out clear may never have reached the server, leaving its row here.
let claimed = false;

// One pass at a time: an older pass's undo clear would otherwise land after a newer pass's set for this install.
const syncs = Semaphore.makeUnsafe(1);

/**
 * Registers this phone for "entries to review" after a bank sync: signed in, alerts on, notifications granted and a
 * bank still linked. Any other state clears a target it once set.
 */
export const syncReviewPush = Effect.fn("ReviewPush.sync")(
    function* syncReviewPush() {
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
            yield* cloudMutation(api.reviewPush.claimDevice, { deviceId });
            // A claim made by the account now signing out must not stand in for the next account's.
            if (removals !== started) {
                return;
            }
            // No address means no live registration: an own row left by a failed sign-out or undo clear may remain.
            if (store.get(REVIEW_PUSH_KEY) === null) {
                yield* clearTarget(deviceId);
                if (removals !== started) {
                    return;
                }
            }
            claimed = true;
        }
        if (!reviewAlertsOn()) {
            yield* clearRegistered(store);
            return;
        }
        // On demand: importing expo-notifications starts its token side effects in every suite that reaches this file.
        const notifications = yield* Effect.tryPromise(() => import("expo-notifications"));
        if (!(yield* Effect.tryPromise(() => notifications.getPermissionsAsync())).granted) {
            yield* clearRegistered(store);
            return;
        }
        // A failed or signed-out read can't tell a linked bank from none, and clearing here would unregister
        // on every outage.
        const overview = yield* cloudQuery(api.banking.overviewV2, {}).pipe(Effect.orElseSucceed(() => null));
        if (overview === null) {
            return;
        }
        if (overview.accounts.length === 0) {
            yield* clearRegistered(store);
            return;
        }
        const { environment, token } = yield* apnsTarget(() => notifications.getDevicePushTokenAsync());
        const address = `${environment}:${token}`;
        if (!registeredElsewhere(store, address, deviceId) || removals !== started) {
            return;
        }
        if (yield* cloudMutation(api.reviewPush.setTarget, { deviceId, environment, token })) {
            // One client's mutations run in order, so this clear lands after the set it undoes.
            if (removals !== started) {
                // The device key stays until the clear lands, so the next opt-out pass retries it.
                store.remove(REVIEW_PUSH_KEY);
                store.set(REVIEW_PUSH_DEVICE_KEY, deviceId);
                yield* clearTarget(deviceId);
                store.remove(REVIEW_PUSH_DEVICE_KEY);
                return;
            }
            store.set(REVIEW_PUSH_KEY, address);
            store.set(REVIEW_PUSH_DEVICE_KEY, deviceId);
        }
    },
    Effect.catchCause((cause) => Effect.logWarning("[outlayr] review push not synced", cause)),
    syncs.withPermits(1)
);

/** Before sign-out, while the session can still clear the target server side. */
export const forgetReviewPush = Effect.fn("ReviewPush.forget")(
    function* forgetReviewPush() {
        removals += 1;
        claimed = false;
        const store = sharedStore;
        if (store === null) {
            return;
        }
        const cached = store.get(REVIEW_PUSH_DEVICE_KEY);
        // The keys go first so a later account on this phone registers again instead of inheriting the old target.
        store.remove(REVIEW_PUSH_KEY);
        store.remove(REVIEW_PUSH_DEVICE_KEY);
        const installId = apnsDeviceId();
        for (const deviceId of new Set([cached, installId])) {
            if (deviceId) {
                yield* clearTarget(deviceId);
            }
        }
    },
    Effect.catchCause((cause) => Effect.logWarning("[outlayr] review push target not cleared", cause))
);
