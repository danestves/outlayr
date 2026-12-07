import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import BalanceScaleIcon from "@hugeicons/core-free-icons/BalanceScaleIcon";
import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
import { skipMatchCount, writtenBalanceGaps, writtenSnapshot } from "@outlayr/importer/plan";
import type { StartChoice } from "@outlayr/importer/types";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useDateFormat, useMonthYear } from "@/components/dashboard/home/format";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { Card, ContextStrip, ImportBar, ImportPage, SOURCE_ICON } from "../parts";
import { fill, IMPORT_APP_NAMES, planOf, planSize } from "./model";
import type { Draft, Screen } from "./model";
import { RadioLine, RadioQuestion } from "./parts";

const WARN = "text-app-warn";

const START_KINDS = ["cutoff", "skipMatches", "all"] as const;
const startKind = (value: string): StartChoice["kind"] => START_KINDS.find((kind) => kind === value) ?? "all";

interface Props {
    draft: Draft;
    onCancel: () => void;
    onImport: () => void;
    onOpen: (screen: Screen) => void;
    onStart: (start: StartChoice) => void;
}

function FrameRow({
    count,
    detail,
    onClick,
    title,
}: {
    count: ReactNode;
    detail?: ReactNode;
    onClick?: () => void;
    title: ReactNode;
}) {
    const body = (
        <>
            <span className="min-w-0 flex-1">
                <b className="text-app-body block leading-5 font-medium">{title}</b>
                {detail ? (
                    <small className="text-muted-foreground text-app-label block truncate leading-5">{detail}</small>
                ) : null}
            </span>
            <span className="dash-figure text-app-body text-muted-foreground flex-none">{count}</span>
            {onClick ? <Glyph className="text-muted-foreground flex-none" icon={ArrowRight01Icon} size={15} /> : null}
        </>
    );
    const base = "flex w-full min-w-0 items-center gap-3 border-b px-4 py-3 text-start last:border-b-0";
    if (onClick) {
        return (
            <button className={`${base} hover:bg-app-fill/50 transition-colors`} onClick={onClick} type="button">
                {body}
            </button>
        );
    }
    return <div className={base}>{body}</div>;
}

