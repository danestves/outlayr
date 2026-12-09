const links = new Map(
    [...document.querySelectorAll<HTMLAnchorElement>("[data-contents] a")].map((link) => [
        // `hash` is percent-encoded, and heading ids carry accents.
        decodeURIComponent(link.hash.slice(1)),
        link,
    ])
);
const ids = [...links.keys()];
let current: string | undefined;

function mark(id: string | undefined) {
    current = id;
    for (const [target, link] of links) {
        if (target === id) {
            link.setAttribute("aria-current", "location");
        } else {
            link.removeAttribute("aria-current");
        }
    }
}

const observer = new IntersectionObserver(
    (entries) => {
        for (const { boundingClientRect, isIntersecting, target } of entries) {
            if (isIntersecting) {
                mark(target.id);
            } else if (boundingClientRect.top > 0 && current === target.id) {
                mark(ids[ids.indexOf(target.id) - 1]);
            }
        }
    },
    { rootMargin: "-30% 0px -60% 0px" }
);

for (const id of ids) {
    const section = document.querySelector(`#${CSS.escape(id)}`);
    if (section) {
        observer.observe(section);
    }
}
