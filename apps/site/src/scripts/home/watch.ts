export const SEEN = { threshold: 0.25 };
// Half a viewport of slack on each side, so motion starts before the section is fully in view.
export const NEAR = { rootMargin: "50% 0px" };

const still = matchMedia("(prefers-reduced-motion: reduce)");

export const reducedMotion = () => still.matches;

/** Reports whether `target` is on screen, and off screen while the tab is hidden. */
export function watch(target: Element, options: IntersectionObserverInit, onChange: (seen: boolean) => void) {
    let seen = false;
    const sync = () => onChange(seen && !document.hidden);
    const observer = new IntersectionObserver((entries) => {
        seen = entries.at(-1)?.isIntersecting ?? false;
        sync();
    }, options);
    observer.observe(target);
    document.addEventListener("visibilitychange", sync);
}

/** Reports whether keyboard or pointer focus is inside `root`. */
export function watchFocus(root: HTMLElement, onChange: (inside: boolean) => void) {
    root.addEventListener("focusin", () => onChange(true));
    root.addEventListener("focusout", ({ relatedTarget }) =>
        onChange(relatedTarget instanceof Node && root.contains(relatedTarget))
    );
}

/** Arrow keys, Home and End move between a tablist's tabs. */
export function onTabKeys(tablist: HTMLElement, tabs: readonly HTMLElement[], select: (tab: HTMLElement) => void) {
    tablist.addEventListener("keydown", (event) => {
        const selected = tabs.find((tab) => tab.ariaSelected === "true");
        const at = tabs.findIndex((tab) =>
            tablist.contains(document.activeElement) ? tab === document.activeElement : tab === selected
        );
        const steps: Partial<Record<string, number>> = {
            ArrowDown: at + 1,
            ArrowLeft: at - 1,
            ArrowRight: at + 1,
            ArrowUp: at - 1,
            End: -1,
            Home: 0,
        };
        const next = steps[event.key];
        const tab = next === undefined ? undefined : tabs.at(next % tabs.length);
        if (tab) {
            event.preventDefault();
            select(tab);
            tab.focus();
        }
    });
}

export function selectTab(tabs: readonly HTMLElement[], selected: HTMLElement) {
    for (const tab of tabs) {
        tab.ariaSelected = String(tab === selected);
        tab.tabIndex = tab === selected ? 0 : -1;
    }
}
