import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

/** The free-plan caps a server may refuse a whole push batch for. */
export const SyncLimit = Schema.Literals(["accounts", "installmentApps", "currencies", "budgets", "profiles"]);

export type SyncLimit = typeof SyncLimit.Type;

const FREE_LIMIT_REACHED = "FREE_LIMIT_REACHED";

const Refusal = Schema.Struct({ code: Schema.Literal(FREE_LIMIT_REACHED), limit: SyncLimit });

const readRefusal = Schema.decodeUnknownOption(Refusal);

/**
 * The cap a refusal names, read from a `ConvexError`'s data without importing Convex, so the pure sync core can read it
 * and a failed transport keeps its cause. Null for any other failure.
 */
export function freeLimitOf(cause: unknown): SyncLimit | null {
    if (!(cause instanceof Error) || !("data" in cause)) {
        return null;
    }
    return Option.getOrNull(Option.map(readRefusal(cause.data), (refusal) => refusal.limit));
}
