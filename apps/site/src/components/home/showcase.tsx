import type { ReactNode } from "react";

import { BudgetsScreen } from "@/components/app-ui/budgets";
import { InsightsScreen } from "@/components/app-ui/insights";
import { useIntlayer, useLocale } from "@/lib/intlayer";

import { BrandLogo } from "./brand-logo";
import { DeviceFrame } from "./device-frame";
import { useScreenMoney } from "./feature-screens/kit";
import { PhoneFit } from "./phone-fit";

import "./sections.css";

const TODAY = 50;
const COFFEE = 3.5;
const LEFT = 1267.52;

export function Insights() {
    const { insights } = useIntlayer("landingSections");
    const { format, local } = useScreenMoney();
    const { locale } = useLocale();
    const [first, last] = insights.verdicts;
    const verdicts = [first, insights.subscriptionVerdict({ amount: format(local(2423.82)) }), last];
    return (
        <section aria-labelledby="insights-title" className="ld-s2 ld-split-sec" id="features">
            <div className="ld-wrap ld-split">
                <div className="ld-copy" data-reveal="group">
                    <span className="ld-eyebrow ld-r">{insights.eyebrow}</span>
                    <h2 className="ld-h2 ld-r" id="insights-title" style={{ "--i": "1" }}>
                        {insights.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "2" }}>
                        {insights.lead}
                    </p>
                    <div className="ld-quote ld-r" data-cycle={4200} style={{ "--i": "3" }}>
                        {verdicts.map((text, index) => (
                            <p className="ld-pop" hidden={index > 0} key={text}>
                                “{text}”
                            </p>
                        ))}
                    </div>
                </div>
                <div aria-hidden="true" className="ld-crop" data-reveal="group">
                    <div className="ld-r" style={{ "--i": "1" }}>
                        <PhoneFit dark>
                            <InsightsScreen locale={locale} slot="insights" theme="dark" />
                        </PhoneFit>
                    </div>
                </div>
            </div>
        </section>
    );
}

export function Budgets() {
    const { budgets } = useIntlayer("landingSections");
    const { format, local } = useScreenMoney();
    const { locale } = useLocale();
    return (
        <section aria-labelledby="budgets-title" className="ld-s2 ld-split-sec">
            <div className="ld-wrap ld-split" data-flip="">
                <div aria-hidden="true" className="ld-crop" data-reveal="group">
                    <div className="ld-r">
                        <PhoneFit dark>
                            <BudgetsScreen locale={locale} slot="budgets" theme="dark" />
                        </PhoneFit>
                    </div>
                </div>
                <div className="ld-copy" data-reveal="group">
                    <span className="ld-eyebrow ld-r">{budgets.eyebrow}</span>
                    <h2 className="ld-h2 ld-r" id="budgets-title" style={{ "--i": "1" }}>
                        {budgets.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "2" }}>
                        {budgets.lead}
                    </p>
                    <p className="ld-quote ld-r" style={{ "--i": "3" }}>
                        “{budgets.quoteBefore}
                        <mark>{budgets.quoteTint({ amount: format(local(555)) })}</mark>
                        {budgets.quoteAfter}”
                    </p>
                </div>
            </div>
        </section>
    );
}

function Step({
    children,
    className,
    hidden,
    ms,
}: {
    children: ReactNode;
    className: string;
    hidden?: boolean;
    ms: number;
}) {
    return (
        <div className={className} data-ms={ms} hidden={hidden}>
            {children}
        </div>
    );
}

function Glance({ last, total }: { last: ReactNode; total: number }) {
    const { watch } = useIntlayer("landingSections");
    const { format, local } = useScreenMoney();
    return (
        <>
            <div className="ld-watch-bar">
                <span>10:30</span>
                <span className="ld-watch-plus">+</span>
            </div>
            <div data-mono="" style={{ marginTop: 12 }}>
                {watch.today}
            </div>
            <div className="ld-watch-big">{format(local(total))}</div>
            <div className="ld-watch-left">
                {format(local(LEFT))} <span data-mono="">{watch.left}</span>
            </div>
            <div className="ld-watch-meter">
                <i />
            </div>
            <div className="ld-watch-spent" data-mono="">
                {watch.spent}
            </div>
            <div className="ld-watch-last">{last}</div>
        </>
    );
}

