import { wall } from "@outlayr/money/ledger-zone";
import { formatWait, projectLimit } from "@outlayr/money/limit-projection";
import { earnedThisYear } from "@outlayr/money/referrals";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useQuery } from "@tanstack/react-query";
import { Kpi } from "panelui-web/kpi";
import { Table } from "panelui-web/table";
import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { limitsQuery, referralsQuery } from "@/lib/account-state";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { cn } from "@/lib/utils";

import { SectionHead, SettingsCard, Tray } from "./parts";

const MONTHS_A_YEAR = 12;
const DAY_MS = 86_400_000;
const FREE = {
    accountsAndPeople: 4,
    autoLog: 30,
    budgets: 2,
    currencies: 2,
    installmentApps: 2,
    payoffPlans: 2,
};
const SAMPLE_BUCKET = { capacity: 1, kind: "token bucket", period: 1, rate: 1, ts: 0, value: 1 } as const;
const SAMPLE_LIMITS = {
    captures: SAMPLE_BUCKET,
    csvImport: SAMPLE_BUCKET,
    enrichment: SAMPLE_BUCKET,
    pro: true,
    receiptScan: SAMPLE_BUCKET,
    voiceEntry: SAMPLE_BUCKET,
};

// PanelUI meters drag or live in a popover; the bars in this table are static.
export function Stat({
    label,
    note,
    unit,
    value,
}: {
    label: ReactNode;
    note: ReactNode;
    unit?: ReactNode;
    value: ReactNode;
}) {
    return (
        <Kpi>
            <Kpi.Header>
                <Kpi.Title className="text-app-caption @max-3xl:whitespace-normal">{label}</Kpi.Title>
            </Kpi.Header>
            <Kpi.Value className="dash-figure font-semibold">
                {value}
                {unit ? <span className="text-app-muted text-app-body ml-1.5 font-medium">{unit}</span> : null}
            </Kpi.Value>
            <p className="text-app-muted text-app-label">{note}</p>
        </Kpi>
    );
}

const MINUTE_MS = 60_000;

const subscribeMinute = (notify: () => void) => {
    const timer = setInterval(notify, MINUTE_MS);
    return () => clearInterval(timer);
};
const currentMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;

/** The server's instant is the first value, so the first paint and the browser agree until the next minute. */
const useMinute = (seed: number) =>
    useSyncExternalStore(
        subscribeMinute,
        () => Math.max(seed, currentMinute()),
        () => seed
    );

