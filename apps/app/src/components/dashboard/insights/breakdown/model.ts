import { merchantKey } from "@outlayr/money/merchant-key";

import {
    UNCATEGORIZED_ID,
    foldParts,
    partsBetween,
    round,
    rowsBetween,
    total,
} from "../../../../lib/dashboard-series-ledger";
import type { Ledger, LedgerRow, Scope } from "../../../../lib/dashboard-series-ledger";
import { periodOf, shiftPeriodKey } from "../../../../lib/dashboard-series-period";
import type { Period } from "../../../../lib/dashboard-series-period";
import { addDays } from "../../../../lib/ledger";
import { OTHER_ID, UNTAGGED_ID } from "../heat";
import type { TagBooks } from "../reports/model";
import type { Dimension, Metric } from "./options";

export { OTHER_ID, UNTAGGED_ID } from "../heat";

/** The spans the table and chart read, the selected one last. */
export const HEAT_COLUMNS = 5;
/** The spans the usual is averaged over, before the selected one. */
export const USUAL_COLUMNS = 3;
/** The groups the table names before folding the rest into one row. */
export const HEAT_ROWS = 8;

const CAP_STEP = 20;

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

/**
 * The rows a metric reads, from `from` through `to`: spending, income, or both with spending negative. One per entry,
 * or per part with `split`.
 */
