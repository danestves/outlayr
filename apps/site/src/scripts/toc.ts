const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-toc] a")].map((link) => ({
    // `hash` is percent-encoded, and heading ids carry accents.
    id: decodeURIComponent(link.hash.slice(1)),
    link,
}));
const clauses = [...new Set(links.map(({ id }) => id))];
const passed = new Set<string>();

const observer = new IntersectionObserver(
    (entries) => {
        for (const { isIntersecting, target } of entries) {
            if (isIntersecting) {
                passed.add(target.id);
            } else {
                passed.delete(target.id);
            }
        }
        const current = clauses.findLast((id) => passed.has(id));
        for (const { id, link } of links) {
            if (id !== current) {
                link.removeAttribute("aria-current");
                continue;
            }
            link.setAttribute("aria-current", "location");
            const nav = link.closest("nav");
            nav?.scrollTo({ top: link.offsetTop - (nav.clientHeight - link.offsetHeight) / 2 });
        }
    },
    // Tall enough above that every clause already scrolled past still counts.
    { rootMargin: "100000px 0px -70% 0px" }
);

for (const id of clauses) {
    const clause = document.querySelector(`#${CSS.escape(id)}`);
    if (clause) {
        observer.observe(clause);
    }
}
