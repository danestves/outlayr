import { useIntlayer } from "react-intlayer";

import { useCategoryName } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";

import { useInsightsFormat } from "../format";
import type { Tone } from "../parts";
import type { Finding } from "./findings";

const PERCENT = 100;
const TENTHS = 10;

const percentText = (ratio: number) => {
    const percent = Math.round(ratio * PERCENT * TENTHS) / TENTHS;
    const shown = Number.isInteger(percent) ? String(percent) : percent.toFixed(1);
    return `${percent > 0 ? "+" : ""}${shown}%`;
};

export interface FindingChip {
    text: string;
    tone: Tone;
}

/** The figure the panel leads with. */
export const amountOf = (finding: Finding): number => {
    switch (finding.kind) {
        case "overBudget": {
            return finding.budget.spent;
        }
        case "versus": {
            return finding.spent;
        }
        case "pace": {
            return finding.spent;
        }
        case "subscriptions": {
            return finding.perMonth;
        }
        case "biggest": {
            return finding.amount;
        }
        case "steady": {
            return finding.rows.reduce((sum, row) => sum + row.spent, 0);
        }
        case "kept": {
            return finding.kept;
        }
        default: {
            return 0;
        }
    }
};

/** The sentences, figure and chip each finding reads as in the list and the detail panel. */
export function useFindingWords() {
    const { filters, ledger } = useDashboard();
    const { span } = filters;
    const copy = useIntlayer("dashboard-insights-overview").findings;
    const fmt = useInsightsFormat(ledger);
    const categoryName = useCategoryName();
    const nameOf = (categoryId: string) => {
        const category = ledger.categories.get(categoryId) ?? ledger.budgetTargets.get(categoryId);
        return category ? categoryName(category) : "";
    };

    const titleOf = (finding: Finding): string => {
        switch (finding.kind) {
            case "overBudget": {
                return copy.over.title({
                    category: nameOf(finding.categoryId),
                    limit: fmt.whole(finding.budget.effectiveLimit),
                }).value;
            }
            case "versus": {
                return (finding.under ? copy.versus.under : copy.versus.over)({ category: nameOf(finding.categoryId) })
                    .value;
            }
            case "pace": {
                return (finding.percent > 0 ? copy.pace.more : copy.pace.less).value;
            }
            case "subscriptions": {
                return (finding.count === 1 ? copy.subscriptions.one : copy.subscriptions.many)({
                    amount: fmt.amount(finding.perMonth),
                    count: String(finding.count),
                }).value;
            }
            case "biggest": {
                return finding.name === ""
                    ? copy.biggest.unnamed({ amount: fmt.amount(finding.amount) }).value
                    : copy.biggest.title({ name: finding.name }).value;
            }
            case "steady": {
                if (finding.rows.length === 1) {
                    return copy.steady.one.value;
                }
                return copy.steady.many({ count: String(finding.rows.length) }).value;
            }
            case "kept": {
                if (finding.kept < 0) {
                    return copy.kept.short({ amount: fmt.amount(-finding.kept) }).value;
                }
                return copy.kept.title({ percent: String(Math.round(finding.share * PERCENT)) }).value;
            }
            default: {
                return "";
            }
        }
    };

    const detailOf = (finding: Finding): string => {
        switch (finding.kind) {
            case "overBudget": {
                return copy.over.detail({
                    amount: fmt.amount(-finding.budget.remaining),
                    limit: fmt.whole(finding.budget.effectiveLimit),
                    spent: fmt.amount(finding.budget.spent),
                }).value;
            }
            case "versus": {
                return copy.versus.detail({ spent: fmt.amount(finding.spent), usual: fmt.whole(finding.usual) }).value;
            }
            case "pace": {
                return (finding.closed ? copy.pace.detail : copy.pace.detailOpen)({
                    period: fmt.spanShort(span),
                    spent: fmt.amount(finding.spent),
                    usual: fmt.amount(finding.usual),
                }).value;
            }
            case "subscriptions": {
                if (finding.next === null) {
                    return copy.subscriptions.detailNoNext({ amount: fmt.whole(finding.perYear) }).value;
                }
                return copy.subscriptions.detail({
                    amount: fmt.whole(finding.perYear),
                    date: fmt.date(finding.next.nextCharge),
                    name: finding.next.note,
                }).value;
            }
            case "biggest": {
                return copy.biggest.detail({
                    amount: fmt.amount(finding.amount),
                    category: nameOf(finding.categoryId),
                    date: fmt.date(finding.day),
                }).value;
            }
            case "steady": {
                return copy.steady.detail.value;
            }
            case "kept": {
                return copy.kept.detail({ amount: fmt.amount(finding.kept), income: fmt.amount(finding.income) }).value;
            }
            default: {
                return "";
            }
        }
    };

    const chipOf = (finding: Finding): FindingChip => {
        switch (finding.kind) {
            case "overBudget": {
                return { text: fmt.signed(-finding.budget.remaining), tone: "bad" };
            }
            case "versus": {
                const ratio = (finding.spent - finding.usual) / finding.usual;
                return { text: percentText(ratio), tone: ratio > 0 ? "bad" : "good" };
            }
            case "pace": {
                return { text: percentText(finding.percent), tone: finding.percent > 0 ? "bad" : "good" };
            }
            case "subscriptions": {
                return { text: copy.perMonth({ amount: fmt.amount(finding.perMonth) }).value, tone: "flat" };
            }
            case "biggest": {
                return { text: fmt.amount(finding.amount), tone: "flat" };
            }
            case "steady": {
                return { text: copy.steady.chip.value, tone: "flat" };
            }
            case "kept": {
                return { text: fmt.signed(finding.kept), tone: finding.kept < 0 ? "bad" : "good" };
            }
            default: {
                return { text: "", tone: "flat" };
            }
        }
    };

    return { amountOf, chipOf, detailOf, nameOf, titleOf };
}

export type FindingWords = ReturnType<typeof useFindingWords>;
