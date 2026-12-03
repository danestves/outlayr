import { iconFamilyPreset, normalizeLabel, presetForTitle } from "./matching";
import type {
    AccountTarget,
    CategoryTarget,
    ImportAnalysis,
    CategoryView,
    ImportChoices,
    ImportSnapshot,
    OutlayrLedgerState,
} from "./types";

type CategoryParent = Extract<CategoryTarget, { kind: "sub" }>["parent"];

/** A parent with no entries of its own still has to exist when one of its subcategories is imported. */
function skippedCategories(snapshot: ImportSnapshot, analysis: ImportAnalysis): Set<string> {
    const removed = new Set(snapshot.categories.filter((category) => category.removed).map((category) => category.uid));
    const kept = new Set<string>();
    for (const view of analysis.categories) {
        if (!removed.has(view.uid) && (view.entryCount > 0 || view.limit != null)) {
            kept.add(view.uid);
        }
    }
    const parentOf = new Map(snapshot.categories.map((category) => [category.uid, category.parentUid]));
    const ancestors = analysis.categories.filter((view) => kept.has(view.uid)).map((view) => parentOf.get(view.uid));
    for (const parent of ancestors) {
        if (parent != null) {
            kept.add(parent);
        }
    }
    return new Set(
        analysis.categories.filter((view) => removed.has(view.uid) || !kept.has(view.uid)).map((view) => view.uid)
    );
}

/** The parent's uid when the source category sits under one that will be imported, so the plan can nest it. */
function subParent(
    snapshot: ImportSnapshot,
    view: CategoryView,
    analyzed: ReadonlySet<string>,
    skipped: ReadonlySet<string>
): string | null {
    const parentUid = snapshot.categories.find((category) => category.uid === view.uid)?.parentUid ?? null;
    return parentUid != null && analyzed.has(parentUid) && !skipped.has(parentUid) ? parentUid : null;
}

export function keepModeCategories(snapshot: ImportSnapshot, analysis: ImportAnalysis, ledger: OutlayrLedgerState) {
    const analyzed = new Set(analysis.categories.map((view) => view.uid));
    const skipped = skippedCategories(snapshot, analysis);
    const choices = new Map<string, CategoryTarget>();
    for (const view of analysis.categories) {
        if (skipped.has(view.uid)) {
            choices.set(view.uid, { kind: "skip" });
            continue;
        }
        const parent = subParent(snapshot, view, analyzed, skipped);
        if (parent != null) {
            choices.set(view.uid, { kind: "sub", parent: { mmUid: parent } });
            continue;
        }
        const existing = ledger.categories.find(
            (category) =>
                category.income === view.income && normalizeLabel(category.name) === normalizeLabel(view.title)
        );
        choices.set(view.uid, existing == null ? { kind: "new" } : { kind: "existing", categoryId: existing.id });
    }
    return Object.fromEntries(choices);
}

function matchCategories(snapshot: ImportSnapshot, analysis: ImportAnalysis, ledger: OutlayrLedgerState) {
    const analyzed = new Set(analysis.categories.map((view) => view.uid));
    const skipped = skippedCategories(snapshot, analysis);
    const byUid = new Map(snapshot.categories.map((category) => [category.uid, category]));
    const choices = new Map<string, CategoryTarget>();
    const undecided: string[] = [];
    for (const view of analysis.categories) {
        if (skipped.has(view.uid)) {
            choices.set(view.uid, { kind: "skip" });
            continue;
        }
        const parent = subParent(snapshot, view, analyzed, skipped);
        if (parent != null) {
            choices.set(view.uid, { kind: "sub", parent: { mmUid: parent } });
            continue;
        }
        const existing = ledger.categories.find(
            (category) =>
                category.income === view.income && normalizeLabel(category.name) === normalizeLabel(view.title)
        );
        if (existing != null) {
            choices.set(view.uid, { kind: "existing", categoryId: existing.id });
            continue;
        }
        const source = byUid.get(view.uid);
        const preset = presetForTitle(view.title, source?.mmIcon ?? null, view.income);
        if (preset != null) {
            const presetRow = ledger.categories.find(
                (category) =>
                    category.income === view.income &&
                    (category.preset === preset ||
                        normalizeLabel(category.name) === normalizeLabel(preset) ||
                        normalizeLabel(category.name) === normalizeLabel(ledger.presetLabel(preset)))
            );
            choices.set(
                view.uid,
                presetRow == null
                    ? { kind: "preset", presetName: preset }
                    : { kind: "existing", categoryId: presetRow.id }
            );
            continue;
        }
        undecided.push(view.uid);
    }

    for (const uid of undecided) {
        const source = byUid.get(uid);
        const family = source == null ? null : iconFamilyPreset(source.mmIcon, source.income);
        const parent =
            family == null || source == null ? null : familyOwner(family, source.income, uid, choices, byUid, ledger);
        choices.set(uid, parent == null || source == null ? { kind: "new" } : { kind: "sub", parent });
    }
    return Object.fromEntries(choices);
}

