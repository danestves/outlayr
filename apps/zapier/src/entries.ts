/* oxlint-disable anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, anti-slop/no-unsafe-dictionary-type -- Webhook bodies arrive as raw JSON; the guards here narrow them into Entry. */
import type { PlainOutputField } from "zapier-platform-core";

export interface Entry {
    account: string;
    amount: number;
    category: string;
    currency: string;
    date: string;
    id: string;
    income: boolean;
    note: string;
}

export interface SearchRow {
    account: string | null;
    amount: number;
    category: string | null;
    currency: string | null;
    date: string;
    id: string;
    kind: string;
    note: string;
}

export const ENTRY_OUTPUT_FIELDS: PlainOutputField[] = [
    { key: "id", label: "ID", type: "string" },
    { key: "date", label: "Date", type: "string" },
    { key: "amount", label: "Amount", type: "number" },
    { key: "currency", label: "Currency", type: "string" },
    { key: "category", label: "Category", type: "string" },
    { key: "account", label: "Account", type: "string" },
    { key: "income", label: "Income", type: "boolean" },
    { key: "note", label: "Note", type: "string" },
];

export const ENTRY_SAMPLE = {
    account: "Checking",
    amount: 24.5,
    category: "Groceries",
    currency: "USD",
    date: "2026-07-01T14:32:00.000Z",
    id: "2f3c1b4a-5d6e-4f7a-8b9c-0d1e2f3a4b5c",
    income: false,
    note: "Whole Foods",
};

const isRecord = (value: unknown): value is { [key: string]: unknown } =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** Returns the entry from an `entry.filed` webhook, and nothing for `ping` or unknown events. */
export const entryFromWebhook = (body: unknown): Entry | undefined => {
    if (!isRecord(body) || body["type"] !== "entry.filed" || !isRecord(body["data"])) {
        return undefined;
    }
    const { entry } = body["data"];
    if (!isRecord(entry)) {
        return undefined;
    }
    return {
        account: text(entry["account"]),
        amount: typeof entry["amount"] === "number" ? entry["amount"] : 0,
        category: text(entry["category"]),
        currency: text(entry["currency"]),
        date: text(entry["date"]),
        id: text(entry["id"]),
        income: entry["income"] === true,
        note: text(entry["note"]),
    };
};

export const entryFromSearch = (row: SearchRow): Entry => ({
    account: row.account ?? "",
    amount: row.amount,
    category: row.category ?? "",
    currency: row.currency ?? "",
    date: row.date,
    id: row.id,
    income: row.kind === "income",
    note: row.note,
});
