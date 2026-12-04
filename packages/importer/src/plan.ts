import { CATEGORY_PALETTE, capitalizeCategoryName, SUGGESTED_CATEGORY_PRESETS } from "@outlayr/money/category-rules";
import { CANONICAL_CATEGORY_NAMES } from "@outlayr/money/contract";
import { isUsdValued } from "@outlayr/money/currency";
import { DAY_MS, fromWall, isoDay, wallMidnight, wallNoon } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";

import type { Face } from "./analysis";
import { accountMovementBalance, balanceGaps, bookedFace, matchedEntryUids } from "./analysis";
import { nearestPaletteColor, normalizeLabel, outlayrIconFor, suggestAccountKind } from "./matching";
import type {
    CategoryPreset,
    CategoryTarget,
    ImportAnalysis,
    BalanceGap,
    ImportChoices,
    SourceEntry,
    CategoryView,
    ImportPlan,
    ImportSnapshot,
    SourceTransfer,
    OutlayrLedgerState,
    PlannedAccount,
    PlannedCategory,
    PlannedEntry,
    PlannedTransfer,
} from "./types";

type PresetLabel = OutlayrLedgerState["presetLabel"];

/** The planned categories by key, carrying the ledger's localized preset names. */
class PlannedCategories extends Map<string, PlannedCategory> {
    readonly presetLabel: PresetLabel;

    constructor(presetLabel: PresetLabel) {
        super();
        this.presetLabel = presetLabel;
    }
}

function presetFor(name: string, income: boolean): CategoryPreset | null {
    const key = capitalizeCategoryName(name);
    const pool: readonly CategoryPreset[] = CANONICAL_CATEGORY_NAMES[income ? "income" : "expense"];
    return pool.find((preset) => capitalizeCategoryName(preset) === key) ?? null;
}

const OTHER_ICON = "MoreHorizontalCircle01";

export function entryDate(day: string, createdAt: number, offsetAt: OffsetAt): Date {
    const created = new Date(createdAt);
    if (!Number.isNaN(created.getTime()) && isoDay(createdAt, offsetAt(createdAt)) === day) {
        return created;
    }
    return new Date(fromWall(wallNoon(day), offsetAt));
}

// Midnight can be skipped (Santiago) or repeat (Amman) at a DST change; the day starts at its earliest instant.
function dayStart(day: string, offsetAt: OffsetAt): Date {
    const wall = wallMidnight(day);
    const before = wall - offsetAt(wall - DAY_MS);
    const after = wall - offsetAt(wall + DAY_MS);
    const valid = [before, after].filter((instant) => instant + offsetAt(instant) === wall);
    return new Date(valid.length > 0 ? Math.min(...valid) : before);
}

// Official rates older than ~90 days are often missing, so the backup's own conversion is frozen.
function frozenRate(face: Face, defaultAmount: number | null, defaultCurrency: string): number | null {
    if (
        !isUsdValued(face.currency) &&
        isUsdValued(defaultCurrency) &&
        defaultAmount != null &&
        defaultAmount > 0 &&
        face.amount > 0
    ) {
        return face.amount / defaultAmount;
    }
    return null;
}

function resolveAccount(uid: string, choices: ImportChoices["accounts"], seen = new Set<string>()): string | null {
    if (seen.has(uid)) {
        return null;
    }
    seen.add(uid);
    const choice = choices[uid];
    if (choice == null || choice.kind === "skip") {
        return null;
    }
    if (choice.kind === "merge") {
        return resolveAccount(choice.intoUid, choices, seen);
    }
    return uid;
}

function memberUids(target: string, choices: ImportChoices["accounts"]): string[] {
    const members = [target];
    for (const [uid, choice] of Object.entries(choices)) {
        if (choice.kind === "merge" && resolveAccount(uid, choices) === target) {
            members.push(uid);
        }
    }
    return members;
}

function cents(amount: number): number {
    return Math.round(amount * 100);
}

function presetKey(name: string, income: boolean): string {
    return `preset:${income ? "in" : "out"}:${name}`;
}

