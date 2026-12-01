import type { PayDays } from "@/domain/local-day";

export type PayBy = keyof PayDays | "date" | "none";

export function oweTargetDate(payBy: PayBy, days: PayDays, picked: Date | null): Date | null {
    if (payBy === "none") {
        return null;
    }
    if (payBy === "date") {
        if (picked === null) {
            return null;
        }
        return picked.getTime() < days.tomorrow.getTime() ? days.tomorrow : picked;
    }
    return days[payBy];
}
