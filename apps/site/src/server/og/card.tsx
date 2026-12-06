import geistMono500 from "@fontsource/geist-mono/files/geist-mono-latin-500-normal.woff?inline";
import geist400 from "@fontsource/geist/files/geist-latin-400-normal.woff?inline";
import geist600 from "@fontsource/geist/files/geist-latin-600-normal.woff?inline";
import serif400 from "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff?inline";
import type { Locale } from "@outlayr/shared/i18n";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { Resvg } from "@resvg/resvg-js";
import { getIntlayer } from "intlayer";
import type { CSSProperties } from "react";
import satori from "satori";

import { hasKey } from "@/lib/has-key";
import type { OgAccent, OgCard } from "@/lib/og";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";

import markInk from "../../../public/brand-kit/outlayr-mark-ink.svg?inline";
import mark from "../../../public/brand-kit/outlayr-mark-white.svg?inline";
import oriCelebrating from "./ori-celebrating.png?inline";
import oriPoint from "./ori-point.png?inline";
import oriThinking from "./ori-thinking.png?inline";
import oriWave from "./ori-wave.png?inline";
import ori from "./ori.png?inline";

const ACCENTS = {
    amber: "#f2a93b",
    blue: "#5b8def",
    green: "#3fd99b",
    vermilion: "#e2643f",
} as const satisfies Record<OgAccent, string>;

const BACKGROUND = "#131209";
const FOREGROUND = "#fafaf9";
const MUTED = "#a8a29e";
const PAPER = "#f1f0ea";
const PAPER_INK = "#17150f";
const PAPER_MUTED = "#6b6557";
const GREEN = "#3fd99b";
const RULE = "#2e2d24";
const TINT = "#e2643f";

// Only the circle's top 400px and left 480px are on the card, so bands are sized to that slice and the last one fills.
const FLAGS = {
    AR: { bands: ["#74acdf", "#ffffff", "#74acdf"], direction: "column", ink: "#74acdf", size: 134 },
    CO: { bands: ["#fcd116", "#003893", "#ce1126"], direction: "column", ink: "#fcd116", size: 140 },
    MX: { bands: ["#006847", "#ffffff", "#ce1126"], direction: "row", ink: "#5fd08f", size: 160 },
    VE: { bands: ["#ffcc00", "#00247d", "#cf142b"], direction: "column", ink: "#ffcc00", size: 140 },
} as const satisfies Record<
    string,
    { bands: readonly string[]; direction: "column" | "row"; ink: string; size: number }
>;

const bytes = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

const FONTS = [
    { data: bytes(geist400), name: "Geist", style: "normal", weight: 400 },
    { data: bytes(geist600), name: "Geist", style: "normal", weight: 600 },
    { data: bytes(geistMono500), name: "Geist Mono", style: "normal", weight: 500 },
    { data: bytes(serif400), name: "Serif", style: "normal", weight: 400 },
] as const;

const DARK_ROOT: CSSProperties = {
    backgroundColor: BACKGROUND,
    boxSizing: "border-box",
    color: FOREGROUND,
    display: "flex",
    flexDirection: "column",
    fontFamily: "Geist",
    height: "100%",
    justifyContent: "space-between",
    padding: 72,
    position: "relative",
    width: "100%",
};

const PAPER_ROOT: CSSProperties = {
    backgroundColor: PAPER,
    boxSizing: "border-box",
    color: PAPER_INK,
    display: "flex",
    flexDirection: "column",
    fontFamily: "Geist",
    height: "100%",
    padding: 72,
    position: "relative",
    width: "100%",
};

const clamp = (lines: number) => ({ display: "block" as const, lineClamp: lines });

function titleSize(title: string): number {
    const { length } = [...title];
    if (length <= 20) {
        return 92;
    }
    if (length <= 34) {
        return 78;
    }
    return length <= 64 ? 66 : 54;
}

const tracking = (fontSize: number) => Math.round(fontSize * -0.048);

function priceSize(price: string): number {
    return [...price].length <= 7 ? 168 : 140;
}

