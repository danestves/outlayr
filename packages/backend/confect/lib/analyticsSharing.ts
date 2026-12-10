import * as Effect from "effect/Effect";

import { DatabaseReader } from "../_generated/services";
import analyticsChoicesTable from "../_generated/tables/analyticsChoices";

// No row means no device ever consented, so sharing needs at least one row and no dissent.
export const sharesAnalytics = Effect.fn("AnalyticsChoices.sharesAnalytics")(function* sharesAnalytics(userId: string) {
    const rows = yield* (yield* DatabaseReader)
        .table(analyticsChoicesTable)
        .index("by_userId", (q) => q.eq("userId", userId))
        .collect();
    return rows.length > 0 && rows.every((row) => row.share);
});
