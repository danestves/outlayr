import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import CalendarCheckIn01Icon from "@hugeicons/core-free-icons/CalendarCheckIn01Icon";
import FlashIcon from "@hugeicons/core-free-icons/FlashIcon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import LinkSquare02Icon from "@hugeicons/core-free-icons/LinkSquare02Icon";
import MoneyExchange01Icon from "@hugeicons/core-free-icons/MoneyExchange01Icon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { FREE_CAPTURES } from "@outlayr/money/capture-allowance";
import { sellsBanking } from "@outlayr/money/pro-catalog";
import type { Period } from "@outlayr/money/pro-catalog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useSearch } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Frame } from "panelui-web/frame";
import { Table } from "panelui-web/table";
import { useToast } from "panelui-web/toast";
import { Tooltip } from "panelui-web/tooltip";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { Notice, OfferCta, offerOf, ProOfferCard, useOfferCheckout } from "@/components/dashboard/paywall/pro-offer";
import type { ProOfferMode } from "@/components/dashboard/paywall/pro-offer";
import { DialogContent } from "@/components/ui/dialog-content";
import { IconButton } from "@/components/ui/icon-button";
import { limitsQuery, notionQuery, planQuery } from "@/lib/account-state";
import { HELD_STATES } from "@/lib/billing";
import { convexClient } from "@/lib/convex";
import { useLedgerBooks } from "@/lib/ledger-db";

import { SettingsCard } from "./parts";
import { planUsage } from "./plan-usage";

const FREE = {
    accounts: 4,
    budgets: 2,
    captures: FREE_CAPTURES,
    currencies: 2,
    installmentApps: 2,
    payoffPlans: 2,
} as const;
const FREE_AUTO_LOG = 30;
const DAY_MS = 86_400_000;
const STORE_URL = {
    app_store: "https://apps.apple.com/account/subscriptions",
    play_store: "https://play.google.com/store/account/subscriptions",
} as const;

export const usePlan = () => useQuery(planQuery);

type Held = NonNullable<ReturnType<typeof usePlan>["data"]>;

const SAMPLE_PLAN: Held = {
    addOn: null,
    expiresAtMs: 0,
    payments: [{ amount: 0, atMs: 0, currency: "USD" }],
    plan: "annual",
    price: { amount: 0, currency: "USD" },
    state: "renews",
    store: "stripe",
    tier: "pro_banking",
};

const isManagedStore = (store: string | null): store is keyof typeof STORE_URL =>
    store === "app_store" || store === "play_store";

function Figure({ children }: { children: ReactNode }) {
    return <span className="text-app-label font-mono tabular-nums">{children}</span>;
}

function useFormat() {
    const { locale } = useLocale();
    return {
        date: (ms: number) =>
            new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }),
        day: (ms: number) => new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short" }),
        money: (amount: number, currency: string) =>
            new Intl.NumberFormat(locale, { currency, style: "currency" }).format(amount),
    };
}

function usePortal(upgrade?: { country: string | null }) {
    const toast = useToast();
    const { failed } = useIntlayer("plan");
    return useMutation({
        mutationFn: () =>
            convexClient().action(api.billing.openPortal, upgrade ? { country: upgrade.country, flow: "upgrade" } : {}),
        onError: () => toast.add({ title: failed.value, type: "destructive" }),
        onSuccess: (url) => {
            if (url) {
                window.location.assign(url);
            } else {
                toast.add({ title: failed.value, type: "destructive" });
            }
        },
    });
}

