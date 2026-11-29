import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { OFFERS, OfferId } from "@outlayr/money/pro-catalog";
import type { Period, Tier } from "@outlayr/money/pro-catalog";
import { useMutation } from "@tanstack/react-query";
import { useLoaderData, useRouteContext } from "@tanstack/react-router";
import { Alert } from "panelui-web/alert";
import { Button } from "panelui-web/button";
import { RollingNumber } from "panelui-web/rolling-number";
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { SiteLink } from "@/components/site-link";
import { startCheckout } from "@/lib/billing";
import { paywallPrices } from "@/lib/paywall-prices";
import type { PaywallFigure } from "@/lib/paywall-prices";
import { currentToken } from "@/lib/session";
import { cn } from "@/lib/utils";

import { BandBolt, FeatureIcon, StickerCard, StickerSync } from "./paywall-icons";
import type { FeatureIconName } from "./paywall-icons";

export type ProOfferMode =
    | { kind: "buy"; onTier: (tier: Tier) => void; tier: Tier }
    | { kind: "addon" }
    | { kind: "upgrade" };

type Prices = ReturnType<typeof paywallPrices>;

const FIGURE_FORMAT = { style: "currency", trailingZeroDisplay: "stripIfInteger" } as const;

interface RowCopy {
    detail: ReactNode;
    icon: FeatureIconName;
    title: ReactNode;
}

/** A row style that also carries the stagger index the motion classes read. */
const stagger = (index: number): CSSProperties & { "--i": number } => ({ "--i": index });

/** A price that rolls to its new value, with the positioned box its screen-reader text needs. */
function PriceFigure({ figure }: { figure: PaywallFigure }) {
    return (
        <RollingNumber
            className="relative"
            format={{ ...FIGURE_FORMAT, currency: figure.currency }}
            locales={figure.locale}
            value={figure.amount}
        />
    );
}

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
    if (mode.kind === "upgrade") {
        return null;
    }
    const tier: Tier = mode.kind === "addon" ? "banking" : mode.tier;
    const found = OfferId.literals.find((offer) => OFFERS[offer].tier === tier && OFFERS[offer].period === period);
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

function Band({
    eyebrow,
    heading,
    onClose,
    sticker,
    sub,
}: {
    eyebrow: ReactNode;
    heading: ReactNode;
    onClose?: () => void;
    sticker: "card" | "sync" | null;
    sub: ReactNode;
}) {
    const copy = useIntlayer("paywall");
    return (
        <div className="bg-app-tint text-primary-foreground relative h-46 overflow-hidden">
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-22.5 -right-15 size-75 rounded-full"
                style={{
                    background:
                        "radial-gradient(circle, color-mix(in oklab, var(--color-app-tint), #fff 38%) 0, var(--color-app-tint) 68%)",
                }}
            />
            <div className="relative z-2 flex flex-col pt-[22px] pr-[158px] pl-7 max-sm:pr-24">
                <div className="flex items-center gap-2.25">
                    <BandBolt />
                    <span className="font-mono text-[10.5px] font-medium tracking-[0.1em] uppercase">{eyebrow}</span>
                </div>
                <h1 className="mt-3 text-[34px] leading-9 font-bold tracking-[-0.035em] max-sm:text-[28px] max-sm:leading-7">
                    {heading}
                </h1>
                <p className="mt-3 text-sm font-semibold">{sub}</p>
            </div>
            <img
                alt=""
                className="pointer-events-none absolute top-2.5 right-[46px] size-35 max-sm:top-3 max-sm:right-3 max-sm:size-24"
                height={140}
                src="/ori-wave.webp"
                width={140}
            />
            {sticker === "sync" ? (
                <span className="absolute top-25 right-7.5">
                    <StickerSync size={40} />
                </span>
            ) : null}
            {sticker === "card" ? (
                <span className="absolute top-24 right-[26px]">
                    <StickerCard height={48} width={62} />
                </span>
            ) : null}
            {onClose ? (
                <button
                    aria-label={copy.close.value}
                    className="bg-primary-foreground/15 hover:bg-primary-foreground/25 absolute top-4 right-[18px] z-4 flex size-8 items-center justify-center rounded-full"
                    onClick={onClose}
                    type="button"
                >
                    <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2.2} />
                </button>
            ) : null}
        </div>
    );
}