function figureSize(figure: string): number {
    const { length } = [...figure];
    if (length <= 10) {
        return 168;
    }
    return length <= 14 ? 110 : 64;
}

function dayLabel(day: string, locale: Locale): string {
    return new Intl.DateTimeFormat(LANGUAGES[locale].date, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        year: "numeric",
    })
        .format(new Date(`${day}T00:00:00Z`))
        .toUpperCase();
}

function regionName(country: string, locale: Locale): string {
    return new Intl.DisplayNames([LANGUAGES[locale].date], { type: "region" }).of(country) ?? country;
}

function Brand({ ink = false, label }: { ink?: boolean; label?: string }) {
    return (
        <div style={{ alignItems: "center", display: "flex", justifyContent: "space-between", width: "100%" }}>
            <div style={{ alignItems: "center", display: "flex", gap: 14 }}>
                <img alt="" height={40} src={ink ? markInk : mark} width={40} />
                <span style={{ fontSize: 32, fontWeight: 600, letterSpacing: -0.5 }}>Outlayr</span>
            </div>
            {label ? (
                <span
                    style={{
                        color: ink ? PAPER_MUTED : MUTED,
                        fontFamily: "Geist Mono",
                        fontSize: 22,
                        letterSpacing: 2,
                    }}
                >
                    {label}
                </span>
            ) : null}
        </div>
    );
}

function DefaultCard({ card, kicker }: { card: OgCard; kicker: string }) {
    const accent = ACCENTS[card.accent];
    return (
        <div style={DARK_ROOT}>
            <div
                style={{
                    backgroundImage: `linear-gradient(180deg, ${accent} 0%, ${accent}b0 45%, ${accent}1a 100%)`,
                    borderRadius: 9999,
                    height: 760,
                    left: 760,
                    position: "absolute",
                    top: 330,
                    width: 760,
                }}
            />
            <img alt="" height={248} src={ori} style={{ left: 916, position: "absolute", top: 96 }} width={260} />
            <div style={{ alignItems: "center", display: "flex", gap: 16 }}>
                <img alt="" height={52} src={mark} width={52} />
                <span style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1 }}>Outlayr</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", width: 720 }}>
                {kicker ? (
                    <span style={{ color: accent, fontFamily: "Geist Mono", fontSize: 26, fontWeight: 500 }}>
                        {kicker}
                    </span>
                ) : null}
                <div
                    style={{
                        display: "block",
                        fontSize: titleSize(card.title),
                        fontWeight: 600,
                        letterSpacing: -2,
                        lineClamp: 3,
                        lineHeight: 1.06,
                        marginTop: kicker ? 20 : 0,
                    }}
                >
                    {card.title}
                </div>
                {card.subtitle ? (
                    <div
                        style={{
                            color: MUTED,
                            display: "block",
                            fontSize: 28,
                            lineClamp: 2,
                            lineHeight: 1.36,
                            marginTop: 24,
                            width: 660,
                        }}
                    >
                        {card.subtitle}
                    </div>
                ) : null}
            </div>
        </div>
    );
}

