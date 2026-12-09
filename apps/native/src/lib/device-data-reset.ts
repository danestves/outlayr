import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { crashReporter } from "@/lib/posthog";

import { createNativeDeviceDataStores, DEVICE_STORES, KEYCHAIN_STORES } from "./device-data-stores";
import type {
    DeviceDataStores,
    DeviceStore,
    DeviceStoreError,
    NativeDeviceDataStoreDependencies,
} from "./device-data-stores";
import { SecureStorage } from "./secure-storage";
import type { SecureStorageError } from "./secure-storage";

const RESET_MARKER_KEY = "outlayr.device-reset";

// Report once here, where every phase passes, so a store failure keeps its OS cause for the next diagnosis.
const reported =
    <R>(clear: () => Effect.Effect<void, DeviceStoreError, R>) =>
    () =>
        clear().pipe(
            Effect.tapError((error) =>
                Effect.sync(() => {
                    crashReporter?.captureException(error.cause, { device_store: error.store });
                })
            )
        );

const DeviceResetMarker = Schema.Struct({
    phase: Schema.Literals(["cloud", "device"]),
    v: Schema.Literal(1),
});

export type DeviceResetMarker = typeof DeviceResetMarker.Type;

export class DeviceResetMarkerError extends Schema.TaggedError<DeviceResetMarkerError>()("DeviceResetMarkerError", {}) {
    // oxlint-disable-next-line class-methods-use-this -- the fixed sentence is the copy the recovery screen shows
    override get message(): string {
        return "Malformed device reset marker";
    }
}

const decodeResetMarker = Schema.decodeUnknownOption(Schema.fromJsonString(DeviceResetMarker));
const encodeResetMarker = Schema.encodeSync(Schema.fromJsonString(DeviceResetMarker));

export const readDeviceResetMarker = Effect.fn("DeviceReset.readMarker")(function* readMarker() {
    const storage = yield* SecureStorage;
    const raw = yield* storage.get(RESET_MARKER_KEY);
    if (raw === null) {
        return null;
    }
    const parsed = decodeResetMarker(raw);
    if (Option.isNone(parsed)) {
        return yield* new DeviceResetMarkerError();
    }
    return parsed.value;
});

export const writeDeviceResetMarker = Effect.fn("DeviceReset.writeMarker")(function* writeMarker(
    marker: DeviceResetMarker
) {
    const storage = yield* SecureStorage;
    yield* storage.set(RESET_MARKER_KEY, encodeResetMarker(marker));
});

export const clearDeviceResetMarker = Effect.fn("DeviceReset.clearMarker")(function* clearMarker() {
    const storage = yield* SecureStorage;
    yield* storage.remove(RESET_MARKER_KEY);
});

export interface DeviceResetGateDependencies<E = never> extends NativeDeviceDataStoreDependencies<E> {
    completeCloudDeletion: Effect.Effect<void, E, SecureStorage>;
}

export interface DeviceResetGate<E = never> {
    begin: () => Effect.Effect<DeviceResetResult, DeviceResetMarkerError | SecureStorageError | E, SecureStorage>;
    recover: (options?: {
        freshInstall?: boolean;
    }) => Effect.Effect<DeviceResetResult, DeviceResetMarkerError | SecureStorageError | E, SecureStorage>;
    retry: (
        failures: readonly DeviceStore[]
    ) => Effect.Effect<DeviceResetResult, DeviceResetMarkerError | SecureStorageError | E, SecureStorage>;
}

export interface DeviceResetRecoveryDependencies<E = never, R = never> {
    clearMarker: () => Effect.Effect<void, E, R>;
    completeCloudDeletion: Effect.Effect<void, E, R>;
    readMarker: () => Effect.Effect<DeviceResetMarker | null, E, R>;
    stores: DeviceDataStores<R>;
    writeMarker: (marker: DeviceResetMarker) => Effect.Effect<void, E, R>;
}

export interface DeviceResetResult {
    failures: DeviceStoreError[];
}

export const resetAllDeviceData = Effect.fn("DeviceReset.resetAll")(function* resetAll<R>(
    stores: DeviceDataStores<R>,
    only: readonly DeviceStore[] = DEVICE_STORES
) {
    const failures: DeviceStoreError[] = [];
    for (const store of only) {
        yield* stores[store]().pipe(
            Effect.catchTags({
                DeviceStoreError: (error) =>
                    Effect.sync(() => {
                        failures.push(error);
                    }),
            })
        );
    }
    return { failures } satisfies DeviceResetResult;
});

export const recoverDeviceReset = Effect.fn("DeviceReset.recover")(function* recover<E, R>(
    deps: DeviceResetRecoveryDependencies<E, R>,
    blocking: readonly DeviceStore[] = DEVICE_STORES
) {
    const marker = yield* deps.readMarker();
    if (marker === null) {
        return { failures: [] } satisfies DeviceResetResult;
    }
    if (marker.phase === "cloud") {
        yield* deps.completeCloudDeletion;
        yield* deps.writeMarker({ phase: "device", v: 1 });
    }
    const { failures } = yield* resetAllDeviceData(deps.stores);
    const blocked = failures.filter(({ store }) => blocking.includes(store));
    if (blocked.length === 0) {
        yield* deps.clearMarker();
    }
    return { failures: blocked } satisfies DeviceResetResult;
});

export const beginDeviceReset = Effect.fn("DeviceReset.begin")(function* begin<E, R>(
    deps: DeviceResetRecoveryDependencies<E, R>
) {
    yield* deps.writeMarker({ phase: "cloud", v: 1 });
    return yield* recoverDeviceReset(deps);
});

export const retryDeviceReset = Effect.fn("DeviceReset.retry")(function* retry<E, R>(
    deps: Pick<DeviceResetRecoveryDependencies<E, R>, "clearMarker" | "stores">,
    failures: readonly DeviceStore[]
) {
    const result = yield* resetAllDeviceData(deps.stores, failures);
    if (result.failures.length === 0) {
        yield* deps.clearMarker();
    }
    return result;
});

export function createDeviceResetGate<E>({
    closeDatabase,
    completeCloudDeletion,
}: DeviceResetGateDependencies<E>): DeviceResetGate<E> {
    const native = createNativeDeviceDataStores({ closeDatabase });
    const deps: DeviceResetRecoveryDependencies<DeviceResetMarkerError | SecureStorageError | E, SecureStorage> = {
        clearMarker: clearDeviceResetMarker,
        completeCloudDeletion,
        readMarker: readDeviceResetMarker,
        stores: {
            alternateIcon: reported(native.alternateIcon),
            asyncStorage: reported(native.asyncStorage),
            cache: reported(native.cache),
            credentials: reported(native.credentials),
            notifications: reported(native.notifications),
            photos: reported(native.photos),
            spotlight: reported(native.spotlight),
            sqlite: reported(native.sqlite),
            widget: reported(native.widget),
        },
        writeMarker: writeDeviceResetMarker,
    };
    return {
        begin: () => beginDeviceReset(deps),
        recover: (options) => recoverDeviceReset(deps, options?.freshInstall ? KEYCHAIN_STORES : DEVICE_STORES),
        retry: (failures) => retryDeviceReset(deps, failures),
    };
}