/** The card shell, so the states that only need a Pro band reuse the same frame. */
export function ProCard({
    children,
    className,
    eyebrow,
    heading,
    onClose,
    sticker = null,
    sub,
}: {
    children: ReactNode;
    className?: string;
    eyebrow: ReactNode;
    heading: ReactNode;
    onClose?: () => void;
    sticker?: "card" | "sync" | null;
    sub: ReactNode;
}) {
    return (
        <section
            className={cn(
                "bg-app-group ring-app-ring relative overflow-hidden rounded-[28px] shadow-[0_40px_90px_color-mix(in_oklab,var(--color-app-bg)_80%,transparent)] ring-1",
                className
            )}
        >
            <Band eyebrow={eyebrow} heading={heading} onClose={onClose} sticker={sticker} sub={sub} />
            {children}
        </section>
    );
}

const TILE_CLASS =
    "app-pick bg-app-group border-app-rule relative flex h-21 items-center gap-3 rounded-[18px] border-[1.5px] px-4 shadow-[0_10px_24px_color-mix(in_oklab,var(--color-app-bg)_60%,transparent)]";
const TILE_SELECTED = "border-app-tint bg-app-fill";
const DOT_FILL = "app-pick-dot bg-app-tint size-2 rounded-full";

function SelectionDot({ selected }: { selected: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                "absolute top-3.5 right-3.5 flex size-5 items-center justify-center rounded-full border-2",
                selected ? "border-app-tint" : "border-app-strong"
            )}
        >
            <span className={cn(DOT_FILL, selected ? "scale-100" : "scale-0")} />
        </span>
    );
}

function TierTile({
    checked,
    name,
    onChange,
    price,
    radioName,
    value,
}: {
    checked: boolean;
    name: ReactNode;
    onChange: () => void;
    price: PaywallFigure;
    radioName: string;
    value: Tier;
}) {
    const copy = useIntlayer("paywall");
    return (
        <label
            className={cn(
                TILE_CLASS,
                "has-[:focus-visible]:ring-app-tint cursor-pointer has-[:focus-visible]:ring-2",
                checked && TILE_SELECTED
            )}
        >
            <input
                checked={checked}
                className="sr-only"
                name={radioName}
                onChange={onChange}
                type="radio"
                value={value}
            />
            <FeatureIcon name={value === "pro" ? "sync" : "bank"} size={48} />
            <span className="min-w-0">
                <span className="block text-base leading-5 font-bold tracking-[-0.02em]">{name}</span>
                <span className="text-app-muted mt-0.5 block font-mono text-[10px] font-medium tracking-[0.1em] uppercase">
                    {copy.tileFrom({ price: <PriceFigure figure={price} /> })}
                </span>
            </span>
            <SelectionDot selected={checked} />
        </label>
    );
}

function StaticTile({
    current,
    name,
    price,
    selected,
}: {
    current: boolean;
    name: ReactNode;
    price: PaywallFigure;
    selected: boolean;
}) {
    const copy = useIntlayer("paywall");
    return (
        <div className={cn(TILE_CLASS, selected && TILE_SELECTED)}>
            <FeatureIcon name={selected ? "bank" : "sync"} size={48} />
            <span className="min-w-0">
                <span className="block text-base leading-5 font-bold tracking-[-0.02em]">{name}</span>
                <span
                    className={cn(
                        "mt-0.5 block font-mono text-[10px] font-medium tracking-[0.1em] uppercase",
                        current ? "text-app-income" : "text-app-muted"
                    )}
                >
                    {current ? copy.yourPlan : copy.tileFrom({ price: <PriceFigure figure={price} /> })}
                </span>
            </span>
            {current ? null : <SelectionDot selected={selected} />}
        </div>
    );
}

function OfferTiles({ mode, prices }: { mode: ProOfferMode; prices: Prices }) {
    const copy = useIntlayer("paywall");
    const radioName = useId();
    if (prices.proBanking === null) {
        return null;
    }
    const banking = prices.proBanking;
    if (mode.kind === "buy") {
        return (
            <div
                aria-label={copy.plans.label.value}
                className="relative z-3 mx-7 -mt-7 grid grid-cols-2 gap-3"
                role="radiogroup"
            >
                <TierTile
                    checked={mode.tier === "pro"}
                    name={copy.tilePro}
                    onChange={() => mode.onTier("pro")}
                    price={prices.pro.figures.annualPerMonth}
                    radioName={radioName}
                    value="pro"
                />
                <TierTile
                    checked={mode.tier === "pro_banking"}
                    name={copy.tileBanking}
                    onChange={() => mode.onTier("pro_banking")}
                    price={banking.figures.annualPerMonth}
                    radioName={radioName}
                    value="pro_banking"
                />
            </div>
        );
    }
    const name = mode.kind === "addon" ? copy.rowBank : copy.tileBanking;
    return (
        <div className="relative z-3 mx-7 -mt-7 grid grid-cols-2 gap-3">
            <StaticTile current name={copy.tilePro} price={prices.pro.figures.annualPerMonth} selected={false} />
            <StaticTile
                current={false}
                name={name}
                price={
                    mode.kind === "addon" && prices.addon
                        ? prices.addon.figures.annualPerMonth
                        : banking.figures.annualPerMonth
                }
                selected
            />
        </div>
    );
}

