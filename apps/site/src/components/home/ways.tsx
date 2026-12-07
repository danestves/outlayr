import type { AnimationEvent, FocusEvent, KeyboardEvent } from "react";
import { useState } from "react";
import { useIntlayer } from "react-intlayer";

import { CAPTURE_WAYS, FILM_SECONDS } from "@/components/app-ui/capture-timing";
import type { CaptureWay } from "@/components/app-ui/capture-timing";

import { DeviceFrame } from "./device-frame";
import { Replica, useReplicasLoaded } from "./replica";
import { useNear, useSeen } from "./use-clock";
import { useDarkTheme } from "./use-dark-theme";

import "./ways.css";

function Film({ way }: { way: CaptureWay }) {
    return (
        <Replica>
            {({ SayFilm, SnapFilm, TypeFilm }, locale) => {
                if (way === "say") {
                    return <SayFilm fit locale={locale} theme="light" />;
                }
                if (way === "snap") {
                    return <SnapFilm fit locale={locale} theme="light" />;
                }
                return <TypeFilm fit locale={locale} theme="light" />;
            }}
        </Replica>
    );
}

function Still() {
    return <Replica>{({ NewEntryScreen }, locale) => <NewEntryScreen fit locale={locale} theme="light" />}</Replica>;
}

function nextTab(key: string, at: number): number | null {
    switch (key) {
        case "ArrowLeft":
        case "ArrowUp": {
            return (at + CAPTURE_WAYS.length - 1) % CAPTURE_WAYS.length;
        }
        case "ArrowRight":
        case "ArrowDown": {
            return (at + 1) % CAPTURE_WAYS.length;
        }
        case "Home": {
            return 0;
        }
        case "End": {
            return CAPTURE_WAYS.length - 1;
        }
        default: {
            return null;
        }
    }
}

export function Ways() {
    const dark = useDarkTheme();
    const { ways } = useIntlayer("landingSections");
    const { ref, near } = useNear<HTMLDivElement>();
    const [state, setState] = useState({ at: 0, take: 0 });
    const { ref: phone, seen } = useSeen<HTMLDivElement>();
    const play = useReplicasLoaded(seen || state.take > 0);
    const [held, setHeld] = useState(false);
    const way = CAPTURE_WAYS[state.at] ?? "type";
    const select = (at: number) => setState((current) => ({ at, take: current.take + 1 }));
    const ended = (event: AnimationEvent<HTMLDivElement>) => {
        if (event.animationName !== "capture-clock") {
            return;
        }
        setState((current) => ({ at: (current.at + 1) % CAPTURE_WAYS.length, take: current.take + 1 }));
    };
    const onFocusHold = (event: FocusEvent<HTMLDivElement>) => {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
            return;
        }
        setHeld(true);
    };
    const onBlurHold = (event: FocusEvent<HTMLDivElement>) => {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
            return;
        }
        setHeld(false);
    };
    const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
        const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
        const active = document.activeElement;
        const focused = active instanceof HTMLButtonElement ? tabs.indexOf(active) : -1;
        const next = nextTab(event.key, focused === -1 ? Math.max(CAPTURE_WAYS.indexOf(way), 0) : focused);
        if (next === null) {
            return;
        }
        event.preventDefault();
        select(next);
        tabs[next]?.focus();
    };
    return (
        <section aria-labelledby="how-title" className="ld-sec ld-s2 ld-ways-sec" id="how">
            <div className="ld-wrap">
                <div className="ld-s2-head ld-center" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="how-title">
                        {ways.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "1" }}>
                        {ways.lead}
                    </p>
                </div>
                <div
                    className="ld-ways-b"
                    data-hold={held ? "" : undefined}
                    data-reveal="group"
                    onBlur={onBlurHold}
                    onFocus={onFocusHold}
                    ref={ref}
                >
                    <div
                        aria-labelledby="how-title"
                        aria-orientation="vertical"
                        className="ld-ways-b-list ld-r"
                        data-away={near ? undefined : ""}
                        onKeyDown={onTabKey}
                        role="tablist"
                        tabIndex={-1}
                    >
                        {CAPTURE_WAYS.map((entry, index) => (
                            <button
                                aria-controls="ways-panel"
                                aria-selected={entry === way}
                                id={`ways-tab-${entry}`}
                                key={entry}
                                onClick={() => select(index)}
                                role="tab"
                                tabIndex={entry === way ? 0 : -1}
                                type="button"
                            >
                                <b>{ways[entry].name}</b>
                                <span>{ways[entry].line}</span>
                                {entry === way && play ? (
                                    <i key={state.take} style={{ "--film": `${FILM_SECONDS[entry]}s` }} />
                                ) : null}
                            </button>
                        ))}
                    </div>
                    <div
                        aria-labelledby={`ways-tab-${way}`}
                        className="ld-ways-b-phone ld-r"
                        data-away={near ? undefined : ""}
                        id="ways-panel"
                        onAnimationEnd={ended}
                        ref={phone}
                        role="tabpanel"
                        style={{ "--i": "1" }}
                        tabIndex={0}
                    >
                        <DeviceFrame device="iphone" finish={dark ? "black" : "silver"}>
                            <div
                                className="contents"
                                data-take={play ? "play" : undefined}
                                key={play ? `${way}-${state.take}` : "still"}
                            >
                                {play ? <Film way={way} /> : <Still />}
                            </div>
                        </DeviceFrame>
                    </div>
                </div>
            </div>
        </section>
    );
}
