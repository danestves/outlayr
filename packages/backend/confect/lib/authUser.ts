import * as Predicate from "effect/Predicate";

import { components } from "../../convex/_generated/api";
import type { ActionCtx, MutationCtx, QueryCtx } from "../../convex/_generated/server";
import type { authComponent } from "./betterAuth";

type Ctx = ActionCtx | MutationCtx | QueryCtx;
type AuthUser = NonNullable<Awaited<ReturnType<typeof authComponent.getAnyUserById>>>;

// Convex evaluates a function's whole module graph on every call, so `authComponent` here would load all of Better Auth
// into every query. `session` is ours, from the patch, because the component's own `adapter` loads it too.
export const authUserById = async (ctx: Ctx, userId: string): Promise<AuthUser | null> =>
    await ctx.runQuery(components.betterAuth.session.userById, { userId });

/** Null for a revoked or expired session, though `ctx.auth.getUserIdentity()` still decodes its token. */
export async function sessionUser(ctx: Ctx): Promise<AuthUser | null> {
    const identity = await ctx.auth.getUserIdentity();
    const sessionId = identity?.["sessionId"];
    if (!identity || !Predicate.isString(sessionId)) {
        return null;
    }
    return await ctx.runQuery(components.betterAuth.session.activeUser, {
        at: Date.now(),
        sessionId,
        userId: identity.subject,
    });
}
