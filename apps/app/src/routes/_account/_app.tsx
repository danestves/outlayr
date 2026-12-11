import { api } from "@outlayr/backend/convex/_generated/api";
import { ledgerGlance } from "@outlayr/money/ledger-view";
import type { LedgerOpening } from "@outlayr/money/ledger-view";
import { useEventListener, useMirror, useOnMount, useTimers } from "@outlayr/shared/lifecycle";
import { useQuery } from "@tanstack/react-query";
import {
    Navigate,
    Outlet,
    createFileRoute,
    redirect,
    useLocation,
    useNavigate,
    useRouter,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { ConvexError } from "convex/values";
import { Table } from "panelui-web/table";
import { Toast, useToast } from "panelui-web/toast";
import { Suspense, lazy, useDeferredValue, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { BrandPage, Centered, SessionEmail } from "@/components/brand-page";
import { AccountFlowsProvider } from "@/components/dashboard/accounts/flows";
import { usePageTitle } from "@/components/dashboard/home/format";
import { DashboardPending } from "@/components/dashboard/pending";
import { DashboardContext, filtersOf } from "@/components/dashboard/shell/dashboard";
import type { DashboardFilters } from "@/components/dashboard/shell/dashboard";
import { dashboardSearch, searchPatch } from "@/components/dashboard/shell/filters";
import type { DashboardSearch, FilterPatch } from "@/components/dashboard/shell/filters";
import { NoticesProvider } from "@/components/dashboard/shell/notifications";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { paletteListening, setPaletteOpen } from "@/components/dashboard/shell/palette-open";
import { DashboardShell } from "@/components/dashboard/shell/shell";
import { StatusBarsProvider, SyncCard, leaveSession } from "@/components/dashboard/shell/status";
import { LoadError, StaleLine } from "@/components/ui/load-error";
import { offerProfile, joinedProfilesQuery, limitsQuery, profileMembersQuery } from "@/lib/account-state";
import { useBankBalanceRefresh } from "@/lib/bank-balance-refresh";
import { CHECKOUT_CONFIRMED, HELD_STATES } from "@/lib/billing";
import { convexClient } from "@/lib/convex";
import { prepareLedger } from "@/lib/dashboard-series-ledger";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { watchKeyboardInset } from "@/lib/keyboard-inset";
import type { LedgerBooks } from "@/lib/ledger-books";
import { ledgerCommitter } from "@/lib/ledger-committer";
import { ledgerSync, markLanded, preloadLedger, useLedgerBooks, useMissingRates } from "@/lib/ledger-db";
import { serverLedger } from "@/lib/ledger-server";
import { lightPathOf, viewCovered } from "@/lib/light-views";
import { viewTransition } from "@/lib/motion";
import { onboardingGate, readProgress, subscribeProgress } from "@/lib/onboarding";
import { closePaywall, openPaywall, usePaywallTrigger } from "@/lib/paywall-trigger";
import { currentProfileId, profileScript } from "@/lib/profile";
import { joinedProfileLost } from "@/lib/profile-access";
import { forgetProfileCookie } from "@/lib/profile-cookie";
import { noteProfileLost, profileLossCode, takeDeletedProfile, takeProfileLost } from "@/lib/profile-loss";
import { activeProfileOf, profilesOf, profilesQuery } from "@/lib/profile-registry";
import { removeProfileAndSwitch } from "@/lib/profile-switch";
import { remember } from "@/lib/remember";
import { currentToken, onSessionChange, userOf } from "@/lib/session";
import { currentSidebarCollapsed } from "@/lib/sidebar-state";
import { watchSync } from "@/lib/sync-status";
import { forgetProfileUnsent, dropOldCopy, forgetLedger } from "@/lib/unsent";

const Paywall = lazy(async () => {
    const { Paywall: page } = await import("@/components/dashboard/paywall/paywall");
    return { default: page };
});
const RefusedPaywall = lazy(async () => {
    const { RefusedPaywall: dialog } = await import("@/components/dashboard/paywall/refused");
    return { default: dialog };
});
const CommandPalette = lazy(async () => {
    const { CommandPalette: palette } = await import("@/components/dashboard/shell/command-palette");
    return { default: palette };
});
const RoutePending = lazy(async () => {
    const { RoutePending: pending } = await import("@/components/dashboard/route-pending");
    return { default: pending };
});

export const Route = createFileRoute("/_account/_app")({
    component: App,
    errorComponent: NotSynced,
    validateSearch: dashboardSearch,
    staleTime: Number.POSITIVE_INFINITY,
    loader: async ({ context, location }) => {
        const asOf = Date.now();
        const token = context.token ?? (await currentToken(context.session));
        if (!token) {
            throw redirect({ search: { redirect: location.href }, to: "/login" });
        }
        context.session.token = token;
        const userId = userOf(token);
        const sidebarCollapsed = currentSidebarCollapsed();
        const requestedProfileId = currentProfileId();
        let activeProfileId = requestedProfileId;
        let lostProfileId: string | null = null;
        let opening: LedgerOpening | null = null;
        let profileLocked = false;
        let ratesPublic = false;
        try {
            if (import.meta.env.SSR) {
                const path = lightPathOf(location.pathname, location.searchStr);
                // The caps read Pro before the first click, so it loads beside the ledger, not after it.
                const [seed] = await Promise.all([
                    serverLedger(token, path ? { asOf, path } : null, requestedProfileId),
                    context.queryClient.prefetchQuery(limitsQuery),
                ]);
                ({ opening, profileId: activeProfileId, lostProfileId, profileLocked, ratesPublic } = seed);
                if (seed.paywalled) {
                    return {
                        asOf,
                        lostProfileId,
                        opening: null,
                        profileId: activeProfileId,
                        profileLocked,
                        ratesPublic,
                        sidebarCollapsed,
                        synced: false,
                        userId,
                    };
                }
                context.dbClient.hydrate({ collections: seed.collections });
                offerProfile(context.queryClient, seed.profile);
                context.queryClient.setQueryData(profilesQuery.queryKey, seed.profiles);
                if (seed.joined !== null) {
                    context.queryClient.setQueryData(joinedProfilesQuery.queryKey, seed.joined);
                }
                if (seed.profileId !== null && seed.members !== null) {
                    context.queryClient.setQueryData(profileMembersQuery(seed.profileId).queryKey, seed.members);
                }
            }
            await preloadLedger(context.dbClient);
        } catch (error) {
            if (error instanceof Error && proRequired(error)) {
                return {
                    asOf,
                    lostProfileId,
                    opening: null,
                    profileId: activeProfileId,
                    profileLocked: false,
                    ratesPublic: false,
                    sidebarCollapsed,
                    synced: false,
                    userId,
                };
            }
            throw error;
        }
        return {
            asOf,
            lostProfileId,
            opening,
            profileId: activeProfileId,
            profileLocked,
            ratesPublic,
            sidebarCollapsed,
            synced: true,
            userId,
        };
    },
    pendingComponent: Pending,
    pendingMinMs: 0,
    pendingMs: 0,
    head: ({ loaderData }) => ({
        scripts: [{ children: profileScript(loaderData?.profileId ?? null, loaderData?.ratesPublic ?? false) }],
    }),
});

function App() {
    const { lostProfileId, synced } = Route.useLoaderData();
    if (!synced) {
        return (
            <Toast.Provider position="bottom-right">
                <LostProfile profileId={lostProfileId} />
                {lostProfileId === null ? <ProfileLostNotice /> : null}
                <Suspense fallback={null}>
                    <Paywall />
                </Suspense>
            </Toast.Provider>
        );
    }
    return <Ledgered />;
}

const onOnboarding = (pathname: string) => pathname.startsWith("/onboarding");
// Undefined means "not read yet": the server has no localStorage, and guessing null
// would bounce a mid-flow reload through the dashboard.
const noProgress = () => undefined;

function Ledgered() {
    const { profileId, userId } = Route.useLoaderData();
    const books = useLedgerBooks();
    const progress = useSyncExternalStore(subscribeProgress, () => readProgress(userId), noProgress);
    const onboarding = useLocation({ select: (location) => onOnboarding(location.pathname) });
    const gate = onboardingGate(progress, books, profileId, onboarding);
    if (gate === "pending") {
        return <div className="bg-app-bg min-h-dvh" />;
    }
    if (gate === "onboarding" && !onboarding) {
        return <Navigate replace search to="/onboarding" />;
    }
    if (gate === "dashboard" && onboarding) {
        return <Navigate replace to="/" />;
    }
    return (
        <LiveDashboard bare={onboarding} books={books}>
            <Outlet />
        </LiveDashboard>
    );
}

function Unlocked() {
    const { checkout, restore } = Route.useSearch();
    const navigate = useNavigate();
    const toast = useToast();
    const { locale } = useLocale();
    const { bankSyncNotYet, bankSyncOn, managePlan, proIsOn, proIsOnTrial } = useIntlayer("paywall");
    const sessionId = checkout !== undefined && checkout !== CHECKOUT_CONFIRMED ? checkout : null;
    useQuery({
        enabled: checkout !== undefined || restore !== undefined,
        queryFn: async () => {
            const confirmed =
                sessionId === null ||
                (await convexClient()
                    .action(api.billing.confirmCheckout, { sessionId })
                    .then(() => true)
                    .catch(() => false));
            const plan = await convexClient()
                .action(api.billing.plan, {})
                .catch(() => null);
            const trialEnds =
                plan?.state === "trial" && plan.expiresAtMs !== null
                    ? new Date(plan.expiresAtMs).toLocaleDateString(locale, { day: "numeric", month: "short" })
                    : null;
            const addOn = plan?.addOn ?? null;
            const bankSync = addOn !== null && HELD_STATES.has(addOn.state);
            const actionProps = {
                children: managePlan.value,
                onClick: () => navigate({ to: "/settings/plan" }),
            };
            if (bankSync || plan?.tier === "pro_banking") {
                toast.add({ actionProps, title: bankSyncOn.value, type: "success" });
            } else if (sessionId !== null && (!confirmed || addOn !== null)) {
                toast.add({ actionProps, title: bankSyncNotYet.value, type: "warning" });
            } else {
                toast.add({
                    actionProps,
                    title: trialEnds === null ? proIsOn.value : proIsOnTrial({ date: trialEnds }).value,
                    type: "success",
                });
            }
            await navigate({
                replace: true,
                search: ({ checkout: _checkout, restore: _restore, ...rest }) => rest,
                to: ".",
            });
            return true;
        },
        queryKey: ["billing", "unlocked", checkout, restore],
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
    });
    return null;
}

function Pending() {
    const onboarding = useLocation({ select: (location) => onOnboarding(location.pathname) });
    if (onboarding) {
        return null;
    }
    // RoutePending is lazy and this renders as a Suspense fallback; a fallback that suspends with no boundary
    // of its own suspends the boundary above it, taking the outgoing page down too.
    return (
        <Suspense fallback={null}>
            <RoutePending />
        </Suspense>
    );
}

const MIN_WAIT_MS = 15_000;

function useTurnover(nextChangeAt: number, advance: (asOf: number) => void) {
    const timers = useTimers();
    useMirror([advance, nextChangeAt], () => {
        let stop: () => void = () => undefined;
        const arm = (delay: number) => {
            stop = timers.after(delay, () => {
                advance(Date.now());
                arm(MIN_WAIT_MS);
            });
        };
        arm(Math.max(nextChangeAt - Date.now(), 0));
        return () => stop();
    });
    useEventListener(
        (listener) => {
            document.addEventListener("visibilitychange", listener);
            return () => document.removeEventListener("visibilitychange", listener);
        },
        () => {
            if (document.visibilityState === "visible" && Date.now() >= nextChangeAt) {
                advance(Date.now());
            }
        }
    );
}

function useLiveLedger(userId: string | undefined, onLanded: (outcome: "landed" | Error) => void) {
    const { dbClient } = Route.useRouteContext();
    const router = useRouter();
    const retry = () => {
        const landing = preloadLedger(dbClient).then(async () => {
            await ledgerSync(dbClient).landed();
            markLanded(dbClient);
            onLanded("landed");
        });
        return landing.catch(async (error) => {
            // Only a refusal reloads: a server that stays busy past the retries leaves the rendered rows on screen.
            if (error instanceof ConvexError) {
                if (profileLossCode(error) === null) {
                    await router.invalidate();
                }
                return;
            }
            onLanded(error instanceof Error ? error : new Error("The ledger did not land", { cause: error }));
        });
    };
    useMirror([dbClient, onLanded, retry, router, userId], () => {
        dropOldCopy();
        ledgerCommitter(dbClient, userId).resume();
        retry();
        const stops = [
            onSessionChange(() => {
                leaveSession();
                return forgetLedger().finally(() => window.location.reload());
            }),
            watchSync(convexClient()),
            watchKeyboardInset(),
        ];
        return () => {
            for (const stop of stops) {
                stop?.();
            }
        };
    });
    return retry;
}

function LostProfile({ profileId }: { profileId: string | null }) {
    const toast = useToast();
    const { removed } = useIntlayer("profile-sharing");
    const { deleted } = useIntlayer("profiles");
    useOnMount(() => {
        const deletedId = takeDeletedProfile(profileId);
        const lostId = deletedId ?? profileId;
        if (lostId === null) {
            return;
        }
        takeProfileLost();
        forgetProfileUnsent(lostId);
        forgetProfileCookie({ data: { profileId: lostId } }).catch(() => undefined);
        toast.add({
            title: deletedId === null ? removed.value : deleted.value,
            type: deletedId === null ? "destructive" : "success",
        });
    });
    return null;
}

/** The palette is off the first paint, so mod+k pressed before it mounts opens it from here. */
function EarlyPaletteHotkey() {
    useOnMount(() => {
        const open = (event: KeyboardEvent) => {
            // Same match as PanelUI's mod+k: the platform's mod key, without shift or alt.
            const apple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
            const mod = apple ? event.metaKey : event.ctrlKey;
            if (paletteListening() || !mod || event.shiftKey || event.altKey || event.code !== "KeyK") {
                return;
            }
            event.preventDefault();
            setPaletteOpen(true);
        };
        window.addEventListener("keydown", open);
        return () => window.removeEventListener("keydown", open);
    });
    return null;
}

function ProfileLostNotice() {
    const toast = useToast();
    const { removed } = useIntlayer("profile-sharing");
    useOnMount(() => {
        if (takeProfileLost()) {
            toast.add({ title: removed.value, type: "destructive" });
        }
    });
    return null;
}

// Later calls take the ledger, so the compiler can't give it or the filters a slot of their own. Without these
// caches, every render of this root would hand each dashboard consumer a fresh ledger and filters.
const ledgerMemo = new WeakMap<LedgerBooks, { asOf: number; ledger: Ledger; opening: LedgerOpening | null }>();
const filtersMemo = new WeakMap<Ledger, Map<string, DashboardFilters>>();

function ledgerAt(books: LedgerBooks, asOf: number, opening: LedgerOpening | null) {
    const kept = ledgerMemo.get(books);
    if (kept?.asOf === asOf && kept.opening === opening) {
        return kept.ledger;
    }
    const ledger = prepareLedger(books, asOf, opening);
    ledgerMemo.set(books, { asOf, ledger, opening });
    return ledger;
}

function ledgerFilters(search: Pick<DashboardSearch, "accounts" | "category" | "period" | "range">, ledger: Ledger) {
    const { accounts, category, period, range } = search;
    let memo = filtersMemo.get(ledger);
    if (memo === undefined) {
        memo = new Map();
        filtersMemo.set(ledger, memo);
    }
    return remember(memo, JSON.stringify([accounts, category, period, range]), () =>
        filtersOf({ accounts, category, period, range }, ledger)
    );
}

function LiveDashboard({ bare, books, children }: { bare: boolean; books: LedgerBooks; children: ReactNode }) {
    const loaded = Route.useLoaderData();
    useMissingRates(books);
    useBankBalanceRefresh();
    // A lapsed Pro lands on Personal, and the cookie's profile stays selected for after they upgrade.
    useOnMount(() => {
        if (loaded.profileLocked) {
            openPaywall("profiles");
        }
    });
    const registry = useQuery(profilesQuery);
    const joined = useQuery(joinedProfilesQuery);
    const profiles = profilesOf(registry.data);
    const active = activeProfileOf(profiles, loaded.profileId);
    const joinedLost = joinedProfileLost(joined.data, loaded.profileId);
    // A null registry is signed out or unknown, so it never says the profile was removed.
    const registryKnown = registry.isSuccess && registry.data != null;
    useMirror([active, joined.isSuccess, joinedLost, loaded.profileId, registryKnown], () => {
        if (registryKnown && joined.isSuccess && joinedLost && loaded.profileId !== null && active === null) {
            noteProfileLost();
            void removeProfileAndSwitch(loaded.profileId);
        }
    });
    const search = Route.useSearch();
    const navigate = useNavigate();
    const [asOf, setAsOf] = useState(loaded.asOf);
    const [landing, setLanding] = useState<"landed" | Error | null>(null);
    const opening = landing === "landed" ? null : loaded.opening;
    // Sync pages and writes repaint first; revaluing the ledger follows at low priority, so input never waits on it.
    // The opening defers with the rows: dropping it before the history arrives would paint balances without it.
    const live = { books, opening };
    const settled = useDeferredValue(live);
    const overview = ledgerGlance(settled.books, asOf, settled.opening);
    useTurnover(overview.nextChangeAt, setAsOf);
    const ledger = ledgerAt(settled.books, asOf, settled.opening);
    const retryLanding = useLiveLedger(loaded.userId, setLanding);
    const [retrying, setRetrying] = useState(false);
    const retryStale = () => {
        setRetrying(true);
        void retryLanding().finally(() => setRetrying(false));
    };
    const filters = ledgerFilters(search, ledger);
    const pathname = useLocation({ select: (location) => location.pathname });
    const pageSearch = useLocation({ select: (location) => location.search });
    const [stranded, setStranded] = useState(false);
    const waiting =
        ledger.opening !== null &&
        (stranded || !viewCovered(ledger, pathname === "/" ? filters.range : filters.period, pathname, pageSearch));
    let content: ReactNode = children;
    if (waiting) {
        content = <DashboardPending />;
        if (landing instanceof Error) {
            content = <FirstLoadFailed error={landing} />;
        }
    }
    const staleLanding = !waiting && landing instanceof Error ? landing : null;
    const dashboard = {
        filters,
        ledger,
        overview,
        strand: () => setStranded(true),
        setFilters: (patch: FilterPatch) =>
            navigate({
                resetScroll: false,
                search: (prev) => ({ ...prev, ...searchPatch(patch) }),
                to: ".",
                viewTransition: "period" in patch || "range" in patch ? viewTransition("dissolve") : undefined,
            }),
    };
    return (
        <DashboardContext value={dashboard}>
            <StatusBarsProvider>
                <Toast.Provider position="bottom-right">
                    <NoticesProvider>
                        <DashboardShell bare={bare}>
                            <Unlocked />
                            <AccountFlowsProvider>
                                {staleLanding ? (
                                    <StaleLine
                                        at={loaded.asOf}
                                        error={staleLanding}
                                        onRetry={retryStale}
                                        retrying={retrying}
                                    />
                                ) : null}
                                {content}
                                <EarlyPaletteHotkey />
                                <LimitPaywallHost />
                                <Suspense fallback={null}>
                                    <CommandPalette />
                                </Suspense>
                                <SyncCard />
                                <LostProfile profileId={loaded.lostProfileId} />
                                <ProfileLostNotice />
                            </AccountFlowsProvider>
                        </DashboardShell>
                    </NoticesProvider>
                </Toast.Provider>
            </StatusBarsProvider>
        </DashboardContext>
    );
}

const proRequired = (error: Error) =>
    (error instanceof ConvexError ? String(error.data) : error.message).includes("Pro is required");

const startOver = () => window.location.reload();

/** The paywall's surface lands later; until then every cap only sends the plan page the reason it opened. */
function LimitPaywallHost() {
    const open = usePaywallTrigger();
    const navigate = useNavigate();
    useMirror([open], () => {
        if (open === null || open.via !== "plan") {
            return;
        }
        closePaywall();
        void navigate({ search: { reason: open.trigger }, to: "/settings/plan" });
    });
    if (open === null || open.via !== "refused") {
        return null;
    }
    return (
        <Suspense fallback={null}>
            <RefusedPaywall onClose={closePaywall} trigger={open.trigger} />
        </Suspense>
    );
}

/** The first load that could not cover the view: the real page bar, then the table's message row and Retry. */
function FirstLoadFailed({ error }: { error: Error }) {
    const title = usePageTitle();
    const { ledgerFirst } = useIntlayer("dashboard-shell").loadError;
    const { title: loadTitle } = useIntlayer("not-synced");
    return (
        <>
            <PageBar title={title} />
            <Table density="compact" framed>
                <Table.Body>
                    <LoadError
                        error={error}
                        kind="list"
                        onRetry={startOver}
                        retrying={false}
                        title={loadTitle}
                        works={ledgerFirst}
                    />
                </Table.Body>
            </Table>
        </>
    );
}

function NotSynced({ error }: ErrorComponentProps) {
    const copy = useIntlayer("not-synced");
    const failure = error instanceof Error ? error : new Error(String(error));
    if (proRequired(failure)) {
        return (
            <Toast.Provider position="bottom-right">
                <Suspense fallback={null}>
                    <Paywall />
                </Suspense>
            </Toast.Provider>
        );
    }
    return (
        <BrandPage actions={<SessionEmail />}>
            <Centered>
                <div className="bg-card border-border rounded-app-xl overflow-hidden border shadow-xs">
                    <LoadError
                        error={failure}
                        kind="panel"
                        onRetry={startOver}
                        retrying={false}
                        title={copy.title}
                        works={copy.body}
                    />
                </div>
            </Centered>
        </BrandPage>
    );
}
