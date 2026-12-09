import Constants from "expo-constants";
import { View } from "react-native";

import arepaPreview from "@/assets/images/app-icon-previews/arepa.png";
import balloonPreview from "@/assets/images/app-icon-previews/balloon.png";
import coffeePreview from "@/assets/images/app-icon-previews/coffee.png";
import defaultPreview from "@/assets/images/app-icon-previews/default.png";
import embossPreview from "@/assets/images/app-icon-previews/emboss.png";
import hairlinePreview from "@/assets/images/app-icon-previews/hairline.png";
import inkPreview from "@/assets/images/app-icon-previews/ink.png";
import monoPreview from "@/assets/images/app-icon-previews/mono.png";
import oriAstronautPreview from "@/assets/images/app-icon-previews/ori-astronaut.png";
import oriCoinPreview from "@/assets/images/app-icon-previews/ori-coin.png";
import oriHolidayPreview from "@/assets/images/app-icon-previews/ori-holiday.png";
import oriMacawPreview from "@/assets/images/app-icon-previews/ori-macaw.png";
import oriNapPreview from "@/assets/images/app-icon-previews/ori-nap.png";
import oriPeekPreview from "@/assets/images/app-icon-previews/ori-peek.png";
import oriShadesPreview from "@/assets/images/app-icon-previews/ori-shades.png";
import oriPreview from "@/assets/images/app-icon-previews/ori.png";
import piggyPreview from "@/assets/images/app-icon-previews/piggy.png";
import planetPreview from "@/assets/images/app-icon-previews/planet.png";
import receiptPreview from "@/assets/images/app-icon-previews/receipt.png";
import sushiPreview from "@/assets/images/app-icon-previews/sushi.png";
import { ChoiceRow, SettingsSection } from "@/components/list/list-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Image } from "@/components/styled";
import { APP_ICONS, defaultRowDetail, RELEASE_PRIMARY_ICON } from "@/domain/app-icons";
import type { AppIconSection, AppIconSlug } from "@/domain/app-icons";
import { useOpenPaywall } from "@/hooks/use-pro-gate";
import { useProLocked } from "@/hooks/use-pro-locked";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { alternateIconsSupported, useAppIcon } from "@/lib/app-icon";

const PREVIEW = {
    arepa: arepaPreview,
    balloon: balloonPreview,
    coffee: coffeePreview,
    default: defaultPreview,
    emboss: embossPreview,
    hairline: hairlinePreview,
    ink: inkPreview,
    mono: monoPreview,
    ori: oriPreview,
    "ori-astronaut": oriAstronautPreview,
    "ori-coin": oriCoinPreview,
    "ori-holiday": oriHolidayPreview,
    "ori-macaw": oriMacawPreview,
    "ori-nap": oriNapPreview,
    "ori-peek": oriPeekPreview,
    "ori-shades": oriShadesPreview,
    piggy: piggyPreview,
    planet: planetPreview,
    receipt: receiptPreview,
    sushi: sushiPreview,
} satisfies Record<AppIconSlug, number>;

const SECTIONS: readonly AppIconSection[] = ["mark", "ori", "objects"];

const SECTION_TITLES = {
    mark: "settings.appIcon.sectionMark",
    objects: "settings.appIcon.sectionObjects",
    ori: "settings.appIcon.sectionOri",
} as const satisfies Record<AppIconSection, TranslationKey>;

// SAFETY: `extra` is an open record, and absence folds into null on the same line.
const PRIMARY_ICON = (Constants.expoConfig?.extra?.primaryAppIcon as string | undefined) ?? null;

/** `default.png` draws the Release primary, which is not every build's. */
const PREVIEW_MATCHES_PRIMARY = PRIMARY_ICON === RELEASE_PRIMARY_ICON;

export function AppIcon() {
    const t = useTranslation();
    const openPaywall = useOpenPaywall();
    const locked = useProLocked();
    const { active, choose } = useAppIcon();

    if (!alternateIconsSupported) {
        return (
            <SettingsScreen>
                <SettingsSection footer={t("settings.appIcon.unsupported")} title={t("settings.appIcon.section")} />
            </SettingsScreen>
        );
    }

    return (
        <SettingsScreen>
            {SECTIONS.map((section, index) => (
                <SettingsSection
                    footer={index === SECTIONS.length - 1 ? t("settings.appIcon.alertNote") : undefined}
                    key={section}
                    title={t(SECTION_TITLES[section])}
                >
                    {APP_ICONS.filter((icon) => icon.section === section).map((icon) => {
                        const standsForPrimary = icon.slug === "default";
                        return (
                            <ChoiceRow
                                detail={t(standsForPrimary ? defaultRowDetail(PRIMARY_ICON) : icon.detail)}
                                key={icon.slug}
                                label={t(icon.label)}
                                leading={
                                    standsForPrimary && !PREVIEW_MATCHES_PRIMARY ? (
                                        <View className="border-border bg-surface-secondary h-11 w-11 rounded-[10px] border" />
                                    ) : (
                                        <Image className="h-11 w-11" contentFit="contain" source={PREVIEW[icon.slug]} />
                                    )
                                }
                                onPress={() =>
                                    locked && icon.name !== null ? openPaywall("app_icon") : choose(icon.name)
                                }
                                selected={active === icon.name}
                            />
                        );
                    })}
                </SettingsSection>
            ))}
        </SettingsScreen>
    );
}
