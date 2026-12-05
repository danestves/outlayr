import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";

import defaultPreview from "../../../../../native/assets/app-icon-previews/default.svg?url";
import embossPreview from "../../../../../native/assets/app-icon-previews/emboss.svg?url";
import hairlinePreview from "../../../../../native/assets/app-icon-previews/hairline.svg?url";
import inkPreview from "../../../../../native/assets/app-icon-previews/ink.svg?url";
import monoPreview from "../../../../../native/assets/app-icon-previews/mono.svg?url";
import { Mono, ScreenStage, useScreenPlay, useSteps } from "./kit";
import type { ScreenProps } from "./kit";

export function AppearanceScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { play, ref } = useScreenPlay();
    const selected = useSteps(play, 4, 700);
    const icons = [
        { label: copy.appearance.default.value, src: defaultPreview },
        { label: copy.appearance.ink.value, src: inkPreview },
        { label: copy.appearance.outline.value, src: hairlinePreview },
        { label: copy.appearance.mono.value, src: monoPreview },
        { label: copy.appearance.emboss.value, src: embossPreview },
    ];
    const current = icons[selected] ?? icons[4];

    return (
        <AppScreen fit label={copy.appearance.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div className="ld-fy-spring" data-theme={theme}>
                    <div className="ld-fy-spring__banner">
                        <span className="ld-fy-spring__eyebrow">{copy.appearance.eyebrow.value}</span>
                        <span className="ld-fy-spring__picked">{current?.label}</span>
                    </div>

                    <div className="ld-fy-spring__grid">
                        {icons.map((icon, index) => (
                            <div
                                className="ld-fy-spring__item"
                                data-on={index === selected ? "on" : "off"}
                                key={icon.label}
                            >
                                <span className="ld-fy-spring__icon">
                                    <img alt="" height={76} src={icon.src} width={76} />
                                    {index === selected ? (
                                        <span className="ld-fy-spring__badge">
                                            <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} strokeWidth={2.4} />
                                        </span>
                                    ) : null}
                                </span>
                                <span className="ld-fy-spring__label">{icon.label}</span>
                            </div>
                        ))}
                    </div>

                    <div className="ld-fy-spring__foot">
                        <Mono>{copy.appearance.foot.value}</Mono>
                    </div>
                </div>
            </ScreenStage>
        </AppScreen>
    );
}
