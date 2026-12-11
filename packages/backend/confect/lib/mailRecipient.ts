import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { QueryCtx } from "../_generated/services";
import { authUserById } from "./authUser";
import { stateOf } from "./mailState";

const AuthUser = Schema.Struct({ _id: Schema.String, email: Schema.String, emailVerified: Schema.Boolean });
const decodeAuthUser = Schema.decodeUnknownOption(AuthUser);

export const verifiedUser = Effect.fn("Mail.verifiedUser")(function* verifiedUser(userId: string) {
    const ctx = yield* QueryCtx;
    const user = yield* Effect.tryPromise(() => authUserById(ctx, userId)).pipe(
        Effect.tapError(() => Console.warn("[mail] no auth user for", userId)),
        Effect.option
    );
    return user.pipe(
        Option.flatMap(decodeAuthUser),
        Option.filter(({ emailVerified }) => emailVerified)
    );
});

/** Null for an account that is gone, unverified, or never asked for mail; the language falls back to English. */
export const recipientOf = Effect.fn("Mail.recipientOf")(function* recipientOf(userId: string) {
    const user = yield* verifiedUser(userId);
    if (Option.isNone(user)) {
        return null;
    }
    const state = yield* stateOf(userId);
    return { email: user.value.email, language: state?.language ?? "en" };
});
