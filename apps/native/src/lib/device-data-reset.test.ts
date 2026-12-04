import { describe, expect, it, vi, test } from "vite-plus/test";

vi.mock("./shared-store", () => ({ sharedStore: { remove: vi.fn() } }));
vi.mock("@react-native-async-storage/async-storage", () => ({ clear: vi.fn() }));
vi.mock<Partial<typeof import("expo-alternate-app-icons")>>(import("expo-alternate-app-icons"), () => ({
    setAlternateAppIcon: vi.fn<typeof import("expo-alternate-app-icons").setAlternateAppIcon>(),
    supportsAlternateIcons: true,
}));
vi.mock("expo-core-spotlight", () => ({
    __esModule: true,
    default: { isAvailable: vi.fn(), removeAllItems: vi.fn() },
}));
vi.mock<Partial<typeof import("expo-notifications")>>(import("expo-notifications"), () => ({
    cancelAllScheduledNotificationsAsync:
        vi.fn<typeof import("expo-notifications").cancelAllScheduledNotificationsAsync>(),
    dismissAllNotificationsAsync: vi.fn<typeof import("expo-notifications").dismissAllNotificationsAsync>(),
    setBadgeCountAsync: vi.fn<typeof import("expo-notifications").setBadgeCountAsync>(),
}));
vi.mock<typeof import("expo-secure-store")>(import("expo-secure-store"), async (importOriginal) => ({
    ...(await importOriginal()),
    deleteItemAsync: vi.fn<typeof import("expo-secure-store").deleteItemAsync>(),
    getItem: vi.fn<typeof import("expo-secure-store").getItem>(),
    getItemAsync: vi.fn<typeof import("expo-secure-store").getItemAsync>(),
    setItemAsync: vi.fn<typeof import("expo-secure-store").setItemAsync>(),
}));
vi.mock("expo-sqlite", () => ({ deleteDatabaseAsync: vi.fn() }));
const mockFiles = vi.hoisted(() => ({
    cache: new Set<string>(),
    cacheRootDeleted: false,
    present: new Set<string>(),
    refusingCacheEntries: new Set<string>(),
}));
vi.mock<typeof import("expo-file-system")>(import("expo-file-system"), async (importOriginal) => {
    class Entry {
        readonly name: string;
        constructor(_parent: unknown, name = "") {
            this.name = name;
        }
        get exists() {
            return mockFiles.present.has(this.name);
        }
        delete() {
            mockFiles.present.delete(this.name);
        }
    }
    class CacheEntry extends Entry {
        override get exists() {
            return mockFiles.cache.has(this.name);
        }
        override delete() {
            if (mockFiles.refusingCacheEntries.has(this.name)) {
                throw new Error("system-owned cache entry");
            }
            mockFiles.cache.delete(this.name);
        }
    }
    class CacheDirectory extends Entry {
        override get exists() {
            return true;
        }
        override delete() {
            mockFiles.cacheRootDeleted = true;
        }
        list() {
            return [...mockFiles.cache].map((name) => new CacheEntry(this, name));
        }
    }
    class SqliteDirectory extends Entry {
        override get exists() {
            return true;
        }
        list() {
            return [...mockFiles.present].map((name) => new Entry(this, name));
        }
    }
    return {
        ...(await importOriginal()),
        Directory: SqliteDirectory,
        File: Entry,
        Paths: { cache: new CacheDirectory(undefined, "cache"), document: {} },
    } as typeof import("expo-file-system");
});
vi.mock<Partial<typeof import("./photo-storage")>>(import("./photo-storage"), () => ({ clearStoredPhotos: vi.fn() }));
vi.mock<Partial<typeof import("./widget-bridge")>>(import("./widget-bridge"), () => ({
    INTENT_SNAPSHOT_KEY: "intentSnapshot",
    PENDING_WRITES_KEY: "pendingWrites",
    PUSHED_PURCHASES_KEY: "pushedPurchases",
    WALLET_PUSH_KEY: "walletPush",
}));

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import {
    cancelAllScheduledNotificationsAsync,
    dismissAllNotificationsAsync,
    setBadgeCountAsync,
} from "expo-notifications";
import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";
import { deleteDatabaseAsync } from "expo-sqlite";

import {
    beginDeviceReset,
    clearDeviceResetMarker,
    readDeviceResetMarker,
    recoverDeviceReset,
    resetAllDeviceData,
    retryDeviceReset,
    writeDeviceResetMarker,
} from "./device-data-reset";
import { createNativeDeviceDataStores, DEVICE_STORES, DeviceStoreError, KEYCHAIN_STORES } from "./device-data-stores";
import type { DeviceDataStores, DeviceStore } from "./device-data-stores";
import { isFreshInstall } from "./install-sentinel";
import { layer } from "./secure-storage";

class CloudUnavailable extends Schema.TaggedError<CloudUnavailable>()("CloudUnavailable", {
    message: Schema.String,
}) {}