function categoryChoiceKey(
    uid: string,
    income: boolean,
    choices: Record<string, CategoryTarget>,
    planned: PlannedCategories
): string | null {
    const choice = choices[uid];
    if (choice == null || choice.kind === "skip") {
        return null;
    }
    if (choice.kind === "preset") {
        return ensurePreset(choice.presetName, income, planned);
    }
    if (choice.kind === "existing") {
        return ensureExisting(choice.categoryId, income, planned);
    }
    return `mm:${uid}`;
}

export function matchedKey(target: CategoryTarget, income: boolean): string | null {
    if (target.kind === "preset") {
        return presetKey(target.presetName, income);
    }
    return target.kind === "existing" ? `existing:${target.categoryId}` : null;
}

function plannedLabels(choices: ImportChoices, ledger: OutlayrLedgerState, income: boolean, own: string): Set<string> {
    const labels = ledger.categories
        .filter((category) => category.income === income && `existing:${category.id}` !== own)
        .map((category) => category.name);
    for (const target of Object.values(choices.categories)) {
        if (target.kind === "preset" && presetKey(target.presetName, income) !== own) {
            labels.push(ledger.presetLabel(target.presetName));
        }
        if (target.kind === "sub" && "presetName" in target.parent) {
            labels.push(ledger.presetLabel(target.parent.presetName));
        }
    }
    return new Set(labels.map(capitalizeCategoryName));
}

function untouchedPreset(row: OutlayrLedgerState["categories"][number] | undefined, presetLabel: PresetLabel): boolean {
    return (
        row?.preset != null &&
        !row.customName &&
        capitalizeCategoryName(row.name) === capitalizeCategoryName(presetLabel(row.preset))
    );
}

export function keptCategoryNames(
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): Map<string, string> {
    const sources = new Map<string, CategoryView[]>();
    for (const view of analysis.categories) {
        const target = choices.categories[view.uid];
        const key = target == null ? null : matchedKey(target, view.income);
        if (key != null) {
            sources.set(key, [...(sources.get(key) ?? []), view]);
        }
    }
    const kept = new Map<string, string>();
    for (const [key, views] of sources) {
        const [view] = views;
        if (view == null || views.length > 1) {
            continue;
        }
        const name = capitalizeCategoryName(view.title);
        if (name === "") {
            continue;
        }
        if (key.startsWith("existing:")) {
            const row = ledger.categories.find((category) => `existing:${category.id}` === key);
            if (!untouchedPreset(row, ledger.presetLabel) || capitalizeCategoryName(row?.name ?? "") === name) {
                continue;
            }
        }
        const others = analysis.categories.filter(
            (other) =>
                other.uid !== view.uid &&
                other.income === view.income &&
                choices.categories[other.uid]?.kind !== "skip" &&
                capitalizeCategoryName(other.title) === name
        );
        if (others.length === 0 && !plannedLabels(choices, ledger, view.income, key).has(name)) {
            kept.set(key, name);
        }
    }
    return kept;
}

function ensurePreset(name: string, income: boolean, planned: PlannedCategories): string {
    const key = presetKey(name, income);
    if (!planned.has(key)) {
        const pool = income ? SUGGESTED_CATEGORY_PRESETS.income : SUGGESTED_CATEGORY_PRESETS.expense;
        const preset = pool.find((item) => item.name === name);
        planned.set(key, {
            color: preset?.color ?? CATEGORY_PALETTE[0],
            existingId: null,
            icon: preset?.icon ?? OTHER_ICON,
            income,
            key,
            name: planned.presetLabel(name),
            parent: null,
            preset: presetFor(name, income),
        });
    }
    return key;
}

function ensureExisting(id: string, income: boolean, planned: PlannedCategories, ledger?: OutlayrLedgerState): string {
    const key = `existing:${id}`;
    if (!planned.has(key)) {
        const row = ledger?.categories.find((category) => category.id === id);
        planned.set(key, {
            color: row?.color ?? CATEGORY_PALETTE[0],
            existingId: id,
            icon: row?.icon ?? OTHER_ICON,
            income: row?.income ?? income,
            key,
            name: row?.name ?? "",
            parent: null,
        });
    }
    return key;
}

