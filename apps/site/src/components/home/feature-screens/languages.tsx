import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Globe02Icon from "@hugeicons/core-free-icons/Globe02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { Locale } from "@outlayr/shared/i18n";
import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";

import { Header, Mono, ScreenStage, useScreenMoney, useScreenPlay } from "./kit";
import type { ScreenProps } from "./kit";

const LANGUAGES = [
    { code: "en", name: "English", sentence: "Spent {amount} on coffee today" },
    { code: "de", name: "Deutsch", sentence: "Heute {amount} für Kaffee ausgegeben" },
    { code: "pt", name: "Português", sentence: "Gastei {amount} em café hoje" },
    { code: "fr", name: "Français", sentence: "J'ai dépensé {amount} en café aujourd'hui" },
    { code: "es", name: "Español", sentence: "Gasté {amount} en café hoy" },
] as const satisfies readonly { code: Locale; name: string; sentence: string }[];

export function LanguagesScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { currency, local } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const amount = local(4.5);
    const [base = locale] = locale.split("-");

    return (
        <AppScreen fit label={copy.languages.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <Header back title={copy.languages.title.value} />
                <div className="ld-fy-body" style={{ top: 118 }}>
                    <div className="ld-fy-lang-head ld-fy-rise" style={{ animationDelay: "0.1s" }}>
                        <span className="ld-fy-lang-head__icon">
                            <HugeiconsIcon icon={Globe02Icon} size={20} strokeWidth={1.9} />
                        </span>
                        <span className="ld-fy-lang-head__text">
                            {copy.languages.head.value}
                            <span className="ld-fy-lang-head__note">{copy.languages.note.value}</span>
                        </span>
                    </div>

                    <div className="ld-fy-lang-list">
                        {LANGUAGES.map((language, index) => (
                            <div
                                className="ld-fy-lang-row ld-fy-rise"
                                data-on={language.code === base ? "on" : "off"}
                                key={language.code}
                                style={{ animationDelay: `${0.4 + index * 0.34}s` }}
                            >
                                <div className="ld-fy-lang-row__top">
                                    <Mono>{language.name}</Mono>
                                    {language.code === base ? (
                                        <HugeiconsIcon
                                            className="ld-fy-lang-row__check"
                                            icon={CheckmarkCircle02Icon}
                                            size={17}
                                            strokeWidth={2.2}
                                        />
                                    ) : null}
                                </div>
                                <span className="ld-fy-lang-row__sentence">
                                    {language.sentence.replace("{amount}", () =>
                                        new Intl.NumberFormat(language.code, { currency, style: "currency" }).format(
                                            amount
                                        )
                                    )}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="ld-fy-hint ld-fy-rise" style={{ animationDelay: "2.2s" }}>
                        {copy.languages.hint.value}
                    </div>
                </div>
            </ScreenStage>
        </AppScreen>
    );
}
