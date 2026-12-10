import { FREE_CAPTURES } from "@outlayr/money/capture-allowance";

import {
    APPEARANCE_EXTRA,
    EXPORT_EXTRA,
    OFFLINE_EXTRA,
    OPEN_SOURCE_ANSWER,
    OPEN_SOURCE_QUESTION,
    SPLIT_EXTRA,
} from "./shared";

export default {
    extras: [
        {
            label: "Goals",
            text: "Save toward a date and see what you need each month.",
        },
        SPLIT_EXTRA,
        {
            label: "Currencies",
            text: "Log expenses in any of 165 currencies and read totals in yours, at the rate from the day it happened.",
        },
        {
            label: "Widgets",
            text: "Four for the iPhone Home Screen and Lock Screen, and six for the Android home screen, including a 1×1 + that opens a new expense.",
        },
        {
            label: "Apple Pay",
            text: "On iPhone, pay with Apple Pay and a Shortcuts automation logs the purchase.",
        },
        {
            label: "Search",
            text: "Find any entry by note, category, or amount. On iPhone, entries show up in Spotlight too.",
        },
        OFFLINE_EXTRA,
        EXPORT_EXTRA,
        {
            label: "Lock",
            text: "Face ID or Touch ID to open on iPhone, or your fingerprint or face on Android. The iPhone app switcher never shows your ledger.",
        },
        APPEARANCE_EXTRA,
    ],
    faq: [
        {
            answer: "Outlayr is the expense tracker that doesn't need your bank: log by sentence, voice, receipt or Apple Pay, in any of 165 currencies. It is an open source budget app and subscription tracker for iPhone and Android, made by danestves LLC. Budgets, savings goals, subscriptions, and insights update as you log, in English, Spanish, Portuguese, French, or German.",
            question: "What is Outlayr?",
        },
        {
            answer: "No. Linking a bank is optional, and Outlayr never sees your bank login. You log by sentence, voice, receipt or Apple Pay, or import a CSV.",
            question: "Does Outlayr need my bank login?",
        },
        {
            answer: "Yes. Logging, budgets, goals, insights, subscriptions, and widgets are free. The free plan includes 30 payment notifications, voice entries and receipt scans a month, 4 accounts and people, and 2 category budgets. Outlayr Pro raises those limits and adds sync across devices and receipt photo backup.",
            question: "Is Outlayr free?",
        },
        {
            answer: "Yes. Subscriptions, bills, and paychecks log themselves on their day. Upcoming lists the next charges and what your subscriptions and bills cost per month, and a reminder can come before each charge.",
            question: "Does Outlayr track subscriptions and bills?",
        },
        {
            answer: "Yes. Outlayr is on the App Store for iPhone with iOS 18 or later, and on Google Play for Android. You can also use it on the web at app.tryoutlayr.com with Pro, on the same account, with your entries synced.",
            question: "Is Outlayr on iPhone, Android and the web?",
        },
        {
            answer: "Outlayr reads the store, the date, the total, and every line from a photo of the receipt, then fills in the entry for you to save. Take the photo or pick one from your library. Scanning needs an account or Pro, and each scan counts as one of the 30 a month on the free plan.",
            question: "How does receipt scanning work?",
        },
        {
            answer: "Yes, 165 currencies. Totals convert to your main currency at the rate from the day of each purchase.",
            question: "Does Outlayr support multiple currencies?",
        },
        {
            answer: "Yes. Entries save on your phone first, so typing an entry works with no signal. Voice entry and receipt scanning need a connection. With Pro, sync sends your entries to your other devices once you are back online.",
            question: "Does Outlayr work offline?",
        },
        {
            answer: "Yes. Export a CSV from your bank or another app and import it. Duplicates are skipped, and category names that match yours, or merchants Outlayr already knows, are matched to your categories on your phone, and a row with no match is listed as skipped. With Pro, AI matching fills in the rest, and a category name still unmatched becomes a new category, listed before you save.",
            question: "Can I import a CSV from my bank?",
        },
        {
            answer: "Your ledger is stored on your phone. It reaches our servers only if you sign in and turn on sync, or use a feature that needs them, like receipt scanning. Outlayr has no ads, and your data is never sold.",
            question: "Who can see my financial data?",
        },
        { answer: OPEN_SOURCE_ANSWER, question: OPEN_SOURCE_QUESTION },
    ],
    hero: {
        title: "Track every expense in one sentence",
    },
    limits: [
        {
            free: String(FREE_CAPTURES),
            label: "Payment notifications, voice entries and receipt scans a month",
            pro: "unlimited",
        },
        {
            free: "4",
            label: "Accounts and people",
            pro: "unlimited",
        },
        {
            free: "2",
            label: "Category budgets",
            pro: "unlimited",
        },
        {
            free: "2",
            label: "Account currencies",
            pro: "unlimited",
        },
        {
            free: "1",
            label: "App icons",
            pro: "5",
        },
    ],
    meta: {
        description:
            "Outlayr is an expense tracker and budget app. Log a purchase by sentence, voice, or receipt, and track subscriptions. Free to start.",
        title: "Outlayr: Expense Tracker, Budget App & Subscription Tracker",
    },
    plansCopy: {
        footnote:
            "Payment notifications, voice entries, receipt scans and installment plan imports share 30 a month on the free plan, and need an account or Pro. Pro is billed monthly or yearly, at the price your app store shows in your country. Bank linking comes with Pro + Banking, for banks in the US and Canada.",
        lead: "The tracker is free. Pro lifts the limits and adds sync.",
    },
    proOnly: [
        "Sync across devices",
        "Receipt photo backup",
        "AI matching on import",
        "Bank statement PDF import",
        "Notion connection",
        "Profiles besides Personal",
        "Share an extra profile with up to 5 people",
        "Web merchant lookup",
    ],
} as const;
