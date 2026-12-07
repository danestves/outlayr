import { analyzeSnapshot } from "@outlayr/importer/analysis";
import type { ImportApp } from "@outlayr/importer/import-app";
import { buildImportPlan } from "@outlayr/importer/plan";
import { withAccountCurrency, withAccountTarget } from "@outlayr/importer/sources/tu-caja";
import type {
    AccountTarget,
    CategoryTarget,
    ImportAnalysis,
    AccountView,
    CategoryView,
    ImportChoices,
    ImportSnapshot,
    OutlayrLedgerState,
} from "@outlayr/importer/types";
import { capitalizeCategoryName } from "@outlayr/money/category-rules";

/** Rial is not offered on web, so only these reach the wizard. */
export type WebImportApp = Extract<ImportApp, "moneyManager" | "tuCaja" | "bluecoins" | "moneyPro">;

// Brand names, so every language reads them the way the apps spell them.
export const IMPORT_APP_NAMES = {
    moneyManager: "Money Manager",
    tuCaja: "Tu Caja",
    bluecoins: "Bluecoins",
    moneyPro: "Money Pro",
} as const satisfies Record<WebImportApp, string>;

export interface Draft {
    analysis: ImportAnalysis;
    app: WebImportApp;
    choices: ImportChoices;
    ledger: OutlayrLedgerState;
    name: string;
    size: number;
    snapshot: ImportSnapshot;
    /** Uids whose currency the source did not say, so the import can't land them yet. */
    unresolvedAccounts: readonly string[];
}

/** Settling a destination is what resolves a Tu Caja account: its currency comes with it. */
export function withAccountDestination(
    draft: Draft,
    uid: string,
    currency: string | null,
    target: AccountTarget
): Draft {
    const snapshot = currency === null ? draft.snapshot : withAccountCurrency(draft.snapshot, uid, currency);
    return {
        ...draft,
        analysis: analyzeSnapshot(snapshot, draft.ledger),
        choices: {
            ...draft.choices,
            accounts: withAccountTarget(draft.choices.accounts, uid, target, currency, draft.analysis),
        },
        snapshot,
        unresolvedAccounts:
            currency === null ? draft.unresolvedAccounts : draft.unresolvedAccounts.filter((other) => other !== uid),
    };
}

export type Screen = "accounts" | "balances" | "budgets" | "categories" | "overview" | "start" | "uncategorized";

const PLACEHOLDER = /\{(\w+)\}/g;

/** Copy keeps `{name}` slots, so a sentence reorders per language instead of being glued from pieces. */
export const fill = (template: string, values: Readonly<Record<string, number | string>>) =>
    template.replaceAll(PLACEHOLDER, (_, key: string) => String(values[key] ?? ""));

export const planOf = (draft: Draft, choices: ImportChoices = draft.choices) =>
    buildImportPlan(draft.snapshot, draft.analysis, choices, draft.ledger);

export const planSize = (plan: ReturnType<typeof planOf>) => plan.entries.length + plan.transfers.length;

export const accountOf = (draft: Draft, uid: string): AccountView | undefined =>
    draft.analysis.accounts.find((account) => account.uid === uid);

/** Budgets are in the backup's currency and land in the ledger's, so a mismatch would misstate every limit. */
export const budgetsFit = (snapshot: ImportSnapshot, ledger: OutlayrLedgerState) =>
    snapshot.defaultCurrency === ledger.currency;

export function targetName(draft: Draft, view: CategoryView, target: CategoryTarget | undefined): string | null {
    switch (target?.kind) {
        case "existing": {
            return draft.ledger.categories.find((category) => category.id === target.categoryId)?.name ?? null;
        }
        case "preset": {
            return draft.ledger.presetLabel(target.presetName);
        }
        case "new":
        case "sub": {
            return view.title;
        }
        default: {
            return null;
        }
    }
}

export function parentName(draft: Draft, parent: Extract<CategoryTarget, { kind: "sub" }>["parent"]) {
    if ("categoryId" in parent) {
        return draft.ledger.categories.find((category) => category.id === parent.categoryId)?.name ?? "";
    }
    if ("presetName" in parent) {
        return draft.ledger.presetLabel(parent.presetName);
    }
    const owner = draft.analysis.categories.find((category) => category.uid === parent.mmUid);
    return owner === undefined ? "" : targetName(draft, owner, draft.choices.categories[parent.mmUid]) || owner.title;
}

export const sameName = (left: string, right: string) => capitalizeCategoryName(left) === capitalizeCategoryName(right);

/** An expense in the month `today` falls in, per source category, in the backup's currency. */
export function spentThisMonth(draft: Draft, today: string) {
    const month = today.slice(0, 7);
    const spent = new Map<string, number>();
    for (const entry of draft.snapshot.entries) {
        if (entry.income || entry.categoryUid === null || !entry.day.startsWith(month)) {
            continue;
        }
        const amount = entry.defaultAmount ?? (entry.currency === draft.snapshot.defaultCurrency ? entry.amount : 0);
        spent.set(entry.categoryUid, (spent.get(entry.categoryUid) ?? 0) + amount);
    }
    return spent;
}
