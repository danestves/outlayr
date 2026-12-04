import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { wallNoon } from "@outlayr/money/ledger-zone";
import { OFFERS } from "@outlayr/money/pro-catalog";
import type { Period, SoldTier } from "@outlayr/money/pro-catalog";
import { useOnMount } from "@outlayr/shared/lifecycle";
import { SUPPORT_EMAIL } from "@outlayr/shared/urls";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLoaderData, useMatch, useSearch } from "@tanstack/react-router";
import { Alert } from "panelui-web/alert";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { SkeletonBox } from "skullet/react";

import { BrandPage, Centered, SessionEmail } from "@/components/brand-page";
import { PERSONAL_LOOK, ProfileTile } from "@/components/dashboard/profile/tile";
import { Row, SettingsCard } from "@/components/dashboard/settings/parts";
import { usePortal } from "@/components/dashboard/settings/plan-parts";
import { signOut } from "@/components/dashboard/shell/account-menu";
import { SiteLink } from "@/components/site-link";
import { LoadError, StaleLine, useKeptFailure } from "@/components/ui/load-error";
import { CHECKOUT_CONFIRMED, HELD_STATES } from "@/lib/billing";
import { billingDate } from "@/lib/billing-date";
import { convexClient } from "@/lib/convex";
import { track } from "@/lib/launch-analytics";
import { heldViewOf } from "@/lib/paywall-held";
import { paywallPrices } from "@/lib/paywall-prices";
import { joinedLook, joinedProfileOf, useJoinedProfiles } from "@/lib/profile-sharing";
import { switchToProfile } from "@/lib/profile-switch";

import { CompareTable } from "./compare-table";
import {
    KeepLine,
    Notice,
    OfferCard,
    OfferCta,
    OfferFooter,
    OfferLinks,
    OfferPeriods,
    PurchaseFailed,
    offerOf,
    useOfferCheckout,
} from "./pro-offer";
import type { ProOfferMode } from "./pro-offer";

type BillingPlan = NonNullable<ReturnType<typeof usePlan>["data"]>;

const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

const usePlan = () =>
    useQuery({
        queryFn: () => convexClient().action(api.billing.plan, {}),
        queryKey: ["billing", "plan"],
        retry: false,
    });

const useExpiry = () => {
    const { locale } = useLocale();
    // The web app can deploy before the backend sends expiresDay, so the UTC day covers that window.
    return ({ expiresAtMs, expiresDay }: Pick<BillingPlan, "expiresAtMs" | "expiresDay">) =>
        expiresAtMs === null ? null : billingDate(expiresDay ? wallNoon(expiresDay) : expiresAtMs, locale, "UTC");
};

interface NoticeCopy {
    nothingRestored: ReactNode;
    plansUnavailable: ReactNode;
    restoreFailed: ReactNode;
}

function restoreNotice(outcome: string | undefined, failed: boolean, copy: NoticeCopy) {
    if (failed || outcome === "failed") {
        return copy.restoreFailed;
    }
    return outcome === "nothing" ? copy.nothingRestored : null;
}

function purchaseNotice(
    {
        buyError,
        buyKind,
        restoreMessage,
    }: { buyError: boolean; buyKind: string | undefined; restoreMessage: ReactNode },
    copy: NoticeCopy
) {
    if (restoreMessage) {
        return restoreMessage;
    }
    return buyError || buyKind === "unavailable" ? copy.plansUnavailable : null;
}

function AccountActions() {
    const copy = useIntlayer("paywall");
    return (
        <>
            <SessionEmail />
            <Button onClick={signOut} variant="outline">
                {copy.signOut}
            </Button>
        </>
    );
}

function GuestActions() {
    const copy = useIntlayer("paywall");
    return (
        <Button render={<SiteLink to="/" />} variant="outline">
            {copy.notNow}
        </Button>
    );
}

function formatPrice(price: NonNullable<BillingPlan["price"]>, locale: string) {
    return new Intl.NumberFormat(locale, { currency: price.currency, style: "currency" }).format(price.amount);
}

