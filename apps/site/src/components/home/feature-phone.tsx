import type { Locale } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { StatusBar } from "@/stageshow/phone";

import { DeviceFrame } from "./device-frame";
import { Replica } from "./replica";
import type { Replicas } from "./replica";
import { useDarkTheme } from "./use-dark-theme";
import { WatchMini } from "./watch-mini";

import "./feature-phone.css";
import "./feature-screens/feature-screens.css";

type Theme = "dark" | "light";

// The demo day has no settled rows; show a day that does so the watch reads a real amount.
const WATCH_DAY = new Date(2026, 8, 11, 23, 30);

interface Canvas {
    fit?: boolean;
    locale: Locale;
    theme: Theme;
}

type Draw = (replicas: Replicas, canvas: Canvas) => ReactNode;

const entry: Draw = ({ NewEntryScreen }, canvas) => <NewEntryScreen {...canvas} />;
const log: Draw = ({ LogScreen }, canvas) => <LogScreen {...canvas} />;
const accounts: Draw = ({ AccountsScreen }, canvas) => <AccountsScreen {...canvas} />;

const applePay: Draw = ({ ApplePayScreen }, canvas) => <ApplePayScreen locale={canvas.locale} theme={canvas.theme} />;
const appearance: Draw = ({ AppearanceScreen }, canvas) => (
    <AppearanceScreen locale={canvas.locale} theme={canvas.theme} />
);
const bank: Draw = ({ BankScreen }, canvas) => <BankScreen locale={canvas.locale} theme={canvas.theme} />;
const budgets: Draw = ({ FeatureBudgetsScreen }, canvas) => (
    <FeatureBudgetsScreen locale={canvas.locale} theme={canvas.theme} />
);
const currencies: Draw = ({ CurrencyScreen }, canvas) => <CurrencyScreen locale={canvas.locale} theme={canvas.theme} />;
const exportScreen: Draw = ({ ExportScreen }, canvas) => <ExportScreen locale={canvas.locale} theme={canvas.theme} />;
const goals: Draw = ({ GoalsScreen }, canvas) => <GoalsScreen locale={canvas.locale} theme={canvas.theme} />;
const importScreen: Draw = ({ ImportScreen }, canvas) => <ImportScreen locale={canvas.locale} theme={canvas.theme} />;
const languages: Draw = ({ LanguagesScreen }, canvas) => (
    <LanguagesScreen locale={canvas.locale} theme={canvas.theme} />
);
const notion: Draw = ({ NotionScreen }, canvas) => <NotionScreen locale={canvas.locale} theme={canvas.theme} />;
const offline: Draw = ({ OfflineScreen }, canvas) => <OfflineScreen locale={canvas.locale} theme={canvas.theme} />;
const privacy: Draw = ({ PrivacyScreen }, canvas) => <PrivacyScreen locale={canvas.locale} theme={canvas.theme} />;
const profiles: Draw = ({ ProfilesScreen }, canvas) => <ProfilesScreen locale={canvas.locale} theme={canvas.theme} />;
const split: Draw = ({ SplitScreen }, canvas) => <SplitScreen locale={canvas.locale} theme={canvas.theme} />;

const SCREENS = new Map<string, Draw>([
    ["accounts", accounts],
    ["appearance", appearance],
    ["applePay", applePay],
    ["bank", bank],
    ["budgets", budgets],
    ["currencies", currencies],
    ["export", exportScreen],
    ["goals", goals],
    ["import", importScreen],
    ["insights", ({ InsightsScreen }, canvas) => <InsightsScreen {...canvas} />],
    ["languages", languages],
    ["notion", notion],
    ["offline", offline],
    ["privacy", privacy],
    ["profiles", profiles],
    ["say", ({ SayFilm }, canvas) => <SayFilm {...canvas} />],
    ["snap", ({ SnapFilm }, canvas) => <SnapFilm {...canvas} />],
    ["split", split],
    ["subscriptions", ({ UpcomingScreen }, canvas) => <UpcomingScreen {...canvas} />],
    ["type", ({ TypeFilm }, canvas) => <TypeFilm {...canvas} />],
]);

export function FeaturePhone({ id, still }: { id: string; still: boolean }) {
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
                    <Replica theme={theme}>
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
    if (id === "web") {
        return (
            <div className="ld-feat-browser" data-theme={theme}>
                <Replica theme={theme}>
                    {({ WebScreen }, locale) => <WebScreen locale={locale} theme={theme} />}
                </Replica>
            </div>
        );
    }
    const unplayed = still && id === "type";
    const draw = unplayed ? entry : (SCREENS.get(id) ?? log);
    return (
        <DeviceFrame device="iphone" finish={finish}>
            <div className="contents" data-take="play">
                <Replica key={unplayed ? "still" : "film"} theme={theme}>
                    {(replicas, locale) => draw(replicas, { fit: true, locale, theme })}
                </Replica>
            </div>
        </DeviceFrame>
    );
}
