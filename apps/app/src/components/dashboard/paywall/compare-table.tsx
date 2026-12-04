import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { Period, SoldTier } from "@outlayr/money/pro-catalog";
import { RollingNumber } from "panelui-web/rolling-number";
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { FREE_AUTO_LOG, FREE_LIMITS } from "@/lib/free-limits";
import type { FreeLimits } from "@/lib/free-limits";
import type { PaywallFigure } from "@/lib/paywall-prices";
import { cn } from "@/lib/utils";

import { SegmentedControl } from "./pro-offer";

type Prices = ReturnType<typeof import("@/lib/paywall-prices").paywallPrices>;

export type CompareCell =
    | { kind: "limit"; value: number; unit?: "mo" | "30d" | "each" }
    | { kind: "pair"; values: readonly [number, number] }
    | "unlimited"
    | "none"
    | "tick";

export type CompareRowKey =
    | "webSync"
    | "autoLog"
    | "captures"
    | "accounts"
    | "currencies"
    | "budgets"
    | "installments"
    | "aiMatching"
    | "bankSync";

export interface CompareRow {
    readonly banking: CompareCell;
    readonly free: CompareCell;
    readonly key: CompareRowKey;
    readonly pro: CompareCell;
}

/**
 * One row list for every state. Limits arrive from FREE_LIMITS, so a change there reaches the table.
 */
export function compareRows(limits: FreeLimits): readonly CompareRow[] {
    return [
        { banking: "tick", free: "none", key: "webSync", pro: "tick" },
        {
            banking: "unlimited",
            free: { kind: "limit", unit: "mo", value: FREE_AUTO_LOG },
            key: "autoLog",
            pro: "unlimited",
        },
        {
            banking: "unlimited",
            free: { kind: "limit", unit: "30d", value: limits.captures },
            key: "captures",
            pro: "unlimited",
        },
        {
            banking: "unlimited",
            free: { kind: "limit", value: limits.accounts },
            key: "accounts",
            pro: "unlimited",
        },
        {
            banking: "unlimited",
            free: { kind: "limit", value: limits.currencies },
            key: "currencies",
            pro: "unlimited",
        },
        {
            banking: "unlimited",
            free: { kind: "limit", value: limits.budgets },
            key: "budgets",
            pro: "unlimited",
        },
        {
            banking: "unlimited",
            free: { kind: "pair", values: [limits.installmentApps, limits.payoffPlans] },
            key: "installments",
            pro: "unlimited",
        },
        { banking: "tick", free: "none", key: "aiMatching", pro: "tick" },
        { banking: "tick", free: "none", key: "bankSync", pro: "none" },
    ];
}

const FIGURE_FORMAT = { style: "currency", trailingZeroDisplay: "stripIfInteger" } as const;

const SELECTED = "app-compare-sel";
const SELECTED_TOP = "app-compare-sel app-compare-sel-top";
const TABLE = "w-full table-fixed border-separate border-spacing-0";
const HEAD_CELL = "border-app-rule border-b px-2 pt-1 pb-3 text-center align-top";

function stagger(index: number): CSSProperties & { "--i": number } {
    return { "--i": index };
}

function PriceFigure({ figure }: { figure: PaywallFigure }) {
    const format = { ...FIGURE_FORMAT, currency: figure.currency };
    return (
        <>
            {/* The rolling digit strips would be read as every digit at once. */}
            <span aria-hidden="true">
                <RollingNumber
                    className="text-app-title font-mono font-medium tabular-nums"
                    format={format}
                    locales={figure.locale}
                    value={figure.amount}
                />
            </span>
            <span className="sr-only">{new Intl.NumberFormat(figure.locale, format).format(figure.amount)}</span>
        </>
    );
}

