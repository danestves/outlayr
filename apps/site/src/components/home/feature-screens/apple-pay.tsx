import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";
import { Fab, NavHeader, TabBar, TOOLBAR_SYMBOLS } from "@/components/app-ui/chrome";

import { FlDayHeader, FlLogRow, ScreenStage, useScreenMoney, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";

const STARBUCKS = { color: "#00704A", icon: "Restaurant01", logo: "starbucks.com" };
const NETFLIX = { color: "#E50914", icon: "FilmRoll01", logo: "netflix.com" };
const AMAZON = { color: "#FF9900", icon: "ShoppingBag01", logo: "amazon.com" };
const UBER = { color: "#111111", icon: "Bus01", logo: "uber.com" };

export function ApplePayScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, local, signed, signedLocal } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const { grocery } = cast.merchants;

    const rows = [
        { amount: -4.5, ...STARBUCKS, name: "Starbucks", tag: copy.common.review.value, time: "09:41" },
        { amount: -15.49, ...NETFLIX, name: "Netflix", tag: undefined, time: "07:00" },
    ];
    const today = rows.reduce((total, row) => total + local(row.amount), 0);
    const before = [
        {
            amount: -62.1,
            color: cast.colors[grocery.logo] ?? "#2D7A3E",
            icon: "ShoppingCart01",
            logo: grocery.logo,
            name: grocery.name,
            time: "18:20",
        },
        { amount: -34.2, ...AMAZON, name: "Amazon", time: "12:04" },
        { amount: -12.8, ...UBER, name: "Uber", time: "08:12" },
    ];
    const yesterday = before.reduce((total, row) => total + local(row.amount), 0);

    return (
        <AppScreen fit label={copy.applePay.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div className="ld-fl-notif ld-fl-a-drop">
                    <div className="ld-fl-notif-icon">O</div>
                    <div className="ld-fl-notif-body">
                        <div className="ld-fl-notif-head">
                            <span className="ld-fl-notif-title">Outlayr</span>
                            <span className="ld-fl-notif-time">{copy.common.now.value}</span>
                        </div>
                        <span className="ld-fl-notif-text">{copy.applePay.logged({ amount: signed(-4.5) })}</span>
                    </div>
                </div>

                <div style={{ position: "absolute", top: 138, right: 20, left: 20, paddingBottom: 100 }}>
                    <FlDayHeader label={copy.common.today.value} total={signedLocal(today)} />
                    {rows.map((row, index) => (
                        <div key={row.name}>
                            <FlLogRow
                                amount={signed(row.amount)}
                                className="ld-fl-a-left"
                                color={row.color}
                                icon={row.icon}
                                logo={row.logo}
                                name={row.name}
                                style={index === 0 ? undefined : vars({ "--d": "0.12s" })}
                                tag={row.tag}
                                time={row.time}
                            />
                            {index < rows.length - 1 ? <div className="ld-fl-hairline" /> : null}
                        </div>
                    ))}
                    <div className="ld-fl-hairline" style={{ marginTop: 4 }} />
                    <FlDayHeader label={copy.common.yesterday.value} total={signedLocal(yesterday)} />
                    {before.map((row, index) => (
                        <div key={row.name}>
                            <FlLogRow
                                amount={signed(row.amount)}
                                color={row.color}
                                icon={row.icon}
                                logo={row.logo}
                                name={row.name}
                                time={row.time}
                            />
                            {index < before.length - 1 ? <div className="ld-fl-hairline" /> : null}
                        </div>
                    ))}
                </div>

                <NavHeader end={TOOLBAR_SYMBOLS.filter} start={TOOLBAR_SYMBOLS.search} title="log.title" />
                <Fab />
                <TabBar selected="log" />
            </ScreenStage>
        </AppScreen>
    );
}
