export const TABS = ["all", "expenses", "income", "transfers", "review", "uncategorized"] as const;
export type Tab = (typeof TABS)[number];

export const SORTS = ["newest", "oldest", "largest", "smallest", "merchant", "category"] as const;
export type Sort = (typeof SORTS)[number];

export const NO_TAG = "none";

export const SPANS = ["quarter", "year", "all"] as const;
export type Span = (typeof SPANS)[number];

export interface Range {
    from: string;
    to: string;
}
