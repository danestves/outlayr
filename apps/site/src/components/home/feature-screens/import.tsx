import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";
import { CategoryIconTile } from "@/components/app-ui/tile";

import { FlBack, FlCheck, FlEyebrow, FlLogRow, FlTitle, ScreenStage, useScreenMoney, useScreenPlay } from "./kit";
import type { ScreenProps } from "./kit";
import { dayMonth } from "./timing";

function Chevron() {
    return (
        <svg className="ld-fl-chevron" fill="none" height="12" viewBox="0 0 8 12" width="8">
            <path
                d="M1.5 1.5 6 6l-4.5 4.5"
                stroke="var(--muted)"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
            />
        </svg>
    );
}

export function ImportScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, signed } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const { grocery } = cast.merchants;
    const march = new Date(Date.UTC(2026, 2, 1));
    const sources = [
        { color: "#2F6FED", icon: "Wallet01", name: "Money Manager", note: copy.import.app.value },
        { color: "#1F9D6B", icon: "MoneyBag01", name: "Rial", note: copy.import.app.value },
        { color: "#E08A1E", icon: "ShoppingCart01", name: "Wallet", note: copy.import.app.value },
        { color: "#2C7BE5", icon: "Wallet01", name: "Bluecoins", note: copy.import.app.value },
        { color: "#17150F", icon: "Laptop", name: "Notion", note: copy.import.app.value },
        { color: "#C2371B", icon: "Laptop", name: copy.import.csv.value, note: ".csv" },
        { color: "#8A5CF6", icon: "Laptop", name: copy.import.pdf.value, note: "PRO" },
    ];

    return (
        <AppScreen fit label={copy.import.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div style={{ position: "absolute", top: 112, right: 20, left: 20 }}>
                    <FlEyebrow>{copy.import.eyebrow.value}</FlEyebrow>
                    <span
                        style={{
                            marginTop: 2,
                            color: "var(--foreground)",
                            fontSize: 19,
                            fontWeight: 600,
                            lineHeight: "25px",
                        }}
                    >
                        {copy.import.sourceTitle.value}
                    </span>
                    <span style={{ marginTop: 3, color: "var(--muted)", fontSize: 12, lineHeight: "17px" }}>
                        {copy.import.choose.value}
                    </span>
                    <div className="ld-fl-source-list">
                        {sources.map((source, index) => (
                            <div
                                className={`ld-fl-source-row${index === 0 ? " ld-fl-a-tapped" : ""}`}
                                key={source.name}
                            >
                                <CategoryIconTile color={source.color} icon={source.icon} size={32} />
                                <span className="ld-fl-source-name">{source.name}</span>
                                <span
                                    className={source.note === "PRO" ? "ld-fl-pro" : "ld-fl-source-note"}
                                    style={source.note === "PRO" ? undefined : { marginRight: 2 }}
                                >
                                    {source.note}
                                </span>
                                <Chevron />
                            </div>
                        ))}
                    </div>
                </div>

                <div className="ld-fl-backdrop ld-fl-a-fade" style={{ position: "absolute" }} />
                <div className="ld-fl-halfsheet ld-fl-a-sheet" style={{ top: 382 }}>
                    <div className="ld-fl-grabber" />
                    <span className="ld-fl-sheet-title">{copy.import.eyebrow.value}</span>
                    <span className="ld-fl-sheet-source">{copy.import.sheetSource.value}</span>

                    <span className="ld-fl-big-count ld-fl-a-rise">214</span>
                    <span className="ld-fl-count-label">{copy.import.ready.value}</span>

                    <div className="ld-fl-dup-line ld-fl-a-rise">
                        <FlCheck size={14} />
                        {copy.import.duplicates.value}
                    </div>

                    <div style={{ marginTop: 14, borderTop: "1px solid var(--border)" }}>
                        <FlLogRow
                            amount={signed(-86.4)}
                            color={cast.colors[grocery.logo] ?? "#E2231A"}
                            icon="ShoppingCart01"
                            logo={grocery.logo}
                            name={grocery.name}
                            time={dayMonth(march, locale)}
                        />
                        <FlLogRow
                            amount={signed(2100)}
                            color="#00714A"
                            icon="MoneyBag01"
                            income
                            name={copy.common.salary.value}
                            time={dayMonth(march, locale)}
                        />
                    </div>

                    <div className="ld-fl-primary ld-fl-a-fade">{copy.import.primary.value}</div>
                </div>

                <FlBack />
                <FlTitle>{copy.import.sourceTitle.value}</FlTitle>
            </ScreenStage>
        </AppScreen>
    );
}
