import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { LedgerBooks } from "./ledger-books";
import { browserProfileId, scopedStorageKey } from "./profile";

export const ONBOARDING_STEPS = ["currency", "rhythm", "auto-log", "first-entry"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

const Screen = Schema.Literals(["welcome", "import", "money-manager", ...ONBOARDING_STEPS, "done"]);
export type OnboardingScreen = typeof Screen.Type;

const Progress = Schema.Struct({
    begunAt: Schema.Number,
    finished: Schema.Boolean,
    /** Rhythm collects the reminder before the first entry; only the push subscription waits for the exit click. */
    reminderMinute: Schema.NullOr(Schema.Number),
    /** Missing from records written before rhythm moved ahead of auto-log. */
    rhythmAnswered: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))),
    screen: Screen,
});
export type OnboardingProgress = typeof Progress.Type;

const decodeProgress = Schema.decodeUnknownOption(Schema.fromJsonString(Progress));
const decodeScreen = Schema.decodeUnknownOption(Screen);

export const DEFAULT_REMINDER_MINUTE = 1230;

const STEP_ORDER: readonly OnboardingScreen[] = ONBOARDING_STEPS;

/** Where a screen sits among the steps: -1 before them, their count once they are done. */
export function stepIndex(screen: OnboardingScreen) {
    if (screen === "done") {
        return ONBOARDING_STEPS.length;
    }
    return STEP_ORDER.indexOf(screen);
}

export const screenOf = (step: string | undefined): OnboardingScreen | null => Option.getOrNull(decodeScreen(step));

export const freshProgress = (begunAt: number): OnboardingProgress => ({
    begunAt,
    finished: false,
    reminderMinute: DEFAULT_REMINDER_MINUTE,
    rhythmAnswered: false,
    screen: "welcome",
});

interface GateBooks {
    accounts: { readonly length: number };
    appMeta: readonly Pick<LedgerBooks["appMeta"][number], "key" | "value">[];
    transactions: { readonly length: number };
}

/** A ledger nobody has written in: no phone has synced into it and the web has not asked its currency. */
export const isFreshLedger = (books: GateBooks) =>
    books.accounts.length === 0 &&
    books.transactions.length === 0 &&
    !books.appMeta.some((row) => row.key === "currencyChosen" && row.value === "true");

/** Started here and not finished, or never started on a ledger that is still empty. */
export const onboardingDue = (progress: OnboardingProgress | null, books: GateBooks) =>
    progress === null ? isFreshLedger(books) : !progress.finished;

/** Where a load belongs; only a load the unread device record could send elsewhere waits for it. */
export function onboardingGate(
    progress: OnboardingProgress | null | undefined,
    books: GateBooks,
    profileId: string | null,
    onOnboarding: boolean
): "pending" | "onboarding" | "dashboard" {
    if (profileId !== null) {
        return "dashboard";
    }
    if (progress === undefined) {
        // A used ledger paints its dashboard from the server; an unfinished flow on it redirects after the read.
        return onOnboarding || isFreshLedger(books) ? "pending" : "dashboard";
    }
    return onboardingDue(progress, books) ? "onboarding" : "dashboard";
}

const keyOf = (userId: string | undefined) =>
    scopedStorageKey(`outlayr.onboarding.${userId ?? "signed-out"}`, browserProfileId());
const CHANGED = "outlayr:onboarding";

// Private mode refuses the write, and the flow must still reach its end from memory.
const memory = new Map<string, string>();
// A refused write leaves an older record in storage that the next read would otherwise prefer.
const refusedWrites = new Set<string>();

function store(key: string, raw: string) {
    memory.set(key, raw);
    try {
        localStorage.setItem(key, raw);
        refusedWrites.delete(key);
    } catch {
        // Kept in memory above.
        refusedWrites.add(key);
    }
}

function storedRaw(key: string) {
    if (refusedWrites.has(key)) {
        return memory.get(key) ?? null;
    }
    try {
        return localStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
        return memory.get(key) ?? null;
    }
}

/** Records written before rhythm moved ahead of auto-log park there mid-flow; resume at rhythm. */
export function parseProgress(raw: string): OnboardingProgress | null {
    const progress = Option.getOrNull(decodeProgress(raw));
    if (progress === null) {
        return null;
    }
    if (progress.screen !== "auto-log" || progress.rhythmAnswered) {
        return progress;
    }
    return { ...progress, screen: "rhythm" };
}

// useSyncExternalStore needs the same object back until the stored text changes.
let cachedKey: string | null = null;
let cachedRaw: string | null = null;
let cachedProgress: OnboardingProgress | null = null;

export function readProgress(userId: string | undefined): OnboardingProgress | null {
    const key = keyOf(userId);
    const raw = storedRaw(key);
    if (raw !== cachedRaw || key !== cachedKey) {
        cachedKey = key;
        cachedRaw = raw;
        cachedProgress = raw === null ? null : parseProgress(raw);
    }
    return cachedProgress;
}

export function writeProgress(userId: string | undefined, progress: OnboardingProgress) {
    store(keyOf(userId), JSON.stringify(progress));
    window.dispatchEvent(new Event(CHANGED));
}

export function subscribeProgress(onChange: () => void) {
    window.addEventListener(CHANGED, onChange);
    window.addEventListener("storage", onChange);
    return () => {
        window.removeEventListener(CHANGED, onChange);
        window.removeEventListener("storage", onChange);
    };
}
