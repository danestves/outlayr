import { PRODUCT_DEFINITION } from "./shared";

export default {
    claims: {
        columns: {
            claim: "Claim",
            verdict: "OK to say?",
        },
        price: {
            claim: "Free to start, with no ads. Pro is {{monthly}} a month or {{yearly}} a year",
            verdict: "Yes, US prices. Add that prices vary by country",
        },
        rows: [
            {
                claim: "Log a purchase by typing one sentence, saying it, or scanning the receipt",
                ok: true,
                verdict: "Yes",
            },
            {
                claim: "Your entries stay on your phone unless you turn on sync",
                ok: true,
                verdict: "Yes",
            },
            {
                claim: "Apple Pay purchases log themselves",
                ok: true,
                verdict: "Yes, on iPhone with a Shortcuts automation",
            },
            {
                claim: "Connects to your bank account",
                ok: true,
                verdict:
                    "Only if you choose to, with Pro + Banking, for banks in the US and Canada, through Stripe. Outlayr never sees your bank login",
            },
            {
                claim: "Gives financial advice",
                ok: false,
                verdict: "No",
            },
        ],
        title: "Claims check",
    },
    colors: {
        lead: "Ink and white carry almost everything. Vermilion is the one accent. Green and red only mean money in and out.",
        names: {
            income: "Income",
            ink: "Ink",
            night: "Night",
            spend: "Spend",
            vermilion: "Vermilion",
            white: "White",
        },
        title: "Colors and type",
        type: "Geist for words, Geist Mono for every amount. Both are free on Google Fonts.",
    },
    contact: {
        action: "Email us",
        label: "Need something else?",
    },
    download: "Download everything",
    facts: {
        copied: "Copied",
        copy: "Copy as text",
        definition: PRODUCT_DEFINITION,
        labels: {
            contact: "Contact",
            languages: "Languages",
            launch: "On the App Store",
            license: "Open source",
            links: "Links",
            maker: "Maker",
            platforms: "Platforms",
            price: "Price, US",
        },
        languages: "English, Spanish, Portuguese, French, German",
        launch: "Since {{date}}",
        license: "GPL-3.0 for the app, AGPL-3.0 for the server",
        platforms: "iPhone (iOS 18 or later), Android, and a web app with Pro",
        price: "Free plan, no ads on any plan. Outlayr Pro is {{monthly}} a month or {{yearly}} a year. Pro + Banking is $9.99 a month or $59.99 a year in the US, and CAD 11.99 a month or CAD 69.99 a year in Canada. Prices vary by country.",
        title: "Fact sheet",
    },
    files: {
        appIcon: "App icon",
        broll: "B-roll",
        brollLead:
            "Short animated clips of the app, silent, ready to cut into your edit. Square 1080 × 1080 at 60 fps, plus one vertical 1080 × 1920 cut for Shorts and Reels.",
        clips: {
            capture: "Logging an entry",
            chaos: "Money in layers",
            month: "A month at a glance",
            promo: "Vertical cut",
            sorted: "Sorted into categories",
        },
        dark: "Dark",
        light: "Light",
        logo: "Logo",
        logoLead:
            "Keep the mark flat and whole, in ink, white, or vermilion. Write the name Outlayr, capital O, one word.",
        screens: "Screenshots",
        screensLead: "Real screens from the app. Don't recolor or edit the interface.",
        shots: {
            accounts: "Accounts",
            budgets: "Budgets",
            insights: "Insights",
            log: "Log an expense",
            subscriptions: "Subscriptions",
        },
        title: "Files",
    },
    lead: "What to say, what not to say, and every file you need for the edit.",
    meta: {
        description:
            "Outlayr's brand kit for creators and press: a 30 second pitch, the claims you can make, logos, colors, screenshots, and B-roll.",
        title: "Outlayr brand kit",
    },
    pitch: {
        beats: [
            {
                label: "Hook",
                say: "I log a purchase in one sentence.",
                show: "Type “coffee 4.50”, say it, or snap the receipt, and show the entry filling in.",
            },
            {
                label: "Proof",
                say: "Budgets, goals, and subscriptions update as I log.",
                show: "Any of 165 currencies, with totals in yours at the rate from that day.",
            },
            {
                label: "Close",
                say: "Free on iPhone and Android. No ads.",
                show: "Pro adds sync and higher limits. Point to the link in your description.",
            },
        ],
        title: "The 30 second pitch",
    },
    title: "Making something about Outlayr?",
} as const;
