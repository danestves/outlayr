import type { CategoryBudget } from "../../../../lib/dashboard-series";
import { partsBetween, round, rowsBetween, total } from "../../../../lib/dashboard-series-ledger";
import type { Ledger, LedgerRow, Scope } from "../../../../lib/dashboard-series-ledger";
import type { Period } from "../../../../lib/dashboard-series-period";
import { standouts } from "../answers";
import type { Usual } from "../answers";
import type { Pace, PacePoint, Subscriptions } from "./model";

const QUIET_BAND = 0.03;

export interface FindingBase {
    /** Stable across periods, so a link can name it. */
    id: string;
    impact: number;
}

export interface OverBudgetFinding extends FindingBase {
    budget: CategoryBudget;
    categoryId: string;
    kind: "overBudget";
}

export interface VersusFinding extends FindingBase {
    categoryId: string;
    kind: "versus";
    spent: number;
    under: boolean;
    usual: number;
}

export interface PaceFinding extends FindingBase {
    closed: boolean;
    kind: "pace";
    percent: number;
    points: PacePoint[];
    spent: number;
    usual: number;
}

export interface SubscriptionsFinding extends FindingBase {
    charges: Subscriptions["charges"];
    count: number;
    kind: "subscriptions";
    next: Subscriptions["next"];
    perMonth: number;
    perYear: number;
}

export interface DaySpend {
    day: string;
    spent: number;
}

export interface BiggestFinding extends FindingBase {
    amount: number;
    categoryId: string;
    day: string;
    days: readonly DaySpend[];
    entryId: string;
    kind: "biggest";
    name: string;
}

export interface SteadyRow {
    categoryId: string;
    delta: number;
    spent: number;
    usual: number;
}

export interface SteadyFinding extends FindingBase {
    compared: number;
    kind: "steady";
    rows: readonly SteadyRow[];
}

export interface KeptFinding extends FindingBase {
    income: number;
    kept: number;
    kind: "kept";
    share: number;
}

export type Finding =
    | OverBudgetFinding
    | VersusFinding
    | PaceFinding
    | SubscriptionsFinding
    | BiggestFinding
    | SteadyFinding
    | KeptFinding;

export type FindingKind = Finding["kind"];

export interface PaceBand {
    spent: number;
    usual: number;
}

export interface FindingsReport {
    findings: Finding[];
    /** The numbers behind the quiet row, when the period has one. */
    pace: PaceBand | null;
    quiet: boolean;
}

export interface FindingsRequest {
    budgets: ReadonlyMap<string, CategoryBudget>;
    incomeTracking: boolean;
    ledger: Ledger;
    pace: Pace;
    period: Period;
    scope: Scope;
    subscriptions: Subscriptions;
    usual: Usual | null;
}

const percentOf = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

const largestExpense = (rows: readonly LedgerRow[]) =>
    rows.reduce<LedgerRow | null>((top, row) => (top === null || row.amount > top.amount ? row : top), null);

/** Largest first, after the purchase a finding names: its part in this category can be smaller than others. */
export function entriesRanked(finding: Finding, rows: readonly LedgerRow[]): LedgerRow[] {
    const named = (row: LedgerRow) => Number(finding.kind === "biggest" && finding.entryId === row.id);
    return rows.toSorted((a, b) => named(b) - named(a) || b.amount - a.amount);
}

function daysOf(ledger: Ledger, rows: readonly LedgerRow[]): DaySpend[] {
    const sums = new Map<string, number>();
    for (const row of rows) {
        sums.set(row.day, (sums.get(row.day) ?? 0) + row.amount);
    }
    return [...sums]
        .map(([day, spent]) => ({ day, spent: round(ledger, spent) }))
        .toSorted((a, b) => a.day.localeCompare(b.day));
}

/**
 * Every finding the Overview can rank, along with whether the period was quiet.
 * A usual that could not be told waits for three earlier periods, so those findings stay out.
 */
