const OUTLAYR_LEAD =
    "Outlayr is an open source expense tracker you fill in by sentence, voice, or receipt, free to start.";

export default {
    hubs: {
        compare: {
            lead: `${OUTLAYR_LEAD} Each page sets price, how entries get in, and platforms side by side, checked at the other app's own site.`,
            meta: {
                description:
                    "Outlayr next to YNAB, Monarch, Copilot, Spendee, and eight more apps: price, how you log, and platforms, checked on each site.",
                title: "Outlayr vs YNAB, Monarch, Copilot, and More: Compared",
            },
            title: "Outlayr next to the apps you know",
        },
        guides: {
            lead: "How each part of Outlayr works, step by step, with what the free plan includes.",
            meta: {
                title: "Expense Tracking Guides · Outlayr",
            },
            title: "Expense tracking guides, step by step",
        },
    },
    labels: {
        bestFor: "Best for",
        feature: "Feature",
        fit: "Which one fits",
        fitHeading: "{{name}}, if you",
        questions: "Questions",
        checked: ", checked {{date}}.",
        source: "{{name}} details from",
        steps: "How it works",
        takeaways: "Key takeaways",
        summary: {
            app: "App",
            bestIf: "Who it fits",
            platforms: "Runs on",
            price: "Price",
        },
        byline: "By Daniel Esteves",
        updatedOn: "Updated {{date}}",
        checkedOn: "Checked {{date}}",
        contents: "On this page",
        picked: "How we picked",
        cta: {
            lead: "Free to start. No ads on any plan.",
            title: "Track every expense in one sentence",
        },
        exportsChecked: "Each export detail links to the page it was read on, checked {{date}}.",
        movingFrom: "Moving from {{name}}",
        related: "Keep reading",
        sideBySide: "Outlayr and {{name}}, side by side",
    },
} as const;
