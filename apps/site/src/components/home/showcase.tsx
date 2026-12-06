import { useIntlayer } from "react-intlayer";

import { BrandLogo } from "./brand-logo";
import { DeviceFrame } from "./device-frame";
import { useCastMoney } from "./feature-screens/kit";

import "./sections.css";
import { BudgetsPhone } from "./slots/budgets-phone";
import { InsightsPhone } from "./slots/insights-phone";
import { useClock, useSeen } from "./use-clock";

const VERDICT_MS = 4200;
const WATCH_STEP_MS = 100;
const WATCH_LOOP = 90;
const WATCH_STILL = 70;
const NEW_AT = 34;
const LOGGED_AT = 66;
const COFFEE_SHOWN = 4;
const TYPE_START = 38;
const TYPE_PACE = 1.6;
const CHIP_AT = 58;

const TODAY = 50;
const COFFEE = 3.5;
const LEFT = 1267.52;

export function Insights() {
    const { insights } = useIntlayer("landingSections");
    const { format, local } = useCastMoney();
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { tick } = useClock(VERDICT_MS, seen);
    const step = tick % 3;
    const text =
        step === 1
            ? insights.subscriptionVerdict({ amount: format(local(2423.82)) })
            : insights.verdicts[step === 0 ? 0 : 1];
    return (
        <section aria-labelledby="insights-title" className="ld-s2 ld-split-sec" id="features">
            <div className="ld-wrap ld-split">
                <div className="ld-copy" data-reveal="group" ref={ref}>
                    <span className="ld-eyebrow ld-r">{insights.eyebrow}</span>
                    <h2 className="ld-h2 ld-r" id="insights-title" style={{ "--i": "1" }}>
                        {insights.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "2" }}>
                        {insights.lead}
                    </p>
                    <div className="ld-quote ld-r" style={{ "--i": "3" }}>
                        <p aria-live="off" className="ld-pop" key={tick}>
                            “{text}”
                        </p>
                    </div>
                </div>
                <div aria-hidden="true" className="ld-crop" data-reveal="group">
                    <div className="ld-r" style={{ "--i": "1" }}>
                        <InsightsPhone />
                    </div>
                </div>
            </div>
        </section>
    );
}

export function Budgets() {
    const { budgets } = useIntlayer("landingSections");
    const { format, local } = useCastMoney();
    return (
        <section aria-labelledby="budgets-title" className="ld-s2 ld-split-sec">
            <div className="ld-wrap ld-split" data-flip="">
                <div aria-hidden="true" className="ld-crop" data-reveal="group">
                    <div className="ld-r">
                        <BudgetsPhone />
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

function Glance({ t }: { t: number }) {
    const { watch } = useIntlayer("landingSections");
    const { cast, format, local, signed } = useCastMoney();
    const { grocery } = cast.merchants;
    const eur = (value: number) => (value < 0 ? signed(value) : format(local(value)));
    const coffeeLast = t < COFFEE_SHOWN;
    const withCoffee = t >= LOGGED_AT || coffeeLast;
    return (
        <div className="ld-watch-glance ld-flip">
            <div className="ld-watch-bar">
                <span>10:30</span>
                <span className="ld-watch-plus">+</span>
            </div>
            <div data-mono="" style={{ marginTop: 12 }}>
                {watch.today}
            </div>
            <div className="ld-watch-big">{eur(withCoffee ? TODAY + COFFEE : TODAY)}</div>
            <div className="ld-watch-left">
                {eur(LEFT)} <span data-mono="">{watch.left}</span>
            </div>
            <div className="ld-watch-meter">
                <i />
            </div>
            <div className="ld-watch-spent" data-mono="">
                {watch.spent}
            </div>
            <div className="ld-watch-last">
                <span className="ld-brand">
                    {coffeeLast ? null : <BrandLogo domain={grocery.logo} radius={5} size={18} />}
                    {coffeeLast ? watch.coffee : grocery.name}
                </span>
                <span>{eur(coffeeLast ? -COFFEE : -TODAY)}</span>
            </div>
        </div>
    );
}

function Typing({ t }: { t: number }) {
    const { watch, ways } = useIntlayer("landingSections");
    const { local, locale } = useCastMoney();
    const price = local(COFFEE);
    const figure = new Intl.NumberFormat(locale, {
        maximumFractionDigits: 2,
        minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    }).format(price);
    const typed = `${watch.typed.value} ${figure}`.slice(0, Math.max(0, Math.floor((t - TYPE_START) / TYPE_PACE)));
    return (
        <div className="ld-watch-new ld-flip">
            <div className="ld-watch-bar">
                <span>{ways.sheet}</span>
                <span>10:31</span>
            </div>
            <div className="ld-watch-typed">{typed}</div>
            <div className="ld-watch-chips">
                {t >= CHIP_AT ? <span className="ld-flip">{watch.coffee}</span> : null}
            </div>
            <div className="ld-watch-add">{watch.add}</div>
        </div>
    );
}

function Logged() {
    const { watch } = useIntlayer("landingSections");
    const { signed } = useCastMoney();
    return (
        <div className="ld-watch-done ld-flip">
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
        </div>
    );
}

function WatchScreen({ t }: { t: number }) {
    if (t < NEW_AT) {
        return <Glance t={t} />;
    }
    return t < LOGGED_AT ? <Typing t={t} /> : <Logged />;
}

export function Watch() {
    const { watch } = useIntlayer("landingSections");
    const { ref, seen } = useSeen<HTMLDivElement>();
    const { reduced, tick } = useClock(WATCH_STEP_MS, seen);
    const t = reduced ? WATCH_STILL : tick % WATCH_LOOP;
    return (
        <section aria-labelledby="watch-title" className="ld-s2 ld-watch-sec">
            <div className="ld-wrap ld-watch-row">
                <div aria-hidden="true" className="ld-watch" ref={ref}>
                    <DeviceFrame className="ld-watch-device" device="watch" finish="black">
                        <div className="ld-watch-screen">
                            <WatchScreen t={t} />
                        </div>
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
                            <li key={point.value}>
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
