import type { Locale } from "@outlayr/shared/i18n";
import { useMirror } from "@outlayr/shared/lifecycle";
import { createContext, use, useState } from "react";
import type { ReactNode } from "react";
import { useLocale } from "react-intlayer";

import "@/components/app-ui/app-theme.css";
import "@/stageshow/phone.css";

import type { AppTheme } from "@/components/app-ui/canvas";
import type { DemoCast } from "@/components/app-ui/cast";

export type Replicas = typeof import("./replicas");

export const CastContext = createContext<DemoCast | null>(null);

const SERVER_HTML = { __html: "" };
const RELOAD_KEY = "outlayr:replica-reload";

let replicas: Replicas | undefined;
let kept = 0;

async function load() {
    replicas ??= await import("./replicas");
}

function reloadOnce() {
    try {
        if (sessionStorage.getItem(RELOAD_KEY) === location.href) {
            return;
        }
        sessionStorage.setItem(RELOAD_KEY, location.href);
    } catch {
        return;
    }
    location.reload();
}

export async function loadReplicas() {
    if (kept === 0) {
        await load().catch(() => null);
    }
}

// Starts false on the server too, so a section can send a still and swap in its film once someone scrolls there.
export function useReplicasLoaded(wanted: boolean) {
    const [loaded, setLoaded] = useState(false);
    useMirror([wanted], ([on]) => {
        if (on) {
            void load()
                .then(() => setLoaded(true))
                .catch(() => null);
        }
        return undefined;
    });
    return loaded;
}

function onApproach(target: Element, run: () => void) {
    const observer = new IntersectionObserver(
        ([entry]) => {
            if (entry?.isIntersecting) {
                observer.disconnect();
                run();
            }
        },
        { rootMargin: "100% 0px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
}

interface ReplicaProps {
    children: (replicas: Replicas, locale: Locale) => ReactNode;
    /** Pass it when it follows the visitor's theme: the server always draws light. */
    theme?: AppTheme;
}

export function Replica({ children, theme }: ReplicaProps) {
    const { locale } = useLocale();
    const cast = use(CastContext);
    const look = `${locale} ${theme}`;
    const [served, setServed] = useState(replicas ? null : look);
    if (!cast) {
        throw new Error("Replicas render inside CastContext.");
    }
    if (replicas && served !== look) {
        return (
            <div className="contents" key="live">
                <replicas.DemoCastContext value={cast}>{children(replicas, locale)}</replicas.DemoCastContext>
            </div>
        );
    }
    const goLive = (island: HTMLDivElement) => {
        void load()
            .then(() => setServed(null))
            .catch(() => {
                if (island.isConnected) {
                    reloadOnce();
                }
            });
    };
    const hold = (island: HTMLDivElement | null) => {
        if (!island) {
            return;
        }
        const drawn = island.firstElementChild;
        if (!drawn) {
            goLive(island);
            return;
        }
        kept += 1;
        const stop = served === look ? undefined : onApproach(drawn, () => goLive(island));
        return () => {
            kept -= 1;
            stop?.();
        };
    };
    return (
        <div
            className="contents"
            dangerouslySetInnerHTML={SERVER_HTML}
            key={locale}
            ref={hold}
            suppressHydrationWarning
        />
    );
}
