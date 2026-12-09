import type { Arrangement, Report } from "./model";
import type { Reading } from "./reading";

const AXIS_ROWS = 4;
const STEPS = [1, 2, 2.5, 5, 10];
const HEADROOM = 1.1;

/**
 * A y-axis ruled on round figures. `top` ends on a rule; `roomy` adds headroom in half
 * steps, so a tag above the highest point stays inside the plot.
 */
function axisOf(max: number) {
    if (max <= 0) {
        return { roomy: AXIS_ROWS, top: AXIS_ROWS };
    }
    const rough = max / AXIS_ROWS;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = (STEPS.find((each) => each * magnitude >= rough) ?? 10) * magnitude;
    const half = step / 2;
    return { roomy: Math.ceil((max * HEADROOM) / half) * half, top: Math.max(Math.ceil(max / step), 1) * step };
}

/** What the chart draws, as plain values: it hydrates in the browser, where the report's words are not loaded. */
export function chartOf({ definition, report, words }: { definition: Arrangement; report: Report; words: Reading }) {
    const { copy } = words;
    const { columns, measure, rows, totals } = report;
    // A measure that does not add up across rows gets a single column per period.
    const stacked = measure !== "net" && measure !== "average";
    const stacks = stacked
        ? columns.map((_, index) => rows.reduce((all, row) => all + Math.max(row.values[index] ?? 0, 0), 0))
        : [];
    const highest = Math.max(0, ...totals.values, ...stacks);
    const lowest = Math.min(0, ...totals.values);
    const floor = lowest < 0 ? -axisOf(-lowest).top : 0;
    const scale = (top: number) => ({
        ticks: (floor < 0 ? [floor, 0, top] : [0, top / 2, top]).map((value) => ({
            text: value === 0 ? "0" : words.fmt.axis(value),
            value,
        })),
        top,
    });
    const axis = axisOf(highest);
    const show = (value: number) => words.measureValue(measure, value);
    return {
        columns: columns.map((column, index) => {
            const total = totals.values[index] ?? 0;
            return {
                key: column.key,
                name: words.columnName(definition.columns, column, columns),
                peak: stacked ? Math.max(total, stacks[index] ?? 0) : total,
                segments: stacked
                    ? rows.map(({ label, values }) => {
                          const value = values[index] ?? 0;
                          return {
                              color: label.color ?? "currentColor",
                              id: label.id,
                              name: label.name,
                              text: show(value),
                              value,
                          };
                      })
                    : null,
                text: show(total),
                total,
            };
        }),
        floor,
        highest,
        label: copy.chart.label({
            columns: copy.groupings[definition.columns].name,
            measure: copy.measures[measure],
            rows: copy.dimensions[definition.rows],
        }),
        roomy: scale(axis.roomy),
        snug: scale(axis.top),
        totalLabel: copy.table.total,
    };
}

export type ChartData = ReturnType<typeof chartOf>;
