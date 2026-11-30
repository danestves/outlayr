import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { CloudError } from "./cloud-error";
import { DeletionResumeError, resumePersistedCloudDeletion } from "./deletion-resume";
import { createDeviceResetGate } from "./device-data-reset";
import { ProviderRevocationError } from "./provider-revocation";

const CLOUD_RECOVERY_TIMEOUT = "30 seconds";

const isCloudWrapper = Schema.is(Schema.Union([CloudError, DeletionResumeError, ProviderRevocationError]));

export class DeviceRecoveryError extends Schema.TaggedError<DeviceRecoveryError>()("DeviceRecoveryError", {
    cause: Schema.optional(Schema.Defect()),
    failures: Schema.optional(Schema.Array(Schema.String)),
}) {
    override get message(): string {
        if (this.failures) {
            return `Device cleanup incomplete: ${this.failures.join(", ")}`;
        }
        const failure = isCloudWrapper(this.cause) && this.cause.cause instanceof Error ? this.cause.cause : this.cause;
        return failure instanceof Error ? failure.message : String(failure);
    }
}

/** Finishes a reset a crash or kill interrupted. Runs ahead of the open, so no reader can hold a handle it closes. */
export const recoverInterruptedReset = Effect.fn("DeviceResetRecovery.recover")(function* recoverInterruptedReset() {
    const { failures } = yield* createDeviceResetGate({
        closeDatabase: Effect.void,
        completeCloudDeletion: resumePersistedCloudDeletion({ clearOnComplete: false, required: true }).pipe(
            Effect.asVoid,
            // This runs under the splash, and an offline poll never settles; the marker stays for Retry.
            Effect.timeoutOrElse({
                duration: CLOUD_RECOVERY_TIMEOUT,
                orElse: () => Effect.fail(new DeletionResumeError({ reason: "unavailable" })),
            })
        ),
    })
        .recover()
        .pipe(Effect.mapError((cause) => new DeviceRecoveryError({ cause })));
    if (failures.length > 0) {
        return yield* new DeviceRecoveryError({ failures });
    }
});
