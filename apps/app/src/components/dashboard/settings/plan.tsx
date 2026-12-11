import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import BankIcon from "@hugeicons/core-free-icons/BankIcon";
import CalendarCheckIn01Icon from "@hugeicons/core-free-icons/CalendarCheckIn01Icon";
import FlashIcon from "@hugeicons/core-free-icons/FlashIcon";
import LinkSquare02Icon from "@hugeicons/core-free-icons/LinkSquare02Icon";
import MoneyExchange01Icon from "@hugeicons/core-free-icons/MoneyExchange01Icon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import ReloadIcon from "@hugeicons/core-free-icons/ReloadIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useMatch, useSearch } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { useToast } from "panelui-web/toast";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { BuyPanel } from "@/components/dashboard/paywall/buy-panel";
import { StatusBars } from "@/components/dashboard/shell/status-bars";
import { IconButton } from "@/components/ui/icon-button";
import { planQuery, useFreePlan } from "@/lib/account-state";
import { HELD_STATES } from "@/lib/billing";
import { convexClient } from "@/lib/convex";
import { FREE_LIMITS } from "@/lib/free-limits";

import { SettingsCard } from "./parts";
import { STORE_URL, Fact, Figure, Footer, isManagedStore, useFormat, usePortal } from "./plan-parts";
import type { Held } from "./plan-parts";
import { Term } from "./plan-term";
import { UsageTable } from "./plan-usage-table";

export const usePlan = () => useQuery(planQuery);

const SAMPLE_PLAN: Held = {
    addOn: null,
    expiresAtMs: 0,
    expiresDay: null,
    payments: [{ amount: 0, atMs: 0, currency: "USD" }],
    plan: "annual",
    price: { amount: 0, currency: "USD" },
    state: "renews",
    store: "stripe",
    tier: "pro_banking",
};

function AlsoGives() {
    const { also } = useIntlayer("plan");
    return (
        <SettingsCard title={also.title}>
            {[
                { hint: also.logsHint, icon: FlashIcon, label: also.logs },
                {
                    hint: also.currenciesHint({ count: FREE_LIMITS.currencies }),
                    icon: MoneyExchange01Icon,
                    label: also.currencies,
                },
                { hint: also.installmentsHint, icon: CalendarCheckIn01Icon, label: also.installments },
                { hint: also.syncHint, icon: RefreshIcon, label: also.sync },
            ].map(({ hint, icon, label }) => (
                <div className="flex items-center gap-3 px-4 py-3" key={label.value}>
                    <span className="bg-app-fill text-app-muted rounded-app-md flex size-7.5 shrink-0 items-center justify-center">
                        <HugeiconsIcon icon={icon} size={15} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-app-label font-medium">{label}</p>
                        <p className="text-app-muted text-app-caption">{hint}</p>
                    </div>
                </div>
            ))}
        </SettingsCard>
    );
}

function StoreManaged({ lifetime, store }: { lifetime: boolean; store: keyof typeof STORE_URL }) {
    const { store: stores } = useIntlayer("plan");
    const copy = stores[store];
    if (lifetime) {
        return (
            <SettingsCard title={copy.lifetime.title}>
                <p className="text-app-muted text-app-label px-4 py-3">{copy.lifetime.body}</p>
            </SettingsCard>
        );
    }
    return (
        <SettingsCard
            footer={
                <Button
                    className="ml-auto"
                    render={<a aria-label={copy.open.value} href={STORE_URL[store]} rel="noopener" target="_blank" />}
                >
                    <HugeiconsIcon icon={LinkSquare02Icon} size={16} />
                    {copy.open}
                </Button>
            }
            title={copy.title}
        >
            <p className="text-app-muted text-app-label px-5 py-3">{copy.body}</p>
            {[copy.step1, copy.step2, stores.step3].map((step, index) => (
                <div className="text-app-label flex items-center gap-3 px-5 py-3" key={step.value}>
                    <span className="bg-app-fill text-app-muted text-app-caption rounded-app-xs flex size-6 shrink-0 items-center justify-center font-mono">
                        {index + 1}
                    </span>
                    {step}
                </div>
            ))}
        </SettingsCard>
    );
}