function PlanPending({
    onRestore,
    restoreMessage,
    restoring,
}: {
    onRestore: () => void;
    restoreMessage: ReactNode;
    restoring: boolean;
}) {
    const copy = useIntlayer("paywall");
    return (
        <OfferCard sub={copy.sub} title={copy.title}>
            {restoreMessage ? <Notice text={restoreMessage} /> : null}
            <output aria-live="polite" className="sr-only">
                {copy.loadingPlans}
            </output>
            <div className="mt-5 flex flex-col">
                {SKELETON_ROWS.map((row) => (
                    <div className="border-app-rule flex h-9 items-center gap-3 border-t px-3" key={row}>
                        <SkeletonBox className="flex-1" height={10} radius="6px" />
                        <SkeletonBox height={10} radius="6px" width={48} />
                        <SkeletonBox height={10} radius="6px" width={64} />
                    </div>
                ))}
            </div>
            <KeepLine />
            <OfferFooter
                cta={
                    <OfferCta
                        disabled
                        mode={{ onTier: () => undefined, tier: "pro" }}
                        onClick={() => undefined}
                        period="annual"
                    />
                }
                onRestore={onRestore}
                restoring={restoring}
            />
        </OfferCard>
    );
}

function PlanUnbilled({
    onRestore,
    restoreMessage,
    restoring,
}: {
    onRestore: () => void;
    restoreMessage: ReactNode;
    restoring: boolean;
}) {
    const copy = useIntlayer("paywall");
    const planCopy = useIntlayer("plan");
    return (
        <OfferCard sub={copy.sub} title={copy.title}>
            <div className="mt-5">
                <Notice text={restoreMessage ?? planCopy.unbilled.footer} />
            </div>
            <Button className="mt-3 h-11 w-full rounded-full" onClick={() => window.location.reload()}>
                {copy.tryAgain}
            </Button>
            <div className="border-app-rule mt-4 border-t pt-4">
                <OfferLinks onRestore={onRestore} restoring={restoring} />
            </div>
        </OfferCard>
    );
}

interface PlanStale {
    at: number;
    error: Error;
    retry: () => void;
    retrying: boolean;
}

function FactCell({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="min-w-0 px-4 py-3">
            <p className="text-app-caption text-muted-foreground">{label}</p>
            <div className="text-app-label mt-0.5 font-medium">{children}</div>
        </div>
    );
}

function FactsStrip({ plan, unconfirmed }: { plan: BillingPlan; unconfirmed: boolean }) {
    const copy = useIntlayer("paywall");
    const planCopy = useIntlayer("plan");
    const { locale } = useLocale();
    const expiry = useExpiry();
    let renewLabel: ReactNode = copy.renews;
    if (plan.state === "trial") {
        renewLabel = planCopy.firstCharge;
    } else if (plan.state === "ends") {
        renewLabel = planCopy.proUntil;
    }
    const price = plan.price && !unconfirmed ? formatPrice(plan.price, locale) : null;
    const renews = unconfirmed ? null : expiry(plan);
    const cells: ReactNode[] = [
        <FactCell key="plan" label={copy.plans.label}>
            <span className="flex flex-wrap items-center gap-1.5">
                <span className="bg-app-tint size-1.5 shrink-0 rounded-full" />
                <span>{copy.proName}</span>
                <span className="text-app-caption text-muted-foreground">
                    {unconfirmed ? copy.notConfirmedBadge : copy.active}
                </span>
            </span>
        </FactCell>,
    ];
    if (price) {
        cells.push(
            <FactCell key="price" label={copy.price}>
                <span className="font-mono tabular-nums">{price}</span>
            </FactCell>
        );
    }
    if (renews) {
        cells.push(
            <FactCell key="renews" label={renewLabel}>
                <span className="font-mono tabular-nums">{renews}</span>
            </FactCell>
        );
    }
    return (
        <div className="border-app-rule rounded-app-lg divide-app-rule mt-5 grid grid-cols-1 divide-y border @[640px]:grid-cols-3 @[640px]:divide-x @[640px]:divide-y-0">
            {cells}
        </div>
    );
}

