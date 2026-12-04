import { LANGUAGES } from "@outlayr/shared/i18n";
import { useIntlayer, useLocale } from "react-intlayer";

import { useMoney } from "@/lib/use-money";

import { BrandLogo } from "./brand-logo";

import "./sections.css";
import { useClock, useSeen } from "./use-clock";

const BILL_MS = 1800;
const BANK_MS = 2600;
const BILLS_TOTAL = -2423.82;
const ACCOUNT_COUNT = 6;
const WEEK_BARS = [30, 18, 55, 35, 100, 50, 8];

const BILLS = [
    { amount: -950, date: "2026-10-01", domain: undefined, glyph: "R", name: null, tint: "#f6d9cf" },
    { amount: -11.99, date: "2026-10-03", domain: "spotify.com", glyph: "S", name: "Spotify", tint: "#d7e8dc" },
    { amount: -102.03, date: "2026-10-05", domain: "movistar.es", glyph: "M", name: "Movistar", tint: "#dce4f2" },
    { amount: -11.99, date: "2026-10-06", domain: "icloud.com", glyph: "i", name: "iCloud", tint: "#e6e0d5" },
] as const;

const ACCOUNTS = [
    { amount: 14_981.39, code: "EUR", domain: "caixabank.es", glyph: "CB", name: "CaixaBank", tint: "#dce4f2" },
    { amount: 11_342.79, code: "EUR", domain: "bbva.es", glyph: "BB", name: "BBVA", tint: "#dce4f2" },
    { amount: 1584.31, code: "USD", domain: "wise.com", glyph: "W", name: "Wise", tint: "#d7e8dc" },
    { amount: 264.09, code: "EUR", domain: undefined, glyph: "€", name: null, tint: "#e6e0d5" },
] as const;

const BANK_STATES = [
    { amount: -42, color: "#8a5a10", state: "pending" },
    { amount: -50.4, color: "#286b45", state: "posted" },
] as const;

function useDay() {
    const { locale } = useLocale();
    const format = new Intl.DateTimeFormat(LANGUAGES[locale].date, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        weekday: "short",
    });
    return (iso: string) => format.format(new Date(`${iso}T12:00:00Z`));
}