function Rows({ rows }: { rows: readonly RowCopy[] }) {
    return (
        <div className="mx-7 mt-3 flex flex-col">
            {rows.map(({ detail, icon, title }, index) => (
                <div className="app-row-in flex h-12 items-center gap-3.5" key={icon} style={stagger(index)}>
                    <FeatureIcon name={icon} size={36} />
                    <div className="min-w-0">
                        <p className="text-[14.5px] leading-[18px] font-semibold tracking-[-0.01em]">{title}</p>
                        <p className="text-app-muted text-[13px] leading-[17px]">{detail}</p>
                    </div>
                </div>
            ))}
        </div>
    );
}

function ProRows() {
    const copy = useIntlayer("paywall");
    return (
        <Rows
            rows={[
                { detail: copy.rowEveryDeviceDetail, icon: "sync", title: copy.rowEveryDevice },
                { detail: copy.rowAutologDetail, icon: "autolog", title: copy.rowAutolog },
                { detail: copy.rowCapturesDetail, icon: "captures", title: copy.rowCaptures },
                { detail: copy.rowAccountsDetail, icon: "currencies", title: copy.rowAccounts },
            ]}
        />
    );
}

function BankingRows() {
    const copy = useIntlayer("paywall");
    return (
        <Rows
            rows={[
                { detail: copy.rowBankDetail, icon: "bank", title: copy.rowBank },
                { detail: copy.rowEveryDeviceDetail, icon: "sync", title: copy.rowEveryDevice },
                { detail: copy.rowBankAllDetail, icon: "autolog", title: copy.rowBankAll },
                { detail: copy.rowAccountsDetail, icon: "currencies", title: copy.rowAccounts },
            ]}
        />
    );
}

function AddonRows() {
    const copy = useIntlayer("paywall");
    return (
        <Rows
            rows={[
                { detail: copy.rowAddonAccountsDetail, icon: "bank", title: copy.rowAddonAccounts },
                { detail: copy.rowAddonKeepsDetail, icon: "keeps", title: copy.rowAddonKeeps },
                { detail: copy.rowAddonStopDetail, icon: "stop", title: copy.rowAddonStop },
            ]}
        />
    );
}

function UpgradeRows() {
    const copy = useIntlayer("paywall");
    return (
        <Rows
            rows={[
                { detail: copy.rowBankDetail, icon: "bank", title: copy.rowBank },
                { detail: copy.rowKeepsDetail, icon: "keeps", title: copy.rowKeeps },
            ]}
        />
    );
}

function PeriodRow({
    checked,
    enterKey,
    figure,
    index,
    note,
    onChange,
    radioName,
    title,
    unit,
    value,
}: {
    checked: boolean;
    enterKey: string;
    figure: PaywallFigure;
    index: number;
    note: ReactNode;
    onChange: () => void;
    radioName: string;
    title: ReactNode;
    unit: ReactNode;
    value: Period;
}) {
    return (
        <label
            className={cn(
                "app-pick has-[:focus-visible]:ring-app-tint relative flex h-13.5 cursor-pointer items-center gap-3.5 rounded-[14px] border px-4 has-[:focus-visible]:ring-2",
                checked ? "border-app-tint bg-app-fill border-[1.5px]" : "border-app-rule bg-app-input"
            )}
        >
            <input
                checked={checked}
                className="sr-only"
                name={radioName}
                onChange={onChange}
                type="radio"
                value={value}
            />
            {/* Keyed by tier so the row re-enters while the price stays put and rolls to its new amount. */}
            <span className="app-row-in flex min-w-0 flex-1 items-center gap-3.5" key={enterKey} style={stagger(index)}>
                <span
                    aria-hidden="true"
                    className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                        checked ? "border-app-tint" : "border-app-strong"
                    )}
                >
                    <span className={cn(DOT_FILL, checked ? "scale-100" : "scale-0")} />
                </span>
                <span className="min-w-0">
                    <span className="block text-[15px] leading-[18px] font-semibold">{title}</span>
                    {note ? (
                        <span className="text-app-income mt-0.5 block font-mono text-[10px] font-medium tracking-[0.1em] uppercase">
                            {note}
                        </span>
                    ) : null}
                </span>
            </span>
            <span className="ml-auto flex items-baseline gap-1.5">
                <strong
                    className={cn(
                        "font-semibold tracking-[-0.02em] tabular-nums",
                        checked ? "text-[22px] font-bold" : "text-[18px]"
                    )}
                >
                    <PriceFigure figure={figure} />
                </strong>
                <span className="text-app-muted font-mono text-[10px] font-medium tracking-[0.1em] uppercase">
                    {unit}
                </span>
            </span>
        </label>
    );
}

