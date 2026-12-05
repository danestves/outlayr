import { LANGUAGES } from "@outlayr/shared/i18n";
import { useTimers } from "@outlayr/shared/lifecycle";
import type { Timers } from "@outlayr/shared/lifecycle";
import { useLoaderData } from "@tanstack/react-router";
import { Fragment } from "react";
import type { AnimationEvent, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { LocalizedLink } from "@/components/localized-link";
import { StoreBadges } from "@/components/store-badges";
import { LICENSE, SOURCE_URL } from "@/lib/site";

import { QrButton } from "./qr-button";
import { Replica } from "./replica";
import { BudgetsPhone } from "./slots/budgets-phone";
import { playWay, WayFilm } from "./slots/capture-film";
import { InsightsPhone } from "./slots/insights-phone";
import { LogPhone } from "./slots/log-phone";
import { PhoneFit } from "./slots/phone-fit";
import type { SlotProps } from "./slots/placeholder";
import { useSeen } from "./use-clock";

import "./landing.css";
import "./hero.css";

const PLACEHOLDER = /(\{\{\w+\}\})/;
const TOKEN = /^\{\{(\w+)\}\}$/;
const FILM_HOLD_MS = 3000;
const FILM_IN_VIEW = 0.3;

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

function watchFilm(slot: HTMLElement | null) {
    if (!slot) {
        return;
    }
    let away = true;
    const sync = () => slot.toggleAttribute("data-away", away || document.hidden);
    const observer = new IntersectionObserver(
        ([entry]) => {
            away = !entry?.isIntersecting;
            if (!away && !slot.querySelector("[data-take]")) {
                playWay(slot, "type");
            }
            sync();
        },
        { threshold: FILM_IN_VIEW }
    );
    observer.observe(slot);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
        observer.disconnect();
        document.removeEventListener("visibilitychange", sync);
    };
}

function replayFilm(event: AnimationEvent<HTMLElement>, timers: Timers) {
    const slot = event.currentTarget;
    if (event.animationName !== "capture-clock") {
        return;
    }
    timers.after(FILM_HOLD_MS, () => playWay(slot, "type"));
}

function Proof() {
    const { rating, stats } = useLoaderData({ from: "/{-$locale}/" });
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
                {fill(hero.proofLink.value, {
                    entries: (
                        <b className="ld-num" data-count={week.entries}>
                            {format.format(week.entries)}
                        </b>
                    ),
                })}
            </LocalizedLink>,
            <span key="people">
                {fill(people.value, {
                    countries: <b className="ld-num">{format.format(week.countries)}</b>,
                    people: <b className="ld-num">{format.format(week.people)}</b>,
                })}
            </span>
        );
    }
    if (value !== undefined) {
        parts.push(
            <span key="rating">
                {fill(hero.proofRating.value, { rating: <b className="ld-num">{ratingFormat.format(value)}</b> })}
            </span>
        );
    }
    if (parts.length === 0) {
        return null;
    }
    return (
        <p className="ld-proof ld-fadeup" data-live data-step="3">
            {parts.map((part, index) => (
                <Fragment key={index}>
                    {index > 0 ? <span aria-hidden="true">{" · "}</span> : null}
                    {part}
                </Fragment>
            ))}
        </p>
    );
}

function AccountsPhone({ theme = "dark" }: SlotProps) {
    return (
        <PhoneFit dark={theme === "dark"}>
            <Replica>{({ AccountsScreen }, locale) => <AccountsScreen locale={locale} theme={theme} />}</Replica>
        </PhoneFit>
    );
}

const SIDES = [
    { pos: "l2", Phone: LogPhone },
    { pos: "r2", Phone: AccountsPhone },
    { pos: "l1", Phone: InsightsPhone },
    { pos: "r1", Phone: BudgetsPhone },
] as const;

function SourcePill() {
    const { source } = useIntlayer("landingHero");
    return (
        <a className="ld-source-pill ld-fadeup" data-step="0" href={SOURCE_URL}>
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

export function Hero() {
    const { lead, titleLead, titleRest } = useIntlayer("landingHero");
    const timers = useTimers();
    const { ref: watch, seen } = useSeen<HTMLElement>();
    return (
        <section
            aria-labelledby="hero-title"
            className="ld-hero"
            data-away={seen ? undefined : ""}
            id="top"
            ref={watch}
        >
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
                    <p className="ld-hero-lead ld-fadeup" data-step="1">
                        {lead}
                    </p>
                    <div className="ld-actions ld-fadeup" data-step="2">
                        <StoreBadges lead="app-store" placement="hero" />
                        <QrButton placement="hero" />
                    </div>
                    <Proof />
                </div>
                <div className="ld-fan">
                    {SIDES.map(({ pos, Phone }) => (
                        <div aria-hidden="true" className="ld-fan-slot" data-pos={pos} key={pos}>
                            <div className="ld-fan-card">
                                <Phone theme="dark" />
                            </div>
                        </div>
                    ))}
                    <div
                        aria-hidden="true"
                        className="ld-fan-slot"
                        data-pos="c"
                        onAnimationEnd={(event) => replayFilm(event, timers)}
                        ref={watchFilm}
                    >
                        <WayFilm way="type" />
                    </div>
                </div>
            </div>
        </section>
    );
}
