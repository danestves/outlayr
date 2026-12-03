import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { OFFERS } from "@outlayr/money/pro-catalog";
import type { Period, SoldTier } from "@outlayr/money/pro-catalog";
import { useOnMount } from "@outlayr/shared/lifecycle";
import { SUPPORT_EMAIL } from "@outlayr/shared/urls";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMatch, useSearch } from "@tanstack/react-router";
import { Alert } from "panelui-web/alert";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { BrandPage, SessionEmail } from "@/components/brand-page";
import { PERSONAL_LOOK, ProfileTile } from "@/components/dashboard/profile/tile";
import { Row, SettingsCard } from "@/components/dashboard/settings/parts";
import { signOut } from "@/components/dashboard/shell/account-menu";
import { SiteLink } from "@/components/site-link";
import { LoadError, StaleLine, useKeptFailure } from "@/components/ui/load-error";
import { CHECKOUT_CONFIRMED, HELD_STATES } from "@/lib/billing";
import { convexClient } from "@/lib/convex";
import { track } from "@/lib/launch-analytics";
import { joinedLook, joinedProfileOf, useJoinedProfiles } from "@/lib/profile-sharing";
import { switchToProfile } from "@/lib/profile-switch";

import { Notice, OfferCta, offerOf, ProCard, ProOfferCard, useOfferCheckout } from "./pro-offer";
import type { ProOfferMode } from "./pro-offer";

type BillingPlan = NonNullable<ReturnType<typeof usePlan>["data"]>;

const usePlan = () =>
    useQuery({
        queryFn: () => convexClient().action(api.billing.plan, {}),
        queryKey: ["billing", "plan"],
        retry: false,
    });

const useDate = () => {
    const { locale } = useLocale();
    return (ms: number) => new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
};

