import { defineTrigger } from "zapier-platform-core";
import type { ZObject } from "zapier-platform-core";

import { callTool } from "../mcp.js";

interface Category {
    id: string;
    name: string | null;
}

const perform = async (z: ZObject) => {
    const result = await callTool<{ categories: Category[] }>(z, "list_categories", {});
    return result.categories.flatMap((category) =>
        category.name === null ? [] : [{ id: category.id, name: category.name }]
    );
};

const trigger = defineTrigger({
    display: { hidden: true },
    key: "category_list",
    noun: "Category",
    operation: {
        perform,
        type: "polling",
    },
});

export default trigger;
