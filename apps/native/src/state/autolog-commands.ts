import { settleDeviceHeldCaptures } from "@/data/pending-writes";
import type { Database } from "@/db/client";

import { createCommand } from "./atom-command";

export const settleHeldCapturesCommand = createCommand({
    execute: (input: { add: ReadonlySet<string>; db: Database; shown: ReadonlySet<string> }) =>
        settleDeviceHeldCaptures(input.db, { add: input.add, shown: input.shown }),
    label: "autolog:settle-held",
});
