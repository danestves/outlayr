import { SEEN, watch } from "./watch";

const FILM_HOLD_MS = 3000;
const FILM_SEEN = { threshold: 0.3 };

export function startHero(hero: HTMLElement) {
    watch(hero, SEEN, (seen) => hero.toggleAttribute("data-away", !seen));
    const slot = hero.querySelector<HTMLElement>('[data-pos="c"]');
    const film = slot?.querySelector<HTMLElement>("[data-film-slot]");
    if (!slot || !film) {
        return;
    }
    watch(slot, FILM_SEEN, (seen) => {
        slot.toggleAttribute("data-away", !seen);
        if (seen) {
            film.dataset.take = "play";
        }
    });
    slot.addEventListener("animationend", ({ animationName }) => {
        if (animationName === "capture-clock") {
            setTimeout(() => {
                for (const animation of film.getAnimations({ subtree: true })) {
                    animation.currentTime = 0;
                    animation.play();
                }
            }, FILM_HOLD_MS);
        }
    });
}
