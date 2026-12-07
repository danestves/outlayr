import { api } from "@outlayr/backend/convex/_generated/api";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";

import { newId } from "@/domain/ids";
import { createCommand } from "@/state/atom-command";

import { cloudMutation, isCloudAccount } from "./convex";
import { pushRegistrationHeld } from "./push-gate";

const DEVICE_KEY = "outlayr.analytics-device";

// Offline, a Convex mutation waits for the network instead of failing.
const CLEAR_WAIT = Duration.seconds(5);

// One pass at a time: overlapping runs are independent, so two quick toggles would otherwise land out of order.
const writes = Semaphore.makeUnsafe(1);

// Per install, not the ledger's sync id: sign-out clears every profile's choice at once.
const installId = Effect.gen(function* installId() {
    const stored = yield* Effect.tryPromise(() => AsyncStorage.getItem(DEVICE_KEY));
    if (stored !== null) {
        return stored;
    }
    const minted = newId();
    yield* Effect.tryPromise(() => AsyncStorage.setItem(DEVICE_KEY, minted));
    return minted;
});

interface AnalyticsChoice {
    /** Each profile keeps its own switch, so one left on must not undo another turned off. */
    profileId: string;
    share: boolean;
}

const report = Effect.fn("AnalyticsChoice.report")(
    function* report(choice: AnalyticsChoice) {
        // Until the session is gone, the leaving account could still report over its own clear.
        if (pushRegistrationHeld() || !isCloudAccount()) {
            return;
        }
        yield* cloudMutation(api.analyticsChoices.set, { ...choice, deviceId: yield* installId });
    },
    writes.withPermits(1),
    Effect.catchCause((cause) => Effect.logWarning("[outlayr] analytics choice not reported", cause))
);

export const reportAnalyticsChoiceCommand = createCommand({
    execute: report,
    label: "analytics:report-choice",
});

/** Before sign-out, while the session can still clear the choice server side. */
export const forgetAnalyticsChoice = Effect.gen(function* forget() {
    yield* cloudMutation(api.analyticsChoices.clear, { deviceId: yield* installId });
}).pipe(
    writes.withPermits(1),
    Effect.timeout(CLEAR_WAIT),
    Effect.catchCause((cause) => Effect.logWarning("[outlayr] analytics choice not cleared", cause))
);
