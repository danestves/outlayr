export interface MeterFill {
    filled: number;
    full: boolean;
}

/** The capped share of a meter's segments, and whether the row already sits at or past its limit. */
export function meterFill(used: number, limit: number, segments: number): MeterFill {
    if (limit <= 0 || segments <= 0) {
        return { filled: 0, full: false };
    }
    return {
        filled: Math.min(segments, Math.max(0, Math.round((segments * used) / limit))),
        full: used >= limit,
    };
}

/** The first day of the month after `at`, when the filled pool starts again. */
export function monthlyResetDate(at: number): Date {
    const date = new Date(at);
    return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}
