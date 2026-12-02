import type { PolicyNotice } from "@outlayr/backend/confect/legal";

import type { PendingWrite } from "@/lib/queue-file";

const termChanges: PolicyNotice["changes"]["en"] = [
    {
        detail: "We keep the entries you add and the categories you put them in. We also keep the settings you change so the app opens the way you left it.",
        label: "What we collect",
    },
    {
        detail: "When you link a bank, we read the balances and charges it sends. You can remove the link at any time and we stop reading it.",
        label: "Bank connections",
    },
    {
        detail: "A photo you take for a receipt stays on your device unless a feature you turn on needs it. We delete it after the entry is saved.",
        label: "Receipts and photos",
    },
    {
        detail: "A recording is sent to our server and on to our AI provider to be turned into text. We do not keep the recording after the text comes back.",
        label: "Voice entries",
    },
    {
        detail: "A profile keeps its own entries and budgets under your account. People you invite see only what that profile holds.",
        label: "Profiles and sharing",
    },
    {
        detail: "A reminder you turn on is scheduled on your device. Tap data is used to open the right screen and is never sold.",
        label: "Notifications",
    },
    {
        detail: "Deleting your account removes its entries from our servers. A backup you exported stays wherever you saved it.",
        label: "Deleting your account",
    },
    {
        detail: "We post a notice in the app before a change takes effect. Using the app after that date means you accept the change.",
        label: "Changes to this policy",
    },
];

export const TERMS_NOTICE_FIXTURE: PolicyNotice = {
    changes: {
        de: termChanges,
        en: termChanges,
        es: termChanges,
        fr: termChanges,
        pt: termChanges,
    },
    document: "terms",
    effectiveAtMs: Date.UTC(2026, 11, 1),
    postedAtMs: Date.UTC(2026, 10, 30),
};

export const UPDATE_FIXTURE = {
    at: new Date(Date.UTC(2026, 10, 30)),
    notes: [
        "Budgets now show what is left for the rest of the month.",
        "A receipt scan can name the merchant before you pick a category.",
        "The Log opens faster on a large ledger.",
        "Bank connections can be paused without unlinking the account.",
        "The weekly recap waits for last week's charges before it counts them.",
        "Categories can be reordered by holding a row.",
        "The currency picker remembers the last one you used.",
        "A failed sync now says what to do instead of retrying in silence.",
        "Installment plans show the next payment date on the Log.",
        "Smaller fixes and text changes across the app.",
    ],
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function heldCapturesFixture(nowMs: number): PendingWrite[] {
    const held = (id: string, note: string, amount: number, daysAgo: number): PendingWrite => ({
        amount,
        card: "Visa 4242",
        category: null,
        currency: "USD",
        date: nowMs - daysAgo * DAY_MS,
        id: `dev-held-${id}`,
        income: false,
        note,
    });
    return [
        held("1", "Whole Foods", 84.12, 2),
        held("2", "Shell", 46.3, 6),
        held("3", "Delta Air Lines", 412, 38),
        held("4", "Best Buy", 1299.99, 52),
    ];
}
