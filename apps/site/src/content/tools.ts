import type { PageRef } from "@/lib/site";

const PRIVACY_FAQ = {
    answer: "No. The math runs in your browser, and nothing you type is stored or sent anywhere.",
    question: "Is what I type saved?",
};

export default {
    hub: {
        lead: "Split a paycheck, add up your subscriptions, see what an installment plan really costs, or settle a shared bill. Free, and nothing you type leaves your browser.",
        meta: {
            description:
                "Split a paycheck, add up subscriptions, see what installments cost, or settle a shared bill. Free, and nothing leaves your browser.",
            title: "Free Money Calculators · Outlayr",
        },
        title: "Free money calculators for everyday math",
    },
    labels: {
        at: {
            month: "month {{n}}",
            week: "week {{n}}",
        },
        cadences: {
            month: "Month",
            quarter: "3 months",
            twoWeeks: "2 weeks",
            week: "Week",
            year: "Year",
        },
        currency: "Currency",
        every: "Every",
        method: "How it is calculated",
        more: "And {{count}} more",
        rates: {
            amount: "Amount",
            buy: "buy",
            convert: "Convert",
            kinds: {
                bcb: "Official (BCB)",
                bcv: "USD (BCV)",
                bcvEur: "EUR (BCV)",
                binance: "Parallel (Binance P2P)",
                blue: "Blue",
                ccl: "CCL (contado con liquidación)",
                cripto: "Crypto",
                paralelo: "Parallel",
                mayorista: "Wholesale",
                mep: "MEP (bolsa)",
                oficial: "Official",
                tarjeta: "Card",
            },
            rate: "Rate",
            result: "{{from}} is {{to}} at the {{rate}} rate",
            sell: "sell",
            source: "Rates from {{service}}, which takes each one from the source linked on its row. Each row shows when that source last updated it.",
            unavailable: "The rate is unavailable right now. Try again in a few minutes.",
        },
        remove: "Remove",
        row: {
            month: "Month {{n}}",
            today: "Today",
            week: "Week {{n}}",
        },
    },
    pages: {
        "50-30-20-budget-calculator": {
            answer: "Spend up to {{needs}} on needs and {{wants}} on wants, and save {{savings}} a month.",
            buckets: [
                {
                    name: "Needs",
                    text: "Rent, groceries, utilities, transport, insurance, minimum debt payments",
                },
                {
                    name: "Wants",
                    text: "Eating out, streaming, shopping, trips",
                },
                {
                    name: "Savings",
                    text: "Emergency fund, retirement, paying debt down faster",
                },
            ],
            columns: {
                month: "A month",
                share: "Share",
                year: "A year",
            },
            faq: [
                {
                    answer: "On net pay: what lands in your account after taxes and deductions. If your employer takes retirement savings out of your paycheck, you can count it toward the 20%.",
                    question: "Is the 50/30/20 rule based on gross or net pay?",
                },
                {
                    answer: "Minimum payments are needs. Anything you pay above the minimum counts as savings, since it lowers what you owe.",
                    question: "Where do debt payments go?",
                },
                {
                    answer: "Track what you spend against each part. In Outlayr you can set a budget per category or one for the whole month, and see where your current pace ends before the month does.",
                    question: "How do I stick to it?",
                },
                PRIVACY_FAQ,
            ],
            fields: {
                income: "Take home pay",
                split: "Split",
            },
            lead: "Split your take home pay into needs, wants, and savings, by the 50/30/20 rule or a stricter split.",
            meta: {
                title: "50/30/20 Budget Calculator · Outlayr",
            },
            method: [
                "The 50/30/20 rule splits what you take home after taxes: half for needs, 30% for things you want, and 20% for savings and paying down debt. Elizabeth Warren and her daughter, Amelia Warren Tyagi, set it out in their 2005 book All Your Worth: The Ultimate Lifetime Money Plan.",
                "Paid weekly or every two weeks? The calculator first turns your pay into a year at 52 weeks, then a month, so a month gets 4.33 weekly paychecks, not 4.",
                "If half your pay doesn't cover your needs, as in a city with high rent, start from 60/20/20 or 70/20/10 and work your way back.",
            ],
            related: [
                "/guides/budget-planner",
                "/guides/best-budget-apps",
                "/guides/how-to-track-expenses",
            ] satisfies PageRef[],
            title: "50/30/20 budget calculator",
        },
        "subscription-cost-calculator": {
            answer: "Your subscriptions cost {{monthly}} a month, {{yearly}} a year.",
            add: "Add subscription",
            empty: "Add a subscription to see what it costs a year.",
            examples: ["Streaming", "Music", "Cloud storage", "Gym membership", "News"],
            faq: [
                {
                    answer: "Search your email for receipts and look through the last two or three card statements for repeated charges. Check the subscriptions page of your App Store or Google Play account too.",
                    question: "How do I find all my subscriptions?",
                },
                {
                    answer: "Usually. Divide the yearly price by 12 and compare it with the monthly one. A yearly plan only saves money if you would have kept paying all year.",
                    question: "Is a yearly plan cheaper?",
                },
                {
                    answer: "No. Outlayr logs each subscription on its day, shows what they cost a month, and can remind you before each charge. You cancel with the company.",
                    question: "Can Outlayr cancel subscriptions for me?",
                },
                PRIVACY_FAQ,
            ],
            fields: {
                name: "Subscription",
                price: "Price",
                year: "A year",
            },
            lead: "Add up what your subscriptions and memberships cost a month and a year, whether they charge weekly, monthly, every 3 months, or once a year.",
            meta: {
                description:
                    "Add up what your subscriptions and memberships cost a month and a year, whether billed weekly, monthly, every 3 months or yearly.",
                title: "Subscription & Membership Cost Calculator · Outlayr",
            },
            method: [
                "Every price becomes a yearly cost first: a weekly charge counts 52 times, a monthly one 12, one every 3 months 4, and a yearly one once. The monthly figure is that total divided by 12.",
                "As a formula: yearly cost = the sum of each price × its charges a year, and monthly cost = yearly cost ÷ 12.",
                "That is why a $5 weekly charge costs $21.67 a month, not $20: a month is a bit more than 4 weeks.",
                "Outlayr's subscriptions screen counts the same way, so the totals match once you log them there.",
            ],
            preview: {
                month: "a month",
                title: "Subscriptions",
            },
            related: [
                "/guides/subscription-tracker",
                "/guides/best-subscription-tracker-apps",
                "/compare/pocketguard",
            ] satisfies PageRef[],
            title: "Subscription cost calculator",
        },
        "installment-calculator": {
            answer: {
                covered: "Today's payment already covers the cash price, so you pay {{amount}} more than cash.",
                empty: "Add the list price and each payment to see what the plan costs.",
                less: "You pay {{total}} in total, {{amount}} less than cash. Done by {{end}}.",
                more: "You pay {{total}} in total, {{amount}} more than cash, a yearly rate of {{rate}}. Done by {{end}}.",
                paid: "Today's payment covers the cash price, so there is nothing left to finance.",
                same: "You pay {{total}} in total, the cash price, with no extra cost. Done by {{end}}.",
                verdict: {
                    cash: "Pay cash. The installments are worth {{present}} in today's money against {{cash}} in cash, {{amount}} more.",
                    installments:
                        "Pay in installments. They are worth {{present}} in today's money against {{cash}} in cash, {{amount}} less.",
                    same: "About the same. The installments are worth {{present}} in today's money against {{cash}} in cash.",
                },
            },
            faq: [
                {
                    answer: "Compare the installments, valued in today's money, with the cash price. Say a TV is listed at $1,200,000 pesos, payable in 6 monthly interest-free installments of $200,000, or $1,080,000 in cash after a 10% discount. With 1% monthly inflation the installments are worth about $1,159,000 today, so cash is cheaper. At 5% they are worth about $1,015,000, so installments win. The break-even is near 3% a month. Enter the list price, the cash discount, and the monthly inflation you expect, and the calculator does this for any plan.",
                    question: "Should I pay in installments or cash?",
                },
                {
                    answer: "The monthly rise in prices you expect while you pay, for example the latest monthly figure from your country's statistics office. If your money would earn more than that in the meantime, enter that monthly rate instead, since it is what waiting is worth to you. A higher number favors installments.",
                    question: "What monthly inflation should I enter?",
                },
                {
                    answer: "Not always. Without interest the payments add up to the list price, so the plan costs nothing extra on paper. But if the store takes a discount off for cash, that discount is what you pay for the installments. With inflation, the later payments are also worth less than the first.",
                    question: "Is 0% interest really free?",
                },
                {
                    answer: "Because the plan is short. With the starting example, $15 extra on a $400 order over six weeks works out to about 89% a year: the fee pays for six weeks of credit, not a year.",
                    question: "Why is the yearly rate so high for a small fee?",
                },
                {
                    answer: "Yes. Outlayr tracks purchases in installments from buy now, pay later apps such as Cashea, Klarna, and Afterpay, and from cards: the upfront payment, each installment, and any late fees, with a reminder the day before each one is due. For an order already in progress, take a screenshot of its payment plan and Outlayr fills in each payment and what is already paid. The free plan holds 2 installment apps, and each screenshot counts toward the 30 a month.",
                    question: "Can Outlayr track my installments?",
                },
                PRIVACY_FAQ,
            ],
            fields: {
                count: "Payments",
                discount: "Cash discount",
                down: "Paid today",
                inflation: "Inflation a month",
                payment: "Each payment",
                price: "List price",
            },
            lead: "Installments or cash? See the total installment price, which costs less in today's money with inflation and a cash discount, and the yearly rate behind the extra over the cash price.",
            meta: {
                description:
                    "Installments or cash? See the total installment price, which costs less in today's money with inflation, and the yearly rate.",
                title: "Installment Calculator: Installments or Cash? With Inflation",
            },
            method: [
                "The calculator adds what you pay today to every installment and compares the total with the cash price: total = paid today + payments × each payment, and extra = total − cash price.",
                "The yearly rate is the interest rate that makes those payments worth exactly what you financed, the cash price minus today's payment. It compounds over a year, like an effective annual rate, so a small fee on a short plan shows its real size.",
                "As a formula: find the rate r per payment period where each payment × (1 − (1 + r)^−n) ÷ r = cash price − paid today, with n payments. The yearly rate is (1 + r)^k − 1, where k is 52 for weekly payments, 26 for every 2 weeks, and 12 for monthly. With the starting example, $300 financed in 3 payments of $105 every 2 weeks, r is about 2.48%, and (1.0248)^26 − 1 is about 89%.",
                "Many stores list one price and take a percentage off for paying cash. Enter the list price and that discount: the cash price is the list price minus the discount, and the extra, the yearly rate, and the verdict all compare against it.",
                "To tell installments from cash when prices rise, each payment is valued in today's money: value today = paid today + the sum of each payment ÷ (1 + i)^t, where i is the monthly inflation and t is the months until that payment. A week counts as 12 ÷ 52 of a month, so with weekly payments the 4th one has t = 0.92, and with monthly ones the 4th has t = 4. Installments are cheaper if the sum is below the cash price, cash is cheaper if it is above, and a gap under 1% counts as about the same.",
                "Late fees are not included. Most plans charge one when a payment is late, which raises the real cost.",
            ],
            preview: {
                left: "Left to pay",
                paid: "Paid {{paid}} of {{count}}",
            },
            related: [
                "/tools/loan-calculator",
                "/guides/how-to-pay-cashea",
                "/tools/split-expenses-calculator",
            ] satisfies PageRef[],
            title: "Installment calculator: pay in installments or cash?",
        },
        "split-expenses-calculator": {
            add: "Add person",
            answer: "{{total}} split {{count}} ways is {{share}} each.",
            columns: {
                amount: "Amount",
                balance: "Balance",
                from: "Pays",
                to: "To",
            },
            examples: ["Ana", "Luis", "Marta"],
            faq: [
                {
                    answer: "Run the calculator once for each part of the trip, with only the people who were there, then add up what each person owes.",
                    question: "What if someone joined for only part of the trip?",
                },
                {
                    answer: "Convert every amount to one currency first, at the rate you agree on, then enter them here.",
                    question: "Some of us paid in another currency. What do I do?",
                },
                {
                    answer: "Yes. Each person gets their own account in Outlayr, so money you lent, borrowed, sold on credit, or owe for a job or purchase shows as a balance until it is paid back. Add a payoff plan with a date and Outlayr shows what that takes a month, and whether you are ahead or behind. The free plan holds 4 accounts and people, and 2 payoff plans.",
                    question: "Can Outlayr keep track of who owes me?",
                },
                PRIVACY_FAQ,
            ],
            fields: {
                name: "Name",
                paid: "Paid",
            },
            lead: "Enter what each person paid for a trip, a dinner, or a shared house, and see who pays whom to even it out.",
            meta: {
                description:
                    "Enter what each person paid for a trip, a dinner, or a shared house, and see who pays whom to even it out.",
                title: "Split Bill Calculator: Split Expenses and See Who Owes Whom",
            },
            method: [
                "The calculator adds up what everyone paid and divides it equally. Whoever paid more than their share gets paid back, and whoever paid less pays.",
                "It settles the biggest debt against the biggest credit first, so it never takes more payments than one fewer than the number of people.",
                "When the total doesn't divide evenly, the leftover cents fall to the first people on the list.",
            ],
            related: [
                "/guides/multi-currency-expense-tracker",
                "/tools/50-30-20-budget-calculator",
                "/guides/expense-tracker-template",
            ] satisfies PageRef[],
            settled: "Everyone paid their share. Nobody owes anything.",
            title: "Split bill calculator: who owes whom",
        },
        "loan-calculator": {
            answer: {
                cost: "You pay {{payment}} a month for {{span}}. In total {{total}}, {{extra}} more than you borrowed.",
                empty: "Add the amount and the term to see your monthly payment.",
                free: "You pay {{payment}} a month for {{span}}, {{total}} in total, with no interest.",
            },
            faq: [
                {
                    answer: "Most banks use a fixed payment: amount × r ÷ (1 − (1 + r)^−n), where r is the annual rate ÷ 12 and n is the number of months. A $10,000 loan at 18% a year over 36 months has r = 1.5% and a payment of $361.52. Enter the amount, the rate and the term above and the calculator does this for any loan.",
                    question: "How is a loan payment calculated?",
                },
                {
                    answer: "The month by month list of your payments. Each row shows how much of the payment goes to interest, how much pays down the loan, and what you still owe. Interest takes its biggest share in the first months, and by the end almost all of the payment pays down the loan.",
                    question: "What is an amortization schedule?",
                },
                {
                    answer: "A longer term lowers the payment but raises the interest. The same $10,000 at 18% costs $499.24 a month and $1,981.78 in interest over 24 months, $361.52 and $3,014.89 over 36, and $253.93 and $5,236.20 over 60.",
                    question: "Is a longer term better?",
                },
                {
                    answer: "Enter the annual rate. If your lender quotes a monthly rate, multiply it by 12: 1.5% a month is 18% a year.",
                    question: "Do I enter the annual or the monthly rate?",
                },
                {
                    answer: "Yes. Log it as money you borrowed, under the bank or the person who lent it, and it shows as a balance until it is paid back. Add a payoff plan with a date and Outlayr shows what that takes a month, and whether you are ahead or behind. The free plan holds 4 accounts and people, and 2 payoff plans.",
                    question: "Can Outlayr track my loan?",
                },
                PRIVACY_FAQ,
            ],
            fields: {
                amount: "Amount",
                fee: "Upfront fee",
                rate: "Annual rate",
                term: "Term",
                unit: "Term in",
            },
            lead: "See the monthly payment on a personal, car or home loan, the interest you pay, and the month by month amortization schedule, with an optional upfront fee.",
            meta: {
                description:
                    "See the monthly payment on a personal, car or home loan, the interest you pay, and the amortization schedule month by month.",
                title: "Loan Calculator: Monthly Payment and Amortization · Outlayr",
            },
            method: [
                "The calculator uses a fixed payment, the French system most banks use for personal, car and home loans. Interest takes its biggest share early on. Each payment lowers what you owe, so the interest shrinks and more of the payment goes to the loan.",
                "As a formula: payment = amount × r ÷ (1 − (1 + r)^−n), where r is the annual rate ÷ 12 and n is the number of months. With the starting example, $10,000 at 18% over 36 months, r is 1.5% and the payment is $361.52. In the first month $150 is interest and $211.52 pays down the loan.",
                "Each month the interest is what you owe × r, rounded to the cent. Because of that rounding the last payment can be a few cents off: it is the one that leaves the balance at zero. At 0% the payment is the amount ÷ the number of months.",
                "The upfront fee is a percentage of the amount, charged once when you get the loan. It adds to the total you pay but not to the payment. Insurance, taxes and other charges a lender adds to each payment are not included, so your real payment can be higher.",
            ],
            preview: {
                payment: "Monthly payment",
                split: "Principal {{principal}} · Interest {{interest}}",
            },
            related: [
                "/tools/installment-calculator",
                "/tools/50-30-20-budget-calculator",
                "/guides/budget-planner",
            ] satisfies PageRef[],
            table: {
                all: "See all {{count}} months",
                balance: "Balance",
                interest: "Interest",
                last: "Last payment {{amount}}",
                less: "Show less",
                month: "Month",
                principal: "Principal",
            },
            term: {
                one: "1 month",
                other: "{{n}} months",
            },
            title: "Loan calculator: monthly payment and amortization schedule",
            units: {
                months: "Months",
                years: "Years",
            },
        },
        "dolar-bcv-hoy": {
            faq: [
                {
                    answer: "The official exchange rate the Banco Central de Venezuela publishes for the bolívar against the dollar. It comes from the operations at the exchange desks of the banks, and it is the official reference for turning dollars into bolívares.",
                    question: "What is the BCV rate?",
                },
                {
                    answer: "The BCV publishes an official rate for the euro too, on the same day as the dollar one. Pick EUR (BCV) in the calculator to turn euros into bolívares and back. Its row shows the date it is valid for.",
                    question: "What is the BCV euro rate today?",
                },
                {
                    answer: "The BCV publishes a rate for each business day, so it changes once a day and not minute by minute. Its row on this page shows the date it is valid for.",
                    question: "How often does the BCV rate change?",
                },
                {
                    answer: "The price of the dollar outside the banks, in what people pay each other. This page shows the average DolarApi publishes. It is not an official rate, it moves during the day, and it is usually above the BCV one.",
                    question: "What is the parallel dollar?",
                },
                {
                    answer: "Yes. Outlayr is a multi-currency expense tracker that keeps the rate it used next to every entry. For a purchase in bolívares it offers USD (BCV) and EUR (BCV), both from the central bank's published rates, and My rate when the one you got was different, like the parallel one.",
                    question: "Can Outlayr log my spending in bolívares and dollars?",
                },
                PRIVACY_FAQ,
            ],
            lead: "Today's official BCV rates for the dollar and the euro in Venezuela, the parallel dollar, and a calculator to turn dollars or euros into bolívares and back.",
            live: {
                description:
                    "The official BCV dollar rate is {{rate}} for {{when}}. Also the BCV euro, the parallel dollar and a calculator for bolívares, dollars and euros.",
                title: "BCV Dollar Rate Today: {{rate}} | Euro and Calculator",
            },
            meta: {
                description:
                    "Today's official BCV dollar and euro rates in Venezuela, the parallel dollar, and a calculator to turn dollars or euros into bolívares and back.",
                title: "BCV Dollar and Euro Rate Today, Bolívar Calculator",
            },
            method: [
                "The dollar and euro rates are the official ones the Banco Central de Venezuela publishes. Each is published for a date, so its row shows that date and no time. The parallel row is the average of the market outside the banks that DolarApi publishes. It is not official and moves during the day, so its row shows a time.",
                "The calculator multiplies dollars or euros by the rate you pick, or divides bolívares by it, and rounds to the cent. Banks and shops can give you a different rate, so use it as a reference.",
                "This page refreshes the rates from DolarApi every few hours, so a rate can be a few hours old, and each row shows when its source last updated it. If DolarApi can't be reached, the page says so instead of showing an old number.",
            ],
            related: [
                "/guides/how-to-pay-cashea",
                "/guides/best-expense-tracker-apps-latin-america",
                "/countries/venezuela",
            ] satisfies PageRef[],
            title: "BCV dollar and euro today: the official rates in Venezuela",
        },
        "dolar-hoy-argentina": {
            faq: [
                {
                    answer: "It depends on what you are doing. Official is the retail rate at banks, card is for paying in dollars with a card, MEP and CCL come from trading bonds or stocks, and blue is the informal market. Check the rate your bank, shop or card uses before you convert.",
                    question: "Which dollar should I look at?",
                },
                {
                    answer: "Both come from buying a bond or stock with pesos and selling it for dollars. With MEP the dollars stay in Argentina, and with CCL they go to an account abroad.",
                    question: "What is the difference between MEP and CCL?",
                },
                {
                    answer: "Because it adds the taxes charged on card purchases in dollars to the official rate.",
                    question: "Why is the card dollar higher than the official one?",
                },
                {
                    answer: "Yes. Outlayr is a multi-currency expense tracker that keeps the rate it used next to every entry. Choose My rate and type the rate you actually got, such as the blue or MEP rate you paid, and the entry keeps it.",
                    question: "Can Outlayr log my spending in pesos and dollars?",
                },
                PRIVACY_FAQ,
            ],
            lead: "Today's blue, official, MEP, CCL, card, wholesale and crypto dollar in Argentina, with a calculator to turn dollars into pesos and back.",
            live: {
                description:
                    "Argentina's blue dollar is at {{rate}} ({{when}}). Also the official, MEP, CCL, card, wholesale and crypto rates, with a calculator.",
                title: "Argentina Blue Dollar Today: {{rate}} | Official and MEP",
            },
            meta: {
                description:
                    "Today's blue, official, MEP, CCL, card, wholesale and crypto dollar in Argentina, with a calculator for dollars and pesos.",
                title: "Dollar Rate Today in Argentina: Blue, Official, MEP, Card",
            },
            method: [
                "Each row is a different dollar in Argentina. Official is the retail price at banks, and wholesale is the rate for operations between banks. Blue is the informal market, and crypto is what a dollar costs in stablecoins such as USDT.",
                "MEP, also called bolsa, and CCL, contado con liquidación, both come from buying a bond or stock in pesos and selling it for dollars. With MEP the dollars stay in Argentina, and with CCL they end up abroad. Card is the official rate plus the taxes charged on card purchases in dollars.",
                "Most rows have a buy and a sell price. The calculator uses the sell price, which is what it costs to buy one dollar. If you are selling dollars, the buy price is the one you get. Amounts are multiplied or divided by the rate and rounded to the cent.",
                "This page refreshes the rates from DolarApi every few hours, so a rate can be a few hours old, and each row shows when its source last updated it. If DolarApi can't be reached, the page says so instead of showing an old number.",
            ],
            related: [
                "/guides/track-money-sent-home",
                "/guides/best-expense-tracker-apps-latin-america",
                "/tools/dolar-hoy-bolivia",
                "/countries/argentina",
            ] satisfies PageRef[],
            title: "Dollar today in Argentina: blue, official, MEP and card",
        },
        "dolar-hoy-bolivia": {
            faq: [
                {
                    answer: "At the top of this page: the parallel row shows the buy and sell price of the blue dollar on Binance P2P, and the official row shows the Banco Central de Bolivia rate. Each row says when its source last updated it.",
                    question: "How much is the dollar in Bolivia today?",
                },
                {
                    answer: "The Binance P2P price moves all day, and this page fetches it from DolarApi every few hours, so it can be a few hours old. The official BCB rate changes once per business day. Each row shows its date, and the parallel row its time too.",
                    question: "How often is the blue dollar in Bolivia updated?",
                },
                {
                    answer: "It is the price people pay each other for dollars outside the banks, also called the parallel dollar. This page shows the Binance P2P price, where people trade USDT, a stablecoin worth one dollar, for bolivianos. It is the closest public number to the blue dollar, so many people call it the Binance dollar.",
                    question: "What is the blue dollar in Bolivia?",
                },
                {
                    answer: "The official rate is the one the Banco Central de Bolivia publishes for each day. The parallel rate comes from what people agree to pay each other on Binance, so it moves all day with supply and demand.",
                    question: "Why is the parallel dollar different from the official one?",
                },
                {
                    answer: "Yes. Outlayr is a multi-currency expense tracker that keeps the rate it used next to every entry. Choose My rate and type the rate you actually got, such as the parallel rate you paid, and the entry keeps it.",
                    question: "Can Outlayr log my spending in bolivianos and dollars?",
                },
                PRIVACY_FAQ,
            ],
            lead: "Today's parallel dollar in Bolivia, also called the blue dollar, from the Binance P2P market, and the official rate from the BCB, with a calculator to turn dollars into bolivianos and back.",
            live: {
                description:
                    "How much is the dollar in Bolivia today? The blue dollar is {{rate}} on Binance P2P, updated {{when}}. Also the official BCB rate and a calculator.",
                title: "Dollar Today in Bolivia: {{rate}} | Blue and Official",
            },
            meta: {
                description:
                    "How much is the dollar in Bolivia today? The blue or parallel dollar from Binance P2P and the official BCB rate, with the update time and a calculator.",
                title: "Dollar Today in Bolivia: Blue, Parallel and Official",
            },
            method: [
                "The parallel row is the USDT price on Binance P2P, the market people mean by the blue or parallel dollar. It is not a bank rate. The official row is the rate the Banco Central de Bolivia publishes for a date, so it shows that date and no time.",
                "Each row has a buy and a sell price. The calculator uses the sell price, which is what it costs to buy one dollar. If you are selling dollars, the buy price is the one you get. Amounts are multiplied or divided by the rate and rounded to the cent.",
                "This page refreshes the rates from DolarApi every few hours, so a rate can be a few hours old, and each row shows when its source last updated it. If DolarApi can't be reached, the page says so instead of showing an old number.",
            ],
            related: [
                "/tools/dolar-bcv-hoy",
                "/guides/best-expense-tracker-apps-latin-america",
                "/tools/dolar-hoy-argentina",
            ] satisfies PageRef[],
            title: "Dollar today in Bolivia: blue, parallel and official",
        },
    },
} as const;
