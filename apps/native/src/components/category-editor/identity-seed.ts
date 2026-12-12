import type { IdentitySelection } from "@/components/identity-picker-shared";
import { EMPTY_DRAFT } from "@/contexts/identity-draft-context";
import { CATEGORY_PALETTE } from "@/data/categories-core";
import type { Category } from "@/data/categories-core";
import type { TranslatableKey } from "@/i18n/catalog";

export function categoryIdentitySeed(
    mode: "create" | "edit",
    loaded: Category | null,
    parent: Category | null
): IdentitySelection {
    if (mode === "edit") {
        // The raw icon/emoji, not the resolved fallback, so an unknown glyph is not rewritten on save.
        return loaded
            ? {
                  color: loaded.color ?? CATEGORY_PALETTE[0],
                  emoji: loaded.emoji ?? null,
                  icon: loaded.icon ?? null,
                  photoColor: null,
                  photoUri: null,
              }
            : EMPTY_DRAFT;
    }
    return parent ? { ...EMPTY_DRAFT, color: parent.color ?? CATEGORY_PALETTE[0] } : EMPTY_DRAFT;
}

export function categoryCreatesIncome(mode: "create" | "edit", parentId: string | null, atExpenseLimit: boolean) {
    return mode === "create" && parentId === null && atExpenseLimit;
}

export function categoryColorFollowsSiblings(mode: "create" | "edit", parentId: string | null, colorTouched: boolean) {
    return mode === "create" && parentId === null && !colorTouched;
}

/** An edit tolerates an empty symbol only where the stored category never carried one. */
export function categoryIsSaveable(
    mode: "create" | "edit",
    name: string,
    symbolEmpty: boolean,
    stored: Pick<Category, "emoji" | "icon"> | null
): boolean {
    if (name.trim() === "") {
        return false;
    }
    if (!symbolEmpty) {
        return true;
    }
    return mode === "edit" && stored != null && stored.icon == null && stored.emoji == null;
}

export function categoryKindKey(edited: Category | null): TranslatableKey {
    if (edited == null) {
        return "categories.kind.category";
    }
    if (edited.parentId != null) {
        return "categories.kind.subcategory";
    }
    return edited.income ? "categories.kind.income" : "categories.kind.expense";
}
