import { api } from "@outlayr/backend/convex/_generated/api";
import { normalizeReferralCode } from "@outlayr/money/contract";
import type { FunctionReturnType } from "convex/server";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import { useSyncExternalStore } from "react";

import { appAtomRegistry } from "@/state/atom-registry";

import { cloudRuntime } from "./cloud-runtime";
import { cloudQuery, isCloudAccount, subscribeCloudAuthenticated } from "./convex";
import { joinedProfilesCache, joinedSetDiffers } from "./joined-profiles";

export type ProfileMembersView = NonNullable<FunctionReturnType<typeof api.profileSharing.members>>;

export type ProfileMember = ProfileMembersView["members"][number];

const INVITE_PREFETCH_TTL = "1 minute";

export const profileInviteAtom = Atom.family((code: string) =>
    Atom.make((get) => {
        // "own" and "member" depend on who asks, so an answer read before the token settles is asked again.
        get.addFinalizer(subscribeCloudAuthenticated(() => get.refreshSelf()));
        return cloudQuery(api.profileSharing.invite, { code });
    }).pipe(Atom.setIdleTTL(INVITE_PREFETCH_TTL), Atom.withLabel("profileSharing:invite"))
);

/** The Join sheet opens only once the ledger is up, so its read starts when the link arrives. */
export function prefetchProfileInvite(rawCode: string): void {
    const code = normalizeReferralCode(rawCode);
    if (code !== null) {
        appAtomRegistry.mount(profileInviteAtom(code))();
    }
}

/** Public, so it answers before the Convex client holds a token; the signed-out key never asks. */
const NO_ACCOUNT = "";

export const profileSharingEnabledAtom = Atom.family((accountId: string) =>
    Atom.make(
        Effect.gen(function* readEnabled() {
            if (accountId === NO_ACCOUNT) {
                return false;
            }
            return yield* cloudQuery(api.profileSharing.enabled, {});
        }).pipe(Effect.catchTags({ CloudError: () => Effect.succeed(false) }))
    ).pipe(Atom.withLabel("profileSharing:enabled"))
);

const NO_PROFILE = "";

export interface ProfileMembersKey {
    authenticated: boolean;
    profileId: string;
}

/** Live per profile, shared by the Log and the members sheet, so a join or removal reaches both without a re-read. */
export const profileMembersAtom = Atom.family((key: ProfileMembersKey) =>
    Atom.make((get): ProfileMembersView | null | undefined => {
        if (!key.authenticated || key.profileId === NO_PROFILE || cloudRuntime === null) {
            return null;
        }
        const watch = cloudRuntime.convex.watchQuery(api.profileSharing.members, { profileId: key.profileId });
        const read = () => {
            try {
                return watch.localQueryResult();
            } catch {
                return null;
            }
        };
        get.addFinalizer(watch.onUpdate(() => get.setSelf(read())));
        return read();
    }).pipe(Atom.withLabel("profileSharing:members"))
);

/** Wakes the reconcile when the server's live list stops matching the cache. */
export function watchJoinedProfiles(onChange: () => void): () => void {
    if (cloudRuntime === null || !isCloudAccount()) {
        return () => undefined;
    }
    const watch = cloudRuntime.convex.watchQuery(api.profileSharing.joinedV2, {});
    const stopWatch = watch.onUpdate(() => {
        let server: FunctionReturnType<typeof api.profileSharing.joinedV2> | undefined;
        try {
            server = watch.localQueryResult();
        } catch {
            return;
        }
        // Null is a signed-out answer, not an empty list, so only a real list may trigger a reconcile.
        if (server !== undefined && server !== null && joinedSetDiffers(joinedProfilesCache(), server)) {
            onChange();
        }
    });
    let live = true;
    const stop = () => {
        if (!live) {
            return;
        }
        live = false;
        stopWatch();
        stopAuth();
    };
    // A token that goes invalid leaves the watch unable to answer, and the mount recreates it on sign-in.
    const stopAuth = subscribeCloudAuthenticated(() => {
        if (!isCloudAccount()) {
            stop();
        }
    });
    return stop;
}

// Signing in remounts the navigator, so the code waits here until an account is there to claim it.
let pending: string | null = null;

const listeners = new Set<() => void>();

function notify(): void {
    for (const listener of listeners) {
        listener();
    }
}

function subscribePendingJoin(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const currentPending = () => pending;

export function requestProfileJoin(code: string): void {
    pending = code;
    notify();
}

export function cancelProfileJoin(): void {
    if (pending === null) {
        return;
    }
    pending = null;
    notify();
}

export function takePendingProfileJoin(): string | null {
    const code = pending;
    pending = null;
    if (code !== null) {
        notify();
    }
    return code;
}

export function usePendingProfileJoin(): string | null {
    return useSyncExternalStore(subscribePendingJoin, currentPending, currentPending);
}
