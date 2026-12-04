import type { Locale } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { StatusBar } from "@/stageshow/phone";

import { DeviceFrame } from "./device-frame";
import { Replica } from "./replica";
import type { Replicas } from "./replica";
import { useDarkTheme } from "./use-dark-theme";
import { WatchMini } from "./watch-mini";

import "./feature-phone.css";

type Theme = "dark" | "light";

// The demo day has no settled rows; show a day that does so the watch reads a real amount.
const WATCH_DAY = new Date(2026, 8, 11, 23, 30);

interface Canvas {
    fit?: boolean;
    locale: Locale;
    theme: Theme;
}

type Draw = (replicas: Replicas, canvas: Canvas) => ReactNode;

const log: Draw = ({ LogScreen }, canvas) => <LogScreen {...canvas} />;
const accounts: Draw = ({ AccountsScreen }, canvas) => <AccountsScreen {...canvas} />;
const budgets: Draw = ({ BudgetsScreen }, canvas) => <BudgetsScreen {...canvas} slot="feat" />;

const SCREENS = new Map<string, Draw>([
    ["accounts", accounts],
    [
        "appearance",
        ({ LogScreen }, canvas) => <LogScreen {...canvas} theme={canvas.theme === "dark" ? "light" : "dark"} />,
    ],
    ["applePay", log],
    ["bank", accounts],
    ["budgets", budgets],
    ["currencies", accounts],
    ["export", log],
    ["goals", budgets],
    ["import", log],
    ["insights", ({ InsightsScreen }, canvas) => <InsightsScreen {...canvas} />],
    ["languages", ({ LogScreen }, canvas) => <LogScreen {...canvas} locale="ja" />],
    ["notion", log],
    ["offline", log],
    ["privacy", log],
    ["profiles", accounts],
    ["say", ({ SayFilm }, canvas) => <SayFilm {...canvas} />],
    ["snap", ({ SnapFilm }, canvas) => <SnapFilm {...canvas} />],
    ["split", log],
    ["subscriptions", ({ UpcomingScreen }, canvas) => <UpcomingScreen {...canvas} />],
    ["type", ({ TypeFilm }, canvas) => <TypeFilm {...canvas} />],
    ["web", log],
]);

export function FeaturePhone({ id }: { id: string }) {
    const dark = useDarkTheme();
    const theme: Theme = dark ? "dark" : "light";
    const finish = dark ? "black" : "silver";
    if (id === "watch") {
        return (
            <div className="ld-feat-watch" data-theme={theme}>
                <WatchMini big now={WATCH_DAY} />
            </div>
        );
    }
    if (id === "widgets") {
        return (
            <DeviceFrame device="iphone" finish={finish}>
                <div className="ld-springboard" data-theme={theme}>
                    <StatusBar />
                    <Replica>
                        {({ MediumWidget, SmallWidget }, locale) => (
                            <>
                                <div className="ld-spring-w ld-spring-w-m" style={{ "--d": "0" }}>
                                    <MediumWidget fit kind="ledger" locale={locale} theme={theme} />
                                </div>
                                <div className="ld-spring-w" style={{ "--d": "1" }}>
                                    <SmallWidget fit kind="budget" locale={locale} theme={theme} />
                                </div>
                                <div className="ld-spring-w" style={{ "--d": "2" }}>
                                    <SmallWidget fit kind="log" locale={locale} theme={theme} />
                                </div>
                                <div className="ld-spring-w ld-spring-w-m" style={{ "--d": "3" }}>
                                    <MediumWidget fit kind="insights" locale={locale} theme={theme} />
                                </div>
                            </>
                        )}
                    </Replica>
                </div>
            </DeviceFrame>
        );
    }
    const draw = SCREENS.get(id) ?? log;
    return (
        <DeviceFrame device="iphone" finish={finish}>
            <div className="contents" data-take="play">
                <Replica>{(replicas, locale) => draw(replicas, { fit: true, locale, theme })}</Replica>
            </div>
        </DeviceFrame>
    );
}
