import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import { HugeiconsIcon } from "@hugeicons/react";

import { AppScreen } from "@/components/app-ui/canvas";
import { useCopy } from "@/lib/copy";

import defaultPreview from "../../../../../native/assets/app-icon-previews/default.svg?url";
import embossPreview from "../../../../../native/assets/app-icon-previews/emboss.svg?url";
import hairlinePreview from "../../../../../native/assets/app-icon-previews/hairline.svg?url";
import inkPreview from "../../../../../native/assets/app-icon-previews/ink.svg?url";
import monoPreview from "../../../../../native/assets/app-icon-previews/mono.svg?url";
import { Mono, ScreenStage } from "./kit";
import type { ScreenProps } from "./kit";

export function AppearanceScreen({ locale, theme }: ScreenProps) {
    const copy = useCopy("landing-feature-screens");
    const icons = [
        { label: copy.appearance.default, src: defaultPreview },
        { label: copy.appearance.ink, src: inkPreview },
        { label: copy.appearance.outline, src: hairlinePreview },
        { label: copy.appearance.mono, src: monoPreview },
        { label: copy.appearance.emboss, src: embossPreview },
    ];

    return (
        <AppScreen fit label={copy.appearance.description} locale={locale} theme={theme}>
            <ScreenStage>
                <div className="ld-fy-spring" data-theme={theme}>
                    <div className="ld-fy-spring__banner">
                        <span className="ld-fy-spring__eyebrow">{copy.appearance.eyebrow}</span>
                        <span className="ld-fy-spring__picked">{icons[0]?.label}</span>
                    </div>

                    <div className="ld-fy-spring__grid">
                        {icons.map((icon, index) => (
                            <div className="ld-fy-spring__item" data-on={index === 0 ? "on" : "off"} key={icon.label}>
                                <span className="ld-fy-spring__icon">
                                    <img alt="" height={76} loading="lazy" src={icon.src} width={76} />
                                    <span className="ld-fy-spring__badge">
                                        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} strokeWidth={2.4} />
                                    </span>
                                </span>
                                <span className="ld-fy-spring__label">{icon.label}</span>
                            </div>
                        ))}
                    </div>

                    <div className="ld-fy-spring__foot">
                        <Mono>{copy.appearance.foot}</Mono>
                    </div>
                </div>
            </ScreenStage>
        </AppScreen>
    );
}
