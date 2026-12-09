const buttons = [...document.querySelectorAll<HTMLElement>("[data-pick]")];
const section = document.querySelector<HTMLElement>("[data-picked]");

for (const button of buttons) {
    button.addEventListener("click", () => {
        if (!section) {
            return;
        }
        const metric = button.dataset.pick;
        section.dataset.picked = metric;
        for (const other of buttons) {
            other.ariaPressed = String(other === button);
        }
        for (const part of section.querySelectorAll<HTMLElement>("[data-metric]")) {
            part.hidden = part.dataset.metric !== metric;
        }
    });
}
