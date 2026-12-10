import { Meta } from "@/data/app-meta-core";
import { settleDeviceHeldCaptures } from "@/data/pending-writes";
import type { Database } from "@/db/client";
import type { AutologNudge } from "@/domain/meta-values";

import { createCommand } from "./atom-command";

export const settleHeldCapturesCommand = createCommand({
    execute: (input: { add: ReadonlySet<string>; db: Database; shown: ReadonlySet<string> }) =>
        settleDeviceHeldCaptures(input.db, { add: input.add, shown: input.shown }),
    label: "autolog:settle-held",
});

export const saveAutologNudgeCommand = createCommand({
    execute: (input: { db: Database; nudge: AutologNudge }) => Meta.set(input.db, "autologNudge", input.nudge),
    label: "autolog:save-nudge",
});
