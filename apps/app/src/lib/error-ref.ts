const HASH_SEED = 5381;
const HASH_FACTOR = 33;
const HASH_SPACE = 2 ** 32;
const HEX = 16;
const REF_LENGTH = 8;
const TIMEOUT = /\b(?:timeout|timed out|408|504)\b/iu;

export function errorRef(error: Error): string {
    // The stack differs between the server error and the one SSR rehydrates, which would change the ref on screen.
    const text = `${error.name}:${error.message}`;
    let hash = HASH_SEED;
    for (const char of text) {
        hash = (hash * HASH_FACTOR + (char.codePointAt(0) ?? 0)) % HASH_SPACE;
    }
    return hash.toString(HEX).padStart(REF_LENGTH, "0");
}

export type Failure = "offline" | "timeout" | "server";

export function failureOf(error: Error): Failure {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
        return "offline";
    }
    if (error.name === "TimeoutError" || TIMEOUT.test(error.message)) {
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