/** A parent named by another source category follows wherever that category lands, or drops when left out. */
function parentOf(
    choice: Extract<CategoryTarget, { kind: "sub" }>,
    income: boolean,
    planned: PlannedCategories,
    choices: Record<string, CategoryTarget>
): PlannedCategory["parent"] {
    if ("categoryId" in choice.parent) {
        return { categoryId: choice.parent.categoryId };
    }
    if ("presetName" in choice.parent) {
        return { key: ensurePreset(choice.parent.presetName, income, planned) };
    }
    const owner = choices[choice.parent.mmUid];
    if (owner?.kind === "existing") {
        return { categoryId: owner.categoryId };
    }
    if (owner?.kind === "preset") {
        return { key: ensurePreset(owner.presetName, income, planned) };
    }
    if (owner?.kind === "new") {
        return { key: `mm:${choice.parent.mmUid}` };
    }
    return null;
}

function parentDisplayName(
    category: PlannedCategory,
    planned: ReadonlyMap<string, PlannedCategory>,
    ledger: OutlayrLedgerState
): string | null {
    const { parent } = category;
    if (parent == null) {
        return null;
    }
    if ("categoryId" in parent) {
        return ledger.categories.find((row) => row.id === parent.categoryId)?.name ?? null;
    }
    return planned.get(parent.key)?.name ?? null;
}

function parentDepth(
    category: PlannedCategory,
    planned: ReadonlyMap<string, PlannedCategory>,
    seen: ReadonlySet<string>
): number {
    const { parent } = category;
    if (parent == null || !("key" in parent) || seen.has(parent.key)) {
        return 0;
    }
    const next = planned.get(parent.key);
    return next == null ? 1 : 1 + parentDepth(next, planned, new Set([...seen, parent.key]));
}

// Outlayr rejects two categories sharing a name in one namespace, parents and children alike; renaming happens here
// because the plan is the last point that can still change what gets created.
function uniquePlannedNames(planned: PlannedCategories, ledger: OutlayrLedgerState): void {
    for (const income of [false, true]) {
        const taken = new Set<string>();
        const add = (name: string) => {
            const key = capitalizeCategoryName(name);
            if (key !== "") {
                taken.add(key);
            }
        };
        for (const category of ledger.categories) {
            if (category.income === income) {
                add(category.name);
            }
        }
        const candidates: PlannedCategory[] = [];
        for (const category of planned.values()) {
            if (category.income !== income) {
                continue;
            }
            // Presets and rows mapped onto an Outlayr category already exist under that name.
            if (category.existingId != null || category.key.startsWith("preset:")) {
                add(category.name);
            } else {
                candidates.push(category);
            }
        }
        candidates.sort(
            (left, right) => parentDepth(left, planned, new Set()) - parentDepth(right, planned, new Set())
        );
        for (const category of candidates) {
            let { name } = category;
            if (capitalizeCategoryName(name) !== "" && taken.has(capitalizeCategoryName(name))) {
                const parent = parentDisplayName(category, planned, ledger);
                const base = parent == null ? name : `${name} (${parent})`;
                name = base;
                let suffix = 2;
                while (taken.has(capitalizeCategoryName(name))) {
                    name = `${base} ${suffix}`;
                    suffix += 1;
                }
                planned.set(category.key, { ...category, name });
            }
            add(name);
        }
    }
}

function orderCategories(categories: PlannedCategory[]): PlannedCategory[] {
    const pending = [...categories];
    const placed = new Set<string>();
    const ordered: PlannedCategory[] = [];
    while (pending.length > 0) {
        const index = pending.findIndex(
            (category) => category.parent == null || !("key" in category.parent) || placed.has(category.parent.key)
        );
        if (index === -1) {
            ordered.push(...pending);
            break;
        }
        const [category] = pending.splice(index, 1);
        if (category == null) {
            break;
        }
        ordered.push(category);
        placed.add(category.key);
    }
    return ordered;
}

/** The existing Outlayr account each non-skipped source account lands in, or null when it opens a new one. */
function landingTargets(choices: ImportChoices): Map<string, string | null> {
    const targets = new Map<string, string | null>();
    for (const [uid, choice] of Object.entries(choices.accounts)) {
        if (choice.kind === "skip") {
            continue;
        }
        const resolved = resolveAccount(uid, choices.accounts);
        const target = resolved == null ? undefined : choices.accounts[resolved];
        if (target?.kind === "existing") {
            targets.set(uid, target.accountId);
        } else if (target?.kind === "new") {
            targets.set(uid, null);
        }
    }
    return targets;
}