function Bills() {
    const { chores } = useIntlayer("landingSections");
    const money = useMoney();
    const day = useDay();
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { tick } = useClock(BILL_MS, seen);
    const lit = tick % BILLS.length;
    return (
        <div aria-hidden="true" className="ld-panel" ref={ref}>
            <div className="ld-panel-head">
                <span>{chores.bills.perMonth}</span>
                <span>{money(BILLS_TOTAL, { code: "EUR" })}</span>
            </div>
            <ul className="ld-rows">
                {BILLS.map((bill, index) => (
                    <li className="ld-row" data-on={index === lit ? "" : undefined} key={bill.glyph}>
                        <BrandLogo domain={bill.domain} fallback={bill.glyph} tint={bill.tint} />
                        <span className="ld-row-name">
                            <b>{bill.name ?? chores.bills.rent}</b>
                            <span>
                                {day(bill.date)} · {chores.bills.monthly}
                            </span>
                        </span>
                        <span>{money(bill.amount, { code: "EUR" })}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Accounts() {
    const { chores } = useIntlayer("landingSections");
    const money = useMoney();
    return (
        <div aria-hidden="true" className="ld-panel">
            <div className="ld-panel-head">
                <span>{chores.accounts.label}</span>
                <span>{ACCOUNT_COUNT}</span>
            </div>
            <ul className="ld-rows">
                {ACCOUNTS.map((account, index) => (
                    <li className="ld-row" data-on={index === 0 ? "" : undefined} key={account.glyph}>
                        <BrandLogo domain={account.domain} fallback={account.glyph} tint={account.tint} />
                        <span className="ld-row-name">
                            <b>{account.name ?? chores.accounts.cash}</b>
                            <span>{account.code}</span>
                        </span>
                        <span>{money(account.amount, { code: account.code })} ›</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Bank() {
    const { chores } = useIntlayer("landingSections");
    const money = useMoney();
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { tick } = useClock(BANK_MS, seen);
    const shown = BANK_STATES[tick % BANK_STATES.length] ?? BANK_STATES[0];
    return (
        <div aria-hidden="true" className="ld-panel" data-kind="bank" ref={ref}>
            <div className="ld-sheet">
                <div className="ld-sheet-head">
                    <span className="ld-brand">
                        <BrandLogo domain="chase.com" radius={6} size={20} />
                        Chase ··4417
                    </span>
                    <span>✓ {chores.bank.linked}</span>
                </div>
                <div className="ld-sheet-row">
                    <span className="ld-brand">
                        <BrandLogo domain="starbucks.com" radius={8} size={28} />
                        <span>
                            Starbucks
                            <small data-state="pending">{chores.bank.pending}</small>
                        </span>
                    </span>
                    <span>{money(-6.45)}</span>
                </div>
                <div className="ld-sheet-row">
                    <span className="ld-brand">
                        <BrandLogo domain="target.com" radius={8} size={28} />
                        <span>
                            Target
                            <small>{chores.bank.groceries}</small>
                        </span>
                    </span>
                    <span>{money(-48.12)}</span>
                </div>
            </div>
            <div className="ld-posts">
                <span className="ld-brand">
                    <BrandLogo domain="pizzahut.com" radius={8} size={28} />
                    {chores.bank.whenPosts}
                </span>
                <span className="ld-flip" key={tick}>
                    <span data-mono="" style={{ color: shown.color }}>
                        {chores.bank[shown.state]}
                    </span>
                    <b>{money(shown.amount)}</b>
                </span>
            </div>
        </div>
    );
}

function Widgets() {
    const { chores, watch } = useIntlayer("landingSections");
    const money = useMoney();
    const eur = (value: number) => money(value, { code: "EUR" });
    return (
        <div aria-hidden="true" className="ld-panel" data-kind="widgets">
            <div className="ld-wg-week">
                <div data-mono="">{chores.widgets.week}</div>
                <div className="ld-wg-net">
                    {eur(1034.15)} <span data-mono="">{chores.widgets.net}</span>
                </div>
                <div className="ld-wg-bars">
                    {WEEK_BARS.map((height, index) => (
                        <i key={index} style={{ height: `${height}%` }} />
                    ))}
                </div>
            </div>
            <div className="ld-wg-watch">
                <span data-mono="">{watch.today}</span>
                <b>{eur(50)}</b>
                <span>Apple Watch</span>
            </div>
            <div className="ld-wg-list">
                <div>
                    <span>{chores.widgets.today}</span>
                    <span>{eur(-50)}</span>
                </div>
                <div>
                    <span className="ld-brand">
                        <BrandLogo domain="mercadona.es" radius={8} size={28} />
                        <span>
                            <b>Mercadona</b>
                            <small>{chores.widgets.time}</small>
                        </span>
                    </span>
                    <span>{eur(-50)}</span>
                </div>
            </div>
        </div>
    );
}

export function Chores() {
    const { chores } = useIntlayer("landingSections");
    const cards = [
        { copy: chores.bills, id: "bills", panel: <Bills /> },
        { copy: chores.accounts, id: "accounts", panel: <Accounts /> },
        { copy: chores.bank, id: "bank", panel: <Bank />, tag: chores.bank.tag },
        { copy: chores.widgets, id: "widgets", panel: <Widgets /> },
    ];
    return (
        <section aria-labelledby="chores-title" className="ld-s2 ld-chores-sec" id="bank">
            <div className="ld-wrap">
                <div className="ld-center" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="chores-title">
                        {chores.title}
                    </h2>
                </div>
                <div className="ld-chores" data-reveal="group">
                    {cards.map((card, index) => (
                        <article className="ld-chore ld-r" key={card.id} style={{ "--i": `${index}` }}>
                            {card.panel}
                            <h3>{card.copy.title}</h3>
                            <p>
                                {card.copy.line}
                                {card.tag ? <span className="ld-chore-tag">{card.tag}</span> : null}
                            </p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
