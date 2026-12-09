import { LANGUAGES } from "@outlayr/shared/i18n";
import { Fragment } from "react";
import type { ReactNode } from "react";

import { AccountsScreen } from "@/components/app-ui/accounts";
import { BudgetsScreen } from "@/components/app-ui/budgets";
import { TypeFilm } from "@/components/app-ui/capture";
import { InsightsScreen } from "@/components/app-ui/insights";
import { LogScreen } from "@/components/app-ui/log";
import { LocalizedLink } from "@/components/localized-link";
import { StoreBadges } from "@/components/store-badges";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import type { HomeStats } from "@/lib/open-stats";
import { LICENSE, SOURCE_URL } from "@/lib/site";
import type { StoreRating } from "@/lib/store-rating";
import { template } from "@/lib/template";

import { PhoneFit } from "./phone-fit";
import { QrButton } from "./qr-button";

import "@/components/app-ui/capture.css";
import "./landing.css";
import "./hero.css";

export interface ProofProps {
    rating: StoreRating | null;
    stats: HomeStats;
}

function Proof({ rating, stats }: ProofProps) {
    const { hero } = useIntlayer("horizon");
    const { people } = useIntlayer("landingHero");
    const { locale } = useLocale();
    const week = stats?.week;
    const value = rating?.rating;
    const { lang } = LANGUAGES[locale];
    const format = new Intl.NumberFormat(lang);
    const ratingFormat = new Intl.NumberFormat(lang, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    const parts: ReactNode[] = [];
    if (week) {
        parts.push(
            <LocalizedLink key="entries" to="/open">
                {template(hero.proofLink)({
                    entries: <b className="ld-num">{format.format(week.entries)}</b>,
                })}
            </LocalizedLink>,
            <span key="people">
                {template(people)({
                    countries: <b className="ld-num">{format.format(week.countries)}</b>,
                    people: <b className="ld-num">{format.format(week.people)}</b>,
                })}
            </span>
        );
    }
    if (value !== undefined) {
        parts.push(
            <span key="rating">
                {template(hero.proofRating)({ rating: <b className="ld-num">{ratingFormat.format(value)}</b> })}
            </span>
        );
    }
    if (parts.length === 0) {
        return null;
    }
    return (
        <p className="ld-proof ld-settle" data-step="3">
            {parts.map((part, index) => (
                <Fragment key={index}>
                    {index > 0 ? <span aria-hidden="true">{" · "}</span> : null}
                    {part}
                </Fragment>
            ))}
        </p>
    );
}

const SIDES = [
    { pos: "l2", Screen: LogScreen },
    { pos: "r2", Screen: AccountsScreen },
    { pos: "l1", Screen: InsightsScreen },
    { pos: "r1", Screen: BudgetsScreen },
] as const;

function SourcePill() {
    const { source } = useIntlayer("landingHero");
    return (
        <a className="ld-source-pill ld-settle" data-step="0" href={SOURCE_URL}>
            <svg
                aria-hidden="true"
                fill="none"
                height="14"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
                width="14"
            >
                <path d="m8 7-5 5 5 5" />
                <path d="m16 7 5 5-5 5" />
            </svg>
            {source}
            <span className="ld-source-license">· {LICENSE}</span>
        </a>
    );
}

export function Hero(proof: ProofProps) {
    const { lead, titleLead, titleRest } = useIntlayer("landingHero");
    const { locale } = useLocale();
    return (
        <section aria-labelledby="hero-title" className="ld-hero" data-away="" id="top">
            <div className="ld-hero-pin">
                <div className="ld-hero-head">
                    <SourcePill />
                    <h1 className="ld-title" id="hero-title">
                        <span className="ld-line">
                            <span>{titleLead}</span>
                        </span>{" "}
                        <span className="ld-line" data-step="1">
                            <span>
                                {titleRest}
                                <span aria-hidden="true" className="ld-caret" />
                            </span>
                        </span>
                    </h1>
                    <p className="ld-hero-lead ld-settle" data-step="1">
                        {lead}
                    </p>
                    <div className="ld-actions ld-settle" data-step="2">
                        <StoreBadges lead="app-store" placement="hero" />
                        <QrButton placement="hero" />
                    </div>
                    <Proof {...proof} />
                </div>
                <div className="ld-fan">
                    {SIDES.map(({ pos, Screen }) => (
                        <div aria-hidden="true" className="ld-fan-slot" data-pos={pos} key={pos}>
                            <div className="ld-fan-card">
                                <PhoneFit dark>
                                    <Screen locale={locale} slot={pos} theme="dark" />
                                </PhoneFit>
                            </div>
                        </div>
                    ))}
                    <div aria-hidden="true" className="ld-fan-slot" data-away="" data-pos="c">
                        <PhoneFit>
                            <div className="contents" data-film-slot="">
                                <TypeFilm locale={locale} theme="light" />
                            </div>
                        </PhoneFit>
                    </div>
                </div>
            </div>
        </section>
    );
}
