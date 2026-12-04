import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import ReloadIcon from "@hugeicons/core-free-icons/ReloadIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, useLocation, useMatch, useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useContext, useState } from "react";
import { useIntlayer } from "react-intlayer";

import { SOLID_PILL } from "@/components/account/parts";
import { BrandPage, Centered } from "@/components/brand-page";
import { ShellReady } from "@/components/dashboard/shell/shell";
import { SlotError } from "@/components/slot-error";
import { errorRef } from "@/lib/error-ref";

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
    const copy = useIntlayer("dashboard-shell");
    const [copied, setCopied] = useState(false);
    const ref = errorRef(error);
    const write = async () => {
        await navigator.clipboard.writeText(`Ref ${ref}\n${error.message}\n${error.stack ?? ""}`);
        setCopied(true);
    };
    return (
        <>
            <div className="border-app-rule mt-6 border-t" />
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-muted-foreground text-app-caption font-mono">{copy.crash.ref({ id: ref })}</span>
                <Button onClick={write} size="sm" variant="ghost">
                    <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} size={14} strokeWidth={2} />
                    {copied ? copy.crash.copied : copy.crash.copyRef}
                </Button>
            </div>
        </>
    );
}

export function FullError({ error, kind, path }: { error?: Error; kind: Kind; path: string }) {
    const copy = useIntlayer("dashboard-shell");
    const router = useRouter();
    const failure = error ?? new Error("Unknown error");
    const caption = kind === "crash" ? copy.crash.kindLine({ path }) : copy.lost.kindLine({ path });
    const title = kind === "crash" ? copy.crash.title : copy.lost.title;
    const body = kind === "crash" ? copy.crash.bodyPage : copy.lost.body;
    return (
        <BrandPage>
            <Centered>
                <div className="app-rise-in w-full max-w-[400px] text-left">
                    <p className="text-muted-foreground text-app-caption truncate font-mono">{caption}</p>
                    <h1 className="text-app-heading mt-3 font-semibold">{title}</h1>
                    <p className="text-muted-foreground text-app-body mt-2">{body}</p>
                    <div className="mt-5 flex flex-col gap-2">
                        {kind === "crash" ? (
                            <button className={SOLID_PILL} onClick={reload} type="button">
                                <HugeiconsIcon icon={ReloadIcon} strokeWidth={2} />
                                {copy.crash.reload}
                            </button>
                        ) : (
                            <button className={SOLID_PILL} onClick={() => router.history.back()} type="button">
                                {copy.lost.back}
                            </button>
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
