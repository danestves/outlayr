export const DIMENSIONS = ["category", "subcategory", "merchant", "tag"] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const METRICS = ["spent", "income", "net"] as const;
export type Metric = (typeof METRICS)[number];
