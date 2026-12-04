import { expect, it, vi } from "vite-plus/test";

import { freshProgress, onboardingDue, onboardingGate, parseProgress, readProgress, writeProgress } from "./onboarding";

const empty = { accounts: [], appMeta: [], transactions: [] };
const used = { ...empty, accounts: [{}] };
const started = freshProgress(0);

it.each([
    { books: empty, due: true, name: "a ledger nobody has written in", progress: null },
    { books: { ...empty, accounts: [{}] }, due: false, name: "a ledger a phone already filled", progress: null },
    {
        books: { ...empty, appMeta: [{ key: "currencyChosen", value: "true" }] },
        due: false,
        name: "a ledger set up in another browser",
        progress: null,
    },
    {
        books: { accounts: [], appMeta: [{ key: "currencyChosen", value: "true" }], transactions: [{}] },
        due: true,
        name: "a flow left after its first entry",
        progress: started,
    },
    { books: empty, due: false, name: "a flow closed without an entry", progress: { ...started, finished: true } },
])("asks for onboarding on $name: $due", ({ books, due, progress }) => {
    expect(onboardingDue(progress, books)).toBe(due);
});

it("waits for the device's progress before deciding where a personal load belongs", () => {
    expect(onboardingGate(undefined, empty, null, false)).toBe("pending");
    expect(onboardingGate(undefined, used, null, true)).toBe("pending");
    expect(onboardingGate(undefined, used, null, false)).toBe("dashboard");
    expect(onboardingGate(null, empty, null, false)).toBe("onboarding");
    expect(onboardingGate({ ...started, finished: true }, empty, null, true)).toBe("dashboard");
    expect(onboardingGate(undefined, empty, "0b8f3c3e-6a51-4c4e-9f3b-2a7d5e1c9a10", true)).toBe("dashboard");
});

it("resumes a record parked at auto-log before rhythm was asked", () => {
    const stored = JSON.stringify({ begunAt: 0, finished: false, reminderMinute: 1230, screen: "auto-log" });
    expect(parseProgress(stored)).toStrictEqual({
        begunAt: 0,
        finished: false,
        reminderMinute: 1230,
        rhythmAnswered: false,
        screen: "rhythm",
    });
});

it("reads the memory record when a later write is refused after an older one was stored", () => {
    const kept = new Map<string, string>();
    const storage = {
        getItem: (key: string) => kept.get(key) ?? null,
        removeItem: (key: string) => kept.delete(key),
        setItem: (key: string, value: string) => kept.set(key, value),
    };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("window", new EventTarget());

    const userId = "quota";
    writeProgress(userId, { ...freshProgress(0), screen: "rhythm" });
    expect(readProgress(userId)?.finished).toBe(false);

    storage.setItem = () => {
        throw new Error("quota");
    };
    writeProgress(userId, { ...freshProgress(0), finished: true });

    expect(readProgress(userId)?.finished).toBe(true);
});