function PriceBlock({ period, price }: { period: Period; price: Prices["pro"] }) {
    const copy = useIntlayer("paywall");
    const figure = period === "monthly" ? price.figures.monthly : price.figures.annual;
    return (
        <span className="flex min-w-0 flex-col items-center gap-0.5">
            <span className="flex items-baseline gap-1">
                <PriceFigure figure={figure} />
                <span className="text-app-caption text-muted-foreground">
                    {period === "monthly" ? copy.perMonth : copy.perYear}
                </span>
            </span>
            <span className="text-app-caption text-muted-foreground font-mono tabular-nums">
                {period === "monthly" ? copy.compare.billedMonthly : `${price.annualPerMonth} ${copy.perMo.value}`}
            </span>
        </span>
    );
}

/** The held subscription's own charge: no catalog price stands in when the plan has none. */
function HeldPriceBlock({ amount, currency, period }: { amount: number; currency: string; period: Period | null }) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    return (
        <span className="flex min-w-0 flex-col items-center gap-0.5">
            <span className="flex items-baseline gap-1">
                <PriceFigure figure={{ amount, currency, locale }} />
                {period === null ? null : (
                    <span className="text-app-caption text-muted-foreground">
                        {period === "monthly" ? copy.perMonth : copy.perYear}
                    </span>
                )}
            </span>
        </span>
    );
}

function RadioDot({ checked }: { checked: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                "flex size-3.5 items-center justify-center rounded-full border-2",
                checked ? "border-app-tint" : "border-app-strong"
            )}
        >
            <span className={cn("bg-app-tint size-1.5 rounded-full", checked ? "opacity-100" : "opacity-0")} />
        </span>
    );
}

function Cell({ cell }: { cell: CompareCell }) {
    const copy = useIntlayer("paywall");
    if (cell === "tick") {
        return (
            <>
                <span aria-hidden="true" className="text-app-tint inline-flex items-center justify-center">
                    <HugeiconsIcon icon={Tick02Icon} size={15} strokeWidth={2.2} />
                </span>
                <span className="sr-only">{copy.compare.included}</span>
            </>
        );
    }
    if (cell === "none") {
        return (
            <>
                <span aria-hidden="true" className="text-muted-foreground">
                    –
                </span>
                <span className="sr-only">{copy.compare.notIncluded}</span>
            </>
        );
    }
    if (cell === "unlimited") {
        return <span className="text-app-label">{copy.compare.unlimited}</span>;
    }
    if (cell.kind === "pair") {
        const [first, second] = cell.values;
        return (
            <span className="font-mono tabular-nums">
                {first === second ? copy.compare.each({ n: first }) : `${first} / ${second}`}
            </span>
        );
    }
    if (cell.unit === "mo") {
        return <span className="font-mono tabular-nums">{copy.compare.perMonth({ n: cell.value })}</span>;
    }
    if (cell.unit === "30d") {
        return <span className="font-mono tabular-nums">{copy.compare.per30Days({ n: cell.value })}</span>;
    }
    if (cell.unit === "each") {
        return <span className="font-mono tabular-nums">{copy.compare.each({ n: cell.value })}</span>;
    }
    return <span className="font-mono tabular-nums">{cell.value}</span>;
}

function RowLabel({ rowKey }: { rowKey: CompareRowKey }) {
    const copy = useIntlayer("paywall");
    const { rows } = copy.compare;
    const label = rows[rowKey];
    let sub: ReactNode = null;
    if (rowKey === "captures") {
        sub = rows.capturesSub;
    } else if (rowKey === "bankSync") {
        sub = rows.bankSyncSub;
    }
    return (
        <th className="border-app-rule border-t text-start align-middle" scope="row">
            <div className="flex min-h-10 flex-col justify-center py-2 pr-3 @[640px]:min-h-9">
                <span className="text-app-label">{label}</span>
                {sub ? <span className="text-app-caption text-muted-foreground">{sub}</span> : null}
            </div>
        </th>
    );
}

function DataCell({ children, last, selected }: { children: ReactNode; last: boolean; selected: boolean }) {
    return (
        <td
            className={cn(
                "border-app-rule border-t align-middle",
                selected && SELECTED,
                last && selected && "rounded-b-[12px]"
            )}
        >
            <div className="flex min-h-10 items-center justify-center px-2 @[640px]:min-h-9 @[640px]:px-3">
                {children}
            </div>
        </td>
    );
}

