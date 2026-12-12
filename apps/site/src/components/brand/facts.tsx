import { LANGUAGES } from "@outlayr/shared/i18n";
import { useTimers } from "@outlayr/shared/lifecycle";
import { SUPPORT_EMAIL, SITE_URL, APP_URL, APP_STORE_URL, PLAY_STORE_URL } from "@outlayr/shared/urls";
import { useRef, useState } from "react";

import { useCopy, useLocale } from "@/lib/copy";
import { proPrices } from "@/lib/pro-prices";
import { SOURCE_URL } from "@/lib/site";

const HEADING = "text-4xl font-semibold tracking-tight md:text-5xl";
const LABEL = "text-muted font-mono text-xs";
const MAKER = "Daniel Esteves, danestves LLC";
const APP_STORE_SINCE = Date.UTC(2026, 9, 29);
const LINKS = [SITE_URL, APP_URL, APP_STORE_URL, PLAY_STORE_URL] as const;
const COPIED_MS = 2000;

function bareUrl(url: string) {
    return url.replace(/^https:\/\//u, "");
}

export function Facts() {
    const { facts } = useCopy("brand");
    const { locale } = useLocale();
    const timers = useTimers();
    const [copied, setCopied] = useState(false);
    const sheet = useRef<HTMLDListElement>(null);
    const prices = proPrices(null, "en");
    const price = facts.price({
        monthly: `${prices.monthly.whole}${prices.monthly.fraction}`,
        yearly: prices.yearly,
    });
    const since = facts.launch({
        date: new Intl.DateTimeFormat(LANGUAGES[locale].date, { dateStyle: "long", timeZone: "UTC" }).format(
            APP_STORE_SINCE
        ),
    });
    const rows = [
        {
            label: "Outlayr",
            text: facts.definition,
            value: <strong className="font-semibold">{facts.definition}</strong>,
        },
        { label: facts.labels.platforms, text: facts.platforms, value: facts.platforms },
        { label: facts.labels.price, text: price, value: price },
        { label: facts.labels.languages, text: facts.languages, value: facts.languages },
        {
            label: facts.labels.license,
            text: `${facts.license}, ${SOURCE_URL}`,
            value: (
                <>
                    {facts.license},{" "}
                    <a className="underline-offset-4 hover:underline" href={SOURCE_URL}>
                        {bareUrl(SOURCE_URL)}
                    </a>
                </>
            ),
        },
        { label: facts.labels.maker, text: MAKER, value: MAKER },
        { label: facts.labels.launch, text: since, value: since },
        {
            label: facts.labels.links,
            text: LINKS.join(" · "),
            value: (
                <ul className="flex flex-col gap-1">
                    {LINKS.map((url) => (
                        <li key={url}>
                            <a className="break-all underline-offset-4 hover:underline" href={url}>
                                {bareUrl(url)}
                            </a>
                        </li>
                    ))}
                </ul>
            ),
        },
        {
            label: facts.labels.contact,
            text: SUPPORT_EMAIL,
            value: (
                <a className="underline-offset-4 hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>
                    {SUPPORT_EMAIL}
                </a>
            ),
        },
    ];
    const onCopied = () => {
        setCopied(true);
        timers.after(COPIED_MS, () => setCopied(false));
    };
    const selectSheet = () => {
        if (sheet.current) {
            window.getSelection()?.selectAllChildren(sheet.current);
        }
    };
    const copy = () => {
        const text = rows.map((row) => `${row.label}: ${row.text}`).join("\n");
        return navigator.clipboard
            ? navigator.clipboard.writeText(text).then(onCopied).catch(selectSheet)
            : selectSheet();
    };
    return (
        <section className="py-24">
            <div className="flex items-baseline justify-between gap-6" data-reveal="now">
                <h2 className={HEADING}>{facts.title}</h2>
                <button
                    aria-live="polite"
                    className={`${LABEL} fluid hover:text-foreground shrink-0 underline underline-offset-4`}
                    onClick={copy}
                    type="button"
                >
                    {copied ? facts.copied : facts.copy}
                </button>
            </div>
            <dl className="border-foreground mt-16 border-t" data-reveal="now" ref={sheet}>
                {rows.map((row) => (
                    <div
                        className="border-border grid gap-1 border-b py-4 md:grid-cols-[12rem_1fr] md:gap-6"
                        key={row.label}
                    >
                        <dt className={`${LABEL} md:pt-1`}>{row.label}</dt>
                        <dd className="max-w-[65ch]">{row.value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
