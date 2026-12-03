import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { errorRef, failedAt, failureOf } from "@/lib/error-ref";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { cn } from "@/lib/utils";

import { Empty } from "../dashboard/home/empty";
import type { EmptyColumn } from "../dashboard/home/empty";

function useWhen() {
    const { locale } = useLocale();
    const { clockTime } = useDisplayFormat();
    return (at: number) => {
        const date = new Date(at);
        const day = new Intl.DateTimeFormat(LANGUAGES[locale].date, {
            day: "numeric",
            month: "short",
            year: "numeric",
        }).format(date);
        const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
        return `${day}, ${clockTime(time)}`;
    };
}

/** Holds the last first-load failure while its refetch runs, so Retry stays mounted and focused. */
export function useKeptFailure(error: Error | null, pending: boolean) {
    const [kept, setKept] = useState<Error | null>(error);
    if (error !== null) {
        if (error !== kept) {
            setKept(error);
        }
    } else if (!pending && kept !== null) {
        setKept(null);
    }
    // A refetch with no cached data wipes the query's error and goes pending; that is the retry.
    return { error: kept, retrying: kept !== null && pending && error === null };
}

/** The reference, the failure and what still works, written out for support. */
export function ErrorDetails({
    className,
    error,
    id,
    inset = false,
    works,
}: {
    className?: string;
    error: Error;
    id?: string;
    /** Aligns under a table row's title text. */
    inset?: boolean;
    works?: ReactNode;
}) {
    const copy = useIntlayer("dashboard-shell").loadError;
    const when = useWhen();
    // Tagged with its error, so a retry that fails differently starts back at Copy.
    const [copied, setCopied] = useState<{ error: Error; state: "copied" | "failed" } | null>(null);
    const copyState = copied?.error === error ? copied.state : "idle";
    const at = failedAt(error);
    const reference = errorRef(error);
    const failure = copy.failure[failureOf(error)];
    const payload = `Ref ${reference}\n${failure.value}\n${new Date(at).toISOString()}\n${error.message}`;
    const write = async () => {
        const { clipboard } = navigator;
        if (!clipboard?.writeText) {
            setCopied({ error, state: "failed" });
            return;
        }
        try {
            await clipboard.writeText(payload);
            setCopied({ error, state: "copied" });
        } catch {
            setCopied({ error, state: "failed" });
        }
    };
    let copyLabel: ReactNode = copy.copy;
    if (copyState === "copied") {
        copyLabel = copy.copied;
    } else if (copyState === "failed") {
        copyLabel = copy.selectAndCopy;
    }
    return (
        <dl
            className={cn(
                "rounded-app-md bg-background text-app-label grid grid-cols-1 gap-x-4 gap-y-2 px-4 py-3 wrap-break-word select-text sm:grid-cols-[120px_1fr_auto] sm:items-center",
                inset && "ms-[42px] me-4 mb-4",
                className
            )}
            id={id}
        >
            <dt className="text-muted-foreground">{copy.reference}</dt>
            <dd className="min-w-0 font-mono sm:col-start-2">{reference}</dd>
            <dt className="text-muted-foreground">{copy.when}</dt>
            <dd className="min-w-0 font-mono sm:col-span-2 sm:col-start-2">{when(at)}</dd>
            <dt className="text-muted-foreground">{copy.whatFailed}</dt>
            <dd className="min-w-0 sm:col-span-2 sm:col-start-2">{failure}</dd>
            {works ? (
                <>
                    <dt className="text-muted-foreground">{copy.stillWorks}</dt>
                    <dd className="min-w-0 sm:col-span-2 sm:col-start-2">{works}</dd>
                </>
            ) : null}
            <dd className="col-span-full sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:justify-self-end">
                <Button onClick={write} size="sm" variant="ghost">
                    {copyLabel}
                </Button>
            </dd>
            {copyState === "failed" ? (
                <dd className="col-span-full">
                    <textarea
                        aria-label={copy.selectAndCopy.value}
                        className="border-border bg-background text-app-label rounded-app-sm h-28 w-full resize-y border p-2 font-mono"
                        onFocus={(event) => event.currentTarget.select()}
                        readOnly
                        value={payload}
                    />
                </dd>
            ) : null}
        </dl>
    );
}

