import * as Schema from "effect/Schema";

export const ToolId = Schema.Literals([
    "banks",
    "wallet",
    "messages",
    "webhooks",
    "accounts",
    "categories",
    "budgets",
    "goals",
    "debts",
    "installments",
    "upcoming",
    "subscriptions",
    "year",
    "import",
    "export",
    "deleted",
    "lab",
    "suggest",
    "help",
    "settings",
]);
export type ToolId = typeof ToolId.Type;

export const PIN_LIMIT = 3;
export const DEFAULT_PINS: readonly ToolId[] = ["upcoming", "accounts", "export"];

export const Selection = Schema.Struct({ ids: Schema.Array(ToolId), at: Schema.Number });
export type Selection = typeof Selection.Type;

const DAY = 86_400_000;
export const KEEP_FOR = 3 * DAY;
const RECENT = 14 * DAY;

export interface Signals {
    budgets: boolean;
    overdue: number;
    due: number;
    progress: number | null;
    subscriptions: number;
    wallet: boolean;
    months: number;
    manual: boolean;
}

export interface Preferences {
    pins: readonly ToolId[];
    dismissed: readonly ToolId[];
    visits: Readonly<Record<string, number>>;
    previous: Selection | null;
}

export function recommendations(signals: Signals, prefs: Preferences, now: number) {
    const { pins, dismissed, visits, previous } = prefs;
    const recent = (id: ToolId) => (visits[id] ?? 0) > now - RECENT;
    const choices: { id: ToolId; score: number }[] = [];
    function offer(id: ToolId, relevance: number, related: ToolId, timely = false) {
        if (pins.includes(id) || dismissed.includes(id)) {
            return;
        }
        const score =
            50 * relevance + (visits[id] === undefined ? 25 : 0) + (recent(related) ? 15 : 0) + (timely ? 10 : 0);
        choices.push({ id, score });
    }
    if (signals.due || signals.overdue) {
        offer("installments", 1, "debts", true);
    }
    if (signals.subscriptions) {
        offer("subscriptions", 1, "upcoming");
    }
    if (!signals.budgets) {
        offer("budgets", 0.7, "categories");
    }
    if (!signals.wallet) {
        offer("wallet", signals.manual ? 0.85 : 0.55, "accounts");
    }
    if (signals.months > 0) {
        offer("year", Math.min(0.95, signals.months / 6), "budgets", new Date(now).getMonth() === 0);
    }
    if (signals.progress === null || signals.progress < 100) {
        offer("goals", signals.progress === null ? 0.35 : 0.8, "accounts");
    }
    const ranked = choices.sort((a, b) => b.score - a.score).map(({ id }) => id);
    // Keep positions while refreshing their copy. A newly ineligible card must disappear immediately.
    const keep = previous && previous.at <= now && now - previous.at < KEEP_FOR ? previous.ids : [];
    const slots = [0, 1].map((i) => {
        const id = keep[i];
        return id && ranked.includes(id) ? id : undefined;
    });
    const remaining = ranked.filter((id) => !slots.includes(id));
    return slots.map((id) => id ?? remaining.shift()).filter((id) => id !== undefined);
}
