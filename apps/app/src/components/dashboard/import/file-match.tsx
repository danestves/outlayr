import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Empty } from "@/components/dashboard/home/empty";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { MerchantTile } from "@/components/ledger/tiles";
import { Pick } from "@/components/ui/pick";
import { columnValues, FIELDS, missingNeeds, readRows, retargeted, tidyLabel } from "@/lib/import-file";
import type { CsvFile, Target } from "@/lib/import-file";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { transferAccounts } from "@/lib/transfer-create";

import { changeIntoAccount } from "./draft";
import type { Draft, DraftStore } from "./draft";
import { datesOf, knownFormat } from "./file-flow";
import { AccountPick, NONE, useEntryDay } from "./file-parts";
import { fileLabel } from "./file-review";
import { HEAD } from "./history";
import { Card, ContextStrip, ImportBar, ImportPage, SOURCE_ICON, StepLine } from "./parts";

const ROW = "h-[52px] px-3 py-0 align-middle text-app-label! first:ps-4 last:pe-4";
const PREVIEW_ROWS = 3;
const SAMPLE = 3;
type Order = "dayFirst" | "monthFirst";

function OrderPick({
    chosen,
    onPick,
    options,
}: {
    chosen: string | null;
    onPick: (format: string) => void;
    options: { dayFirst: string; monthFirst: string };
}) {
    const { match } = useIntlayer("dashboard-import");
    return (
        <fieldset
            aria-label={match.whichFirst.value}
            className="bg-card rounded-app-sm m-0 inline-flex min-w-0 gap-0.5 border p-0.5"
        >
            {(["monthFirst", "dayFirst"] as const).map((order: Order) => {
                const on = chosen === options[order];
                return (
                    <button
                        aria-pressed={on}
                        className={`rounded-app-xs text-app-caption h-6 px-2 font-medium transition-colors ${on ? "bg-app-fill text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                        key={order}
                        onClick={() => onPick(options[order])}
                        type="button"
                    >
                        {match[order]}
                    </button>
                );
            })}
        </fieldset>
    );
}

function Preview({ draft, file, format }: { draft: Draft; file: CsvFile; format: string | null }) {
    const { columns, match, resolve } = useIntlayer("dashboard-import");
    const { ledger } = useDashboard();
    const { money } = useDisplayFormat();
    const day = useEntryDay();
    const ready = format !== null && missingNeeds(draft.targets).length === 0;
    const rows = ready ? readRows(file, draft.targets, { dateFormat: format, offsetAt: ledger.offsetAt }).rows : [];
    return (
        <Card
            action={
                ready ? (
                    <span className="text-muted-foreground text-app-label">
                        {match.previewCount({ shown: Math.min(PREVIEW_ROWS, rows.length), total: file.rows.length })}
                    </span>
                ) : null
            }
            title={match.preview}
        >
            {ready ? (
                <div data-rows-enter>
                    <Table density="compact" containerClassName="overflow-x-auto">
                        <Table.Header>
                            <Table.Row className="border-b-0">
                                <Table.Head className={HEAD}>{columns.date}</Table.Head>
                                <Table.Head className={HEAD}>{columns.merchant}</Table.Head>
                                <Table.Head className={HEAD}>{columns.category}</Table.Head>
                                <Table.Head align="end" className={HEAD}>
                                    {columns.amount}
                                </Table.Head>
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            {rows.slice(0, PREVIEW_ROWS).map((row) => (
                                <Table.Row key={row.index}>
                                    <Table.Cell className={ROW}>{day(row.at)}</Table.Cell>
                                    <Table.Cell className={ROW}>
                                        <span className="flex min-w-0 items-center gap-2 font-medium">
                                            <MerchantTile name={tidyLabel(row.label)} />
                                            <span className="truncate">{tidyLabel(row.label)}</span>
                                        </span>
                                    </Table.Cell>
                                    <Table.Cell className={`${ROW} text-muted-foreground`}>
                                        {row.category ?? resolve.noCategory}
                                    </Table.Cell>
                                    <Table.Cell
                                        align="end"
                                        className={`${ROW} dash-figure text-app-body! ${row.income ? "text-app-income" : ""}`}
                                    >
                                        {money(
                                            row.income ? row.amount : -row.amount,
                                            row.currency ?? ledger.currency,
                                            "always"
                                        )}
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table>
                </div>
            ) : (
                <Empty body={match.noPreviewHint} kind="panel" title={match.noPreview} />
            )}
        </Card>
    );
}

function useFieldOptions() {
    const { match } = useIntlayer("dashboard-import");
    return [...FIELDS, "skip" as const].map((field) => ({ label: match.field[field].value, value: field }));
}

const isTarget = (value: string): value is Target => value === "skip" || FIELDS.some((field) => field === value);

export function MatchStep({
    draft,
    onCancel,
    onDifferentFile,
    store,
}: {
    draft: Draft;
    onCancel: () => void;
    onDifferentFile: () => void;
    store: DraftStore;
}) {
    const copy = useIntlayer("dashboard-import");
    const { columns, flow, match, resolve, review, upload } = copy;
    const { ledger } = useDashboard();
    const navigate = useNavigate();
    const fieldOptions = useFieldOptions();
    const file: CsvFile = { header: draft.header, rows: draft.rows, width: draft.header.length };
    const needs = missingNeeds(draft.targets);
    const dates = datesOf(file, draft.targets);
    const dateColumn = draft.targets.indexOf("date");
    const unreadable = dates?.kind === "unreadable";
    const ambiguous = dates?.kind === "ambiguous" ? dates : null;
    const chosen =
        ambiguous !== null && (draft.dateFormat === ambiguous.monthFirst || draft.dateFormat === ambiguous.dayFirst)
            ? draft.dateFormat
            : null;
    const previewFormat = ambiguous ? (chosen ?? ambiguous.monthFirst) : draft.dateFormat;
    const accounts = transferAccounts(ledger.books);
    const hasAccountColumn = draft.targets.includes("account");
    const labelColumn = draft.targets.indexOf("merchant");
    const categoryColumn = draft.targets.indexOf("category");
    const required = 3 - needs.length;
    const ready = needs.length === 0 && !unreadable && dates !== null;

    const retarget = (column: number, target: Target) => {
        const targets = retargeted(draft.targets, column, target);
        const next = datesOf(file, targets);
        let dateFormat = knownFormat(next);
        if (next !== null && next.kind === "ambiguous") {
            // A new date column is a new question; the old answer belongs to the old column.
            const keptColumn = targets.indexOf("date") === dateColumn;
            const keepsOrder =
                keptColumn && (draft.dateFormat === next.monthFirst || draft.dateFormat === next.dayFirst);
            dateFormat = keepsOrder ? draft.dateFormat : null;
        }
        store.change({ dateFormat, targets });
    };

    const proceed = () => {
        const resolveFirst = draft.source === "pdf" || hasAccountColumn;
        store.change({ step: resolveFirst ? "resolve" : "review" });
    };

    const status = (target: Target, bad: boolean) => {
        if (bad) {
            return <span className="text-app-warn ms-auto whitespace-nowrap">{match.needsChoice}</span>;
        }
        if (target === "skip") {
            return <span className="text-muted-foreground ms-auto whitespace-nowrap">{flow.skipped}</span>;
        }
        if (target === "balance") {
            return <span className="text-muted-foreground ms-auto whitespace-nowrap">{review.balanceCheck}</span>;
        }
        return (
            <span className="ms-auto flex items-center gap-1.5 whitespace-nowrap">
                <Glyph className="text-app-tint" icon={Tick02Icon} size={15} />
                <span className="text-muted-foreground">{flow.matched}</span>
            </span>
        );
    };

    const rows = draft.header.map((name, column) => {
        const target = draft.targets[column] ?? "skip";
        const bad = column === dateColumn && unreadable;
        return {
            bad,
            unordered: column === dateColumn && ambiguous !== null && chosen === null,
            column,
            first: columnValues(file, column, SAMPLE).filter(Boolean).join(", "),
            name,
            target,
        };
    });

    return (
        <ImportPage>
            <ImportBar step="match">
                <Button onClick={onCancel} variant="outline">
                    {copy.cancel}
                </Button>
                <Button disabled={!ready || (ambiguous !== null && chosen === null)} onClick={proceed}>
                    {copy.continue}
                </Button>
            </ImportBar>
            <ContextStrip
                leading={
                    <Glyph className="text-muted-foreground flex-none" icon={SOURCE_ICON[draft.source]} size={16} />
                }
                trailing={
                    hasAccountColumn ? null : (
                        <span className="flex min-w-0 items-center gap-2">
                            <span className="text-muted-foreground text-app-label flex-none">{columns.into}</span>
                            <span className="w-52 min-w-0">
                                <AccountPick
                                    extra={[{ label: match.none.value, value: NONE }]}
                                    onPick={(value) => changeIntoAccount(store, draft, value === NONE ? null : value)}
                                    placeholder={resolve.pickAccount.value}
                                    value={draft.intoAccountId}
                                    withCode
                                />
                            </span>
                        </span>
                    )
                }
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    <b className="min-w-0 truncate font-medium">{fileLabel(draft)}</b>
                    <span className="text-muted-foreground dash-figure">
                        {flow.rowsColumns
                            ? flow.rowsColumns({
                                  columns: String(draft.header.length),
                                  rows: draft.rows.length.toLocaleString(),
                              })
                            : null}
                    </span>
                </span>
                <StepLine className="block pt-0.5" step="match" />
            </ContextStrip>
            <div className="mt-4 flex flex-col gap-4">
                <Card
                    action={
                        <span
                            className={`text-app-label ${needs.length > 0 ? "text-app-warn" : "text-muted-foreground"}`}
                        >
                            {match.required({ count: required })}
                        </span>
                    }
                    title={match.title}
                >
                    <div className="max-sm:hidden">
                        <Table containerClassName="overflow-x-auto">
                            <Table.Header>
                                <Table.Row className="border-b-0">
                                    <Table.Head className={HEAD}>{columns.inYourFile}</Table.Head>
                                    <Table.Head className={HEAD}>{columns.firstRows}</Table.Head>
                                    <Table.Head className={HEAD}>{columns.goesTo}</Table.Head>
                                    <Table.Head align="end" className={HEAD}>
                                        {columns.status}
                                    </Table.Head>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {rows.map((row) => (
                                    <Table.Row key={`${row.name}-${row.column}`}>
                                        <Table.Cell
                                            className={`${ROW} text-app-body! max-w-0 align-top ${
                                                row.column === dateColumn && ambiguous ? "bg-app-warn/8" : ""
                                            }`}
                                        >
                                            <span
                                                className="block truncate font-medium"
                                                id={`match-column-${row.column}`}
                                            >
                                                {row.name}
                                            </span>
                                            {row.column === labelColumn && categoryColumn === -1 ? (
                                                <small className="text-muted-foreground text-app-caption block font-normal">
                                                    {match.noCategoryColumn({
                                                        column: draft.header[labelColumn] ?? match.field.merchant.value,
                                                    })}
                                                </small>
                                            ) : null}
                                        </Table.Cell>
                                        <Table.Cell
                                            className={`${ROW} text-muted-foreground dash-figure max-w-0 truncate font-mono ${
                                                row.column === dateColumn && ambiguous ? "bg-app-warn/8" : ""
                                            }`}
                                        >
                                            {row.first}
                                        </Table.Cell>
                                        <Table.Cell
                                            className={`${ROW} w-[210px] ${
                                                row.column === dateColumn && ambiguous ? "bg-app-warn/8" : ""
                                            }`}
                                        >
                                            <Pick
                                                invalid={row.bad}
                                                labelledBy={`match-column-${row.column}`}
                                                onPick={(next) => isTarget(next) && retarget(row.column, next)}
                                                options={fieldOptions}
                                                placeholder={match.pickField.value}
                                                value={row.target}
                                            />
                                        </Table.Cell>
                                        <Table.Cell
                                            align="end"
                                            className={`${ROW} ${row.column === dateColumn && ambiguous ? "bg-app-warn/8" : ""}`}
                                        >
                                            {status(row.target, row.bad || row.unordered)}
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                                {ambiguous ? (
                                    <Table.Row className="bg-app-warn/8">
                                        <Table.Cell className="px-4 py-2.5" colSpan={4}>
                                            <p className="text-app-label leading-5">{match.whyAskText}</p>
                                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                                <OrderPick
                                                    chosen={chosen}
                                                    onPick={(dateFormat) => store.change({ dateFormat })}
                                                    options={ambiguous}
                                                />
                                                {chosen === null ? (
                                                    <span className="text-muted-foreground text-app-caption">
                                                        {match.chooseOrder}
                                                    </span>
                                                ) : null}
                                            </div>
                                        </Table.Cell>
                                    </Table.Row>
                                ) : null}
                                {unreadable && dateColumn !== -1 ? (
                                    <Table.Row className="bg-app-warn/8">
                                        <Table.Cell className="text-app-label text-app-warn px-4 py-2.5" colSpan={4}>
                                            {match.unreadableDates({ column: draft.header[dateColumn] ?? "" })}
                                        </Table.Cell>
                                    </Table.Row>
                                ) : null}
                            </Table.Body>
                        </Table>
                    </div>
                    <ul className="divide-border divide-y sm:hidden">
                        {rows.map((row) => (
                            <li
                                className={`flex flex-col gap-2 px-4 py-3 ${row.column === dateColumn && ambiguous ? "bg-app-warn/8" : ""}`}
                                key={`${row.name}-${row.column}`}
                            >
                                <div className="flex min-w-0 items-baseline gap-2">
                                    <b
                                        className="text-app-body min-w-0 flex-1 truncate font-medium"
                                        id={`match-column-phone-${row.column}`}
                                    >
                                        {row.name}
                                    </b>
                                    {status(row.target, row.bad || row.unordered)}
                                </div>
                                <span className="text-muted-foreground dash-figure text-app-caption truncate font-mono">
                                    {row.first}
                                </span>
                                <Pick
                                    invalid={row.bad}
                                    labelledBy={`match-column-phone-${row.column}`}
                                    onPick={(next) => isTarget(next) && retarget(row.column, next)}
                                    options={fieldOptions}
                                    placeholder={match.pickField.value}
                                    value={row.target}
                                />
                                {row.column === labelColumn && categoryColumn === -1 ? (
                                    <small className="text-muted-foreground text-app-caption">
                                        {match.noCategoryColumn({
                                            column: draft.header[labelColumn] ?? match.field.merchant.value,
                                        })}
                                    </small>
                                ) : null}
                                {row.column === dateColumn && ambiguous ? (
                                    <div className="flex flex-col gap-2">
                                        <span className="text-app-label leading-5">{match.whyAskText}</span>
                                        <OrderPick
                                            chosen={chosen}
                                            onPick={(dateFormat) => store.change({ dateFormat })}
                                            options={ambiguous}
                                        />
                                        {chosen === null ? (
                                            <span className="text-muted-foreground text-app-caption">
                                                {match.chooseOrder}
                                            </span>
                                        ) : null}
                                    </div>
                                ) : null}
                                {row.column === dateColumn && unreadable ? (
                                    <span className="text-app-warn text-app-label leading-5">
                                        {match.unreadableDates({ column: draft.header[dateColumn] ?? "" })}
                                    </span>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2">
                        <span className="text-muted-foreground text-app-label">
                            {draft.source === "pdf"
                                ? upload.readByAi({ seconds: Math.round((draft.readMs ?? 0) / 1000) })
                                : upload.readOnDevice}
                        </span>
                        <Button onClick={onDifferentFile} size="sm" variant="ghost">
                            {match.chooseDifferent}
                        </Button>
                    </div>
                </Card>
                <Preview draft={draft} file={file} format={previewFormat} />
                {accounts.length === 0 && !hasAccountColumn ? (
                    <p className="text-muted-foreground text-app-label px-1 leading-5">
                        {match.noAccountNote}{" "}
                        <button
                            className="text-primary cursor-pointer font-medium hover:underline"
                            onClick={() => navigate({ to: "/accounts" })}
                            type="button"
                        >
                            {match.createAccount}
                        </button>
                    </p>
                ) : null}
            </div>
        </ImportPage>
    );
}
