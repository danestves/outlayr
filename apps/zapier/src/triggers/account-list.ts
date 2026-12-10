import { defineTrigger } from "zapier-platform-core";
import type { ZObject } from "zapier-platform-core";

import { callTool } from "../mcp.js";

interface Account {
    id: string;
    name: string;
}

const perform = async (z: ZObject) => {
    const result = await callTool<{ accounts: Account[] }>(z, "account_balances", {});
    return result.accounts.map((account) => ({ id: account.id, name: account.name }));
};

const trigger = defineTrigger({
    display: { hidden: true },
    key: "account_list",
    noun: "Account",
    operation: {
        perform,
        type: "polling",
    },
});

export default trigger;
