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
const DAY_MS = 86_400_000;
const CURRENCY = "USD";
const SEGMENT = "app-segment-in block min-w-0 rounded-full";

type Stagger = CSSProperties & { "--i": number };

const stagger = (index: number, rest?: CSSProperties): Stagger => ({ ...rest, "--i": index });

const PRESET_COLOR = new Map(SUGGESTED_CATEGORY_PRESETS.expense.map((preset) => [preset.name, preset.color]));
const colorOf = (name: string) => PRESET_COLOR.get(name) ?? "var(--color-app-strong)";

const SEGMENTS = [
    { amount: 412.3, category: "Groceries" },
    { amount: 186.4, category: "Dining Out" },
    { amount: 154.1, category: "Shopping" },
    { amount: 98.6, category: "Transport" },
    { amount: 64.2, category: "Subscriptions" },
] as const;

const ROWS = [
    { amount: 186.77, category: "Groceries", daysAgo: 0, domain: "costco.com", merchant: "Costco" },
    { amount: 14.6, category: "Transport", daysAgo: 0, domain: "uber.com", merchant: "Uber" },
    { amount: 24, category: "Shopping", daysAgo: 1, domain: "amazon.com", merchant: "Amazon" },
    { amount: 11, category: "Dining Out", daysAgo: 2, domain: "chipotle.com", merchant: "Chipotle" },
    { amount: 15.49, category: "Subscriptions", daysAgo: 5, domain: "netflix.com", merchant: "Netflix" },
] as const;

const dayAgo = (now: number, daysAgo: number) => new Date(now - daysAgo * DAY_MS).toISOString().slice(0, 10);

export function LedgerPreview() {
    const copy = useIntlayer("sign-in");
    const { transactions } = useIntlayer("dashboard").nav;
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const presetLabel = usePresetLabel();
    const [now] = useState(() => Date.now());
    return (
        <div className="w-full max-w-140">
            <div className="app-rise-in">
                <p className="text-[56px] leading-none font-semibold tracking-tight tabular-nums">
                    {money(BALANCE, CURRENCY)}
                </p>
                <p className="text-muted-foreground text-app-label mt-2">{copy.previewLeft}</p>
                <div className="mt-6 flex h-2.5 gap-0.5 overflow-hidden">
                    {SEGMENTS.map((segment, index) => (
                        <span
                            className={SEGMENT}
                            key={segment.category}
                            style={stagger(index, {
                                backgroundColor: colorOf(segment.category),
                                flex: segment.amount,
                            })}
                        />
                    ))}
                    <span className={`${SEGMENT} bg-app-strong`} style={stagger(SEGMENTS.length, { flex: BALANCE })} />
                </div>
            </div>
            <p className="text-app-label mt-8 mb-2 font-medium">{transactions}</p>
            <div>
                {ROWS.map((row, index) => (
                    <div
                        className="app-row-in border-app-rule flex items-center gap-3 border-b py-3 last:border-b-0"
                        key={row.domain}
                        style={stagger(index)}
                    >
                        <MerchantTile imageUrl={logoUrl(row.domain)} name={row.merchant} size="logo" />
                        <span className="text-app-body min-w-0 flex-1 truncate font-medium">{row.merchant}</span>
                        <span className="text-muted-foreground text-app-label flex shrink-0 items-center gap-1.5 max-xl:hidden">
                            <span
                                aria-hidden
                                className="size-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: colorOf(row.category) }}
                            />
                            {presetLabel(row.category)}
                        </span>
                        {/* Server and browser clocks can sit on different UTC days. */}
                        <span
                            className="dash-figure text-muted-foreground text-app-label shrink-0"
                            suppressHydrationWarning
                        >
                            {date.day(dayAgo(now, row.daysAgo))}
                        </span>
                        <span className="dash-figure shrink-0">{money(-row.amount, CURRENCY)}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
