import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import ReloadIcon from "@hugeicons/core-free-icons/ReloadIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { OFFERS, OfferId } from "@outlayr/money/pro-catalog";
import type { Period, SoldTier } from "@outlayr/money/pro-catalog";
import { SUPPORT_EMAIL } from "@outlayr/shared/urls";
import { useMutation } from "@tanstack/react-query";
import { useLoaderData, useRouteContext } from "@tanstack/react-router";
import { Alert } from "panelui-web/alert";
import { Button } from "panelui-web/button";
import { useId } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { SiteLink } from "@/components/site-link";
import { startCheckout } from "@/lib/billing";
import { paywallPrices } from "@/lib/paywall-prices";
import { currentToken } from "@/lib/session";
import { cn } from "@/lib/utils";

export interface ProOfferMode {
    onTier: (tier: SoldTier) => void;
    tier: SoldTier;
}

type Prices = ReturnType<typeof paywallPrices>;

/** A quiet line above a card's action: what went wrong, or what is still pending. */
export function Notice({ icon = "warning", text }: { icon?: "time" | "warning"; text: ReactNode }) {
    return (
        <Alert variant="plain">
            <Alert.Icon className="text-muted-foreground">
                <HugeiconsIcon icon={icon === "time" ? Clock01Icon : AlertCircleIcon} size={16} strokeWidth={2} />
            </Alert.Icon>
            <Alert.Description className="text-foreground">{text}</Alert.Description>
        </Alert>
    );
}

/** The offer a CTA for this mode and period starts, or null when only the portal can change it. */
export function offerOf(mode: ProOfferMode, period: Period): OfferId | null {
    const found = OfferId.literals.find((offer) => OFFERS[offer].tier === mode.tier && OFFERS[offer].period === period);
    return found ?? null;
}

/** The checkout every card uses, so a redirect and an already-Pro answer land in the same place. */
export function useOfferCheckout(onStarted?: (offer: OfferId) => void) {
    const { session } = useRouteContext({ from: "/_account/_app" });
    return useMutation({
        mutationFn: async (offer: OfferId) => {
            onStarted?.(offer);
            const answer = await startCheckout(offer, await currentToken(session));
            if (answer.kind === "redirect") {
                window.location.assign(answer.url);
            }
            if (answer.kind === "alreadyPro") {
                window.location.assign("/");
            }
            return answer;
        },
    });
}

/** The card shell every paywall state shares, so a state swap never moves the frame. */
export function OfferCard({
    aside,
    children,
    className,
    sub,
    title,
}: {
    aside?: ReactNode;
    children: ReactNode;
    className?: string;
    sub: ReactNode;
    title: ReactNode;
}) {
    return (
        // 38 and 30 are the card's own radii, outside the token scale by spec.
        <section
            className={cn(
                "app-rise-in bg-app-band ring-app-ring w-full max-w-[780px] rounded-[38px] p-2 shadow-[0_24px_48px_-12px_var(--color-app-shadow-far)] ring-1 max-sm:rounded-[28px] max-sm:p-1.5",
                className
            )}
        >
            <div className="bg-app-group @container rounded-[30px] px-6 pt-6 pb-2 max-sm:rounded-[22px] max-sm:px-4 max-sm:pt-5">
                <div className="flex items-start gap-4 max-sm:flex-col max-sm:gap-3">
                    <div className="min-w-0 flex-1">
                        <h1 className="text-app-heading font-semibold">{title}</h1>
                        <p className="text-app-body text-muted-foreground mt-1">{sub}</p>
                    </div>
                    {aside}
                </div>
                {children}
            </div>
        </section>
    );
}

