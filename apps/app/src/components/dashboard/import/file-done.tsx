import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import UndoIcon from "@hugeicons/core-free-icons/UndoIcon";
import { importCapsPassed } from "@outlayr/importer/pro-caps";
import { countBucket } from "@outlayr/money/count-bucket";
import { capture } from "@outlayr/shared/analytics";
import { Button } from "panelui-web/button";
import { Input } from "panelui-web/input";
import { Kpi } from "panelui-web/kpi";
import { Table } from "panelui-web/table";
import { Fragment, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { heldBalance } from "@/components/dashboard/accounts/model";
import { KpiBand } from "@/components/dashboard/accounts/parts";
import { useCategoryLook } from "@/components/dashboard/rules/parts";
import { usePresetLabel } from "@/components/dashboard/settings/categories/preset-label";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { DateField } from "@/components/ui/date-field";
import { FormError } from "@/components/ui/form-error";
import { useProLocked } from "@/lib/account-state";
import { outlayrLedgerState } from "@/lib/app-import/ledger-state";
import { balanceCheckable, groupKey, repairRow } from "@/lib/import-file";
import type { FaultyRow, FileRow, StatementCheck } from "@/lib/import-file";
import { planOf } from "@/lib/import-plan";
import type { AccountChoice, PlanRow } from "@/lib/import-plan";
import { importRows } from "@/lib/import-writes";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { openPaywall } from "@/lib/paywall-trigger";

import { balanceCheckOf, totalsByCurrency } from "./done-totals";
import type { CurrencyTotals, SavedRow } from "./done-totals";
import type { Draft } from "./draft";
import { CategoryShown, useEntryDay } from "./file-parts";
import { BalanceLine, fileLabel, importable, useAccountCurrency } from "./file-review";
import { HEAD, useSeeEntries } from "./history";
import type { FileModel } from "./model";
import { useNotionAllowed } from "./notion";
import { Card, ContextStrip, ImportBar, ImportPage, SOURCE_ICON, StepLine } from "./parts";
import { pendingOf } from "./pending";
import type { Pending } from "./pending";
import { attemptedRepair, markInFlight, repairDestination } from "./repair";
import { useImportHistory, undoable } from "./store";
import type { ImportRecord } from "./store";
import { UndoDialog, useDraftStore, useImportStore } from "./undo";

const ROW = "h-[50px] px-3 py-0 align-middle text-app-label! first:ps-4 last:pe-4";
const MATCHED = 0.005;

export interface Finished {
    /** Where a retried row goes, by the file's account text, as the first write sent its siblings. */
    accountOf: ReadonlyMap<string, string | null>;
    /** What review chose per account-column value, so a retried row on a skipped account stays out. */
    accountChoices: ReadonlyMap<string, AccountChoice>;
    /** Whether the statement and every row share the destination account's currency. */
    balanceCheck: boolean;
    /** And which category, by the merchant or category group the row belongs to. */
    categoryOf: ReadonlyMap<string, string | null>;
    draft: Draft;
    faulty: readonly FaultyRow[];
    recordId: string;
    statement: StatementCheck | null;
}

const ACCOUNT_COLUMN_NONE = "";

const nowMs = () => Date.now();

const sumTotals = (rows: readonly { amount: number; income: boolean }[]) => ({
    in: rows.filter((row) => row.income).reduce((sum, row) => sum + row.amount, 0),
    inCount: rows.filter((row) => row.income).length,
    out: rows.filter((row) => !row.income).reduce((sum, row) => sum + row.amount, 0),
    outCount: rows.filter((row) => !row.income).length,
});

/** Writes the ticked rows in one commit; the ledger shows them at once and the record lands once they're saved. */
export function useRunImport() {
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const records = useImportStore();
    const drafts = useDraftStore();
    const currencyOf = useAccountCurrency();
    const notionAllowed = useNotionAllowed();
    const locked = useProLocked();
    const presetLabel = usePresetLabel();
    return (
        draft: Draft,
        model: FileModel,
        on: { failed: (reason: "commit" | "storage") => void; saved: (finished: Finished) => void },
        pending?: Pending
    ) => {
        if (draft.source === "notion" && !notionAllowed) {
            return;
        }
        const rows = importable(model);
        const intoAccountId = draft.targets.includes("account") ? null : draft.intoAccountId;
        const statementRows = model.rows.filter((row) => row.balance !== null);
        const accountChoices = new Map(model.accounts.map((account) => [account.value, account.choice]));
        const at = pending?.at ?? Date.now();
        const made = pending
            ? {
                  // The attempt's own rows and ids, so a batch already in the ledger is not written twice.
                  entryOf: new Map(pending.entryOf.map(({ id, index }) => [index, id])),
                  plan: pending.plan,
              }
            : planOf({
                  accounts: accountChoices,
                  intoAccountId: draft.intoAccountId,
                  newId: () => crypto.randomUUID(),
                  rows,
              });
        const { entryOf, plan } = made;
        if (!pending && locked && importCapsPassed(plan, outlayrLedgerState(ledger, presetLabel)).length > 0) {
            openPaywall("import");
            return;
        }
        // A replay trusts the attempt's own context: the ledger now holds batch 1, so recomputing would read
        // landed rows as duplicates and leave a repair with no category.
        let accountOf: ReadonlyMap<string, string | null>;
        let balanceCheck: boolean;
        let categoryOf: ReadonlyMap<string, string | null>;
        let duplicates: number;
        if (pending) {
            const {
                accountOf: triedAccounts,
                balanceCheck: triedCheck,
                categoryOf: triedCategories,
                duplicates: triedDuplicates,
            } = pending;
            accountOf = new Map(triedAccounts.map(({ id, key }) => [key, id]));
            balanceCheck = triedCheck;
            categoryOf = new Map(triedCategories.map(({ id, key }) => [key, id]));
            duplicates = triedDuplicates;
        } else {
            balanceCheck = balanceCheckable([...rows, ...statementRows], currencyOf(intoAccountId));
            duplicates = model.rows.filter((row) => row.duplicate && !row.ticked).length;
            const entryById = new Map(plan.entries.map((entry) => [entry.id, entry]));
            const byAccount = new Map<string, string | null>();
            const byCategory = new Map<string, string | null>();
            for (const row of rows) {
                const entry = entryById.get(entryOf.get(row.index) ?? "");
                if (entry) {
                    byAccount.set(row.fileAccount ?? ACCOUNT_COLUMN_NONE, entry.accountId);
                    byCategory.set(row.key, entry.categoryId);
                }
            }
            accountOf = byAccount;
            categoryOf = byCategory;
        }
        if (!pending) {
            const held = drafts?.holdPending(
                pendingOf({
                    accountOf,
                    at,
                    balanceCheck,
                    categoryOf,
                    draftId: draft.id,
                    duplicates,
                    entryOf,
                    plan,
                })
            );
            // Nothing reached storage, so a failed commit could never be replayed and might double a batch.
            if (held !== true) {
                on.failed("storage");
                return;
            }
        }
        const record: ImportRecord = {
            accountIds: [...new Set(plan.entries.flatMap((entry) => (entry.accountId ? [entry.accountId] : [])))],
            at,
            createdAccountIds: plan.accounts.map((account) => account.id),
            createdCategoryIds: plan.categories.map((category) => category.id),
            currency: currencyOf(draft.targets.includes("account") ? null : draft.intoAccountId),
            duplicates,
            entryIds: plan.entries.map((entry) => entry.id),
            id: draft.id,
            name: fileLabel(draft),
            repairPending: false,
            source: draft.source,
            statement: model.statement,
            transferIds: [],
            undoPending: false,
            undoneAt: null,
            ...sumTotals(plan.entries),
        };
        const written = importRows(ledger, plan, at);
        const land = async () => {
            if (await committer.commit(written)) {
                drafts?.forgetPending();
                records?.add(record);
                capture("import_finished", {
                    rows: countBucket(plan.entries.length),
                    source: draft.source === "pdf" ? "pdf" : "csv",
                });
                on.saved({
                    accountChoices,
                    accountOf,
                    balanceCheck,
                    categoryOf,
                    draft,
                    faulty: model.faulty.filter(
                        (row) => row.account === null || accountChoices.get(row.account)?.kind !== "skip"
                    ),
                    recordId: record.id,
                    statement: model.statement,
                });
                return;
            }
            // Pushes go in batches, so earlier ones may have landed; resending the same rows can't double them.
            on.failed("commit");
        };
        void land();
    };
}

export function ImportingStep({ count, draft }: { count: number; draft: Draft }) {
    const { flow, importing } = useIntlayer("dashboard-import");
    return (
        <ImportPage>
            <ImportBar step="review">
                <Button disabled>{importing.button}</Button>
            </ImportBar>
            <ContextStrip
                leading={
                    <Glyph className="text-muted-foreground flex-none" icon={SOURCE_ICON[draft.source]} size={16} />
                }
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    <b className="min-w-0 truncate font-medium">{fileLabel(draft)}</b>
                    <span className="text-muted-foreground">{importing.keepOpen}</span>
                </span>
                <StepLine className="block pt-0.5" step="review" />
            </ContextStrip>
            <div className="mt-4">
                <Card title={importing.title({ count: count.toLocaleString() })}>
                    <div className="px-4 py-4">
                        <span className="text-app-label">{flow.saving({ count: String(count) })}</span>
                    </div>
                </Card>
            </div>
        </ImportPage>
    );
}

function DoneKpi({
    children,
    label,
    tone = "",
    value,
}: {
    children: ReactNode;
    label: ReactNode;
    tone?: string;
    value: ReactNode;
}) {
    return (
        <Kpi className="app-rise-in gap-0 [animation-delay:calc(sibling-index()*40ms)]">
            <Kpi.Header>
                <Kpi.Title>{label}</Kpi.Title>
            </Kpi.Header>
            <Kpi.Value className={`dash-figure mt-2 truncate leading-7 font-semibold ${tone}`}>{value}</Kpi.Value>
            <Kpi.Footer className="text-muted-foreground text-app-caption! mt-1 -mb-0.5 h-5">{children}</Kpi.Footer>
        </Kpi>
    );
}

function WhereItWent({
    children,
    record,
    standing,
    byCurrency,
}: {
    children?: ReactNode;
    record: ImportRecord;
    standing: boolean;
    byCurrency: readonly CurrencyTotals[];
}) {
    const { columns, done, flow } = useIntlayer("dashboard-import");
    const { money } = useDisplayFormat();
    const look = useCategoryLook();
    const see = useSeeEntries();
    if (!standing) {
        return null;
    }
    const uncategorized = byCurrency.reduce(
        (sum, currency) => sum + (currency.categories.find((group) => group.id === null)?.count ?? 0),
        0
    );
    const many = byCurrency.length > 1;
    return (
        <Card
            footer={
                uncategorized > 0 ? (
                    <>
                        <span className="text-muted-foreground">{done.needCategory({ count: uncategorized })}</span>
                        <Button onClick={() => see(record, true)} size="sm" variant="outline">
                            {done.reviewN({ count: uncategorized })}
                        </Button>
                    </>
                ) : null
            }
            title={done.whereItWent}
        >
            <Table containerClassName="overflow-x-auto">
                <Table.Header>
                    <Table.Row className="border-b-0">
                        <Table.Head className={HEAD}>{columns.category}</Table.Head>
                        <Table.Head align="end" className={`${HEAD} w-20`}>
                            {columns.entries}
                        </Table.Head>
                        <Table.Head className={`${HEAD} w-[280px] max-md:hidden`}>{columns.share}</Table.Head>
                        <Table.Head align="end" className={HEAD}>
                            {columns.amount}
                        </Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                    {byCurrency.map((currency) => (
                        <Fragment key={currency.currency}>
                            {many ? (
                                <Table.Row className="border-b-0" key={`${currency.currency}-head`}>
                                    <Table.Cell className={`${ROW} text-muted-foreground font-medium`} colSpan={4}>
                                        {currency.currency}
                                    </Table.Cell>
                                </Table.Row>
                            ) : null}
                            {currency.categories.map((group, index) => {
                                const color =
                                    (group.id ? look(group.id)?.color : null) ?? "var(--color-muted-foreground)";
                                return (
                                    <Table.Row key={`${currency.currency}-${group.id ?? "none"}`}>
                                        <Table.Cell className={ROW}>
                                            <CategoryShown id={group.id} />
                                        </Table.Cell>
                                        <Table.Cell align="end" className={`${ROW} text-muted-foreground`}>
                                            {group.count}
                                        </Table.Cell>
                                        <Table.Cell className={`${ROW} w-[280px] max-md:hidden`}>
                                            <span className="bg-app-fill block h-1.5 w-full max-w-60 overflow-hidden rounded-full">
                                                <i
                                                    className="app-bar-grow-in block h-full rounded-full"
                                                    style={{
                                                        animationDelay: `${index * 40}ms`,
                                                        backgroundColor: color,
                                                        opacity: group.id ? 1 : 0.4,
                                                        width: `${Math.max(1, group.share * 100)}%`,
                                                    }}
                                                />
                                            </span>
                                        </Table.Cell>
                                        <Table.Cell align="end" className={`${ROW} dash-figure text-app-body!`}>
                                            {money(-group.amount, currency.currency, "always")}
                                        </Table.Cell>
                                    </Table.Row>
                                );
                            })}
                            <Table.Row className="border-b-0" key={`${currency.currency}-net`}>
                                <Table.Cell className={`${ROW} font-medium`}>
                                    {flow.netChange}{" "}
                                    {many ? <span className="text-muted-foreground">{currency.currency}</span> : null}
                                </Table.Cell>
                                <Table.Cell className={ROW} />
                                <Table.Cell className={`${ROW} max-md:hidden`} />
                                <Table.Cell
                                    align="end"
                                    className={`${ROW} dash-figure text-app-body! font-medium ${currency.net > 0 ? "text-app-income" : ""}`}
                                >
                                    {money(currency.net, currency.currency, "always")}
                                </Table.Cell>
                            </Table.Row>
                        </Fragment>
                    ))}
                </Table.Body>
            </Table>
            {children}
        </Card>
    );
}

interface Fix {
    amount: string;
    date: string;
    /** The date box holds unreadable text; the committed date stays so Escape can bring it back. */
    unreadable: boolean;
}
const NO_FIX: Fix = { amount: "", date: "", unreadable: false };

function FaultyRows({
    currencyFor,
    faulty,
    fixes,
    frozen,
    onFix,
    onLeave,
    saving,
    written,
}: {
    currencyFor: (row: FaultyRow) => string;
    faulty: readonly FaultyRow[];
    fixes: Readonly<Record<number, Fix>>;
    /** A failed retry keeps its plan, so its rows cannot change and mint new ids. */
    frozen: boolean;
    onFix: (index: number, change: Partial<Fix>) => void;
    onLeave: () => void;
    /** A repair is in flight, so hiding their outcome now would lose its error and Retry. */
    saving: boolean;
    written: number;
}) {
    const { columns, done } = useIntlayer("dashboard-import");
    const { money } = useDisplayFormat();
    return (
        <div className="app-rise-in border-t">
            <div className="border-app-warn/25 bg-app-warn/8 border-b px-4 py-3">
                <b className="text-app-label block font-medium">
                    {faulty.length === 1 ? done.oneDidntMake : done.didntMake({ count: faulty.length })}
                </b>
                <span className="text-muted-foreground text-app-caption">{done.retryNote}</span>
            </div>
            <Table containerClassName="overflow-x-auto">
                <Table.Header>
                    <Table.Row className="border-b-0">
                        <Table.Head className={HEAD}>{columns.dateInFile}</Table.Head>
                        <Table.Head className={HEAD}>{columns.merchant}</Table.Head>
                        <Table.Head className={HEAD}>{columns.why}</Table.Head>
                        <Table.Head className={HEAD}>{columns.fix}</Table.Head>
                        <Table.Head align="end" className={HEAD}>
                            {columns.amount}
                        </Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                    {faulty.map((row) => {
                        const fix = fixes[row.index] ?? NO_FIX;
                        return (
                            <Table.Row className="bg-app-warn/8" key={row.index}>
                                <Table.Cell className={`${ROW} text-muted-foreground`}>
                                    {row.dateText || "–"}
                                </Table.Cell>
                                <Table.Cell className={`${ROW} max-w-0`}>
                                    <b className="text-app-body block truncate leading-4 font-medium">{row.label}</b>
                                </Table.Cell>
                                <Table.Cell className={ROW}>
                                    <span className="text-app-warn flex items-center gap-1.5 whitespace-nowrap">
                                        <Glyph className="flex-none" icon={AlertCircleIcon} size={14} />
                                        {row.fault === "date" ? done.unreadableDate : done.unreadableAmount}
                                    </span>
                                </Table.Cell>
                                <Table.Cell className={`${ROW} w-36`}>
                                    {row.fault === "date" ? (
                                        <DateField
                                            ariaLabel={done.unreadableDate.value}
                                            disabled={frozen}
                                            onInvalid={(unreadable) => onFix(row.index, { unreadable })}
                                            onValue={(date) => onFix(row.index, { date: date ?? "" })}
                                            optional
                                            rail={false}
                                            value={fix.date || null}
                                        />
                                    ) : (
                                        <Input
                                            aria-label={done.unreadableAmount.value}
                                            className="dash-figure h-8 w-32"
                                            disabled={frozen}
                                            inputMode="decimal"
                                            onChange={(event) => onFix(row.index, { amount: event.target.value })}
                                            placeholder={done.amountPlaceholder.value}
                                            value={fix.amount}
                                        />
                                    )}
                                </Table.Cell>
                                <Table.Cell align="end" className={`${ROW} dash-figure text-app-body!`}>
                                    {row.amount === null
                                        ? "–"
                                        : money(row.income ? row.amount : -row.amount, currencyFor(row), "always")}
                                </Table.Cell>
                            </Table.Row>
                        );
                    })}
                </Table.Body>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2">
                <span className="text-muted-foreground text-app-label">
                    {done.otherAreIn({ count: written.toLocaleString() })}
                </span>
                <Button disabled={saving} onClick={onLeave} size="sm" variant="outline">
                    {done.leaveThemOut}
                </Button>
            </div>
        </div>
    );
}

function ThisImport({ children, draft, intoName }: { children?: ReactNode; draft: Draft; intoName: ReactNode }) {
    const { columns, flow, history, review, upload } = useIntlayer("dashboard-import");
    let readBy: ReactNode = history.readByDevice;
    if (draft.source === "pdf") {
        readBy = history.readByAi;
    } else if (draft.source === "notion") {
        readBy = history.readByNotion;
    }
    return (
        <Card title={review.thisImport}>
            <Line label={upload.file}>{fileLabel(draft)}</Line>
            <Line label={columns.into}>{intoName}</Line>
            <Line label={history.readBy} plain>
                {readBy}
            </Line>
            <Line label={flow.rowsInFile}>{draft.rows.length.toLocaleString()}</Line>
            {children}
        </Card>
    );
}

function Line({ children, label, plain = false }: { children: ReactNode; label: ReactNode; plain?: boolean }) {
    return (
        <div className="text-app-label flex min-h-9 items-center gap-3 border-b px-4 last:border-0">
            <span className="text-muted-foreground min-w-0 truncate">{label}</span>
            <span className={`${plain ? "" : "dash-figure "}ms-auto max-w-56 truncate`}>{children}</span>
        </div>
    );
}

function DoneFigures({
    accountName,
    balance,
    byCurrency,
    checkable,
    currencyFor,
    partial,
    record,
    remaining,
    statement,
    written,
}: {
    accountName: string;
    balance: number | null;
    byCurrency: readonly CurrencyTotals[];
    checkable: boolean;
    currencyFor: (row: FaultyRow) => string;
    partial: boolean;
    record: ImportRecord;
    remaining: readonly FaultyRow[];
    statement: StatementCheck | null;
    written: number;
}) {
    const { done, flow } = useIntlayer("dashboard-import");
    const { money } = useDisplayFormat();
    const duplicatesNote =
        record.duplicates > 0 ? done.duplicatesSkipped({ count: record.duplicates }) : done.noDuplicates;
    const many = byCurrency.length > 1;
    const outCount = byCurrency.reduce((sum, currency) => sum + currency.outCount, 0);
    const inCount = byCurrency.reduce((sum, currency) => sum + currency.inCount, 0);
    // The live rows are the truth; the record is only read when none are left to count.
    const inOut =
        byCurrency.length === 0 ? { in: record.inCount, out: record.outCount } : { in: inCount, out: outCount };
    const lost = new Map<string, number>();
    for (const row of remaining) {
        if (row.amount === null) {
            continue;
        }
        const currency = currencyFor(row);
        lost.set(currency, (lost.get(currency) ?? 0) + (row.income ? row.amount : -row.amount));
    }
    const lostLines = [...lost].map(([currency, amount]) => (
        <span key={currency}>{done.notWritten({ amount: money(amount, currency, "always") })}</span>
    ));
    // No live entry means the import's rows are gone, so a record total would restate what is no longer there.
    const moneyByCurrency = (value: (currency: CurrencyTotals) => number) => {
        if (byCurrency.length === 0) {
            return "–";
        }
        const nonzero = many ? byCurrency.filter((currency) => value(currency) !== 0) : byCurrency.slice(0, 1);
        const shown = nonzero.length > 0 ? nonzero : byCurrency.slice(0, 1);
        const [first] = shown;
        if (shown.length === 1 && first) {
            return money(value(first), first.currency, "always");
        }
        return (
            <span className="flex flex-col">
                {shown.map((currency) => (
                    <span key={currency.currency}>{money(value(currency), currency.currency, "always")}</span>
                ))}
            </span>
        );
    };
    const spent = moneyByCurrency((currency) => -currency.out);
    const received = moneyByCurrency((currency) => currency.in);
    const net = moneyByCurrency((currency) => currency.net);
    const off = balance === null || statement === null || !checkable ? null : balance - statement.end;
    let balanceNote: ReactNode = null;
    let balanceTone = "";
    if (off !== null) {
        if (Math.abs(off) < MATCHED) {
            balanceNote = done.matchesStatement;
        } else if (partial) {
            balanceTone = "text-app-warn";
            balanceNote = done.offByRows({ amount: money(Math.abs(off), record.currency) });
        } else {
            balanceTone = "text-app-warn";
            balanceNote =
                off > 0
                    ? done.aboveStatement({ amount: money(off, record.currency) })
                    : done.belowStatement({ amount: money(-off, record.currency) });
        }
    }
    let extra: ReactNode = null;
    if (balance !== null) {
        extra = (
            <DoneKpi label={done.balance({ account: accountName })} value={money(balance, record.currency)}>
                <span className={balanceTone}>{balanceNote}</span>
            </DoneKpi>
        );
    } else if (!partial) {
        extra = (
            <DoneKpi label={done.inAndOut} value={net}>
                {done.inOutCount(inOut)}
            </DoneKpi>
        );
    }
    return (
        <KpiBand stacked={false}>
            <DoneKpi label={done.added} value={written.toLocaleString()}>
                {duplicatesNote}
            </DoneKpi>
            {partial ? (
                <>
                    <DoneKpi label={done.failed} tone="text-app-warn" value={remaining.length.toLocaleString()}>
                        {lostLines.length > 1 ? (
                            <span className="flex flex-col">{lostLines}</span>
                        ) : (
                            (lostLines[0] ?? null)
                        )}
                    </DoneKpi>
                    <DoneKpi label={done.inAndOut} value={net}>
                        {done.inOutCount({ in: inCount, out: outCount })}
                    </DoneKpi>
                </>
            ) : (
                <>
                    <DoneKpi label={flow.spent} tone="text-app-spend" value={spent}>
                        {done.entriesCount({ count: outCount })}
                    </DoneKpi>
                    <DoneKpi label={flow.received} tone="text-app-income" value={received}>
                        {done.entriesCount({ count: inCount })}
                    </DoneKpi>
                </>
            )}
            {extra}
        </KpiBand>
    );
}

/** The bar a half-finished import keeps: its Retry, and the error a failed repair leaves visible. */
function RepairBar({
    count,
    onSee,
    retry,
    retryFailed,
    saving,
}: {
    count: number;
    onSee: () => void;
    retry: () => void;
    retryFailed: boolean;
    saving: boolean;
}) {
    const { didntFinish, done } = useIntlayer("dashboard-import");
    return (
        <>
            <Button onClick={onSee} variant="outline">
                {done.openTransactions}
            </Button>
            {retryFailed ? <FormError>{didntFinish}</FormError> : null}
            <Button disabled={count === 0 || saving} onClick={retry}>
                {count === 1 ? done.retryOne : done.retryRows({ count })}
            </Button>
        </>
    );
}

export function DoneStep({ finished, onAnother }: { finished: Finished; onAnother: () => void }) {
    const { done, flow, history, home, match } = useIntlayer("dashboard-import");
    const { ledger } = useDashboard();
    const day = useEntryDay();

    const see = useSeeEntries();
    const committer = useLedgerCommitter();
    const currencyOf = useAccountCurrency();
    const store = useImportStore();
    const records = useImportHistory(store);
    const [remaining, setRemaining] = useState(finished.faulty);
    const [left, setLeft] = useState(false);
    const [fixes, setFixes] = useState<Record<number, Fix>>({});
    const [retrying, setRetrying] = useState(false);
    const [retryFailed, setRetryFailed] = useState(false);
    const [frozen, setFrozen] = useState(false);
    const repair = useRef<{ at: number; key: string; plan: ReturnType<typeof planOf>["plan"] } | null>(null);
    const [madeAccounts, setMadeAccounts] = useState<ReadonlyMap<string, string>>(new Map());
    const record = records.find((row) => row.id === finished.recordId);
    const { draft, statement } = finished;
    const accountId = draft.targets.includes("account") ? null : draft.intoAccountId;
    const balance = accountId === null ? null : heldBalance(ledger, accountId);
    const accountName = ledger.books.accounts.find((row) => row.localId === accountId)?.name ?? "";
    const accountCount = record?.accountIds.length ?? 0;
    const unfiled = accountName === "" && accountCount === 0;
    let intoName = accountName || home.accounts({ count: accountCount }).value;
    if (unfiled) {
        intoName = match.none.value;
    }

    if (!record) {
        return null;
    }
    const undone = record.undoneAt !== null;
    const standing = undoable(records)?.id === record.id && !retrying;
    const { offsetAt } = ledger;
    const savedIds = new Set(record.entryIds);
    const savedRows: SavedRow[] = ledger.books.transactions
        .filter((row) => row.deletedAt === null && savedIds.has(row.localId))
        .map((row) => ({
            amount: row.amount,
            categoryId: row.categoryId ?? null,
            currency: row.currency ?? record.currency,
            income: row.income,
        }));
    const byCurrency = totalsByCurrency(savedRows);
    const targets = {
        accountChoices: finished.accountChoices,
        accountOf: finished.accountOf,
        intoAccountId: draft.intoAccountId,
        madeAccounts,
    };
    const accountCurrency = (id: string | null) =>
        ledger.books.accounts.find((row) => row.localId === id)?.currency ?? ledger.currency;
    const currencyFor = (row: Pick<FaultyRow, "account" | "currency">) =>
        row.currency ?? accountCurrency(repairDestination(row.account, targets));
    const dateFormat = draft.dateFormat ?? "";
    const repaired = remaining.flatMap((row) => {
        const fix = fixes[row.index] ?? NO_FIX;
        const fixed = fix.unreadable ? null : repairRow(row, fix, { dateFormat, offsetAt });
        return fixed ? [{ fixed, row }] : [];
    });
    // Corrections the person left out will never be sent, so they cannot take the comparison away.
    const submitted = left ? [] : repaired;
    // One eligibility check for every statement comparison, and a submitted correction can take the check away.
    const balanceCheck =
        finished.balanceCheck &&
        balanceCheckOf(
            savedRows,
            submitted.map(({ fixed }) => ({ currency: currencyFor(fixed) })),
            currencyOf(accountId)
        );
    const written = savedRows.length;
    const partial = !undone && remaining.length > 0 && !left;
    const saving = retrying || record.repairPending;
    const ids = new Set(record.entryIds);
    const dates = ledger.books.transactions.filter((row) => ids.has(row.localId)).map((row) => row.date);
    const first = dates.reduce((low, date) => Math.min(low, date), Number.POSITIVE_INFINITY);
    const last = dates.reduce((high, date) => Math.max(high, date), Number.NEGATIVE_INFINITY);

    const retry = () => {
        if (retrying) {
            return;
        }
        // The row may have been undone on another tab since this screen rendered.
        const current = store?.snapshot().find((row) => row.id === record.id) ?? record;
        if (current.undoneAt !== null) {
            return;
        }
        const key = JSON.stringify(
            repaired.map(({ fixed, row }) => [
                row.index,
                fixed.at,
                fixed.amount,
                fixed.income,
                fixed.currency,
                fixed.label,
            ])
        );
        let attempt = repair.current?.key === key ? repair.current : null;
        if (attempt === null) {
            const rows = repaired.map(({ fixed }: { fixed: FileRow }): PlanRow => {
                const categoryId = finished.categoryOf.get(groupKey(fixed)) ?? null;
                return {
                    ...fixed,
                    category: categoryId === null ? { kind: "none" } : { id: categoryId, kind: "existing" },
                    currency: currencyFor(fixed),
                    fileAccount: fixed.account,
                    name: fixed.label,
                };
            });
            const accounts = new Map<string, AccountChoice>();
            for (const [value, choice] of finished.accountChoices) {
                const id = finished.accountOf.get(value) ?? madeAccounts.get(value);
                accounts.set(value, id ? { id, kind: "existing" } : choice);
            }
            const { plan } = planOf({
                accounts,
                intoAccountId: finished.accountOf.get(ACCOUNT_COLUMN_NONE) ?? finished.draft.intoAccountId,
                newId: () => crypto.randomUUID(),
                rows,
            });
            attempt = { at: nowMs(), key, plan };
            repair.current = attempt;
        }
        const { plan } = attempt;
        setRetrying(true);
        setRetryFailed(false);
        // Fresh ids would double the rows the failed attempt may already have landed.
        setFrozen(true);
        // Before the commit: a batch that lands and then fails must still be covered by Undo.
        if (store) {
            store.change(record.id, attemptedRepair(current, plan));
        }
        const release = markInFlight(record.id);
        void committer
            .commit(importRows(ledger, plan, attempt.at))
            .then((committed) => {
                if (!committed) {
                    setRetryFailed(true);
                    const latest = store?.snapshot().find((row) => row.id === record.id) ?? current;
                    if (latest.repairPending) {
                        store?.change(record.id, { repairPending: false });
                    }
                    return;
                }
                repair.current = null;
                setFrozen(false);
                const latest = store?.snapshot().find((row) => row.id === record.id) ?? current;
                if (latest.undoneAt !== null) {
                    return;
                }
                const added = sumTotals(plan.entries);
                store?.change(record.id, {
                    in: latest.in + added.in,
                    inCount: latest.inCount + added.inCount,
                    out: latest.out + added.out,
                    outCount: latest.outCount + added.outCount,
                    repairPending: false,
                });
                setMadeAccounts(
                    new Map([...madeAccounts, ...plan.accounts.map((account) => [account.name, account.id] as const)])
                );
                const fixedIndexes = new Set(repaired.map(({ row }) => row.index));
                setRemaining(remaining.filter((row) => !fixedIndexes.has(row.index)));
            })
            .finally(() => {
                release();
                setRetrying(false);
            });
    };

    const added = written.toLocaleString();
    let header: ReactNode = unfiled
        ? flow.addedOther({ count: added })
        : flow.addedToOther({ account: intoName, count: added });
    if (undone) {
        header = done.undoneTitle;
    } else if (written === 1) {
        header = unfiled ? flow.addedOne : flow.addedToOne({ account: intoName });
    }

    return (
        <ImportPage>
            <ImportBar step="done">
                {partial ? (
                    <RepairBar
                        count={repaired.length}
                        onSee={() => see(record)}
                        retry={retry}
                        retryFailed={retryFailed}
                        saving={saving}
                    />
                ) : (
                    <>
                        <Button onClick={onAnother} variant="outline">
                            {done.importAnother}
                        </Button>
                        <Button disabled={undone} onClick={() => see(record)}>
                            {done.openTransactions}
                        </Button>
                    </>
                )}
            </ImportBar>
            <ContextStrip
                leading={<Glyph className="text-app-income flex-none" icon={CheckmarkCircle02Icon} size={18} />}
                trailing={
                    !undone && accountId !== null && statement && balanceCheck ? (
                        <BalanceLine
                            accountId={accountId}
                            added={{ net: record.in - record.out, written: true }}
                            count={written}
                            missing={partial ? remaining.length : 0}
                            statement={statement}
                        />
                    ) : null
                }
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    <b className="font-medium">{header}</b>
                    {dates.length > 0 ? (
                        <span className="text-muted-foreground">
                            {flow.fromFileLine({
                                file: record.name,
                                first: day(first),
                                last: day(last),
                            })}
                        </span>
                    ) : null}
                </span>
                <StepLine className="block pt-0.5" step="done" />
            </ContextStrip>
            <div className="mt-4 flex flex-col gap-4">
                {undone ? null : (
                    <DoneFigures
                        accountName={accountName}
                        balance={balance}
                        byCurrency={byCurrency}
                        checkable={balanceCheck}
                        currencyFor={currencyFor}
                        partial={partial}
                        record={record}
                        remaining={remaining}
                        statement={statement}
                        written={written}
                    />
                )}
                <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="flex min-w-0 flex-col gap-4">
                        <WhereItWent byCurrency={byCurrency} record={record} standing={!undone}>
                            {partial ? (
                                <FaultyRows
                                    currencyFor={currencyFor}
                                    faulty={remaining}
                                    fixes={fixes}
                                    frozen={frozen}
                                    onFix={(index, change) =>
                                        setFixes((current) => ({
                                            ...current,
                                            [index]: { ...(current[index] ?? NO_FIX), ...change },
                                        }))
                                    }
                                    onLeave={() => setLeft(true)}
                                    saving={saving}
                                    written={written}
                                />
                            ) : null}
                        </WhereItWent>
                    </div>
                    <div className="flex min-w-0 flex-col gap-4">
                        <ThisImport draft={draft} intoName={intoName}>
                            {standing || record.repairPending ? (
                                <div className="border-t">
                                    <b className="text-app-label block px-4 pt-3 font-medium">{done.changeMind}</b>
                                    {record.repairPending ? (
                                        <p className="text-muted-foreground text-app-label px-4 py-3 leading-5">
                                            {history.undoRepairPending}
                                        </p>
                                    ) : (
                                        <>
                                            <p className="text-muted-foreground text-app-label px-4 py-3 leading-5">
                                                {done.changeMindText}
                                            </p>
                                            <div className="px-4 pb-4">
                                                <UndoDialog
                                                    record={record}
                                                    trigger={
                                                        <Button className="w-full gap-1.5" size="sm" variant="outline">
                                                            <Glyph icon={UndoIcon} size={14} />
                                                            {home.undoImport}
                                                        </Button>
                                                    }
                                                />
                                            </div>
                                        </>
                                    )}
                                </div>
                            ) : null}
                        </ThisImport>
                    </div>
                </div>
            </div>
        </ImportPage>
    );
}
