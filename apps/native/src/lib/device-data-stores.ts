import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { setAlternateAppIcon, supportsAlternateIcons } from "expo-alternate-app-icons";
import Constants from "expo-constants";
import Spotlight from "expo-core-spotlight";
import { Directory, File, Paths } from "expo-file-system";
import {
    cancelAllScheduledNotificationsAsync,
    dismissAllNotificationsAsync,
    setBadgeCountAsync,
} from "expo-notifications";
import { deleteDatabaseAsync } from "expo-sqlite";
import { Platform } from "react-native";

import { profileReadyMarker } from "@/data/profile-ledger-files";
import { closeProfileRegistry } from "@/data/profile-registry";
import { PERSONAL_DATABASE } from "@/domain/profiles";

import { resetActiveProfile } from "./active-profile";
import { SQLITE_DIRECTORY } from "./install-sentinel";
import { resetJoinedProfiles } from "./joined-profiles";
import { cancelLogoBackfill } from "./logo-backfill";
import { clearStoredPhotos } from "./photo-storage";
import { PROVIDER_BINDING_KEY } from "./provider-revocation";
import { QUEUE_DIRECTORY, QUEUE_LOCK_FILE, QUEUE_SEQUENCE_FILE } from "./queue-directory";
import { queueLock } from "./queue-lock";
import { SecureStorage } from "./secure-storage";
import { sharedStore } from "./shared-store";
import { INTENT_SNAPSHOT_KEY, PENDING_WRITES_KEY, PUSHED_PURCHASES_KEY, WALLET_PUSH_KEY } from "./widget-bridge";

// Sidecars too: expo-sqlite removes the main file first, so a killed sweep can leave a ledger's WAL behind it.
const PROFILE_LEDGER_FILE = /^(outlayr-[0-9a-f-]{36}\.db)(?:-wal|-shm|-journal|\.ready)?$/;
const DELETION_SECRET_KEY = "outlayr.account-deletion-resume";
const LEGACY_WATCH_NOTES_KEY = "watchNotes";
const BETTER_AUTH_PREFIX = "outlayr";
const BETTER_AUTH_CHUNK_MARKER = "\u0001ba-chunks:";
const BETTER_AUTH_KEYS = [
    `${BETTER_AUTH_PREFIX}_cookie`,
    `${BETTER_AUTH_PREFIX}_session_data`,
    `${BETTER_AUTH_PREFIX}_last_login_method`,
    PROVIDER_BINDING_KEY,
    DELETION_SECRET_KEY,
] as const;
// SAFETY: `extra` is typed as an open record by expo-constants; `appGroup`
// is a string in app.config.ts, and absence is handled by the union.
const APP_GROUP = Constants.expoConfig?.extra?.appGroup as string | undefined;

export const DEVICE_STORES = [
    "notifications",
    "widget",
    "spotlight",
    "sqlite",
    "photos",
    "cache",
    "asyncStorage",
    "credentials",
    "alternateIcon",
] as const;

export type DeviceStore = (typeof DEVICE_STORES)[number];

// Only Keychain items survive an uninstall, so on a fresh install only they can keep a stale marker from clearing.
export const KEYCHAIN_STORES = ["credentials"] as const satisfies readonly DeviceStore[];

export class DeviceStoreError extends Schema.TaggedError<DeviceStoreError>()("DeviceStoreError", {
    cause: Schema.Defect(),
    store: Schema.Literals(DEVICE_STORES),
}) {
    override get message(): string {
        return `Device store ${this.store} could not be cleared`;
    }
}

/**
 * One clear per store, named. `DEVICE_STORES` above is the erase order and this the
 * contract; a store added to one without the other stops compiling.
 */
export interface DeviceDataStores<R = never> {
    alternateIcon: () => Effect.Effect<void, DeviceStoreError, R>;
    asyncStorage: () => Effect.Effect<void, DeviceStoreError, R>;
    cache: () => Effect.Effect<void, DeviceStoreError, R>;
    credentials: () => Effect.Effect<void, DeviceStoreError, R>;
    notifications: () => Effect.Effect<void, DeviceStoreError, R>;
    photos: () => Effect.Effect<void, DeviceStoreError, R>;
    spotlight: () => Effect.Effect<void, DeviceStoreError, R>;
    sqlite: () => Effect.Effect<void, DeviceStoreError, R>;
    widget: () => Effect.Effect<void, DeviceStoreError, R>;
}

export interface NativeDeviceDataStoreDependencies<E = never> {
    closeDatabase: Effect.Effect<void, E>;
}

const failedStore = (store: DeviceStore) => (cause: unknown) => new DeviceStoreError({ cause, store });

const clearSync = <A>(store: DeviceStore, run: () => A) => Effect.try({ catch: failedStore(store), try: run });

const clearAsync = <A>(store: DeviceStore, run: () => Promise<A>) =>
    Effect.tryPromise({ catch: failedStore(store), try: run });

// The lock and the counter outlive an erase: deleting the lock lets a second writer lock a new inode, and resetting
// the counter makes a new capture compare as older than a surviving cutoff.
function clearQueueDirectory(directory: Directory): void {
    if (!directory.exists) {
        return;
    }
    if (queueLock) {
        queueLock.eraseQueue();
        return;
    }
    for (const entry of directory.list()) {
        if (entry instanceof File && (entry.name === QUEUE_LOCK_FILE || entry.name === QUEUE_SEQUENCE_FILE)) {
            continue;
        }
        entry.delete();
    }
}

