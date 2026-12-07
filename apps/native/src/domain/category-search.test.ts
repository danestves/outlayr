import { describe, expect, it } from "vite-plus/test";

import type { Category, CategoryWithChildren } from "@/data/categories-core";

import { searchCategoryTree } from "./category-search";

function category(id: string, name: string, parentId: string | null): Category {
    return {
        color: "#34C759",
        customName: false,
        dateCreated: new Date(0),
        deletedAt: null,
        emoji: null,
        icon: "ShoppingCart01",
        id,
        income: false,
        name,
        parentId,
        preset: null,
        sortOrder: 0,
        updatedAt: new Date(0),
    };
}

function tree(...parents: [string, string, [string, string][]][]): CategoryWithChildren[] {
    return parents.map(([id, name, children]) => ({
        ...category(id, name, null),
        children: children.map(([childId, childName]) => category(childId, childName, id)),
    }));
}

describe("searchCategoryTree", () => {
    it("matches across diacritics in both directions", () => {
        const accented = tree(["cafe", "Café", []]);
        expect(searchCategoryTree(accented, "cafe")).toHaveLength(1);
        expect(searchCategoryTree(accented, "café")).toHaveLength(1);
    });
});
