import { merchantKey } from "@outlayr/money/merchant-key";

import { UNCATEGORIZED_ID, round, rowsBetween, total } from "../../../../lib/dashboard-series-ledger";
import type { Ledger, LedgerRow, Scope } from "../../../../lib/dashboard-series-ledger";
import { periodOf, shiftPeriodKey } from "../../../../lib/dashboard-series-period";
import type { Period } from "../../../../lib/dashboard-series-period";
import { addDays } from "../../../../lib/ledger";
import { OTHER_ID, UNTAGGED_ID } from "../heat";
import type { TagBooks } from "../reports/model";

export { OTHER_ID, UNTAGGED_ID } from "../heat";

export const DIMENSIONS = ["category", "subcategory", "merchant", "tag"] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const METRICS = ["spent", "income", "net"] as const;
export type Metric = (typeof METRICS)[number];

/** The spans the table and chart read, the selected one last. */
export const HEAT_COLUMNS = 5;
/** The spans the usual is averaged over, before the selected one. */
export const USUAL_COLUMNS = 3;
/** The groups the table names before folding the rest into one row. */
export const HEAT_ROWS = 8;

const CAP_HEADROOM = 1.1;
const CAP_STEP = 20;
const OUTLIER_RATIO = 2;

export interface Group {
    amount: number;
    /** The top category the group sits in, or the one a merchant spends most in. */
    categoryId: string;
    color: string;
    count: number;
    id: string;
    name: string;
    /** The category's name beside a subcategory. */
    parent: string | null;
}

export interface Flow {
    row: LedgerRow;
    value: number;
}

const signed = (metric: Metric, row: LedgerRow) => (metric === "net" && !row.income ? -row.amount : row.amount);

/** The rows a metric reads, from `from` through `to`: spending, income, or both with spending negative. */
export function flowsOf(
    ledger: Ledger,
    scope: Scope,
    metric: Metric,
    from: string,
    to: string,
    category: string | null
): Flow[] {
    const kinds = metric === "net" ? [false, true] : [metric === "income"];
    return kinds
        .flatMap((income) => rowsBetween(ledger, scope, from, to, income))
        .filter((row) => category === null || row.topId === category)
        .map((row) => ({ row, value: signed(metric, row) }));
}

const sum = (ledger: Ledger, flows: readonly Flow[]) =>
    total(
        ledger,
        flows.map(({ value }) => ({ amount: value }))
    );

const categoryOf = (ledger: Ledger, id: string) => ledger.categories.get(id) ?? ledger.categories.get(UNCATEGORIZED_ID);

function categoryNames(ledger: Ledger) {
    return new Map(ledger.books.categories.map((row) => [row.localId, row.name]));
}

interface Keyed {
    categoryId: string;
    key: string;
    name: string;
    parent: string | null;
}

type KeyOf = (row: LedgerRow) => Keyed;

function keyerFor(ledger: Ledger, dimension: Exclude<Dimension, "tag">): KeyOf {
    const names = categoryNames(ledger);
    return (row) => {
        const top = categoryOf(ledger, row.topId);
        if (dimension === "category") {
            return { categoryId: row.topId, key: row.topId, name: top?.name ?? "", parent: null };
        }
        if (dimension === "subcategory") {
            const own = row.categoryId === null ? undefined : names.get(row.categoryId);
            return {
                categoryId: row.topId,
                key: row.categoryId ?? UNCATEGORIZED_ID,
                name: own ?? top?.name ?? "",
                parent: row.parentId === null ? null : (top?.name ?? null),
            };
        }
        const merchant = merchantKey(row.note);
        return {
            categoryId: row.topId,
            key: merchant === "" ? `${UNCATEGORIZED_ID}:${row.topId}` : merchant,
            name: row.note.trim() || top?.name || "",
            parent: null,
        };
    };
}

