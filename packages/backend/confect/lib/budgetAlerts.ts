import { AMOUNT_SEPARATORS, formatAmountText } from "@outlayr/money/amount-text";
import type { AmountSeparators } from "@outlayr/money/amount-text";
import { carryWindows } from "@outlayr/money/budget-rollover";
import { advanceBudgetWindow } from "@outlayr/money/budget-window";
import { decimalsFor } from "@outlayr/money/currency";
import { DAY_MS, fromWall, utcDayStart, wall } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import refs from "../_generated/refs";
import { DatabaseReader, DatabaseWriter, Scheduler } from "../_generated/services";
import budgetAlertChecksTable from "../_generated/tables/budgetAlertChecks";
import budgetAlertMarksTable from "../_generated/tables/budgetAlertMarks";
import budgetAlertTargetsTable from "../_generated/tables/budgetAlertTargets";
import profilesTable from "../_generated/tables/profiles";
import { syncOwner } from "../sync";
import type { BudgetAlertLevel } from "../tables/budgetAlertMarks";
import type { ApnsEnvironment } from "../tables/captureKeys";
import { APNS_HOSTS, APNS_TOPIC, providerToken } from "./apns";
import type { ApnsCredentials } from "./apns";
import { activeMembers, joinedProfiles } from "./profileLedger";

const CHECK_DELAY_MS = 60_000;
export const TARGETS_PER_ACCOUNT = 20;
const PUSH_EXPIRY_SECONDS = 12 * 60 * 60;
const BUDGET_PUSH_THREAD = "budget";

export const BUDGET_ALERT_CHECK_DELAY = Duration.millis(CHECK_DELAY_MS);

export type AlertLevel = typeof BudgetAlertLevel.Type;

export interface BudgetMark {
    readonly level: AlertLevel;
    readonly windowFrom: string;
}

export interface BudgetAlertPush {
    readonly budgetId: string;
    readonly currency: string;
    readonly effectiveLimit: number;
    readonly kind: "category" | "overall";
    readonly level: 80 | 100;
    readonly name: string | null;
    readonly profile?: string;
    readonly spent: number;
    readonly to: string;
    readonly today: string;
}

interface Amounts {
    readonly limit: string;
    readonly spent: string;
}

interface Copy {
    readonly category: string;
    readonly days: (count: number) => string;
    readonly lastDay: string;
    readonly over: (amounts: Amounts) => string;
    readonly overHidden: string;
    readonly overall: string;
    readonly spent: (amounts: Amounts, pct: number) => string;
    readonly spentHidden: (pct: number) => string;
}

const COPY_EN: Copy = {
    category: "Budget",
    days: (count) => `${count} days left.`,
    lastDay: "Last day.",
    over: ({ limit, spent }) => `Over budget: ${spent} of ${limit}.`,
    overHidden: "Over budget.",
    overall: "Overall budget",
    spent: ({ limit, spent }, pct) => `${pct}% spent: ${spent} of ${limit}.`,
    spentHidden: (pct) => `${pct}% spent.`,
};

const COPY_PT: Copy = {
    category: "Orçamento",
    days: (count) => `Faltam ${count} dias.`,
    lastDay: "Último dia.",
    over: ({ limit, spent }) => `Orçamento estourado: ${spent} de ${limit}.`,
    overHidden: "Orçamento estourado.",
    overall: "Orçamento geral",
    spent: ({ limit, spent }, pct) => `${pct}% gasto: ${spent} de ${limit}.`,
    spentHidden: (pct) => `${pct}% gasto.`,
};

const COPY_ES: Copy = {
    category: "Presupuesto",
    days: (count) => `Quedan ${count} días.`,
    lastDay: "Último día.",
    over: ({ limit, spent }) => `Presupuesto superado: ${spent} de ${limit}.`,
    overHidden: "Presupuesto superado.",
    overall: "Presupuesto general",
    spent: ({ limit, spent }, pct) => `${pct}% gastado: ${spent} de ${limit}.`,
    spentHidden: (pct) => `${pct}% gastado.`,
};

const COPY = new Map<string, Copy>([
    [
        "de",
        {
            category: "Budget",
            days: (count) => `Noch ${count} Tage.`,
            lastDay: "Letzter Tag.",
            over: ({ limit, spent }) => `Budget überschritten: ${spent} von ${limit}.`,
            overHidden: "Budget überschritten.",
            overall: "Gesamtbudget",
            spent: ({ limit, spent }, pct) => `${pct} % ausgegeben: ${spent} von ${limit}.`,
            spentHidden: (pct) => `${pct} % ausgegeben.`,
        },
    ],
    ["es", COPY_ES],
    ["es-ES", COPY_ES],
    [
        "fr",
        {
            category: "Budget",
            days: (count) => `Encore ${count} jours.`,
            lastDay: "Dernier jour.",
            over: ({ limit, spent }) => `Budget dépassé : ${spent} sur ${limit}.`,
            overHidden: "Budget dépassé.",
            overall: "Budget global",
            spent: ({ limit, spent }, pct) => `${pct} % dépensé : ${spent} sur ${limit}.`,
            spentHidden: (pct) => `${pct} % dépensé.`,
        },
    ],
    ["pt", COPY_PT],
    [
        "pt-PT",
        {
            ...COPY_PT,
            over: ({ limit, spent }) => `Orçamento ultrapassado: ${spent} de ${limit}.`,
            overHidden: "Orçamento ultrapassado.",
        },
    ],
]);

