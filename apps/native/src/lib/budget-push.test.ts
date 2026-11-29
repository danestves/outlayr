import { getFunctionName } from "convex/server";
import type { FunctionReference } from "convex/server";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import { beforeEach, expect, test, vi } from "vite-plus/test";

import type { Database } from "@/db/client";

import { forgetBudgetPush, setBudgetAlerts, syncBudgetPush } from "./budget-push";
import { holdPushRegistration } from "./push-gate";

const db = {} as Database;

const storeData = vi.hoisted(() => new Map<string, string>());

const cloud = vi.hoisted(() => {
    const calls: Record<string, unknown>[] = [];
    const claims: Record<string, unknown>[] = [];
    const targets = new Map<unknown, string>();
    const sets: Record<string, unknown>[] = [];
    // Pauses or fails the first mutation whose name ends with this.
    const state: { fail: string | null; hold: string | null; release: (() => void) | null } = {
        fail: null,
        hold: null,
        release: null,
    };
    const claim: { hold: boolean; release: (() => void) | null } = { hold: false, release: null };
    return { calls, claim, claims, sets, state, targets };
});

const account = vi.hoisted(() => ({ listeners: new Set<() => void>(), signedIn: true }));

const permission = vi.hoisted(() => ({ granted: true }));

const pushToken = vi.hoisted(() => ({ fails: false }));

const amounts = vi.hoisted(() => ({ hidden: false }));

const locale = vi.hoisted(() => ({ language: "en" }));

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
            if (cloud.claim.hold) {
                cloud.claim.hold = false;
                return Effect.tryPromise(
                    () =>
                        new Promise<null>((resolve) => {
                            cloud.claim.release = () => resolve(null);
                        })
                );
            }
            return Effect.succeed(null);
        }
        const name = getFunctionName(ref);
        cloud.calls.push(args);
        if (name.endsWith(":setTarget")) {
            cloud.sets.push(args);
        }
        if (cloud.state.fail !== null && name.endsWith(cloud.state.fail)) {
            cloud.state.fail = null;
            return Effect.fail(new Cause.UnknownError("offline"));
        }
        // The server applies mutations in arrival order, so each one lands when it resolves.
        const apply = () => {
            if (typeof args.token === "string") {
                cloud.targets.set(args.deviceId, `${String(args.environment)}:${args.token}`);
            } else {
                cloud.targets.delete(args.deviceId);
            }
            return true;
        };
        if (cloud.state.hold !== null && name.endsWith(cloud.state.hold) && cloud.state.release === null) {
            return Effect.tryPromise(
                () =>
                    new Promise<boolean>((resolve) => {
                        cloud.state.release = () => resolve(apply());
                    })
            );
        }
        return Effect.sync(apply);
    },
    isCloudAccount: () => account.signedIn,
    subscribeCloudAuthenticated: (listener: () => void) => {
        account.listeners.add(listener);
        return () => account.listeners.delete(listener);
    },
}));

vi.mock("expo-notifications", () => ({
    getDevicePushTokenAsync: async () => {
        if (pushToken.fails) {
            throw new Error("token timed out");
        }
        return { data: "tok" };
    },
    getPermissionsAsync: async () => ({ granted: permission.granted }),
}));

vi.mock("expo-application", () => ({
    getIosPushNotificationServiceEnvironmentAsync: async () => "production",
}));

vi.mock("@/i18n/runtime", () => ({ runtimeLanguage: () => locale.language }));

vi.mock("@/data/app-meta-core", () => ({ Meta: { get: () => Effect.succeed(amounts.hidden) } }));

const sync = () => Effect.runPromise(syncBudgetPush(db));

beforeEach(async () => {
    storeData.clear();
    // A signed-out pass resets the once-per-session claim, so every test starts a fresh session.
    account.signedIn = false;
    await sync();
    cloud.calls.length = 0;
    cloud.claims.length = 0;
    cloud.claim.hold = false;
    cloud.claim.release = null;
    cloud.targets.clear();
    cloud.sets.length = 0;
    cloud.state.fail = null;
    cloud.state.hold = null;
    cloud.state.release = null;
    account.signedIn = true;
    permission.granted = true;
    pushToken.fails = false;
    amounts.hidden = false;
    locale.language = "en";
});

test("clears the target when an opt-out lands while the registration is still pending", async () => {
    cloud.state.hold = ":setTarget";
    const first = sync();
    await vi.waitFor(() => expect(cloud.sets).toHaveLength(1));

    setBudgetAlerts(false);
    cloud.state.release?.();

    await first;

    expect(cloud.targets.has("install-1")).toBe(false);
    expect(storeData.get("budgetPush")).toBeUndefined();
    expect(storeData.get("budgetPushDevice")).toBeUndefined();
});

