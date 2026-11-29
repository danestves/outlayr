import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import { getIosPushNotificationServiceEnvironmentAsync } from "expo-application";
import { Platform } from "react-native";

import { captureDeviceLabel } from "./capture-lookup";

export type ApnsEnvironment = "development" | "production";

// APNs registration never settles on a phone that can't reach Apple.
const TOKEN_WAIT = Duration.seconds(10);

/** This install's token and host, shared by every server-pushed alert so both kinds agree on the address. */
export const apnsTarget = Effect.fn("Apns.target")(function* apnsTarget(getToken: () => Promise<{ data: string }>) {
    const { data: token } = yield* Effect.tryPromise(() => getToken()).pipe(Effect.timeout(TOKEN_WAIT));
    const environment =
        (yield* Effect.tryPromise(() => getIosPushNotificationServiceEnvironmentAsync())) ??
        (__DEV__ ? "development" : "production");
    return { environment, token };
});

/** Per install, not the ledger's sync id: a profile switch must not leave a second target behind. */
export const apnsDeviceId = (): string | undefined => (Platform.OS === "ios" ? captureDeviceLabel() : undefined);
