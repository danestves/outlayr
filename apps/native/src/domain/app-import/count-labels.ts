import { formatFixed } from "@/domain/money";
import type { TranslateFn } from "@/i18n/context";

/** Stems with `.one` / `.other` twins: `t`'s own plurals print a raw count, these print it grouped. */
export type CountedStem =
    | "appImport.accountSheet.leaveOutDetail"
    | "appImport.count.accounts"
    | "appImport.count.budgets"
    | "appImport.count.categories"
    | "appImport.count.entries"
    | "appImport.done.allMatch"
    | "appImport.done.more"
    | "appImport.overview.import"
    | "appImport.overview.pairs"
    | "appImport.overview.startSkipMatches"
    | "appImport.overview.unresolved"
    | "appImport.uncategorized.morePairs"
    | "appImport.uncategorized.pairsTitle";

export function tc(t: TranslateFn, stem: CountedStem, n: number, params?: Record<string, string>): string {
    const key = n === 1 ? (`${stem}.one` as const) : (`${stem}.other` as const);
    return t(key, { shown: formatFixed(n, 0), ...params });
}