export function SegmentedControl<T extends string>({
    label,
    onChange,
    options,
    value,
}: {
    label: string;
    onChange: (value: T) => void;
    options: readonly { label: ReactNode; note?: ReactNode; value: T }[];
    value: T;
}) {
    const radioName = useId();
    return (
        <div aria-label={label} className="bg-app-fill rounded-app-sm inline-flex shrink-0 p-0.5" role="radiogroup">
            {options.map((option) => {
                const active = value === option.value;
                return (
                    <label
                        className={cn(
                            "text-app-label rounded-app-xs has-[:focus-visible]:ring-app-tint relative flex h-8 cursor-pointer items-center gap-1.5 px-3 font-medium has-[:focus-visible]:ring-2",
                            active
                                ? "bg-app-group text-foreground shadow-app-segment app-segment-in"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                        key={option.value}
                    >
                        <input
                            checked={active}
                            className="sr-only"
                            name={radioName}
                            onChange={() => onChange(option.value)}
                            type="radio"
                            value={option.value}
                        />
                        {option.label}
                        {option.note ? (
                            <span className="text-app-tint text-app-caption font-mono tabular-nums">{option.note}</span>
                        ) : null}
                    </label>
                );
            })}
        </div>
    );
}

export function OfferPeriods({
    onPeriod,
    period,
    prices,
    tier,
}: {
    onPeriod: (period: Period) => void;
    period: Period;
    prices: Prices;
    tier: SoldTier;
}) {
    const copy = useIntlayer("paywall");
    const price = tier === "pro_banking" ? prices.proBanking : prices.pro;
    return (
        <SegmentedControl
            label={copy.periodsLabel.value}
            onChange={onPeriod}
            options={[
                { label: copy.plans.annual, note: copy.compare.save({ percent: price.saving }), value: "annual" },
                { label: copy.plans.monthly, value: "monthly" },
            ]}
            value={period}
        />
    );
}

export function KeepLine() {
    const copy = useIntlayer("paywall");
    return (
        <p className="text-muted-foreground text-app-caption mt-3 flex items-center gap-1.5">
            <HugeiconsIcon className="text-app-tint shrink-0" icon={Tick02Icon} size={14} strokeWidth={2.2} />
            {copy.keep}
        </p>
    );
}

export function PurchaseFailed() {
    const copy = useIntlayer("paywall");
    return (
        <div className="app-rise-in border-app-rule mt-4 flex items-start gap-3 border-t pt-3" role="alert">
            <HugeiconsIcon className="text-app-warn mt-0.5 shrink-0" icon={AlertCircleIcon} size={16} strokeWidth={2} />
            <div className="min-w-0 flex-1">
                <p className="text-app-label font-semibold">{copy.failed.title}</p>
                <p className="text-app-caption text-muted-foreground">{copy.failed.body}</p>
            </div>
            <a
                className="text-app-label text-foreground shrink-0 font-medium hover:underline"
                href={`mailto:${SUPPORT_EMAIL}`}
            >
                {copy.writeToSupport}
            </a>
        </div>
    );
}

export function OfferLinks({
    emphasizeRestore = false,
    onRestore,
    restoring = false,
}: {
    emphasizeRestore?: boolean;
    onRestore?: () => void;
    restoring?: boolean;
}) {
    const copy = useIntlayer("paywall");
    return (
        <div className="text-muted-foreground text-app-caption flex flex-wrap gap-4">
            {onRestore ? (
                <button
                    className={cn("hover:text-foreground disabled:cursor-default", emphasizeRestore && "font-semibold")}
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

export function OfferFooter({
    cta,
    emphasizeRestore = false,
    onRestore,
    restoring = false,
}: {
    cta: ReactNode;
    emphasizeRestore?: boolean;
    onRestore?: () => void;
    restoring?: boolean;
}) {
    const copy = useIntlayer("paywall");
    return (
        <div className="border-app-rule mt-4 flex flex-col gap-4 border-t pt-4 @[640px]:flex-row @[640px]:items-end">
            <div className="flex flex-col gap-1.5 @[640px]:mr-auto">
                <OfferLinks emphasizeRestore={emphasizeRestore} onRestore={onRestore} restoring={restoring} />
                <p className="text-muted-foreground text-app-caption">{copy.checkoutBy}</p>
            </div>
            <div className="max-[639px]:bg-app-group max-[639px]:sticky max-[639px]:bottom-0 max-[639px]:pb-[env(safe-area-inset-bottom)]">
                {cta}
            </div>
        </div>
    );
}

export function OfferCta({
    busy = false,
    disabled,
    failed = false,
    mode,
    onClick,
    period,
}: {
    busy?: boolean;
    disabled: boolean;
    failed?: boolean;
    mode: ProOfferMode;
    onClick: () => void;
    period: Period;
}) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const prices = paywallPrices(country, locale);
    let label: ReactNode;
    if (failed) {
        label = copy.tryAgain;
    } else if (period === "monthly") {
        label =
            mode.tier === "pro_banking"
                ? copy.ctaSubscribeMonth({ price: prices.proBanking.monthly })
                : copy.ctaSubscribeMonth({ price: prices.pro.monthly });
    } else {
        label =
            mode.tier === "pro_banking"
                ? copy.ctaSubscribeYear({ price: prices.proBanking.annual })
                : copy.ctaSubscribeYear({ price: prices.pro.annual });
    }
    return (
        <Button
            aria-busy={busy}
            className="w-full rounded-full @[640px]:w-auto @[640px]:min-w-[260px]"
            disabled={disabled || busy}
            onClick={onClick}
            size="lg"
        >
            {busy ? (
                copy.unlocking
            ) : (
                <span className="inline-flex items-center gap-2">
                    {failed ? <HugeiconsIcon icon={ReloadIcon} size={16} strokeWidth={2} /> : null}
                    {label}
                </span>
            )}
        </Button>
    );
}