function HeldSwitch({ onSwitch, switching }: { onSwitch: () => void; switching: boolean }) {
    const copy = useIntlayer("paywall");
    return (
        <button
            className="border-app-rule text-app-label hover:bg-app-fill inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium disabled:cursor-default"
            disabled={switching}
            onClick={onSwitch}
            type="button"
        >
            {copy.compare.header.switch}
            <HugeiconsIcon icon={ArrowRight01Icon} size={12} strokeWidth={2} />
        </button>
    );
}

function HeaderCell({
    checked,
    children,
    name,
    onSelect,
    radio,
    selected,
    value,
}: {
    checked: boolean;
    children: ReactNode;
    name: string;
    onSelect?: () => void;
    radio: boolean;
    selected: boolean;
    value: string;
}) {
    return (
        <th className={cn(HEAD_CELL, selected && SELECTED_TOP, selected && "rounded-t-[12px]")} scope="col">
            {radio ? (
                <label className="has-[:focus-visible]:ring-app-tint relative flex cursor-pointer flex-col items-center gap-1 has-[:focus-visible]:ring-2">
                    <input
                        checked={checked}
                        className="sr-only"
                        name={name}
                        onChange={onSelect}
                        type="radio"
                        value={value}
                    />
                    {children}
                </label>
            ) : (
                <div className="flex flex-col items-center gap-1">{children}</div>
            )}
        </th>
    );
}

function OfferPrice({ period, tier, prices }: { period: Period | null; tier: SoldTier; prices: Prices }) {
    if (period === null) {
        return null;
    }
    return <PriceBlock period={period} price={tier === "pro" ? prices.pro : prices.proBanking} />;
}

function ColumnPrice({
    held,
    heldPrice,
    mode,
    period,
    price,
}: {
    held: boolean;
    heldPrice?: { amount: number; currency: string } | null;
    mode: "held" | "offer";
    period: Period | null;
    price: Prices["pro"];
}) {
    if (mode === "offer") {
        if (period === null) {
            return null;
        }
        return <PriceBlock period={period} price={price} />;
    }
    if (!held || !heldPrice) {
        return null;
    }
    return <HeldPriceBlock amount={heldPrice.amount} currency={heldPrice.currency} period={period} />;
}

function TopPrice({
    heldPrice,
    mode,
    period,
    prices,
    tier,
}: {
    heldPrice?: { amount: number; currency: string } | null;
    mode: "held" | "offer";
    period: Period | null;
    prices: Prices;
    tier: SoldTier | null;
}) {
    if (mode === "held") {
        if (!heldPrice) {
            return null;
        }
        return <HeldPriceBlock amount={heldPrice.amount} currency={heldPrice.currency} period={period} />;
    }
    if (tier === null) {
        return null;
    }
    return <OfferPrice period={period} prices={prices} tier={tier} />;
}

