import { defaultChoices } from "@outlayr/importer/defaults";
import type { CategoryTarget, CategoryView, ImportChoices } from "@outlayr/importer/types";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable } from "@/components/dashboard/accounts/accounts-screen";
import { LookTile } from "@/components/ledger/tiles";
import { Pick } from "@/components/ui/pick";
import type { PickGroup } from "@/components/ui/pick";

import { Card, ImportPage } from "../parts";
import { fill, IMPORT_APP_NAMES, parentName, targetName } from "./model";
import type { Draft } from "./model";
import { AppContextStrip, AppImportBar } from "./parts";

interface Props {
    draft: Draft;
    onBack: () => void;
    onChoices: (choices: ImportChoices) => void;
}

const rowName = (view: CategoryView): ReactNode => (
    <span className="flex items-center gap-2.5">
        <LookTile look={{ color: view.color, emoji: null, icon: view.icon }} />
        <span className="truncate">{view.title}</span>
    </span>
);

const valueOf = (target: CategoryTarget | undefined) => {
    switch (target?.kind) {
        case "existing": {
            return target.categoryId;
        }
        case "skip": {
            return "skip";
        }
        case "new": {
            return "new";
        }
        default: {
            return null;
        }
    }
};

export function Categories({ draft, onBack, onChoices }: Props) {
    const { bar, categories: copy } = useIntlayer("dashboard-import-app");
    const [tab, setTab] = useState<"expenses" | "income">("expenses");
    const { analysis, choices, ledger, snapshot } = draft;

    const switchMode = (categoryMode: ImportChoices["categoryMode"]) => {
        if (categoryMode === choices.categoryMode) {
            return;
        }
        const fresh = defaultChoices(snapshot, analysis, ledger, categoryMode);
        onChoices({ ...choices, budgets: fresh.budgets, categories: fresh.categories, categoryMode });
    };

    const howOf = (view: CategoryView) => {
        const target = choices.categories[view.uid];
        switch (target?.kind) {
            case "existing":
            case "preset": {
                return copy.matched.value;
            }
            case "sub": {
                return copy.inParent.value.replace("{parent}", parentName(draft, target.parent));
            }
            case "new": {
                return copy.newTag.value;
            }
            default: {
                return view.entryCount === 0 ? copy.noEntries.value : copy.left.value;
            }
        }
    };

    const choiceOf = (view: CategoryView) => {
        const target = choices.categories[view.uid];
        const actions: Record<string, () => void> = {};
        const set = (next: CategoryTarget) =>
            onChoices({ ...choices, categories: { ...choices.categories, [view.uid]: next } });
        const existing = ledger.categories.filter((category) => category.income === view.income && !category.parentId);
        const groups: PickGroup[] = [
            {
                label: copy.putIn.value,
                options: [
                    { label: target?.kind === "new" ? view.title : copy.newCategory.value, value: "new" },
                    { label: copy.leave.value, value: "skip" },
                ],
            },
            {
                label: copy.other.value,
                options: existing.map((category) => {
                    actions[category.id] = () => set({ categoryId: category.id, kind: "existing" });
                    return { label: category.name, value: category.id };
                }),
            },
        ];
        actions.new = () => set({ kind: "new" });
        actions.skip = () => set({ kind: "skip" });
        let fallbackLabel: string | undefined;
        if (target?.kind === "preset" || target?.kind === "existing") {
            fallbackLabel = targetName(draft, view, target) ?? undefined;
        } else if (target?.kind === "sub") {
            fallbackLabel = parentName(draft, target.parent) || view.title;
        }
        return {
            actions,
            fallbackLabel,
            groups,
            value: valueOf(target),
        };
    };

    const expenseRows = analysis.categories.filter((view) => !view.income);
    const incomeRows = analysis.categories.filter((view) => view.income);
    const shown = tab === "income" && incomeRows.length > 0 ? "income" : "expenses";
    const rows = shown === "income" ? incomeRows : expenseRows;
    const tabs = (
        <div className="flex min-w-0 flex-1 items-center gap-3">
            <Tabs
                className="min-w-0 flex-1"
                onValueChange={(value) => setTab(value === "income" ? "income" : "expenses")}
                value={shown}
                variant="underline"
            >
                <Tabs.List aria-label={copy.title.value}>
                    <Tabs.Trigger value="expenses">
                        {copy.expenses}
                        <Tabs.Badge className="dash-figure text-muted-foreground bg-transparent! px-0">
                            {expenseRows.length}
                        </Tabs.Badge>
                    </Tabs.Trigger>
                    {incomeRows.length > 0 ? (
                        <Tabs.Trigger value="income">
                            {copy.income}
                            <Tabs.Badge className="dash-figure text-muted-foreground bg-transparent! px-0">
                                {incomeRows.length}
                            </Tabs.Badge>
                        </Tabs.Trigger>
                    ) : null}
                </Tabs.List>
            </Tabs>
            <span className="text-muted-foreground text-app-label">{copy.use}</span>
            <Tabs
                onValueChange={(value) => switchMode(value === "keep" ? "keep" : "match")}
                value={choices.categoryMode}
                variant="segmented"
            >
                <Tabs.List aria-label={copy.use.value}>
                    <Tabs.Trigger value="match">{copy.outlayrs}</Tabs.Trigger>
                    <Tabs.Trigger value="keep">{copy.mine}</Tabs.Trigger>
                </Tabs.List>
            </Tabs>
        </div>
    );

    const kept = Object.values(choices.categories).filter((target) => target.kind !== "skip").length;

    return (
        <ImportPage>
            <AppImportBar onBack={onBack} title={copy.title}>
                <Button onClick={onBack}>{bar.done}</Button>
            </AppImportBar>
            <AppContextStrip name={draft.name} source={draft.app} />
            <Card head={tabs}>
                <div className="max-sm:hidden">
                    <DataTable
                        head={[
                            fill(copy.inMm.value, { app: IMPORT_APP_NAMES[draft.app] }),
                            copy.entries,
                            copy.goesTo,
                            copy.how,
                        ]}
                        numbers={0}
                        phoneHidden={[2, 4]}
                    >
                        {rows.map((view) => {
                            const choice = choiceOf(view);
                            return (
                                <Table.Row key={view.uid}>
                                    <Cell className="w-full max-w-0">{rowName(view)}</Cell>
                                    <Cell figure>{view.entryCount}</Cell>
                                    <Cell>
                                        <Pick
                                            fallbackLabel={choice.fallbackLabel}
                                            groups={choice.groups}
                                            onPick={(value) => choice.actions[value]?.()}
                                            value={choice.value}
                                        />
                                    </Cell>
                                    <Cell>{howOf(view)}</Cell>
                                </Table.Row>
                            );
                        })}
                    </DataTable>
                </div>
                <ul className="divide-border divide-y sm:hidden">
                    {rows.map((view) => {
                        const choice = choiceOf(view);
                        return (
                            <li className="px-4 py-3" key={view.uid}>
                                <div className="flex min-w-0 items-baseline gap-2">
                                    <span className="min-w-0 flex-1">{rowName(view)}</span>
                                    <span className="dash-figure text-muted-foreground flex-none">
                                        {view.entryCount}
                                    </span>
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-2">
                                    <span className="min-w-0 flex-1">
                                        <Pick
                                            fallbackLabel={choice.fallbackLabel}
                                            groups={choice.groups}
                                            onPick={(value) => choice.actions[value]?.()}
                                            value={choice.value}
                                        />
                                    </span>
                                    <span className="text-muted-foreground text-app-caption flex-none">
                                        {howOf(view)}
                                    </span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
                <p className="text-muted-foreground text-app-label flex justify-between gap-4 px-4 py-3 leading-5">
                    <span>{copy.note}</span>
                    <span className="dash-figure flex-none">
                        {copy.count.value
                            .replace("{n}", String(kept))
                            .replace("{total}", String(analysis.categories.length))}
                    </span>
                </p>
            </Card>
        </ImportPage>
    );
}
