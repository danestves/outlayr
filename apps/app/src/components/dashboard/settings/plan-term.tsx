import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { useState } from "react";
import { useIntlayer } from "react-intlayer";

import { ConfirmCancel } from "./confirm-cancel";
import { SettingsCard } from "./parts";
import { Fact, Figure, Footer, daysUntil, isManagedStore, useFormat, usePortal } from "./plan-parts";
import type { Held } from "./plan-parts";

function ActiveMark() {
    const copy = useIntlayer("plan");
    return (
        <span className="text-app-caption text-muted-foreground inline-flex items-center gap-1.5">
            <span className="bg-app-tint size-1.5 rounded-full" />
            {copy.active}
        </span>
    );
}

export function Term({ plan }: { plan: Held }) {
    const copy = useIntlayer("plan");
    const { date, day, money } = useFormat();
    const portal = usePortal();
    const [confirming, setConfirming] = useState(false);
    const expires = plan.expiresAtMs === null ? null : date(plan.expiresAtMs);
    const stripe = plan.store === "stripe";
    const trial = plan.state === "trial";
    const store = isManagedStore(plan.store) ? plan.store : null;
    const [lastPayment] = plan.payments;
    const shownPrice = plan.price ? money(plan.price.amount, plan.price.currency) : null;
    const period = plan.plan === "monthly" ? copy.perMonth : copy.perYear;
    const title = copy.pro;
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
    const footerText = (() => {
        if (store) {
            return copy.store[store].footer;
        }
        if (trial) {
            return copy.trialFooter;
        }
        return shownPrice && expires ? copy.renewsFor({ date: expires, price: shownPrice }) : null;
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
                    <div className="flex items-center gap-3">
                        {trial ? (
                            <Badge dot variant="warning">
                                {copy.badge.trial({ date: expires ?? "" })}
                            </Badge>
                        ) : (
                            <ActiveMark />
                        )}
                        {stripe ? (
                            <Button
                                aria-busy={portal.isPending}
                                disabled={portal.isPending}
                                onClick={() => portal.mutate()}
                                size="sm"
                                variant="outline"
                            >
                                {copy.manageBilling}
                                <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} strokeWidth={2} />
                            </Button>
                        ) : null}
                    </div>
                }
                footer={
                    footerText ? (
                        <Footer
                            action={
                                stripe && plan.expiresAtMs !== null ? (
                                    <Button
                                        className="text-foreground h-auto p-0 font-medium underline-offset-4 hover:underline"
                                        onClick={() => setConfirming(true)}
                                        variant="link"
                                    >
                                        {trial ? copy.cancelTrial : copy.cancelSubscription}
                                    </Button>
                                ) : null
                            }
                        >
                            {footerText}
                        </Footer>
                    ) : null
                }
                footerClassName="bg-app-bg"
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
                ) : (
                    priceRow
                )}
                {trial ? null : (
                    <Fact label={copy.nextCharge}>
                        <Figure>{expires}</Figure>
                    </Fact>
                )}
                <Fact label={copy.billedBy}>{store ? copy.store[store].name : copy.store.stripe}</Fact>
            </SettingsCard>
            <ConfirmCancel expiresAtMs={plan.expiresAtMs} onClose={() => setConfirming(false)} open={confirming} />
        </>
    );
}
