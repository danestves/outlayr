import geistMono500 from "@fontsource/geist-mono/files/geist-mono-latin-500-normal.woff?inline";
import geist400 from "@fontsource/geist/files/geist-latin-400-normal.woff?inline";
import geist600 from "@fontsource/geist/files/geist-latin-600-normal.woff?inline";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";

import type { OgAccent, OgCard } from "@/lib/og";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";

import mark from "../../../public/brand-kit/outlayr-mark-white.svg?inline";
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

const bytes = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

const FONTS = [
    { data: bytes(geist400), name: "Geist", style: "normal", weight: 400 },
    { data: bytes(geist600), name: "Geist", style: "normal", weight: 600 },
    { data: bytes(geistMono500), name: "Geist Mono", style: "normal", weight: 500 },
] as const;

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

function Card({ card, kicker }: { card: OgCard; kicker: string }) {
    const accent = ACCENTS[card.accent];
    return (
        <div
            style={{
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
            }}
        >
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

export async function renderOgPng(card: OgCard, kicker: string): Promise<Uint8Array<ArrayBuffer>> {
    const svg = await satori(<Card card={card} kicker={kicker} />, {
        fonts: [...FONTS],
        height: OG_HEIGHT,
        width: OG_WIDTH,
    });
    return new Uint8Array(new Resvg(svg, { fitTo: { mode: "width", value: OG_WIDTH } }).render().asPng());
}
