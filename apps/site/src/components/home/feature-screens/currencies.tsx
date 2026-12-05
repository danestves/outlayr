import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";
import { USD_RATES } from "@/components/app-ui/country-casts";
import { formatAmount } from "@/components/app-ui/money";

import { Header, ScreenStage, useScreenMoney, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";
import { dayMonth } from "./timing";

const RATES = new Map<string, number>([["USD", 1], ...Object.entries(USD_RATES)]);
const AMOUNTS = new Map<string, number>([
    ["EUR", 12.4],
    ["GBP", 8.9],
    ["JPY", 1800],
    ["MXN", 240],
    ["USD", 15],
]);
const RATE_DAY = new Date(Date.UTC(2026, 8, 14));

function useFx() {
    const { cast, format, locale } = useScreenMoney();
    const home = cast.currency;
    const toHome = (value: number, code: string) => (value / (RATES.get(code) ?? 1)) * (RATES.get(home) ?? 1);
    const foreigns = ["EUR", "GBP", "JPY", "USD", "MXN"].filter((code) => code !== home);
    const show = (value: number, code: string) => formatAmount(value, code, locale);
    return { foreigns, format, home, show, toHome };
}

export function CurrencyScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const fx = useFx();
    const { play, ref } = useScreenPlay();
    const names = new Intl.DisplayNames(locale, { type: "currency" });
    const pick = fx.foreigns.includes("JPY") ? "JPY" : (fx.foreigns[0] ?? "EUR");
    const list = [fx.home, "USD", "EUR", "GBP", "MXN", "BRL", "CAD", pick, "KRW", "CHF"].filter(
        (code, index, all) => all.indexOf(code) === index
    );
    const value = AMOUNTS.get(pick) ?? 20;
    const rateDate = dayMonth(RATE_DAY, locale);

    return (
        <AppScreen fit label={copy.currencies.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <Header back title={copy.currencies.newEntry.value} />

                <div className="ld-fs-amount" style={{ top: 170 }}>
                    <span className="ld-fs-chip" style={vars({ "--at": "0.8s" })}>
                        <span className="ld-fs-stack-line">
                            <span className="ld-fs-swap-out" style={vars({ "--at": "3.4s" })}>
                                {fx.home}
                            </span>
                            <span className="ld-fs-swap-in" style={vars({ "--at": "3.4s" })}>
                                {pick}
                            </span>
                        </span>
                    </span>
                    <strong className="ld-fs-fade" style={vars({ "--at": "3.8s" })}>
                        {fx.show(value, pick)}
                    </strong>
                    <span className="ld-fs-muted ld-fs-fade" style={vars({ "--at": "4.6s" })}>
                        {copy.currencies.rate({ amount: fx.format(fx.toHome(value, pick)), date: rateDate })}
                    </span>
                </div>

                <div className="ld-fs-card ld-fs-fade" style={vars({ "--at": "4.8s", top: "420px" })}>
                    <div className="ld-fs-row">
                        <span className="ld-fs-row-name">{copy.common.restaurants.value}</span>
                        <span className="ld-fs-muted">{copy.currencies.category.value}</span>
                    </div>
                    <div className="ld-fs-row">
                        <span className="ld-fs-row-name">{rateDate}</span>
                        <span className="ld-fs-muted">{copy.currencies.date.value}</span>
                    </div>
                    <div className="ld-fs-row">
                        <span className="ld-fs-row-name">{fx.home}</span>
                        <span className="ld-fs-muted">{copy.currencies.totalsIn.value}</span>
                    </div>
                </div>

                <div className="ld-fs-sheet" style={vars({ "--at": "1.1s" })}>
                    <span className="ld-fs-sheet-title">{copy.currencies.sheet.value}</span>
                    <div className="ld-fs-search ld-fs-search-in">
                        <span className="ld-fs-muted">⌕</span>
                        <span className="ld-fs-search-hint" style={vars({ "--at": "2.4s" })}>
                            {copy.currencies.search.value}
                        </span>
                        <span className="ld-fs-typed" style={vars({ "--at": "2.4s" })}>
                            {pick.toLowerCase()}
                        </span>
                    </div>
                    <div className="ld-fs-card ld-fs-card-in">
                        {list.map((code) => (
                            <div
                                className={`ld-fs-row${code === pick ? " ld-fs-tap" : ""}`}
                                key={code}
                                style={vars({ "--at": "3s" })}
                            >
                                <span className="ld-fs-code">{code}</span>
                                <span className="ld-fs-row-name">{names.of(code)}</span>
                                {code === fx.home ? (
                                    <span className="ld-fs-muted">{copy.currencies.home.value}</span>
                                ) : null}
                            </div>
                        ))}
                    </div>
                </div>
            </ScreenStage>
        </AppScreen>
    );
}