function Controls({
    action,
    detailsId,
    onRetry,
    open,
    retrying,
    onToggle,
}: {
    action?: ReactNode;
    detailsId: string;
    onRetry: () => void;
    onToggle: () => void;
    open: boolean;
    retrying: boolean;
}) {
    const copy = useIntlayer("dashboard-shell").loadError;
    return (
        <>
            <Button aria-controls={detailsId} aria-expanded={open} onClick={onToggle} size="sm" variant="ghost">
                {open ? copy.hideDetails : copy.details}
            </Button>
            {action ?? (
                <Button
                    aria-disabled={retrying || undefined}
                    className={retrying ? "aria-disabled:opacity-50" : undefined}
                    onClick={() => {
                        if (!retrying) {
                            onRetry();
                        }
                    }}
                    size="sm"
                    variant="outline"
                >
                    {retrying ? copy.retrying : copy.retry}
                </Button>
            )}
        </>
    );
}

/** A slot that could not load at all: the empty's message row, its outlines and a way back. */
export function LoadError({
    action,
    columns,
    error,
    head,
    kind = "panel",
    onRetry,
    retrying,
    title,
    works,
}: {
    action?: ReactNode;
    columns?: readonly EmptyColumn[];
    error: Error;
    head?: readonly ReactNode[];
    kind?: "list" | "panel" | "dock";
    onRetry: () => void;
    retrying: boolean;
    title: ReactNode;
    works?: ReactNode;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    // Starts the failure clock when the failure shows, not when Details opens.
    failedAt(error);
    const count = Math.max(columns?.length ?? 0, head?.length ?? 0, 4);
    const details = open ? <ErrorDetails error={error} id={id} inset={kind === "list"} works={works} /> : null;
    const controls = (
        <Controls
            action={action}
            detailsId={id}
            onRetry={onRetry}
            onToggle={() => setOpen((current) => !current)}
            open={open}
            retrying={retrying}
        />
    );
    return (
        <Empty
            action={controls}
            body={works}
            columns={columns}
            head={head}
            kind={kind}
            messageClassName="app-rise-in"
            messageLive
            title={title}
        >
            {kind === "list" && details ? (
                <Table.Row className="border-b-0 hover:bg-transparent">
                    <Table.Cell className="p-0" colSpan={count}>
                        {details}
                    </Table.Cell>
                </Table.Row>
            ) : (
                details
            )}
        </Empty>
    );
}

/** Saved data stays in place; one line says the refresh failed and offers the details. */
export function StaleLine({
    action,
    at,
    error,
    onRetry,
    retrying,
    works,
}: {
    action?: ReactNode;
    at: number;
    error: Error;
    onRetry: () => void;
    retrying: boolean;
    works?: ReactNode;
}) {
    const copy = useIntlayer("dashboard-shell").loadError;
    const { clockTime } = useDisplayFormat();
    const id = useId();
    const [open, setOpen] = useState(false);
    failedAt(error);
    const date = new Date(at);
    const time = clockTime(`${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`);
    const timeNode = <span className="text-foreground font-mono font-medium">{time}</span>;
    const details = open ? <ErrorDetails error={error} id={id} inset works={works} /> : null;
    return (
        <>
            <div className="border-border text-app-label app-rise-in flex min-h-10 items-center gap-2 border-b ps-4 pe-2">
                <HugeiconsIcon className="text-app-warn shrink-0" icon={AlertCircleIcon} size={16} />
                <output className="block min-w-0 flex-1">
                    {copy.refresh} <span className="text-muted-foreground">{copy.savedAt({ time: timeNode })}</span>
                </output>
                <Button
                    aria-controls={id}
                    aria-expanded={open}
                    onClick={() => setOpen((current) => !current)}
                    size="sm"
                    variant="ghost"
                >
                    {open ? copy.hideDetails : copy.details}
                </Button>
                {action ?? (
                    <Button
                        aria-disabled={retrying || undefined}
                        className={retrying ? "aria-disabled:opacity-50" : undefined}
                        onClick={() => {
                            if (!retrying) {
                                onRetry();
                            }
                        }}
                        size="sm"
                        variant="ghost"
                    >
                        {retrying ? copy.retrying : copy.retry}
                    </Button>
                )}
            </div>
            {details}
        </>
    );
}
