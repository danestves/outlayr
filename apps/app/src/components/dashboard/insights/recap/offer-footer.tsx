import { stripeProductId } from "@outlayr/money/pro-catalog";
import { useLoaderData, useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useIntlayer, useLocale } from "react-intlayer";

import { useDateFormat } from "@/components/dashboard/home/format";
import { offerOf, useOfferCheckout } from "@/components/dashboard/paywall/pro-offer";
import type { ProOfferMode } from "@/components/dashboard/paywall/pro-offer";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useProLocked } from "@/lib/account-state";
import type { Period } from "@/lib/dashboard-series-period";
import { track } from "@/lib/launch-analytics";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { paywallPrices } from "@/lib/paywall-prices";
import { recapOfferFigures } from "@/lib/recap-offer";

const YEARLY_PRO: ProOfferMode = { onTier: () => undefined, tier: "pro" };

export function RecapOfferFooter({ month }: { month: Period }) {
    const { filters, ledger } = useDashboard();
    const copy = useIntlayer("dashboard-recap-offer").footer;
    const locked = useProLocked();
    const date = useDateFormat();
    const { money } = useDisplayFormat();
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const navigate = useNavigate();
    const checkout = useOfferCheckout();
    if (!locked) {
        return null;
    }
    const offer = offerOf(YEARLY_PRO, "annual");
    const prices = paywallPrices(country, locale);
    const figures = recapOfferFigures(ledger, { accounts: filters.accounts }, month);
    const monthName = date.month(month.key);
    const amount = (value: number) => (
        <span className="dash-figure text-foreground tabular-nums">{money(value, ledger.currency)}</span>
    );
    const price = <span className="dash-figure tabular-nums">{prices.pro.annualPerMonth}</span>;
    const line =
        figures.kept > 0
            ? copy.kept({ kept: amount(figures.kept), month: monthName, perMonth: price })
            : copy.fallback({
                  days: <span className="dash-figure tabular-nums">{figures.days}</span>,
                  entries: <span className="dash-figure tabular-nums">{figures.entries}</span>,
                  perMonth: price,
              });

    const clear = () => navigate({ replace: true, search: (prev) => ({ ...prev, offer: undefined }), to: "." });
    const dismiss = () => {
        track({ event: "monthly_recap_dismissed", properties: { month: month.key, via: "not_now" } });
        clear();
    };
    const buy = () => {
        track({
            event: "monthly_recap_offer_tapped",
            properties: {
                month: month.key,
                offering_id: null,
                period: "annual",
                product_id: offer === null ? null : stripeProductId(offer),
            },
        });
        if (offer !== null) {
            checkout.mutate(offer);
        }
    };

    return (
        <div className="border-app-rule mt-auto border-t pt-4 pb-2">
            <div className="flex flex-col gap-3 @[640px]:flex-row @[640px]:items-center @[640px]:justify-between">
                <div className="min-w-0">
                    <p className="text-app-label font-semibold">{copy.pitch}</p>
                    <p className="text-muted-foreground text-app-label mt-0.5">{line}</p>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2">
                    <Button onClick={dismiss} variant="ghost">
                        {copy.notNow}
                    </Button>
                    <Button disabled={offer === null || checkout.isPending} onClick={buy}>
                        {copy.cta}
                    </Button>
                </div>
            </div>
        </div>
    );
}
