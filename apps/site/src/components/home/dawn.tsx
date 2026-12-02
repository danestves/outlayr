import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLoaderData } from "@tanstack/react-router";
import { Fragment } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { LocalizedLink } from "@/components/localized-link";
import { StoreBadges } from "@/components/store-badges";
import { PoweredBy } from "@/components/stripe-wordmark";
import { sway } from "@/lib/sway";

import { BankFeed } from "./bank-cards";
import { QrButton } from "./qr-button";
import { HeroPhone } from "./slots/hero-phone";
import { HeroWidget } from "./slots/hero-widget";
import { TodayCard } from "./slots/today-card";

import "./horizon.css";

const PLACEHOLDER = /(\{\{\w+\}\})/;

const TOKEN = /^\{\{(\w+)\}\}$/;

interface Word {
    id: string;
    text: string;
    index: number;
}

function words(text: string, from: number, prefix: string): Word[] {
    return text.split(" ").map((word, offset) => ({ id: `${prefix}${offset}`, index: from + offset, text: word }));
}

function Rise({ word }: { word: Word }) {
    return (
        <span className="hz-w" style={{ "--i": `${word.index}` }}>
            <span>{word.text}</span>
        </span>
    );
}

function Headline() {
    const { hero } = useIntlayer("home");
    const { hero: copy } = useIntlayer("horizon");
    const title = hero.title.value;
    const mark = copy.mark.value;
    const at = title.lastIndexOf(mark);
    if (at === -1) {
        return (
            <h1 className="hz-headline" id="hero-title">
                {title}
            </h1>
        );
    }
    const lead = words(title.slice(0, at).trim(), 0, "l");
    const marked = words(mark, lead.length, "m");
    return (
        <h1 className="hz-headline" id="hero-title">
            {lead.map((word) => (
                <span key={word.id}>
                    {word.index === lead.length - 1 ? <span className="hz-br" /> : null}
                    <Rise word={word} />{" "}
                </span>
            ))}
            <span className="hz-mark">
                {marked.map((word, offset) => (
                    <span key={word.id}>
                        <Rise word={word} />
                        {offset < marked.length - 1 ? " " : null}
                    </span>
                ))}
            </span>
        </h1>
    );
}

function fill(template: string, tokens: Record<string, ReactNode>) {
    return template.split(PLACEHOLDER).map((part, index) => {
        const name = TOKEN.exec(part)?.[1];
        const token = name ? tokens[name] : undefined;
        if (token === undefined) {
            return part;
        }
        return <Fragment key={`${name}-${index}`}>{token}</Fragment>;
    });
}

function Proof() {
    const { rating, stats } = useLoaderData({ from: "/{-$locale}/" });
    const { hero } = useIntlayer("horizon");
    const { locale } = useLocale();
    const week = stats?.week;
    const value = rating?.rating;
    if (!week && value === undefined) {
        return null;
    }
    const { lang } = LANGUAGES[locale];
    const format = new Intl.NumberFormat(lang);
    const ratingFormat = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return (
        <p className="hz-proof" data-live>
            {week ? (
                <span className="hz-nowrap">
                    <LocalizedLink to="/open">
                        {fill(hero.proofLink.value, {
                            entries: (
                                <span className="hz-num" data-count={week.entries}>
                                    {format.format(week.entries)}
                                </span>
                            ),
                        })}
                    </LocalizedLink>
                </span>
            ) : null}
            {week && value !== undefined ? <span aria-hidden="true">{" · "}</span> : null}
            {value === undefined ? null : (
                <span className="hz-nowrap">
                    {fill(hero.proofRating.value, {
                        rating: <span className="hz-num">{ratingFormat.format(value)}</span>,
                    })}
                </span>
            )}
        </p>
    );
}

function Layer({ children, depth, name }: { children: ReactNode; depth: number; name: string }) {
    return (
        <div className={`hz-layer hz-layer-${name}`} data-depth="" style={{ "--depth": `${depth}` }}>
            <div className="hz-rise">{children}</div>
        </div>
    );
}

export function Dawn() {
    const { bank, hero: copy } = useIntlayer("horizon");
    return (
        <div className="hz-dawn">
            <section aria-labelledby="hero-title" className="hz-hero" id="top">
                <div className="hz-intro">
                    <a className="hz-announce" href="#bank">
                        <span className="hz-announce-new">{bank.announce.new}</span>
                        <span aria-hidden="true" className="hz-announce-divider" />
                        <span className="hz-announce-text">{bank.announce.line}</span>
                        <span aria-hidden="true" className="hz-announce-divider hz-announce-divider-lockup" />
                        <PoweredBy className="hz-announce-powered" />
                        <span aria-hidden="true" className="hz-announce-arrow">
                            →
                        </span>
                    </a>
                    <Headline />
                    <p className="hz-lead">{copy.lead}</p>
                    <div className="hz-actions">
                        <StoreBadges lead="app-store" placement="hero" />
                        <span aria-hidden="true" className="hz-rule" />
                        <QrButton placement="hero" />
                    </div>
                    <Proof />
                </div>
                <div className="hz-stage" ref={sway}>
                    <div aria-hidden="true" className="hz-layer hz-layer-sun" data-depth="" style={{ "--depth": "5" }}>
                        <div className="hz-drift">
                            <div className="hz-rise">
                                <div className="hz-sun">
                                    <div className="hz-sun-disc" />
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="hz-stage-inner">
                        <Layer depth={12} name="day">
                            <TodayCard />
                        </Layer>
                        <Layer depth={8} name="phone">
                            <HeroPhone />
                        </Layer>
                        <Layer depth={22} name="widget">
                            <div className="hz-tilt">
                                <HeroWidget />
                            </div>
                        </Layer>
                        <Layer depth={16} name="bank">
                            <div aria-hidden="true">
                                <BankFeed />
                            </div>
                        </Layer>
                    </div>
                </div>
            </section>
            <div aria-hidden="true" className="hz-horizon" />
        </div>
    );
}
