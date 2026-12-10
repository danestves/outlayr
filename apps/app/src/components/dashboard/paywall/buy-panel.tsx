import { api } from "@outlayr/backend/convex/_generated/api";
import { OFFERS } from "@outlayr/money/pro-catalog";
import type { Period, SoldTier } from "@outlayr/money/pro-catalog";
import { useMutation } from "@tanstack/react-query";
import { useLoaderData } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { convexClient } from "@/lib/convex";
import { track } from "@/lib/launch-analytics";
import { paywallPrices } from "@/lib/paywall-prices";

import {
    KeepLine,
    Notice,
    OfferCta,
    OfferLinks,
    OfferPeriods,
    PurchaseFailed,
    SegmentedControl,
    offerOf,
    useOfferCheckout,
} from "./pro-offer";
import type { ProOfferMode } from "./pro-offer";

/** Tier, period, price and the Stripe handoff, shared by the plan page's Free state and the refusal dialog. */
export function BuyPanel() {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const prices = paywallPrices(country, locale);
    const [tier, setTier] = useState<SoldTier>("pro");
    const [period, setPeriod] = useState<Period>("annual");
    const mode: ProOfferMode = { onTier: setTier, tier };
    const buy = useOfferCheckout((offer) =>
        track({ event: "purchase_started", properties: { plan: OFFERS[offer].period, tier: OFFERS[offer].tier } })
    );
    const restore = useMutation({
        mutationFn: () => convexClient().action(api.billing.restore, {}),
        onSuccess: (answer) => {
            if (answer === "restored") {
                window.location.assign("/?restore=confirmed");
            }
        },
    });
    const restoring = restore.isPending || restore.data === "restored";
    let restoreMessage: ReactNode = null;
    if (restore.isError || restore.data === "failed") {
        restoreMessage = copy.restoreFailed;
    } else if (restore.data === "nothing") {
        restoreMessage = copy.nothingRestored;
    }
    const buyNow = () => {
        const offer = offerOf(mode, period);
        if (offer) {
            buy.mutate(offer);
        }
    };
    return (
        <div className="flex flex-col gap-3.5">
            <SegmentedControl
                label={copy.plans.label.value}
                onChange={setTier}
                options={[
                    { label: copy.compare.header.pro, value: "pro" },
                    { label: copy.compare.header.banking, value: "pro_banking" },
                ]}
                value={tier}
            />
            <OfferPeriods onPeriod={setPeriod} period={period} prices={prices} tier={tier} />
            <OfferCta
                busy={buy.isPending || buy.data?.kind === "redirect"}
                disabled={restoring}
                failed={buy.isError}
                mode={mode}
                onClick={buyNow}
                period={period}
            />
            {buy.isError ? <PurchaseFailed /> : null}
            {buy.isError || restoreMessage === null ? null : <Notice text={restoreMessage} />}
            <KeepLine />
            <OfferLinks onRestore={() => restore.mutate()} restoring={restoring} />
            <p className="text-app-muted text-app-caption">{copy.checkoutBy}</p>
        </div>
    );
}
