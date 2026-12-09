import * as Layer from "effect/Layer";

import { FunctionImpl, GroupImpl } from "./_generated/server";
import {
    authorize,
    createApiKey,
    createApiKeyForUser,
    findAuthRequest,
    getAuthRequest,
    listConnections,
    revokeConnection,
} from "./mcp";
import spec from "./mcp.spec";

export default GroupImpl.make(spec).pipe(
    Layer.provide(FunctionImpl.make(spec, "authorize", authorize)),
    Layer.provide(FunctionImpl.make(spec, "createApiKey", createApiKey)),
    Layer.provide(FunctionImpl.make(spec, "createApiKeyForUser", createApiKeyForUser)),
    Layer.provide(FunctionImpl.make(spec, "findAuthRequest", findAuthRequest)),
    Layer.provide(FunctionImpl.make(spec, "getAuthRequest", getAuthRequest)),
    Layer.provide(FunctionImpl.make(spec, "listConnections", listConnections)),
    Layer.provide(FunctionImpl.make(spec, "revokeConnection", revokeConnection)),
    GroupImpl.finalize
);
