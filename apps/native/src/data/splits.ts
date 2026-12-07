import type { PartsByEntry } from "@outlayr/money/split";

import type { Database } from "@/db/client";
import { transactionSplits } from "@/db/schema";

import { useLiveQuery } from "./live-query";
import { livePartsQuery, partsByEntryIn } from "./splits-core";

/** `categoriesWithId` is the caller's live category map, so a part under a deleted category reads as uncategorized. */
export function useParts(db: Database, categoriesWithId: ReadonlyMap<string, unknown>): PartsByEntry {
    const rows = useLiveQuery(transactionSplits, () => livePartsQuery(db));
    return partsByEntryIn(rows, categoriesWithId);
}
