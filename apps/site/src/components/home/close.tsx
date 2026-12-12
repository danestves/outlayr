import { useCast } from "@/components/app-ui/canvas";
import { LogScreen } from "@/components/app-ui/log";
import { StoreBadges } from "@/components/store-badges";
import { useCopy, useLocale } from "@/lib/copy";
import { GET_APP_ID } from "@/lib/download";
import { readingOf } from "@/lib/try-reading";
import type { Reading } from "@/lib/try-reading";

import { DeviceFrame } from "./device-frame";

import "./close.css";

/** scripts/close.ts rewrites every data-try part as the visitor types. */
function Icon({ className, reading, size }: { className: string; reading: Reading; size: number }) {
    return (
        <span aria-hidden="true" className={className} data-size={size} data-try="icon">
            {reading.logo ? (
                <img alt="" height={size} loading="lazy" src={`/media/logos/${reading.logo}.webp`} width={size} />
            ) : (
                reading.glyph
            )}
        </span>
    );
}

export function Close() {
    const copy = useCopy("landing-close");
    const { locale } = useLocale();
    const { currency } = useCast();
    const reading = readingOf(copy.demo, copy, currency, locale);
    return (
        <section aria-labelledby="close-title" className="ld-close" data-currency={currency} id={GET_APP_ID}>
            <div className="ld-wrap">
                <div className="ld-close-grid" data-reveal="group">
                    <div className="ld-close-left">
                        <h2 className="ld-close-title ld-r" id="close-title">
                            {copy.title}
                        </h2>
                        <p className="ld-close-line ld-r" style={{ "--i": "1" }}>
                            {copy.line}
                        </p>
                        <label className="ld-close-try ld-r" style={{ "--i": "2" }}>
                            <span className="sr-only">{copy.label}</span>
                            <input
                                autoComplete="off"
                                defaultValue={copy.demo}
                                placeholder={copy.placeholder}
                                spellCheck={false}
                                type="text"
                            />
                        </label>
                        <div aria-live="polite" className="ld-close-parsed ld-r" data-try="card" style={{ "--i": "3" }}>
                            <div className="ld-close-parsed-line">
                                <Icon className="ld-close-parsed-icon" reading={reading} size={44} />
                                <span className="ld-close-parsed-name">
                                    <b data-try="name">{reading.name}</b>
                                    <small data-try="sub">{reading.sub}</small>
                                </span>
                                <span className="ld-close-parsed-amount" data-try="amount">
                                    {reading.amount}
                                </span>
                            </div>
                            <ul className="ld-close-fields" data-try="fields">
                                {reading.fields.map((field) => (
                                    <li key={field.label}>
                                        <span>{field.label}</span>
                                        <b>{field.value}</b>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className="ld-close-stores ld-r" style={{ "--i": "4" }}>
                            <StoreBadges lead="app-store" placement="closing" size="md" />
                        </div>
                        <p className="ld-close-note ld-r" style={{ "--i": "5" }}>
                            {copy.note}
                        </p>
                    </div>
                    <div className="ld-close-phone ld-r" style={{ "--i": "1" }}>
                        <DeviceFrame device="iphone">
                            <div className="ld-close-screen">
                                <LogScreen className="light-only" fit locale={locale} scrollY={-64} theme="light" />
                                <LogScreen className="dark-only" fit locale={locale} scrollY={-64} theme="dark" />
                                <div aria-hidden="true" className="ld-close-row" data-try="card">
                                    <Icon className="ld-close-row-icon" reading={reading} size={34} />
                                    <span className="ld-close-row-name">
                                        <b data-try="name">{reading.name}</b>
                                        <small data-try="sub">{reading.sub}</small>
                                    </span>
                                    <span className="ld-close-row-amount" data-try="amount">
                                        {reading.amount}
                                    </span>
                                </div>
                            </div>
                        </DeviceFrame>
                    </div>
                </div>
            </div>
        </section>
    );
}
