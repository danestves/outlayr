import { ConvexError } from "convex/values";

const SIGNED_OUT = "Unauthenticated: sign in to access your data";

/** A null sync answer means signed out, the refusal the old functions threw instead. */
export const signedOut = () => new ConvexError(SIGNED_OUT);

/** Null is signed out or unknown, never an empty page or an accepted write. */
export function answerOrThrow<Answer>(answer: Answer | null): Answer {
    if (answer === null) {
        throw signedOut();
    }
    return answer;
}
