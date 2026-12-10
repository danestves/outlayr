export default {
    allComparisons: "All comparisons",
    allGuides: "All guides",
    contact: {
        lead: "For support, press, or a question about the app.",
        title: "Write to us",
    },
    data: {
        label: "Your data",
        text: "Your ledger is stored on your phone. Without an account or Pro, your entries, amounts, and notes never leave it. With Pro, sync keeps a copy on our servers until you delete your account. Voice entries, receipt scans, merchant suggestions, and the payment notifications Outlayr logs are processed by Anthropic and ElevenLabs, and recordings, scanned photos, and notifications are not stored. If you link a bank, Stripe connects it, and our server files its transactions into your synced ledger as entries. Your data is never sold.",
    },
    entity: "Outlayr is an open source expense tracker, budget app, and subscription tracker for iPhone, Android and the web, made by danestves LLC.",
    facts: [
        {
            label: "Logging",
            text: "Type a purchase as one sentence, say it, scan the receipt, or import a CSV. On iPhone, a Shortcuts automation can log each Apple Pay purchase.",
        },
        {
            label: "Currencies",
            text: "165 currencies. Totals convert to your main currency at the rate from the day of each purchase.",
        },
        {
            label: "Debts",
            text: "Money you lent or borrowed, a sale on credit, or a job or purchase you will pay later, each with its person and an optional payoff plan. One Accounts screen shows what you have and what you owe. A credit card keeps its limit and its statement and payment days, shows what the last statement asks for, and reminds you the day before it is due.",
        },
        {
            label: "Installments",
            text: "Purchases from buy now, pay later apps such as Cashea and Klarna: the upfront payment and each installment, a reminder the day before each one is due, and late fees. An order already in progress can be read from a screenshot of its payment plan.",
        },
        {
            label: "Platforms",
            text: "iPhone with iOS 18 or later, Android, and the web with Pro.",
        },
        {
            label: "Languages",
            text: "English, Spanish from Latin America and from Spain, Portuguese from Brazil and from Portugal, French, and German. On the web, also Italian, Dutch, Japanese, and Korean.",
        },
        {
            label: "Account",
            text: "Optional. Signing in with Apple, Google, or email and password is needed for sync, and for voice entry and receipt scanning unless you buy Pro, which works signed out too.",
        },
        {
            label: "Price",
            text: "Free to start. In the United States, Pro is $4.99 a month or $29.99 a year. Pro + Banking is $9.99 a month or $59.99 a year in the US, and CAD 11.99 a month or CAD 69.99 a year in Canada. Your app store shows the price for your country. There are no ads on any plan.",
        },
        {
            label: "Free plan",
            text: "Logging, budgets, goals, insights, subscriptions, debts, installments, and widgets, with 30 payment notifications, voice entries and receipt scans a month, 4 accounts and people, 2 installment apps, 2 payoff plans, 2 category budgets, 2 account currencies, and 1 app icon.",
        },
        {
            label: "Outlayr Pro",
            text: "Unlimited captures, unlimited auto-logged entries, accounts, installment apps, people, payoff plans, category budgets, and account currencies, sync across devices, receipt photo backup, AI matching on CSV import, bank statement PDF import, a Notion connection, profiles besides Personal, each with its own ledger and shareable with up to 5 people, web merchant lookup, and 5 app icons. Bank linking in the US and Canada comes with Pro + Banking.",
        },
        {
            label: "Does not",
            text: "Outlayr does not cancel subscriptions or negotiate bills for you.",
        },
        {
            label: "Source code",
            text: "Open source on GitHub at github.com/danestves/outlayr. The app is licensed under GPL-3.0 and the server under AGPL-3.0.",
        },
    ],
    factsTitle: "Outlayr at a glance",
    maker: {
        bio: "A software developer from Venezuela, building software since 2016. He makes Outlayr in the open, under his company.",
        company:
            "danestves LLC, a Delaware limited liability company. 651 N Broad St, Suite 201, Middletown, DE 19709, USA. Outlayr, the app by danestves LLC, is not affiliated with Outlayr, Inc. (outlayr.com), a payments company.",
        label: "Maker",
        name: "Daniel Esteves",
        role: "Founder and developer",
        website: "danestves.com",
    },
    meta: {
        description:
            "Outlayr is an open source expense tracker and budget app by danestves LLC: platforms, plans, free limits, and where data lives.",
        title: "About Outlayr: the expense tracker by danestves LLC",
    },
    story: {
        body: [
            "Money rarely sits in one place. There is the card you use every day, the cash in your pocket, the subscriptions that renew on their own, the paycheck, the trip priced in another currency. Each one is a layer, and together they get messy fast.",
            "Most trackers ask you to sort those layers by hand, one form field at a time, and by the third coffee the form wins. Outlayr starts from the sentence you would say anyway. Type a purchase, say it, or scan the receipt, and it lands in the right account, budget, and month.",
            "From there, budgets, subscriptions, accounts, and 165 currencies keep up on their own, so every layer stays in view. Your ledger lives on your phone, an account is optional, and there are no ads on any plan.",
        ],
        title: "Why we built it",
    },
    thesis: "Subscriptions, expenses, income, every account. Outlayr takes the messy layers of your money and gives you back control.",
    title: "Your money comes in layers",
} as const;