function ConfirmCancelBody({ expiresAtMs, onClose }: { expiresAtMs: number; onClose: () => void }) {
    const { confirm, keepPro, opening } = useIntlayer("plan");
    const { date } = useFormat();
    const portal = usePortal();
    return (
        <>
            <Dialog.Header className="gap-3 pr-5 pb-6">
                <Dialog.Title>{confirm.title}</Dialog.Title>
                <Dialog.Description>{confirm.body({ date: date(expiresAtMs) })}</Dialog.Description>
            </Dialog.Header>
            <Dialog.Body className="px-0 pb-1.5">
                <Table density="compact" framed>
                    <Table.Body>
                        {[
                            [confirm.sync, confirm.off],
                            [confirm.autoLog, <Figure key="autoLog">{FREE_AUTO_LOG}</Figure>],
                            [confirm.budgets, <Figure key="budgets">{FREE.budgets}</Figure>],
                        ].map(([label, value], index) => (
                            <Table.Row className="h-10" key={index}>
                                <Table.Cell className="text-app-muted">{label}</Table.Cell>
                                <Table.Cell align="end">{value}</Table.Cell>
                            </Table.Row>
                        ))}
                    </Table.Body>
                </Table>
            </Dialog.Body>
            <Dialog.Footer>
                <Button onClick={onClose} variant="outline">
                    {keepPro}
                </Button>
                <Button
                    aria-busy={portal.isPending}
                    disabled={portal.isPending}
                    onClick={() => portal.mutate()}
                    variant="destructive"
                >
                    {portal.isPending ? opening : confirm.toStripe}
                    {portal.isPending ? null : <HugeiconsIcon icon={LinkSquare02Icon} size={16} />}
                </Button>
            </Dialog.Footer>
        </>
    );
}

function ConfirmCancel({
    expiresAtMs,
    onClose,
    open,
}: {
    expiresAtMs: number | null;
    onClose: () => void;
    open: boolean;
}) {
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open && expiresAtMs !== null}>
            <DialogContent>
                {expiresAtMs === null ? null : <ConfirmCancelBody expiresAtMs={expiresAtMs} onClose={onClose} />}
            </DialogContent>
        </Dialog>
    );
}

function Fact({ children, label }: { children?: ReactNode; label: ReactNode }) {
    return (
        <Frame.Row className="min-h-app-row text-app-label gap-3 px-4 py-3">
            <Frame.Content className="text-app-muted">{label}</Frame.Content>
            {children ? <Frame.Actions className="gap-2.5">{children}</Frame.Actions> : null}
        </Frame.Row>
    );
}

function Footer({ action, children }: { action?: ReactNode; children: ReactNode }) {
    return (
        <div className="flex w-full items-center gap-3 max-sm:flex-wrap">
            <span className="text-app-muted text-app-label mr-auto">{children}</span>
            {action}
        </div>
    );
}

function daysUntil(ms: number) {
    return Math.max(0, Math.ceil((ms - Date.now()) / DAY_MS));
}

