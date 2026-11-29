import { getFunctionName } from "convex/server";
import type { FunctionReference } from "convex/server";
import * as Effect from "effect/Effect";
import { expect, test, vi } from "vite-plus/test";

import { setReviewAlerts, syncReviewPush } from "./review-push";

const storeData = vi.hoisted(() => new Map<string, string>());

const cloud = vi.hoisted(() => {
    const calls: Record<string, unknown>[] = [];
    const claims: Record<string, unknown>[] = [];
    const targets = new Map<unknown, string>();
    const state: { release: (() => void) | null } = { release: null };
    return { calls, claims, state, targets };
});

vi.mock("./shared-store", () => ({
    sharedStore: {
        get: (key: string) => storeData.get(key) ?? null,
        remove: (key: string) => {
            storeData.delete(key);
        },
        set: (key: string, value: string) => {
            storeData.set(key, value);
        },
    },
}));

vi.mock("./capture-lookup", () => ({ captureDeviceLabel: () => "install-1" }));

vi.mock("./convex", () => ({
    cloudMutation: (ref: FunctionReference<"mutation">, args: Record<string, unknown>) => {
        if (getFunctionName(ref).endsWith(":claimDevice")) {
            cloud.claims.push(args);
            return Effect.succeed(null);
        }
        const isSet = getFunctionName(ref).endsWith(":setTarget");
        cloud.calls.push(args);
        // The server applies mutations in arrival order, so each one lands when it resolves.
        const apply = () => {
            if (typeof args.token === "string") {
                cloud.targets.set(args.deviceId, `${String(args.environment)}:${args.token}`);
            } else {
                cloud.targets.delete(args.deviceId);
            }
            return true;
        };
        if (isSet && cloud.state.release === null) {
            return Effect.tryPromise(
                () =>
                    new Promise<boolean>((resolve) => {
                        cloud.state.release = () => resolve(apply());
                    })
            );
        }
        return Effect.sync(apply);
    },
    cloudQuery: () => Effect.succeed({ accounts: [{}] }),
    isCloudAccount: () => true,
}));

vi.mock("expo-notifications", () => ({
    getDevicePushTokenAsync: async () => ({ data: "tok" }),
    getPermissionsAsync: async () => ({ granted: true }),
}));

vi.mock("expo-application", () => ({
    getIosPushNotificationServiceEnvironmentAsync: async () => "production",
}));

const settle = () =>
    new Promise((resolve) => {
        setTimeout(resolve, 0);
    });

const sync = () => Effect.runPromise(syncReviewPush());

test("keeps the target set when a pass overlaps an alerts toggle and has to undo itself", async () => {
    const first = sync();
    await vi.waitFor(() => expect(cloud.state.release).not.toBeNull());

    setReviewAlerts(false);
    setReviewAlerts(true);

    const second = sync();
    await settle();
    cloud.state.release?.();

    await Promise.all([first, second]);

    expect(storeData.get("reviewPush")).toBe("production:tok");
    expect(storeData.get("reviewPushDevice")).toBe("install-1");
    expect(cloud.targets.get("install-1")).toBe(storeData.get("reviewPush"));
});
