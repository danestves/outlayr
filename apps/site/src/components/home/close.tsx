import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLatest, useTimers, useWhen } from "@outlayr/shared/lifecycle";
import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { openStoreOnIpad } from "@/components/get-app";
import { StoreBadges } from "@/components/store-badges";
import { GET_APP_ID } from "@/lib/download";
import { readSentence } from "@/lib/try-sentence";
import type { TryCurrency, TryEntry } from "@/lib/try-sentence";

import { QrButton } from "./qr-button";

import "./close.css";

const TYPE_MS = 70;
const HOLD_TICKS = 46;
const READY_TICKS = 3;
const FIRST_CHIP_TICKS = 6;
const CHIP_TICKS = 4;
const REDUCED_TICKS = 40;

interface Chip {
    label: string;
    value: ReactNode;
}

interface Card {
    amount: string;
    glyph: string;
    logo: string | null;
    name: string;
    sub: string;
}

function stage(section: HTMLElement | null) {
    if (section) {
        openStoreOnIpad();
    }
}

function useMoney() {
    const { locale } = useLocale();
    const { lang } = LANGUAGES[locale];
    // English visitors are mostly in the US; the other site languages are mostly euro countries.
    const fallback: TryCurrency = locale === "en" ? "USD" : "EUR";
    return (amount: number, currency: TryCurrency | null) =>
        new Intl.NumberFormat(lang, {
            currency: currency ?? fallback,
            currencyDisplay: "narrowSymbol",
            style: "currency",
        }).format(amount);
}

function useReading() {
    const copy = useIntlayer("landing-close");
    const money = useMoney();
    return (entry: TryEntry) => {
        const category = copy.categories[entry.category ?? "other"].value;
        const name = entry.name || (entry.category ? category : copy.expense.value);
        const day = entry.day === "yesterday" ? copy.yesterday.value : copy.today.value;
        const share = entry.amount !== null && entry.split ? entry.amount / 2 : entry.amount;
        const sub = [
            category,
            day,
            entry.repeats ? copy.monthly.value : null,
            entry.split ? copy.yourHalf.value : null,
        ];
        const chips: Chip[] = [
            ...(entry.amount === null
                ? []
                : [{ label: copy.chips.amount.value, value: money(entry.amount, entry.currency) }]),
            { label: copy.chips.merchant.value, value: name },
            { label: copy.chips.category.value, value: category },
            { label: copy.chips.date.value, value: day },
            ...(entry.repeats ? [{ label: copy.chips.repeats.value, value: copy.monthly.value }] : []),
            ...(entry.split
                ? [
                      {
                          label: copy.chips.split.value,
                          value: entry.splitWith ? copy.withName({ name: entry.splitWith }) : copy.inTwo.value,
                      },
                  ]
                : []),
        ];
        return {
            card: {
                amount: share === null ? "–" : `−${money(share, entry.currency)}`,
                glyph: name.charAt(0).toLocaleUpperCase(),
                logo: entry.logo,
                name,
                sub: sub.filter(Boolean).join(" · "),
            } satisfies Card,
            chips,
        };
    };
}

