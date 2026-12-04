const HASH_SEED = 5381;
const HASH_FACTOR = 33;
const HASH_SPACE = 2 ** 32;
const HEX = 16;
const REF_LENGTH = 8;
const TIMEOUT = /\b(?:timeout|timed out|408|504)\b/iu;
const SHIELDED = /^Ref ([0-9a-f]{8})(?: timeout)?$/u;

export function errorRef(error: Error): string {
    const [, shielded] = SHIELDED.exec(error.message) ?? [];
    if (shielded !== undefined) {
        return shielded;
    }
    // The stack differs between the server error and the one SSR rehydrates, which would change the ref on screen.
    const text = `${error.name}:${error.message}`;
    let hash = HASH_SEED;
    for (const char of text) {
        hash = (hash * HASH_FACTOR + (char.codePointAt(0) ?? 0)) % HASH_SPACE;
    }
    return hash.toString(HEX).padStart(REF_LENGTH, "0");
}

const timedOut = (error: Error) => error.name === "TimeoutError" || TIMEOUT.test(error.message);

/** Replaces a server error with one whose message carries the ref the server logged, and whether it timed out. */
export function shieldError(cause: unknown): Error {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    const ref = errorRef(error);
    console.error(`[error-ref ${ref}]`, cause);
    return new Error(timedOut(error) ? `Ref ${ref} timeout` : `Ref ${ref}`);
}

export type Failure = "offline" | "timeout" | "server";

export function failureOf(error: Error): Failure {
    // Node has a navigator without onLine.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return "offline";
    }
    if (timedOut(error)) {
        return "timeout";
    }
    return "server";
}

const seenAt = new WeakMap<Error, number>();

/** When this failure was first shown, so reopening Details keeps the same time. */
export function failedAt(error: Error) {
    const at = seenAt.get(error) ?? Date.now();
    seenAt.set(error, at);
    return at;
}
