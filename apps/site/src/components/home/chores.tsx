import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { GLOBAL } from "@/components/app-ui/global-brands";

import { BrandLogo } from "./brand-logo";
import { bankSide } from "./feature-screens/bank";
import { brandFor, streamFor, useCastMoney } from "./feature-screens/kit";
import { Replica } from "./replica";
import { useClock, useSeen } from "./use-clock";
import { useDarkTheme } from "./use-dark-theme";
import { WatchMini } from "./watch-mini";

import "./sections.css";
import "./chores.css";

const BANK_MS = 2600;
const PUSH_MS = 2600;
const WATCH_MS = 2400;

const WATCH_KINDS = ["amount", "category"] as const;

const BANK_STATES = [
    { amount: -42, color: "#8a5a10", state: "pending" },
    { amount: -50.4, color: "#286b45", state: "posted" },
] as const;

function Push() {
    const { chores } = useIntlayer("landingSections");
    const { cast, format, local } = useCastMoney();
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { tick } = useClock(PUSH_MS, seen);
    const stream = streamFor(cast);
    const telco = brandFor(cast, "telco", "utility", "grocery");
    const notes = [
        { amount: -(stream.price ?? local(11.99)), brand: stream.brand },
        { amount: -local(102.03), brand: telco },
        { amount: -local(11.99), brand: GLOBAL.icloud },
    ] as const;
    const index = tick % notes.length;
    const note = notes[index] ?? notes[0];
    const when = chores.push.when[index] ?? chores.push.when[0];
    const amount = format(-note.amount);
    return (
        <div className="ld-push-slot" ref={ref}>
            <div className="ld-push" key={tick}>
                <span className="ld-push-icon">O</span>
                <span className="ld-push-body">
                    <b>
                        Outlayr <small>{when}</small>
                    </b>
                    <span>
                        <BrandLogo domain={note.brand.logo} radius={4} size={14} />{" "}
                        {chores.push.line({ amount, name: note.brand.name })}
                    </span>
                </span>
            </div>
        </div>
    );
}

function WatchCycle() {
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { tick } = useClock(WATCH_MS, seen);
    const kind = WATCH_KINDS[tick % WATCH_KINDS.length] ?? "amount";
    return (
        <div className="ld-bento-watch-art" ref={ref}>
            <WatchMini screen={kind} />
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
    const theme = useDarkTheme() ? "dark" : "light";
    return (
        <div className="ld-bento" data-reveal="group">
            <Tile className="ld-bento-bills" copy={chores.bills} index={0}>
                <Push />
                <div className="ld-bento-crop">
                    <Replica theme={theme}>
                        {({ UpcomingListFragment }, locale) => (
                            <UpcomingListFragment fit locale={locale} theme={theme} />
                        )}
                    </Replica>
                </div>
            </Tile>
            <Tile className="ld-bento-accounts" copy={chores.accounts} index={1}>
                <div className="ld-bento-crop">
                    <Replica theme={theme}>
                        {({ AccountsListFragment }, locale) => (
                            <AccountsListFragment fit locale={locale} theme={theme} />
                        )}
                    </Replica>
                </div>
            </Tile>
            <Tile className="ld-bento-bank" copy={chores.bank} index={2} tag={chores.bank.tag}>
                <Bank />
            </Tile>
            <Tile className="ld-bento-watch" copy={chores.appleWatch} index={3}>
                <WatchCycle />
            </Tile>
            <Tile className="ld-bento-widgets" copy={chores.widgets} index={4}>
                <div className="ld-bento-home">
                    <Replica theme={theme}>
                        {({ MediumWidget, SmallWidget }, locale) => (
                            <>
                                <div className="ld-bento-w ld-bento-w-m" style={{ "--d": "0" }}>
                                    <MediumWidget fit kind="ledger" locale={locale} theme={theme} />
                                </div>
                                <div className="ld-bento-w" style={{ "--d": "1" }}>
                                    <SmallWidget fit kind="budget" locale={locale} theme={theme} />
                                </div>
                                <div className="ld-bento-w" style={{ "--d": "2" }}>
                                    <SmallWidget fit kind="insights" locale={locale} theme={theme} />
                                </div>
                            </>
                        )}
                    </Replica>
                </div>
            </Tile>
        </div>
    );
}

function Bank() {
    const { chores } = useIntlayer("landingSections");
    const { amount, bank, cast } = bankSide(useCastMoney());
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { tick } = useClock(BANK_MS, seen);
    const shown = BANK_STATES[tick % BANK_STATES.length] ?? BANK_STATES[0];
    const coffee = brandFor(cast, "grocery2", "store", "grocery");
    const store = brandFor(cast, "store", "grocery3", "grocery");
    const delivery = brandFor(cast, "delivery", "delivery2", "grocery");
    return (
        <div aria-hidden="true" className="ld-panel" data-kind="bank" ref={ref}>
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
                <span className="ld-flip" key={tick}>
                    <span data-mono="" style={{ color: shown.color }}>
                        {chores.bank[shown.state]}
                    </span>
                    <b>{amount(shown.amount)}</b>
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
