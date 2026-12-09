import type { ReactNode } from "react";

import { AppScreen } from "@/components/app-ui/canvas";
import { useIntlayer } from "@/lib/intlayer";

import { FlBack, FlTitle, ScreenStage, vars } from "./kit";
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

    return (
        <AppScreen fit label={copy.offline.description} locale={locale} theme={theme}>
            <ScreenStage>
                <div style={{ position: "absolute", top: 108, right: 20, left: 20, paddingBottom: 100 }}>
                    <div className="ld-fl-setting-section" style={{ paddingTop: 0 }}>
                        <div className="ld-fl-setting-head">
                            <span className="ld-fl-setting-title">{copy.offline.thisDevice}</span>
                        </div>
                        <div className="ld-fl-setting-rule" />
                        <SettingRow label={copy.offline.syncThisDevice}>
                            <span className="ld-fl-toggle" />
                        </SettingRow>
                        <SettingRow label={copy.offline.name}>
                            <span className="ld-fl-setting-row-value">{copy.offline.deviceName}</span>
                        </SettingRow>
                    </div>

                    <div className="ld-fl-setting-section">
                        <div className="ld-fl-setting-head">
                            <span className="ld-fl-setting-title">{copy.offline.sync}</span>
                        </div>
                        <div className="ld-fl-setting-rule" />
                        <SettingRow label={copy.offline.status}>
                            <span className="ld-fl-stack">
                                <span className="ld-fl-a-window" style={vars({ "--d": "0.6s" })}>
                                    {copy.offline.toSync}
                                </span>
                                <span className="ld-fl-a-window" style={vars({ "--d": "1.8s" })}>
                                    {copy.offline.syncing}
                                </span>
                                <span className="ld-fl-a-fade" style={vars({ "--d": "3s" })}>
                                    {copy.offline.upToDate}
                                </span>
                            </span>
                        </SettingRow>
                        <SettingRow label={copy.offline.lastSync}>
                            <span className="ld-fl-stack" style={{ minWidth: 90 }}>
                                <span
                                    className="ld-fl-a-window"
                                    style={vars({ "--d": "0.6s", animationDuration: "2.9s" })}
                                >
                                    {copy.offline.minutesAgo}
                                </span>
                                <span className="ld-fl-a-fade" style={vars({ "--d": "3.5s" })}>
                                    {copy.common.now}
                                </span>
                            </span>
                        </SettingRow>
                        <SettingRow label={copy.offline.account}>
                            <span className="ld-fl-setting-row-value">iCloud</span>
                        </SettingRow>
                    </div>

                    <div className="ld-fl-setting-section">
                        <div className="ld-fl-setting-head">
                            <span className="ld-fl-setting-title">{copy.offline.devices}</span>
                        </div>
                        <div className="ld-fl-setting-rule" />
                        <SettingRow label={copy.offline.deviceName}>
                            <span className="ld-fl-setting-row-value">{copy.offline.thisValue}</span>
                        </SettingRow>
                        <SettingRow label="MacBook Pro">
                            <span className="ld-fl-setting-row-value">{copy.offline.twoMinAgo}</span>
                        </SettingRow>
                        <SettingRow label="iPad">
                            <span className="ld-fl-setting-row-value">{copy.offline.oneHourAgo}</span>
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
                        {copy.offline.footnote}
                    </span>
                </div>

                <FlBack />
                <FlTitle>{copy.offline.title}</FlTitle>
            </ScreenStage>
        </AppScreen>
    );
}