function LifetimePro({
    plan,
    stale,
    unconfirmedAtStart,
}: {
    plan: BillingPlan;
    stale: PlanStale | null;
    unconfirmedAtStart: boolean;
}) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const refresh = useMutation({
        mutationFn: () => convexClient().action(api.billing.restore, {}),
        onSuccess: (answer) => {
            if (answer === "restored") {
                window.location.assign("/?restore=confirmed");
            }
        },
    });
    const manage = useMutation({
        mutationFn: () => convexClient().action(api.billing.openPortal, {}),
        onSuccess: (url) => {
            if (url) {
                window.location.assign(url);
            }
        },
    });
    const unconfirmed =
        refresh.isError || (refresh.isSuccess && refresh.data !== "restored") || (unconfirmedAtStart && refresh.isIdle);
    const units = { annual: copy.perYear, lifetime: copy.once, monthly: copy.perMo };
    const rows = [
        plan.plan ? ([copy.plans.label, copy.plans[plan.plan]] as const) : null,
        ...(unconfirmed
            ? ([
                  [copy.syncRow, copy.off],
                  [copy.aiRow, copy.off],
              ] as const)
            : []),
        !unconfirmed && plan.price
            ? ([
                  copy.price,
                  <span className="font-mono" key="price">
                      {formatPrice(plan.price, locale)} {plan.plan ? units[plan.plan] : null}
                  </span>,
              ] as const)
            : null,
    ].filter((row) => row !== null);
    return (
        <BrandPage actions={<SessionEmail />}>
            <Centered className="max-w-[780px]">
                {stale ? (
                    <StaleLine at={stale.at} error={stale.error} onRetry={stale.retry} retrying={stale.retrying} />
                ) : null}
                <div className="mt-4">
                    <SettingsCard
                        action={
                            <Badge dot variant={unconfirmed ? "warning" : "success"}>
                                {unconfirmed ? copy.notConfirmedBadge : copy.active}
                            </Badge>
                        }
                        footer={
                            <div className="flex w-full justify-end gap-2">
                                {plan.store === "stripe" ? (
                                    <Button
                                        disabled={manage.isPending}
                                        onClick={() => manage.mutate()}
                                        size="sm"
                                        variant="outline"
                                    >
                                        {copy.managePlan}
                                    </Button>
                                ) : null}
                                <Button disabled={refresh.isPending} onClick={() => refresh.mutate()} size="sm">
                                    {unconfirmed ? copy.checkAgain : copy.openDashboard}
                                </Button>
                            </div>
                        }
                        title={copy.proName}
                    >
                        {rows.map(([label, value]) => (
                            <Frame.Row className="h-app-row text-app-label" key={label.value}>
                                <Frame.Content className="text-muted-foreground">{label}</Frame.Content>
                                <Frame.Actions>{value}</Frame.Actions>
                            </Frame.Row>
                        ))}
                        {unconfirmed ? (
                            <Alert tone="warning" variant="banner">
                                <Alert.Icon>
                                    <HugeiconsIcon icon={Clock01Icon} size={16} strokeWidth={2} />
                                </Alert.Icon>
                                <Alert.Description>{copy.alreadyNotConfirmed}</Alert.Description>
                            </Alert>
                        ) : null}
                    </SettingsCard>
                </div>
                <div className="mt-4">
                    <JoinedProfiles personal />
                </div>
            </Centered>
        </BrandPage>
    );
}