function Term({ plan }: { plan: Held }) {
    const copy = useIntlayer("plan");
    const { date, day, money } = useFormat();
    const portal = usePortal();
    const [confirming, setConfirming] = useState(false);
    const expires = plan.expiresAtMs === null ? null : date(plan.expiresAtMs);
    const stripe = plan.store === "stripe";
    const [lastPayment] = plan.payments;
    const shownPrice = plan.price ? money(plan.price.amount, plan.price.currency) : null;
    const period = plan.plan === "monthly" ? copy.perMonth : copy.perYear;
    const title = plan.tier === "pro_banking" ? copy.proBanking : copy.pro;
    const nameRow = plan.plan ? <Fact label={copy.plan}>{copy.names[plan.plan]}</Fact> : null;
    const priceRow = shownPrice ? (
        <Fact label={copy.price}>
            <Figure>
                {shownPrice} {period}
            </Figure>
        </Fact>
    ) : null;
    const noCharge = <Fact label={copy.nextCharge}>{copy.none}</Fact>;

    if (plan.state === "granted") {
        return (
            <SettingsCard
                action={
                    <Badge dot variant="success">
                        {copy.granted.badge}
                    </Badge>
                }
                title={title}
            >
                <Fact label={copy.plan}>{copy.granted.plan}</Fact>
                <Fact label={copy.granted.givenBy}>{copy.granted.admin}</Fact>
                <Fact label={copy.granted.lasts}>{copy.granted.whileListed}</Fact>
            </SettingsCard>
        );
    }
    if (plan.state === "unbilled") {
        return (
            <SettingsCard
                action={<Badge variant="outline">{copy.unbilled.badge}</Badge>}
                footer={<Footer>{copy.unbilled.footer}</Footer>}
                title={title}
            >
                <Fact label={copy.plan}>{copy.none}</Fact>
                <Fact label={copy.unbilled.billing}>{copy.unbilled.off}</Fact>
            </SettingsCard>
        );
    }
    if (plan.state === "lifetime") {
        return (
            <SettingsCard
                action={
                    <Badge dot variant="success">
                        {copy.badge.lifetime}
                    </Badge>
                }
                title={title}
            >
                {nameRow}
                {lastPayment && plan.addOn === null ? (
                    <>
                        <Fact label={copy.paid}>
                            <Figure>
                                {money(lastPayment.amount, lastPayment.currency)} {copy.once}
                            </Figure>
                        </Fact>
                        <Fact label={copy.bought}>
                            <Figure>{date(lastPayment.atMs)}</Figure>
                        </Fact>
                    </>
                ) : null}
                {noCharge}
            </SettingsCard>
        );
    }
    if (plan.state === "ends") {
        return (
            <SettingsCard
                action={
                    <Badge dot variant="warning">
                        {copy.badge.ends({ date: expires ?? "" })}
                    </Badge>
                }
                footer={
                    <Footer
                        action={
                            stripe ? (
                                <Button
                                    aria-busy={portal.isPending}
                                    disabled={portal.isPending}
                                    onClick={() => portal.mutate()}
                                    size="sm"
                                >
                                    {portal.isPending ? copy.opening : copy.keepPro}
                                </Button>
                            ) : null
                        }
                    >
                        {copy.endsFooter}
                    </Footer>
                }
                title={title}
            >
                {nameRow}
                {priceRow}
                <Fact label={copy.proUntil}>
                    <Figure>{expires}</Figure>
                </Fact>
                {noCharge}
            </SettingsCard>
        );
    }
    const trial = plan.state === "trial";
    const store = isManagedStore(plan.store) ? plan.store : null;
    const footerText = (() => {
        if (store) {
            return copy.store[store].footer;
        }
        if (trial) {
            return copy.trialFooter;
        }
        return shownPrice && expires ? copy.renewsFooter({ date: expires, price: shownPrice }) : null;
    })();
    const left = plan.expiresAtMs === null ? 0 : daysUntil(plan.expiresAtMs);
    const trialEnds = (() => {
        if (left === 0) {
            return copy.trialEnds.today;
        }
        return left === 1 ? copy.trialEnds.one : copy.trialEnds.other({ count: left });
    })();
    return (
        <>
            <SettingsCard
                action={
                    <Badge dot variant={trial ? "warning" : "success"}>
                        {trial ? copy.badge.trial({ date: expires ?? "" }) : copy.badge.renews({ date: expires ?? "" })}
                    </Badge>
                }
                footer={
                    footerText ? (
                        <Footer
                            action={
                                stripe && plan.expiresAtMs !== null ? (
                                    <Button onClick={() => setConfirming(true)} size="sm" variant="outline">
                                        {trial ? copy.cancelTrial : copy.cancelSubscription}
                                    </Button>
                                ) : null
                            }
                        >
                            {footerText}
                        </Footer>
                    ) : null
                }
                title={title}
            >
                {trial && plan.expiresAtMs !== null ? (
                    <div className="text-app-label px-4 py-3">
                        <p className="font-medium">{trialEnds}</p>
                        <p className="text-app-muted">{copy.trialBody({ date: day(plan.expiresAtMs) })}</p>
                    </div>
                ) : null}
                {nameRow}
                {trial ? (
                    <Fact label={copy.firstCharge}>
                        <Figure>{expires}</Figure>
                    </Fact>
                ) : null}
                {priceRow}
                {trial ? null : (
                    <Fact label={copy.nextCharge}>
                        <Figure>{expires}</Figure>
                    </Fact>
                )}
                {store ? <Fact label={copy.billedBy}>{copy.store[store].name}</Fact> : null}
                {stripe && !trial ? (
                    <Fact label={copy.billedBy}>
                        {copy.store.stripe}
                        <Button
                            className="text-app-tint h-auto p-0 font-medium"
                            disabled={portal.isPending}
                            onClick={() => portal.mutate()}
                            variant="link"
                        >
                            {copy.manageBilling}
                        </Button>
                    </Fact>
                ) : null}
            </SettingsCard>
            <ConfirmCancel expiresAtMs={plan.expiresAtMs} onClose={() => setConfirming(false)} open={confirming} />
        </>
    );
}