interface NoticeCopy {
    nothingRestored: ReactNode;
    plansUnavailable: ReactNode;
    purchaseFailed: ReactNode;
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
        confirmKind,
        restoreMessage,
    }: {
        buyError: boolean;
        buyKind: string | undefined;
        confirmKind: string | undefined;
        restoreMessage: ReactNode;
    },
    copy: NoticeCopy
) {
    if (confirmKind === "unpaid") {
        return copy.purchaseFailed;
    }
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

function Links({ onRestore, restoring = false }: { onRestore?: () => void; restoring?: boolean }) {
    const copy = useIntlayer("paywall");
    return (
        <div className="text-muted-foreground mt-3.5 flex flex-wrap justify-center gap-5 pb-5 text-[12.5px]">
            {onRestore ? (
                <button
                    className={`hover:text-foreground disabled:cursor-default ${restoring ? "text-foreground" : ""}`}
                    disabled={restoring}
                    onClick={onRestore}
                    type="button"
                >
                    {restoring ? copy.restoring : copy.restore}
                </button>
            ) : null}
            <SiteLink className="hover:text-foreground" to="/terms">
                {copy.terms}
            </SiteLink>
            <SiteLink className="hover:text-foreground" to="/privacy">
                {copy.privacy}
            </SiteLink>
        </div>
    );
}

/** The framed Pro band the states that are not an offer share. */
function ProStateCard({ children }: { children: ReactNode }) {
    const copy = useIntlayer("paywall");
    return (
        <ProCard eyebrow={copy.eyebrowPro} heading={copy.headline} sticker="sync" sub={copy.subhead}>
            <div className="mt-5 flex flex-col gap-3 px-7">{children}</div>
        </ProCard>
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
        <ProStateCard>
            {restoreMessage ? <Notice text={restoreMessage} /> : null}
            <output className="text-muted-foreground text-app-label block">{copy.loadingPlans}</output>
            <Links onRestore={onRestore} restoring={restoring} />
        </ProStateCard>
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
        <ProStateCard>
            <Notice text={restoreMessage ?? planCopy.unbilled.footer} />
            <Button className="h-12 w-full rounded-full" onClick={() => window.location.reload()}>
                {copy.tryAgain}
            </Button>
            <Links onRestore={onRestore} restoring={restoring} />
        </ProStateCard>
    );
}

interface PlanStale {
    at: number;
    error: Error;
    retry: () => void;
    retrying: boolean;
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
    const format = useDate();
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
        !unconfirmed && plan.expiresAtMs !== null && plan.state === "renews"
            ? ([
                  copy.renews,
                  <span className="font-mono" key="renews">
                      {format(plan.expiresAtMs)}
                  </span>,
              ] as const)
            : null,
    ].filter((row) => row !== null);
    return (
        <BrandPage actions={<SessionEmail />}>
            <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-10 max-sm:px-4">
                {stale ? (
                    <div className="w-full max-w-140">
                        <StaleLine at={stale.at} error={stale.error} onRetry={stale.retry} retrying={stale.retrying} />
                    </div>
                ) : null}
                <div className="w-full max-w-140">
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
                    <div className="mt-4">
                        <JoinedProfiles personal={onJoined} />
                    </div>
                </div>
            </main>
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
    return (
        <ProOfferCard
            className="app-rise-in"
            heading={endedHeading}
            mode={mode}
            onPeriod={onPeriod}
            onRestore={onRestore}
            period={period}
            restoring={restoring}
            sub={endedSub}
        >
            {needsAccount ? (
                <>
                    <p className="text-muted-foreground text-app-label text-center">{copy.needsAccount}</p>
                    <Button
                        className="h-12 w-full rounded-full"
                        render={<a aria-label={copy.signIn.value} href="/login" />}
                    >
                        {copy.signIn}
                    </Button>
                </>
            ) : (
                <>
                    {message ? <Notice text={message} /> : null}
                    <OfferCta busy={busy} disabled={restoring} mode={mode} onClick={onBuy} period={period} />
                    {message ? null : (
                        <p className="text-app-caption text-muted-foreground text-center">{copy.checkoutBy}</p>
                    )}
                </>
            )}
        </ProOfferCard>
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
            <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-4 px-4 py-10 max-sm:py-6">
                {stale ? (
                    <StaleLine at={stale.at} error={stale.error} onRetry={stale.retry} retrying={stale.retrying} />
                ) : null}
                {card}
                <JoinedProfiles />
            </main>
        </BrandPage>
    );
}

export function Paywall() {
    const copy = useIntlayer("paywall");
    const format = useDate();
    const { checkout, restore: restored } = useSearch({ from: "/_account/_app" });
    const plan = usePlan();
    const [tier, setTier] = useState<SoldTier>("pro");
    const [period, setPeriod] = useState<Period>("annual");
    const mode: ProOfferMode = { kind: "buy", onTier: setTier, tier };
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
        endedHeading = ended.expiresAtMs ? copy.endedOn({ date: format(ended.expiresAtMs) }) : copy.headline;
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
            <ProStateCard>
                {restoreMessage ? <Notice text={restoreMessage} /> : null}
                <LoadError
                    error={failure}
                    kind="panel"
                    onRetry={() => plan.refetch()}
                    retrying={retrying}
                    title={copy.plansUnavailable}
                />
                <Links onRestore={onRestore} restoring={restoring} />
            </ProStateCard>
        );

    if (checkout === CHECKOUT_CONFIRMED) {
        return frame(
            <ProStateCard>
                <Notice text={restoreMessage ?? copy.didNotUnlock} />
                <Button className="h-12 w-full rounded-full" disabled={restoring} onClick={onRestore}>
                    {restoring ? copy.restoring : copy.restore}
                </Button>
                <Button
                    className="h-10"
                    render={<a aria-label={copy.writeToSupport.value} href={`mailto:${SUPPORT_EMAIL}`} />}
                    variant="outline"
                >
                    {copy.writeToSupport}
                </Button>
                <Links />
            </ProStateCard>
        );
    }
    if (confirming && (confirm.isError || confirm.data === "unconfirmed")) {
        return frame(
            <ProStateCard>
                <Notice icon={restoreMessage ? "warning" : "time"} text={restoreMessage ?? copy.notConfirmed} />
                <Button
                    className="h-12 w-full rounded-full"
                    disabled={confirm.isFetching || restoring}
                    onClick={() => confirm.refetch()}
                >
                    {copy.tryAgain}
                </Button>
                <Links onRestore={onRestore} restoring={restoring} />
            </ProStateCard>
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
            <ProStateCard>
                <Notice icon={restoreMessage ? "warning" : "time"} text={restoreMessage ?? copy.restoreNotConfirmed} />
                <Button
                    className="h-12 w-full rounded-full"
                    disabled={restoring}
                    onClick={() => window.location.reload()}
                >
                    {copy.tryAgain}
                </Button>
                <Links onRestore={onRestore} restoring={restoring} />
            </ProStateCard>
        );
    }
    const unlocking = confirming && (confirm.isPending || confirm.data === "unlocked");
    const message = purchaseNotice(
        { buyError: buy.isError, buyKind: buy.data?.kind, confirmKind: confirm.data, restoreMessage },
        copy
    );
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
