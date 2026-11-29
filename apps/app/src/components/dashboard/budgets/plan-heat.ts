import type { MonthStatus } from "@outlayr/money/year-plan";

/** The shade a cell carries: calm under the plan, hotter as a month runs past it. */
export interface Shade {
    /** How strongly the tone mixes in, in percent. */
    strength: number;
    tone: "over" | "under";
}

/** The calm tint every month inside its plan gets. */
export const UNDER_SHADE = 11;
/** The spend tint the first dollar over the plan earns. */
export const OVER_SHADE_FLOOR = 18;
/** The spend tint a month stops heating at, once it spends twice its plan or more. */
export const OVER_SHADE_CEIL = 46;

/** The overshoot the scale runs over: spending 100% past the plan is as hot as a cell gets. */
const OVER_CAP = 1;

export const UNDER_COLOR = "var(--color-app-income)";
export const OVER_COLOR = "var(--color-app-spend)";
/** An ahead month is a forecast, so its tint reads at a little over half strength. */
export const AHEAD_DIM = 0.55;

export interface PlanCell {
    actual: number;
    planned: number;
    projected: number;
}

/** Logged for a closed month, the projection for the running one, the plan for a month still ahead. */
export function cellValueOf(status: MonthStatus, entry: PlanCell | undefined): number | null {
    if (!entry) {
        return null;
    }
    switch (status) {
        case "closed": {
            return entry.actual;
        }
        case "current": {
            return entry.projected;
        }
        default: {
            return entry.planned;
        }
    }
}

/** A cell with nothing to read: no entry at all, or a month where nothing was logged. */
export function isEmptyValue(value: number | null): value is null | 0 {
    return value === null || value === 0;
}

/** Nothing to shade against without a plan, and an empty cell is left alone. */
export function shadeOf(value: number | null, planned: number): Shade | null {
    if (isEmptyValue(value) || planned <= 0) {
        return null;
    }
    if (value <= planned) {
        return { strength: UNDER_SHADE, tone: "under" };
    }
    const over = (value - planned) / planned;
    const span = OVER_SHADE_CEIL - OVER_SHADE_FLOOR;
    const scaled = OVER_SHADE_FLOOR + Math.min(over / OVER_CAP, 1) * span;
    return { strength: Math.round(Math.min(OVER_SHADE_CEIL, scaled)), tone: "over" };
}

export function shadeTint(shade: Shade | null, ahead = false): string | undefined {
    if (!shade) {
        return undefined;
    }
    const color = shade.tone === "over" ? OVER_COLOR : UNDER_COLOR;
    const strength = ahead ? Math.round(shade.strength * AHEAD_DIM) : shade.strength;
    return `color-mix(in oklab, ${color} ${strength}%, transparent)`;
}
