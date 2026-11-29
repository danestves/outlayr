/** The row a table folds everything it does not name into. */
export const OTHER_ID = "other";
/** The row for the entries that carry no tag. */
export const UNTAGGED_ID = "untagged";

/** The faintest tint a cell gets, at the low end of its row. */
export const HEAT_FLOOR = 8;
/** The strongest tint, at the high end of its row. */
export const HEAT_CEIL = 60;

export interface HeatRange {
    max: number;
    min: number;
}

/** The span of the values a row holds, ignoring the cells with nothing in them. */
export function heatRangeOf(values: readonly (number | null)[]): HeatRange | null {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const value of values) {
        if (value === null || !Number.isFinite(value)) {
            continue;
        }
        min = Math.min(min, value);
        max = Math.max(max, value);
    }
    return min === Number.POSITIVE_INFINITY ? null : { max, min };
}

/**
 * How strongly a value is tinted against its row: the row's minimum is the faintest tint, its maximum the
 * strongest. A row where every value is the same has no range to read, so it stays at the faintest tint.
 */
export function heatShare(value: number | null, range: HeatRange | null): number | null {
    if (value === null || !Number.isFinite(value) || range === null) {
        return null;
    }
    if (range.max === range.min) {
        return HEAT_FLOOR;
    }
    const share = HEAT_FLOOR + ((value - range.min) / (range.max - range.min)) * (HEAT_CEIL - HEAT_FLOOR);
    return Math.round(Math.min(Math.max(share, HEAT_FLOOR), HEAT_CEIL));
}

/** The background a cell carries: its row's colour, mixed with nothing at the strength the value earns. */
export function heatTint(color: string, value: number | null, range: HeatRange | null): string | undefined {
    const share = heatShare(value, range);
    return share === null ? undefined : `color-mix(in oklab, ${color} ${share}%, transparent)`;
}

/** The neutral a row without a colour of its own is tinted with. */
export const NEUTRAL_TINT = "var(--color-app-strong)";

export interface HeatLayout {
    /** Width of the column that names the row, in px. */
    first: number;
    /** The width the table never drops below before its box scrolls, in px. */
    minWidth: number;
    /** Width of each trailing column, in px, in the order they are drawn. */
    trailing: readonly number[];
}

export const trailingWidthOf = (layout: HeatLayout) => layout.trailing.reduce((all, width) => all + width, 0);

/** One time column's width, so a table and a chart above it lay their columns out alike. */
export const heatColumnWidth = (layout: HeatLayout, columns: number) =>
    `calc((100% - ${layout.first + trailingWidthOf(layout)}px) / ${columns})`;
