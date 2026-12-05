import { FunctionSpec, GroupSpec } from "@confect/core";

import { LogEntryInput, LoggedEntry, Tags } from "./mcpEntries";
import { McpUser } from "./mcpLedger";

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.internalMutation({
            name: "logEntry",
            args: () => ({ ...LogEntryInput, user: McpUser }),
            returns: () => LoggedEntry,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "listTags",
            args: () => ({ user: McpUser }),
            returns: () => Tags,
        })
    );
