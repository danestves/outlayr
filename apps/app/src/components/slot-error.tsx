import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import ReloadIcon from "@hugeicons/core-free-icons/ReloadIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useState, useSyncExternalStore } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { PageBar } from "@/components/dashboard/shell/page-bar";
import { errorRef } from "@/lib/error-ref";
import { cn } from "@/lib/utils";

type Kind = "lost" | "crash";
type DetailPath = "/budgets" | "/debts" | "/goals" | "/installments";
type Section =
    | "accounts"
    | "budgets"
    | "debts"
    | "goals"
    | "import"
    | "insights"
    | "installments"
    | "recurring"
    | "rules"
    | "transactions";

const WIDTHS = ["60%", "72%", "48%", "66%", "54%"] as const;
const GHOST_ROWS = 5;
const ACTION_BUTTON = "max-sm:min-h-11 max-sm:w-full";
const ACTION_GROUP = "flex flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-col max-sm:items-stretch";

const SECTION = new Map<string, Section>([
    ["accounts", "accounts"],
    ["budgets", "budgets"],
    ["debts", "debts"],
    ["goals", "goals"],
    ["import", "import"],
    ["insights", "insights"],
    ["installments", "installments"],
    ["recurring", "recurring"],
    ["rules", "rules"],
    ["transactions", "transactions"],
]);

// SAFETY: `--i` and `--w` are the stagger and width custom properties the row keyframes read; CSSProperties omits them.
const ghostStyle = (index: number): CSSProperties => ({ "--i": index, "--w": WIDTHS[index] }) as CSSProperties;

const reload = () => window.location.reload();

function useSectionTitle(path: string) {
    const { account, nav } = useIntlayer("dashboard");
    const segment = path.split("/")[1] ?? "";
    if (segment === "settings") {
        return account.settings;
    }
    const key = SECTION.get(segment);
    if (key === undefined) {
        return nav.dashboard;
    }
    return nav[key];
}

export function useCanGoBack(): boolean {
    const router = useRouter();
    return useSyncExternalStore(
        (onChange) => router.history.subscribe(onChange),
        () => router.history.canGoBack(),
        () => false
    );
}

export function useReference(error: Error) {
    const copy = useIntlayer("dashboard-shell");
    const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
    const ref = errorRef(error);
    const text = error.message === `Ref ${ref}` ? `Ref ${ref}` : `Ref ${ref}\n${error.message}\n${error.stack ?? ""}`;
    const write = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setStatus("copied");
        } catch {
            setStatus("failed");
        }
    };
    const labels = {
        copied: copy.crash.copied,
        failed: copy.crash.copyFailed,
        idle: copy.crash.copyRef,
    } as const;
    return {
        button: (
            <Button className={ACTION_BUTTON} onClick={write} size="sm" variant="ghost">
                <HugeiconsIcon icon={status === "copied" ? Tick02Icon : Copy01Icon} size={14} strokeWidth={2} />
                {labels[status]}
            </Button>
        ),
        label: copy.crash.ref({ id: ref }),
    };
}

function CrashActions({ error }: { error: Error }) {
    const copy = useIntlayer("dashboard-shell");
    const reference = useReference(error);
    return (
        <>
            <span className="text-muted-foreground text-app-caption font-mono select-all">{reference.label}</span>
            {reference.button}
            <Button className={ACTION_BUTTON} onClick={reload} size="sm" variant="outline">
                <HugeiconsIcon icon={ReloadIcon} size={14} strokeWidth={2} />
                {copy.crash.reload}
            </Button>
        </>
    );
}

function LostActions() {
    const copy = useIntlayer("dashboard-shell");
    const router = useRouter();
    const canGoBack = useCanGoBack();
    return (
        <>
            <Button className={ACTION_BUTTON} render={<Link to="/" />} size="sm" variant="ghost">
                {copy.toDashboard}
            </Button>
            {canGoBack ? (
                <Button className={ACTION_BUTTON} onClick={() => router.history.back()} size="sm" variant="outline">
                    {copy.lost.back}
                </Button>
            ) : null}
        </>
    );
}

function Message({
    actions,
    alert,
    body,
    title,
}: {
    actions?: ReactNode;
    alert?: boolean;
    body?: ReactNode;
    title: ReactNode;
}) {
    return (
        <div
            className="border-app-rule app-rise-in grid min-h-14 grid-cols-1 items-center gap-4 border-t p-4 sm:grid-cols-[1fr_auto]"
            role={alert ? "alert" : undefined}
        >
            <div className="min-w-0">
                <p className="text-app-body text-foreground font-semibold">{title}</p>
                {body ? <p className="text-muted-foreground text-app-label mt-1">{body}</p> : null}
            </div>
            {actions ? <div className={ACTION_GROUP}>{actions}</div> : null}
        </div>
    );
}

function GhostRows() {
    return (
        <div aria-hidden className="app-ghost-rows app-rise-in mt-4 flex flex-col gap-2">
            {Array.from({ length: GHOST_ROWS }, (_, index) => (
                <span
                    className={cn(
                        "bg-app-fill rounded-app-sm app-row-in h-app-row block w-[var(--w)]",
                        index === GHOST_ROWS - 1 && "max-sm:hidden"
                    )}
                    key={index}
                    style={ghostStyle(index)}
                />
            ))}
        </div>
    );
}

export function SlotError({
    actions,
    error,
    kind,
    path,
}: {
    actions?: ReactNode;
    error?: Error;
    kind: Kind;
    path: string;
}) {
    const copy = useIntlayer("dashboard-shell");
    const title = useSectionTitle(path);
    const failure = error ?? new Error("Unknown error");
    const heading = kind === "crash" ? copy.crash.title : copy.lost.title;
    const body = kind === "crash" ? copy.crash.body : copy.lost.body;
    return (
        <main className="min-w-0 px-4 pb-5 sm:px-6">
            <PageBar subline={<span className="font-mono">{path}</span>} title={title} />
            <Message
                actions={actions ?? (kind === "crash" ? <CrashActions error={failure} /> : <LostActions />)}
                alert={kind === "crash"}
                body={body}
                title={heading}
            />
            <GhostRows />
        </main>
    );
}

type BackLinkProps = Pick<ComponentProps<typeof Link>, "viewTransition"> & {
    /** `true` keeps the list's current search params. */
    search?: true;
};

export function SlotNotFound({
    back,
    label,
    search,
    title,
    viewTransition,
}: BackLinkProps & { back: DetailPath; label: ReactNode; title: ReactNode }) {
    const { lost } = useIntlayer("dashboard-shell");
    return (
        <div>
            <Message
                actions={
                    <Button
                        className={ACTION_BUTTON}
                        render={<Link search={search} to={back} viewTransition={viewTransition} />}
                        size="sm"
                        variant="outline"
                    >
                        {label}
                    </Button>
                }
                body={lost.body}
                title={title}
            />
            <GhostRows />
        </div>
    );
}
