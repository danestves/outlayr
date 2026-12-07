import { use, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { formatAmount } from "@/components/app-ui/money";
import { openStoreOnIpad } from "@/components/get-app";
import { StoreBadges } from "@/components/store-badges";
import { GET_APP_ID } from "@/lib/download";
import { readSentence } from "@/lib/try-sentence";
import type { TryEntry } from "@/lib/try-sentence";

import { DeviceFrame } from "./device-frame";
import { CastContext, Replica } from "./replica";
import { useDarkTheme } from "./use-dark-theme";

import "./close.css";

interface Field {
    label: string;
    value: ReactNode;
}

function stage(section: HTMLElement | null) {
    if (section) {
        openStoreOnIpad();
    }
}

export function Close() {
    const copy = useIntlayer("landing-close");
    const { locale } = useLocale();
    const cast = use(CastContext);
    const dark = useDarkTheme();
    const theme = dark ? "dark" : "light";
    const [value, setValue] = useState<string>(copy.demo.value);
    if (!cast) {
        throw new Error("Close renders inside CastContext.");
    }
    const entry = value.trim() ? readSentence(value) : null;
    const money = (amount: number, code: string | null) => formatAmount(amount, code ?? cast.currency, locale);

    const read = (parsed: TryEntry) => {
        const category = parsed.category ? copy.categories[parsed.category].value : copy.categories.other.value;
        const name = parsed.name || (parsed.category ? category : copy.expense.value);
        const day = parsed.day === "yesterday" ? copy.yesterday.value : copy.today.value;
        const share = parsed.amount !== null && parsed.split ? parsed.amount / 2 : parsed.amount;
        const fields: Field[] = [
            ...(parsed.amount === null
                ? []
                : [{ label: copy.chips.amount.value, value: money(parsed.amount, parsed.currency) }]),
            ...(parsed.name ? [{ label: copy.chips.merchant.value, value: parsed.name }] : []),
            { label: copy.chips.category.value, value: category },
            { label: copy.chips.date.value, value: day },
            ...(parsed.repeats ? [{ label: copy.chips.repeats.value, value: copy.monthly.value }] : []),
            ...(parsed.split
                ? [
                      {
                          label: copy.chips.split.value,
                          value: parsed.splitWith ? copy.withName({ name: parsed.splitWith }) : copy.inTwo.value,
                      },
                  ]
                : []),
        ];
        const sub = [category, day, parsed.repeats ? copy.monthly.value : "", parsed.split ? copy.yourHalf.value : ""]
            .filter((part) => part.length > 0)
            .join(" · ");
        return {
            amount: share === null ? "" : `−${money(share, parsed.currency)}`,
            fields,
            glyph: name.charAt(0).toLocaleUpperCase(),
            logo: parsed.logo,
            name,
            sub,
        };
    };

    const reading = entry ? read(entry) : null;

    return (
        <section aria-labelledby="close-title" className="ld-close" id={GET_APP_ID} ref={stage}>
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
                                onChange={(event) => setValue(event.target.value)}
                                placeholder={copy.placeholder.value}
                                spellCheck={false}
                                type="text"
                                value={value}
                            />
                        </label>
                        {reading ? (
                            <div aria-live="polite" className="ld-close-parsed ld-r" style={{ "--i": "3" }}>
                                <div className="ld-close-parsed-line">
                                    <span aria-hidden="true" className="ld-close-parsed-icon">
                                        {reading.logo ? (
                                            <img
                                                alt=""
                                                height="44"
                                                src={`/media/logos/${reading.logo}.webp`}
                                                width="44"
                                            />
                                        ) : (
                                            reading.glyph
                                        )}
                                    </span>
                                    <span className="ld-close-parsed-name">
                                        <b>{reading.name}</b>
                                        <small>{reading.sub}</small>
                                    </span>
                                    <span className="ld-close-parsed-amount">{reading.amount}</span>
                                </div>
                                <ul className="ld-close-fields">
                                    {reading.fields.map((field) => (
                                        <li key={field.label}>
                                            <span>{field.label}</span>
                                            <b>{field.value}</b>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : null}
                        <div className="ld-close-stores ld-r" style={{ "--i": "4" }}>
                            <StoreBadges lead="app-store" placement="closing" size="md" />
                        </div>
                        <p className="ld-close-note ld-r" style={{ "--i": "5" }}>
                            {copy.note}
                        </p>
                    </div>
                    <div className="ld-close-phone ld-r" style={{ "--i": "1" }}>
                        <DeviceFrame device="iphone" finish={dark ? "black" : "silver"}>
                            <div className="ld-close-screen">
                                <Replica theme={theme}>
                                    {(replicas, replicaLocale) => (
                                        <replicas.LogScreen fit locale={replicaLocale} scrollY={-64} theme={theme} />
                                    )}
                                </Replica>
                                {reading ? (
                                    <div aria-hidden="true" className="ld-close-row">
                                        <span className="ld-close-row-icon">
                                            {reading.logo ? (
                                                <img
                                                    alt=""
                                                    height="34"
                                                    src={`/media/logos/${reading.logo}.webp`}
                                                    width="34"
                                                />
                                            ) : (
                                                reading.glyph
                                            )}
                                        </span>
                                        <span className="ld-close-row-name">
                                            <b>{reading.name}</b>
                                            <small>{reading.sub}</small>
                                        </span>
                                        <span className="ld-close-row-amount">{reading.amount}</span>
                                    </div>
                                ) : null}
                            </div>
                        </DeviceFrame>
                    </div>
                </div>
            </div>
        </section>
    );
}