function AlreadyPro({
    plan,
    stale,
    unconfirmedAtStart,
}: {
    plan: BillingPlan;
    stale: PlanStale | null;
    unconfirmedAtStart: boolean;
}) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const prices = paywallPrices(country, locale);
    const joined = useJoinedProfiles();
    const loaded = useMatch({ from: "/_account/_app", select: (match) => match.loaderData, shouldThrow: false });
    const onJoined = joinedProfileOf(joined, loaded?.profileId ?? null) !== null;
    const refresh = useMutation({
        mutationFn: () => convexClient().action(api.billing.restore, {}),
        onSuccess: (answer) => {
            if (answer === "restored") {
                window.location.assign("/?restore=confirmed");
            }
        },
    });
    const manage = usePortal();
    const switchPortal = usePortal({ country });
    if (plan.state === "lifetime") {
        return <LifetimePro plan={plan} stale={stale} unconfirmedAtStart={unconfirmedAtStart} />;
    }
    const unconfirmed =
        refresh.isError || (refresh.isSuccess && refresh.data !== "restored") || (unconfirmedAtStart && refresh.isIdle);
    const view = heldViewOf({ addOn: plan.addOn, period: plan.plan, store: plan.store, tier: plan.tier });
    const heldPrice =
        view.priceCoversColumn && plan.price && !unconfirmed
            ? { amount: plan.price.amount, currency: plan.price.currency }
            : null;
    return (
        <BrandPage actions={<SessionEmail />}>
            <Centered className="max-w-[780px]">
                {stale ? (
                    <StaleLine at={stale.at} error={stale.error} onRetry={stale.retry} retrying={stale.retrying} />
                ) : null}
                <div className="mt-4">
                    <OfferCard sub={copy.heldSub} title={copy.proIsOn}>
                        <FactsStrip plan={plan} unconfirmed={unconfirmed} />
                        <CompareTable
                            heldPrice={heldPrice}
                            mode="held"
                            onSwitch={view.canSwitch ? () => switchPortal.mutate() : undefined}
                            period={view.period}
                            prices={prices}
                            switching={switchPortal.isPending}
                            tier={view.column}
                        />
                        {unconfirmed ? (
                            <div className="mt-4">
                                <Notice text={copy.alreadyNotConfirmed} />
                            </div>
                        ) : null}
                        <div className="border-app-rule mt-4 flex flex-col gap-4 border-t pt-4 @[640px]:flex-row @[640px]:items-end">
                            <div className="flex flex-col gap-1.5 @[640px]:mr-auto">
                                <OfferLinks onRestore={() => refresh.mutate()} restoring={refresh.isPending} />
                            </div>
                            <div className="flex flex-col gap-2 @[640px]:flex-row">
                                {plan.store === "stripe" ? (
                                    <Button
                                        className="rounded-full"
                                        disabled={manage.isPending}
                                        onClick={() => manage.mutate()}
                                        size="lg"
                                    >
                                        {copy.managePlan}
                                    </Button>
                                ) : null}
                                <Button
                                    className="text-app-tint rounded-full"
                                    disabled={refresh.isPending}
                                    onClick={() => refresh.mutate()}
                                    size="lg"
                                    variant="outline"
                                >
                                    {unconfirmed ? copy.checkAgain : copy.openDashboard}
                                </Button>
                            </div>
                        </div>
                    </OfferCard>
                    <div className="mt-4">
                        <JoinedProfiles personal={onJoined} />
                    </div>
                </div>
            </Centered>
        </BrandPage>
    );
}

function JoinedProfiles({ personal = false }: { personal?: boolean }) {
    const shareCopy = useIntlayer("profile-sharing");
    const profileCopy = useIntlayer("profiles");
    const joined = useJoinedProfiles();
    const loaded = useMatch({ from: "/_account/_app", select: (match) => match.loaderData, shouldThrow: false });
    if (joined.length === 0) {
        return null;
    }
    return (
        <SettingsCard title={shareCopy.sharedWithYou}>
            {personal ? (
                <Row label={profileCopy.personal} leading={<ProfileTile look={PERSONAL_LOOK} size="sm" />}>
                    <Button
                        disabled={loaded?.profileId === null}
                        onClick={() => switchToProfile(null).catch(() => undefined)}
                        size="sm"
                        variant="outline"
                    >
                        {shareCopy.open}
                    </Button>
                </Row>
            ) : null}
            {joined.map((profile) => (
                <Row
                    key={profile.profileId}
                    label={profile.look.name}
                    leading={<ProfileTile look={joinedLook(profile)} size="sm" />}
                >
                    <Button
                        disabled={loaded?.profileId === profile.profileId}
                        onClick={() => switchToProfile(profile.profileId).catch(() => undefined)}
                        size="sm"
                        variant="outline"
                    >
                        {shareCopy.open}
                    </Button>
                </Row>
            ))}
        </SettingsCard>
    );
}

