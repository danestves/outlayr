import ReloadIcon from "@hugeicons/core-free-icons/ReloadIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useOnMount } from "@outlayr/shared/lifecycle";
import { Link, useLocation, useMatch, useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useContext, useRef } from "react";
import { useIntlayer } from "react-intlayer";

import { SOLID_PILL } from "@/components/account/parts";
import { BrandPage, Centered } from "@/components/brand-page";
import { ShellReady } from "@/components/dashboard/shell/shell-ready";
import { SlotError, useCanGoBack, useReference } from "@/components/slot-error";

type Kind = "lost" | "crash";

const reload = () => window.location.reload();

function useInShell() {
    const synced = useMatch({
        from: "/_account/_app",
        select: (match) => match.loaderData?.synced === true,
        shouldThrow: false,
    });
    const ready = useContext(ShellReady);
    return ready && synced === true;
}

function SectionReference({ error }: { error: Error }) {
    const reference = useReference(error);
    return (
        <>
            <div className="border-app-rule mt-6 border-t" />
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-muted-foreground text-app-caption font-mono select-all">{reference.label}</span>
                {reference.button}
            </div>
        </>
    );
}

export function FullError({ error, kind, path }: { error?: Error; kind: Kind; path: string }) {
    const copy = useIntlayer("dashboard-shell");
    const router = useRouter();
    const canGoBack = useCanGoBack();
    const heading = useRef<HTMLHeadingElement>(null);
    const failure = error ?? new Error("Unknown error");
    const caption = kind === "crash" ? copy.crash.kindLine({ path }) : copy.lost.kindLine({ path });
    const title = kind === "crash" ? copy.crash.title : copy.lost.title;
    const body = kind === "crash" ? copy.crash.bodyPage : copy.lost.body;
    const backButton = canGoBack ? (
        <button className={SOLID_PILL} onClick={() => router.history.back()} type="button">
            {copy.lost.back}
        </button>
    ) : null;
    useOnMount(() => {
        if (kind !== "crash") {
            return undefined;
        }
        const active = document.activeElement;
        if (active === null || active === document.body) {
            heading.current?.focus();
        }
        return undefined;
    });
    return (
        <BrandPage>
            <Centered>
                <div className="app-rise-in w-full max-w-[400px] text-left">
                    <p className="text-muted-foreground text-app-caption truncate font-mono">{caption}</p>
                    <div role={kind === "crash" ? "alert" : undefined}>
                        <h1 className="text-app-heading mt-3 font-semibold outline-none" ref={heading} tabIndex={-1}>
                            {title}
                        </h1>
                        <p className="text-muted-foreground text-app-body mt-2">{body}</p>
                    </div>
                    <div className="mt-5 flex flex-col gap-2">
                        {kind === "crash" ? (
                            <button className={SOLID_PILL} onClick={reload} type="button">
                                <HugeiconsIcon icon={ReloadIcon} strokeWidth={2} />
                                {copy.crash.reload}
                            </button>
                        ) : (
                            backButton
                        )}
                        <Button
                            className="h-12 w-full rounded-full"
                            render={<Link to="/" />}
                            size="lg"
                            variant="default"
                        >
                            {copy.toDashboard}
                        </Button>
                    </div>
                    {kind === "crash" ? <SectionReference error={failure} /> : null}
                </div>
            </Centered>
        </BrandPage>
    );
}

export function LostPage() {
    const inShell = useInShell();
    const path = useLocation({ select: (location) => location.pathname });
    if (inShell) {
        return <SlotError kind="lost" path={path} />;
    }
    return <FullError kind="lost" path={path} />;
}

export function CrashPage({ error }: ErrorComponentProps) {
    const inShell = useInShell();
    const path = useLocation({ select: (location) => location.pathname });
    const failure = error instanceof Error ? error : new Error(String(error));
    if (inShell) {
        return <SlotError error={failure} kind="crash" path={path} />;
    }
    return <FullError error={failure} kind="crash" path={path} />;
}
