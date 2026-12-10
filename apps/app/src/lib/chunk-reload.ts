// A tab left open across a deploy asks for chunks the deploy removed, and a browser caches a failed
// dynamic import for the life of the document, so only a reload into the new build recovers.
const RELOADED_KEY = "outlayr:chunk-reload";

interface Preloader {
    preloadRoute: (options: never) => Promise<readonly object[] | undefined>;
    readonly state: { isLoading: boolean };
}

interface Page {
    build: () => string | undefined;
    events: EventTarget;
    online: () => boolean;
    reload: () => void;
    // Narrower than Storage so a test can stand in a Map, whose misses are undefined rather than null.
    storage: () => {
        getItem: (key: string) => string | null | undefined;
        setItem: (key: string, value: string) => void;
    };
}

// The entry's URL is content-hashed over every chunk name below it, so it changes with any deploy that drops one.
const browserPage = (): Page => ({
    build: () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src,
    events: window,
    online: () => navigator.onLine,
    reload: () => window.location.reload(),
    storage: () => window.sessionStorage,
});

function reloadOncePerBuild(page: Page) {
    const build = page.build();
    // Offline, the failure says nothing about the build, and a reload would trade the page for an error screen.
    if (build === undefined || !page.online()) {
        return;
    }
    try {
        const storage = page.storage();
        if (storage.getItem(RELOADED_KEY) === build) {
            return;
        }
        storage.setItem(RELOADED_KEY, build);
    } catch {
        // Without storage nothing would stop a reload loop.
        return;
    }
    page.reload();
}

export function guardChunkLoads(router: Preloader, page: Page = browserPage()) {
    let preloading = 0;
    const { preloadRoute } = router;
    router.preloadRoute = async (options) => {
        preloading += 1;
        try {
            return await preloadRoute(options);
        } finally {
            preloading -= 1;
        }
    };
    page.events.addEventListener("vite:preloadError", () => {
        // A failed intent preload only logs; the navigation that follows asks for the chunk again and decides.
        if (preloading > 0 && !router.state.isLoading) {
            return;
        }
        reloadOncePerBuild(page);
    });
}