function BankSyncAddOn({ addOn }: { addOn: NonNullable<Held["addOn"]> }) {
    const copy = useIntlayer("plan");
    const { date, money } = useFormat();
    const portal = usePortal();
    const store = isManagedStore(addOn.store) ? addOn.store : null;
    const expires = addOn.expiresAtMs === null ? null : date(addOn.expiresAtMs);
    const ending = addOn.state === "ends" || addOn.state === "ended";
    let badge: ReactNode = null;
    if (expires !== null) {
        badge = ending ? copy.badge.ends({ date: expires }) : copy.badge.renews({ date: expires });
    }
    return (
        <SettingsCard
            action={
                badge ? (
                    <Badge dot variant={ending ? "warning" : "success"}>
                        {badge}
                    </Badge>
                ) : undefined
            }
            footer={
                <Footer
                    action={
                        store ? (
                            <Button
                                size="sm"
                                render={
                                    <a
                                        aria-label={copy.store[store].open.value}
                                        href={STORE_URL[store]}
                                        rel="noopener"
                                        target="_blank"
                                    />
                                }
                            >
                                <HugeiconsIcon icon={LinkSquare02Icon} size={16} />
                                {copy.store[store].open}
                            </Button>
                        ) : (
                            <Button
                                aria-busy={portal.isPending}
                                disabled={portal.isPending}
                                onClick={() => portal.mutate()}
                                size="sm"
                            >
                                {portal.isPending ? copy.opening : copy.manageBilling}
                            </Button>
                        )
                    }
                >
                    {copy.bankSync.footer}
                </Footer>
            }
            title={copy.bankSync.title}
        >
            <Fact label={copy.price}>
                <Figure>{addOn.price ? money(addOn.price.amount, addOn.price.currency) : copy.none}</Figure>
            </Fact>
        </SettingsCard>
    );
}

function BankSyncStore({ store }: { store: keyof typeof STORE_URL }) {
    const copy = useIntlayer("plan");
    return (
        <SettingsCard
            footer={
                <Button
                    className="ml-auto"
                    render={
                        <a
                            aria-label={copy.store[store].open.value}
                            href={STORE_URL[store]}
                            rel="noopener"
                            target="_blank"
                        />
                    }
                >
                    <HugeiconsIcon icon={LinkSquare02Icon} size={16} />
                    {copy.store[store].open}
                </Button>
            }
            title={copy.bankSync.title}
        >
            <p className="text-app-muted text-app-label px-4 py-3">{copy.bankSync.storeSwitch}</p>
        </SettingsCard>
    );
}

function BankSync({ plan }: { plan: Held }) {
    const copy = useIntlayer("plan");
    const paywallCopy = useIntlayer("paywall");
    const { country } = useLoaderData({ from: "__root__" });
    const lifetime = plan.state === "lifetime";
    const heldAddOn = plan.addOn !== null && HELD_STATES.has(plan.addOn.state) ? plan.addOn : null;
    const portal = usePortal({ country });
    if (heldAddOn !== null) {
        return <BankSyncAddOn addOn={heldAddOn} />;
    }
    // A lifetime plan has nothing left to buy, so it only ever sees a held add-on.
    if (lifetime) {
        return null;
    }
    if (plan.tier !== "pro" || plan.state === "granted" || plan.state === "unbilled") {
        return null;
    }
    if (isManagedStore(plan.store)) {
        return <BankSyncStore store={plan.store} />;
    }
    return (
        <SettingsCard
            footer={
                <Button
                    aria-busy={portal.isPending}
                    className="ml-auto"
                    disabled={portal.isPending}
                    onClick={() => portal.mutate()}
                >
                    {portal.isPending ? copy.opening : paywallCopy.ctaSwitch}
                </Button>
            }
            title={copy.bankSync.title}
        >
            <div className="flex items-center gap-3 px-4 py-3">
                <span className="bg-app-fill text-app-muted rounded-app-md flex size-9 shrink-0 items-center justify-center">
                    <HugeiconsIcon icon={BankIcon} size={18} strokeWidth={1.8} />
                </span>
                <p className="text-app-muted text-app-label">{copy.bankSync.addBody}</p>
            </div>
        </SettingsCard>
    );
}

