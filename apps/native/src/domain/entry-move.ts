import { capitalizeCategoryName } from "@outlayr/money/category-rules";
import type { Allocation } from "@outlayr/money/split";

export type MoveBlock = "installments" | "repeat" | "hidden" | null;

export interface MoveBlockInput {
    creating: boolean;
    draftInstalls: boolean;
    draftRepeats: boolean;
    feeChildren: boolean;
    feeForId: string | null;
    installmentId: string | null;
    installmentPurchase: boolean;
    /** Live loans linked to this entry: moving it would leave them in the old ledger. */
    loans: boolean;
    recurringType: number;
    transferId: string | null;
}

// Hidden outranks the other reasons: a transfer, fee, split entry or new entry has no single row to move.
export function moveBlock(input: MoveBlockInput): MoveBlock {
    if (input.creating || input.transferId != null || input.feeForId != null || input.feeChildren || input.loans) {
        return "hidden";
    }
    if (input.installmentId != null || input.installmentPurchase || input.draftInstalls) {
        return "installments";
    }
    if (input.recurringType > 0 || input.draftRepeats) {
        return "repeat";
    }
    return null;
}

export interface MoveCategorySource {
    income: boolean;
    name: string | null;
    preset: string | null;
}

export interface MoveCategoryTarget extends MoveCategorySource {
    id: string;
}

export interface MoveCategoryPlan {
    readonly allocations: readonly Allocation[];
    readonly mainId: string | null;
    readonly missing: readonly string[];
}

export interface MoveAllocationSource {
    amount: number;
    category: MoveCategorySource | null;
}

function sameName(source: MoveCategorySource, target: MoveCategoryTarget): boolean {
    return (
        target.income === source.income &&
        source.name != null &&
        target.name != null &&
        capitalizeCategoryName(source.name) === capitalizeCategoryName(target.name)
    );
}

interface TargetMatch {
    readonly id: string | null;
    readonly missing: string | null;
}

function targetIdOf(source: MoveCategorySource | null, targets: readonly MoveCategoryTarget[]): TargetMatch {
    if (source === null) {
        return { id: null, missing: null };
    }
    const presetMatch =
        source.preset == null
            ? undefined
            : targets.find((target) => target.income === source.income && target.preset === source.preset);
    const match = presetMatch ?? targets.find((target) => sameName(source, target));
    if (match !== undefined) {
        return { id: match.id, missing: null };
    }
    return { id: null, missing: source.name ?? source.preset };
}

export function remapCategories(input: {
    allocations: readonly MoveAllocationSource[];
    main: MoveCategorySource | null;
    targets: readonly MoveCategoryTarget[];
}): MoveCategoryPlan {
    const main = targetIdOf(input.main, input.targets);
    const missing = main.missing === null ? [] : [main.missing];
    const allocations = input.allocations.map((allocation) => {
        const remapped = targetIdOf(allocation.category, input.targets);
        if (remapped.missing !== null && !missing.includes(remapped.missing)) {
            missing.push(remapped.missing);
        }
        return { amount: allocation.amount, categoryId: remapped.id };
    });
    return { allocations, mainId: main.id, missing };
}
