import { Easing, Keyframe, ReduceMotion } from "react-native-reanimated";

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export const FADE_MS = 200;

const RISE = 6;
const RISE_MS = 350;
const RISE_START_MS = 100;
const RISE_STEP_MS = 55;
const RISE_ORDER_CAP = 8;
const DOCK_DELAY_MS = 220;
const DOCK_MS = 320;

/** Ori's arrival: a short spring, not a fade, so the object has weight. */
export const ORI_IN = { dampingRatio: 0.72, duration: 520 } as const;

export const HOP = { down: { dampingRatio: 0.6, duration: 320 }, upMs: 140, upPx: 9 } as const;

/** A step's parts rise in order; reduced motion keeps the fade and drops the travel. */
export function riseEntering(order: number, reduced: boolean) {
    const delayMs = RISE_START_MS + Math.min(Math.max(order, 0), RISE_ORDER_CAP) * RISE_STEP_MS;
    if (reduced) {
        return new Keyframe({ 0: { opacity: 0 }, 100: { opacity: 1 } })
            .duration(FADE_MS)
            .reduceMotion(ReduceMotion.System);
    }
    return new Keyframe({
        0: { opacity: 0, transform: [{ translateY: RISE }] },
        100: { easing: EASE_OUT, opacity: 1, transform: [{ translateY: 0 }] },
    })
        .duration(RISE_MS)
        .delay(delayMs)
        .reduceMotion(ReduceMotion.System);
}

/** The dock only fades: moving the button under the thumb is the one thing it must never do. */
export function dockEntering(reduced: boolean, cover: boolean) {
    if (!cover) {
        return undefined;
    }
    return new Keyframe({ 0: { opacity: 0 }, 100: { easing: EASE_OUT, opacity: 1 } })
        .duration(reduced ? FADE_MS : DOCK_MS)
        .delay(reduced ? 0 : DOCK_DELAY_MS)
        .reduceMotion(ReduceMotion.System);
}