const copyFor = (language: string) => {
    const exact = COPY.get(language);
    if (exact !== undefined) {
        return exact;
    }
    return COPY.get(language.slice(0, 2)) ?? COPY_EN;
};

const SEPARATORS = new Map<string, AmountSeparators>(Object.entries(AMOUNT_SEPARATORS));

const separatorsFor = (language: string): AmountSeparators =>
    SEPARATORS.get(language) ?? SEPARATORS.get(language.slice(0, 2)) ?? AMOUNT_SEPARATORS.en;

// Inclusive of both wall days, so the window's last day is 1 rather than 0.
const daysLeft = (to: string, today: string) =>
    Math.max(1, Math.round((Date.parse(to) - Date.parse(today)) / DAY_MS) + 1);

// Integer minor units: 0.36 * 5 is not exactly 0.45 * 4 as a double, so the threshold and the shown percent agree.
const toMinor = (amount: number, currency: string) => Math.round(amount * 10 ** decimalsFor(currency));

export function budgetAlertText(alert: BudgetAlertPush, language: string, hideAmounts: boolean) {
    const copy = copyFor(language);
    const separators = separatorsFor(language);
    const limitMinor = toMinor(alert.effectiveLimit, alert.currency);
    const pct = limitMinor > 0 ? Math.floor((toMinor(alert.spent, alert.currency) * 100) / limitMinor) : 100;
    const amounts = {
        limit: formatAmountText(alert.effectiveLimit, alert.currency, separators),
        spent: formatAmountText(alert.spent, alert.currency, separators),
    };
    let level: string;
    if (alert.level === 100) {
        level = hideAmounts ? copy.overHidden : copy.over(amounts);
    } else {
        level = hideAmounts ? copy.spentHidden(pct) : copy.spent(amounts, pct);
    }
    const days = daysLeft(alert.to, alert.today);
    return {
        body: `${level} ${days === 1 ? copy.lastDay : copy.days(days)}`,
        title: alert.name?.trim() || (alert.kind === "overall" ? copy.overall : copy.category),
    };
}

export function nextMark(mark: BudgetMark | null, current: BudgetMark) {
    if (mark === null) {
        return { alert: null, mark: { level: current.level, windowFrom: current.windowFrom } };
    }
    const previous = mark.windowFrom === current.windowFrom ? mark.level : 0;
    let alert: 80 | 100 | null = null;
    if (current.level !== 0 && current.level > previous) {
        alert = current.level;
    }
    return {
        alert,
        mark: {
            level: previous > current.level ? previous : current.level,
            windowFrom: current.windowFrom,
        },
    };
}

export function alertLevelFor(spent: number, effectiveLimit: number, currency: string): AlertLevel {
    // Rollover debt can zero the limit, so any spending at all is over budget.
    if (effectiveLimit <= 0) {
        return spent > 0 ? 100 : 0;
    }
    const spentMinor = toMinor(spent, currency);
    const limitMinor = toMinor(effectiveLimit, currency);
    if (spentMinor > limitMinor) {
        return 100;
    }
    return spentMinor * 5 >= limitMinor * 4 ? 80 : 0;
}

export const ledgerAccountId = (ledgerKey: string) => {
    const separator = ledgerKey.indexOf(":");
    return separator === -1 ? ledgerKey : ledgerKey.slice(0, separator);
};

export const ledgerProfileId = (ledgerKey: string) => {
    const separator = ledgerKey.indexOf(":");
    return separator === -1 ? undefined : ledgerKey.slice(separator + 1);
};

export const budgetAlertRecipients = Effect.fn("BudgetAlerts.recipients")(function* budgetAlertRecipients(
    ledgerKey: string
) {
    const accountId = ledgerAccountId(ledgerKey);
    const profileId = ledgerProfileId(ledgerKey);
    if (profileId === undefined) {
        return [ledgerKey];
    }
    // Profile ids are device-chosen, so members of another owner's profile can share this one.
    const members = yield* activeMembers(profileId);
    return [...new Set([accountId, ...members.filter((row) => row.ownerId === accountId).map((row) => row.memberId)])];
});

interface BudgetWindowRow {
    readonly dateCreated: number | null;
    readonly deletedAt: number | null;
    readonly rollover: boolean;
    readonly startDate: number | null;
    readonly type: number;
}