test("retries the undo clear on the next pass when it fails after an opt-out", async () => {
    cloud.state.hold = ":setTarget";
    const first = sync();
    await vi.waitFor(() => expect(cloud.sets).toHaveLength(1));
    setBudgetAlerts(false);
    cloud.state.fail = ":clearTarget";
    cloud.state.release?.();
    await first;
    expect(cloud.targets.get("install-1")).toBe("production:tok");

    await sync();
    expect(cloud.targets.has("install-1")).toBe(false);
});

test("clears its own target after a failed undo clear when the same account returns but can't register", async () => {
    cloud.state.hold = ":setTarget";
    const first = sync();
    await vi.waitFor(() => expect(cloud.sets).toHaveLength(1));
    await Effect.runPromise(forgetBudgetPush());
    cloud.state.fail = ":clearTarget";
    cloud.state.release?.();
    await first;
    // Signed out, the clear can't authenticate either.
    cloud.state.fail = ":clearTarget";
    account.signedIn = false;
    await sync();
    expect(cloud.targets.get("install-1")).toBe("production:tok");

    account.signedIn = true;
    pushToken.fails = true;
    await sync();
    expect(cloud.targets.has("install-1")).toBe(false);
});

test("registers nothing while sign-out holds registration, and registers again after a failed sign-out", async () => {
    const release = holdPushRegistration();
    await sync();
    expect(cloud.calls).toStrictEqual([]);

    release();
    await sync();
    expect(cloud.targets.get("install-1")).toBe("production:tok");
});

test("claims this install once per session, even for an account with alerts off", async () => {
    account.signedIn = false;
    await sync();
    account.signedIn = true;
    setBudgetAlerts(false);

    await sync();
    await sync();
    expect(cloud.claims).toStrictEqual([{ deviceId: "install-1" }]);
});

test("makes the next account claim again when the last account's claim lands after its sign-out", async () => {
    account.signedIn = false;
    await sync();
    account.signedIn = true;
    cloud.claim.hold = true;
    const pending = sync();
    await vi.waitFor(() => expect(cloud.claims).toHaveLength(1));

    await Effect.runPromise(forgetBudgetPush());
    cloud.claim.release?.();
    await pending;

    setBudgetAlerts(false);
    await sync();
    expect(cloud.claims).toHaveLength(2);
});

test("drops its own target left by an offline sign-out when the same account returns with alerts off", async () => {
    await sync();
    expect(cloud.targets.get("install-1")).toBe("production:tok");
    // Sign-out removed the cache, but its clear never reached the server.
    storeData.clear();
    account.signedIn = false;
    await sync();

    account.signedIn = true;
    setBudgetAlerts(false);
    await sync();
    expect(cloud.targets.has("install-1")).toBe(false);
});

test("makes the next account claim again when the last account's own clear lands after its sign-out", async () => {
    account.signedIn = false;
    await sync();
    account.signedIn = true;
    cloud.state.hold = ":clearTarget";
    const pending = sync();
    await vi.waitFor(() => expect(cloud.calls).toHaveLength(1));
    await Effect.runPromise(forgetBudgetPush());
    cloud.state.release?.();
    await pending;

    setBudgetAlerts(false);
    await sync();
    expect(cloud.claims).toHaveLength(2);
});

test("lifts the sign-out hold once the account's session is gone", async () => {
    holdPushRegistration();
    account.signedIn = false;
    for (const listener of account.listeners) {
        listener();
    }

    account.signedIn = true;
    await sync();
    expect(cloud.targets.get("install-1")).toBe("production:tok");
});

test("registers again when the language or the amount preference changes", async () => {
    await sync();

    expect(cloud.sets[0]).toMatchObject({ hideAmounts: false, language: "en" });
    expect(storeData.get("budgetPush")).toBe("production:tok:en:0");

    locale.language = "es";
    await sync();

    expect(cloud.sets[1]).toMatchObject({ hideAmounts: false, language: "es" });
    expect(storeData.get("budgetPush")).toBe("production:tok:es:0");

    amounts.hidden = true;
    await sync();

    expect(cloud.sets[2]).toMatchObject({ hideAmounts: true, language: "es" });
    expect(storeData.get("budgetPush")).toBe("production:tok:es:1");
});

test("clears a live target when notifications are off or the account signs out", async () => {
    await sync();
    expect(cloud.targets.get("install-1")).toBe("production:tok");

    permission.granted = false;
    await sync();
    expect(cloud.targets.has("install-1")).toBe(false);
    expect(storeData.get("budgetPush")).toBeUndefined();

    permission.granted = true;
    await sync();
    expect(cloud.targets.get("install-1")).toBe("production:tok");

    account.signedIn = false;
    await sync();
    expect(cloud.targets.has("install-1")).toBe(false);
    expect(storeData.get("budgetPushDevice")).toBeUndefined();
});