const chunkKeys = (stored: readonly (readonly [string, string | null])[]) =>
    stored.flatMap(([key, value]) => {
        if (!value?.startsWith(BETTER_AUTH_CHUNK_MARKER)) {
            return [key];
        }
        const count = Number(value.slice(BETTER_AUTH_CHUNK_MARKER.length));
        if (!Number.isSafeInteger(count) || count < 0) {
            throw new Error("Malformed Better Auth credential chunk marker");
        }
        return [key, ...Array.from({ length: count }, (_, index) => `${key}.${index}`)];
    });

const clearBetterAuthCredentials = Effect.fn("DeviceStores.clearCredentials")(function* clearCredentials() {
    const storage = yield* SecureStorage;
    const stored = yield* Effect.all(
        BETTER_AUTH_KEYS.map((key) => storage.get(key).pipe(Effect.map((value) => [key, value] as const))),
        { concurrency: "unbounded" }
    );
    const keys = yield* Effect.try(() => chunkKeys(stored));
    const removals = yield* Effect.all(
        keys.map((key) => Effect.result(storage.remove(key))),
        { concurrency: "unbounded" }
    );
    const failed = removals.find(Result.isFailure);
    if (failed) {
        return yield* failed.failure;
    }
});

function clearWidgetStorage(): void {
    if (Platform.OS === "android") {
        queueLock?.eraseQueue();
        return;
    }
    if (Platform.OS !== "ios" || !APP_GROUP) {
        return;
    }
    sharedStore?.remove(INTENT_SNAPSHOT_KEY);
    sharedStore?.remove(PENDING_WRITES_KEY);
    sharedStore?.remove(PUSHED_PURCHASES_KEY);
    sharedStore?.remove(WALLET_PUSH_KEY);
    sharedStore?.remove(LEGACY_WATCH_NOTES_KEY);
    const container = Paths.appleSharedContainers[APP_GROUP];
    if (!container) {
        throw new Error("App Group container is unavailable");
    }
    clearQueueDirectory(new Directory(container, QUEUE_DIRECTORY));
}

const clearSpotlight = Effect.fn("DeviceStores.clearSpotlight")(function* clearSpotlight() {
    if (Platform.OS !== "ios") {
        return;
    }
    if (yield* clearAsync("spotlight", () => Spotlight.isAvailable())) {
        yield* clearAsync("spotlight", () => Spotlight.removeAllItems());
    }
});

const clearSqliteFiles = Effect.fn("DeviceStores.clearSqliteFiles")(function* clearSqliteFiles() {
    const sqliteDirectory = new Directory(Paths.document, SQLITE_DIRECTORY);
    const names = yield* Effect.try({
        catch: failedStore("sqlite"),
        try: () =>
            sqliteDirectory.exists
                ? sqliteDirectory.list().flatMap((entry) => PROFILE_LEDGER_FILE.exec(entry.name)?.[1] ?? [])
                : [],
    });
    yield* clearSync("sqlite", resetActiveProfile);
    yield* clearSync("sqlite", resetJoinedProfiles);
    for (const name of new Set([PERSONAL_DATABASE, ...names])) {
        // A reinstall keeps the Keychain marker but not the files, and deleting a missing database throws "not found".
        if (yield* clearSync("sqlite", () => new File(sqliteDirectory, name).exists)) {
            yield* clearAsync("sqlite", () => deleteDatabaseAsync(name));
        }
        yield* clearSync("sqlite", () => {
            for (const file of [
                new File(sqliteDirectory, `${name}-wal`),
                new File(sqliteDirectory, `${name}-shm`),
                new File(sqliteDirectory, `${name}-journal`),
                profileReadyMarker(name),
            ]) {
                if (file.exists) {
                    file.delete();
                }
            }
        });
    }
});

// The Caches container and system-owned entries inside it can refuse deletion, and cache holds no ledger data.
function clearCache(): void {
    let entries: (Directory | File)[];
    try {
        entries = Paths.cache.exists ? Paths.cache.list() : [];
    } catch {
        return;
    }
    for (const entry of entries) {
        try {
            entry.delete();
        } catch {
            // One entry refusing does not block the rest.
        }
    }
}

const clearNotifications = Effect.fn("DeviceStores.clearNotifications")(function* clearNotifications() {
    yield* clearAsync("notifications", () => cancelAllScheduledNotificationsAsync());
    yield* clearAsync("notifications", () => dismissAllNotificationsAsync());
    // `false` means badges are off (iOS) or the launcher has none (Android), so no badge shows. Failing on it would
    // keep the reset marker, and rerun the reset, on every launch of a reinstall, which starts with badges off.
    yield* clearAsync("notifications", () => setBadgeCountAsync(0));
});

export function createNativeDeviceDataStores<E>({
    closeDatabase,
}: NativeDeviceDataStoreDependencies<E>): DeviceDataStores<SecureStorage> {
    return {
        alternateIcon: () =>
            supportsAlternateIcons ? clearAsync("alternateIcon", () => setAlternateAppIcon(null)) : Effect.void,
        asyncStorage: () => clearAsync("asyncStorage", () => AsyncStorage.clear()),
        cache: () => Effect.sync(clearCache),
        credentials: () =>
            clearBetterAuthCredentials().pipe(
                Effect.mapError((cause) => new DeviceStoreError({ cause, store: "credentials" }))
            ),
        notifications: clearNotifications,
        photos: () => clearSync("photos", clearStoredPhotos),
        spotlight: clearSpotlight,
        // The logo pass is stopped first: still awaiting the model or an image,
        // it would otherwise write into a photo directory this erase empties.
        sqlite: () =>
            cancelLogoBackfill().pipe(
                Effect.andThen(closeDatabase.pipe(Effect.mapError(failedStore("sqlite")))),
                Effect.andThen(closeProfileRegistry().pipe(Effect.mapError(failedStore("sqlite")))),
                Effect.andThen(clearSqliteFiles())
            ),
        widget: () => clearSync("widget", clearWidgetStorage),
    };
}
