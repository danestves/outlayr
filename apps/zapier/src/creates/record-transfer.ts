import { defineCreate, defineInputFields } from "zapier-platform-core";
import type { Bundle, InferInputData, PlainOutputField, ZObject } from "zapier-platform-core";

import { callTool } from "../mcp.js";

const inputFields = defineInputFields([
    {
        dynamic: "account_list.id.name",
        helpText: "The account the money leaves.",
        key: "fromAccountId",
        label: "From Account",
        required: true,
    },
    {
        dynamic: "account_list.id.name",
        helpText: "The account the money arrives in.",
        key: "toAccountId",
        label: "To Account",
        required: true,
    },
    {
        helpText: "Positive, in the from account's currency.",
        key: "amount",
        label: "Amount",
        required: true,
        type: "number",
    },
    {
        helpText: "What arrives in the to account's currency. Required when the two accounts use different currencies.",
        key: "toAmount",
        label: "To Amount",
        required: false,
        type: "number",
    },
    {
        helpText: "YYYY-MM-DD in your Outlayr time zone. Defaults to now.",
        key: "date",
        label: "Date",
        required: false,
        type: "string",
    },
    { key: "note", label: "Note", required: false, type: "text" },
    {
        helpText: "Map an ID from your trigger, such as a transaction ID, so a replayed Zap does not log this twice.",
        key: "idempotencyKey",
        label: "Unique ID",
        required: false,
        type: "string",
    },
]);

type Inputs = InferInputData<typeof inputFields>;

interface LoggedTransfer {
    amount: number;
    currency: string;
    date: string;
    from: string;
    id: string;
    note: string;
    to: string;
    toAmount: number;
    toCurrency: string;
    version: number;
}

const outputFields: PlainOutputField[] = [
    { key: "id", label: "ID", type: "string" },
    { key: "date", label: "Date", type: "string" },
    { key: "amount", label: "Amount", type: "number" },
    { key: "currency", label: "Currency", type: "string" },
    { key: "toAmount", label: "To Amount", type: "number" },
    { key: "toCurrency", label: "To Currency", type: "string" },
    { key: "from", label: "From Account", type: "string" },
    { key: "to", label: "To Account", type: "string" },
    { key: "note", label: "Note", type: "string" },
    { key: "version", label: "Version", type: "number" },
];

const perform = async (z: ZObject, bundle: Bundle<Inputs>) => {
    const input = bundle.inputData;
    const idempotencyKey = input.idempotencyKey?.trim();
    const args = {
        amount: input.amount,
        date: input.date,
        fromAccountId: input.fromAccountId,
        note: input.note,
        toAccountId: input.toAccountId,
        toAmount: input.toAmount,
    };
    return callTool<LoggedTransfer>(z, "log_transfer", idempotencyKey ? { ...args, idempotencyKey } : args);
};

export default defineCreate({
    display: {
        description: "Records a transfer between two of your Outlayr accounts. Outlayr only logs it; no money moves.",
        label: "Record Transfer",
    },
    key: "record_transfer",
    noun: "Transfer",
    operation: {
        inputFields,
        outputFields,
        perform,
        sample: {
            amount: 100,
            currency: "USD",
            date: "2026-07-01",
            from: "Checking",
            id: "6b5a4c3d-2e1f-4a9b-8c7d-1a2b3c4d5e6f",
            note: "Move to savings",
            to: "Savings",
            toAmount: 100,
            toCurrency: "USD",
            version: 43,
        },
    },
});