export function flowsOf(
    ledger: Ledger,
    scope: Scope,
    metric: Metric,
    from: string,
    to: string,
    category: string | null,
    split = false
): Flow[] {
    const kinds = metric === "net" ? [false, true] : [metric === "income"];
    const read = split || category !== null ? partsBetween : rowsBetween;
    const rows = kinds
        .flatMap((income) => read(ledger, scope, from, to, income))
        .filter((row) => category === null || row.topId === category);
    return (split ? rows : foldParts(rows)).map((row) => ({ row, value: signed(metric, row) }));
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
function groupFlows(ledger: Ledger, flows: readonly Flow[], keyOf: KeyOf): Group[] {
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
                count: new Set(members.map(({ row }) => row.id)).size,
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
                    count: new Set(members.map(({ row }) => row.id)).size,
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
function spanColumnsOf(ledger: Pick<Ledger, "firstDayOfMonth">, span: Period, count: number): Period[] {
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
    /** The sum of the groups' net sizes, so a net metric divides by the groups rather than their transactions. */
    absolute: number;
    count: number;
    groups: Map<string, Group>;
    total: number;
}

interface Amounts {
    absolute: number;
    count: number;
    map: Map<string, number>;
    total: number;
}

const toAmounts = (column: Column): Amounts => ({
    absolute: column.absolute,
    count: column.count,
    map: new Map([...column.groups].map(([id, group]) => [id, group.amount])),
    total: column.total,
});

type FlowsBetween = (from: string, to: string) => Flow[];

const groupAbsOf = (groups: ReadonlyMap<string, Group>) =>
    [...groups.values()].reduce((all, group) => all + Math.abs(group.amount), 0);

function columnOf(ledger: Ledger, keyOf: KeyOf, flowsBetween: FlowsBetween, column: Period): Column {
    const last = ledger.today < column.to ? ledger.today : column.to;
    const flows = flowsBetween(column.from, last);
    const groups = new Map(groupFlows(ledger, flows, keyOf).map((group) => [group.id, group]));
    return {
        absolute: groupAbsOf(groups),
        count: new Set(flows.map(({ row }) => row.id)).size,
        groups,
        total: sum(ledger, flows),
    };
}

/** The groups of every displayed span, the biggest over all of them first, named by the latest span that held one. */
function rankedAcross(columns: readonly Column[]): Group[] {
    const weights = new Map<string, number>();
    const seen = new Map<string, Group>();
    for (const column of columns) {
        for (const [id, group] of column.groups) {
            weights.set(id, (weights.get(id) ?? 0) + Math.abs(group.amount));
            seen.set(id, group);
        }
    }
    return [...weights]
        .toSorted((a, b) => b[1] - a[1] || (seen.get(a[0])?.name ?? "").localeCompare(seen.get(b[0])?.name ?? ""))
        .flatMap(([id]) => {
            const group = seen.get(id);
            return group ? [group] : [];
        });
}

const averageOf = (values: readonly number[]) => values.reduce((all, value) => all + value, 0) / values.length;

/** What a row's share divides by: net sizes add up, where a net total can be small or cross zero. */
const shareBaseOf = (column: Amounts | undefined, metric: Metric) => {
    if (column === undefined) {
        return 0;
    }
    return metric === "net" ? column.absolute : Math.abs(column.total);
};

const OTHER_GROUP: Group = {
    amount: 0,
    categoryId: UNCATEGORIZED_ID,
    color: "",
    count: 0,
    id: OTHER_ID,
    name: "",
    parent: null,
};

function heatRowOf(
    ledger: Ledger,
    group: Group,
    values: number[],
    usualValues: readonly number[] | null,
    base: number
): HeatRow {
    const usual = usualValues === null ? null : round(ledger, averageOf(usualValues));
    const current = values.at(-1) ?? 0;
    return {
        ...group,
        share: base === 0 ? 0 : Math.abs(current) / base,
        usual,
        values,
        versus: usual === null ? null : round(ledger, current - usual),
    };
}

function rowOf(
    ledger: Ledger,
    group: Group,
    columns: readonly Amounts[],
    usual: readonly Amounts[] | null,
    base: number
): HeatRow {
    const values = columns.map((column) => round(ledger, column.map.get(group.id) ?? 0));
    const usualValues = usual === null ? null : usual.map((column) => column.map.get(group.id) ?? 0);
    return heatRowOf(ledger, group, values, usualValues, base);
}

const tailOf = (column: Amounts, named: ReadonlySet<string>) =>
    [...column.map].filter(([id]) => !named.has(id)).reduce((all, [, amount]) => all + amount, 0);

function tailRow(
    ledger: Ledger,
    columns: readonly Amounts[],
    usual: readonly Amounts[] | null,
    named: ReadonlySet<string>,
    base: number
): HeatRow {
    const values = columns.map((column) => round(ledger, tailOf(column, named)));
    const usualValues = usual === null ? null : usual.map((column) => tailOf(column, named));
    return heatRowOf(ledger, { ...OTHER_GROUP, amount: values.at(-1) ?? 0 }, values, usualValues, base);
}

/** Whether a span holds a group the named rows leave out, which the Other row has to pick up. */
const unnamedIn = (columns: readonly Amounts[], named: ReadonlySet<string>) =>
    columns.some((column) => [...column.map.keys()].some((id) => !named.has(id)));

function usualOf(ledger: Ledger, span: Period, keyOf: KeyOf, flowsBetween: FlowsBetween): Amounts[] | null {
    const columns = priorColumnsOf(ledger, span, USUAL_COLUMNS);
    if (columns.some((column) => column.from < firstDayOf(ledger))) {
        return null;
    }
    return columns.map((column) => toAmounts(columnOf(ledger, keyOf, flowsBetween, column)));
}

/** The flows folded into groups across the last spans, the largest of them named and the rest in one row. */
function matrixOf(ledger: Ledger, span: Period, metric: Metric, keyOf: KeyOf, flowsBetween: FlowsBetween): HeatMatrix {
    const columns = spanColumnsOf(ledger, span, HEAT_COLUMNS);
    const built = columns.map((column) => columnOf(ledger, keyOf, flowsBetween, column));
    const amounts = built.map(toAmounts);
    const usual = usualOf(ledger, span, keyOf, flowsBetween);
    const base = shareBaseOf(amounts.at(-1), metric);
    const top = rankedAcross(built).slice(0, HEAT_ROWS);
    const named = new Set(top.map((group) => group.id));
    const rows = top.map((group) => rowOf(ledger, group, amounts, usual, base));
    // A group that only lived in an earlier span still has to reach Other, or that column misses it.
    if (unnamedIn(amounts, named)) {
        rows.push(tailRow(ledger, amounts, usual, named, base));
    }
    return {
        columns,
        counts: built.map((column) => column.count),
        rows,
        totals: built.map((column) => column.total),
        usualTotal: usual === null ? null : round(ledger, averageOf(usual.map((column) => column.total))),
    };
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
    return matrixOf(ledger, span, metric, keyOf, (from, to) =>
        flowsOf(ledger, scope, metric, from, to, category, dimension !== "merchant")
    );
}

interface TagColumn extends Column {
    split: TagSplit;
}

function tagColumnOf(
    ledger: Ledger,
    scope: Scope,
    metric: Metric,
    category: string | null,
    tags: TagBooks,
    column: Period
): TagColumn {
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
    return {
        absolute: groupAbsOf(groups),
        count: new Set(flows.map(({ row }) => row.id)).size,
        groups,
        split,
        total: sum(ledger, flows),
    };
}

/** The entries linked to a tag the named rows leave out, each counted once however many of its tags are folded. */
function foldedFlows(column: TagColumn, named: ReadonlySet<string>): Flow[] {
    const seen = new Set<string>();
    const folded: Flow[] = [];
    for (const [tagId, members] of column.split.byTag) {
        if (named.has(tagId)) {
            continue;
        }
        for (const flow of members) {
            if (seen.has(flow.row.id)) {
                continue;
            }
            seen.add(flow.row.id);
            folded.push(flow);
        }
    }
    return folded;
}

function foldedRow(
    ledger: Ledger,
    columns: readonly TagColumn[],
    usual: readonly TagColumn[] | null,
    named: ReadonlySet<string>,
    base: number
): HeatRow {
    const values = columns.map((column) => round(ledger, sum(ledger, foldedFlows(column, named))));
    const usualValues = usual === null ? null : usual.map((column) => sum(ledger, foldedFlows(column, named)));
    return heatRowOf(ledger, { ...OTHER_GROUP, amount: values.at(-1) ?? 0 }, values, usualValues, base);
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
    const build = (column: Period) => tagColumnOf(ledger, scope, metric, category, tags, column);
    const columns = spanColumnsOf(ledger, span, HEAT_COLUMNS);
    const built = columns.map(build);
    const amounts = built.map(toAmounts);
    const prior = priorColumnsOf(ledger, span, USUAL_COLUMNS);
    const usual = prior.some((column) => column.from < firstDayOf(ledger)) ? null : prior.map(build);
    const usualAmounts = usual?.map(toAmounts) ?? null;
    const here = built.at(-1)?.groups ?? new Map<string, Group>();
    const top = rankedAcross(built)
        .filter((group) => group.id !== UNTAGGED_ID)
        .slice(0, HEAT_ROWS);
    const named = new Set(top.map((group) => group.id));
    const last = built.at(-1);
    // Tag rows overlap, so a net share is taken over the rows shown, with Other counted once.
    const shown = last === undefined ? [] : [...named, UNTAGGED_ID].map((id) => last.groups.get(id)?.amount ?? 0);
    const folded = last === undefined ? 0 : sum(ledger, foldedFlows(last, named));
    const base =
        metric === "net"
            ? [...shown, folded].reduce((size, amount) => size + Math.abs(amount), 0)
            : shareBaseOf(amounts.at(-1), metric);
    const rows = top.map((group) => rowOf(ledger, group, amounts, usualAmounts, base));
    if (built.some((column) => foldedFlows(column, named).length > 0)) {
        rows.push(foldedRow(ledger, built, usual, named, base));
    }
    const untagged = here.get(UNTAGGED_ID);
    if (untagged && amounts.some((column) => (column.map.get(UNTAGGED_ID) ?? 0) !== 0)) {
        rows.push(rowOf(ledger, untagged, amounts, usualAmounts, base));
    }
    return {
        columns,
        counts: built.map((column) => column.count),
        rows,
        totals: built.map((column) => column.total),
        usualTotal: usual === null ? null : round(ledger, averageOf(usual.map((column) => column.total))),
    };
}

/** The entries carrying any tag in each span, each counted once, for the one-series chart of the tag view. */
export function taggedTotalsOf(
    ledger: Ledger,
    scope: Scope,
    span: Period,
    query: Omit<HeatQuery, "dimension">,
    tags: TagBooks
): number[] {
    const { category, metric } = query;
    return spanColumnsOf(ledger, span, HEAT_COLUMNS).map((column) => {
        const last = ledger.today < column.to ? ledger.today : column.to;
        const flows = flowsOf(ledger, scope, metric, column.from, last, category);
        return sum(ledger, splitByTag(ledger, flows, tags).tagged);
    });
}

/** The categories of the entries carrying one tag, for the pivot that opens from a tag row. */
export function tagCategoryHeatOf(
    ledger: Ledger,
    scope: Scope,
    span: Period,
    query: Omit<HeatQuery, "dimension"> & { tag: string },
    tags: TagBooks
): HeatMatrix {
    const { category, metric, tag } = query;
    const keyOf = keyerFor(ledger, "category");
    return matrixOf(ledger, span, metric, keyOf, (from, to) => {
        const flows = splitByTag(ledger, flowsOf(ledger, scope, metric, from, to, category, true), tags);
        return flows.byTag.get(tag) ?? [];
    });
}

export interface Axis {
    cap: number;
    ticks: number[];
}

const STEPS = [1, 2, 5];

/** A y-axis for bars: the round step and ceiling that cover the tallest one. */
export function axisFor(totals: readonly number[]): Axis {
    const top = Math.max(...totals.map(Math.abs), 0);
    const rough = (top > 0 ? top : CAP_STEP) / 2.5;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = (STEPS.find((each) => each * magnitude >= rough) ?? 10) * magnitude;
    const cap = Math.max(Math.ceil(top / step) * step, step);
    const ticks = Array.from({ length: Math.floor(cap / step + 1e-9) + 1 }, (_, index) => index * step);
    return { cap, ticks };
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
