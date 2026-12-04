import { useOnMount } from "@outlayr/shared/lifecycle";
import { useMatch } from "@tanstack/react-router";
import { createContext, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Sidebar, useSidebar } from "@/components/ui/sidebar";
import { Tooltip } from "@/components/ui/tooltip";
import { accentCss } from "@/lib/accent";
import { useProfileMirror } from "@/lib/account-state";
import { LedgerSettingsContext, useLedgerSettings } from "@/lib/ledger-settings";
import { adoptLegacySidebarCollapsed, rememberSidebarCollapsed } from "@/lib/sidebar-state";

import { FlowRoot } from "../accounts/flows";
import { dockedNow, useDocked } from "../insights/use-wide";
import { MobileBar } from "./mobile-bar";
import { Sidebar as DashboardSidebar } from "./sidebar";
import { StatusBars } from "./status";

const SCROLL_KEYS = new Set(["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "]);

/** True only under the full shell; onboarding's `bare` layout renders the full-page error instead. */
export const ShellReady = createContext(false);

function forwardScrollKeys(content: HTMLDivElement | null) {
    const forward = (event: KeyboardEvent) => {
        if (!event.defaultPrevented && SCROLL_KEYS.has(event.key) && document.activeElement?.matches("body, nav a")) {
            content?.focus({ preventScroll: true });
        }
    };
    document.addEventListener("keydown", forward);
    return () => document.removeEventListener("keydown", forward);
}

/** `bare` drops the sidebar and the scroll pane: onboarding owns the whole window. */
export function DashboardShell({ bare = false, children }: { bare?: boolean; children: ReactNode }) {
    const settings = useLedgerSettings();
    const { skip } = useIntlayer("dashboard-shell");
    const roomy = useDocked();
    const [unfolded, setUnfolded] = useState(false);
    const savedCollapsed = useMatch({
        from: "/_account/_app",
        select: (match) => match.loaderData?.sidebarCollapsed,
        shouldThrow: false,
    });
    useProfileMirror();
    if (bare) {
        return (
            <Tooltip.Provider>
                <LedgerSettingsContext value={settings}>
                    <style>{accentCss(settings.accent)}</style>
                    <div className="app-shell ph-no-capture min-h-dvh text-sm">
                        <StatusBars placement="bare" />
                        <FlowRoot>{children}</FlowRoot>
                    </div>
                </LedgerSettingsContext>
            </Tooltip.Provider>
        );
    }
    return (
        <Tooltip.Provider>
            <LedgerSettingsContext value={settings}>
                <style>{accentCss(settings.accent)}</style>
                {/* Below 1280px the rail folds to icons so tables keep their columns.
                    Unfolding there lasts the visit and leaves the saved wide-screen choice alone. */}
                <Sidebar.Provider
                    className="app-shell ph-no-capture h-dvh min-h-0"
                    collapsed={roomy ? undefined : !unfolded}
                    defaultCollapsed={savedCollapsed ?? false}
                    mobileBreakpoint="64rem"
                    onCollapsedChange={(collapsed) => {
                        if (roomy) {
                            rememberSidebarCollapsed(collapsed);
                            return;
                        }
                        setUnfolded(!collapsed);
                    }}
                >
                    <a
                        className="bg-foreground text-background focus:rounded-app-lg fixed top-3 left-3 z-50 -translate-y-24 px-3 py-2 text-sm font-semibold focus:translate-y-0"
                        href="#main"
                    >
                        {skip}
                    </a>
                    <SidebarMemory saved={savedCollapsed ?? null} />
                    <FlowRoot>
                        <DashboardSidebar />
                        <div
                            className="group/main min-w-0 flex-1 [scrollbar-gutter:stable] overflow-x-hidden overflow-y-auto overscroll-contain outline-none"
                            data-scroll-restoration-id="dashboard-content"
                            id="main"
                            ref={forwardScrollKeys}
                            tabIndex={-1}
                        >
                            <MobileBar />
                            <StatusBars placement="shell" />
                            <ShellReady value>{children}</ShellReady>
                        </div>
                    </FlowRoot>
                </Sidebar.Provider>
            </LedgerSettingsContext>
        </Tooltip.Provider>
    );
}

/** Adopts the fold a visitor saved before the cookie existed, once. */
function SidebarMemory({ saved }: { saved: boolean | null }) {
    const { collapsed, setCollapsed } = useSidebar();
    useOnMount(() => {
        if (saved !== null) {
            return;
        }
        const legacy = adoptLegacySidebarCollapsed();
        // Below 1280px the shell owns the fold; the saved value is only the wide-screen choice.
        if (legacy !== null && legacy !== collapsed && dockedNow()) {
            setCollapsed(legacy);
        }
    });
    return null;
}