function OfferPeriods({
    mode,
    onPeriod,
    period,
    prices,
}: {
    mode: ProOfferMode;
    onPeriod: (period: Period) => void;
    period: Period;
    prices: Prices;
}) {
    const copy = useIntlayer("paywall");
    const radioName = useId();
    // The portal's switch screen picks the period, so an upgrade shows no picker.
    if (mode.kind === "upgrade") {
        return null;
    }
    const proTier = mode.kind === "buy" && mode.tier === "pro";
    const annual = proTier ? prices.pro : (prices.proBanking ?? prices.pro);
    const saving =
        mode.kind === "buy" ? copy.savePerMonth({ percent: annual.saving, price: annual.annualPerMonth }) : null;
    const rows: { figure: PaywallFigure; note: ReactNode; offer: Period; unit: ReactNode }[] = [];
    if (mode.kind === "addon" && prices.addon) {
        rows.push(
            { figure: prices.addon.figures.annual, note: null, offer: "annual", unit: copy.perYear },
            { figure: prices.addon.figures.monthly, note: null, offer: "monthly", unit: copy.perMonth }
        );
    } else {
        rows.push(
            { figure: annual.figures.annual, note: saving, offer: "annual", unit: copy.perYear },
            { figure: annual.figures.monthly, note: null, offer: "monthly", unit: copy.perMonth }
        );
        if (proTier) {
            rows.push({
                figure: prices.pro.figures.lifetime,
                note: copy.payOnce,
                offer: "lifetime",
                unit: copy.once,
            });
        }
    }
    return (
        <div aria-label={copy.periodsLabel.value} className="mx-7 mt-3 flex flex-col gap-2" role="radiogroup">
            {rows.map(({ figure, note, offer, unit }, index) => (
                <PeriodRow
                    checked={period === offer}
                    enterKey={mode.kind === "buy" ? mode.tier : mode.kind}
                    figure={figure}
                    index={index}
                    key={offer}
                    note={note}
                    onChange={() => onPeriod(offer)}
                    radioName={radioName}
                    title={copy.plans[offer]}
                    unit={unit}
                    value={offer}
                />
            ))}
        </div>
    );
}

function KeepLine() {
    const copy = useIntlayer("paywall");
    return (
        <p className="text-app-muted mt-2.5 flex items-center justify-center gap-1.75 px-3 text-[13px] leading-[18px]">
            <svg
                aria-hidden="true"
                className="text-app-income size-3.5 shrink-0"
                viewBox="0 0 14 14"
                width={14}
                height={14}
            >
                <path
                    d="M2.5 7.5 5.7 10.5 11.5 3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                />
            </svg>
            {copy.keep}
        </p>
    );
}

function OfferFooter({ onRestore, restoring }: { onRestore?: () => void; restoring: boolean }) {
    const copy = useIntlayer("paywall");
    return (
        <div className="text-app-muted mt-3.5 flex flex-wrap justify-center gap-5 pb-5 text-[12.5px]">
            {onRestore ? (
                <button
                    className="hover:text-app-ink disabled:cursor-default"
                    disabled={restoring}
                    onClick={onRestore}
                    type="button"
                >
                    {restoring ? copy.restoring : copy.restore}
                </button>
            ) : null}
            <SiteLink className="hover:text-app-ink" to="/terms">
                {copy.terms}
            </SiteLink>
            <SiteLink className="hover:text-app-ink" to="/privacy">
                {copy.privacy}
            </SiteLink>
        </div>
    );
}

