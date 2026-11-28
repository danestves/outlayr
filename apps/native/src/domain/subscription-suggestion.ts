import type { DetectedSubscription } from "@outlayr/money/subscription-detect";

import type { TranslateFn } from "@/i18n/context";

import { cadenceLabel } from "./transaction-form-labels";

// Detection only multiplies a cadence for every 2 weeks, so a count above one always speaks in weeks.
export function suggestionCadence(t: TranslateFn, { coefficient, recurringType }: DetectedSubscription): string {
    return coefficient > 1
        ? t("transaction.schedule.every", { interval: t("transaction.interval.weeks", { count: coefficient }) })
        : cadenceLabel(t, recurringType);
}
