// Sentences use {k:…} for a recognised part, {a:…} for the amount and {m:…} for muted glue words.
export default {
    ways: {
        title: "Type it, say it, or snap it.",
        lead: "However you paid, logging it takes a few seconds.",
        sheet: "New",
        add: "Add Transaction",
        listening: "Listening",
        type: {
            name: "Type it.",
            line: "Write it like a text message.",
            sentence: "{k:Coffee}",
            chips: ["Coffee", "split", "repeat"],
        },
        say: {
            name: "Say it.",
            line: "Say it out loud. Outlayr writes it down for you.",
            sentence: "{k:Taxi}{m: to the }{k:airport}, {a:38}",
            chips: ["Transport", "note"],
        },
        snap: {
            name: "Snap it.",
            line: "Take a photo of the receipt. Outlayr reads the store, the date, the total and every line.",
            sentence: "Spent {{amount}} at {{merchant}}",
            chips: ["Groceries", "6 lines", "attach"],
        },
    },
    insights: {
        eyebrow: "Insights",
        title: "See where the week went.",
        lead: "Every week, Outlayr tells you in plain words what you spent and what changed since last week.",
        verdicts: ["You’re spending less than usual.", "Groceries ran out on 10 Sep, 20 days early."],
        subscriptionVerdict: "8 subscriptions cost you {{amount}} a month.",
    },
    budgets: {
        eyebrow: "Budgets",
        title: "Know before you overspend.",
        lead: "The chart shows where the month ends at your current pace, not just what's left. Each category gets its own heads-up.",
        quoteBefore: "Still solvent, but on this pace the period ends ",
        quoteTint: "{{amount}} short",
        quoteAfter: ". Rent took 65% of it.",
    },
    watch: {
        eyebrow: "Apple Watch",
        title: "Right on your wrist.",
        lead: "See what you've spent today and what's left this month at a glance. Tap + to log an expense without reaching for your phone.",
        points: [
            "Today's spending and what's left, always on your wrist.",
            "Log an expense with +, it's on your phone right away.",
            "Plus four widgets on iPhone and six on Android.",
        ],
        today: "Today · 12 Sep",
        left: "Left",
        spent: "73% spent · this month",
        add: "Add",
        typed: "coffee",
        coffee: "Coffee",
        logged: "Logged",
    },
    chores: {
        title: "And the boring parts, handled.",
        appleWatch: {
            title: "And on your Apple Watch.",
            line: "Glance at what's left and log it from your wrist.",
        },
        push: {
            line: "{{name}} charges {{amount}}",
            when: ["Tomorrow", "In 3 days", "On Monday"],
        },
        bills: {
            title: "Bills that log themselves.",
            line: "Rent, bills and subscriptions are added on their day, with a reminder before each charge.",
            perMonth: "Per month",
            rent: "Rent",
            monthly: "Monthly",
        },
        accounts: {
            title: "Every account on one page.",
            line: "Cash, cards, savings and debts side by side, in any of 165 currencies.",
            label: "Accounts",
            cash: "Cash",
        },
        bank: {
            title: "Or let your bank do it.",
            line: "In the US and Canada, link your bank and charges arrive on their own. Pending ones update when they post. Outlayr never sees your login.",
            tag: "Pro + Banking · Stripe Financial Connections",
            linked: "Linked",
            pending: "Pending",
            posted: "Posted",
            groceries: "Groceries",
            whenPosts: "{{merchant}}, when it posts",
        },
        widgets: {
            title: "Check it without opening the app.",
            line: "Four widgets on iPhone, six on Android, and an Apple Watch app.",
            week: "This week",
            net: "Net",
            today: "Today",
            time: "10:30 AM",
        },
    },
    features: {
        title: "Everything Outlayr can do.",
        lead: "23 features, all in one app. Tap one to see it.",
        groupsLabel: "Feature groups",
        groups: {
            log: "Log",
            plan: "Plan",
            money: "Money",
            everywhere: "Everywhere",
            yours: "Yours",
        },
        items: {
            type: {
                name: "Type it",
                desc: "One sentence, in your own words.",
            },
            say: {
                name: "Say it",
                desc: "Speak an entry instead of typing it.",
            },
            snap: {
                name: "Snap it",
                desc: "Outlayr reads the store, the date, the total and every line.",
            },
            applePay: {
                name: "Apple Pay",
                desc: "Pay with Apple Pay and the payment logs itself.",
            },
            bank: {
                name: "Bank sync",
                desc: "In the US and Canada, charges arrive on their own.",
            },
            import: {
                name: "Import",
                desc: "Bring a CSV or a bank statement PDF. Duplicates are skipped.",
            },
            budgets: {
                name: "Budgets",
                desc: "See where the month ends at this pace, not just what’s left.",
            },
            goals: {
                name: "Savings goals",
                desc: "Set a goal and watch it fill up as you log.",
            },
            subscriptions: {
                name: "Subscriptions & bills",
                desc: "They log themselves on their day, with a reminder before each charge.",
            },
            insights: {
                name: "Insights",
                desc: "Every week, what you spent and what changed, in plain words.",
            },
            accounts: {
                name: "Accounts & debts",
                desc: "Cash, cards, savings and debts side by side.",
            },
            currencies: {
                name: "165 currencies",
                desc: "Totals convert at the rate from the day of each purchase.",
            },
            split: {
                name: "Split",
                desc: "Divide one purchase across several categories.",
            },
            widgets: {
                name: "Widgets",
                desc: "Four on iPhone, six on Android.",
            },
            watch: {
                name: "Apple Watch",
                desc: "Today’s spending at a glance, and + to log.",
            },
            web: {
                name: "On the web",
                desc: "Use it at app.tryoutlayr.com, synced with your phone.",
            },
            offline: {
                name: "Sync & offline",
                desc: "Entries save on the phone first. Sync sends them to your other devices.",
            },
            profiles: {
                name: "Profiles & sharing",
                desc: "Profiles besides Personal. Share one with up to 5 people.",
            },
            notion: {
                name: "Notion",
                desc: "Connect Outlayr to Notion.",
            },
            export: {
                name: "Export",
                desc: "A CSV, or a full archive you can restore from.",
            },
            appearance: {
                name: "Appearance",
                desc: "Light and dark, five accent colors, five app icons.",
            },
            privacy: {
                name: "Private & open source",
                desc: "No ads on any plan. Your data is never sold. The code is public.",
            },
            languages: {
                name: "5 languages",
                desc: "English, Spanish, Portuguese, French and German.",
            },
        },
    },
} as const;
