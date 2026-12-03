import type { GenericCtx } from "@convex-dev/better-auth";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import * as Effect from "effect/Effect";

import type { DataModel } from "../../convex/_generated/dataModel";
import { createAuth } from "./betterAuth";

async function sealWith(ctx: GenericCtx<DataModel>, grant: string): Promise<string> {
    const { secretConfig } = await createAuth(ctx).$context;
    return symmetricEncrypt({ data: grant, key: secretConfig });
}

async function openWith(ctx: GenericCtx<DataModel>, sealed: string): Promise<string> {
    const { secretConfig } = await createAuth(ctx).$context;
    return symmetricDecrypt({ data: sealed, key: secretConfig });
}

export const sealGrant = Effect.fn("BankGrant.seal")(function* sealGrant(ctx: GenericCtx<DataModel>, grant: string) {
    return yield* Effect.promise(() => sealWith(ctx, grant));
});

export const openGrant = Effect.fn("BankGrant.open")(function* openGrant(ctx: GenericCtx<DataModel>, sealed: string) {
    return yield* Effect.promise(() => openWith(ctx, sealed));
});

export const tryOpenGrant = Effect.fn("BankGrant.tryOpen")(function* tryOpenGrant(
    ctx: GenericCtx<DataModel>,
    sealed: string
) {
    return yield* Effect.tryPromise(() => openWith(ctx, sealed)).pipe(Effect.option);
});
