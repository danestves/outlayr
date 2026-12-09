import { startCycle } from "./home/cycle";
import { startFeatures } from "./home/features";
import { startHero } from "./home/hero";
import { startPlans } from "./home/plans";
import { startWays } from "./home/ways";

const STARTERS = [
    [".ld-hero", startHero],
    [".ld-ways-b", startWays],
    ["[data-cycle]", startCycle],
    ["[data-features]", startFeatures],
    [".ld-receipt", startPlans],
] as const;

for (const [selector, start] of STARTERS) {
    for (const root of document.querySelectorAll<HTMLElement>(selector)) {
        start(root);
    }
}

const close = document.querySelector<HTMLElement>(".ld-close");
const sentence = close?.querySelector("input");
if (close && sentence) {
    sentence.addEventListener(
        "focus",
        async () => {
            const { startClose } = await import("./home/close");
            startClose(close, sentence);
        },
        { once: true }
    );
}
