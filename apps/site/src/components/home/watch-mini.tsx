import type { WatchScreenKind } from "@/components/app-ui/watch";

import { DeviceFrame } from "./device-frame";
import { Replica } from "./replica";

import "./watch-mini.css";

export function WatchMini({
    big = false,
    now,
    screen = "today",
}: {
    big?: boolean;
    now?: Date;
    screen?: WatchScreenKind;
}) {
    return (
        <DeviceFrame
            className={big ? "ld-watch-mini ld-watch-mini-big" : "ld-watch-mini"}
            device="watch"
            finish="black"
        >
            <div className="ld-watch-mini-face" key={screen}>
                <Replica>
                    {({ WatchScreen }, locale) => (
                        <WatchScreen fit locale={locale} now={now} screen={screen} theme="dark" />
                    )}
                </Replica>
            </div>
        </DeviceFrame>
    );
}
