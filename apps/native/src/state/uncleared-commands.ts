import { transactionsRepo } from "@/data/transactions-core";
import type { Database } from "@/db/client";

import { createCommand } from "./atom-command";

export const setUnclearedCommand = createCommand({
    execute: (input: { db: Database; id: string; uncleared: boolean }) =>
        transactionsRepo.setUncleared(input.db, input.id, input.uncleared),
    label: "transactions:set-uncleared",
});
