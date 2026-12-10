import { defineTrigger } from "zapier-platform-core";
import type { Bundle, ZObject } from "zapier-platform-core";

import type { Entry, SearchRow } from "../entries.js";
import { ENTRY_OUTPUT_FIELDS, ENTRY_SAMPLE, entryFromSearch, entryFromWebhook } from "../entries.js";
import { subscribe, unsubscribe } from "../hooks.js";
import { callTool } from "../mcp.js";

export const perform = (_z: ZObject, bundle: Bundle): Entry[] => {
    const entry = entryFromWebhook(bundle.cleanedRequest);
    return entry === undefined ? [] : [entry];
};

const performList = async (z: ZObject): Promise<Entry[]> => {
    const { entries } = await callTool<{ entries: SearchRow[] }>(z, "search_transactions", { limit: 3 });
    return entries.map(entryFromSearch);
};

const performSubscribe = async (z: ZObject, bundle: Bundle) => {
    if (!bundle.targetUrl) {
        throw new z.errors.Error("Zapier did not send a callback URL to subscribe.");
    }
    return { id: await subscribe(z, bundle.targetUrl) };
};

const performUnsubscribe = async (z: ZObject, bundle: Bundle) => {
    const id = bundle.subscribeData?.id;
    if (id) {
        await unsubscribe(z, id);
    }
    return {};
};

export default defineTrigger({
    display: {
        description: "Triggers when an expense or income is logged in Outlayr.",
        label: "New Entry",
    },
    key: "new_entry",
    noun: "Entry",
    operation: {
        outputFields: ENTRY_OUTPUT_FIELDS,
        perform,
        performList,
        performSubscribe,
        performUnsubscribe,
        sample: ENTRY_SAMPLE,
        type: "hook",
    },
});
