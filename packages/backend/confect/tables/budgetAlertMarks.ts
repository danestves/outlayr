import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

export const BudgetAlertLevel = Schema.Literals([0, 80, 100]);

// One row per budget: the highest level already seen in the window.
export default Table.make(() =>
    Schema.Struct({
        budgetId: Schema.String,
        ledgerKey: Schema.String,
        level: BudgetAlertLevel,
        windowFrom: Schema.String,
    })
).index("by_ledger_and_budget", ["ledgerKey", "budgetId"]);
