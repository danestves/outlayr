import { phoneHtml, phoneNodes } from "./phone";
import { NEAR, SEEN, onTabKeys, selectTab, watch, watchFocus } from "./watch";

export function startWays(root: HTMLElement) {
    const list = root.querySelector<HTMLElement>('[role="tablist"]');
    const panel = root.querySelector<HTMLElement>('[role="tabpanel"]');
    const film = panel?.querySelector<HTMLElement>("[data-take]");
    const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')];
    const [first] = tabs;
    if (!list || !panel || !film || !first) {
        return;
    }
    let current = first;
    let shown = first;
    let playing = false;

    const mark = (tab: HTMLElement) => {
        current = tab;
        selectTab(tabs, tab);
        panel.setAttribute("aria-labelledby", tab.id);
    };
    const play = async (tab: HTMLElement) => {
        playing = true;
        mark(tab);
        // The site's theme never reaches this film: it is always the light app.
        const html = await phoneHtml(tab.dataset.way ?? "", "light");
        if (current !== tab) {
            return;
        }
        shown = tab;
        film.replaceChildren(...phoneNodes(html, ".ld-device__screen"));
        list.querySelector("i")?.remove();
        const bar = document.createElement("i");
        bar.style.setProperty("--film", `${tab.dataset.film}s`);
        tab.append(bar);
    };
    const select = (tab: HTMLElement) => {
        play(tab).catch(() => {
            if (current === tab) {
                playing = false;
                mark(shown);
            }
        });
    };

    for (const tab of tabs) {
        tab.addEventListener("click", () => select(tab));
    }
    onTabKeys(list, tabs, select);
    watchFocus(root, (held) => root.toggleAttribute("data-hold", held));
    watch(root, NEAR, (near) => {
        list.toggleAttribute("data-away", !near);
        panel.toggleAttribute("data-away", !near);
    });
    watch(panel, SEEN, (seen) => {
        if (seen && !playing) {
            select(current);
        }
    });
    panel.addEventListener("animationend", ({ animationName }) => {
        if (animationName === "capture-clock") {
            select(tabs[(tabs.indexOf(current) + 1) % tabs.length] ?? first);
        }
    });
}
