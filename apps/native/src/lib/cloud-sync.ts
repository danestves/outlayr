import { api } from "@outlayr/backend/convex/_generated/api";
import { ConvexError } from "convex/values";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { PullFn, PushFn } from "@/data/sync-engine-core";
import { profileArgs } from "@/domain/profiles";

import { activeProfileId } from "./active-profile";
import type { CloudError } from "./cloud-error";
import { cloudRuntime } from "./cloud-runtime";
import { cloudMutation, cloudQuery, isCloudAccount } from "./convex";
import { activeLedgerIsJoined, requestJoinedReconcile } from "./joined-profiles";

export interface SyncTransport {
    pull: PullFn;
    push: PushFn;
}

const NOT_PROFILE_MEMBER = "NOT_PROFILE_MEMBER";

const decodeCode = Schema.decodeUnknownOption(Schema.Struct({ code: Schema.String }));

const membershipLost = (error: CloudError) =>
    error.cause instanceof ConvexError &&
    Option.exists(decodeCode(error.cause.data), (data) => data.code === NOT_PROFILE_MEMBER);

// The transport cannot import state, so the runtime atom that owns reconciliation listens for this signal.
const noteMembershipLost = (error: CloudError) =>
    Effect.sync(() => {
        if (membershipLost(error) && activeLedgerIsJoined()) {
            requestJoinedReconcile();
        }
    });

// A null answer means the server dropped this device's session, so the cached account must be re-checked too.
const nudgeSessionCheck = () => {
    if (isCloudAccount()) {
        cloudRuntime?.authClient.$store.notify("$sessionSignal");
    }
};

const watched = <A>(call: Effect.Effect<A | null, CloudError>) =>
    call.pipe(
        Effect.tap((answer) => (answer === null ? Effect.sync(nudgeSessionCheck) : Effect.void)),
        Effect.tapError(noteMembershipLost)
    );

export function syncTransport(): SyncTransport {
    return {
        pull: (args) => watched(cloudQuery("sync:pullSinceV2", { ...args, ...profileArgs(activeProfileId()) })),
        push: (args) => watched(cloudMutation("sync:pushV2", { ...args, ...profileArgs(activeProfileId()) })),
    };
}

/** A move writes into another profile's ledger, so its outbox must push as that profile, not the open one. */
export function pushTransportFor(profileId: string | undefined): PushFn {
    return (args) => watched(cloudMutation("sync:pushV2", { ...args, ...profileArgs(profileId) }));
}

const isWatermark = Schema.is(Schema.Finite);

export function watchSyncWatermark(onWatermark: (watermark: number) => void): () => void {
    if (cloudRuntime === null) {
        return () => undefined;
    }
    const watch = cloudRuntime.convex.watchQuery(api.sync.currentSeq, profileArgs(activeProfileId()));
    return watch.onUpdate(() => {
        try {
            const watermark = watch.localQueryResult();
            if (isWatermark(watermark)) {
                onWatermark(watermark);
            }
        } catch {
            // Refused while signed out; the same socket delivers a value once a token is set, so stay subscribed.
        }
    });
}