function familyOwner(
    family: string,
    income: boolean,
    selfUid: string,
    choices: ReadonlyMap<string, CategoryTarget>,
    categories: ReadonlyMap<string, ImportSnapshot["categories"][number]>,
    ledger: OutlayrLedgerState
): CategoryParent | null {
    const familyLabel = normalizeLabel(family);
    for (const [uid, target] of choices) {
        if (uid === selfUid) {
            continue;
        }
        const category = categories.get(uid);
        if (category == null || category.income !== income) {
            continue;
        }
        if (target.kind === "preset" && target.presetName === family) {
            return { presetName: family };
        }
        if (target.kind === "existing") {
            const row = ledger.categories.find((item) => item.id === target.categoryId);
            if (row != null && (row.preset === family || normalizeLabel(row.name) === familyLabel)) {
                return { categoryId: row.id };
            }
        }
        if (target.kind === "new" && normalizeLabel(category.title) === familyLabel) {
            return { mmUid: uid };
        }
    }
    return null;
}

function accountChoices(analysis: ImportAnalysis, ledger: OutlayrLedgerState, transferAccounts: ReadonlySet<string>) {
    const importable = (view: ImportAnalysis["accounts"][number]): boolean =>
        view.entryCount > 0 || transferAccounts.has(view.uid) || (view.balance != null && view.balance !== 0);
    const choices = new Map<string, AccountTarget>();
    const groups = new Map<string, ImportAnalysis["accounts"][number][]>();
    for (const view of analysis.accounts) {
        if (view.group === "deleted") {
            continue;
        }
        // Exact titles only: the source app kept "Efectivo" and "efectivo" apart, so they are two accounts.
        const key = `${view.title.trim()}|${view.currency}`;
        const list = groups.get(key);
        if (list == null) {
            groups.set(key, [view]);
        } else {
            list.push(view);
        }
    }
    for (const group of groups.values()) {
        if (!group.some(importable)) {
            for (const view of group) {
                choices.set(view.uid, { kind: "skip" });
            }
            continue;
        }
        const [fallback] = group;
        const target = group.find((view) => view.group === "open") ?? group.find(importable) ?? fallback;
        if (target == null) {
            continue;
        }
        const existing = ledger.accounts.find(
            (account) =>
                normalizeLabel(account.name) === normalizeLabel(target.title) && account.currency === target.currency
        );
        choices.set(
            target.uid,
            existing == null
                ? { accountKind: target.suggestedKind, kind: "new" }
                : { accountId: existing.id, kind: "existing" }
        );
        for (const view of group) {
            if (view.uid === target.uid) {
                continue;
            }
            if (importable(view)) {
                choices.set(
                    view.uid,
                    existing == null
                        ? { intoUid: target.uid, kind: "merge" }
                        : { accountId: existing.id, kind: "existing" }
                );
            } else {
                choices.set(view.uid, { kind: "skip" });
            }
        }
    }
    return Object.fromEntries(choices);
}

export function defaultChoices(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    ledger: OutlayrLedgerState,
    categoryMode: ImportChoices["categoryMode"] = "match"
): ImportChoices {
    const categories =
        categoryMode === "keep"
            ? keepModeCategories(snapshot, analysis, ledger)
            : matchCategories(snapshot, analysis, ledger);
    const budgets: Record<string, boolean> = {};
    for (const view of analysis.categories) {
        const target = categories[view.uid];
        if (view.limit != null && target != null && target.kind !== "skip") {
            budgets[view.uid] = true;
        }
    }
    return {
        accounts: accountChoices(
            analysis,
            ledger,
            new Set(
                snapshot.transfers.flatMap((transfer) => [transfer.fromAccountUid ?? "", transfer.toAccountUid ?? ""])
            )
        ),
        budgets,
        categories,
        categoryMode,
        matchBalances: {},
        pairsAsTransfers: true,
        start: analysis.overlap == null ? { kind: "all" } : { kind: "cutoff" },
        uncategorized: "leave",
    };
}
