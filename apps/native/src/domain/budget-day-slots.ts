import { amountToward } from "@outlayr/money/budget-spent";
import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import type { BudgetWindow } from "@outlayr/money/budget-window";
import { median } from "@outlayr/money/stats";

import type { TranslateFn } from "@/i18n/context";

interface DayBlock {
    amount: number;
    over: boolean;
    /** Spend before this purchase: the block's left edge, in currency. */
    start: number;
}

type DayVerdict = "room" | "tight" | "over" | null;

export interface DaySlots {
    blocks: DayBlock[];
    ghost: number | null;
    limit: number;
    median: number | null;
    overflow: number;
    remaining: number;
    roomFor: number;
    /** Currency the bar spans end to end, so the rule and any overflow both fit. */
    scale: number;
    spent: number;
    verdict: DayVerdict;
}

export interface DaySlotsOptions {
    categoryId?: string | null;
    limit: number;
    now: Date;
    window: BudgetWindow;
}

/** Over all history, not just the window. Null means no history, and the caller must not guess a slot. */
export function categoryMedian(rows: readonly ExpenseContribution[], categoryId: string | null = null): number | null {
    const amounts: number[] = [];
    for (const row of rows) {
        const amount = amountToward(row, categoryId);
        if (amount > 0) {
            amounts.push(amount);
        }
    }
    return median(amounts);
}

export function buildDaySlots(rows: readonly ExpenseContribution[], options: DaySlotsOptions): DaySlots {
    const { limit, window, now, categoryId = null } = options;
    const startMs = window.start.getTime();
    const endMs = window.end.getTime();
    const nowMs = now.getTime();

    const inWindow = rows
        .filter((row) => {
            if (amountToward(row, categoryId) <= 0) {
                return false;
            }
            const at = row.date.getTime();
            return at >= startMs && at < endMs && at <= nowMs;
        })
        .sort((a, b) => a.date.getTime() - b.date.getTime());

    const blocks: DayBlock[] = [];
    let spent = 0;
    let overflow = 0;
    for (const row of inWindow) {
        const amount = amountToward(row, categoryId);
        const start = spent;
        spent += amount;
        const over = spent > limit;
        if (over) {
            overflow += 1;
        }
        blocks.push({ amount, over, start });
    }

    const typicalAmount = categoryMedian(rows, categoryId);
    const remaining = limit - spent;
    const roomFor =
        typicalAmount != null && typicalAmount > 0 && remaining > 0 ? Math.floor(remaining / typicalAmount) : 0;
    const ghost = roomFor >= 1 ? typicalAmount : null;

    let verdict: DayVerdict = null;
    if (spent > limit) {
        verdict = "over";
    } else if (roomFor >= 1) {
        verdict = "room";
    } else if (typicalAmount != null) {
        verdict = "tight";
    }

    return {
        blocks,
        ghost,
        limit,
        median: typicalAmount,
        overflow,
        remaining,
        roomFor,
        scale: Math.max(limit, spent + (ghost ?? 0)),
        spent,
        verdict,
    };
}

/** `category` names a category budget's category; the overall budget passes `null`. */
export function dayVerdictSentence(slots: DaySlots, category: string | null, t: TranslateFn): string | null {
    switch (slots.verdict) {
        case "room": {
            return t("daySlots.room");
        }
        case "tight": {
            return t("daySlots.tight");
        }
        case "over": {
            return category === null
                ? t("daySlots.over", { count: slots.overflow })
                : t("daySlots.overIn", { category, count: slots.overflow });
        }
        default: {
            return null;
        }
    }
}
