import { skipMatchCount, writtenBalanceGaps } from "@outlayr/importer/plan";
import type { ImportChoices, StartChoice } from "@outlayr/importer/types";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable } from "@/components/dashboard/accounts/accounts-screen";
import { useDateFormat, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile } from "@/components/ledger/tiles";
import { Switch } from "@/components/ui/switch";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { Card, ImportPage } from "../parts";
import { accountOf, fill, IMPORT_APP_NAMES, planOf, spentThisMonth, targetName } from "./model";
import type { Draft } from "./model";
import { AppContextStrip, AppImportBar, RadioLine, RadioQuestion } from "./parts";

const PAIR_ROWS = 8;

interface Props {
    draft: Draft;
    onBack: () => void;
    onChoices: (choices: ImportChoices) => void;
}

const START_KINDS = ["cutoff", "skipMatches", "all"] as const;
const startKind = (value: string): StartChoice["kind"] => START_KINDS.find((kind) => kind === value) ?? "all";

export function Uncategorized({ draft, onBack, onChoices }: Props) {
    const { money } = useDisplayFormat();
    const { bar, uncategorized: copy } = useIntlayer("dashboard-import-app");
    const date = useDateFormat();
    const { analysis, choices } = draft;
    const { pairs } = analysis.uncategorized;
    const total = analysis.uncategorized.expense + analysis.uncategorized.income;
    const rest = total - pairs.length * 2;
    return (
        <ImportPage>
            <AppImportBar onBack={onBack} title={copy.title}>
                <span className="text-muted-foreground text-app-label">
                    {fill(copy.subtitle.value, {
                        expense: analysis.uncategorized.expense.toLocaleString(),
                        income: analysis.uncategorized.income.toLocaleString(),
                    })}
                </span>
                <Button onClick={onBack}>{bar.done}</Button>
            </AppImportBar>
            <AppContextStrip name={draft.name} source={draft.app} />
            <div className="mt-4 grid items-start gap-4 @5xl:grid-cols-2">
                {pairs.length > 0 ? (
                    <Card title={fill(copy.pairs.value, { n: pairs.length })}>
                        <RadioQuestion
                            name="mm-pairs"
                            onValue={(next) => onChoices({ ...choices, pairsAsTransfers: next === "transfers" })}
                            value={choices.pairsAsTransfers ? "transfers" : "alike"}
                        >
                            <RadioLine hint={copy.pairsHint} value="transfers">
                                {copy.makeTransfers}
                            </RadioLine>
                            <RadioLine value="alike">{copy.treatAlike}</RadioLine>
                        </RadioQuestion>
                        <DataTable head={[copy.date, copy.from, copy.to, copy.amount]} numbers={0}>
                            {pairs.slice(0, PAIR_ROWS).map((pair) => (
                                <Table.Row key={pair.outUid}>
                                    <Cell>{date.full(pair.day)}</Cell>
                                    <Cell>{accountOf(draft, pair.fromAccountUid)?.title}</Cell>
                                    <Cell>{accountOf(draft, pair.toAccountUid)?.title}</Cell>
                                    <Cell figure>{money(pair.amount, pair.currency)}</Cell>
                                </Table.Row>
                            ))}
                        </DataTable>
                        {pairs.length > PAIR_ROWS ? (
                            <p className="text-muted-foreground text-app-label px-4 py-3">
                                {fill(copy.more.value, { n: pairs.length - PAIR_ROWS })}
                            </p>
                        ) : null}
                    </Card>
                ) : null}
                {rest > 0 || pairs.length === 0 ? (
                    <Card title={pairs.length > 0 ? fill(copy.rest.value, { n: rest.toLocaleString() }) : copy.title}>
                        <RadioQuestion
                            name="mm-uncategorized"
                            onValue={(next) =>
                                onChoices({ ...choices, uncategorized: next === "leave" ? "leave" : "other" })
                            }
                            value={choices.uncategorized}
                        >
                            <RadioLine hint={copy.leaveHint} value="leave">
                                {copy.leave}
                            </RadioLine>
                            <RadioLine hint={copy.otherHint} value="other">
                                {copy.other}
                            </RadioLine>
                        </RadioQuestion>
                    </Card>
                ) : null}
            </div>
        </ImportPage>
    );
}