const clockAt = (at: number, offsetAt: (instant: number) => number) => {
    const date = wall(at, offsetAt(at));
    return `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
};

export function Usage() {
    const copy = useIntlayer("dashboard-settings");
    const { usage: text } = copy;
    const { locale } = useLocale();
    const { clockTime } = useDisplayFormat();
    const { data } = useQuery(limitsQuery);
    const { data: referrals, isPending: countingFriends } = useQuery(referralsQuery);
    const { ledger } = useDashboard();
    const now = useMinute(ledger.now);
    const limits = data ?? SAMPLE_LIMITS;
    const captures = limits.pro ? null : projectLimit(limits.captures, now);
    const months = earnedThisYear(referrals?.friends ?? [], now);
    const buckets = [
        { bucket: limits.receiptScan, label: text.receipts },
        { bucket: limits.voiceEntry, label: text.voice },
        { bucket: limits.enrichment, label: text.suggestions },
        ...(limits.csvImport ? [{ bucket: limits.csvImport, label: text.imports }] : []),
    ];
    const rows: readonly { free: ReactNode; label: ReactNode; pro: ReactNode }[] = [
        { free: String(FREE.accountsAndPeople), label: text.accounts, pro: text.unlimited },
        { free: String(FREE.budgets), label: text.budgets, pro: text.unlimited },
        { free: String(FREE.currencies), label: text.currencies, pro: text.everyOne },
        { free: String(FREE.installmentApps), label: text.installmentApps, pro: text.unlimited },
        { free: String(FREE.payoffPlans), label: text.payoffPlans, pro: text.unlimited },
        { free: String(FREE.autoLog), label: text.autoLogMonth, pro: text.unlimited },
        { free: text.no, label: text.syncBackup, pro: text.yes },
    ];
    const resetDay = new Intl.DateTimeFormat(LANGUAGES[locale].date, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    });
    const refillAt = buckets.reduce<number | null>((earliest, { bucket }) => {
        const { nextAt } = projectLimit(bucket, now);
        if (nextAt === null) {
            return earliest;
        }
        return earliest === null || nextAt < earliest ? nextAt : earliest;
    }, null);
    const refill = refillAt === null ? null : clockTime(clockAt(refillAt, ledger.offsetAt));
    let refillValue: ReactNode = text.noRefill;
    if (captures !== null) {
        refillValue = captures.fullAt === null ? text.refilled : Math.ceil((captures.fullAt - now) / DAY_MS);
    }
    return (
        <Tray>
            <SectionHead title={copy.sections.usage} />
            <Skeleton loading={!data || countingFriends}>
                <div className="flex flex-col gap-4">
                    <div className="rounded-app-2xl border-app-rule bg-app-rule [&>*]:bg-app-group grid grid-cols-2 gap-px overflow-hidden border lg:grid-cols-4 [&>*]:p-5">
                        <Stat
                            label={text.capturesLeft}
                            note={text.capturesKinds}
                            unit={captures === null ? undefined : text.ofCapacity({ count: captures.capacity })}
                            value={captures === null ? text.unlimited : captures.left}
                        />
                        <Stat
                            label={text.resets}
                            note={
                                captures === null || captures.fullAt === null
                                    ? null
                                    : resetDay.format(wall(captures.fullAt, ledger.offsetAt(captures.fullAt)))
                            }
                            unit={captures === null || captures.fullAt === null ? undefined : text.days}
                            value={refillValue}
                        />
                        <Stat
                            label={text.autoLog}
                            note={text.autoLogKinds}
                            value={limits.pro ? text.unlimited : FREE.autoLog}
                        />
                        <Stat
                            label={text.friends}
                            note={text.thisYear}
                            unit={text.ofCapacity({ count: MONTHS_A_YEAR })}
                            value={months}
                        />
                    </div>
                    <SettingsCard
                        action={
                            refill === null ? null : (
                                <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                                    {text.refillsAt({ time: refill })}
                                </span>
                            )
                        }
                        title={text.thisHour}
                    >
                        <Table framed aria-label={text.thisHour.value} data-rows-enter maxHeight="none">
                            <Table.Header className="in-data-[sticky]:bg-card">
                                <Table.Row>
                                    <Table.Head>{text.feature}</Table.Head>
                                    <Table.Head>{text.left}</Table.Head>
                                    <Table.Head align="end">{text.fullIn}</Table.Head>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {buckets.map(({ bucket, label }, index) => {
                                    const projection = projectLimit(bucket, now);
                                    const empty = projection.left === 0;
                                    return (
                                        <Table.Row className={empty ? "text-app-warn" : undefined} key={label.value}>
                                            <Table.Cell className="font-medium whitespace-nowrap">{label}</Table.Cell>
                                            <Table.Cell>
                                                <span className="flex items-center gap-3">
                                                    <span className="dash-figure whitespace-nowrap">
                                                        {projection.left}{" "}
                                                        <span className="text-app-muted">
                                                            {text.ofCapacity({ count: projection.capacity })}
                                                        </span>
                                                    </span>
                                                    <span className="bg-app-fill h-1 w-16 overflow-hidden rounded-full max-sm:hidden">
                                                        <span
                                                            className="app-segment-in bg-app-ink block h-full rounded-full"
                                                            style={{
                                                                "--i": index,
                                                                width: `${(projection.left / projection.capacity) * 100}%`,
                                                            }}
                                                        />
                                                    </span>
                                                </span>
                                            </Table.Cell>
                                            <Table.Cell align="end">
                                                <span
                                                    className={cn(
                                                        "whitespace-nowrap",
                                                        projection.fullAt === null
                                                            ? "text-app-muted"
                                                            : "dash-figure text-app-muted"
                                                    )}
                                                >
                                                    {projection.fullAt === null
                                                        ? text.full
                                                        : formatWait(projection.fullAt - now)}
                                                </span>
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table>
                    </SettingsCard>
                    <SettingsCard
                        action={
                            <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                                {limits.pro ? text.onPro : text.onFree}
                            </span>
                        }
                        title={text.yourLimits}
                    >
                        <Table framed aria-label={text.yourLimits.value} data-rows-enter maxHeight="none">
                            <Table.Header className="in-data-[sticky]:bg-card">
                                <Table.Row>
                                    <Table.Head>{text.limit}</Table.Head>
                                    <Table.Head align="end" className={limits.pro ? "text-app-muted" : "text-app-ink"}>
                                        {text.free}
                                    </Table.Head>
                                    <Table.Head align="end" className={limits.pro ? "text-app-ink" : "text-app-muted"}>
                                        {text.pro}
                                    </Table.Head>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {rows.map(({ free, label, pro }, index) => (
                                    <Table.Row key={index}>
                                        <Table.Cell className="font-medium">{label}</Table.Cell>
                                        <Table.Cell
                                            align="end"
                                            className={cn(
                                                "dash-figure",
                                                limits.pro ? "text-app-muted" : "text-app-ink"
                                            )}
                                        >
                                            {free}
                                        </Table.Cell>
                                        <Table.Cell
                                            align="end"
                                            className={cn(
                                                "dash-figure",
                                                limits.pro ? "text-app-ink" : "text-app-muted"
                                            )}
                                        >
                                            {pro}
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table>
                    </SettingsCard>
                </div>
            </Skeleton>
        </Tray>
    );
}
