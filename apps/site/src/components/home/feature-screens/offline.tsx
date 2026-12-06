import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";

import { FlBack, FlTitle, ScreenStage, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";

function SettingRow({ children, label }: { children: ReactNode; label: string }) {
    return (
        <div className="ld-fl-setting-row">
            <span className="ld-fl-setting-row-label">{label}</span>
            {children}
        </div>
    );
}

export function OfflineScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { play, ref } = useScreenPlay();

    return (
        <AppScreen fit label={copy.offline.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div style={{ position: "absolute", top: 108, right: 20, left: 20, paddingBottom: 100 }}>
                    <div className="ld-fl-setting-section" style={{ paddingTop: 0 }}>
                        <div className="ld-fl-setting-head">
                            <span className="ld-fl-setting-title">{copy.offline.thisDevice.value}</span>
                        </div>
                        <div className="ld-fl-setting-rule" />
                        <SettingRow label={copy.offline.syncThisDevice.value}>
                            <span className="ld-fl-toggle" />
                        </SettingRow>
                        <SettingRow label={copy.offline.name.value}>
                            <span className="ld-fl-setting-row-value">{copy.offline.deviceName.value}</span>
                        </SettingRow>
                    </div>

                    <div className="ld-fl-setting-section">
                        <div className="ld-fl-setting-head">
                            <span className="ld-fl-setting-title">{copy.offline.sync.value}</span>
                        </div>
                        <div className="ld-fl-setting-rule" />
                        <SettingRow label={copy.offline.status.value}>
                            <span className="ld-fl-stack">
                                <span className="ld-fl-a-window" style={vars({ "--d": "0.6s" })}>
                                    {copy.offline.toSync.value}
                                </span>
                                <span className="ld-fl-a-window" style={vars({ "--d": "1.8s" })}>
                                    {copy.offline.syncing.value}
                                </span>
                                <span className="ld-fl-a-fade" style={vars({ "--d": "3s" })}>
                                    {copy.offline.upToDate.value}
                                </span>
                            </span>
                        </SettingRow>
                        <SettingRow label={copy.offline.lastSync.value}>
                            <span className="ld-fl-stack" style={{ minWidth: 90 }}>
                                <span
                                    className="ld-fl-a-window"
                                    style={vars({ "--d": "0.6s", animationDuration: "2.9s" })}
                                >
                                    {copy.offline.minutesAgo.value}
                                </span>
                                <span className="ld-fl-a-fade" style={vars({ "--d": "3.5s" })}>
                                    {copy.common.now.value}
                                </span>
                            </span>
                        </SettingRow>
                        <SettingRow label={copy.offline.account.value}>
                            <span className="ld-fl-setting-row-value">iCloud</span>
                        </SettingRow>
                    </div>

                    <div className="ld-fl-setting-section">
                        <div className="ld-fl-setting-head">
                            <span className="ld-fl-setting-title">{copy.offline.devices.value}</span>
                        </div>
                        <div className="ld-fl-setting-rule" />
                        <SettingRow label={copy.offline.deviceName.value}>
                            <span className="ld-fl-setting-row-value">{copy.offline.thisValue.value}</span>
                        </SettingRow>
                        <SettingRow label="MacBook Pro">
                            <span className="ld-fl-setting-row-value">{copy.offline.twoMinAgo.value}</span>
                        </SettingRow>
                        <SettingRow label="iPad">
                            <span className="ld-fl-setting-row-value">{copy.offline.oneHourAgo.value}</span>
                        </SettingRow>
                    </div>

                    <span
                        style={{
                            display: "block",
                            marginTop: 12,
                            color: "var(--muted)",
                            fontSize: 11,
                            lineHeight: "16px",
                        }}
                    >
                        {copy.offline.footnote.value}
                    </span>
                </div>

                <FlBack />
                <FlTitle>{copy.offline.title.value}</FlTitle>
            </ScreenStage>
        </AppScreen>
    );
}
