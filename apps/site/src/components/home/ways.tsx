import { CAPTURE_WAYS, FILM_SECONDS } from "@/components/app-ui/capture-timing";
import { NewEntryScreen } from "@/components/app-ui/entry";
import { useIntlayer, useLocale } from "@/lib/intlayer";

import { DeviceFrame } from "./device-frame";

import "./ways.css";

export function Ways() {
    const { ways } = useIntlayer("landingSections");
    const { locale } = useLocale();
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
                <div className="ld-ways-b" data-reveal="group">
                    <div
                        aria-labelledby="how-title"
                        aria-orientation="vertical"
                        className="ld-ways-b-list ld-r"
                        data-away=""
                        role="tablist"
                        tabIndex={-1}
                    >
                        {CAPTURE_WAYS.map((way, index) => (
                            <button
                                aria-controls="ways-panel"
                                aria-selected={index === 0}
                                data-film={FILM_SECONDS[way]}
                                data-way={way}
                                id={`ways-tab-${way}`}
                                key={way}
                                role="tab"
                                tabIndex={index === 0 ? 0 : -1}
                                type="button"
                            >
                                <b>{ways[way].name}</b>
                                <span>{ways[way].line}</span>
                            </button>
                        ))}
                    </div>
                    <div
                        aria-labelledby={`ways-tab-${CAPTURE_WAYS[0]}`}
                        className="ld-ways-b-phone ld-r"
                        data-away=""
                        id="ways-panel"
                        role="tabpanel"
                        style={{ "--i": "1" }}
                        tabIndex={0}
                    >
                        <DeviceFrame device="iphone">
                            <div className="contents" data-take="play">
                                <NewEntryScreen fit locale={locale} theme="light" />
                            </div>
                        </DeviceFrame>
                    </div>
                </div>
            </div>
        </section>
    );
}