function BuyOffer({
    busy,
    endedHeading,
    endedSub,
    failed,
    message,
    mode,
    needsAccount,
    onBuy,
    onPeriod,
    onRestore,
    period,
    restoring,
}: {
    busy: boolean;
    endedHeading: ReactNode;
    endedSub: ReactNode;
    failed: boolean;
    message: ReactNode;
    mode: ProOfferMode;
    needsAccount: boolean;
    onBuy: () => void;
    onPeriod: (period: Period) => void;
    onRestore: () => void;
    period: Period;
    restoring: boolean;
}) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const prices = paywallPrices(country, locale);
    const tier: SoldTier = mode.tier;
    return (
        <OfferCard
            aside={<OfferPeriods onPeriod={onPeriod} period={period} prices={prices} tier={tier} />}
            sub={endedSub ?? copy.sub}
            title={endedHeading ?? copy.title}
        >
            <CompareTable mode="offer" onTier={mode.onTier} period={period} prices={prices} tier={tier} />
            <KeepLine />
            {needsAccount ? (
                <>
                    <p className="text-muted-foreground text-app-label mt-4">{copy.needsAccount}</p>
                    <Button
                        className="mt-3 h-11 w-full rounded-full"
                        render={<a aria-label={copy.signIn.value} href="/login" />}
                    >
                        {copy.signIn}
                    </Button>
                    <div className="border-app-rule mt-4 border-t pt-4">
                        <OfferLinks />
                    </div>
                </>
            ) : (
                <>
                    {failed ? <PurchaseFailed /> : null}
                    {!failed && message ? <Notice text={message} /> : null}
                    <OfferFooter
                        cta={
                            <OfferCta
                                busy={busy}
                                disabled={restoring}
                                failed={failed}
                                mode={mode}
                                onClick={onBuy}
                                period={period}
                            />
                        }
                        emphasizeRestore={failed}
                        onRestore={onRestore}
                        restoring={restoring}
                    />
                </>
            )}
        </OfferCard>
    );
}

function PaywallFrame({
    card,
    needsAccount,
    stale,
}: {
    card: ReactNode;
    needsAccount: boolean;
    stale: PlanStale | null;
}) {
    return (
        <BrandPage actions={needsAccount ? <GuestActions /> : <AccountActions />}>
            <Centered className="max-w-[780px]">
                <div className="flex flex-col gap-4">
                    {stale ? (
                        <StaleLine at={stale.at} error={stale.error} onRetry={stale.retry} retrying={stale.retrying} />
                    ) : null}
                    {card}
                    <JoinedProfiles />
                </div>
            </Centered>
        </BrandPage>
    );
}

