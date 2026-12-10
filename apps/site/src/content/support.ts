export default {
    answers: [
        {
            answer: "No. Outlayr works without an account. Signing in with Apple, Google, or email and password is needed for sync, and for voice entry and receipt scanning unless you buy Pro, which works signed out too.",
            question: "Do I need an account?",
        },
        {
            answer: "Open Settings, tap Outlayr Pro, then Restore. Pro follows the app store account that bought it. If you bought it on the web, signing in is enough.",
            question: "How do I get Pro back on a new phone?",
        },
        {
            answer: "If you bought Pro on the web, open Settings › Plan there. Otherwise, cancel from your app store's subscriptions page. On iPhone: open the Settings app, tap your name, then Subscriptions, then Outlayr. On Android: open the Google Play Store app, tap your profile picture, then Payments & subscriptions, then Subscriptions, then Outlayr. Pro stays on until the period you paid for ends.",
            question: "How do I cancel Pro?",
        },
        {
            answer: "For a purchase on the web, write to support@tryoutlayr.com or to Link support. Purchases in the app go through your app store, so refunds do too. On iPhone, request one at reportaproblem.apple.com. On Android, follow Google Play's steps at support.google.com/googleplay/answer/2479637.",
            question: "Can I get a refund?",
        },
        {
            answer: "Open Settings, then Invite friends, and share your code or link. A friend who claims it gets a month of Pro. You get a month once they have logged entries on three separate days. From 19 November 2026, you get your month once they buy Pro instead.",
            question: "How do invites work?",
        },
        {
            answer: "Someone with an account under 7 days old who has never had Pro. Each person can claim one code, ever, and not their own.",
            question: "Who can claim an invite?",
        },
        {
            answer: "On the third day your friend logs an entry. A day counts once the entry syncs. Days are counted by UTC date and at least 20 hours apart, so three entries in one evening count as one day. From 19 November 2026, your month lands within a day of your friend's first payment for Pro, monthly, yearly or lifetime. Their free month from your invite doesn't count.",
            question: "When do I get my month?",
        },
        {
            answer: "Yes: 12 months in any 365 days. An invite that finishes after that earns no month, and lifetime owners don't earn months. If you pay for Pro, a month you earn waits and starts when your paid plan ends.",
            question: "Is there a limit on invite months?",
        },
        {
            answer: "Your invite shows your first name. You see each friend's first name, how many days they have logged up to three, and the date of the third. Never their entries or amounts. From 19 November 2026, you see whether each friend bought Pro and when, instead of the days. Never what they paid.",
            question: "What do invites show about me?",
        },
        {
            answer: "Your invite code, the invites you sent, and any months waiting for your paid plan to end are deleted. If you claimed an invite that already earned your friend a month, it stays on their list without your name and still counts toward their 12 a year. Any other invite you claimed is deleted too.",
            question: "What happens to invites if I delete my account?",
        },
        {
            answer: "No. A month from an invite is a one-time gift of Pro. When it ends, Pro ends unless you subscribe or buy it yourself, and nothing charges you.",
            question: "Do invite months renew?",
        },
        {
            answer: "Open Settings, then Export data. Choose Export CSV for a spreadsheet, or Export a full archive for a file that carries every entry, category, and budget.",
            question: "How do I export my data?",
        },
        {
            answer: "Open Settings, then Account, then Delete account. That removes your account and everything synced to it. The ledger on the phone stays unless you choose to erase this device as well.",
            question: "How do I delete my account?",
        },
        {
            answer: "English, Spanish, Portuguese, French, and German. Switch between them in Settings, under Language.",
            question: "Which languages does Outlayr speak?",
        },
    ],
    filter: {
        empty: "No answer matches “{{query}}”.",
        emptyHint: "Write to us and tell us what you were looking for.",
        label: "Filter the answers",
        placeholder: "Try refund or cancel",
    },
    help: "Step-by-step help",
    intro: "Write to us and include what you tapped and what happened. Screenshots help.",
    meta: {
        description:
            "Restore or cancel Outlayr Pro, get a refund, export your data, or delete your account. Common questions and how to reach support.",
        title: "Outlayr Support: Restore Pro, Export or Delete Your Data",
    },
    title: "Outlayr support",
} as const;
