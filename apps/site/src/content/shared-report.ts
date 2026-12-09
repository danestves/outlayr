export default {
    footer: "Shared from Outlayr. The numbers are a copy made on {{date}}.",
    home: "Outlayr home",
    largest: "Largest {{dimension}}",
    meta: {
        description: "A report shared from Outlayr, the expense tracker.",
        title: "{{name}} · Outlayr",
    },
    off: {
        body: "Whoever shared it turned it off, or it expired.",
        home: "Go to Outlayr",
        title: "This link is off",
    },
    percentages: "Percentages",
    report: {
        chart: {
            label: "{{measure}} by {{rows}} and {{columns}}",
        },
        dimensions: {
            account: "Account",
            category: "Category",
            merchant: "Merchant",
            subcategory: "Subcategory",
            tag: "Tag",
        },
        groupings: {
            month: {
                average: "Average month",
                many: "months",
                name: "Month",
                one: "month",
            },
            none: {
                average: "Average",
                many: "periods",
                name: "None",
                one: "period",
            },
            quarter: {
                average: "Average quarter",
                many: "quarters",
                name: "Quarter",
                one: "quarter",
            },
            week: {
                average: "Average week",
                many: "weeks",
                name: "Week",
                one: "week",
            },
            year: {
                average: "Average year",
                many: "years",
                name: "Year",
                one: "year",
            },
        },
        kpi: {
            rise: "Biggest rise, {{from}} to {{to}}",
            riseNone: "Biggest rise",
            total: "Total, {{count}} {{unit}}",
            totalPlain: "Total",
        },
        measures: {
            average: "Average per entry",
            count: "Entry count",
            income: "Income",
            net: "Net",
            spending: "Spending",
        },
        range: {
            until: "{{from}} to {{to}}",
        },
        rowsBy: "{{rows}} by {{columns}}",
        table: {
            average: "Average",
            total: "Total",
            versus: "{{column}} vs average",
        },
    },
    try: "Try Outlayr",
    updated: "Updated {{date}}",
} as const;