export function Paywall() {
    const copy = useIntlayer("paywall");
    const expiry = useExpiry();
    const { checkout, restore: restored } = useSearch({ from: "/_account/_app" });
    const plan = usePlan();
    const [tier, setTier] = useState<SoldTier>("pro");
    const [period, setPeriod] = useState<Period>("annual");
    const mode: ProOfferMode = { onTier: setTier, tier };
    const buy = useOfferCheckout((offer) =>
        track({ event: "purchase_started", properties: { plan: OFFERS[offer].period, tier: OFFERS[offer].tier } })
    );
    const confirming = checkout !== undefined && checkout !== CHECKOUT_CONFIRMED;
    useOnMount(() => {
        if (checkout === undefined) {
            track({ event: "paywall_viewed" });
        }
    });
    const confirm = useQuery({
        enabled: confirming,
        queryFn: async () => {
            const answer = await convexClient().action(api.billing.confirmCheckout, { sessionId: checkout ?? "" });
            if (answer === "unlocked") {
                window.location.replace(`/?checkout=${CHECKOUT_CONFIRMED}`);
            }
            return answer;
        },
        queryKey: ["billing", "confirm", checkout],
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
    });
    const restore = useMutation({
        mutationFn: () => convexClient().action(api.billing.restore, {}),
        onSuccess: (answer) => {
            if (answer === "restored") {
                window.location.assign("/?restore=confirmed");
            }
        },
    });
    const restoring = restore.isPending || restore.data === "restored";
    const onRestore = () => restore.mutate();
    const needsAccount = buy.data?.kind === "signedOut";
    const restoreMessage = restoreNotice(restore.data, restore.isError, copy);
    const ended = plan.data?.state === "ended" ? plan.data : null;
    const { endedSub } = copy;
    let endedHeading: ReactNode;
    let endedNote: ReactNode;
    if (ended) {
        const endedOn = expiry(ended);
        endedHeading = endedOn ? copy.endedOn({ date: endedOn }) : copy.headline;
        endedNote = endedSub;
    }
    const planFailure = useKeptFailure(plan.error, plan.isFetching);
    const stalePlan: PlanStale | null =
        plan.data && planFailure.error
            ? {
                  at: plan.dataUpdatedAt,
                  error: planFailure.error,
                  retry: () => plan.refetch(),
                  retrying: plan.isFetching,
              }
            : null;
    const frame = (card: ReactNode) => <PaywallFrame card={card} needsAccount={needsAccount} stale={stalePlan} />;
    const failureCard = (failure: Error, retrying: boolean) =>
        frame(
            <OfferCard sub={copy.sub} title={copy.title}>
                {restoreMessage ? <Notice text={restoreMessage} /> : null}
                <div className="mt-5">
                    <LoadError
                        error={failure}
                        kind="panel"
                        onRetry={() => plan.refetch()}
                        retrying={retrying}
                        title={copy.plansUnavailable}
                    />
                </div>
                <div className="border-app-rule mt-4 border-t pt-4">
                    <OfferLinks onRestore={onRestore} restoring={restoring} />
                </div>
            </OfferCard>
        );

    if (checkout === CHECKOUT_CONFIRMED) {
        return frame(
            <OfferCard sub={copy.sub} title={copy.title}>
                <div className="mt-5">
                    <Notice text={restoreMessage ?? copy.didNotUnlock} />
                </div>
                <Button className="mt-3 h-11 w-full rounded-full" disabled={restoring} onClick={onRestore}>
                    {restoring ? copy.restoring : copy.restore}
                </Button>
                <Button
                    className="mt-2 h-10"
                    render={<a aria-label={copy.writeToSupport.value} href={`mailto:${SUPPORT_EMAIL}`} />}
                    variant="outline"
                >
                    {copy.writeToSupport}
                </Button>
                <div className="border-app-rule mt-4 border-t pt-4">
                    <OfferLinks />
                </div>
            </OfferCard>
        );
    }
    if (confirming && (confirm.isError || confirm.data === "unconfirmed")) {
        return frame(
            <OfferCard sub={copy.sub} title={copy.title}>
                <div className="mt-5">
                    <Notice icon={restoreMessage ? "warning" : "time"} text={restoreMessage ?? copy.notConfirmed} />
                </div>
                <Button
                    className="mt-3 h-11 w-full rounded-full"
                    disabled={confirm.isFetching || restoring}
                    onClick={() => confirm.refetch()}
                >
                    {copy.tryAgain}
                </Button>
                <div className="border-app-rule mt-4 border-t pt-4">
                    <OfferLinks onRestore={onRestore} restoring={restoring} />
                </div>
            </OfferCard>
        );
    }
    if (planFailure.error && plan.data === undefined) {
        return failureCard(planFailure.error, planFailure.retrying);
    }
    if (plan.isPending) {
        return frame(<PlanPending onRestore={onRestore} restoreMessage={restoreMessage} restoring={restoring} />);
    }
    if (!plan.data) {
        return failureCard(new Error(copy.plansUnavailable.value), false);
    }
    if (plan.data.state === "unbilled") {
        return frame(<PlanUnbilled onRestore={onRestore} restoreMessage={restoreMessage} restoring={restoring} />);
    }
    if (HELD_STATES.has(plan.data.state) && !confirming) {
        return <AlreadyPro plan={plan.data} stale={stalePlan} unconfirmedAtStart={restored !== undefined} />;
    }
    if (restored !== undefined) {
        return frame(
            <OfferCard sub={copy.sub} title={copy.title}>
                <div className="mt-5">
                    <Notice
                        icon={restoreMessage ? "warning" : "time"}
                        text={restoreMessage ?? copy.restoreNotConfirmed}
                    />
                </div>
                <Button
                    className="mt-3 h-11 w-full rounded-full"
                    disabled={restoring}
                    onClick={() => window.location.reload()}
                >
                    {copy.tryAgain}
                </Button>
                <div className="border-app-rule mt-4 border-t pt-4">
                    <OfferLinks onRestore={onRestore} restoring={restoring} />
                </div>
            </OfferCard>
        );
    }
    const unlocking = confirming && (confirm.isPending || confirm.data === "unlocked");
    const message = purchaseNotice({ buyError: buy.isError, buyKind: buy.data?.kind, restoreMessage }, copy);
    const failed = confirm.data === "unpaid";
    const buyNow = () => {
        const offer = offerOf(mode, period);
        if (offer) {
            buy.mutate(offer);
        }
    };
    return frame(
        <BuyOffer
            busy={unlocking || buy.isPending || buy.data?.kind === "redirect"}
            endedHeading={endedHeading}
            endedSub={endedNote}
            failed={failed}
            message={message}
            mode={mode}
            needsAccount={needsAccount}
            onBuy={buyNow}
            onPeriod={setPeriod}
            onRestore={onRestore}
            period={period}
            restoring={restoring}
        />
    );
}
