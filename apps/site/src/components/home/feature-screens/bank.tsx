import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";
import { TabBar } from "@/components/app-ui/chrome";
import { COUNTRY_CASTS } from "@/components/app-ui/country-casts";
import { formatAmount } from "@/components/app-ui/money";
import { CategoryIconTile } from "@/components/app-ui/tile";

import { FlDayHeader, FlLogRow, Header, ScreenStage, useScreenMoney, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";

const BANK_COUNTRIES = new Set(["US", "CA"]);

// Bank links only exist in the US and Canada, so everyone else sees the US setup in USD.
export function bankSide({
    cast,
    ledger,
    locale,
}: Pick<ReturnType<typeof useScreenMoney>, "cast" | "ledger" | "locale">) {
    const home = BANK_COUNTRIES.has(cast.country);
    const row = home ? cast : COUNTRY_CASTS.US;
    const currency = home ? cast.currency : "USD";
    const amount = (usd: number) => {
        const value = home ? ledger.price(usd) : usd;
        return `${value < 0 ? "−" : ""}${formatAmount(Math.abs(value), currency, locale)}`;
    };
    return { amount, bank: row.accounts.bank, cast: row, merchants: row.merchants };
}

function useBankSide() {
    return bankSide(useScreenMoney());
}

function Tile({ logo, size = 34 }: { logo: string; size?: number }) {
    return <CategoryIconTile color="#8a8a8a" icon="Bank" logo={logo} radius={size * 0.3} size={size} />;
}

function Yesterday({
    amount,
    merchants,
}: {
    amount: (usd: number) => string;
    merchants: ReturnType<typeof useBankSide>["merchants"];
}) {
    const copy = useIntlayer("landing-feature-screens");
    const rows = [
        { brand: merchants.grocery2 ?? merchants.grocery, icon: "ShoppingCart01", time: "19:02", usd: -54.3 },
        { brand: merchants.fuel ?? merchants.grocery, icon: "Fuel01", time: "17:45", usd: -38 },
        { brand: merchants.online ?? merchants.grocery, icon: "ShoppingBag01", time: "11:20", usd: -24.99 },
        { brand: merchants.telco ?? merchants.grocery, icon: "Wifi01", time: "09:00", usd: -65 },
    ];
    return (
        <>
            <FlDayHeader label={copy.common.yesterday.value} total="" />
            {rows.map((row) => (
                <FlLogRow
                    amount={amount(row.usd)}
                    color="#8a8a8a"
                    icon={row.icon}
                    key={row.brand.name + row.time}
                    logo={row.brand.logo}
                    name={row.brand.name}
                    time={row.time}
                />
            ))}
        </>
    );
}

export function BankScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const side = useBankSide();
    const { bank, merchants } = side;
    const { play, ref } = useScreenPlay();
    const food = merchants.delivery ?? merchants.grocery;
    const rows = [
        { amount: -18.4, brand: merchants.ride ?? merchants.grocery, icon: "Bus01", time: "08:12" },
        { amount: -86.4, brand: merchants.grocery, icon: "ShoppingCart01", time: "18:20" },
    ];

    return (
        <AppScreen fit label={copy.bank.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <Header title={copy.bank.log.value} />

                <div className="ld-fs-strip" style={{ top: 118 }}>
                    <Tile logo={bank.logo} size={22} />
                    <span className="ld-fs-stack-line">
                        <span className="ld-fs-swap-out" style={vars({ "--at": "5.6s" })}>
                            {copy.bank.syncing({ bank: bank.name })}
                        </span>
                        <span className="ld-fs-swap-in" style={vars({ "--at": "5.6s" })}>
                            {copy.bank.reviewed({ bank: bank.name })}
                        </span>
                    </span>
                </div>

                <div className="ld-fs-list" style={{ top: 170 }}>
                    <FlDayHeader label={copy.common.today.value} total="" />

                    <div className="ld-fs-drop" style={vars({ "--at": "0.6s" })}>
                        <div className="ld-fs-stack">
                            <div className="ld-fs-swap-out" style={vars({ "--at": "3.6s" })}>
                                <FlLogRow
                                    amount={side.amount(-42.18)}
                                    color="#8a8a8a"
                                    icon="Restaurant01"
                                    logo={food.logo}
                                    name={food.name}
                                    tag={copy.bank.pending.value}
                                    time="20:41"
                                />
                            </div>
                            <div className="ld-fs-swap-in" style={vars({ "--at": "3.6s" })}>
                                <FlLogRow
                                    amount={side.amount(-48.5)}
                                    color="#8a8a8a"
                                    icon="Restaurant01"
                                    logo={food.logo}
                                    name={food.name}
                                    tag={copy.bank.posted.value}
                                    time="20:41"
                                />
                            </div>
                        </div>
                    </div>

                    {rows.map((row, index) => (
                        <div
                            className="ld-fs-drop"
                            key={row.brand.name}
                            style={vars({ "--at": `${1.4 + index * 0.8}s` })}
                        >
                            <div className="ld-fs-stack">
                                <div className="ld-fs-swap-out" style={vars({ "--at": "5.6s" })}>
                                    <FlLogRow
                                        amount={side.amount(row.amount)}
                                        color="#8a8a8a"
                                        icon={row.icon}
                                        logo={row.brand.logo}
                                        name={row.brand.name}
                                        tag={copy.common.review.value}
                                        time={row.time}
                                    />
                                </div>
                                <div className="ld-fs-swap-in" style={vars({ "--at": "5.6s" })}>
                                    <FlLogRow
                                        amount={side.amount(row.amount)}
                                        color="#8a8a8a"
                                        icon={row.icon}
                                        logo={row.brand.logo}
                                        name={row.brand.name}
                                        time={row.time}
                                    />
                                </div>
                            </div>
                        </div>
                    ))}

                    <Yesterday amount={side.amount} merchants={merchants} />
                </div>

                <TabBar selected="log" />
            </ScreenStage>
        </AppScreen>
    );
}
