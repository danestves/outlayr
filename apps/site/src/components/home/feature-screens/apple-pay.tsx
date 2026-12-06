import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";
import { Fab, NavHeader, TabBar, TOOLBAR_SYMBOLS } from "@/components/app-ui/chrome";

import { brandFor, FlDayHeader, FlLogRow, ScreenStage, streamFor, useScreenMoney, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";

export function ApplePayScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, local, signed, signedLocal } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const { grocery } = cast.merchants;
    const coffee = brandFor(cast, "store", "grocery2", "grocery");
    const amazon = brandFor(cast, "online", "store", "grocery");
    const ride = brandFor(cast, "ride", "ride2", "grocery");
    const stream = streamFor(cast);
    const streamAmount = stream.price ?? local(15.49);

    const rows = [
        {
            amount: signed(-4.5),
            color: cast.colors[coffee.logo] ?? "#00704A",
            icon: "Restaurant01",
            logo: coffee.logo,
            name: coffee.name,
            tag: copy.common.review.value,
            time: "09:41",
        },
        {
            amount: signedLocal(-streamAmount),
            color: cast.colors[stream.brand.logo] ?? "#E50914",
            icon: "FilmRoll01",
            logo: stream.brand.logo,
            name: stream.brand.name,
            tag: undefined,
            time: "07:00",
        },
    ];
    const today = local(-4.5) - streamAmount;
    const before = [
        {
            amount: signed(-62.1),
            color: cast.colors[grocery.logo] ?? "#2D7A3E",
            icon: "ShoppingCart01",
            logo: grocery.logo,
            name: grocery.name,
            time: "18:20",
        },
        {
            amount: signed(-34.2),
            color: cast.colors[amazon.logo] ?? "#FF9900",
            icon: "ShoppingBag01",
            logo: amazon.logo,
            name: amazon.name,
            time: "12:04",
        },
        {
            amount: signed(-12.8),
            color: cast.colors[ride.logo] ?? "#111111",
            icon: "Bus01",
            logo: ride.logo,
            name: ride.name,
            time: "08:12",
        },
    ];
    const yesterday = local(-62.1) + local(-34.2) + local(-12.8);

    return (
        <AppScreen fit label={copy.applePay.description({ merchant: coffee.name })} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div className="ld-fl-notif ld-fl-a-drop">
                    <div className="ld-fl-notif-icon">O</div>
                    <div className="ld-fl-notif-body">
                        <div className="ld-fl-notif-head">
                            <span className="ld-fl-notif-title">Outlayr</span>
                            <span className="ld-fl-notif-time">{copy.common.now.value}</span>
                        </div>
                        <span className="ld-fl-notif-text">
                            {copy.applePay.logged({ amount: signed(-4.5), merchant: coffee.name })}
                        </span>
                    </div>
                </div>

                <div style={{ position: "absolute", top: 138, right: 20, left: 20, paddingBottom: 100 }}>
                    <FlDayHeader label={copy.common.today.value} total={signedLocal(today)} />
                    {rows.map((row, index) => (
                        <div key={row.name}>
                            <FlLogRow
                                amount={row.amount}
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
                                amount={row.amount}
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