function overlapMatches(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): ReadonlySet<string> {
    return analysis.overlap == null
        ? new Set<string>()
        : matchedEntryUids(snapshot, ledger, analysis.overlap.outlayrFirstDay, landingTargets(choices));
}

/** The source entries a "skip matches" start would drop with these account choices, for the UIs to count. */
export function skipMatchCount(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): number {
    return overlapMatches(snapshot, analysis, choices, ledger).size;
}

// The gap must come from the movements the plan writes, not the whole backup: a cutoff leaves later entries behind.
export function writtenSnapshot(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): ImportSnapshot {
    const matched = overlapMatches(snapshot, analysis, choices, ledger);
    return {
        ...snapshot,
        entries: snapshot.entries.filter((entry) => !droppedEntry(entry, choices, analysis, matched)),
        transfers: snapshot.transfers.filter((transfer) => !droppedTransfer(transfer, choices, analysis)),
    };
}

export function writtenBalanceGaps(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): BalanceGap[] {
    const gaps = balanceGaps(writtenSnapshot(snapshot, analysis, choices, ledger));
    // Only a new account takes an opening balance; an existing one keeps its own.
    return gaps.filter((gap) => {
        const target = resolveAccount(gap.accountUid, choices.accounts);
        return target != null && choices.accounts[target]?.kind === "new";
    });
}

function droppedEntry(
    entry: SourceEntry,
    choices: ImportChoices,
    analysis: ImportAnalysis,
    matched: ReadonlySet<string>
): boolean {
    if (choices.start.kind === "cutoff") {
        return analysis.overlap != null && entry.day >= analysis.overlap.outlayrFirstDay;
    }
    if (choices.start.kind === "skipMatches") {
        return matched.has(entry.uid);
    }
    return false;
}

function droppedTransfer(transfer: SourceTransfer, choices: ImportChoices, analysis: ImportAnalysis): boolean {
    return (
        choices.start.kind === "cutoff" && analysis.overlap != null && transfer.day >= analysis.overlap.outlayrFirstDay
    );
}

function transferNote(title: string | undefined): string {
    const trimmed = title?.trim() ?? "";
    return trimmed === "" ? "Transfer" : `Transfer ${trimmed}`;
}

function planAccounts(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState,
    written: ImportSnapshot
): PlannedAccount[] {
    const accountByUid = new Map(snapshot.accounts.map((account) => [account.uid, account]));
    const viewByUid = new Map(analysis.accounts.map((account) => [account.uid, account]));
    const gapByUid = new Map(balanceGaps(written).map((gap) => [gap.accountUid, gap]));
    const accounts: PlannedAccount[] = [];
    for (const [uid, choice] of Object.entries(choices.accounts)) {
        if (choice.kind !== "new" && choice.kind !== "existing") {
            continue;
        }
        const source = accountByUid.get(uid);
        const view = viewByUid.get(uid);
        if (source == null) {
            continue;
        }
        const members = memberUids(uid, choices.accounts);
        const touches = (accountUid: string | null) => accountUid != null && members.includes(accountUid);
        const days = [
            ...snapshot.entries.filter((entry) => touches(entry.accountUid)).map((entry) => entry.day),
            ...snapshot.transfers
                .filter((transfer) => touches(transfer.fromAccountUid) || touches(transfer.toAccountUid))
                .map((transfer) => transfer.day),
            ...members.map((member) => accountByUid.get(member)?.openingDay ?? ""),
        ]
            .filter((day) => day !== "")
            .sort();
        let gapCents = 0;
        let hasGap = false;
        let storedCents = 0;
        let hasStored = false;
        for (const member of members) {
            const memberAccount = accountByUid.get(member);
            if (memberAccount?.storedBalance != null) {
                storedCents += cents(memberAccount.storedBalance);
                hasStored = true;
            }
        }
        // A blank member only shifts the gap when the person asked to match the stated balance.
        const nettingStored = members.some(
            (member) => accountByUid.get(member)?.storedBalance != null && choices.matchBalances[member] !== false
        );
        for (const member of members) {
            const memberAccount = accountByUid.get(member);
            if (memberAccount != null && memberAccount.storedBalance == null) {
                // A blank member's movements still land in the target, so the gap nets them when matching.
                if (hasStored && nettingStored) {
                    const movements = cents(accountMovementBalance(written, memberAccount));
                    if (movements !== 0) {
                        gapCents -= movements;
                        hasGap = true;
                    }
                }
                continue;
            }
            // The opening balance is not a movement, so it starts the account even when matching is off.
            if (memberAccount != null && memberAccount.openingBalance != null && memberAccount.openingBalance !== 0) {
                gapCents += cents(memberAccount.openingBalance);
                hasGap = true;
            }
            if (choices.matchBalances[member] === false) {
                continue;
            }
            const gap = gapByUid.get(member);
            if (gap == null) {
                continue;
            }
            gapCents += cents(gap.stored - gap.computed);
            hasGap = true;
        }
        const ledgerAccount =
            choice.kind === "existing" ? ledger.accounts.find((account) => account.id === choice.accountId) : undefined;
        const [firstDay] = days;
        accounts.push({
            color: view?.color ?? nearestPaletteColor(source.mmColor),
            currency: source.currency,
            existingId: choice.kind === "existing" ? choice.accountId : null,
            // An existing account already holds its own balance, so the source's alone says nothing about it.
            expectedBalance: hasStored && choice.kind !== "existing" ? storedCents / 100 : null,
            icon: view?.icon ?? outlayrIconFor(source.mmIcon),
            initialBalance: choice.kind === "existing" || !hasGap ? 0 : gapCents / 100,
            initialBalanceDate: firstDay == null ? new Date() : dayStart(firstDay, ledger.offsetAt),
            key: uid,
            kind:
                choice.kind === "new"
                    ? choice.accountKind
                    : (ledgerAccount?.kind ?? suggestAccountKind(source.title, source.mmIcon, source.storedBalance)),
            name: source.title.trim(),
        });
    }
    return accounts;
}

