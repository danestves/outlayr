import { FunctionSpec, GroupSpec } from "@confect/core";

import { DeleteEntryInput, DeletedEntry, LogEntryInput, LoggedEntry, Tags, UpdateEntryInput } from "./mcpEntries";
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
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "updateEntry",
            args: () => ({ ...UpdateEntryInput, user: McpUser }),
            returns: () => LoggedEntry,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "deleteEntry",
            args: () => ({ ...DeleteEntryInput, user: McpUser }),
            returns: () => DeletedEntry,
        })
    );
