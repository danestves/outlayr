import { SEEN, reducedMotion, watch } from "./watch";

/** Shows a list's children one at a time while it is on screen, each for its `data-ms` or the list's `data-cycle`. */
export function startCycle(list: HTMLElement) {
    const steps = [...list.querySelectorAll<HTMLElement>(":scope > *")];
    let at = Math.max(
        steps.findIndex((step) => !step.hidden),
        0
    );
    let timer = 0;
    const wait = () => {
        timer = window.setTimeout(
            () => {
                at = (at + 1) % steps.length;
                for (const [index, step] of steps.entries()) {
                    step.hidden = index !== at;
                }
                wait();
            },
            Number(steps[at]?.dataset.ms ?? list.dataset.cycle)
        );
    };
    watch(list, SEEN, (seen) => {
        clearTimeout(timer);
        if (seen && !reducedMotion()) {
            wait();
        }
    });
}