function planCategories(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): PlannedCategories {
    const planned = new PlannedCategories(ledger.presetLabel);
    const categoryByUid = new Map(snapshot.categories.map((category) => [category.uid, category]));
    const kept = keptCategoryNames(analysis, choices, ledger);
    for (const view of analysis.categories) {
        const choice = choices.categories[view.uid];
        const source = categoryByUid.get(view.uid);
        if (choice == null || choice.kind === "skip" || source == null) {
            continue;
        }
        if (choice.kind === "preset" || choice.kind === "existing") {
            const key =
                choice.kind === "preset"
                    ? ensurePreset(choice.presetName, view.income, planned)
                    : ensureExisting(choice.categoryId, view.income, planned, ledger);
            const name = kept.get(key);
            const category = planned.get(key);
            if (name != null && category != null) {
                planned.set(key, { ...category, name, ...(category.existingId != null && { renamesExisting: true }) });
            }
        } else if (choice.kind === "new") {
            const key = `mm:${view.uid}`;
            planned.set(key, {
                color: view.color,
                existingId: null,
                icon: view.icon,
                income: view.income,
                key,
                name: view.title.trim(),
                parent: null,
            });
        } else {
            const key = `mm:${view.uid}`;
            planned.set(key, {
                color: view.color,
                existingId: null,
                icon: view.icon,
                income: view.income,
                key,
                name: view.title.trim(),
                parent: parentOf(choice, view.income, planned, choices.categories),
            });
        }
    }
    uniquePlannedNames(planned, ledger);
    return planned;
}

function planPairTransfers(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    matched: ReadonlySet<string>,
    offsetAt: OffsetAt
) {
    const consumed = new Set<string>();
    const transfers: PlannedTransfer[] = [];
    if (!choices.pairsAsTransfers) {
        return { consumed, transfers };
    }
    for (const pair of analysis.uncategorized.pairs) {
        const outgoing = snapshot.entries.find((entry) => entry.uid === pair.outUid);
        const incoming = snapshot.entries.find((entry) => entry.uid === pair.inUid);
        if (outgoing == null || incoming == null) {
            continue;
        }
        if (droppedEntry(outgoing, choices, analysis, matched) || droppedEntry(incoming, choices, analysis, matched)) {
            continue;
        }
        const fromKey = outgoing.accountUid == null ? null : resolveAccount(outgoing.accountUid, choices.accounts);
        const toKey = incoming.accountUid == null ? null : resolveAccount(incoming.accountUid, choices.accounts);
        if (fromKey == null || toKey == null || fromKey === toKey || !(outgoing.amount > 0 && incoming.amount > 0)) {
            continue;
        }
        consumed.add(outgoing.uid);
        consumed.add(incoming.uid);
        transfers.push({
            date: entryDate(outgoing.day, outgoing.createdAt, offsetAt),
            fromAccountKey: fromKey,
            fromAmount: outgoing.amount,
            fromCurrency: outgoing.currency,
            note: "",
            toAccountKey: toKey,
            toAmount: incoming.amount,
            toCurrency: incoming.currency,
        });
    }
    return { consumed, transfers };
}