function Typing() {
    const { watch, ways } = useIntlayer("landingSections");
    const { local, locale } = useScreenMoney();
    const price = local(COFFEE);
    const figure = new Intl.NumberFormat(locale, {
        maximumFractionDigits: 2,
        minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    }).format(price);
    return (
        <>
            <div className="ld-watch-bar">
                <span>{ways.sheet}</span>
                <span>10:31</span>
            </div>
            <div className="ld-watch-typed">
                {[...`${watch.typed} ${figure}`].map((letter, index) => (
                    <span key={index} style={{ "--n": `${index}` }}>
                        {letter}
                    </span>
                ))}
            </div>
            <div className="ld-watch-chips">
                <span className="ld-flip">{watch.coffee}</span>
            </div>
            <div className="ld-watch-add">{watch.add}</div>
        </>
    );
}

function Logged() {
    const { watch } = useIntlayer("landingSections");
    const { signed } = useScreenMoney();
    return (
        <>
            <span className="ld-watch-check">
                <svg
                    aria-hidden="true"
                    fill="none"
                    height="30"
                    stroke="#fff"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.4"
                    viewBox="0 0 24 24"
                    width="30"
                >
                    <path d="m5 12 5 5 9-10" />
                </svg>
            </span>
            <b>{watch.logged}</b>
            <span>
                {watch.coffee} · {signed(-COFFEE)}
            </span>
        </>
    );
}

/** Opens on the last step, the one that stays up when motion is off. */
function WatchDemo() {
    const { watch } = useIntlayer("landingSections");
    const { cast, signed } = useScreenMoney();
    const { grocery } = cast.merchants;
    return (
        <div className="ld-watch-screen" data-cycle="">
            <Step className="ld-watch-glance ld-flip" hidden ms={400}>
                <Glance
                    last={
                        <>
                            <span className="ld-brand">{watch.coffee}</span>
                            <span>{signed(-COFFEE)}</span>
                        </>
                    }
                    total={TODAY + COFFEE}
                />
            </Step>
            <Step className="ld-watch-glance" hidden ms={3000}>
                <Glance
                    last={
                        <>
                            <span className="ld-brand">
                                <BrandLogo domain={grocery.logo} radius={5} size={18} />
                                {grocery.name}
                            </span>
                            <span>{signed(-TODAY)}</span>
                        </>
                    }
                    total={TODAY}
                />
            </Step>
            <Step className="ld-watch-new ld-flip" hidden ms={3200}>
                <Typing />
            </Step>
            <Step className="ld-watch-done ld-flip" ms={2400}>
                <Logged />
            </Step>
        </div>
    );
}

export function Watch() {
    const { watch } = useIntlayer("landingSections");
    return (
        <section aria-labelledby="watch-title" className="ld-s2 ld-watch-sec">
            <div className="ld-wrap ld-watch-row">
                <div aria-hidden="true" className="ld-watch">
                    <DeviceFrame className="ld-watch-device" device="watch" theme="dark">
                        <WatchDemo />
                    </DeviceFrame>
                </div>
                <div className="ld-watch-copy" data-reveal="group">
                    <span className="ld-eyebrow ld-r">{watch.eyebrow}</span>
                    <h2 className="ld-h2 ld-r" id="watch-title" style={{ "--i": "1" }}>
                        {watch.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "2" }}>
                        {watch.lead}
                    </p>
                    <ol className="ld-points ld-r" style={{ "--i": "3" }}>
                        {watch.points.map((point, index) => (
                            <li key={point}>
                                <span>{String(index + 1).padStart(2, "0")}</span>
                                {point}
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}