export function Close() {
    const { close } = useIntlayer("horizon");
    const copy = useIntlayer("landing-close");
    const read = useReading();
    const demos = copy.demos.map((sentence) => sentence.value);
    const lengths = useLatest(demos.map((sentence) => sentence.length));
    const [typed, setTyped] = useState("");
    const [touched, setTouched] = useState(false);
    const [demo, setDemo] = useState({ index: 0, tick: 0 });
    const [visible, setVisible] = useState(false);
    const timers = useTimers();
    const watchBox = useCallback((box: HTMLElement | null) => {
        if (!box) {
            return;
        }
        const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), {
            threshold: 0.25,
        });
        observer.observe(box);
        return () => observer.disconnect();
    }, []);
    // Types sample sentences only while the box is on screen and nobody has touched it.
    useWhen(visible && !touched, () => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
            setDemo({ index: 0, tick: (lengths.current[0] ?? 0) + REDUCED_TICKS });
            return;
        }
        const step = () => {
            setDemo(({ index, tick }) => {
                const length = lengths.current[index] ?? 0;
                return tick < length + HOLD_TICKS
                    ? { index, tick: tick + 1 }
                    : { index: (index + 1) % lengths.current.length, tick: 0 };
            });
            timers.after(TYPE_MS, step);
        };
        timers.after(TYPE_MS, step);
        return () => timers.clear();
    });

    const sentence = demos[demo.index] ?? "";
    const shown = touched ? typed : sentence.slice(0, Math.min(sentence.length, demo.tick));
    const ready = touched || demo.tick >= sentence.length + READY_TICKS;
    const reading = ready && shown.trim() ? read(readSentence(shown)) : null;
    const chipCount = touched
        ? Number.POSITIVE_INFINITY
        : Math.max(0, Math.floor((demo.tick - sentence.length - FIRST_CHIP_TICKS) / CHIP_TICKS) + 1);
    const chips = reading ? reading.chips.slice(0, chipCount) : [];
    const card: Card = reading?.card ?? {
        amount: "",
        glyph: "·",
        logo: null,
        name: touched ? copy.empty.yours.value : copy.empty.reading.value,
        sub: touched ? copy.empty.typeAbove.value : " ",
    };

    return (
        <section aria-labelledby="close-title" className="ld-close" id={GET_APP_ID} ref={stage}>
            <div className="ld-wrap">
                <div className="ld-close-head" data-reveal="group">
                    <h2 className="ld-close-title ld-r" id="close-title">
                        {close.lead} {close.rest}
                    </h2>
                    <p className="ld-close-line ld-r" style={{ "--i": "2" }}>
                        {copy.line}
                    </p>
                </div>
                <div className="ld-try" data-reveal="group" ref={watchBox}>
                    <label className="ld-r">
                        <span className="sr-only">{copy.label}</span>
                        <input
                            autoComplete="off"
                            id="try-sentence"
                            onChange={(event) => {
                                setTouched(true);
                                setTyped(event.target.value);
                            }}
                            onFocus={() => {
                                if (!touched) {
                                    setTouched(true);
                                    setTyped("");
                                }
                            }}
                            placeholder={copy.placeholder.value}
                            spellCheck={false}
                            type="text"
                            value={shown}
                        />
                    </label>
                    <div className="ld-r" style={{ "--i": "1" }}>
                        <output
                            aria-live={touched ? "polite" : "off"}
                            className="ld-entry"
                            data-pulse={ready && !touched ? "" : undefined}
                            htmlFor="try-sentence"
                            key={touched ? "typed" : `${demo.index}-${ready}`}
                        >
                            <span aria-hidden="true" className="ld-entry-icon">
                                {card.logo ? (
                                    <img alt="" height="46" src={`/media/logos/${card.logo}.webp`} width="46" />
                                ) : (
                                    card.glyph
                                )}
                            </span>
                            <span className="ld-entry-name">
                                <b>{card.name}</b>
                                <small>{card.sub}</small>
                            </span>
                            <span className="ld-entry-amount">{card.amount}</span>
                        </output>
                    </div>
                    <ul className="ld-try-chips ld-r" style={{ "--i": "2" }}>
                        {chips.map((chip) => (
                            <li className="ld-try-chip" key={chip.label}>
                                <span>{chip.label}</span>
                                <b>{chip.value}</b>
                            </li>
                        ))}
                    </ul>
                    <p className="ld-try-note ld-r" style={{ "--i": "3" }}>
                        {copy.note}
                    </p>
                </div>
                <div data-reveal="group">
                    <div className="ld-actions ld-r">
                        <StoreBadges lead="app-store" placement="closing" size="lg" />
                        <QrButton placement="close" />
                    </div>
                    <p className="ld-close-foot ld-r" style={{ "--i": "2" }}>
                        {close.line}
                    </p>
                </div>
            </div>
        </section>
    );
}
