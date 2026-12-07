const REVEAL_FALLBACK_MS = 3000;

function within(root: ParentNode, selector: string) {
    const found = [...root.querySelectorAll(selector)];
    return root instanceof Element && root.matches(selector) ? [root, ...found] : found;
}

let scanner: (() => void) | null = null;

export function startMotion() {
    if (performance.now() < REVEAL_FALLBACK_MS) {
        document.documentElement.dataset.motion = "";
    }
    const reveals = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-in");
                reveals.unobserve(entry.target);
            }
        }
    });
    const words = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                entry.target.classList.toggle("is-on", entry.isIntersecting || entry.boundingClientRect.top < 0);
            }
        },
        { rootMargin: "0px 0px -40% 0px" }
    );
    const scan = (root: ParentNode) => {
        for (const element of within(root, "[data-reveal]:not(.is-in)")) {
            reveals.observe(element);
        }
        for (const element of within(root, "[data-word]")) {
            words.observe(element);
        }
    };
    const mutations = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (node instanceof Element) {
                    scan(node);
                }
            }
        }
    });
    scanner = () => {
        scan(document);
        mutations.observe(document.body, { childList: true, subtree: true });
    };
    return () => {
        scanner = null;
        reveals.disconnect();
        words.disconnect();
        mutations.disconnect();
    };
}

export function scanMotion() {
    const frame = requestAnimationFrame(() => scanner?.());
    return () => cancelAnimationFrame(frame);
}