/** Flows folded into groups, the largest first. A merchant takes the colour of the category it spends most in. */
export function groupFlows(ledger: Ledger, flows: readonly Flow[], keyOf: KeyOf): Group[] {
    const byKey = Map.groupBy(flows, ({ row }) => keyOf(row).key);
    return [...byKey.values()]
        .map((members): Group => {
            const [first] = members;
            const head = first ? keyOf(first.row) : undefined;
            const byCategory = new Map<string, number>();
            for (const { row, value } of members) {
                byCategory.set(row.topId, (byCategory.get(row.topId) ?? 0) + Math.abs(value));
            }
            const lead =
                [...byCategory].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? head?.categoryId ?? UNCATEGORIZED_ID;
            const category = categoryOf(ledger, lead);
            return {
                amount: sum(ledger, members),
                categoryId: lead,
                color: category?.color ?? "",
                count: members.length,
                id: head?.key ?? "",
                name: head?.name ?? "",
                parent: head?.parent ?? null,
            };
        })
        .toSorted((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || a.name.localeCompare(b.name));
}

export interface TagGroup extends Group {
    sortOrder: number;
}

const TINT_RAMP = [100, 62, 34];
const TINT_FLOOR = 20;

/** A tag's own colour, or the app tint stepped down by rank. */
export const tagColor = (color: string | null, rank: number) =>
    color ??
    `color-mix(in oklab, var(--color-app-tint) ${Math.max(TINT_RAMP[rank] ?? TINT_FLOOR, TINT_FLOOR)}%, var(--color-muted))`;

export interface TagSplit {
    byTag: Map<string, Flow[]>;
    /** Rows with no tag. */
    untagged: Flow[];
    groups: TagGroup[];
    tagged: Flow[];
}

/** Flows split by tag. An entry with two tags is in both groups and counted once as tagged. */
export function splitByTag(ledger: Ledger, flows: readonly Flow[], { links, tags }: TagBooks): TagSplit {
    const live = new Set(tags.filter((tag) => tag.deletedAt === null).map((tag) => tag.localId));
    const tagsOf = new Map<string, string[]>();
    for (const { deletedAt, tagId, transactionId } of links) {
        if (deletedAt !== null || !live.has(tagId)) {
            continue;
        }
        const same = tagsOf.get(transactionId);
        if (same) {
            same.push(tagId);
        } else {
            tagsOf.set(transactionId, [tagId]);
        }
    }
    const byTag = new Map<string, Flow[]>();
    const tagged: Flow[] = [];
    const untagged: Flow[] = [];
    for (const flow of flows) {
        const own = tagsOf.get(flow.row.id) ?? [];
        if (own.length === 0) {
            untagged.push(flow);
            continue;
        }
        tagged.push(flow);
        for (const id of new Set(own)) {
            byTag.set(id, [...(byTag.get(id) ?? []), flow]);
        }
    }
    const groups = tags
        .flatMap((tag): TagGroup[] => {
            const members = byTag.get(tag.localId);
            if (!members) {
                return [];
            }
            return [
                {
                    amount: sum(ledger, members),
                    categoryId: UNCATEGORIZED_ID,
                    color: "",
                    count: members.length,
                    id: tag.localId,
                    name: tag.name,
                    parent: null,
                    sortOrder: tag.sortOrder,
                },
            ];
        })
        .toSorted((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || a.sortOrder - b.sortOrder);
    return {
        byTag,
        groups: groups.map((group, rank) => ({
            ...group,
            color: tagColor(tags.find((tag) => tag.localId === group.id)?.color ?? null, rank),
        })),
        tagged,
        untagged,
    };
}

const firstDayOf = (ledger: Ledger) =>
    ledger.rows.reduce((first, row) => (row.day < first ? row.day : first), ledger.today);

/** The last `count` spans of the selected span's kind, the selected span itself last. */
export function spanColumnsOf(ledger: Pick<Ledger, "firstDayOfMonth">, span: Period, count: number): Period[] {
    return Array.from({ length: count }, (_, index) =>
        index === count - 1 ? span : periodOf(shiftPeriodKey(span.key, index + 1 - count), ledger.firstDayOfMonth)
    );
}

function priorColumnsOf(ledger: Pick<Ledger, "firstDayOfMonth">, span: Period, count: number): Period[] {
    return Array.from({ length: count }, (_, index) =>
        periodOf(shiftPeriodKey(span.key, -(index + 1)), ledger.firstDayOfMonth)
    );
}

export interface HeatRow extends Group {
    /** This row's share of the selected span's total, 0 to 1. */
    share: number;
    /** The average of the three spans before the selected one, or null when the ledger is younger. */
    usual: number | null;
    values: (number | null)[];
    versus: number | null;
}

export interface HeatMatrix {
    /** How many entries each span holds, the selected one last. */
    counts: number[];
    columns: Period[];
    rows: HeatRow[];
    /** The sum of each span's entries, the selected one last. */
    totals: number[];
    /** The average total of the three spans before the selected one, or null when the ledger is younger. */
    usualTotal: number | null;
}

interface Column {
    count: number;
    groups: Map<string, Group>;
    total: number;
}

interface Amounts {
    count: number;
    map: Map<string, number>;
    total: number;
}

const toAmounts = (column: Column): Amounts => ({
    count: column.count,
    map: new Map([...column.groups].map(([id, group]) => [id, group.amount])),
    total: column.total,
});

function columnOf(
    ledger: Ledger,
    scope: Scope,
    metric: Metric,
    category: string | null,
    keyOf: KeyOf,
    column: Period
): Column {
    const last = ledger.today < column.to ? ledger.today : column.to;
    const flows = flowsOf(ledger, scope, metric, column.from, last, category);
    const groups = new Map(groupFlows(ledger, flows, keyOf).map((group) => [group.id, group]));
    return { count: flows.length, groups, total: sum(ledger, flows) };
}

const bySize = (a: Group, b: Group) => Math.abs(b.amount) - Math.abs(a.amount) || a.name.localeCompare(b.name);

const averageOf = (values: readonly number[]) => values.reduce((all, value) => all + value, 0) / values.length;

function rowOf(ledger: Ledger, group: Group, columns: readonly Amounts[], usual: readonly Amounts[] | null): HeatRow {
    const values = columns.map((column) => round(ledger, column.map.get(group.id) ?? 0));
    const usualValue =
        usual === null ? null : round(ledger, averageOf(usual.map((column) => column.map.get(group.id) ?? 0)));
    const current = values.at(-1) ?? 0;
    const columnTotal = columns.at(-1)?.total ?? 0;
    return {
        ...group,
        share: columnTotal === 0 ? 0 : Math.abs(current) / Math.abs(columnTotal),
        usual: usualValue,
        values,
        versus: usualValue === null ? null : round(ledger, current - usualValue),
    };
}

const tailOf = (column: Amounts, named: ReadonlySet<string>) =>
    [...column.map].filter(([id]) => !named.has(id)).reduce((all, [, amount]) => all + amount, 0);

function tailRow(
    ledger: Ledger,
    columns: readonly Amounts[],
    usual: readonly Amounts[] | null,
    named: ReadonlySet<string>
): HeatRow {
    const values = columns.map((column) => round(ledger, tailOf(column, named)));
    const usualValue = usual === null ? null : round(ledger, averageOf(usual.map((column) => tailOf(column, named))));
    const current = values.at(-1) ?? 0;
    const columnTotal = columns.at(-1)?.total ?? 0;
    return {
        amount: current,
        categoryId: UNCATEGORIZED_ID,
        color: "",
        count: 0,
        id: OTHER_ID,
        name: "",
        parent: null,
        share: columnTotal === 0 ? 0 : Math.abs(current) / Math.abs(columnTotal),
        usual: usualValue,
        values,
        versus: usualValue === null ? null : round(ledger, current - usualValue),
    };
}

function usualColumnsOf(
    ledger: Ledger,
    scope: Scope,
    span: Period,
    metric: Metric,
    category: string | null,
    keyOf: KeyOf
): Amounts[] | null {
    const columns = priorColumnsOf(ledger, span, USUAL_COLUMNS);
    if (columns.some((column) => column.from < firstDayOf(ledger))) {
        return null;
    }
    return columns.map((column) => toAmounts(columnOf(ledger, scope, metric, category, keyOf, column)));
}

export interface HeatQuery {
    category: string | null;
    dimension: Exclude<Dimension, "tag">;
    metric: Metric;
}

/** The dimension's groups across the last spans, the largest of them named and the rest folded into one row. */
export function heatOf(ledger: Ledger, scope: Scope, span: Period, query: HeatQuery): HeatMatrix {
    const { category, dimension, metric } = query;
    const keyOf = keyerFor(ledger, dimension);
    const columns = spanColumnsOf(ledger, span, HEAT_COLUMNS);
    const built = columns.map((column) => columnOf(ledger, scope, metric, category, keyOf, column));
    const amounts = built.map(toAmounts);
    const usual = usualColumnsOf(ledger, scope, span, metric, category, keyOf);
    const here = built.at(-1)?.groups ?? new Map<string, Group>();
    const ranked = [...here.values()].toSorted(bySize);
    const top = ranked.slice(0, HEAT_ROWS);
    const named = new Set(top.map((group) => group.id));
    const rows = top.map((group) => rowOf(ledger, group, amounts, usual));
    if (ranked.length > HEAT_ROWS) {
        rows.push(tailRow(ledger, amounts, usual, named));
    }
    return {
        columns,
        counts: built.map((column) => column.count),
        rows,
        totals: built.map((column) => column.total),
        usualTotal: usual === null ? null : round(ledger, averageOf(usual.map((column) => column.total))),
    };
}

/** The tags across the last spans, with the entries that carry none as their own row. */
export function tagHeatOf(
    ledger: Ledger,
    scope: Scope,
    span: Period,
    query: Omit<HeatQuery, "dimension">,
    tags: TagBooks
): HeatMatrix {
    const { category, metric } = query;
    const columnOfTags = (column: Period): Column => {
        const last = ledger.today < column.to ? ledger.today : column.to;
        const flows = flowsOf(ledger, scope, metric, column.from, last, category);
        const split = splitByTag(ledger, flows, tags);
        const groups = new Map<string, Group>(split.groups.map((group) => [group.id, group]));
        groups.set(UNTAGGED_ID, {
            amount: sum(ledger, split.untagged),
            categoryId: UNCATEGORIZED_ID,
            color: "",
            count: split.untagged.length,
            id: UNTAGGED_ID,
            name: "",
            parent: null,
        });
        return { count: flows.length, groups, total: sum(ledger, flows) };
    };
    const columns = spanColumnsOf(ledger, span, HEAT_COLUMNS);
    const built = columns.map(columnOfTags);
    const amounts = built.map(toAmounts);
    const prior = priorColumnsOf(ledger, span, USUAL_COLUMNS);
    const usual = prior.some((column) => column.from < firstDayOf(ledger))
        ? null
        : prior.map(columnOfTags).map(toAmounts);
    const here = built.at(-1)?.groups ?? new Map<string, Group>();
    const ranked = [...here.values()].filter((group) => group.id !== UNTAGGED_ID).toSorted(bySize);
    const top = ranked.slice(0, HEAT_ROWS);
    const named = new Set(top.map((group) => group.id));
    const rows = top.map((group) => rowOf(ledger, group, amounts, usual));
    if (ranked.length > HEAT_ROWS) {
        rows.push(tailRow(ledger, amounts, usual, named));
    }
    const untagged = here.get(UNTAGGED_ID);
    if (untagged && amounts.some((column) => (column.map.get(UNTAGGED_ID) ?? 0) !== 0)) {
        rows.push(rowOf(ledger, untagged, amounts, usual));
    }
    return {
        columns,
        counts: built.map((column) => column.count),
        rows,
        totals: built.map((column) => column.total),
        usualTotal: usual === null ? null : round(ledger, averageOf(usual.map((column) => column.total))),
    };
}

export interface Axis {
    cap: number;
    clipped: boolean;
    ticks: number[];
}

const STEPS = [1, 2, 5];

/** A y-axis for bars. One bar far above the rest is cut off at the next round figure so the others stay readable. */
export function axisFor(totals: readonly number[]): Axis {
    const sorted = totals.map(Math.abs).toSorted((a, b) => b - a);
    const [top = 0, second = 0] = sorted;
    const clipped = second > 0 && top > second * OUTLIER_RATIO;
    const reach = clipped ? Math.ceil((second * CAP_HEADROOM) / CAP_STEP) * CAP_STEP : top;
    const cap = reach > 0 ? reach : CAP_STEP;
    const rough = cap / 2.5;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = (STEPS.find((each) => each * magnitude >= rough) ?? 10) * magnitude;
    const reachTick = clipped ? cap : Math.ceil(cap / step) * step;
    const full = Array.from({ length: Math.floor(reachTick / step + 1e-9) + 1 }, (_, index) => index * step);
    return { cap: reachTick, clipped, ticks: full };
}

export interface Weekly {
    label: { from: string; to: string };
    value: number;
}

/** One tag's spending in each week the span touches, the first and last cut to the span. */
export function weeksOf(ledger: Ledger, span: Period, flows: readonly Flow[], firstWeekday: number): Weekly[] {
    const out: Weekly[] = [];
    let { from } = span;
    while (from <= span.to) {
        const start = from;
        const weekday = new Date(`${from}T12:00:00Z`).getUTCDay();
        const untilEnd = (7 - ((weekday - (firstWeekday - 1) + 7) % 7)) % 7 || 7;
        const end = addDays(start, untilEnd - 1);
        const to = end < span.to ? end : span.to;
        out.push({
            label: { from: start, to },
            value: round(
                ledger,
                flows.filter(({ row }) => row.day >= start && row.day <= to).reduce((all, { value }) => all + value, 0)
            ),
        });
        from = addDays(to, 1);
    }
    return out;
}