export function CompareTable({
    heldPrice,
    mode,
    onSwitch,
    onTier,
    period,
    prices,
    switching = false,
    tier,
}: {
    heldPrice?: { amount: number; currency: string } | null;
    mode: "held" | "offer";
    onSwitch?: () => void;
    onTier?: (tier: SoldTier) => void;
    period: Period | null;
    prices: Prices;
    switching?: boolean;
    tier: SoldTier | null;
}) {
    const copy = useIntlayer("paywall");
    const radioName = useId();
    const rows = compareRows(FREE_LIMITS);
    const proSelected = tier === "pro";
    const selectedRowCell = (row: CompareRow) => (tier === "pro" ? row.pro : row.banking);
    const heldColumn = (key: SoldTier) => mode === "held" && key === tier;
    const tierLabel = (key: SoldTier | null) => {
        if (key === null) {
            return copy.compare.header.banking;
        }
        if (heldColumn(key)) {
            return copy.yourPlan;
        }
        return key === "pro" ? copy.compare.header.pro : copy.compare.header.banking;
    };

    return (
        <div className="mt-5">
            <table className={cn(TABLE, "hidden @[640px]:table")}>
                <colgroup>
                    <col />
                    <col className="w-[132px]" />
                    <col className="w-[160px]" />
                    <col className="w-[160px]" />
                </colgroup>
                <thead>
                    <tr>
                        <th aria-hidden="true" className={cn(HEAD_CELL, "pb-3")} scope="col" />
                        <HeaderCell checked={false} name={radioName} radio={false} selected={false} value="free">
                            <span className="text-app-label font-semibold">
                                {mode === "held" ? copy.compare.header.before : copy.compare.header.free}
                            </span>
                        </HeaderCell>
                        {(["pro", "pro_banking"] as const).map((key) => (
                            <HeaderCell
                                checked={key === tier}
                                key={key}
                                name={radioName}
                                onSelect={mode === "offer" ? () => onTier?.(key) : undefined}
                                radio={mode === "offer"}
                                selected={key === tier}
                                value={key}
                            >
                                {mode === "offer" ? <RadioDot checked={key === tier} /> : null}
                                <span
                                    className={cn("text-app-label font-semibold", heldColumn(key) && "text-app-tint")}
                                >
                                    {tierLabel(key)}
                                </span>
                                <ColumnPrice
                                    held={heldColumn(key)}
                                    heldPrice={heldPrice}
                                    mode={mode}
                                    period={period}
                                    price={key === "pro" ? prices.pro : prices.proBanking}
                                />
                                {mode === "held" && !heldColumn(key) && onSwitch ? (
                                    <HeldSwitch onSwitch={onSwitch} switching={switching} />
                                ) : null}
                            </HeaderCell>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr className="app-row-in" key={row.key} style={stagger(index)}>
                            <RowLabel rowKey={row.key} />
                            <DataCell last={index === rows.length - 1} selected={false}>
                                <Cell cell={row.free} />
                            </DataCell>
                            <DataCell last={index === rows.length - 1} selected={proSelected}>
                                <Cell cell={row.pro} />
                            </DataCell>
                            <DataCell last={index === rows.length - 1} selected={!proSelected}>
                                <Cell cell={row.banking} />
                            </DataCell>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="@[640px]:hidden">
                <div className="flex items-center justify-between gap-3">
                    {mode === "offer" && onTier && tier !== null ? (
                        <SegmentedControl
                            label={copy.plans.label.value}
                            onChange={onTier}
                            options={[
                                { label: copy.compare.header.pro, value: "pro" },
                                { label: copy.compare.header.banking, value: "pro_banking" },
                            ]}
                            value={tier}
                        />
                    ) : null}
                    <span className="ml-auto flex flex-col items-end gap-1">
                        <TopPrice heldPrice={heldPrice} mode={mode} period={period} prices={prices} tier={tier} />
                        {mode === "held" && onSwitch ? <HeldSwitch onSwitch={onSwitch} switching={switching} /> : null}
                    </span>
                </div>
                <table className={cn(TABLE, "mt-3")}>
                    <colgroup>
                        <col />
                        <col className="w-[92px]" />
                        <col className="w-[128px]" />
                    </colgroup>
                    <thead>
                        <tr>
                            <th aria-hidden="true" className={cn(HEAD_CELL, "border-b-0 pb-2")} scope="col" />
                            <th className={cn(HEAD_CELL, "text-app-label border-b-0 pb-2 font-semibold")} scope="col">
                                {copy.compare.header.free}
                            </th>
                            <th
                                className={cn(
                                    HEAD_CELL,
                                    "text-app-label rounded-t-[12px] border-b-0 pb-2 font-semibold",
                                    SELECTED_TOP
                                )}
                                scope="col"
                            >
                                {tierLabel(tier)}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, index) => (
                            <tr className="app-row-in" key={row.key} style={stagger(index)}>
                                <RowLabel rowKey={row.key} />
                                <DataCell last={index === rows.length - 1} selected={false}>
                                    <Cell cell={row.free} />
                                </DataCell>
                                <DataCell last={index === rows.length - 1} selected>
                                    <Cell cell={selectedRowCell(row)} />
                                </DataCell>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