function Template({ card, kicker }: { card: OgCard; kicker: string }) {
    const copy = getIntlayer("og", card.locale);

    switch (card.kind) {
        case "blog": {
            const byline =
                card.day && card.minutes
                    ? `${dayLabel(card.day, card.locale)} · ${copy.minutes.replace("{minutes}", String(card.minutes))}`.toUpperCase()
                    : null;
            return (
                <div style={PAPER_ROOT}>
                    <Brand ink label={kicker.toUpperCase()} />
                    <div style={{ display: "flex", flexDirection: "column", marginTop: 64, width: 880 }}>
                        <div style={{ backgroundColor: TINT, height: 4, width: 72 }} />
                        <div
                            style={{
                                ...clamp(3),
                                fontFamily: "Serif",
                                fontSize: 88,
                                lineHeight: 1,
                                marginTop: 28,
                            }}
                        >
                            {card.title}
                        </div>
                    </div>
                    <div
                        style={{
                            alignItems: "center",
                            bottom: 72,
                            color: PAPER_MUTED,
                            display: "flex",
                            fontFamily: "Geist Mono",
                            fontSize: 22,
                            gap: 16,
                            left: 72,
                            position: "absolute",
                        }}
                    >
                        <span style={{ color: PAPER_INK, fontFamily: "Geist", fontSize: 24, fontWeight: 600 }}>
                            Daniel Esteves
                        </span>
                        {byline ? <span>{byline}</span> : null}
                    </div>
                    <img
                        alt=""
                        height={210}
                        src={oriThinking}
                        style={{ bottom: 40, position: "absolute", right: 24 }}
                        width={221}
                    />
                </div>
            );
        }
        case "country": {
            const { country } = card;
            const flag = country && hasKey(FLAGS, country) ? FLAGS[country] : null;
            const accent = ACCENTS[card.accent];
            const label = (country ? `${kicker} · ${regionName(country, card.locale)}` : kicker).toUpperCase();
            return (
                <div style={DARK_ROOT}>
                    <div
                        style={{
                            backgroundImage: flag
                                ? undefined
                                : `linear-gradient(180deg, ${accent} 0%, ${accent}b0 45%, ${accent}1a 100%)`,
                            borderRadius: 9999,
                            display: "flex",
                            flexDirection: flag?.direction ?? "column",
                            height: 720,
                            left: 720,
                            overflow: "hidden",
                            position: "absolute",
                            top: 230,
                            width: 720,
                        }}
                    >
                        {flag
                            ? flag.bands.map((color, index) => (
                                  <div
                                      key={index}
                                      style={{
                                          backgroundColor: color,
                                          display: "flex",
                                          flexBasis: flag.size,
                                          flexGrow: index === flag.bands.length - 1 ? 1 : 0,
                                          flexShrink: 0,
                                      }}
                                  />
                              ))
                            : null}
                    </div>
                    <img
                        alt=""
                        height={248}
                        src={oriWave}
                        style={{ left: 900, position: "absolute", top: 70 }}
                        width={273}
                    />
                    <Brand />
                    <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
                        <span
                            style={{
                                color: flag ? flag.ink : accent,
                                fontFamily: "Geist Mono",
                                fontSize: 24,
                                letterSpacing: 2,
                            }}
                        >
                            {label}
                        </span>
                        <div
                            style={{
                                ...clamp(3),
                                fontSize: 64,
                                fontWeight: 600,
                                letterSpacing: -2,
                                lineHeight: 1.05,
                                marginTop: 18,
                            }}
                        >
                            {card.title}
                        </div>
                        {card.subtitle ? (
                            <div
                                style={{
                                    ...clamp(2),
                                    color: MUTED,
                                    fontFamily: "Geist Mono",
                                    fontSize: 22,
                                    marginTop: 28,
                                }}
                            >
                                {card.subtitle}
                            </div>
                        ) : null}
                    </div>
                </div>
            );
        }
        case "pricing": {
            const yearly = `${copy.yearly.replace("{price}", card.yearly)} · ${copy.noAds}`.toUpperCase();
            return (
                <div style={DARK_ROOT}>
                    <div
                        style={{
                            backgroundImage: `linear-gradient(180deg, ${GREEN} 0%, ${GREEN}b0 45%, ${GREEN}1a 100%)`,
                            borderRadius: 9999,
                            height: 720,
                            left: 780,
                            position: "absolute",
                            top: 300,
                            width: 720,
                        }}
                    />
                    <img
                        alt=""
                        height={300}
                        src={oriCelebrating}
                        style={{ left: 860, position: "absolute", top: 120 }}
                        width={327}
                    />
                    <Brand label={kicker.toUpperCase()} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                        <span style={{ color: MUTED, fontSize: 32 }}>Outlayr Pro</span>
                        <div style={{ alignItems: "baseline", display: "flex", gap: 12 }}>
                            <span
                                style={{
                                    fontSize: priceSize(card.monthly),
                                    fontWeight: 600,
                                    letterSpacing: tracking(priceSize(card.monthly)),
                                    lineHeight: 1,
                                }}
                            >
                                {card.monthly}
                            </span>
                            <span style={{ color: MUTED, fontSize: 40 }}>{copy.perMonth}</span>
                        </div>
                        <span style={{ color: GREEN, fontFamily: "Geist Mono", fontSize: 24, marginTop: 20 }}>
                            {yearly}
                        </span>
                    </div>
                </div>
            );
        }
        case "tool": {
            return (
                <div style={DARK_ROOT}>
                    <Brand label={kicker.toUpperCase()} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                        {card.figure && card.when ? (
                            <>
                                <div
                                    style={{
                                        ...clamp(2),
                                        color: MUTED,
                                        fontFamily: "Geist Mono",
                                        fontSize: 26,
                                        letterSpacing: 2,
                                        width: 720,
                                    }}
                                >
                                    {`${card.title} · ${card.when}`.toUpperCase()}
                                </div>
                                <span
                                    style={{
                                        color: GREEN,
                                        fontSize: figureSize(card.figure),
                                        fontWeight: 600,
                                        letterSpacing: tracking(figureSize(card.figure)),
                                        lineHeight: 1.05,
                                    }}
                                >
                                    {card.figure}
                                </span>
                            </>
                        ) : (
                            <div
                                style={{
                                    ...clamp(2),
                                    fontSize: 64,
                                    fontWeight: 600,
                                    letterSpacing: -2,
                                    lineHeight: 1.05,
                                    width: 1000,
                                }}
                            >
                                {card.title}
                            </div>
                        )}
                        <div
                            style={{
                                backgroundColor: RULE,
                                display: "flex",
                                height: 2,
                                marginBottom: 24,
                                marginTop: 24,
                                width: 700,
                            }}
                        />
                        {card.subtitle ? (
                            <div style={{ ...clamp(2), color: MUTED, fontSize: 28, width: 1000 }}>{card.subtitle}</div>
                        ) : null}
                    </div>
                    <img
                        alt=""
                        height={240}
                        src={oriPoint}
                        style={{ position: "absolute", right: 72, top: 110 }}
                        width={284}
                    />
                </div>
            );
        }
        case "legal": {
            const effective = copy.effective.replace("{date}", dayLabel(card.day, card.locale)).toUpperCase();
            return (
                <div style={DARK_ROOT}>
                    <span
                        style={{
                            color: TINT,
                            fontFamily: "Serif",
                            fontSize: 560,
                            lineHeight: 1,
                            position: "absolute",
                            right: 90,
                            top: 10,
                        }}
                    >
                        §
                    </span>
                    <Brand />
                    <div style={{ display: "flex", flexDirection: "column", width: 720 }}>
                        <span style={{ color: MUTED, fontFamily: "Geist Mono", fontSize: 22, letterSpacing: 2 }}>
                            {effective}
                        </span>
                        <div
                            style={{
                                ...clamp(3),
                                fontSize: 76,
                                fontWeight: 600,
                                letterSpacing: -2,
                                lineHeight: 1.05,
                                marginTop: 18,
                            }}
                        >
                            {card.title}
                        </div>
                        {card.subtitle ? (
                            <div
                                style={{
                                    ...clamp(2),
                                    color: MUTED,
                                    fontSize: 28,
                                    lineHeight: 1.35,
                                    marginTop: 22,
                                }}
                            >
                                {card.subtitle}
                            </div>
                        ) : null}
                    </div>
                </div>
            );
        }
        default: {
            return <DefaultCard card={card} kicker={kicker} />;
        }
    }
}

export async function renderOgPng(card: OgCard, kicker: string): Promise<Uint8Array<ArrayBuffer>> {
    const svg = await satori(<Template card={card} kicker={kicker} />, {
        fonts: [...FONTS],
        height: OG_HEIGHT,
        width: OG_WIDTH,
    });
    return new Uint8Array(new Resvg(svg, { fitTo: { mode: "width", value: OG_WIDTH } }).render().asPng());
}
