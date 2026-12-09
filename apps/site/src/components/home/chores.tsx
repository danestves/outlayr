import type { ReactNode } from "react";

import { AccountsListFragment } from "@/components/app-ui/accounts";
import { GLOBAL } from "@/components/app-ui/global-brands";
import { UpcomingListFragment } from "@/components/app-ui/upcoming";
import { MediumWidget, SmallWidget } from "@/components/app-ui/widgets";
import { useIntlayer, useLocale } from "@/lib/intlayer";

import { BrandLogo } from "./brand-logo";
import { bankSide } from "./feature-screens/bank";
import { brandFor, streamFor, useScreenMoney } from "./feature-screens/kit";
import { WatchFace, WatchMini } from "./watch-mini";

import "./sections.css";
import "./chores.css";

const BANK_STATES = [
    { amount: -42, color: "#8a5a10", state: "pending" },
    { amount: -50.4, color: "#286b45", state: "posted" },
] as const;

const THEMES = [
    { className: "light-only", theme: "light" },
    { className: "dark-only", theme: "dark" },
] as const;

function Push() {
    const { chores } = useIntlayer("landingSections");
    const { cast, format, local } = useScreenMoney();
    const stream = streamFor(cast);
    const telco = brandFor(cast, "telco", "utility", "grocery");
    const notes = [
        { amount: stream.price ?? local(11.99), brand: stream.brand },
        { amount: local(102.03), brand: telco },
        { amount: local(11.99), brand: GLOBAL.icloud },
    ];
    return (
        <div className="ld-push-slot" data-cycle={2600}>
            {notes.map(({ amount, brand }, index) => (
                <div className="ld-push" hidden={index > 0} key={brand.name}>
                    <span className="ld-push-icon">O</span>
                    <span className="ld-push-body">
                        <b>
                            Outlayr <small>{chores.push.when[index]}</small>
                        </b>
                        <span>
                            <BrandLogo domain={brand.logo} radius={4} size={14} />{" "}
                            {chores.push.line({ amount: format(amount), name: brand.name })}
                        </span>
                    </span>
                </div>
            ))}
        </div>
    );
}

function Tile({
    children,
    className,
    copy,
    index,
    tag,
}: {
    children: ReactNode;
    className: string;
    copy: { line: ReactNode; title: ReactNode };
    index: number;
    tag?: ReactNode;
}) {
    return (
        <article className={`ld-bento-tile ld-r ${className}`} style={{ "--i": `${index}` }}>
            <header className="ld-bento-copy">
                <h3>{copy.title}</h3>
                <p>
                    {copy.line}
                    {tag ? <span className="ld-bento-tag">{tag}</span> : null}
                </p>
            </header>
            <div aria-hidden="true" className="ld-bento-art">
                {children}
            </div>
        </article>
    );
}

function BentoGrid() {
    const { chores } = useIntlayer("landingSections");
    const { locale } = useLocale();
    return (
        <div className="ld-bento" data-reveal="group">
            <Tile className="ld-bento-bills" copy={chores.bills} index={0}>
                <Push />
                <div className="ld-bento-crop">
                    {THEMES.map((look) => (
                        <UpcomingListFragment fit key={look.theme} locale={locale} {...look} />
                    ))}
                </div>
            </Tile>
            <Tile className="ld-bento-accounts" copy={chores.accounts} index={1}>
                <div className="ld-bento-crop">
                    {THEMES.map((look) => (
                        <AccountsListFragment fit key={look.theme} locale={locale} {...look} />
                    ))}
                </div>
            </Tile>
            <Tile className="ld-bento-bank" copy={chores.bank} index={2} tag={chores.bank.tag}>
                <Bank />
            </Tile>
            <Tile className="ld-bento-watch" copy={chores.appleWatch} index={3}>
                <div className="ld-bento-watch-art">
                    <WatchMini>
                        <div className="h-full" data-cycle={2400}>
                            <WatchFace screen="amount" />
                            <WatchFace hidden screen="category" />
                        </div>
                    </WatchMini>
                </div>
            </Tile>
            <Tile className="ld-bento-widgets" copy={chores.widgets} index={4}>
                <div className="ld-bento-home">
                    <div className="ld-bento-w ld-bento-w-m" style={{ "--d": "0" }}>
                        {THEMES.map((look) => (
                            <MediumWidget fit key={look.theme} kind="ledger" locale={locale} {...look} />
                        ))}
                    </div>
                    <div className="ld-bento-w" style={{ "--d": "1" }}>
                        {THEMES.map((look) => (
                            <SmallWidget fit key={look.theme} kind="budget" locale={locale} {...look} />
                        ))}
                    </div>
                    <div className="ld-bento-w" style={{ "--d": "2" }}>
                        {THEMES.map((look) => (
                            <SmallWidget fit key={look.theme} kind="insights" locale={locale} {...look} />
                        ))}
                    </div>
                </div>
            </Tile>
        </div>
    );
}

function Bank() {
    const { chores } = useIntlayer("landingSections");
    const { amount, bank, cast } = bankSide(useScreenMoney());
    const coffee = brandFor(cast, "grocery2", "store", "grocery");
    const store = brandFor(cast, "store", "grocery3", "grocery");
    const delivery = brandFor(cast, "delivery", "delivery2", "grocery");
    return (
        <div aria-hidden="true" className="ld-panel" data-kind="bank">
            <div className="ld-sheet">
                <div className="ld-sheet-head">
                    <span className="ld-brand">
                        <BrandLogo domain={bank.logo} radius={6} size={20} />
                        {bank.name} ··4417
                    </span>
                    <span>✓ {chores.bank.linked}</span>
                </div>
                <div className="ld-sheet-row">
                    <span className="ld-brand">
                        <BrandLogo domain={coffee.logo} radius={8} size={28} />
                        <span>
                            {coffee.name}
                            <small data-state="pending">{chores.bank.pending}</small>
                        </span>
                    </span>
                    <span>{amount(-6.45)}</span>
                </div>
                <div className="ld-sheet-row">
                    <span className="ld-brand">
                        <BrandLogo domain={store.logo} radius={8} size={28} />
                        <span>
                            {store.name}
                            <small>{chores.bank.groceries}</small>
                        </span>
                    </span>
                    <span>{amount(-48.12)}</span>
                </div>
            </div>
            <div className="ld-posts">
                <span className="ld-brand">
                    <BrandLogo domain={delivery.logo} radius={8} size={28} />
                    {chores.bank.whenPosts({ merchant: delivery.name })}
                </span>
                <span data-cycle={2600}>
                    {BANK_STATES.map(({ amount: spent, color, state }, index) => (
                        <span className="ld-flip" hidden={index > 0} key={state}>
                            <span data-mono="" style={{ color }}>
                                {chores.bank[state]}
                            </span>
                            <b>{amount(spent)}</b>
                        </span>
                    ))}
                </span>
            </div>
        </div>
    );
}

export function Chores() {
    const { chores } = useIntlayer("landingSections");
    return (
        <section aria-labelledby="chores-title" className="ld-s2 ld-bento-sec" id="bank">
            <div className="ld-wrap">
                <div className="ld-bento-head" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="chores-title">
                        {chores.title}
                    </h2>
                </div>
                <BentoGrid />
            </div>
        </section>
    );
}
