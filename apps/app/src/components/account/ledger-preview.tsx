import { SUGGESTED_CATEGORY_PRESETS } from "@outlayr/money/category-rules";
import { useState } from "react";
import type { CSSProperties } from "react";
import { useIntlayer } from "react-intlayer";

import { logoUrl } from "@/components/dashboard/accounts/identity-picker";
import { useDateFormat } from "@/components/dashboard/home/format";
import { usePresetLabel } from "@/components/dashboard/settings/categories/preset-label";
import { MerchantTile } from "@/components/ledger/tiles";
import { useDisplayFormat } from "@/lib/ledger-settings";

const BALANCE = 1214.6;
const CURRENCY = "USD";
const DAY_MS = 86_400_000;
const MONTH_LENGTH = 7;

type Stagger = CSSProperties & { "--i": number };

const stagger = (index: number): Stagger => ({ "--i": index });

const PRESET_COLOR = new Map(
    [...SUGGESTED_CATEGORY_PRESETS.expense, ...SUGGESTED_CATEGORY_PRESETS.income].map((preset) => [
        preset.name,
        preset.color,
    ])
);
const colorOf = (name: string) => PRESET_COLOR.get(name) ?? "var(--color-app-strong)";

const KPIS = [
    { key: "netWorth", previous: 23_568.15, value: 24_180.55 },
    { key: "income", previous: 5980, value: 6240 },
    { key: "spent", previous: 3122.4, value: 3410.2 },
    { key: "left", previous: 1048.35, value: BALANCE },
] as const;

const ROWS = [
    {
        account: "Visa ·· 4821",
        amount: -186.77,
        category: "Groceries",
        daysAgo: 0,
        domain: "costco.com",
        merchant: "Costco",
    },
    { account: "Visa ·· 4821", amount: -14.6, category: "Transport", daysAgo: 0, domain: "uber.com", merchant: "Uber" },
    {
        account: "Amex ·· 1005",
        amount: -24,
        category: "Shopping",
        daysAgo: 1,
        domain: "amazon.com",
        merchant: "Amazon",
    },
    {
        account: "Visa ·· 4821",
        amount: -11,
        category: "Dining Out",
        daysAgo: 2,
        domain: "chipotle.com",
        merchant: "Chipotle",
    },
    {
        account: "Amex ·· 1005",
        amount: -15.49,
        category: "Subscriptions",
        daysAgo: 4,
        domain: "netflix.com",
        merchant: "Netflix",
    },
    {
        account: "Wise ·· 4402",
        amount: 2400,
        category: "Freelance",
        daysAgo: 6,
        domain: "stripe.com",
        merchant: "Stripe",
    },
] as const;

const dayAgo = (now: number, monthStart: number, days: number) =>
    new Date(Math.max(monthStart, now - days * DAY_MS)).toISOString().slice(0, 10);

const startOfMonth = (now: number) => {
    const date = new Date(now);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
};

export function LedgerPreview() {
    const copy = useIntlayer("sign-in");
    const { transactions } = useIntlayer("dashboard").nav;
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const presetLabel = usePresetLabel();
    const [now] = useState(() => Date.now());
    const monthKey = new Date(now).toISOString().slice(0, MONTH_LENGTH);
    const monthStart = startOfMonth(now);
    const kpis = [
        { label: copy.netWorth, tone: "", ...KPIS[0] },
        { label: copy.income, tone: "text-app-income", ...KPIS[1] },
        { label: copy.spent, tone: "text-app-spend", ...KPIS[2] },
        { label: copy.leftThisMonth, tone: "", ...KPIS[3] },
    ];
    return (
        <div className="app-rise-in border-app-rule bg-background rounded-app-xl absolute top-22 left-16 w-[840px] border p-6 shadow-[var(--shadow-app-dialog)]">
            {/* The card bleeds off the right edge, so the caption sits beside the title, not at the far end. */}
            <div className="flex items-baseline gap-3">
                <p className="text-app-heading font-semibold" suppressHydrationWarning>
                    {date.month(monthKey)}
                </p>
                <span className="text-muted-foreground text-app-caption">{copy.example}</span>
            </div>
            <div className="border-app-rule mt-4 grid grid-cols-4 border-y">
                {kpis.map((cell, index) => (
                    <div className={index === 0 ? "py-3 pr-4" : "border-app-rule border-l px-4 py-3"} key={cell.key}>
                        <p className="text-muted-foreground text-app-caption">{cell.label}</p>
                        <p className={`dash-figure text-app-title mt-1 font-semibold ${cell.tone}`}>
                            {money(cell.value, CURRENCY)}
                        </p>
                        <p className="text-muted-foreground text-app-caption mt-0.5">
                            {copy.lastMonth} <span className="dash-figure">{money(cell.previous, CURRENCY)}</span>
                        </p>
                    </div>
                ))}
            </div>
            <p className="text-app-label mt-5 mb-1 font-medium">{transactions}</p>
            <div>
                {ROWS.map((row, index) => (
                    <div
                        className="app-row-in border-app-rule grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_72px_96px] items-center gap-3 border-b py-2.5 last:border-b-0"
                        key={row.domain}
                        style={stagger(index)}
                    >
                        <span className="flex min-w-0 items-center gap-2.5">
                            <MerchantTile imageUrl={logoUrl(row.domain)} name={row.merchant} size="logo" />
                            <span className="text-app-body truncate font-medium">{row.merchant}</span>
                        </span>
                        <span className="text-muted-foreground text-app-label flex min-w-0 items-center gap-1.5">
                            <span
                                aria-hidden
                                className="size-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: colorOf(row.category) }}
                            />
                            <span className="truncate">{presetLabel(row.category)}</span>
                        </span>
                        <span className="text-muted-foreground text-app-label truncate">{row.account}</span>
                        {/* Server and browser clocks can sit on different UTC days. */}
                        <span className="dash-figure text-muted-foreground text-app-label" suppressHydrationWarning>
                            {date.day(dayAgo(now, monthStart, row.daysAgo))}
                        </span>
                        <span className={`dash-figure text-right ${row.amount > 0 ? "text-app-income" : ""}`}>
                            {money(row.amount, CURRENCY, row.amount > 0 ? "always" : "auto")}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function LedgerPreviewPeek() {
    const copy = useIntlayer("sign-in");
    const { money } = useDisplayFormat();
    return (
        <div className="app-rise-in border-app-rule bg-background rounded-app-xl absolute top-[108px] -right-10 left-6 border p-4 pe-14 shadow-[var(--shadow-app-dialog)]">
            <div className="flex items-baseline gap-2">
                <p className="text-muted-foreground text-app-caption">{copy.leftThisMonth}</p>
                <span className="text-muted-foreground text-app-caption">{copy.example}</span>
            </div>
            <p className="dash-figure text-app-title mt-0.5 font-semibold">{money(BALANCE, CURRENCY)}</p>
            <div className="mt-2">
                {ROWS.slice(0, 2).map((row, index) => (
                    <div
                        className="app-row-in border-app-rule flex items-center gap-2 border-t py-2"
                        key={row.domain}
                        style={stagger(index)}
                    >
                        <MerchantTile imageUrl={logoUrl(row.domain)} name={row.merchant} size="logo" />
                        <span className="text-app-body min-w-0 flex-1 truncate font-medium">{row.merchant}</span>
                        <span className="dash-figure text-app-label shrink-0">{money(row.amount, CURRENCY)}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
