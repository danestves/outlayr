import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { BrandLogo } from "./brand-logo";

import "./sections.css";
import { lengthOf, reveal, tokensOf } from "./sentence";
import type { ShownToken } from "./sentence";
import { useClock, useSeen } from "./use-clock";

const STEP_MS = 100;
const LOOP = 90;
const STILL = 70;
const WAVE_BARS = 10;
const SCAN_TOP = 6;
const SCAN_TRAVEL = 66;

const TYPE_START = 4;
const TYPE_PACE = 1.3;
const TYPE_TAGGED = 30;
const HEARD_AT = 22;
const SPEAK_PACE = 1.1;
const SAY_TAGGED = 48;
const SCAN_FRAMES = 18;
const SNAP_TAGGED = 58;

function Sentence({ tokens }: { tokens: ShownToken[] }) {
    return tokens.map((token, index) => (
        <span className="ld-tk" data-kind={token.kind} data-on={token.on ? "" : undefined} key={index}>
            {token.text}
        </span>
    ));
}

function Chips({ chips, filled }: { chips: string[]; filled: number }) {
    return chips.map((chip, index) => (
        <span
            className="ld-chip"
            data-dashed={index < filled ? undefined : ""}
            key={chip}
            style={{ "--i": `${index}` }}
        >
            {chip}
        </span>
    ));
}

function Tile({ children, chips }: { children: ReactNode; chips: ReactNode }) {
    const { ways } = useIntlayer("landingSections");
    return (
        <div aria-hidden="true" className="ld-tile">
            <div className="ld-tile-head">
                <span className="ld-tile-x">✕</span>
                <span>{ways.sheet}</span>
            </div>
            {children}
            <div className="ld-chips">{chips}</div>
            <div className="ld-tile-add">{ways.add}</div>
        </div>
    );
}

function TypeTile({ t }: { t: number }) {
    const { ways } = useIntlayer("landingSections");
    const tokens = tokensOf(ways.type.sentence.value);
    const typed = Math.max(0, Math.floor((t - TYPE_START) / TYPE_PACE));
    const tagged = t > TYPE_TAGGED;
    return (
        <Tile chips={tagged ? <Chips chips={ways.type.chips.map((chip) => chip.value)} filled={1} /> : null}>
            <div className="ld-tile-text">
                <Sentence tokens={reveal(tokens, typed, tagged)} />
                {typed < lengthOf(tokens) ? <span className="ld-tile-caret" /> : null}
            </div>
        </Tile>
    );
}

function SayTile({ t }: { t: number }) {
    const { ways } = useIntlayer("landingSections");
    const heard = Math.max(0, Math.floor((t - HEARD_AT) / SPEAK_PACE));
    const tagged = t > SAY_TAGGED;
    return (
        <Tile chips={tagged ? <Chips chips={ways.say.chips.map((chip) => chip.value)} filled={1} /> : null}>
            <div className="ld-tile-text">
                {t < HEARD_AT ? (
                    <span className="ld-listening">
                        <span className="ld-wave">
                            {Array.from({ length: WAVE_BARS }, (_, bar) => (
                                <i key={bar} />
                            ))}
                        </span>
                        {ways.listening}
                    </span>
                ) : (
                    <Sentence tokens={reveal(tokensOf(ways.say.sentence.value), heard, tagged)} />
                )}
            </div>
        </Tile>
    );
}

function SnapTile({ t }: { t: number }) {
    const { ways } = useIntlayer("landingSections");
    const scanned = Math.min(1, Math.max(0, (t - TYPE_START) / SCAN_FRAMES));
    const read = Math.max(0, Math.floor((t - HEARD_AT) / SPEAK_PACE));
    const tagged = t > SNAP_TAGGED;
    return (
        <Tile chips={tagged ? <Chips chips={ways.snap.chips.map((chip) => chip.value)} filled={2} /> : null}>
            <div className="ld-tile-snap">
                <div className="ld-receipt">
                    <BrandLogo domain="mercadona.es" radius={4} size={14} />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <span
                        className="ld-receipt-scan"
                        style={{ opacity: t < HEARD_AT ? 1 : 0, top: `${SCAN_TOP + scanned * SCAN_TRAVEL}px` }}
                    />
                </div>
                <div>
                    <Sentence tokens={reveal(tokensOf(ways.snap.sentence.value), read, tagged)} />
                </div>
            </div>
        </Tile>
    );
}

export function Ways() {
    const { ways } = useIntlayer("landingSections");
    const { ref, seen } = useSeen<HTMLUListElement>();
    const { reduced, tick } = useClock(STEP_MS, seen);
    const t = reduced ? STILL : tick % LOOP;
    const cards = [
        { copy: ways.type, id: "type", tile: <TypeTile t={t} /> },
        { copy: ways.say, id: "say", tile: <SayTile t={t} /> },
        { copy: ways.snap, id: "snap", tile: <SnapTile t={t} /> },
    ];
    return (
        <section aria-labelledby="how-title" className="ld-sec ld-s2 ld-ways-sec" id="how">
            <div className="ld-wrap ld-center">
                <div className="ld-s2-head" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="how-title">
                        {ways.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "1" }}>
                        {ways.lead}
                    </p>
                </div>
                <ul className="ld-ways" data-reveal="group" ref={ref}>
                    {cards.map((card, index) => (
                        <li className="ld-way ld-r" key={card.id} style={{ "--i": `${index}` }}>
                            {card.tile}
                            <h3>{card.copy.name}</h3>
                            <p>{card.copy.line}</p>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
