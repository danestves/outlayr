const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-toc] a")];
const clauses = [...new Set(links.map((link) => link.hash.slice(1)))];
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
        for (const link of links) {
            if (link.hash !== `#${current}`) {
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
