import { defineInputFields, defineSearch } from "zapier-platform-core";
import type { Bundle, InferInputData, ZObject } from "zapier-platform-core";

import type { Entry, SearchRow } from "../entries.js";
import { ENTRY_OUTPUT_FIELDS, ENTRY_SAMPLE, entryFromSearch } from "../entries.js";
import { callTool } from "../mcp.js";

const inputFields = defineInputFields([
    {
        helpText: "Matches the note, ignoring case.",
        key: "query",
        label: "Query",
        required: false,
        type: "string",
    },
    { dynamic: "category_list.id.name", key: "categoryId", label: "Category", required: false },
    {
        helpText: "YYYY-MM-DD in your Outlayr time zone, inclusive.",
        key: "from",
        label: "From Date",
        required: false,
        type: "string",
    },
    {
        helpText: "YYYY-MM-DD in your Outlayr time zone, inclusive.",
        key: "to",
        label: "To Date",
        required: false,
        type: "string",
    },
]);

type Inputs = InferInputData<typeof inputFields>;

const perform = async (z: ZObject, bundle: Bundle<Inputs>): Promise<Entry[]> => {
    const input = bundle.inputData;
    const result = await callTool<{ entries: SearchRow[] }>(z, "search_transactions", {
        categoryId: input.categoryId,
        from: input.from,
        limit: 50,
        query: input.query,
        to: input.to,
    });
    return result.entries.map(entryFromSearch);
};

export default defineSearch({
    display: {
        description: "Finds an entry by its note, category or date range.",
        label: "Find Entry",
    },
    key: "find_entry",
    noun: "Entry",
    operation: {
        inputFields,
        outputFields: ENTRY_OUTPUT_FIELDS,
        perform,
        sample: ENTRY_SAMPLE,
    },
});