function Usage({ endsSoon }: { endsSoon: boolean }) {
    const { use } = useIntlayer("plan");
    const counts = planUsage(useLedgerBooks());
    const { data: limits } = useQuery(limitsQuery);
    const { data: notion } = useQuery(notionQuery);
    const captures =
        limits && !limits.pro ? Math.max(0, Math.round(limits.captures.capacity - limits.captures.value)) : null;
    const counted = [
        { free: FREE.captures, label: use.captures, using: captures },
        { free: FREE.accounts, label: use.accounts, using: counts.accounts },
        { free: FREE.budgets, label: use.budgets, using: counts.budgets },
        { free: FREE.installmentApps, label: use.installmentApps, using: counts.installmentApps },
        { free: FREE.payoffPlans, label: use.payoffPlans, using: counts.payoffPlans },
        { free: FREE.currencies, label: use.currencies, using: counts.currencies },
    ];
    const switches = [
        { label: use.sync, on: limits?.pro },
        { label: use.ai, on: limits?.pro },
        { label: use.notion, on: notion },
    ];
    return (
        <SettingsCard title={endsSoon ? use.onFree : use.title}>
            <Table framed>
                <Table.Header>
                    <Table.Row>
                        <Table.Head aria-hidden="true" />
                        <Table.Head align="end" className="w-30 max-sm:w-20">
                            {use.using}
                        </Table.Head>
                        <Table.Head align="end" className="w-30 max-sm:w-20">
                            {use.limit}
                        </Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                    <Table.Row>
                        <Table.Cell>{use.autoLog}</Table.Cell>
                        <Table.Cell align="end">
                            <Tooltip>
                                <Tooltip.Trigger
                                    aria-label={use.autoLogOnPhone.value}
                                    className="text-app-muted hover:text-app-ink rounded-app-xs inline-flex size-5 items-center justify-center align-middle"
                                >
                                    <HugeiconsIcon icon={InformationCircleIcon} size={14} />
                                </Tooltip.Trigger>
                                <Tooltip.Content className="max-w-60" variant="outline">
                                    {use.autoLogOnPhone}
                                </Tooltip.Content>
                            </Tooltip>
                        </Table.Cell>
                        <Table.Cell align="end">
                            <span className="text-app-muted text-app-label font-mono tabular-nums">
                                {FREE_AUTO_LOG}
                            </span>
                        </Table.Cell>
                    </Table.Row>
                    {counted.map(({ free, label, using }) => (
                        <Table.Row key={label.value}>
                            <Table.Cell>{label}</Table.Cell>
                            <Table.Cell align="end" className="font-mono tabular-nums">
                                {using ?? ""}
                            </Table.Cell>
                            <Table.Cell align="end">
                                {endsSoon && using !== null && using > free ? (
                                    <Badge className="mr-2" variant="warning">
                                        {use.over}
                                    </Badge>
                                ) : null}
                                <span className="text-app-muted text-app-label font-mono tabular-nums">{free}</span>
                            </Table.Cell>
                        </Table.Row>
                    ))}
                    {switches.map(({ label, on }) => (
                        <Table.Row key={label.value}>
                            <Table.Cell>{label}</Table.Cell>
                            <Table.Cell align="end">{on !== undefined && (on ? use.on : use.off)}</Table.Cell>
                            <Table.Cell align="end" className="text-app-muted">
                                {use.off}
                            </Table.Cell>
                        </Table.Row>
                    ))}
                </Table.Body>
            </Table>
        </SettingsCard>
    );
}