export function Overview({ draft, onCancel, onImport, onOpen, onStart }: Props) {
    const { money } = useDisplayFormat();
    const { bar, intro, overview, shell, start: startCopy } = useIntlayer("dashboard-import-app");
    const date = useDateFormat();
    const monthYear = useMonthYear();
    const { analysis, choices } = draft;
    const app = IMPORT_APP_NAMES[draft.app];
    const plan = planOf(draft);
    const count = planSize(plan);
    // Count what the written snapshot leaves out, not the plan's size: a paired entry pair becomes one transfer.
    const written = writtenSnapshot(draft.snapshot, analysis, choices, draft.ledger);
    const skipped =
        draft.snapshot.entries.length +
        draft.snapshot.transfers.length -
        written.entries.length -
        written.transfers.length;
    const unresolved = draft.unresolvedAccounts.length;
    const counted = unresolved === 0;
    const matches = skipMatchCount(draft.snapshot, analysis, choices, draft.ledger);
    const uncategorized = analysis.uncategorized.expense + analysis.uncategorized.income;
    const gaps = writtenBalanceGaps(draft.snapshot, analysis, choices, draft.ledger);
    const [gap] = gaps;
    const gapAccount = analysis.accounts.find((account) => account.uid === gap?.accountUid);
    const open = analysis.accounts.filter((account) => account.group === "open").length;
    const hidden = analysis.accounts.filter((account) => account.group === "hidden").length;
    const targets = Object.values(choices.categories).filter((target) => target.kind !== "skip");
    const created = targets.filter((target) => target.kind === "new" || target.kind === "sub").length;
    const budgets = Object.values(choices.budgets).filter(Boolean).length;
    const needsCount =
        Number(uncategorized > 0) + Number(analysis.uncategorized.pairs.length > 0) + Number(gaps.length > 0);
    const day = analysis.overlap ? date.full(analysis.overlap.outlayrFirstDay) : "";
    const range =
        analysis.firstDay && analysis.lastDay
            ? fill(overview.range.value, {
                  from: monthYear(analysis.firstDay),
                  to: monthYear(analysis.lastDay),
              })
            : null;
    return (
        <ImportPage>
            <ImportBar
                title={
                    <span className="flex min-w-0 items-center gap-2">
                        <Link className="text-muted-foreground hover:text-foreground font-medium" to="/import">
                            {shell.importHome}
                        </Link>
                        <span aria-hidden className="text-muted-foreground">
                            /
                        </span>
                        <span className="truncate">{app}</span>
                    </span>
                }
            >
                <Button onClick={onCancel} variant="outline">
                    {bar.cancel}
                </Button>
                <Button disabled={count === 0 || unresolved > 0} onClick={onImport}>
                    {fill(bar.import.value, { n: count.toLocaleString() })}
                </Button>
                {unresolved > 0 ? (
                    <span className="text-app-warn text-app-caption">
                        {fill((unresolved === 1 ? overview.unresolvedOne : overview.unresolvedOther).value, {
                            n: unresolved,
                        })}
                    </span>
                ) : null}
            </ImportBar>
            <ContextStrip
                leading={<Glyph className="text-muted-foreground flex-none" icon={SOURCE_ICON[draft.app]} size={16} />}
                trailing={
                    <span className="text-muted-foreground text-app-label">
                        {intro.nothingFinal}. {overview.undoBody}
                    </span>
                }
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    <b className="min-w-0 truncate font-medium">{draft.name}</b>
                    {range ? <span className="text-muted-foreground dash-figure">{range}</span> : null}
                </span>
            </ContextStrip>
            <div className="mt-4 grid flex-1 grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="flex min-w-0 flex-col gap-4 @4xl:*:last:flex-1">
                    <Card title={overview.comingOver}>
                        <FrameRow
                            count={count.toLocaleString()}
                            detail={range}
                            onClick={() => onOpen("accounts")}
                            title={shell.entriesTransfers}
                        />
                        <FrameRow
                            count={analysis.accounts.length.toLocaleString()}
                            detail={fill(overview.accountsDetail.value, { hidden, open })}
                            onClick={() => onOpen("accounts")}
                            title={shell.accountsBalances}
                        />
                        <FrameRow
                            count={targets.length.toLocaleString()}
                            detail={fill(overview.categoriesDetail.value, {
                                created,
                                matched: targets.length - created,
                            })}
                            onClick={() => onOpen("categories")}
                            title={overview.categories}
                        />
                        {budgets > 0 ? (
                            <FrameRow
                                count={budgets.toLocaleString()}
                                detail={fill(overview.budgetsDetail.value, { n: budgets })}
                                onClick={() => onOpen("budgets")}
                                title={overview.budgets}
                            />
                        ) : null}
                        {analysis.currencies.length > 1 ? (
                            <FrameRow
                                count={analysis.currencies.length.toLocaleString()}
                                detail={fill(overview.currenciesDetail.value, {
                                    app,
                                    list: analysis.currencies.join(", "),
                                })}
                                onClick={() => onOpen("balances")}
                                title={overview.currencies}
                            />
                        ) : null}
                    </Card>
                    {needsCount > 0 ? (
                        <Card
                            action={<span className="text-muted-foreground text-app-label!">{shell.noneStop}</span>}
                            className="app-rise-in"
                            title={overview.needs}
                        >
                            {uncategorized > 0 ? (
                                <button
                                    className="hover:bg-app-fill/50 flex w-full items-center gap-3 border-b px-4 py-3 text-start transition-colors"
                                    onClick={() => onOpen("uncategorized")}
                                    type="button"
                                >
                                    <Glyph className={`flex-none ${WARN}`} icon={AlertCircleIcon} size={16} />
                                    <span className="text-app-body min-w-0 flex-1">
                                        {fill(overview.noCategory.value, { n: uncategorized.toLocaleString() })}
                                    </span>
                                    <span className="text-primary text-app-label flex-none">{shell.change}</span>
                                    <Glyph
                                        className="text-muted-foreground flex-none"
                                        icon={ArrowRight01Icon}
                                        size={15}
                                    />
                                </button>
                            ) : null}
                            {analysis.uncategorized.pairs.length > 0 ? (
                                <button
                                    className="hover:bg-app-fill/50 flex w-full items-center gap-3 border-b px-4 py-3 text-start transition-colors"
                                    onClick={() => onOpen("uncategorized")}
                                    type="button"
                                >
                                    <Glyph className={`flex-none ${WARN}`} icon={Tag01Icon} size={16} />
                                    <span className="text-app-body min-w-0 flex-1">
                                        {fill(overview.pairs.value, { n: analysis.uncategorized.pairs.length })}
                                    </span>
                                    <span className="text-primary text-app-label flex-none">{shell.change}</span>
                                    <Glyph
                                        className="text-muted-foreground flex-none"
                                        icon={ArrowRight01Icon}
                                        size={15}
                                    />
                                </button>
                            ) : null}
                            {gap && gaps.length === 1 ? (
                                <button
                                    className="hover:bg-app-fill/50 flex w-full items-center gap-3 border-b px-4 py-3 text-start transition-colors last:border-b-0"
                                    onClick={() => onOpen("balances")}
                                    type="button"
                                >
                                    <Glyph className={`flex-none ${WARN}`} icon={BalanceScaleIcon} size={16} />
                                    <span className="min-w-0 flex-1">
                                        <b className="text-app-body block leading-5 font-medium">
                                            {fill(overview.offOne.value, { name: gapAccount?.title ?? "" })}
                                        </b>
                                        <small className="text-muted-foreground text-app-label block">
                                            {fill(overview.offOneDetail.value, {
                                                amount: money(Math.abs(gap.stored - gap.computed), gap.currency),
                                            })}
                                        </small>
                                    </span>
                                    <span className="text-primary text-app-label flex-none">{shell.change}</span>
                                    <Glyph
                                        className="text-muted-foreground flex-none"
                                        icon={ArrowRight01Icon}
                                        size={15}
                                    />
                                </button>
                            ) : null}
                            {gaps.length > 1 ? (
                                <button
                                    className="hover:bg-app-fill/50 flex w-full items-center gap-3 px-4 py-3 text-start transition-colors"
                                    onClick={() => onOpen("balances")}
                                    type="button"
                                >
                                    <Glyph className={`flex-none ${WARN}`} icon={BalanceScaleIcon} size={16} />
                                    <span className="min-w-0 flex-1">
                                        <b className="text-app-body block leading-5 font-medium">{overview.offMany}</b>
                                        <small className="text-muted-foreground text-app-label block">
                                            {fill(overview.offManyDetail.value, { n: gaps.length })}
                                        </small>
                                    </span>
                                    <span className="text-primary text-app-label flex-none">{shell.change}</span>
                                    <Glyph
                                        className="text-muted-foreground flex-none"
                                        icon={ArrowRight01Icon}
                                        size={15}
                                    />
                                </button>
                            ) : null}
                        </Card>
                    ) : null}
                    {analysis.overlap ? (
                        <Card
                            action={
                                counted ? (
                                    <span className="dash-figure text-muted-foreground text-app-label!">
                                        {matches.toLocaleString()}
                                    </span>
                                ) : null
                            }
                            title={fill(startCopy.both.value, { day })}
                        >
                            <RadioQuestion
                                name="app-overlap"
                                onValue={(next) => onStart({ kind: startKind(next) })}
                                value={choices.start.kind}
                            >
                                <RadioLine hint={startCopy.cutoffHint} value="cutoff">
                                    {fill(startCopy.cutoff.value, { app, day })}
                                </RadioLine>
                                <RadioLine
                                    hint={
                                        unresolved === 0
                                            ? fill(startCopy.skipHint.value, {
                                                  n: matches.toLocaleString(),
                                              })
                                            : startCopy.skipHintPending
                                    }
                                    value="skipMatches"
                                >
                                    {startCopy.skip}
                                </RadioLine>
                                <RadioLine hint={startCopy.allHint} value="all">
                                    {startCopy.all}
                                </RadioLine>
                            </RadioQuestion>
                            <div className="border-t px-4 py-2">
                                <Button onClick={() => onOpen("start")} size="sm" variant="ghost">
                                    {shell.change}
                                </Button>
                            </div>
                        </Card>
                    ) : null}
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                    <div className="text-app-label flex min-h-9 items-center gap-3 border-b">
                        <span className="text-muted-foreground flex-1">{shell.railEntries}</span>
                        <span className="dash-figure">{count.toLocaleString()}</span>
                    </div>
                    {analysis.overlap && skipped > 0 && counted ? (
                        <div className="text-app-label flex min-h-9 items-center gap-3 border-b">
                            <span className="text-muted-foreground flex-1">
                                {choices.start.kind === "cutoff"
                                    ? fill(shell.railSkipped.value, { day })
                                    : shell.skipped}
                            </span>
                            <span className="dash-figure">{skipped.toLocaleString()}</span>
                        </div>
                    ) : null}
                    {analysis.unreadRowCount > 0 ? (
                        <div className="text-app-label flex min-h-9 items-center gap-3 border-b">
                            <span className="text-muted-foreground flex-1">{overview.unreadRows}</span>
                            <span className="dash-figure">{analysis.unreadRowCount.toLocaleString()}</span>
                        </div>
                    ) : null}
                    <div className="text-app-label flex min-h-9 items-center gap-3 border-b">
                        <span className="text-muted-foreground flex-1">{shell.railFirst}</span>
                        <span className="dash-figure text-muted-foreground">
                            {analysis.firstDay ? monthYear(analysis.firstDay) : "–"}
                        </span>
                    </div>
                    <div>
                        <h2 className="text-app-label pb-1 font-medium">{startCopy.why}</h2>
                        <p className="text-muted-foreground text-app-label leading-5">{startCopy.whyBody}</p>
                    </div>
                </div>
            </div>
        </ImportPage>
    );
}
