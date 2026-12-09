import CodeIcon from "@hugeicons/core-free-icons/CodeIcon";
import FingerprintPatternIcon from "@hugeicons/core-free-icons/FingerprintPatternIcon";
import Share03Icon from "@hugeicons/core-free-icons/Share03Icon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import { HugeiconsIcon } from "@hugeicons/react";

import { AppScreen } from "@/components/app-ui/canvas";
import { LinkRow } from "@/components/app-ui/parts";
import { useIntlayer } from "@/lib/intlayer";

import { Header, ScreenStage, SettingRow, Toggle } from "./kit";
import type { ScreenProps } from "./kit";

export function PrivacyScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");

    return (
        <AppScreen fit label={copy.privacy.description} locale={locale} theme={theme}>
            <ScreenStage>
                <Header back title={copy.privacy.title} />
                <div className="ld-fy-body" style={{ top: 118 }}>
                    <SettingRow
                        icon={<HugeiconsIcon icon={FingerprintPatternIcon} size={19} strokeWidth={1.9} />}
                        title={copy.privacy.biometric}
                    >
                        <Toggle on />
                    </SettingRow>

                    <div className="ld-fy-setting-row ld-fy-rise" style={{ animationDelay: "0.2s" }}>
                        <span className="ld-fy-setting-row__tile">
                            <HugeiconsIcon icon={Share03Icon} size={19} strokeWidth={1.9} />
                        </span>
                        <span className="ld-fy-setting-row__title">
                            {copy.privacy.shareAnalytics}
                            <span className="ld-fy-setting-row__note">{copy.privacy.analyticsNote}</span>
                        </span>
                        <div className="ld-fy-toggle ld-fy-toggle--switching" data-on="off">
                            <span className="ld-fy-toggle__knob" />
                        </div>
                    </div>

                    <SettingRow
                        icon={<HugeiconsIcon icon={SparklesIcon} size={19} strokeWidth={1.9} />}
                        title={copy.privacy.aiData}
                    >
                        <Toggle on={false} />
                    </SettingRow>

                    <div className="ld-fy-privacy-note ld-fy-rise" style={{ animationDelay: "0.75s" }}>
                        {copy.privacy.noAds}
                    </div>
                    <p className="ld-fy-copy ld-fy-rise" style={{ animationDelay: "0.85s" }}>
                        {copy.privacy.body}
                    </p>

                    <div className="ld-fy-section-row ld-fy-rise" style={{ animationDelay: "0.95s", marginTop: 26 }}>
                        <span className="ld-fy-section-row__title">{copy.privacy.moreInfo}</span>
                    </div>
                    <div className="ld-fy-row-lines">
                        <LinkRow icon={CodeIcon} title={copy.privacy.openSource} value="GPL-3.0" />
                        <LinkRow icon={FingerprintPatternIcon} title={copy.privacy.policy} />
                        <LinkRow icon={SparklesIcon} title={copy.privacy.howAi} />
                    </div>
                </div>
            </ScreenStage>
        </AppScreen>
    );
}