function Payments({ plan }: { plan: Held }) {
    const copy = useIntlayer("plan");
    const { date, money } = useFormat();
    const toast = useToast();
    const client = useQueryClient();
    const restore = useMutation({
        mutationFn: () => convexClient().action(api.billing.restore, {}),
        onError: () => toast.add({ title: copy.failed.value, type: "destructive" }),
        onSuccess: async (answer) => {
            if (answer === "failed") {
                toast.add({ title: copy.failed.value, type: "destructive" });
                return;
            }
            toast.add({ title: answer === "restored" ? copy.restored.value : copy.nothingRestored.value });
            await client.invalidateQueries({ queryKey: planQuery.queryKey });
        },
    });
    const restorable = plan.state === "renews" || plan.state === "trial";
    return (
        <SettingsCard
            footer={
                restorable ? (
                    <Footer
                        action={
                            <Button
                                aria-busy={restore.isPending}
                                disabled={restore.isPending}
                                onClick={() => restore.mutate()}
                                size="sm"
                                variant="outline"
                            >
                                {restore.isPending ? copy.restoring : copy.restore}
                                {restore.isPending ? null : (
                                    <HugeiconsIcon icon={ReloadIcon} size={16} strokeWidth={2} />
                                )}
                            </Button>
                        }
                    >
                        {copy.lostAccess}
                    </Footer>
                ) : null
            }
            title={copy.payments}
        >
            {plan.payments.map((payment) => (
                <Fact key={payment.atMs} label={<span className="font-mono tabular-nums">{date(payment.atMs)}</span>}>
                    {payment.amount === 0 ? copy.freeTrial : <Figure>{money(payment.amount, payment.currency)}</Figure>}
                </Fact>
            ))}
        </SettingsCard>
    );
}

function Aside({ plan }: { plan: Held }) {
    if (plan.state === "unbilled") {
        return null;
    }
    if (plan.state === "granted") {
        return (
            <>
                <BankSync plan={plan} />
                <AlsoGives />
            </>
        );
    }
    if (isManagedStore(plan.store)) {
        return (
            <>
                <BankSync plan={plan} />
                <StoreManaged lifetime={plan.state === "lifetime"} store={plan.store} />
            </>
        );
    }
    return (
        <>
            <BankSync plan={plan} />
            <AlsoGives />
            <Payments plan={plan} />
        </>
    );
}

export function Plan() {
    const copy = useIntlayer("plan");
    const paywallCopy = useIntlayer("paywall");
    const profiles = useIntlayer("profiles");
    const { title: settings } = useIntlayer("dashboard-settings");
    const { reason } = useSearch({ from: "/_account/_app/settings/plan" });
    const plan = useQuery({ ...planQuery, refetchOnMount: "always" });
    const free = useFreePlan();
    const loaded = useMatch({ from: "/_account/_app", select: (match) => match.loaderData, shouldThrow: false });
    // A profile's counts are not the person's, so the usage table only speaks for Personal.
    const personal = (loaded?.profileId ?? null) === null;
    const held = plan.data ?? (plan.isPending ? SAMPLE_PLAN : null);
    let status: ReactNode = null;
    if (reason === "profiles") {
        status = profiles.proReason;
    } else if (reason === "import") {
        status = copy.importOver;
    }
    return (
        <div className="flex flex-col">
            <div className="flex h-16 items-center gap-2 max-lg:h-12">
                <IconButton
                    className="text-app-muted -ml-2"
                    icon={ArrowLeft01Icon}
                    label={settings.value}
                    render={<Link to="/settings" />}
                    size="sm"
                />
                <h1 className="text-app-heading font-semibold">{copy.title}</h1>
            </div>
            <StatusBars />
            {free ? (
                <>
                    {status ? <p className="text-app-muted text-app-label mb-4">{status}</p> : null}
                    <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_360px]">
                        <div className="flex flex-col gap-4">{personal ? <UsageTable reason={reason} /> : null}</div>
                        <div className="flex flex-col gap-4">
                            <SettingsCard title={paywallCopy.title}>
                                <div className="px-4 py-4">
                                    <BuyPanel />
                                </div>
                            </SettingsCard>
                        </div>
                    </div>
                </>
            ) : (
                <>
                    {held === null ? (
                        <SettingsCard title={copy.pro}>
                            <Fact label={copy.couldNotLoad}>
                                <Button
                                    aria-busy={plan.isFetching}
                                    disabled={plan.isFetching}
                                    onClick={() => plan.refetch()}
                                    size="sm"
                                    variant="outline"
                                >
                                    {plan.isFetching ? copy.loadingPlan : copy.tryAgain}
                                </Button>
                            </Fact>
                        </SettingsCard>
                    ) : null}
                    {held ? (
                        <Skeleton loading={!plan.data}>
                            <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_360px]">
                                <div className="flex flex-col gap-4">
                                    <Term plan={held} />
                                    <UsageTable endsSoon={held.state === "ends"} />
                                </div>
                                <div className="flex flex-col gap-4">
                                    <Aside plan={held} />
                                </div>
                            </div>
                        </Skeleton>
                    ) : null}
                </>
            )}
        </div>
    );
}
