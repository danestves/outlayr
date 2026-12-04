import type { Href } from "expo-router";

type Selector = `id="${string}"` | `label="${string}"` | `text="${string}"`;

export type Step =
    | { readonly press: Selector }
    | { readonly fill: readonly [Selector, string] }
    | { readonly see: string }
    | { readonly scroll: "down" | "up" }
    | { readonly back: true };

export interface Feature {
    readonly says: readonly string[];
    readonly link: Extract<Href, string>;
    readonly steps: readonly Step[];
    readonly proves: string;
}

export const features = {
    "open-source-licenses": {
        link: "/settings/about",
        proves: "The licenses list opens from About and shows a bundled package.",
        says: ["open source licenses", "the licenses screen", "third-party notices"],
        steps: [{ press: 'label="Open source licenses"' }, { see: "@babel/runtime, MIT" }],
    },
    "onboarding-first-line": {
        link: "/onboarding/first-line",
        proves: "A new user's first entry starts from auto-log or a receipt scan, with typing as the fallback.",
        says: ["onboarding first entry", "the first line step", "set up auto-log during onboarding"],
        steps: [
            { see: "Your first entry, without typing" },
            { press: 'label="Type one instead"' },
            { see: "What did you last pay for?" },
        ],
    },
    "onboarding-spend": {
        link: "/onboarding/spend",
        proves: "The monthly spend step fits its keypad and Continue on screen, even on a small phone.",
        says: ["the monthly spend step", "set my first budget during onboarding", "what goes out in a month"],
        steps: [
            { see: "Roughly what goes out in a month?" },
            { press: 'label="5"' },
            { press: 'label="0"' },
            { see: "Continue" },
        ],
    },
    "onboarding-pro": {
        link: "/onboarding/pro",
        proves: "A free user can leave the Pro offer at the end of onboarding for their ledger without buying.",
        says: ["skip the paywall in onboarding", "try the free plan", "exit the upgrade screen"],
        steps: [{ see: "Pick your Pro." }, { press: 'id="paywall-not-now"' }, { see: "Log" }],
    },
    "onboarding-bank": {
        link: "/onboarding/bank",
        proves: "Right after buying Pro + Banking, a US or Canadian user is offered a bank link, with the ledger as the way out.",
        says: ["link a bank during onboarding", "the onboarding bank step", "connect my bank after the paywall"],
        steps: [{ see: "Let your bank log your charges" }, { see: "Link a bank" }, { see: "Not now, open my ledger" }],
    },
    "onboarding-bank-linked": {
        link: "/onboarding/bank-linked?bank=Chase",
        proves: "After a bank link in onboarding, the screen waits for the bank's charges before the ledger opens.",
        says: ["the first bank sync", "bank linked during onboarding", "charges arriving after linking"],
        steps: [{ see: "Chase linked" }, { see: "Arriving" }, { see: "Open my ledger" }],
    },
    "entry-uncleared": {
        link: "/transactions/create",
        proves: "An entry can be marked Uncleared from the form, and the chip then offers Mark cleared to undo it.",
        says: ["uncleared entry", "mark an entry as pending", "a check that hasn't cleared yet"],
        steps: [{ press: 'label="Add Uncleared"' }, { see: "Mark cleared" }],
    },
    "add-expense": {
        link: "/transactions/create",
        proves: "An amount can be entered, filed under Groceries, saved, and the new entry appears in the log.",
        says: ["log an expense", "add a transaction", "record what I spent"],
        steps: [
            { press: 'label="1"' },
            { press: 'label="2"' },
            { press: 'label="5"' },
            { press: 'label="0"' },
            { press: 'label="Next"' },
            { press: 'label="Next"' },
            { press: 'label="Groceries"' },
            { press: 'label="Add Transaction"' },
            { see: "Groceries" },
        ],
    },
    "installment-purchase": {
        link: "/installments/new",
        proves: "A purchase can be split into payments: pick where, enter the total, review the plan, save it to the log.",
        says: ["buy in installments", "add a Cashea purchase", "pay in cuotas"],
        steps: [
            { see: "Where?" },
            { press: 'label="Affirm, 25% today, 3 payments"' },
            { see: "Total price" },
            { press: 'label="2"' },
            { press: 'label="4"' },
            { press: 'label="0"' },
            { press: 'label="Next"' },
            { see: "Your plan" },
            { press: 'label="Category"' },
            { press: 'id="category-row-69c3c93d-566b-5381-b52b-fd7b01cb5f70"' },
            { fill: ['id="installment-name"', "Samsung A16"] },
            { scroll: "down" },
            { press: 'label="Save"' },
            { see: "Samsung A16" },
        ],
    },
    "voice-entry": {
        link: "/transactions/voice",
        proves: "Dictation opens the microphone and offers Done speaking before the voice session finishes loading.",
        says: ["add by voice", "dictate an expense", "voice entry"],
        steps: [{ see: "Done speaking" }],
    },
    "log-list": {
        link: "/",
        proves: "The Log tab opens on the ledger and renders its own title.",
        says: ["the log", "my transactions list", "the home screen"],
        steps: [{ see: "Log" }],
    },
    "log-empty-first-entry": {
        link: "/",
        proves: "With nothing logged, the Log itself takes the first entry: the sentence, its numpad, Save and voice.",
        says: ["the empty log", "first entry from the log", "nothing logged yet"],
        steps: [
            { see: "Nothing logged yet" },
            { press: 'label="Amount"' },
            { press: 'label="1"' },
            { press: 'label="2"' },
            { see: "$12.00" },
            { press: 'label="Save"' },
        ],
    },
    "review-inbox": {
        link: "/",
        proves: "Unconfirmed bank and auto-log entries sit on top of the Log, open in their own sheet, and confirm in one tap.",
        says: ["review inbox", "entries to review", "confirm bank transactions"],
        steps: [
            { see: "To review · 4" },
            { press: 'label="See all 4"' },
            { see: "Confirm all 4" },
            { press: 'label="Confirm all 4"' },
            { see: "Log" },
        ],
    },
    "autolog-backlog": {
        link: "/dev/sheets?sheet=held-autolog",
        proves: "Captures held on Free stay out of the ledger after going Pro: the Log flags them and the sheet preselects the last 30 days.",
        says: ["payments not added yet", "choose which auto-log payments to add", "held wallet charges"],
        steps: [
            { see: "4 payments not added yet" },
            { press: 'label="4 payments not added yet"' },
            { see: "Over 30 days" },
            { see: "Add 2" },
        ],
    },
    "search-ledger": {
        link: "/search",
        proves: "Search opens from the ledger and waits for a note, category, or amount.",
        says: ["search my entries", "find a transaction", "look something up"],
        steps: [{ see: "Search your ledger" }],
    },
    insights: {
        link: "/insights",
        proves: "The Insights tab opens on the period summary.",
        says: ["insights", "my spending charts", "how much I spent this month"],
        steps: [{ see: "Insights" }],
    },
    "week-recap": {
        link: "/recap/week",
        proves: "The weekly recap opens on last week, with its day bars and a way to add what is missing.",
        says: ["my weekly recap", "last week's spending", "the weekly notification"],
        steps: [{ see: "Week of" }],
    },
    "budget-plan": {
        link: "/insights/plan",
        proves: "The year plan opens and lays out what is left for each month.",
        says: ["plan my budget", "the yearly plan", "what I have left each month"],
        steps: [{ see: "LEFT EACH MONTH" }],
    },
    balances: {
        link: "/balances",
        proves: "The Balances tab opens on accounts and budgets.",
        says: ["balances", "my accounts", "where my money sits"],
        steps: [{ see: "Balances" }],
    },
    "account-add-entry": {
        link: "/accounts",
        proves: "Add entry on an account opens the entry form with that account picked, and saving returns to the account.",
        says: [
            "add a transaction from an account",
            "log an entry on this account",
            "add entry from the account screen",
        ],
        steps: [
            { see: "Balances" },
            { press: 'text="Cash"' },
            { see: "Edit account" },
            { press: 'label="Add entry"' },
            { see: "Account, Cash" },
            { press: 'label="4"' },
            { press: 'label="Category, a category"' },
            { see: "Dining Out" },
            { press: 'label="Groceries"' },
            { press: 'label="Save"' },
            { see: "Edit account" },
            { see: "Groceries" },
        ],
    },
    "free-accounts": {
        link: "/balances",
        proves: "A Free ledger shows how many of its 4 free accounts and people it uses before the paywall.",
        says: ["how many free accounts I have", "the free account limit", "accounts left on Free"],
        steps: [{ see: "4 of 4 accounts and people" }],
    },
    "last-free-account": {
        link: "/accounts/create",
        proves: "Creating the fourth account on Free says it is the last free one before Save.",
        says: ["my last free account", "adding a fourth account on Free"],
        steps: [{ see: "Your last free account. Pro adds more." }],
    },
    "new-debt": {
        link: "/debts/new",
        proves: "The new debt sheet takes a pay-back date and an interest rate, and the saved debt's row shows its pay-back date.",
        says: ["log money I lent someone", "record a debt", "track what I borrowed"],
        steps: [
            { see: "Pay back by" },
            { see: "Annual interest" },
            { press: 'label="3 months"' },
            { fill: ['label="Annual interest" editable="true"', "18"] },
            { fill: ['text="Name"', "Ana"] },
            { press: 'label="Edit amount"' },
            { press: 'label="4"' },
            { press: 'label="Done"' },
            { press: 'label="Save"' },
            { press: 'label="Balances"' },
            { see: "Ana, By" },
        ],
    },
    "fixed-interest-account": {
        link: "/accounts/create",
        proves: "The new account form offers a yearly interest and a maturity date for an asset.",
        says: [
            "set interest on my savings account",
            "track a fixed deposit",
            "my account earns interest until a maturity date",
        ],
        steps: [{ see: "Yearly interest" }, { see: "Matures" }],
    },
    "new-owe": {
        link: "/debts/owe",
        proves: "The money-I-owe sheet opens with its title.",
        says: ["log something I owe", "track a bill I have to pay", "record what I borrowed"],
        steps: [{ see: "Something I Owe" }],
    },
    import: {
        link: "/import",
        proves: "The import screen lists the file sources it can read.",
        says: ["import a CSV", "bring in my bank statement", "move my data in"],
        steps: [{ see: "From a file" }],
    },
    "import-rial": {
        link: "/import",
        proves: "Rial is offered as a source and opens its own export instructions.",
        says: ["import from Rial", "move my data from Rial", "bring in my Rial movements"],
        steps: [{ press: 'id="import-source-rial"' }, { see: "Export your movements first" }],
    },
    "import-tu-caja": {
        link: "/import",
        proves: "Tu Caja is an import source and its intro explains how to export the xlsx.",
        says: ["import from Tu Caja", "bring my Tu Caja data", "move from Tu Caja"],
        steps: [
            { press: 'id="import-source-tu-caja"' },
            { see: "Export your transactions first" },
            { see: "The file starts with transacciones and ends in .xlsx" },
        ],
    },
    "import-bluecoins": {
        link: "/import",
        proves: "Bluecoins is an import source and its intro explains how to back up the fydb.",
        says: ["import from Bluecoins", "bring my Bluecoins data", "move from Bluecoins"],
        steps: [
            { press: 'id="import-source-bluecoins"' },
            { see: "Back up Bluecoins first" },
            { see: "The file starts with Bluecoins and ends in .fydb" },
        ],
    },
    categories: {
        link: "/settings/categories",
        proves: "The categories list opens and its New category action opens the create sheet.",
        says: ["edit my categories", "add a category", "manage category names"],
        steps: [{ see: "New category" }, { press: 'label="New category"' }, { see: "Category icon" }],
    },
    "category-icon-picker": {
        link: "/settings/categories",
        proves: "The icon picker names every symbol under its glyph.",
        says: ["pick a category icon", "change a category's icon", "the icon picker"],
        steps: [
            { press: 'label="New category"' },
            { press: 'label="Category icon"' },
            { see: "Restaurant" },
            { see: "Groceries" },
        ],
    },
    "settings-appearance": {
        link: "/settings",
        proves: "Settings opens and shows the appearance controls.",
        says: ["change the theme", "make the app dark", "appearance settings"],
        steps: [{ see: "Appearance" }],
    },
    "app-tour": {
        link: "/settings",
        proves: "Take the tour restarts the guided tour on Log, walks its three stops to Done, and Settings then shows its spotlight.",
        says: ["the app tour", "show me around", "replay the tutorial", "where things are"],
        steps: [
            { scroll: "down" },
            { scroll: "down" },
            { scroll: "down" },
            { scroll: "down" },
            { scroll: "down" },
            { press: 'label="Take the tour"' },
            { see: "Tap + to add an expense, scan a receipt or say it out loud." },
            { press: 'label="Next"' },
            { see: "Search past entries by note, category or amount." },
            { press: 'label="Next"' },
            { see: "Tap the title to switch profiles, like work or family." },
            { press: 'label="Done"' },
            { see: "Settings" },
            { press: 'label="Settings"' },
            { see: "Set up Integrations and purchases log themselves." },
            { press: 'label="Got it"' },
        ],
    },
    "settings-currency": {
        link: "/settings/currency",
        proves: "The currency picker opens with its full list.",
        says: ["change my currency", "pick a different currency", "currency settings"],
        steps: [{ see: "All currencies" }],
    },
    "settings-notifications": {
        link: "/settings/notifications",
        proves: "Notification settings open on the daily reminder and offer the weekly recap.",
        says: ["turn on reminders", "notification settings", "remind me to log", "turn off the weekly recap"],
        steps: [{ see: "Daily reminder" }, { see: "Weekly recap" }],
    },
    "budget-alerts": {
        link: "/settings/notifications",
        proves: "A signed-in account on iOS can switch budget alerts at 80% and over budget.",
        says: ["budget alerts", "tell me when I'm close to my budget", "notify me when I go over budget"],
        steps: [
            { scroll: "down" },
            { see: "Budget alerts" },
            { see: "Get a notification when a budget reaches 80% and when it goes over." },
        ],
    },
    export: {
        link: "/settings/export",
        proves: "The export screen opens and reports the ledger is ready to export.",
        says: ["export my data", "make a backup", "download a CSV"],
        steps: [{ see: "Ready to export" }],
    },
    paywall: {
        link: "/paywall",
        proves: "The Pro paywall opens and identifies itself.",
        says: ["what Pro gives me", "the paywall", "upgrade to Pro"],
        steps: [{ see: "Outlayr Pro" }],
    },
    "pro-status": {
        link: "/dev/sheets?sheet=pro&state=annual",
        proves: "A yearly Pro owner sees their plan, next charge and store, and the Bank sync row opens the upgrade sale in place.",
        says: ["what plan do I have", "my Pro subscription", "manage my subscription", "add bank sync to Pro"],
        steps: [
            { see: "You have Pro." },
            { see: "Pro yearly" },
            { see: "Manage subscription" },
            { press: 'id="paywall-open-offer"' },
            { see: "Pick your Pro." },
        ],
    },
    "pro-status-lifetime": {
        link: "/dev/sheets?sheet=pro&state=lifetime",
        proves: "A lifetime owner without bank sync sees a plan that never charges again.",
        says: ["my lifetime Pro", "lifetime plan status", "add bank sync to lifetime"],
        steps: [{ see: "You have Pro." }, { see: "Never" }],
    },
    "pro-status-addon": {
        link: "/dev/sheets?sheet=pro&state=addon",
        proves: "A lifetime owner who kept a bank sync add-on sees its next charge and can still manage it.",
        says: ["my bank sync add-on", "manage bank sync", "when does bank sync renew"],
        steps: [
            { see: "You have Pro." },
            { see: "Lifetime + Banking" },
            { see: "Next charge" },
            { see: "Manage subscription" },
        ],
    },
    "pro-status-unconfirmed": {
        link: "/dev/sheets?sheet=pro&state=unconfirmed",
        proves: "A purchase the account hasn't confirmed shows paused features and a retry.",
        says: ["my Pro purchase is not confirmed", "Pro features are paused", "confirm my Pro purchase"],
        steps: [{ see: "Not confirmed" }, { see: "Try again" }],
    },
    webhooks: {
        link: "/settings/integrations/webhooks",
        proves: "A Pro account with sync on and no inbound token yet creates one and sees it once.",
        says: ["webhooks", "connect Zapier or IFTTT", "send entries to my server"],
        steps: [{ press: 'label="Create token"' }, { see: "Copy it now. You won't see it again." }],
    },
    "linked-banks": {
        link: "/settings/integrations/banks",
        proves: "A signed-in Pro account with sync on lists its linked banks, flags one that needs a sign-in, and opens the bank search.",
        says: ["link my bank", "linked banks", "connect my bank account", "bank sign-in expired"],
        steps: [{ see: "Sign in again" }, { press: 'label="Link another bank"' }, { see: "US banks" }],
    },
    "subscription-detection": {
        link: "/settings/upcoming",
        proves: "Detected recurring charges appear under Looks recurring and Track turns one into an upcoming charge.",
        says: ["find my subscriptions", "track repeating charges", "looks recurring"],
        steps: [{ see: "Looks recurring" }, { press: 'label="Track"' }],
    },
    "terms-notice-sheet": {
        link: "/dev/sheets?sheet=terms",
        proves: "The last button of the terms notice sits above the navigation bar even with long content.",
        says: ["accept the terms notice", "the policy update sheet", "a long terms notice"],
        steps: [{ see: "Updates to our Terms of Use" }, { see: "Got it" }],
    },
    "update-sheet": {
        link: "/dev/sheets?sheet=update",
        proves: "The last button of the update sheet sits above the navigation bar even with long content.",
        says: ["the app update sheet", "update notes", "update the app now"],
        steps: [{ see: "What's new" }, { see: "Later" }],
    },
    "sync-session-ended": {
        link: "/dev/sheets?sheet=session-ended",
        proves: "A signed-out device whose session the server refused shows Session ended, keeps its waiting count, and Sign in again opens sign-in.",
        says: ["sync stopped after my session expired", "sign in again to sync", "session ended"],
        steps: [
            { see: "Session ended" },
            { see: "Waiting to sync" },
            { press: 'label="Sign in again"' },
            { see: "Not signed in" },
        ],
    },
    "ai-consent-sheet": {
        link: "/dev/sheets?sheet=ai-consent",
        proves: "The last button of the AI consent sheet sits above the navigation bar even with long content.",
        says: ["the AI consent sheet", "allow smart features", "send data to AI providers"],
        steps: [{ see: "Send data to third-party AI providers?" }, { see: "Not now" }],
    },
} as const satisfies Record<string, Feature>;

export type FeatureId = keyof typeof features;