function planPlainEntries(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    planned: PlannedCategories,
    matched: ReadonlySet<string>,
    consumed: ReadonlySet<string>,
    offsetAt: OffsetAt
): PlannedEntry[] {
    const entries: PlannedEntry[] = [];
    // Merges and existing targets share the source account's currency, so the source's is the target's.
    const accountCurrency = new Map(snapshot.accounts.map((account) => [account.uid, account.currency]));
    for (const entry of snapshot.entries) {
        if (consumed.has(entry.uid) || droppedEntry(entry, choices, analysis, matched)) {
            continue;
        }
        const categoryKey =
            entry.categoryUid == null
                ? null
                : categoryChoiceKey(entry.categoryUid, entry.income, choices.categories, planned);
        const face = bookedFace(entry, accountCurrency.get(entry.accountUid ?? ""));
        entries.push({
            accountKey: entry.accountUid == null ? null : resolveAccount(entry.accountUid, choices.accounts),
            amount: face.amount,
            categoryKey,
            currency: face.currency,
            date: entryDate(entry.day, entry.createdAt, offsetAt),
            exchangeRate: frozenRate(face, entry.defaultAmount, snapshot.defaultCurrency),
            income: entry.income,
            note: entry.note.trim(),
            unreviewed: false,
        });
    }
    return entries;
}

function planRecordedTransfers(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    offsetAt: OffsetAt
) {
    const accountByUid = new Map(snapshot.accounts.map((account) => [account.uid, account]));
    const entries: PlannedEntry[] = [];
    const transfers: PlannedTransfer[] = [];
    for (const transfer of snapshot.transfers) {
        if (droppedTransfer(transfer, choices, analysis)) {
            continue;
        }
        const fromKey =
            transfer.fromAccountUid == null ? null : resolveAccount(transfer.fromAccountUid, choices.accounts);
        const toKey = transfer.toAccountUid == null ? null : resolveAccount(transfer.toAccountUid, choices.accounts);
        if (fromKey != null && toKey != null && fromKey !== toKey && transfer.fromAmount > 0 && transfer.toAmount > 0) {
            transfers.push({
                date: entryDate(transfer.day, transfer.createdAt, offsetAt),
                fromAccountKey: fromKey,
                fromAmount: transfer.fromAmount,
                fromCurrency: transfer.fromCurrency,
                note: transfer.note,
                toAccountKey: toKey,
                toAmount: transfer.toAmount,
                toCurrency: transfer.toCurrency,
            });
            continue;
        }
        if (fromKey != null && toKey == null && transfer.fromAmount > 0) {
            entries.push(
                transferEntry(
                    transfer,
                    fromKey,
                    false,
                    transfer.fromAmount,
                    transfer.fromCurrency,
                    accountByUid.get(transfer.toAccountUid ?? "")?.title,
                    offsetAt
                )
            );
        } else if (toKey != null && fromKey == null && transfer.toAmount > 0) {
            entries.push(
                transferEntry(
                    transfer,
                    toKey,
                    true,
                    transfer.toAmount,
                    transfer.toCurrency,
                    accountByUid.get(transfer.fromAccountUid ?? "")?.title,
                    offsetAt
                )
            );
        }
    }
    return { entries, transfers };
}

