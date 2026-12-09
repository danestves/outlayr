import { subscribeTheme } from "@outlayr/shared/theme";

import { phoneHtml, phoneNodes } from "./phone";
import { NEAR, SEEN, onTabKeys, reducedMotion, selectTab, watch, watchFocus } from "./watch";

const ICON_STEP_MS = 700;

/** The app icon screen tries each icon in turn and stays on the last one. */
function tryIcons(stage: HTMLElement) {
    const icons = [...stage.querySelectorAll<HTMLElement>(".ld-fy-spring__item")];
    const name = stage.querySelector(".ld-fy-spring__picked");
    const pick = (picked: HTMLElement) => {
        for (const icon of icons) {
            icon.dataset.on = icon === picked ? "on" : "off";
        }
        name?.replaceChildren(picked.textContent);
    };
    for (const [index, icon] of icons.entries()) {
        setTimeout(pick, reducedMotion() ? 0 : ICON_STEP_MS * index, icon);
    }
}

function playWhenSeen(stage: HTMLElement) {
    watch(stage, SEEN, (seen) => {
        if (seen && stage.dataset.play !== "on") {
            stage.dataset.play = "on";
            tryIcons(stage);
        }
    });
}

/** Phones list their features in a row that scrolls sideways. */
function center(button: HTMLElement) {
    const list = button.parentElement;
    if (!list || list.scrollWidth <= list.clientWidth) {
        return;
    }
    const left = button.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollBy({ behavior: "smooth", left: left - (list.clientWidth - button.offsetWidth) / 2 });
}

export function startFeatures(root: HTMLElement) {
    const tablist = root.querySelector<HTMLElement>('[role="tablist"]');
    const row = root.querySelector<HTMLElement>(".ld-feats");
    const phone = root.querySelector<HTMLElement>(".ld-feat-pop");
    const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')];
    const panels = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    const buttons = [...root.querySelectorAll<HTMLElement>("[data-feature]")];
    const [first] = buttons;
    if (!tablist || !row || !phone || !first) {
        return;
    }
    let current = first;
    let shown = first;
    let near = false;
    let started = false;
    let focused = false;
    let hovered = false;
    let request = 0;

    const track = document.createElement("span");
    track.ariaHidden = "true";
    track.className = "ld-feat-track";
    const pauseBar = (away: boolean) => track.firstElementChild?.toggleAttribute("data-away", away);
    const after = (button: HTMLElement) => buttons[(buttons.indexOf(button) + 1) % buttons.length] ?? first;

    const mark = (button: HTMLElement) => {
        current = button;
        for (const other of buttons) {
            other.ariaPressed = String(other === button);
        }
        for (const [index, panel] of panels.entries()) {
            panel.hidden = !panel.contains(button);
            const tab = tabs[index];
            if (!panel.hidden && tab) {
                selectTab(tabs, tab);
            }
        }
    };

    const showPhone = async () => {
        const button = current;
        request += 1;
        const own = request;
        const html = await phoneHtml(button.dataset.feature ?? "").catch(() => null);
        // A theme change asks for the same feature again, so the button alone can't tell which reply is newest.
        if (own !== request) {
            return;
        }
        if (html === null) {
            track.remove();
            mark(shown);
            return;
        }
        shown = button;
        phone.replaceChildren(...phoneNodes(html));
        const stage = phone.querySelector<HTMLElement>(".ld-fs-play");
        if (stage) {
            playWhenSeen(stage);
        }
        pauseBar(!near);
        void phoneHtml(after(button).dataset.feature ?? "").catch(() => null);
    };

    const pick = (button: HTMLElement) => {
        started = true;
        mark(button);
        const bar = document.createElement("span");
        bar.style.animationDuration = `${button.dataset.ms}ms`;
        bar.toggleAttribute("data-still", reducedMotion());
        bar.toggleAttribute("data-away", true);
        track.replaceChildren(bar);
        button.append(track);
        center(button);
        void showPhone();
    };
    const pickGroup = (tab: HTMLElement) => {
        const button = panels[tabs.indexOf(tab)]?.querySelector<HTMLElement>("[data-feature]");
        if (button) {
            pick(button);
        }
    };
    const hold = () => root.toggleAttribute("data-hold", focused || hovered);

    for (const button of buttons) {
        button.addEventListener("click", () => pick(button));
    }
    for (const tab of tabs) {
        tab.addEventListener("click", () => pickGroup(tab));
    }
    onTabKeys(tablist, tabs, pickGroup);
    watchFocus(root, (inside) => {
        focused = inside;
        hold();
    });
    const onPointer = ({ pointerType, type }: PointerEvent) => {
        hovered = type === "pointerenter" && pointerType === "mouse";
        hold();
    };
    row.addEventListener("pointerenter", onPointer);
    row.addEventListener("pointerleave", onPointer);
    track.addEventListener("animationend", () => pick(after(current)));
    watch(row, NEAR, (seen) => {
        near = seen;
        if (near && !started) {
            pick(first);
            return;
        }
        pauseBar(!near);
    });
    subscribeTheme(() => {
        if (started) {
            void showPhone();
        }
    });
}
