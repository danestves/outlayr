import { render } from "@react-email/render";
import { Fragment } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";

import type { Language } from "./language";

const INK = "#0c0a09";
const MUTED = "#57534e";
const RULE = "#e7e5e4";
const SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const MARK_URL = "https://tryoutlayr.com/email/mark-ink.png";
const PREVIEW_LENGTH = 200;
const PREVIEW_FILL = " ‌​‍﻿";

const GREETING = { en: "Hi,", de: "Hallo,", es: "Hola,", fr: "Bonjour,", pt: "Olá," } satisfies Record<
    Language,
    string
>;

const presentation = { border: 0, cellPadding: 0, cellSpacing: 0, role: "presentation", width: "100%" } as const;
const paragraph: CSSProperties = { color: INK, fontSize: 16, lineHeight: "25px", margin: "0 0 16px" };
const cell: CSSProperties = {
    borderTop: `1px solid ${RULE}`,
    fontSize: 14,
    lineHeight: "20px",
    padding: "9px 0",
    verticalAlign: "top",
};
const itemCell: CSSProperties = {
    borderTop: `1px solid ${RULE}`,
    padding: "12px 0",
    verticalAlign: "top",
};
const itemLabel: CSSProperties = { color: INK, fontSize: 15, lineHeight: "21px" };
const itemDetail: CSSProperties = { color: MUTED, fontSize: 14, lineHeight: "20px", margin: 0 };
const buttonCell: CSSProperties = { backgroundColor: INK, borderRadius: 8 };
const button: CSSProperties = {
    backgroundColor: INK,
    border: `1px solid ${INK}`,
    borderRadius: 8,
    color: "#ffffff",
    display: "inline-block",
    fontSize: 15,
    fontWeight: 600,
    lineHeight: "20px",
    padding: "12px 20px",
    textDecoration: "none",
};

function Text({ children, style }: { children: ReactNode; style?: CSSProperties }) {
    return <p style={{ ...paragraph, ...style }}>{children}</p>;
}

export interface NoteItem {
    detail?: string;
    label: string;
}

export interface NoteSection {
    intro: string;
    items: readonly NoteItem[];
    link?: { href: string; label: string };
}

export interface NoteProps {
    after: string;
    facts: readonly (readonly [string, string])[];
    footer: string;
    heading?: string;
    language: Language;
    lead: ReactNode | readonly ReactNode[];
    preview: string;
    sections: readonly NoteSection[];
}

export function Note({ after, facts, footer, heading, language, lead, preview, sections }: NoteProps) {
    const endsWithLink = sections.at(-1)?.link !== undefined;
    const previewText = preview.slice(0, PREVIEW_LENGTH);
    return (
        <html dir="ltr" lang={language}>
            <head>
                <meta content="text/html; charset=UTF-8" httpEquiv="Content-Type" />
                <meta name="x-apple-disable-message-reformatting" />
                <meta content="light" name="color-scheme" />
                <meta content="light" name="supported-color-schemes" />
                <title>{previewText}</title>
            </head>
            <body style={{ backgroundColor: "#ffffff", margin: 0 }}>
                <div
                    data-skip-in-text
                    style={{
                        display: "none",
                        lineHeight: "1px",
                        maxHeight: 0,
                        maxWidth: 0,
                        opacity: 0,
                        overflow: "hidden",
                    }}
                >
                    {previewText}
                    {PREVIEW_FILL.repeat(PREVIEW_LENGTH - previewText.length)}
                </div>
                <table {...presentation} align="center" style={{ fontFamily: SYSTEM_FONT, maxWidth: 520 }}>
                    <tbody>
                        <tr>
                            <td style={{ padding: "32px 24px 28px" }}>
                                <img
                                    alt="Outlayr"
                                    height={32}
                                    src={MARK_URL}
                                    style={{ border: "none", display: "block", margin: "0 0 24px" }}
                                    width={32}
                                />
                                {heading ? (
                                    <h1
                                        style={{
                                            color: INK,
                                            fontSize: 28,
                                            fontWeight: 700,
                                            letterSpacing: "-0.02em",
                                            lineHeight: "34px",
                                            margin: "0 0 20px",
                                        }}
                                    >
                                        {heading}
                                    </h1>
                                ) : null}
                                <Text>{GREETING[language]}</Text>
                                {[lead].flat().map((line, index) => (
                                    <Text key={index}>{line}</Text>
                                ))}
                                {facts.length > 0 ? (
                                    <table
                                        {...presentation}
                                        data-text-format="dataTable"
                                        style={{ borderBottom: `1px solid ${RULE}`, margin: "0 0 20px" }}
                                    >
                                        <tbody>
                                            {facts.map(([key, value]) => (
                                                <tr key={key}>
                                                    <td style={{ ...cell, color: MUTED, width: "40%" }}>{key}</td>
                                                    <td
                                                        style={{
                                                            ...cell,
                                                            color: INK,
                                                            fontFamily: MONO_FONT,
                                                            fontSize: 13,
                                                        }}
                                                    >
                                                        {value}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : null}
                                {sections.map(({ intro, items, link }) => (
                                    <Fragment key={intro}>
                                        <Text>{intro}</Text>
                                        {items.length > 0 ? (
                                            <table
                                                {...presentation}
                                                style={{ borderBottom: `1px solid ${RULE}`, margin: "0 0 20px" }}
                                            >
                                                <tbody>
                                                    {items.map((item) => (
                                                        <tr key={item.label}>
                                                            <td style={itemCell}>
                                                                {/* The wrapper keeps the plain-text rows apart. */}
                                                                <p style={{ margin: 0 }}>
                                                                    <strong style={itemLabel}>{item.label}</strong>
                                                                </p>
                                                                {item.detail ? (
                                                                    <p style={itemDetail}>{item.detail}</p>
                                                                ) : null}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        ) : null}
                                        {link ? (
                                            // Outlook drops padding on links, so the cell paints the button.
                                            <table
                                                cellPadding={0}
                                                cellSpacing={0}
                                                role="presentation"
                                                style={{ borderCollapse: "separate", margin: "0 0 24px" }}
                                            >
                                                <tbody>
                                                    <tr>
                                                        <td style={buttonCell}>
                                                            <a href={link.href} style={button} target="_blank">
                                                                {link.label}
                                                            </a>
                                                        </td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        ) : null}
                                    </Fragment>
                                ))}
                                <Text style={{ marginTop: endsWithLink ? 0 : 16 }}>{after}</Text>
                                <Text style={{ margin: "24px 0 0" }}>Daniel</Text>
                                <Text style={{ color: MUTED, margin: "0 0 28px" }}>Outlayr</Text>
                                <Text style={{ color: MUTED, fontSize: 12, lineHeight: "18px", margin: 0 }}>
                                    {footer}
                                </Text>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </body>
        </html>
    );
}

export interface Email {
    html: string;
    subject: string;
    text: string;
}

export const renderEmail = async (subject: string, element: ReactElement): Promise<Email> => ({
    html: await render(element),
    subject,
    text: await render(element, { plainText: true }),
});
