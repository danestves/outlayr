import { AppScreen } from "@/components/app-ui/canvas";
import { Fab, NavHeader, TabBar, TOOLBAR_SYMBOLS } from "@/components/app-ui/chrome";
import { CategoryIconTile } from "@/components/app-ui/tile";
import { useIntlayer } from "@/lib/intlayer";

import { FlDayHeader, FlLogRow, ScreenStage, useScreenMoney, vars } from "./kit";
import type { ScreenProps } from "./kit";

const PARTS = [
    { amount: 62.4, color: "#2D7A3E", icon: "ShoppingCart01", key: "groceries" },
    { amount: 15, color: "#1567B0", icon: "Sofa01", key: "home" },
    { amount: 9, color: "#8A5CF6", icon: "Health", key: "personalCare" },
] as const;

export function SplitScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, format, local, signed } = useScreenMoney();
    const { grocery } = cast.merchants;
    const total = local(86.4);
    const parts = PARTS.map((part) => ({ ...part, amount: local(part.amount) }));
    const last = parts.at(-1);
    if (last) {
        last.amount = total - parts.slice(0, -1).reduce((sum, part) => sum + part.amount, 0);
    }
    const remaining = (count: number) =>
        format(total - parts.slice(0, count).reduce((sum, part) => sum + part.amount, 0));

    return (
        <AppScreen fit label={copy.split.description} locale={locale} theme={theme}>
            <ScreenStage>
                <div style={{ position: "absolute", top: 122, right: 20, left: 20 }}>
                    <FlDayHeader label={copy.common.today} total={signed(-86.4)} />
                    <FlLogRow
                        amount={signed(-86.4)}
                        color={cast.colors[grocery.logo] ?? "#E2231A"}
                        icon="ShoppingCart01"
                        logo={grocery.logo}
                        name={grocery.name}
                        tag={copy.common.split}
                        time="13:05"
                    />
                </div>

                <div className="ld-fl-backdrop" />
                <div className="ld-fl-halfsheet ld-fl-a-sheet" style={{ top: 286 }}>
                    <div className="ld-fl-grabber" />
                    <span className="ld-fl-sheet-title">{copy.split.title}</span>

                    <div className="ld-fl-split-merchant">
                        <CategoryIconTile
                            color={cast.colors[grocery.logo] ?? "#E2231A"}
                            icon="ShoppingCart01"
                            logo={grocery.logo}
                            radius={10}
                            size={36}
                        />
                        <span className="ld-fl-split-merchant-name">{grocery.name}</span>
                        <span className="ld-fl-split-total">{format(total)}</span>
                    </div>

                    <div className="ld-fl-split-status">
                        <span className="ld-fl-split-status-label">{copy.split.unassigned}</span>
                        <span className="ld-fl-stack">
                            <span className="ld-fl-a-window" style={vars({ "--d": "0.7s" })}>
                                {format(total)}
                            </span>
                            <span className="ld-fl-a-window" style={vars({ "--d": "1.9s" })}>
                                {remaining(1)}
                            </span>
                            <span className="ld-fl-a-window" style={vars({ "--d": "3.1s" })}>
                                {remaining(2)}
                            </span>
                            <span className="ld-fl-a-fade" data-final style={vars({ "--d": "4.3s" })}>
                                {copy.split.balanced}
                            </span>
                        </span>
                    </div>

                    {parts.map((part, index) => (
                        <div className="ld-fl-a-rise" key={part.key} style={vars({ "--d": `${0.8 + index * 1.2}s` })}>
                            <div className="ld-fl-split-row">
                                <CategoryIconTile color={part.color} icon={part.icon} size={28} />
                                <span className="ld-fl-split-row-name">{copy.common[part.key]}</span>
                                <span className="ld-fl-split-row-amount">{format(part.amount)}</span>
                            </div>
                        </div>
                    ))}

                    <div className="ld-fl-add-row ld-fl-a-fade" style={vars({ "--d": "4.5s" })}>
                        <span className="ld-fl-plus">+</span>
                        {copy.split.addCategory}
                    </div>

                    <div className="ld-fl-primary ld-fl-a-fade" style={vars({ "--d": "4.8s" })}>
                        {copy.split.save}
                    </div>
                </div>

                <Fab />
                <NavHeader end={TOOLBAR_SYMBOLS.filter} start={TOOLBAR_SYMBOLS.search} title="log.title" />
                <TabBar selected="log" />
            </ScreenStage>
        </AppScreen>
    );
}
