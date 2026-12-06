import "@/components/app-ui/capture.css";
import type { CaptureWay } from "@/components/app-ui/capture-timing";

import { Replica } from "../replica";
import { PhoneFit } from "./phone-fit";

export function playWay(root: HTMLElement, way: string) {
    for (const marked of root.querySelectorAll<HTMLElement>("[data-take]")) {
        delete marked.dataset.take;
    }
    for (const target of root.querySelectorAll<HTMLElement>(`[data-way="${way}"]`)) {
        target.dataset.take = "play";
        for (const animation of target.getAnimations({ subtree: true })) {
            animation.currentTime = 0;
        }
    }
}

function Film({ way }: { way: CaptureWay }) {
    if (way === "say") {
        return <Replica>{({ SayFilm }, locale) => <SayFilm locale={locale} theme="light" />}</Replica>;
    }
    if (way === "snap") {
        return <Replica>{({ SnapFilm }, locale) => <SnapFilm locale={locale} theme="light" />}</Replica>;
    }
    return <Replica>{({ TypeFilm }, locale) => <TypeFilm locale={locale} theme="light" />}</Replica>;
}

export function WayFilm({ way }: { way: CaptureWay }) {
    return (
        <PhoneFit>
            <div className="contents" data-way={way}>
                <Film way={way} />
            </div>
        </PhoneFit>
    );
}
