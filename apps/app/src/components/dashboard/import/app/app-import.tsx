import { analyzeSnapshot } from "@outlayr/importer/analysis";
import { defaultChoices } from "@outlayr/importer/defaults";
import { skipMatchCount } from "@outlayr/importer/plan";
import { importCapsPassed } from "@outlayr/importer/pro-caps";
import type { AccountTarget, ImportChoices } from "@outlayr/importer/types";
import { countBucket } from "@outlayr/money/count-bucket";
import { capture } from "@outlayr/shared/analytics";
import { useOnMount } from "@outlayr/shared/lifecycle";
import { useMatch, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { usePresetLabel } from "@/components/dashboard/settings/categories/preset-label";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { useProLocked } from "@/lib/account-state";
import { keepImported } from "@/lib/app-import/extras";
import { outlayrLedgerState } from "@/lib/app-import/ledger-state";
import { readBackupFile } from "@/lib/app-import/read-backup";
import type { AppImportReadError } from "@/lib/app-import/read-backup";
import { appImportRows, undoAppImportRows } from "@/lib/app-import/writes";
import type { AppImportResult } from "@/lib/app-import/writes";
import { viewTransition } from "@/lib/motion";
import { openPaywall } from "@/lib/paywall-trigger";

import { takeHandOff } from "../hand-off";
import { importStore, undoable } from "../store";
import { Accounts } from "./accounts";
import { Categories } from "./categories";
import { Balances, Budgets, Start, Uncategorized } from "./extras";
import { Done, Failed, Importing } from "./finish";
import { Intro, Reading, WrongFile } from "./intro";
import { budgetsFit, planOf, withAccountDestination } from "./model";
import type { Draft, Screen, WebImportApp } from "./model";
import { Overview } from "./overview";

type Phase =
    | { kind: "intro" }
    | { kind: "reading"; name: string; size: number }
    | { kind: "wrong"; error: AppImportReadError; name: string; size: number }
    | { kind: "review"; draft: Draft; screen: Screen }
    | { kind: "importing"; draft: Draft }
    | { kind: "failed"; draft: Draft; retry: () => void }
    | {
          draft: Draft;
          kind: "done";
          at: number;
          entryCount: number;
          imported: AppImportResult;
          recordId: string;
          undone: boolean;
      };

const nowMs = () => Date.now();

const IMPORT_SOURCE = {
    moneyManager: "money_manager",
    tuCaja: "tu_caja",
    bluecoins: "bluecoins",
    moneyPro: "money_pro",
} as const satisfies Record<WebImportApp, string>;

export function AppImport({ app }: { app: WebImportApp }) {
    const navigate = useNavigate();
    const dashboard = useDashboard();
    const committer = useLedgerCommitter();
    const presetLabel = usePresetLabel();
    const userId = useMatch({ from: "/_account/_app", select: (match) => match.loaderData?.userId });
    const locked = useProLocked();
    const [phase, setPhase] = useState<Phase>({ kind: "intro" });
    const record = useRef<string | null>(null);

    const leave = () => navigate({ to: "/import", viewTransition: viewTransition("push-left", { back: true }) });

    const read = async (file: File) => {
        setPhase({ kind: "reading", name: file.name, size: file.size });
        const ledger = outlayrLedgerState(dashboard.ledger, presetLabel);
        const reading = await readBackupFile(file, app, ledger.currency);
        if (!reading.ok) {
            setPhase({ error: reading.error, kind: "wrong", name: file.name, size: file.size });
            return;
        }
        const analysis = analyzeSnapshot(reading.snapshot, ledger);
        const base = defaultChoices(reading.snapshot, analysis, ledger);
        const choices: ImportChoices = budgetsFit(reading.snapshot, ledger) ? base : { ...base, budgets: {} };
        setPhase({
            draft: {
                analysis,
                app,
                choices,
                ledger,
                name: file.name,
                size: file.size,
                snapshot: reading.snapshot,
                unresolvedAccounts: Object.entries(reading.currencyGuesses).flatMap(([uid, guess]) =>
                    guess === null ? [uid] : []
                ),
            },
            kind: "review",
            screen: "overview",
        });
    };

    // A File can't travel in a URL, so the file the Import home dropped is read once on mount.
    useOnMount(() => {
        const file = takeHandOff()?.file;
        if (file) {
            void read(file);
        }
    });

    const run = async (draft: Draft) => {
        const plan = planOf(draft);
        if (locked && importCapsPassed(plan, draft.ledger).length > 0) {
            openPaywall("import");
            return;
        }
        setPhase({ draft, kind: "importing" });
        const at = nowMs();
        const { imported, rows } = appImportRows(dashboard.ledger, plan, at);
        await land(draft, plan, at, imported, rows);
    };

    const land = async (
        draft: Draft,
        plan: ReturnType<typeof planOf>,
        at: number,
        imported: AppImportResult,
        rows: ReturnType<typeof appImportRows>["rows"]
    ) => {
        if (!(await committer.commit(rows))) {
            // Pushes go in batches, so earlier ones may have landed; resending the same rows can't double them.
            const retry = () => {
                setPhase({ draft, kind: "importing" });
                void land(draft, plan, at, imported, rows);
            };
            setPhase({ draft, kind: "failed", retry });
            return;
        }
        // Tu Caja's default is the ledger's, a placeholder, so a one-currency import totals in its own.
        const currencies = new Set(plan.entries.map((entry) => entry.currency));
        const [only] = currencies;
        const currency = currencies.size === 1 && only !== undefined ? only : draft.snapshot.defaultCurrency;
        const counted = plan.entries.filter((entry) => entry.currency === currency);
        const sum = (income: boolean) =>
            counted.filter((entry) => entry.income === income).reduce((total, entry) => total + entry.amount, 0);
        const id = crypto.randomUUID();
        record.current = id;
        keepImported(id, imported);
        if (userId !== undefined) {
            importStore(userId).add({
                accountIds: [...new Set(Object.values(imported.accountKeys))],
                at,
                createdAccountIds: [...imported.accountIds],
                createdCategoryIds: [...imported.categoryIds],
                currency,
                duplicates:
                    draft.choices.start.kind === "skipMatches"
                        ? skipMatchCount(draft.snapshot, draft.analysis, draft.choices, draft.ledger)
                        : 0,
                entryIds: [...imported.entryIds],
                id,
                in: sum(true),
                inCount: plan.entries.filter((entry) => entry.income).length,
                name: draft.name,
                out: sum(false),
                outCount: plan.entries.filter((entry) => !entry.income).length,
                repairPending: false,
                source: draft.app,
                statement: null,
                transferIds: [...imported.transferIds],
                undoPending: false,
                undoneAt: null,
            });
        }
        const entryCount = imported.entryIds.length + imported.transferIds.length;
        capture("import_finished", { rows: countBucket(entryCount), source: IMPORT_SOURCE[draft.app] });
        setPhase({
            at,
            draft,
            entryCount,
            imported,
            kind: "done",
            recordId: id,
            undone: false,
        });
    };

    const undo = async (imported: AppImportResult) => {
        if (
            userId !== undefined &&
            (record.current === null || undoable(importStore(userId).snapshot())?.id !== record.current)
        ) {
            return false;
        }
        const { rows } = undoAppImportRows(dashboard.ledger, imported, Date.now());
        if (!(await committer.commit(rows))) {
            return false;
        }
        if (userId !== undefined && record.current !== null) {
            importStore(userId).change(record.current, { undoneAt: Date.now() });
        }
        setPhase((current) => (current.kind === "done" ? { ...current, undone: true } : current));
        return true;
    };

    const edit = (draft: Draft, screen: Screen) => ({
        onAccountDestination: (uid: string, currency: string | null, target: AccountTarget) =>
            setPhase({ draft: withAccountDestination(draft, uid, currency, target), kind: "review", screen }),
        onBack: () => setPhase({ draft, kind: "review", screen: "overview" }),
        onChoices: (choices: ImportChoices) => setPhase({ draft: { ...draft, choices }, kind: "review", screen }),
    });

    switch (phase.kind) {
        case "intro": {
            return <Intro app={app} onCancel={leave} onFile={read} />;
        }
        case "reading": {
            return <Reading app={app} name={phase.name} onCancel={leave} size={phase.size} />;
        }
        case "wrong": {
            return (
                <WrongFile
                    app={app}
                    error={phase.error}
                    name={phase.name}
                    onCancel={leave}
                    onFile={read}
                    size={phase.size}
                />
            );
        }
        case "importing": {
            return <Importing draft={phase.draft} />;
        }
        case "failed": {
            return <Failed onRetry={phase.retry} />;
        }
        case "done": {
            return (
                <Done
                    app={app}
                    at={phase.at}
                    draft={phase.draft}
                    entryCount={phase.entryCount}
                    imported={phase.imported}
                    onUndo={() => undo(phase.imported)}
                    recordId={phase.recordId}
                    undone={phase.undone}
                />
            );
        }
        default: {
            const { draft, screen } = phase;
            const shared = { draft, ...edit(draft, screen) };
            switch (screen) {
                case "accounts": {
                    return <Accounts {...shared} />;
                }
                case "balances": {
                    return <Balances {...shared} />;
                }
                case "budgets": {
                    return <Budgets {...shared} />;
                }
                case "categories": {
                    return <Categories {...shared} />;
                }
                case "uncategorized": {
                    return <Uncategorized {...shared} />;
                }
                case "start": {
                    return (
                        <Start
                            draft={draft}
                            onChoices={shared.onChoices}
                            onDone={() => setPhase({ draft, kind: "review", screen: "overview" })}
                        />
                    );
                }
                default: {
                    return (
                        <Overview
                            draft={draft}
                            onCancel={() => setPhase({ kind: "intro" })}
                            onImport={() => run(draft)}
                            onOpen={(next) => setPhase({ draft, kind: "review", screen: next })}
                            onStart={(start) =>
                                setPhase({
                                    draft: { ...draft, choices: { ...draft.choices, start } },
                                    kind: "review",
                                    screen: "overview",
                                })
                            }
                        />
                    );
                }
            }
        }
    }
}