export function Budgets({ draft, onBack, onChoices }: Props) {
    const { bar, budgets: copy } = useIntlayer("dashboard-import-app");
    const date = useDateFormat();
    const { analysis, choices, snapshot } = draft;
    const { whole } = useWholeMoney(snapshot.defaultCurrency);
    const { ledger } = useDashboard();
    const spent = spentThisMonth(draft, ledger.today);
    const rows = analysis.categories.filter(
        (view) => view.limit !== null && choices.categories[view.uid]?.kind !== "skip"
    );
    const monthKey = ledger.today.slice(0, 7);
    const brought = planOf(draft).budgets;
    const broughtTotal = brought.reduce((sum, budget) => sum + budget.amount, 0);
    return (
        <ImportPage>
            <AppImportBar onBack={onBack} title={copy.title}>
                <Button onClick={onBack}>{bar.done}</Button>
            </AppImportBar>
            <AppContextStrip name={draft.name} source={draft.app} />
            <div className="mt-4">
                <Card
                    action={<span className="text-muted-foreground text-app-caption">{copy.hint}</span>}
                    footer={
                        <span className="text-muted-foreground">
                            {fill(copy.total.value, { amount: whole(broughtTotal), n: brought.length })}
                        </span>
                    }
                    title={fill(copy.fromLimits.value, { app: IMPORT_APP_NAMES[draft.app] })}
                >
                    <DataTable
                        head={[
                            copy.category,
                            copy.from,
                            fill(copy.spent.value, { month: date.month(monthKey) }),
                            copy.used,
                            copy.limit,
                            copy.bring,
                        ]}
                        numbers={2}
                    >
                        {rows.map((view) => {
                            const used = spent.get(view.uid) ?? 0;
                            const limit = view.limit ?? 0;
                            return (
                                <Table.Row key={view.uid}>
                                    <Cell>
                                        <span className="flex items-center gap-2.5">
                                            <LookTile look={{ color: view.color, emoji: null, icon: view.icon }} />
                                            <span className="truncate">
                                                {targetName(draft, view, choices.categories[view.uid]) ?? view.title}
                                            </span>
                                        </span>
                                    </Cell>
                                    <Cell>
                                        <span className="text-muted-foreground">
                                            {fill(copy.fromName.value, { name: view.title })}
                                        </span>
                                    </Cell>
                                    <Cell>
                                        <span aria-hidden className="bg-app-fill block h-1.5 w-40 rounded-full">
                                            <span
                                                className={`block h-full rounded-full ${used > limit ? "bg-app-warn" : "bg-primary"}`}
                                                style={{
                                                    width: `${limit > 0 ? Math.min(100, (used / limit) * 100) : 0}%`,
                                                }}
                                            />
                                        </span>
                                    </Cell>
                                    <Cell figure>{whole(used)}</Cell>
                                    <Cell figure>{whole(limit)}</Cell>
                                    <Cell>
                                        <Switch
                                            aria-label={copy.bring.value}
                                            checked={choices.budgets[view.uid] === true}
                                            onCheckedChange={(next) =>
                                                onChoices({
                                                    ...choices,
                                                    budgets: { ...choices.budgets, [view.uid]: next === true },
                                                })
                                            }
                                        />
                                    </Cell>
                                </Table.Row>
                            );
                        })}
                    </DataTable>
                </Card>
            </div>
        </ImportPage>
    );
}

