import { useMirror, useTimers } from "@outlayr/shared/lifecycle";
import { useCallback, useState } from "react";

import { useReducedMotion } from "@/lib/reduced-motion";

const SEEN_THRESHOLD = 0.25;

export function useSeen<T extends Element>() {
    const [seen, setSeen] = useState(false);
    const ref = useCallback((node: T | null) => {
        if (!node) {
            return;
        }
        const observer = new IntersectionObserver(([entry]) => setSeen(entry?.isIntersecting ?? false), {
            threshold: SEEN_THRESHOLD,
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    return { ref, seen };
}

// Half a viewport of slack on each side, so motion starts before the section is fully in view.
export function useNear<T extends Element>() {
    const [near, setNear] = useState(false);
    const ref = useCallback((node: T | null) => {
        if (!node) {
            return;
        }
        let inView = false;
        const sync = () => setNear(inView && !document.hidden);
        const observer = new IntersectionObserver(
            ([entry]) => {
                inView = entry?.isIntersecting ?? false;
                sync();
            },
            { rootMargin: "50% 0px", threshold: 0 }
        );
        observer.observe(node);
        document.addEventListener("visibilitychange", sync);
        return () => {
            observer.disconnect();
            document.removeEventListener("visibilitychange", sync);
        };
    }, []);
    return { ref, near };
}

// Counts ticks only while running and motion is allowed; changing `restart` starts a fresh interval.
export function useClock(stepMs: number, running: boolean, restart = 0) {
    const [tick, setTick] = useState(0);
    const reduced = useReducedMotion();
    const timers = useTimers();
    const live = running && !reduced;
    useMirror([live, stepMs, restart], ([on, step]) => {
        if (!on) {
            return undefined;
        }
        let stop: (() => void) | undefined;
        const next = () => {
            stop = timers.after(step, () => {
                setTick((value) => value + 1);
                next();
            });
        };
        next();
        return () => stop?.();
    });
    return { reduced, tick };
}
