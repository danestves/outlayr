export const MEASURES = ["spending", "income", "net", "count", "average"] as const;
export const DIMENSIONS = ["category", "subcategory", "merchant", "tag", "account"] as const;
export const GROUPINGS = ["week", "month", "quarter", "year", "none"] as const;

export const MAX_ROLLING_MONTHS = 120;

export type Measure = (typeof MEASURES)[number];
export type Dimension = (typeof DIMENSIONS)[number];
export type Grouping = (typeof GROUPINGS)[number];

export interface Span {
    from: string;
    to: string;
}
