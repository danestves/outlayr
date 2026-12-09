import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import { POLICY_NOTICES } from "./legal";
import spec from "./legal.spec";

const notices = FunctionImpl.make(spec, "notices", () => Effect.succeed(POLICY_NOTICES));

export default GroupImpl.make(spec).pipe(Layer.provide(notices), GroupImpl.finalize);
