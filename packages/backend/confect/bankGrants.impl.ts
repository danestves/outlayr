import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import { MutationCtx, QueryCtx } from "./_generated/services";
import spec from "./bankGrants.spec";
import { openGrant, sealGrant } from "./lib/bankGrant";

// A group of its own: `lib/bankGrant` loads all of Better Auth, which every banking query would otherwise pay for.
const seal = FunctionImpl.make(
    spec,
    "seal",
    Effect.fn("BankGrants.seal")(function* seal({ grant }) {
        return yield* sealGrant(yield* MutationCtx, grant);
    })
);

const open = FunctionImpl.make(
    spec,
    "open",
    Effect.fn("BankGrants.open")(function* open({ sealed }) {
        return yield* openGrant(yield* QueryCtx, sealed);
    })
);

export default GroupImpl.make(spec).pipe(Layer.provide(seal), Layer.provide(open), GroupImpl.finalize);
