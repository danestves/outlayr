import { ACCENT_PALETTE } from "@outlayr/money/accent";
import { chooseConsent, readConsent, subscribeConsent } from "@outlayr/shared/analytics";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { chooseTheme, readTheme, subscribeTheme, THEMES } from "@outlayr/shared/theme";
import { useContext, useId, useState, useSyncExternalStore } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { SiteLink } from "@/components/site-link";
import { Pick } from "@/components/ui/pick";
import { chooseAiConsent, useAnyAiConsent } from "@/lib/ai-consent";
import { DASHBOARD_LOCALES, chooseDashboardLocale } from "@/lib/dashboard-locale";
import { LedgerSettingsContext, metaFlag, useDisplayFormat, useMeta } from "@/lib/ledger-settings";

import { SuggestDialog } from "./about/suggest";
import { Choice, Row, SectionHead, SettingsCard, Swatches, ToggleRow, Tray, useSaveSettings } from "./parts";

const SAMPLE_AMOUNT = 1284;

export function Preferences() {
    const copy = useIntlayer("dashboard-settings");
    return (
        <Tray>
            <SectionHead title={copy.sections.preferences} />
            <MoneyCard />
            <AppearanceCard />
            <UpcomingCard />
            <PrivacyCard />
            <HelpCard />
        </Tray>
    );
}

function MoneyCard() {
    const { money: copy } = useIntlayer("dashboard-settings");
    const { currency, incomeTracking, showCents } = useContext(LedgerSettingsContext);
    const { money } = useDisplayFormat();
    const save = useSaveSettings();
    return (
        <SettingsCard
            action={
                <span className="text-app-muted text-app-label font-app-mono tabular-nums">
                    {money(SAMPLE_AMOUNT, currency)}
                </span>
            }
            title={copy.title}
        >
            <ToggleRow
                checked={showCents}
                label={copy.showCents.value}
                onChange={(next) => save({ showCents: String(next) })}
            />
            <ToggleRow
                checked={incomeTracking}
                label={copy.incomeTracking.value}
                onChange={(next) => save({ incomeTracking: String(next) })}
            />
        </SettingsCard>
    );
}

function AppearanceCard() {
    const { appearance: copy } = useIntlayer("dashboard-settings");
    const { accent, animatedCharts } = useContext(LedgerSettingsContext);
    const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as const);
    const save = useSaveSettings();
    return (
        <SettingsCard title={copy.title}>
            <Row hint={copy.themeHint} label={copy.theme}>
                <Choice
                    label={copy.theme.value}
                    onChange={chooseTheme}
                    options={THEMES.map((value) => ({ label: copy[value].value, value }))}
                    value={theme}
                />
            </Row>
            <Row hint={copy.accents[accent.key]} label={copy.accent}>
                <Swatches
                    className="flex w-fit shrink-0 gap-2"
                    label={copy.accent.value}
                    onChange={(next) => {
                        const picked = ACCENT_PALETTE.find((option) => option.key === next);
                        if (picked) {
                            save({ accentColor: String(picked.value) });
                        }
                    }}
                    options={ACCENT_PALETTE.map((option) => ({
                        color: `light-dark(${option.light}, ${option.dark})`,
                        label: copy.accents[option.key].value,
                        value: option.key,
                    }))}
                    value={accent.key}
                />
            </Row>
            <LanguageRow />
            <ToggleRow
                checked={animatedCharts}
                label={copy.animatedCharts.value}
                onChange={(next) => save({ animatedCharts: String(next) })}
            />
        </SettingsCard>
    );
}

function UpcomingCard() {
    const { upcoming: copy } = useIntlayer("dashboard-settings");
    const meta = useMeta();
    const show = metaFlag(meta, "showUpcoming", true);
    const save = useSaveSettings();
    return (
        <SettingsCard title={copy.title}>
            <ToggleRow
                checked={show}
                hint={copy.showHint}
                label={copy.show.value}
                onChange={(next) =>
                    save(next ? { showUpcoming: "true" } : { showUpcoming: "false", showUpcomingSoon: "false" })
                }
            />
            {show ? (
                <ToggleRow
                    checked={metaFlag(meta, "showUpcomingSoon", false)}
                    label={copy.soon.value}
                    onChange={(next) => save({ showUpcomingSoon: String(next) })}
                />
            ) : null}
        </SettingsCard>
    );
}

function LanguageRow() {
    const { language } = useIntlayer("dashboard-settings");
    const { locale } = useLocale();
    const id = useId();
    return (
        <Row label={language} labelFor={id}>
            <Pick
                className="w-42"
                id={id}
                onPick={(next) => {
                    const picked = DASHBOARD_LOCALES.find((each) => each === next);
                    if (picked) {
                        chooseDashboardLocale(picked);
                    }
                }}
                options={DASHBOARD_LOCALES.map((value) => ({
                    label: LANGUAGES[value].name,
                    lang: LANGUAGES[value].lang,
                    value,
                }))}
                value={locale}
            />
        </Row>
    );
}

function PrivacyCard() {
    const { privacy: copy } = useIntlayer("dashboard-settings");
    const meta = useMeta();
    const save = useSaveSettings();
    const consent = useSyncExternalStore(subscribeConsent, readConsent, () => null);
    const aiConsent = useAnyAiConsent();
    return (
        <SettingsCard title={copy.title}>
            <ToggleRow checked={consent === "granted"} label={copy.analytics.value} onChange={chooseConsent} />
            <ToggleRow
                checked={metaFlag(meta, "aiEnrichment", true)}
                hint={copy.smartFillHint}
                label={copy.smartFill.value}
                onChange={(next) => save({ aiEnrichment: String(next) })}
            />
            <ToggleRow
                checked={aiConsent}
                hint={copy.sendToAiHint}
                label={copy.sendToAi.value}
                onChange={chooseAiConsent}
            />
        </SettingsCard>
    );
}

const HELP_ROW =
    "border-app-rule hover:bg-app-hover min-h-app-row text-app-body flex w-full items-center gap-3 border-t px-4 text-left font-medium first:border-t-0";

function HelpCard() {
    const { help: copy } = useIntlayer("dashboard-settings");
    const about = useIntlayer("dashboard-about");
    const [suggesting, setSuggesting] = useState(false);
    return (
        <SettingsCard title={copy.title}>
            <SiteLink className={HELP_ROW} rel="noreferrer" target="_blank" to="/support">
                {copy.contact}
            </SiteLink>
            <button className={HELP_ROW} onClick={() => setSuggesting(true)} type="button">
                {about.suggest}
            </button>
            <SuggestDialog onClose={() => setSuggesting(false)} open={suggesting} />
        </SettingsCard>
    );
}
