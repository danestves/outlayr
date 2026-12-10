import { defineCreate, defineInputFields } from "zapier-platform-core";
import type { Bundle, InferInputData, PlainOutputField, ZObject } from "zapier-platform-core";

import { callTool } from "../mcp.js";

const inputFields = defineInputFields([
    {
        choices: { Expense: "Expense", Income: "Income" },
        default: "Expense",
        helpText: "Expense takes money out; income puts it in.",
        key: "type",
        label: "Type",
        required: true,
        type: "string",
    },
    { key: "amount", label: "Amount", required: true, type: "number" },
    {
        helpText: "An ISO 4217 code such as USD, or USDT or USDC. Defaults to your main currency.",
        key: "currency",
        label: "Currency",
        required: false,
        type: "string",
    },
    {
        dynamic: "category_list.id.name",
        helpText:
            "Outlayr fills the category from a merchant rule or a past entry with the same note when left empty. Otherwise the action fails asking for one.",
        key: "categoryId",
        label: "Category",
        required: false,
    },
    {
        helpText: "The merchant or a short description. Outlayr reuses where the same note went last time.",
        key: "note",
        label: "Note",
        required: false,
        type: "text",
    },
    {
        helpText: "YYYY-MM-DD in your Outlayr time zone. Defaults to now.",
        key: "date",
        label: "Date",
        required: false,
        type: "string",
    },
    {
        helpText: "The name of an account in Outlayr, optional.",
        key: "account",
        label: "Account Name",
        required: false,
        type: "string",
    },
    {
        helpText: "Up to 10 tag names. A tag that does not exist is created.",
        key: "tags",
        label: "Tags",
        list: true,
        required: false,
        type: "string",
    },
    {
        helpText: "Map an ID from your trigger, such as a transaction ID, so a replayed Zap does not log this twice.",
        key: "idempotencyKey",
        label: "Unique ID",
        required: false,
        type: "string",
    },
]);

type Inputs = InferInputData<typeof inputFields>;

interface LoggedEntry {
    account: string | null;
    amount: number;
    category: string | null;
    categoryId: string | null;
    currency: string;
    date: string;
    id: string;
    kind: string;
    note: string;
    tags: string[];
    version: number;
}

const outputFields: PlainOutputField[] = [
    { key: "id", label: "ID", type: "string" },
    { key: "date", label: "Date", type: "string" },
    { key: "amount", label: "Amount", type: "number" },
    { key: "currency", label: "Currency", type: "string" },
    { key: "category", label: "Category", type: "string" },
    { key: "categoryId", label: "Category ID", type: "string" },
    { key: "account", label: "Account", type: "string" },
    { key: "kind", label: "Kind", type: "string" },
    { key: "note", label: "Note", type: "string" },
    { key: "tags", label: "Tags", list: true, type: "string" },
    { key: "version", label: "Version", type: "number" },
];

const perform = async (z: ZObject, bundle: Bundle<Inputs>) => {
    const input = bundle.inputData;
    const idempotencyKey = input.idempotencyKey?.trim();
    const args = {
        account: input.account,
        amount: input.amount,
        categoryId: input.categoryId,
        currency: input.currency,
        date: input.date,
        kind: input.type === "Income" ? "income" : "expense",
        note: input.note,
        tags: input.tags,
    };
    return callTool<LoggedEntry>(z, "log_entry", idempotencyKey ? { ...args, idempotencyKey } : args);
};

export default defineCreate({
    display: {
        description: "Logs an expense or income in Outlayr.",
        label: "Create Entry",
    },
    key: "create_entry",
    noun: "Entry",
    operation: {
        inputFields,
        outputFields,
        perform,
        sample: {
            account: "Checking",
            amount: 24.5,
            category: "Groceries",
            categoryId: "9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d",
            currency: "USD",
            date: "2026-07-01",
            id: "2f3c1b4a-5d6e-4f7a-8b9c-0d1e2f3a4b5c",
            kind: "expense",
            note: "Whole Foods",
            tags: ["groceries"],
            version: 42,
        },
    },
});