function storesWith(calls: string[], failing: readonly string[] = []): DeviceDataStores {
    const recorded = (store: DeviceStore) => () =>
        Effect.suspend(() => {
            calls.push(store);
            return failing.includes(store)
                ? Effect.fail(new DeviceStoreError({ cause: new Error(`${store} unavailable`), store }))
                : Effect.void;
        });
    // Written out rather than built from `DEVICE_STORES`, so a store added to the
    // contract fails here instead of silently going untested.
    return {
        alternateIcon: recorded("alternateIcon"),
        asyncStorage: recorded("asyncStorage"),
        cache: recorded("cache"),
        credentials: recorded("credentials"),
        notifications: recorded("notifications"),
        photos: recorded("photos"),
        spotlight: recorded("spotlight"),
        sqlite: recorded("sqlite"),
        widget: recorded("widget"),
    };
}

type Marker = { phase: "cloud" | "device"; v: 1 } | null;

function markerWith(calls: string[], initial: Marker) {
    const state = { marker: initial };
    return {
        clearMarker: () =>
            Effect.sync(() => {
                calls.push("clear-marker");
                state.marker = null;
            }),
        readMarker: () => Effect.sync(() => state.marker),
        state,
        writeMarker: (next: NonNullable<Marker>) =>
            Effect.sync(() => {
                calls.push(`marker-${next.phase}`);
                state.marker = next;
            }),
    };
}

describe("resetAllDeviceData", () => {
    it("partial-device-cleanup-discloses-failures-and-retries", async () => {
        const calls: string[] = [];
        const first = await Effect.runPromise(resetAllDeviceData(storesWith(calls, ["credentials"])));

        expect(first.failures.map(({ store: failed }) => failed)).toStrictEqual(["credentials"]);
        expect(first.failures[0]?.cause).toMatchObject({ message: "credentials unavailable" });
        expect(calls).toStrictEqual(DEVICE_STORES);

        const second = await Effect.runPromise(
            retryDeviceReset(
                {
                    clearMarker: () =>
                        Effect.sync(() => {
                            calls.push("clear-marker");
                        }),
                    stores: storesWith(calls),
                },
                first.failures.map(({ store: failed }) => failed)
            )
        );
        expect(second.failures).toStrictEqual([]);
        expect(calls).toStrictEqual([...DEVICE_STORES, "credentials", "clear-marker"]);
    });
});

test("reset-marker-resumes-after-crash and clears the marker last", async () => {
    const calls: string[] = [];
    const store = markerWith(calls, { phase: "cloud", v: 1 });

    await Effect.runPromise(
        recoverDeviceReset({
            ...store,
            completeCloudDeletion: Effect.sync(() => {
                calls.push("cloud");
            }),
            stores: storesWith(calls),
        })
    );

    expect(calls).toStrictEqual(["cloud", "marker-device", ...DEVICE_STORES, "clear-marker"]);
    expect(store.state.marker).toBeNull();
});

test("persists the marker before cloud cleanup and never clears it when a store fails", async () => {
    const calls: string[] = [];
    const store = markerWith(calls, null);

    const result = await Effect.runPromise(
        beginDeviceReset({
            ...store,
            completeCloudDeletion: Effect.sync(() => {
                calls.push("cloud");
            }),
            stores: storesWith(calls, ["credentials"]),
        })
    );

    expect(result.failures.map(({ store: failed }) => failed)).toStrictEqual(["credentials"]);
    expect(calls).toStrictEqual(["marker-cloud", "cloud", "marker-device", ...DEVICE_STORES]);
    expect(store.state.marker).toStrictEqual({ phase: "device", v: 1 });
});

test("does not clean device stores when cloud completion fails", async () => {
    const calls: string[] = [];
    const store = markerWith(calls, { phase: "cloud", v: 1 });
    const failure = await Effect.runPromise(
        recoverDeviceReset({
            ...store,
            completeCloudDeletion: Effect.suspend(() => {
                calls.push("cloud");
                return Effect.fail(new CloudUnavailable({ message: "cloud unavailable" }));
            }),
            stores: storesWith(calls),
        }).pipe(Effect.flip)
    );
    expect(failure.message).toBe("cloud unavailable");
    expect(calls).toStrictEqual(["cloud"]);
    expect(store.state.marker).toStrictEqual({ phase: "cloud", v: 1 });
});