export function Balances({ draft, onBack, onChoices }: Props) {
    const { money } = useDisplayFormat();
    const { balances: copy, bar } = useIntlayer("dashboard-import-app");
    const { choices } = draft;
    const gaps = writtenBalanceGaps(draft.snapshot, draft.analysis, draft.choices, draft.ledger);
    return (
        <ImportPage>
            <AppImportBar onBack={onBack} title={copy.title}>
                <Button onClick={onBack}>{bar.done}</Button>
            </AppImportBar>
            <AppContextStrip name={draft.name} source={draft.app} />
            <div className="mt-4">
                <Card
                    footer={<span className="text-muted-foreground">{copy.note}</span>}
                    title={fill(copy.summaryOff.value, { n: gaps.length })}
                >
                    <DataTable
                        head={[
                            copy.account,
                            fill(copy.shows.value, { app: IMPORT_APP_NAMES[draft.app] }),
                            copy.adds,
                            copy.off,
                            copy.match,
                        ]}
                        numbers={3}
                    >
                        {gaps.map((gap) => {
                            const view = accountOf(draft, gap.accountUid);
                            return (
                                <Table.Row key={gap.accountUid}>
                                    <Cell>
                                        <span className="flex items-center gap-2.5">
                                            {view ? (
                                                <LookTile look={{ color: view.color, emoji: null, icon: view.icon }} />
                                            ) : null}
                                            <span className="truncate">{view?.title}</span>
                                        </span>
                                    </Cell>
                                    <Cell figure>{money(gap.stored, gap.currency)}</Cell>
                                    <Cell figure>{money(gap.computed, gap.currency)}</Cell>
                                    <Cell figure>{money(gap.stored - gap.computed, gap.currency, "always")}</Cell>
                                    <Cell>
                                        <Switch
                                            aria-label={copy.match.value}
                                            checked={choices.matchBalances[gap.accountUid] !== false}
                                            onCheckedChange={(next) =>
                                                onChoices({
                                                    ...choices,
                                                    matchBalances: {
                                                        ...choices.matchBalances,
                                                        [gap.accountUid]: next === true,
                                                    },
                                                })
                                            }
                                        />
                                    </Cell>
                                </Table.Row>
                            );
                        })}
                    </DataTable>
                </Card>
            </div>
        </ImportPage>
    );
}

export function Start({ draft, onChoices, onDone }: Omit<Props, "onBack"> & { onDone: () => void }) {
    const { bar, start: copy } = useIntlayer("dashboard-import-app");
    const date = useDateFormat();
    const { overlap } = draft.analysis;
    if (overlap === null) {
        return null;
    }
    const day = date.full(overlap.outlayrFirstDay);
    const { kind } = draft.choices.start;
    const matches = skipMatchCount(draft.snapshot, draft.analysis, draft.choices, draft.ledger);
    // Matching compares currencies, so the count is only real once every account has one.
    const counted = draft.unresolvedAccounts.length === 0;
    const app = IMPORT_APP_NAMES[draft.app];
    const choose = (start: StartChoice) => onChoices({ ...draft.choices, start });
    return (
        <ImportPage>
            <AppImportBar onBack={onDone} title={copy.title}>
                <Button onClick={onDone} size="sm">
                    {bar.done}
                </Button>
            </AppImportBar>
            <AppContextStrip name={draft.name} source={draft.app} />
            <div className="mt-4 flex flex-col gap-4">
                <Card title={copy.question}>
                    <RadioQuestion
                        name="app-overlap"
                        onValue={(next) => choose({ kind: startKind(next) })}
                        value={kind}
                    >
                        <RadioLine hint={copy.cutoffHint} value="cutoff">
                            {fill(copy.cutoff.value, { app, day })}
                        </RadioLine>
                        <RadioLine
                            hint={
                                counted
                                    ? fill(copy.skipHint.value, { n: matches.toLocaleString() })
                                    : copy.skipHintPending
                            }
                            value="skipMatches"
                        >
                            {copy.skip}
                        </RadioLine>
                        <RadioLine hint={copy.allHint} value="all">
                            {copy.all}
                        </RadioLine>
                    </RadioQuestion>
                </Card>
                <Card title={copy.both.value.replace("{day}", day)}>
                    <ul className="divide-border text-app-body divide-y">
                        <li className="flex justify-between px-4 py-2.5">
                            <span>{fill(copy.inMm.value, { app })}</span>
                            <b className="dash-figure font-medium">
                                {fill(copy.entries.value, { n: overlap.mmEntries.toLocaleString() })}
                            </b>
                        </li>
                        <li className="flex justify-between px-4 py-2.5">
                            <span>{copy.inOutlayr}</span>
                            <b className="dash-figure font-medium">
                                {fill(copy.entries.value, { n: overlap.outlayrEntries.toLocaleString() })}
                            </b>
                        </li>
                        {counted ? (
                            <li className="flex justify-between px-4 py-2.5">
                                <span>{copy.same}</span>
                                <b className="dash-figure font-medium">{matches.toLocaleString()}</b>
                            </li>
                        ) : null}
                    </ul>
                </Card>
                <Card title={copy.why}>
                    <p className="text-muted-foreground text-app-label px-4 py-3 leading-5">{copy.whyBody}</p>
                </Card>
            </div>
        </ImportPage>
    );
}
