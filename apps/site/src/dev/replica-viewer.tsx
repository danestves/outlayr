import type { ComponentType } from "react";

import { DemoCastContext } from "@/components/app-ui/canvas";
import type { CanvasProps } from "@/components/app-ui/canvas";
import { demoCast } from "@/components/app-ui/cast";

type ViewerProps = CanvasProps & { scrollY?: number };
type Screens = Record<string, ComponentType<ViewerProps>>;

const modules = import.meta.glob<{ screens: Screens }>("../components/app-ui/*.viewer.tsx", { eager: true });
const SCREENS: Screens = Object.assign({}, ...Object.values(modules).map(({ screens }) => screens));
const LOCALES = ["en", "de", "es", "pt", "fr"];
const THEMES = ["light", "dark"];

export function ReplicaViewer({
    country,
    screen,
    ...canvas
}: ViewerProps & { country: string | null; screen: string | null }) {
    const Screen = SCREENS[screen ?? ""];
    if (!Screen) {
        return (
            <nav>
                {Object.keys(SCREENS).flatMap((name) =>
                    THEMES.flatMap((theme) =>
                        LOCALES.map((locale) => (
                            <a
                                href={`?screen=${name}&theme=${theme}&locale=${locale}`}
                                key={`${name}${theme}${locale}`}
                            >
                                {name} {theme} {locale}
                            </a>
                        ))
                    )
                )}
            </nav>
        );
    }
    return (
        <DemoCastContext value={demoCast(country, canvas.locale)}>
            <Screen {...canvas} />
        </DemoCastContext>
    );
}
