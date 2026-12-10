export default {
    cant: {
        body: [
            "Anyone who turned off Share analytics, so the real numbers are higher than these.",
            "Your entries stay on your phone unless you sync them, so nothing here says what anyone spends, and we can't see it either.",
        ],
        title: "What we can't count",
    },
    delta: "{{delta}} vs last week",
    empty: "The first count runs tonight. Check back tomorrow.",
    hero: {
        lead: "From {{countries}} countries. Every Ori here is one of them.",
        leadScaled: "From {{countries}} countries. Every Ori here is {{scale}} of them.",
        title: "{{count}} people opened Outlayr this week",
    },
    lead: "Outlayr is open source, so its numbers are too. Each one links to the code that counts it.",
    meta: {
        description:
            "How many people use Outlayr, how many entries they log, and what it earns, updated daily from the code in its public repo.",
        title: "Outlayr in numbers",
    },
    months: {
        accounts: "New synced accounts",
        entries: "Entries",
        month: "Month",
        people: "People",
        prs: "PRs merged",
        revenue: "Revenue after store fees",
        soFar: "{{month}} so far",
        title: "Month by month",
    },
    rows: {
        accounts: {
            description: "Accounts that back up and sync their ledger. Outlayr works fully without one",
            label: "Synced accounts",
        },
        countries: {
            description: "Where this week's people opened the app, from the country PostHog infers",
            label: "Countries",
        },
        entries: {
            description:
                "Expenses and income saved in the last 7 days. We count the save, never the amount or the note",
            label: "Entries logged this week",
        },
        people: {
            description: "Installs that opened the app in the last 7 days, among people who share analytics",
            label: "People this week",
        },
        pro: {
            description: "Active Outlayr Pro subscriptions and free trials, as RevenueCat reports them",
            label: "Pro subscribers",
        },
        stars: {
            description: "From the public GitHub API, with {{count}} people who have shipped code",
            label: "GitHub stars",
        },
    },
    same: "same as last week",
    title: "Outlayr in numbers",
    updated: "Updated daily · last run {{date}} UTC",
    weeks: {
        title: "Week by week",
    },
} as const;
