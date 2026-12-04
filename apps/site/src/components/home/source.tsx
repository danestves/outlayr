import "./pricing.css";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLoaderData } from "@tanstack/react-router";
import { useIntlayer, useLocale } from "react-intlayer";

import { LocalizedLink } from "@/components/localized-link";
import { LICENSE, SOURCE_URL } from "@/lib/site";

import { tokenize } from "./code-tokens";

const CONSENT_PATH = "apps/native/src/lib/posthog-consent.ts";

const [consent = ""] = Object.values(
    import.meta.glob<string>("../../../../native/src/lib/posthog-consent.ts", {
        eager: true,
        import: "default",
        query: "?raw",
    })
);

const LINT_DIRECTIVE = /^\s*\/\/ oxlint-disable/;
const REPO_INDENT = /^(?: {4})+/;
const REPO_INDENT_WIDTH = 4;
const SHOWN_INDENT = "  ";

const COUNT = "{{count}}";

const consentLines = consent.trimEnd().split("\n");

// The repo indents with 4 spaces; the card shows 2 so the hot line fits without scrolling.
const lines = consentLines
    .map((text, index) => ({
        hot: text.includes("optOut("),
        number: index + 1,
        tokens: tokenize(text.replace(REPO_INDENT, (indent) => SHOWN_INDENT.repeat(indent.length / REPO_INDENT_WIDTH))),
        text,
    }))
    .slice(
        Math.max(
            0,
            consentLines.findIndex((line) => line.startsWith("export "))
        )
    )
    .filter(({ text }) => !LINT_DIRECTIVE.test(text));

export function Source() {
    const { source } = useIntlayer("horizon");
    const { source: copy } = useIntlayer("landingPricing");
    const { locale } = useLocale();
    const merged = useLoaderData({ from: "/{-$locale}/" }).stats?.mergedPrs;
    return (
        <section aria-labelledby="source-title" className="ld-sec ld-source-sec" id="code">
            <div className="ld-wrap ld-source" data-reveal="group">
                <div>
                    <h2 className="ld-h2 ld-r" id="source-title">
                        {copy.lead} {source.rest}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "1" }}>
                        {source.text}
                    </p>
                    <dl className="ld-facts ld-r" style={{ "--i": "2" }}>
                        <div>
                            <dt>{source.license}</dt>
                            <dd>{LICENSE}</dd>
                        </div>
                        <div>
                            <dt>{source.public}</dt>
                            <dd>{source.publicParts}</dd>
                        </div>
                        {merged ? (
                            <div>
                                <dt>{source.merged}</dt>
                                <dd>
                                    {source.mergedCount.value.replace(
                                        COUNT,
                                        new Intl.NumberFormat(LANGUAGES[locale].lang).format(merged)
                                    )}
                                </dd>
                            </div>
                        ) : null}
                    </dl>
                    <div className="ld-buttons ld-r" style={{ "--i": "3" }}>
                        <a className="ld-btn" data-tone="ink" href={SOURCE_URL}>
                            {source.code}
                        </a>
                        <LocalizedLink className="ld-btn" to="/open">
                            {source.numbers}
                        </LocalizedLink>
                    </div>
                </div>
                <figure className="ld-code ld-r" style={{ "--i": "2" }}>
                    <figcaption className="ld-code-bar">
                        <span className="ld-code-path">
                            <span aria-hidden="true" className="ld-code-dots">
                                <i />
                                <i />
                                <i />
                            </span>
                            <span>{CONSENT_PATH}</span>
                        </span>
                        <a href={`${SOURCE_URL}/blob/main/${CONSENT_PATH}`}>
                            GitHub <span aria-hidden="true">↗</span>
                        </a>
                    </figcaption>
                    <pre>
                        <code>
                            {lines.map(({ hot, number, tokens }) => (
                                <span className="ld-code-line" data-hot={hot ? "" : undefined} key={number}>
                                    <span aria-hidden="true" className="ld-code-n">
                                        {number}
                                    </span>
                                    <span>
                                        {tokens.map((token, index) => (
                                            <span data-tok={token.kind ?? undefined} key={index}>
                                                {token.text}
                                            </span>
                                        ))}
                                    </span>
                                </span>
                            ))}
                        </code>
                    </pre>
                    <p className="ld-code-caption">{source.caption}</p>
                </figure>
            </div>
        </section>
    );
}