test("persists and validates the SecureStore reset marker", async () => {
    const getMarker = vi.mocked(getItemAsync);
    const writeMarker = vi.mocked(setItemAsync);
    const eraseMarker = vi.mocked(deleteItemAsync);
    getMarker.mockResolvedValue(JSON.stringify({ phase: "device", v: 1 }));
    writeMarker.mockResolvedValue();
    eraseMarker.mockResolvedValue();

    await expect(Effect.runPromise(readDeviceResetMarker().pipe(Effect.provide(layer)))).resolves.toStrictEqual({
        phase: "device",
        v: 1,
    });
    await Effect.runPromise(writeDeviceResetMarker({ phase: "cloud", v: 1 }).pipe(Effect.provide(layer)));
    await Effect.runPromise(clearDeviceResetMarker().pipe(Effect.provide(layer)));

    expect(writeMarker).toHaveBeenCalledWith("outlayr.device-reset", JSON.stringify({ phase: "cloud", v: 1 }));
    expect(eraseMarker).toHaveBeenCalledWith("outlayr.device-reset");
});

test("still deletes every credential key when one delete fails, and reports the store as failed", async () => {
    vi.mocked(getItemAsync).mockResolvedValue(null);
    const eraseKey = vi.mocked(deleteItemAsync);
    eraseKey.mockReset();
    eraseKey.mockRejectedValueOnce(new Error("keychain locked")).mockResolvedValue();

    const failure = await Effect.runPromise(
        createNativeDeviceDataStores({ closeDatabase: Effect.void })
            .credentials()
            .pipe(Effect.provide(layer), Effect.flip)
    );

    expect(failure).toMatchObject({ _tag: "DeviceStoreError", store: "credentials" });
    expect(eraseKey).toHaveBeenCalledTimes(5);
});

// A reinstall starts with badges off, where iOS answers `false`; a failure here keeps the reset marker for good.
test("clears notifications when the badge cannot be set because badges are off", async () => {
    vi.mocked(cancelAllScheduledNotificationsAsync).mockResolvedValue();
    vi.mocked(dismissAllNotificationsAsync).mockResolvedValue();
    vi.mocked(setBadgeCountAsync).mockResolvedValue(false);

    await Effect.runPromise(
        createNativeDeviceDataStores({ closeDatabase: Effect.void }).notifications().pipe(Effect.provide(layer))
    );
});

// A reinstall keeps the Keychain marker without the files, and a killed sweep can leave a ledger as sidecars only:
// deleting a missing database throws, and a skipped WAL keeps ledger data past a "complete" reset.
test("deletes each ledger it finds, and the sidecars of one whose database is already gone", async () => {
    const orphan = "outlayr-00000000-0000-4000-8000-000000000001.db";
    mockFiles.present = new Set(["outlayr.db", "outlayr.db-wal", `${orphan}-wal`, `${orphan}.ready`]);
    vi.mocked(deleteDatabaseAsync).mockReset().mockResolvedValue();

    await Effect.runPromise(
        createNativeDeviceDataStores({ closeDatabase: Effect.void }).sqlite().pipe(Effect.provide(layer))
    );

    expect(vi.mocked(deleteDatabaseAsync).mock.calls).toStrictEqual([["outlayr.db"]]);
    expect([...mockFiles.present]).toStrictEqual(["outlayr.db"]);
});

test("a fresh install sweeps every store but only a Keychain failure keeps the marker", async () => {
    const calls: string[] = [];
    const store = markerWith(calls, { phase: "device", v: 1 });

    const result = await Effect.runPromise(
        recoverDeviceReset(
            {
                ...store,
                completeCloudDeletion: Effect.sync(() => {
                    calls.push("cloud");
                }),
                stores: storesWith(calls, ["cache", "photos"]),
            },
            KEYCHAIN_STORES
        )
    );

    expect(result.failures).toStrictEqual([]);
    expect(calls).toStrictEqual([...DEVICE_STORES, "clear-marker"]);
    expect(store.state.marker).toBeNull();

    const keychainFailure = markerWith([], { phase: "device", v: 1 });
    const blocked = await Effect.runPromise(
        recoverDeviceReset(
            { ...keychainFailure, completeCloudDeletion: Effect.void, stores: storesWith([], ["credentials"]) },
            KEYCHAIN_STORES
        )
    );
    expect(blocked.failures.map(({ store: failed }) => failed)).toStrictEqual(["credentials"]);
    expect(keychainFailure.state.marker).toStrictEqual({ phase: "device", v: 1 });
});

test("an install without the sentinel is not fresh when SQLite already holds a ledger", () => {
    mockFiles.present = new Set(["outlayr.db"]);
    expect(isFreshInstall()).toBe(false);

    mockFiles.present = new Set();
    expect(isFreshInstall()).toBe(true);
});

test("one cache entry that refuses deletion neither fails the reset nor deletes the cache root", async () => {
    mockFiles.cache = new Set(["download", "system", "upload"]);
    mockFiles.refusingCacheEntries = new Set(["system"]);
    mockFiles.cacheRootDeleted = false;

    await Effect.runPromise(
        createNativeDeviceDataStores({ closeDatabase: Effect.void }).cache().pipe(Effect.provide(layer))
    );

    expect([...mockFiles.cache]).toStrictEqual(["system"]);
    expect(mockFiles.cacheRootDeleted).toBe(false);
});
