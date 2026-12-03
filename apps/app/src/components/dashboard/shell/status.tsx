import DatabaseSync01Icon from "@hugeicons/core-free-icons/DatabaseSync01Icon";
import LockKeyIcon from "@hugeicons/core-free-icons/LockKeyIcon";
import WifiOff01Icon from "@hugeicons/core-free-icons/WifiOff01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useLocation, useMatch, useNavigate } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { Button } from "panelui-web/button";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import { ledgerCommitter } from "@/lib/ledger-committer";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { INITIAL_SYNC, readSync, subscribeSync } from "@/lib/sync-status";
import { cn } from "@/lib/utils";

const subscribeOnline = (listener: () => void) => {
    window.addEventListener("online", listener);
    window.addEventListener("offline", listener);
    return () => {
        window.removeEventListener("online", listener);
        window.removeEventListener("offline", listener);
    };
};

const useOnline = () =>
    useSyncExternalStore(
        subscribeOnline,
        () => navigator.onLine,
        () => true
    );

const useSync = () => useSyncExternalStore(subscribeSync, readSync, () => INITIAL_SYNC);

const noChanges = () => () => undefined;

/** False through SSR and hydration, so the bars never land somewhere the server did not draw. */
const useHydrated = () =>
    useSyncExternalStore(
        noChanges,
        () => true,
        () => false
    );

const pad = (value: number) => String(value).padStart(2, "0");

/** Rendered inside the bar, not the provider, so it reads the shell's 24-hour preference. */
function ClockTime({ at }: { at: number }) {
    const { clockTime } = useDisplayFormat();
    const date = new Date(at);
    return clockTime(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
}

const CARD =
    "app-shell ph-no-capture bg-popover text-popover-foreground border-border rounded-app-xl text-app-label fixed end-4 bottom-4 z-40 flex w-80 items-center gap-3 border p-3 shadow-(--shadow-app-popover)";

const BAR = "border-border text-app-label mb-3 flex min-h-10 items-center gap-2 border-y ps-4 pe-2";

export function SyncCard() {
    const online = useOnline();
    const { peak, status, waiting } = useSync();
    const { sync: copy } = useIntlayer("dashboard-shell");
    const [draining, setDraining] = useState(false);
    if (!online && !draining) {
        setDraining(true);
    } else if (online && status === "upToDate" && draining) {
        setDraining(false);
    }
    if (!online) {
        return null;
    }
    if (!draining || status !== "syncing" || peak === 0) {
        return null;
    }
    const done = peak - waiting;
    return (
        <output className={CARD}>
            <HugeiconsIcon className="text-app-tint shrink-0" icon={DatabaseSync01Icon} size={16} />
            <span className="font-medium">{copy.syncing}</span>
            <span className="bg-app-fill h-1 min-w-0 flex-1 overflow-hidden rounded-full">
                <span className="bg-foreground block h-full" style={{ width: `${(done / peak) * 100}%` }} />
            </span>
            <span className="text-muted-foreground shrink-0 font-mono">{copy.progress({ done, total: peak })}</span>
        </output>
    );
}

let leaving = false;

export const leaveSession = () => {
    leaving = true;
};

function Bar({
    children,
    className,
    onRise,
    risen,
}: {
    children: ReactNode;
    className?: string;
    onRise: () => void;
    risen: boolean;
}) {
    return (
        <div
            className={cn(BAR, !risen && "app-rise-in", className)}
            onAnimationEnd={(event) => {
                if (event.animationName === "app-rise-in") {
                    onRise();
                }
            }}
        >
            {children}
        </div>
    );
}

const StatusBarsNode = createContext<ReactNode>(null);

/** One bar under the page bar, highest priority first: session, offline, failed sync. */
export function StatusBarsProvider({ children }: { children: ReactNode }) {
    const online = useOnline();
    const { lastSyncedAt, status, waiting } = useSync();
    const { isAuthenticated, isLoading } = useConvexAuth();
    const href = useLocation({ select: (location) => location.href });
    const navigate = useNavigate();
    // The raw committer, not useLedgerCommitter: the route's pending screen has no dashboard or flows context yet.
    const committer = ledgerCommitter(
        useLedgerDb(),
        useMatch({ from: "/_account/_app", select: (match) => match.loaderData?.userId })
    );
    const replayable = useSyncExternalStore(committer.subscribe, committer.replayable, committer.replayable);
    const hydrated = useHydrated();
    const { loadError, offline, session, sync } = useIntlayer("dashboard-shell");
    const [seen, setSeen] = useState(false);
    const [risen, setRisen] = useState(false);
    if (isAuthenticated && !seen) {
        setSeen(true);
    }
    const onRise = () => setRisen(true);
    let bar: ReactNode = null;
    if (seen && !isLoading && !isAuthenticated && !leaving) {
        bar = (
            <Bar onRise={onRise} risen={risen}>
                <HugeiconsIcon className="text-app-warn shrink-0" icon={LockKeyIcon} size={16} />
                <output className="block min-w-0 flex-1 truncate">
                    {session.bar} <span className="text-muted-foreground">{session.barLine}</span>
                </output>
                {waiting > 0 ? (
                    <span className="text-muted-foreground text-app-caption shrink-0 font-mono">
                        {offline.waiting({ count: waiting })}
                    </span>
                ) : null}
                <Button
                    onClick={() => navigate({ search: { redirect: href }, to: "/login" })}
                    size="sm"
                    variant="outline"
                >
                    {session.signIn}
                </Button>
            </Bar>
        );
    } else if (!online) {
        bar = (
            <Bar className="text-app-warn" onRise={onRise} risen={risen}>
                <HugeiconsIcon className="shrink-0" icon={WifiOff01Icon} size={14} strokeWidth={2} />
                <output className="block min-w-0 flex-1 truncate">{offline.line}</output>
                {waiting > 0 ? <span className="shrink-0 font-mono">{offline.waiting({ count: waiting })}</span> : null}
            </Bar>
        );
    } else if (status === "failed") {
        bar = (
            <Bar onRise={onRise} risen={risen}>
                <HugeiconsIcon className="text-app-warn shrink-0" icon={DatabaseSync01Icon} size={16} />
                <output className="block min-w-0 flex-1">
                    {sync.failedLine}
                    {lastSyncedAt === null ? null : (
                        <span className="text-muted-foreground">
                            {" "}
                            {loadError.savedAt({
                                time: (
                                    <span className="text-foreground font-mono font-medium">
                                        <ClockTime at={lastSyncedAt} />
                                    </span>
                                ),
                            })}
                        </span>
                    )}
                </output>
                {replayable > 0 ? (
                    <Button onClick={committer.resume} size="sm" variant="ghost">
                        {loadError.retry}
                    </Button>
                ) : (
                    <span className="text-muted-foreground text-app-label shrink-0">{sync.reconnecting}</span>
                )}
            </Bar>
        );
    }
    return <StatusBarsNode value={hydrated ? bar : null}>{children}</StatusBarsNode>;
}

/** Draws the provider's bar where the page header or the phone shell leaves room for it. */
const PLACEMENT = {
    bare: undefined,
    page: "max-lg:hidden",
    // Desktop pages without a page bar (pending, first visit) keep the shell's bar.
    shell: "lg:group-has-[[data-page-status]]/main:hidden",
} as const;

export function StatusBars({ placement = "page" }: { placement?: keyof typeof PLACEMENT }) {
    const bars = useContext(StatusBarsNode);
    if (bars === null) {
        return null;
    }
    return (
        <div className={PLACEMENT[placement]} data-page-status={placement === "page" ? "" : undefined}>
            {bars}
        </div>
    );
}