export function findingsOf({
    budgets,
    incomeTracking,
    ledger,
    pace,
    period,
    scope,
    subscriptions,
    usual,
}: FindingsRequest): FindingsReport {
    const closed = period.to < ledger.today;
    const through = closed ? period.to : ledger.today;
    const findings: Finding[] = [];

    // Under usual means little while the period runs: a bill due later (rent) reads as $0.
    for (const card of standouts(ledger, period, scope, budgets, usual, { skipUnder: !closed })) {
        if (card.kind === "overBudget") {
            findings.push({
                budget: card.budget,
                categoryId: card.categoryId,
                id: `over:${card.categoryId}`,
                impact: card.impact,
                kind: "overBudget",
            });
        } else {
            findings.push({
                categoryId: card.categoryId,
                id: `versus:${card.categoryId}`,
                impact: card.impact,
                kind: "versus",
                spent: card.under ? card.usual - card.gap : card.usual + card.gap,
                under: card.under,
                usual: card.usual,
            });
        }
    }

    const baseline = usual === null ? null : ((closed ? usual.total : pace.usualByNow) ?? usual.total);
    const band = baseline !== null && baseline > 0 ? pace.spent - baseline : null;
    const percent = band !== null && baseline !== null ? percentOf(band, baseline) : null;
    const within = percent !== null && Math.abs(percent) <= QUIET_BAND;
    if (!within && percent !== null && baseline !== null) {
        findings.push({
            closed,
            id: "pace",
            impact: Math.abs(band ?? 0),
            kind: "pace",
            percent,
            points: pace.points,
            spent: pace.spent,
            usual: baseline,
        });
    }

    if (subscriptions.charges.length > 0 && subscriptions.perMonth > 0) {
        findings.push({
            charges: subscriptions.charges,
            count: subscriptions.charges.length,
            id: "subscriptions",
            impact: subscriptions.perMonth,
            kind: "subscriptions",
            next: subscriptions.next,
            perMonth: subscriptions.perMonth,
            perYear: subscriptions.perYear,
        });
    }

    const expenses = rowsBetween(ledger, scope, period.from, through, false).filter((row) => row.amount > 0);
    const biggest = largestExpense(expenses);
    if (biggest !== null) {
        const parts = partsBetween(ledger, scope, period.from, through, false);
        const categorized = largestExpense(parts.filter((row) => row.id === biggest.id)) ?? biggest;
        findings.push({
            amount: biggest.amount,
            categoryId: categorized.topId,
            day: biggest.day,
            days: daysOf(
                ledger,
                parts.filter((row) => row.topId === categorized.topId || row.categoryId === categorized.topId)
            ),
            entryId: biggest.id,
            id: "biggest",
            impact: biggest.amount,
            kind: "biggest",
            name: biggest.note.trim(),
        });
    }

    if (usual !== null && closed) {
        const spent = new Map<string, number>();
        for (const row of partsBetween(ledger, scope, period.from, through, false)) {
            spent.set(row.topId, (spent.get(row.topId) ?? 0) + row.amount);
        }
        const compared = [...usual.byCategory].filter(
            ([categoryId, typical]) => typical > 0 && ledger.categories.has(categoryId)
        );
        const rows = compared
            .map(([categoryId, typical]): SteadyRow => {
                const now = round(ledger, spent.get(categoryId) ?? 0);
                return { categoryId, delta: percentOf(now - typical, typical), spent: now, usual: typical };
            })
            .filter((row) => row.spent > 0 && Math.abs(row.delta) <= QUIET_BAND)
            .toSorted((a, b) => b.spent - a.spent);
        if (rows.length > 0) {
            findings.push({ compared: compared.length, id: "steady", impact: 0, kind: "steady", rows });
        }
    }

    if (incomeTracking) {
        const income = total(ledger, rowsBetween(ledger, scope, period.from, through, true));
        if (income > 0) {
            findings.push({
                id: "kept",
                impact: 0,
                income,
                kept: round(ledger, income - pace.spent),
                kind: "kept",
                share: percentOf(income - pace.spent, income),
            });
        }
    }

    const ranked = findings.toSorted((a, b) => b.impact - a.impact);
    const actionable = ranked.some((finding) => finding.kind === "overBudget" || finding.kind === "versus");
    const quiet = usual !== null && baseline !== null && baseline > 0 && within && !actionable;
    return {
        findings: ranked,
        pace: quiet && baseline !== null ? { spent: pace.spent, usual: baseline } : null,
        quiet,
    };
}