export function OfferCta({
    busy = false,
    busyLabel,
    disabled,
    mode,
    onClick,
    period,
}: {
    busy?: boolean;
    busyLabel?: ReactNode;
    disabled: boolean;
    mode: ProOfferMode;
    onClick: () => void;
    period: Period;
}) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const prices = paywallPrices(country, locale);
    let label: ReactNode;
    if (mode.kind === "addon" && prices.addon) {
        label =
            period === "annual"
                ? copy.ctaAddonYear({ price: prices.addon.annual })
                : copy.ctaAddonMonth({ price: prices.addon.monthly });
    } else if (mode.kind === "upgrade") {
        label = copy.ctaSwitch;
    } else if (period === "monthly") {
        label = copy.ctaSubscribeMonth({
            price:
                mode.kind === "buy" && mode.tier === "pro_banking"
                    ? (prices.proBanking?.monthly ?? prices.pro.monthly)
                    : prices.pro.monthly,
        });
    } else if (period === "lifetime") {
        label = copy.ctaBuyOnce({ price: prices.pro.lifetime });
    } else {
        label = copy.ctaSubscribeYear({
            price:
                mode.kind === "buy" && mode.tier === "pro_banking"
                    ? (prices.proBanking?.annual ?? prices.pro.annual)
                    : prices.pro.annual,
        });
    }
    return (
        <Button
            aria-busy={busy}
            className="h-12 w-full rounded-full text-[15.5px] font-bold"
            disabled={disabled || busy}
            onClick={onClick}
        >
            {busy ? (busyLabel ?? copy.unlocking) : label}
        </Button>
    );
}

export function ProOfferCard({
    children,
    className,
    heading,
    mode,
    onClose,
    onPeriod,
    onRestore,
    period,
    restoring = false,
    sub,
}: {
    children: ReactNode;
    className?: string;
    heading?: ReactNode;
    mode: ProOfferMode;
    onClose?: () => void;
    onPeriod: (period: Period) => void;
    onRestore?: () => void;
    period: Period;
    restoring?: boolean;
    sub?: ReactNode;
}) {
    const copy = useIntlayer("paywall");
    const { locale } = useLocale();
    const { country } = useLoaderData({ from: "__root__" });
    const prices = paywallPrices(country, locale);
    const band = (() => {
        if (mode.kind === "addon") {
            return {
                eyebrow: copy.addonEyebrow,
                heading: copy.addonTitle,
                sticker: "card" as const,
                sub: copy.addonSub,
            };
        }
        if (mode.kind === "upgrade") {
            return {
                eyebrow: copy.eyebrowBanking,
                heading: copy.addonTitle,
                sticker: "card" as const,
                sub: copy.upgradeSub,
            };
        }
        if (mode.tier === "pro_banking") {
            return {
                eyebrow: copy.eyebrowBanking,
                heading: copy.title,
                sticker: "card" as const,
                sub: copy.bankingSub,
            };
        }
        return { eyebrow: copy.eyebrowPro, heading: copy.title, sticker: "sync" as const, sub: copy.sub };
    })();
    let note: ReactNode = null;
    let centered = false;
    if (mode.kind === "addon") {
        note = copy.noteAddon;
    } else if (mode.kind === "upgrade") {
        note = copy.noteProrated;
        centered = true;
    } else if (mode.tier === "pro_banking" && prices.addon) {
        note = copy.noteNoLifetime({ price: prices.addon.monthly });
    }
    return (
        <ProCard
            className={className}
            eyebrow={band.eyebrow}
            heading={heading ?? band.heading}
            onClose={onClose}
            sticker={band.sticker}
            sub={sub ?? band.sub}
        >
            <OfferTiles mode={mode} prices={prices} />
            {mode.kind === "addon" ? <AddonRows key="addon" /> : null}
            {mode.kind === "upgrade" ? <UpgradeRows key="upgrade" /> : null}
            {mode.kind === "buy" && mode.tier === "pro" ? <ProRows key="pro" /> : null}
            {mode.kind === "buy" && mode.tier === "pro_banking" ? <BankingRows key="pro_banking" /> : null}
            <OfferPeriods mode={mode} onPeriod={onPeriod} period={period} prices={prices} />
            {note ? (
                <p className={cn("text-app-muted mx-7 mt-3 text-[13px] leading-[18px]", centered && "text-center")}>
                    {note}
                </p>
            ) : null}
            {mode.kind === "buy" ? <KeepLine /> : null}
            <div className="mt-3.5 flex flex-col gap-3 px-7">{children}</div>
            <OfferFooter onRestore={onRestore} restoring={restoring} />
        </ProCard>
    );
}