function planBudgets(
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState,
    planned: PlannedCategories
): ImportPlan["budgets"] {
    const budgetSums = new Map<string, number>();
    for (const view of analysis.categories) {
        if (view.limit == null || choices.budgets[view.uid] !== true) {
            continue;
        }
        const target = choices.categories[view.uid];
        if (target == null || target.kind === "skip") {
            continue;
        }
        const key = categoryChoiceKey(view.uid, view.income, choices.categories, planned);
        if (key == null) {
            continue;
        }
        const plannedCategory = planned.get(key);
        if (plannedCategory?.existingId != null && ledger.budgetCategoryIds.includes(plannedCategory.existingId)) {
            continue;
        }
        budgetSums.set(key, (budgetSums.get(key) ?? 0) + view.limit);
    }
    return [...budgetSums.entries()].map(([categoryKey, amount]) => ({ amount, categoryKey }));
}

export function buildImportPlan(
    snapshot: ImportSnapshot,
    analysis: ImportAnalysis,
    choices: ImportChoices,
    ledger: OutlayrLedgerState
): ImportPlan {
    const accounts = planAccounts(
        snapshot,
        analysis,
        choices,
        ledger,
        writtenSnapshot(snapshot, analysis, choices, ledger)
    );
    const planned = planCategories(snapshot, analysis, choices, ledger);
    const matched = overlapMatches(snapshot, analysis, choices, ledger);
    const pairs = planPairTransfers(snapshot, analysis, choices, matched, ledger.offsetAt);
    const entries = planPlainEntries(snapshot, analysis, choices, planned, matched, pairs.consumed, ledger.offsetAt);
    const recorded = planRecordedTransfers(snapshot, analysis, choices, ledger.offsetAt);
    entries.push(...recorded.entries);
    const transfers = [...pairs.transfers, ...recorded.transfers];
    applyUncategorized(entries, choices.uncategorized, planned, ledger);
    entries.sort((left, right) => left.date.getTime() - right.date.getTime());
    transfers.sort((left, right) => left.date.getTime() - right.date.getTime());
    return {
        accounts,
        budgets: planBudgets(analysis, choices, ledger, planned),
        categories: orderCategories([...planned.values()]),
        entries,
        ledgerCurrency: ledger.currencyChosen ? null : snapshot.defaultCurrency,
        transfers,
    };
}

function transferEntry(
    transfer: SourceTransfer,
    accountKey: string,
    income: boolean,
    amount: number,
    currency: string,
    otherTitle: string | undefined,
    offsetAt: OffsetAt
): PlannedEntry {
    return {
        accountKey,
        amount,
        categoryKey: null,
        currency,
        date: entryDate(transfer.day, transfer.createdAt, offsetAt),
        exchangeRate: null,
        income,
        note: transferNote(otherTitle),
        unreviewed: false,
    };
}

function applyUncategorized(
    entries: PlannedEntry[],
    choice: ImportChoices["uncategorized"],
    planned: PlannedCategories,
    ledger: OutlayrLedgerState
): void {
    if (choice === "leave") {
        return;
    }
    const needs = { expense: false, income: false };
    for (const entry of entries) {
        if (entry.categoryKey == null) {
            if (entry.income) {
                needs.income = true;
            } else {
                needs.expense = true;
            }
        }
    }
    if (choice === "review") {
        for (const entry of entries) {
            entry.unreviewed = entry.categoryKey == null;
        }
        return;
    }
    if (needs.expense) {
        const key = otherKey(false, planned, ledger);
        for (const entry of entries) {
            if (!entry.income && entry.categoryKey == null) {
                entry.categoryKey = key;
            }
        }
    }
    if (needs.income) {
        const key = otherKey(true, planned, ledger);
        for (const entry of entries) {
            if (entry.income && entry.categoryKey == null) {
                entry.categoryKey = key;
            }
        }
    }
}

function otherKey(income: boolean, planned: PlannedCategories, ledger: OutlayrLedgerState): string {
    const name = income ? "Other income" : "Other";
    const label = normalizeLabel(name);
    for (const category of planned.values()) {
        if (category.income === income && normalizeLabel(category.name) === label) {
            return category.key;
        }
    }
    const existing = ledger.categories.find(
        (category) => category.income === income && normalizeLabel(category.name) === label
    );
    if (existing != null) {
        return ensureExisting(existing.id, income, planned, ledger);
    }
    const key = income ? "other:in" : "other:out";
    planned.set(key, {
        color: CATEGORY_PALETTE[income ? 12 : 0],
        existingId: null,
        icon: OTHER_ICON,
        income,
        key,
        name,
        parent: null,
    });
    return key;
}
