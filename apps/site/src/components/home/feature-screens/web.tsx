import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";
import { TabBar } from "@/components/app-ui/chrome";

import { DeviceFrame } from "../device-frame";
import { FlDayHeader, FlLogRow, Header, ScreenStage, useScreenMoney, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";
import { dayMonth } from "./timing";

const SEP_12 = new Date(Date.UTC(2026, 8, 12));
const SEP_11 = new Date(Date.UTC(2026, 8, 11));

function Logo({ logo }: { logo: string }) {
    return <img alt="" className="ld-fs-logo" height={16} src={`/media/logos/${logo}.webp`} width={16} />;
}

function WebWindow({ children }: { children: ReactNode }) {
    const copy = useIntlayer("landing-feature-screens");
    return (
        <div className="ld-fs-win">
            <div className="ld-fs-win-bar">
                <span />
                <span />
                <span />
                <em>app.tryoutlayr.com</em>
            </div>
            <div className="ld-fs-win-body">
                <div className="ld-fs-side">
                    <b>
                        <i>O</i> Outlayr
                    </b>
                    <span data-on="">{copy.web.transactions.value}</span>
                    <span>{copy.web.budgets.value}</span>
                    <span>{copy.web.upcoming.value}</span>
                    <span>{copy.web.insights.value}</span>
                    <span>{copy.web.accounts.value}</span>
                </div>
                <div className="ld-fs-win-main">{children}</div>
            </div>
        </div>
    );
}

function useWebRows() {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, locale, signed } = useScreenMoney();
    const { merchants } = cast;
    return [
        { amount: signed(-62.1), id: "grocery", brand: merchants.grocery, when: copy.common.yesterday.value },
        {
            amount: signed(-12.8),
            id: "ride",
            brand: merchants.ride ?? merchants.grocery,
            when: copy.common.yesterday.value,
        },
        {
            amount: signed(-34.2),
            id: "online",
            brand: merchants.online ?? merchants.grocery,
            when: dayMonth(SEP_12, locale),
        },
        {
            amount: signed(-9.99),
            id: "telco",
            brand: merchants.telco ?? merchants.grocery,
            when: dayMonth(SEP_11, locale),
        },
    ];
}

function WebRow({ amount, logo, name, when }: { amount: string; logo: string; name: string; when: string }) {
    return (
        <div className="ld-fs-wrow">
            <Logo logo={logo} />
            <span>{name}</span>
            <em>{when}</em>
            <b>{amount}</b>
        </div>
    );
}

export function WebScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, signed } = useScreenMoney();
    const rows = useWebRows();
    const { play, ref } = useScreenPlay();
    const [first] = rows;
    const fresh = { amount: signed(-23.4), brand: cast.merchants.grocery2 ?? cast.merchants.grocery };

    return (
        <div className="ld-fs-web" data-theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div className="ld-fs-pair">
                    <WebWindow>
                        <div className="ld-fs-win-head">
                            <strong>{copy.web.transactions.value}</strong>
                            <em className="ld-fs-fade" style={vars({ "--at": "2.4s" })}>
                                {copy.web.synced.value}
                            </em>
                        </div>
                        <div className="ld-fs-wfresh" style={vars({ "--at": "2.2s" })}>
                            <WebRow
                                amount={fresh.amount}
                                logo={fresh.brand.logo}
                                name={fresh.brand.name}
                                when={copy.common.now.value}
                            />
                        </div>
                        {rows.map((row) => (
                            <WebRow
                                amount={row.amount}
                                key={row.id}
                                logo={row.brand.logo}
                                name={row.brand.name}
                                when={row.when}
                            />
                        ))}
                    </WebWindow>

                    <div className="ld-fs-mini">
                        <DeviceFrame device="iphone" finish={theme === "dark" ? "black" : "silver"}>
                            <AppScreen fit label={copy.web.phone.value} locale={locale} theme={theme}>
                                <Header title={copy.bank.log.value} />
                                <div className="ld-fs-list" style={{ top: 130 }}>
                                    <FlDayHeader label={copy.common.today.value} total="" />
                                    <div className="ld-fs-drop" style={vars({ "--at": "1.2s" })}>
                                        <FlLogRow
                                            amount={fresh.amount}
                                            color="#8a8a8a"
                                            icon="ShoppingCart01"
                                            logo={fresh.brand.logo}
                                            name={fresh.brand.name}
                                            time={copy.common.now.value}
                                        />
                                    </div>
                                    {first ? (
                                        <FlLogRow
                                            amount={first.amount}
                                            color="#8a8a8a"
                                            icon="ShoppingCart01"
                                            logo={first.brand.logo}
                                            name={first.brand.name}
                                            time={copy.common.yesterday.value}
                                        />
                                    ) : null}
                                </div>
                                <TabBar selected="log" />
                            </AppScreen>
                        </DeviceFrame>
                    </div>
                </div>
            </ScreenStage>
        </div>
    );
}
