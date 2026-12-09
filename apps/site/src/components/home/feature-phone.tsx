import type { ComponentType } from "react";

import { AccountsScreen } from "@/components/app-ui/accounts";
import { DemoCastContext } from "@/components/app-ui/canvas";
import type { AppTheme, CanvasProps } from "@/components/app-ui/canvas";
import { SayFilm, SnapFilm, TypeFilm } from "@/components/app-ui/capture";
import type { DemoCast } from "@/components/app-ui/cast";
import { NewEntryScreen } from "@/components/app-ui/entry";
import { InsightsScreen } from "@/components/app-ui/insights";
import { UpcomingScreen } from "@/components/app-ui/upcoming";
import { MediumWidget, SmallWidget } from "@/components/app-ui/widgets";
import { useLocale } from "@/lib/intlayer";
import { StatusBar } from "@/stageshow/phone";

import { DeviceFrame } from "./device-frame";
import { AppearanceScreen } from "./feature-screens/appearance";
import { ApplePayScreen } from "./feature-screens/apple-pay";
import { BankScreen } from "./feature-screens/bank";
import { FeatureBudgetsScreen } from "./feature-screens/budgets";
import { CurrencyScreen } from "./feature-screens/currencies";
import { ExportScreen } from "./feature-screens/export";
import { GoalsScreen } from "./feature-screens/goals";
import { ImportScreen } from "./feature-screens/import";
import { LanguagesScreen } from "./feature-screens/languages";
import { NotionScreen } from "./feature-screens/notion";
import { OfflineScreen } from "./feature-screens/offline";
import { PrivacyScreen } from "./feature-screens/privacy";
import { ProfilesScreen } from "./feature-screens/profiles";
import { SplitScreen } from "./feature-screens/split";
import type { ItemId } from "./feature-screens/timing";
import { WebScreen } from "./feature-screens/web";
import { WatchFace, WatchMini } from "./watch-mini";

import "./feature-phone.css";
import "./feature-screens/feature-screens.css";

// The demo day has no settled rows; show a day that does so the watch reads a real amount.
const WATCH_DAY = new Date(2026, 8, 11, 23, 30);

const SCREENS = {
    accounts: AccountsScreen,
    appearance: AppearanceScreen,
    applePay: ApplePayScreen,
    bank: BankScreen,
    budgets: FeatureBudgetsScreen,
    currencies: CurrencyScreen,
    export: ExportScreen,
    goals: GoalsScreen,
    import: ImportScreen,
    insights: InsightsScreen,
    languages: LanguagesScreen,
    notion: NotionScreen,
    offline: OfflineScreen,
    privacy: PrivacyScreen,
    profiles: ProfilesScreen,
    say: SayFilm,
    snap: SnapFilm,
    split: SplitScreen,
    subscriptions: UpcomingScreen,
    type: TypeFilm,
    watch: null,
    web: null,
    widgets: null,
} satisfies Record<ItemId, ComponentType<CanvasProps> | null>;

const isFeature = (id: string): id is ItemId => Object.hasOwn(SCREENS, id);

/** Every URL on the site is lowercase, so a feature's fragment is too. */
export const featureAt = (param: string | undefined) =>
    Object.keys(SCREENS)
        .filter(isFeature)
        .find((id) => id.toLowerCase() === param);

/** What the capture section shows before its first film. */
export function FirstPhone() {
    const { locale } = useLocale();
    return (
        <DeviceFrame device="iphone">
            <NewEntryScreen className="light-only" fit locale={locale} theme="light" />
            <NewEntryScreen className="dark-only" fit locale={locale} theme="dark" />
        </DeviceFrame>
    );
}

function Phone({ id, theme }: { id: ItemId; theme: AppTheme }) {
    const { locale } = useLocale();
    const canvas = { fit: true, locale, theme };
    const Screen = SCREENS[id];
    if (Screen) {
        return (
            <DeviceFrame device="iphone" theme={theme}>
                <Screen {...canvas} />
            </DeviceFrame>
        );
    }
    if (id === "watch") {
        return (
            <div className="ld-feat-watch" data-theme={theme}>
                <WatchMini className="ld-watch-mini-big">
                    <WatchFace now={WATCH_DAY} />
                </WatchMini>
            </div>
        );
    }
    if (id === "web") {
        return (
            <div className="ld-feat-browser" data-theme={theme}>
                <WebScreen locale={locale} theme={theme} />
            </div>
        );
    }
    return (
        <DeviceFrame device="iphone" theme={theme}>
            <div className="ld-springboard" data-theme={theme}>
                <StatusBar />
                <div className="ld-spring-w ld-spring-w-m" style={{ "--d": "0" }}>
                    <MediumWidget {...canvas} kind="ledger" />
                </div>
                <div className="ld-spring-w" style={{ "--d": "1" }}>
                    <SmallWidget {...canvas} kind="budget" />
                </div>
                <div className="ld-spring-w" style={{ "--d": "2" }}>
                    <SmallWidget {...canvas} kind="log" />
                </div>
                <div className="ld-spring-w ld-spring-w-m" style={{ "--d": "3" }}>
                    <MediumWidget {...canvas} kind="insights" />
                </div>
            </div>
        </DeviceFrame>
    );
}

export function FeaturePhone({ cast, ...phone }: { cast: DemoCast; id: ItemId; theme: AppTheme }) {
    return (
        <DemoCastContext value={cast}>
            <Phone {...phone} />
        </DemoCastContext>
    );
}