export function budgetAlertReadFrom(
    budgets: readonly (BudgetWindowRow & { readonly categoryId: string | null })[],
    main: BudgetWindowRow | null,
    offsetAt: OffsetAt,
    now: number
) {
    const wallNow = wall(now, offsetAt(now));
    let earliest: number | null = null;
    const rows = [
        ...budgets.filter((row) => row.deletedAt === null && row.categoryId !== null),
        ...(main === null ? [] : [main]),
    ];
    for (const row of rows) {
        const window = advanceBudgetWindow(
            row.startDate === null ? wallNow : wall(row.startDate, offsetAt(row.startDate)),
            row.type,
            wallNow,
            true
        );
        const start = fromWall(window.start.getTime(), offsetAt);
        // The carry sums the whole oldest window that overlaps the anchor, so the read starts there.
        const oldest = row.rollover
            ? carryWindows({
                  anchor: row.dateCreated === null ? window.start : wall(row.dateCreated, offsetAt(row.dateCreated)),
                  current: window,
                  type: row.type,
                  wall: true,
              }).windows.at(-1)
            : undefined;
        const floor = oldest === undefined ? start : fromWall(oldest.start.getTime(), offsetAt);
        earliest = earliest === null ? floor : Math.min(earliest, floor);
    }
    // Valuation converts a UTC day as one sum, so the read starts at that day's midnight.
    return earliest === null ? null : utcDayStart(earliest);
}

export const scheduleBudgetAlertCheck = Effect.fn("BudgetAlerts.scheduleCheck")(function* scheduleBudgetAlertCheck(
    ledgerKey: string
) {
    const reader = yield* DatabaseReader;
    const recipients = yield* budgetAlertRecipients(ledgerKey);
    const [targets, check] = yield* Effect.all(
        [
            Effect.all(
                recipients.map((userId) =>
                    reader
                        .table(budgetAlertTargetsTable)
                        .index("by_user_and_device", (q) => q.eq("userId", userId))
                        .first()
                ),
                { concurrency: "unbounded" }
            ),
            reader
                .table(budgetAlertChecksTable)
                .index("by_ledger", (q) => q.eq("ledgerKey", ledgerKey))
                .first(),
        ],
        { concurrency: "unbounded" }
    );
    if (!targets.some(Option.isSome)) {
        return;
    }
    const now = yield* Clock.currentTimeMillis;
    const existing = Option.getOrNull(check);
    if (existing !== null && existing.dueAt > now) {
        return;
    }
    const writer = yield* DatabaseWriter;
    const dueAt = now + CHECK_DELAY_MS;
    yield* existing
        ? writer.table(budgetAlertChecksTable).patch(existing._id, { dueAt })
        : writer.table(budgetAlertChecksTable).insert({ dueAt, ledgerKey });
    yield* (yield* Scheduler).runAfter(BUDGET_ALERT_CHECK_DELAY, refs.internal.budgetAlerts.check, { ledgerKey });
});

export const seedBudgetAlerts = Effect.fn("BudgetAlerts.seed")(function* seedBudgetAlerts(userId: string) {
    const reader = yield* DatabaseReader;
    const scheduler = yield* Scheduler;
    const [profiles, joined] = yield* Effect.all(
        [
            reader
                .table(profilesTable)
                .index("by_user_and_localId", (q) => q.eq("userId", userId))
                .collect(),
            joinedProfiles(userId),
        ],
        { concurrency: "unbounded" }
    );
    const keys = new Set([userId]);
    for (const row of profiles) {
        if (row.deletedAt === null) {
            keys.add(syncOwner(userId, row.localId));
        }
    }
    for (const row of joined) {
        keys.add(syncOwner(row.ownerId, row.profileId));
    }
    // A ledger with marks is already watched; checking it now would skip its pending debounce.
    yield* Effect.all(
        [...keys].map((ledgerKey) =>
            Effect.gen(function* seedLedger() {
                const marked = yield* reader
                    .table(budgetAlertMarksTable)
                    .index("by_ledger_and_budget", (q) => q.eq("ledgerKey", ledgerKey))
                    .first();
                if (Option.isNone(marked)) {
                    yield* scheduler.runAfter(Duration.zero, refs.internal.budgetAlerts.check, { ledgerKey });
                }
            })
        ),
        { concurrency: "unbounded", discard: true }
    );
});

export async function budgetAlertRequest(
    credentials: ApnsCredentials,
    target: {
        readonly environment: typeof ApnsEnvironment.Type;
        readonly hideAmounts: boolean;
        readonly language: string;
        readonly token: string;
    },
    alert: BudgetAlertPush,
    nowSeconds: number
) {
    const { body, title } = budgetAlertText(alert, target.language, target.hideAmounts);
    const payload = {
        aps: {
            alert: { body, title },
            sound: "default",
            "thread-id": BUDGET_PUSH_THREAD,
        },
        // expo-notifications hands a tap only the `body` key, and the budget id repeats across profiles.
        body: {
            budget: alert.budgetId,
            open: "budget",
            ...(alert.profile !== undefined && { profile: alert.profile }),
        },
    };
    return {
        init: {
            body: JSON.stringify(payload),
            headers: {
                authorization: `bearer ${await providerToken(credentials, nowSeconds)}`,
                "apns-expiration": String(nowSeconds + PUSH_EXPIRY_SECONDS),
                "apns-priority": "10",
                "apns-push-type": "alert",
                "apns-topic": APNS_TOPIC,
            },
            method: "POST",
        },
        url: `${APNS_HOSTS[target.environment]}/3/device/${target.token}`,
    };
}
