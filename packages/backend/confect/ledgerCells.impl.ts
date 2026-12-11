import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import { MutationCtx } from "./_generated/services";
import spec from "./ledgerCells.spec";
import { requireUserId } from "./lib/auth";
import { dieAsConvexError } from "./lib/convexError";
import { rebuildCells, refreshDays, startCells } from "./lib/ledgerCells";
import { dieNotProfileMember, resolveLedger } from "./lib/profileLedger";
import { refuseWhileDeleting } from "./lib/syncGuards";
import { requirePro } from "./revenuecat";

const build = FunctionImpl.make(
    spec,
    "build",
    Effect.fn("LedgerCells.build")(
        function* build(args) {
            const ctx = yield* MutationCtx;
            const accountId = yield* requireUserId(ctx);
            const ledger = yield* resolveLedger(accountId, args.profileId);
            // Same rule as a pull: profiles are Pro, the personal ledger is free.
            if (args.profileId !== undefined) {
                yield* requirePro(ctx, ledger.ownerId);
            }
            yield* refuseWhileDeleting(accountId);
            if (ledger.joined) {
                yield* refuseWhileDeleting(ledger.ownerId);
            }
            yield* startCells(ledger.key);
            return null;
        },
        Effect.catchTags({
            AccountDeleting: dieAsConvexError,
            NotProfileMember: dieNotProfileMember,
            ProRequired: dieAsConvexError,
            Unauthenticated: dieAsConvexError,
        }),
        Effect.orDie
    )
);

const refresh = FunctionImpl.make(
    spec,
    "refresh",
    Effect.fn("LedgerCells.refresh")(function* refresh({ days, userId }) {
        yield* refreshDays(userId, days);
        return null;
    }, Effect.orDie)
);

const rebuild = FunctionImpl.make(
    spec,
    "rebuild",
    Effect.fn("LedgerCells.rebuild")(function* rebuild({ step, userId }) {
        yield* rebuildCells(userId, step);
        return null;
    }, Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(build),
    Layer.provide(refresh),
    Layer.provide(rebuild),
    GroupImpl.finalize
);
