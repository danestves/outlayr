import type { ReactNode } from "react";

import { WatchScreen } from "@/components/app-ui/watch";
import type { WatchScreenKind } from "@/components/app-ui/watch";
import { useLocale } from "@/lib/intlayer";

import { DeviceFrame } from "./device-frame";

import "./watch-mini.css";

export function WatchFace({
    hidden,
    now,
    screen = "today",
}: {
    hidden?: boolean;
    now?: Date;
    screen?: WatchScreenKind;
}) {
    const { locale } = useLocale();
    return (
        <div className="ld-watch-mini-face" hidden={hidden}>
            <WatchScreen fit locale={locale} now={now} screen={screen} theme="dark" />
        </div>
    );
}

export function WatchMini({ children, className = "" }: { children: ReactNode; className?: string }) {
    return (
        <DeviceFrame className={`ld-watch-mini ${className}`} device="watch" theme="dark">
            {children}
        </DeviceFrame>
    );
}