function AlsoGives() {
    const { also } = useIntlayer("plan");
    return (
        <SettingsCard title={also.title}>
            {[
                { hint: also.logsHint, icon: FlashIcon, label: also.logs },
                { hint: also.currenciesHint, icon: MoneyExchange01Icon, label: also.currencies },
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
    const [open, setOpen] = useState(false);
    const [period, setPeriod] = useState<Period>("annual");
    const lifetime = plan.state === "lifetime";
    const heldAddOn = plan.addOn !== null && HELD_STATES.has(plan.addOn.state) ? plan.addOn : null;
    const buy = useOfferCheckout();
    const portal = usePortal({ country });
    if (heldAddOn !== null) {
        return <BankSyncAddOn addOn={heldAddOn} />;
    }
    if (plan.tier !== "pro" || plan.state === "granted" || plan.state === "unbilled" || !sellsBanking(country)) {
        return null;
    }
    if (!lifetime && isManagedStore(plan.store)) {
        return <BankSyncStore store={plan.store} />;
    }
    const mode: ProOfferMode = lifetime ? { kind: "addon" } : { kind: "upgrade" };
    const title = copy.bankSync.add;
    const unavailable = buy.isError || buy.data?.kind === "unavailable";
    const onClick = () => {
        if (mode.kind === "upgrade") {
            portal.mutate();
            return;
        }
        const offer = offerOf(mode, period);
        if (offer === null) {
            return;
        }
        buy.mutate(offer, {
            onSuccess: (answer) => {
                if (answer.kind === "signedOut") {
                    window.location.assign("/login");
                }
            },
        });
    };
    return (
        <>
            <SettingsCard
                footer={
                    <Button className="ml-auto" onClick={() => setOpen(true)}>
                        {title}
                    </Button>
                }
                title={copy.bankSync.title}
            >
                <p className="text-app-muted text-app-label px-4 py-3">{copy.bankSync.addBody}</p>
            </SettingsCard>
            <Dialog onOpenChange={(next) => next || setOpen(false)} open={open}>
                <DialogContent
                    className="max-w-[560px] border-0 bg-transparent p-0 shadow-none ring-0 max-sm:max-w-[calc(100dvw-1rem)]"
                    showClose={false}
                    variant="plain"
                >
                    <Dialog.Title className="sr-only">{copy.bankSync.title}</Dialog.Title>
                    <ProOfferCard
                        className="max-h-full overflow-y-auto"
                        mode={mode}
                        onClose={() => setOpen(false)}
                        onPeriod={setPeriod}
                        period={period}
                    >
                        {unavailable ? <Notice text={paywallCopy.plansUnavailable} /> : null}
                        <OfferCta
                            busy={lifetime ? buy.isPending : portal.isPending}
                            busyLabel={copy.opening}
                            disabled={lifetime && (buy.isPending || buy.data?.kind === "redirect")}
                            mode={mode}
                            onClick={onClick}
                            period={period}
                        />
                    </ProOfferCard>
                </DialogContent>
            </Dialog>
        </>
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
    const profiles = useIntlayer("profiles");
    const { title: settings } = useIntlayer("dashboard-settings");
    const { reason } = useSearch({ from: "/_account/_app/settings/plan" });
    const plan = useQuery({ ...planQuery, refetchOnMount: "always" });
    const held = plan.data ?? (plan.isPending ? SAMPLE_PLAN : null);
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
            {reason === "profiles" ? (
                <p className="bg-app-fill text-app-body rounded-app-md mb-4 px-3 py-2">{profiles.proReason}</p>
            ) : null}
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
                    <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_400px]">
                        <div className="flex flex-col gap-4">
                            <Term plan={held} />
                            <Usage endsSoon={held.state === "ends"} />
                        </div>
                        <div className="flex flex-col gap-4">
                            <Aside plan={held} />
                        </div>
                    </div>
                </Skeleton>
            ) : null}
        </div>
    );
}
