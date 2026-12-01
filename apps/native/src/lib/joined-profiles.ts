import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

import { activeProfileId } from "./active-profile";
import { clearDurably, readDurably, writeDurably } from "./durable-file";

// Joined ledgers never enter the profiles registry: that table syncs to the member's own account.
const joinedProfilesFile = () => new File(Paths.document, "joined-profiles");

const SharedProfileLook = Schema.Struct({
    customColor: Schema.NullOr(Schema.String),
    emoji: Schema.NullOr(Schema.String),
    icon: Schema.NullOr(Schema.String),
    imageColor: Schema.NullOr(Schema.String),
    imageKey: Schema.NullOr(Schema.String),
    name: Schema.String,
});

/** Mirrors `SharedProfileLook` in `packages/backend/confect/lib/syncTables.ts`. */
export type SharedProfileLook = typeof SharedProfileLook.Type;

const JoinedProfile = Schema.Struct({
    joinedAt: Schema.Finite,
    look: SharedProfileLook,
    ownerName: Schema.NullOr(Schema.String),
    profileId: Schema.String,
});

export type JoinedProfile = typeof JoinedProfile.Type;

const JoinedProfilesCache = Schema.Struct({
    departed: Schema.Array(Schema.String),
    joined: Schema.Array(JoinedProfile),
});

export type JoinedProfilesCache = typeof JoinedProfilesCache.Type;

export interface JoinedReconcilePlan {
    readonly cache: JoinedProfilesCache;
    readonly droppedActive: boolean;
}

const emptyCache = (): JoinedProfilesCache => ({ departed: [], joined: [] });

const decodeCache = Schema.decodeUnknownOption(JoinedProfilesCache);

let cache: JoinedProfilesCache | null = null;

let writes = 0;

/** Bumps on every write, so a server answer that started before a join can tell it is stale. */
export function joinedProfilesWrites(): number {
    return writes;
}

// Garbled or missing reads as empty, like the active profile: a half-written cache must not route a switch.
export function joinedProfilesCache(): JoinedProfilesCache {
    if (cache === null) {
        try {
            const text = readDurably(joinedProfilesFile());
            cache = text === null ? emptyCache() : Option.getOrElse(decodeCache(JSON.parse(text)), emptyCache);
        } catch {
            cache = emptyCache();
        }
    }
    return cache;
}

export function joinedProfiles(): readonly JoinedProfile[] {
    return joinedProfilesCache().joined;
}

export function isJoinedProfile(profileId: string): boolean {
    return joinedProfilesCache().joined.some((entry) => entry.profileId === profileId);
}

export function activeLedgerIsJoined(): boolean {
    const active = activeProfileId();
    return active !== undefined && isJoinedProfile(active);
}

const listeners = new Set<() => void>();

export function subscribeJoinedProfiles(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function writeJoinedProfiles(next: JoinedProfilesCache): void {
    const file = joinedProfilesFile();
    if (next.joined.length === 0 && next.departed.length === 0) {
        clearDurably(file);
    } else {
        writeDurably(file, JSON.stringify(next));
    }
    cache = next;
    writes += 1;
    for (const listener of listeners) {
        listener();
    }
}

export function resetJoinedProfiles(): void {
    writeJoinedProfiles(emptyCache());
}

export function useJoinedProfiles(): readonly JoinedProfile[] {
    return useSyncExternalStore(subscribeJoinedProfiles, joinedProfiles, joinedProfiles);
}

const reconcileListeners = new Set<() => void>();

/** The sync transport cannot import state, so it reports a refused ledger and the runtime reconciles it. */
export function requestJoinedReconcile(): void {
    for (const listener of reconcileListeners) {
        listener();
    }
}

export function subscribeJoinedReconcile(listener: () => void): () => void {
    reconcileListeners.add(listener);
    return () => {
        reconcileListeners.delete(listener);
    };
}

/** Only the set of ids counts: a look or order change needs no reconcile, a removal or a new join does. */
export function joinedSetDiffers(
    current: JoinedProfilesCache,
    serverJoined: readonly Pick<JoinedProfile, "profileId">[] | null
): boolean {
    // Null means the read did not know who was asking, so it cannot say any profile departed.
    if (serverJoined === null) {
        return false;
    }
    const serverIds = new Set(serverJoined.map((entry) => entry.profileId));
    return serverIds.size !== current.joined.length || current.joined.some((entry) => !serverIds.has(entry.profileId));
}

export function planJoinedReconcile(
    current: JoinedProfilesCache,
    serverJoined: readonly JoinedProfile[] | null,
    activeId: string | undefined
): JoinedReconcilePlan | null {
    // Writing a signed-out answer would retire every shared ledger, so it produces no plan at all.
    if (serverJoined === null) {
        return null;
    }
    const serverIds = new Set(serverJoined.map((entry) => entry.profileId));
    const left = current.joined.filter((entry) => !serverIds.has(entry.profileId)).map((entry) => entry.profileId);
    // A departed id in the active file means a crash landed the device inside a ledger the server already dropped.
    const droppedActive =
        activeId !== undefined &&
        !serverIds.has(activeId) &&
        (current.departed.includes(activeId) || current.joined.some((entry) => entry.profileId === activeId));
    return {
        cache: {
            departed: [...new Set([...current.departed, ...left])].filter((id) => !serverIds.has(id)),
            joined: serverJoined.map(({ joinedAt, look, ownerName, profileId }) => ({
                joinedAt,
                look,
                ownerName,
                profileId,
            })),
        },
        droppedActive,
    };
}
