// Owns termsFromPlan in src/installment-terms.ts: count, upfront share and cadence read back from saved rows.
// The model is the draft that made the rows; a cadence may be left out, and a named one must be the only fit.
// Limits: USD cents, prices from $1, plans as generateSchedule makes them; edited rows and startingDraft are out.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vite-plus/test";

import { EVERY_OPTIONS } from "./installment-draft";
import { termsFromPlan } from "./installment-terms";
import { generateSchedule } from "./installments";
import type { MonthDay } from "./installments";

const EVERY_NAMES = ["days14", "days15", "firstAndSixteenth", "fifteenthAndLast", "monthly", "weekly"] as const;
type EveryName = (typeof EVERY_NAMES)[number];

const SHARES = [0.6, 0.5, 0.4, 0.25, 1 / 3] as const;
const MS_PER_DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 0, 1) / MS_PER_DAY;
const offsetOf = (year: number, month: number, date: number): number =>
    Date.UTC(year, month - 1, date) / MS_PER_DAY - FIRST_DAY;

interface TermsHistory {
    count: number;
    every: EveryName;
    priceMinor: number;
    purchaseOffset: number;
    shareIndex: number;
}

interface Observed {
    count: number | null;
    every: string | null;
    upfront: { amount: number } | { share: number } | null;
}

const histories = fc.record({
    count: fc.integer({ max: 12, min: 1 }),
    every: fc.constantFrom(...EVERY_NAMES),
    priceMinor: fc.integer({ max: 10_000_000, min: 100 }),
    purchaseOffset: fc.integer({ max: 1500, min: 0 }),
    shareIndex: fc.integer({ max: SHARES.length, min: 0 }),
});

const history = (over: Partial<TermsHistory>): TermsHistory => ({
    count: 3,
    every: "days14",
    priceMinor: 20_000,
    purchaseOffset: 0,
    shareIndex: 1,
    ...over,
});

function driver(plan: TermsHistory, observe: (checkpoint: string, value: unknown) => void): void {
    const share = plan.shareIndex === 0 ? 0 : (SHARES[plan.shareIndex - 1] ?? 0);
    const price = plan.priceMinor / 100;
    const upfront = Math.round(price * share * 100) / 100;
    const total = Math.round((price - upfront) * 100) / 100;
    const purchase = new Date(Date.UTC(2026, 0, 1 + plan.purchaseOffset));
    const rows = generateSchedule({
        amount: { total },
        count: plan.count,
        currency: "USD",
        interval: EVERY_OPTIONS[plan.every],
        purchaseDay: new Date(purchase.getUTCFullYear(), purchase.getUTCMonth(), purchase.getUTCDate(), 12),
        upfront,
    });
    try {
        const terms = termsFromPlan(rows);
        observe("terms", {
            count: terms.count ?? null,
            every: terms.every ?? null,
            upfront: terms.upfront ?? null,
        } satisfies Observed);
    } catch (error) {
        observe("threw", error instanceof Error ? error.message : "non-error");
    }
}

const states = ["one-cuota", "no-upfront", "semimonthly", "weekly", "monthly"] as const;

function reach(plan: TermsHistory): string[] {
    return [
        plan.count === 1 ? "one-cuota" : "many-cuotas",
        plan.shareIndex === 0 ? "no-upfront" : "upfront",
        ...(plan.every === "firstAndSixteenth" || plan.every === "fifteenthAndLast" ? ["semimonthly"] : []),
        ...(plan.every === "weekly" ? ["weekly"] : []),
        ...(plan.every === "monthly" ? ["monthly"] : []),
    ];
}

const constructed = [
    {
        build: (): TermsHistory => history({ count: 1, every: "monthly", shareIndex: 0 }),
        enters: ["one-cuota", "no-upfront", "monthly"],
        name: "a single cuota with nothing upfront",
    },
    {
        build: (): TermsHistory => history({ count: 2, every: "weekly", purchaseOffset: offsetOf(2027, 1, 17) }),
        enters: ["weekly"],
        name: "two weekly cuotas, Jan 24 and Jan 31",
    },
    {
        build: (): TermsHistory =>
            history({ count: 2, every: "firstAndSixteenth", purchaseOffset: offsetOf(2027, 1, 16), shareIndex: 0 }),
        enters: ["semimonthly", "no-upfront"],
        name: "two cuotas on the 1st and 16th",
    },
    {
        build: (): TermsHistory =>
            history({ count: 3, every: "fifteenthAndLast", purchaseOffset: offsetOf(2027, 1, 1) }),
        enters: ["semimonthly"],
        name: "three cuotas on the 15th and last",
    },
    {
        build: (): TermsHistory =>
            history({ count: 4, every: "monthly", purchaseOffset: offsetOf(2027, 1, 31), shareIndex: 3 }),
        enters: ["monthly"],
        name: "monthly bought on the 31st",
    },
    {
        build: (): TermsHistory =>
            history({ count: 2, every: "days14", purchaseOffset: offsetOf(2027, 1, 3), shareIndex: 0 }),
        enters: ["no-upfront"],
        name: "two fortnightly cuotas a fifteenth-and-last plan also explains",
    },
] as const;

const fixed = (name: string) => ({ constructed: name }) as const;

const civilOf = (day: number): { date: number; month: number; year: number } => {
    const utc = new Date(day * MS_PER_DAY);
    return { date: utc.getUTCDate(), month: utc.getUTCMonth(), year: utc.getUTCFullYear() };
};
const monthLength = (year: number, month: number): number => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
const dayFromCivil = (year: number, month: number, date: number): number => Date.UTC(year, month, date) / MS_PER_DAY;

const addMonths = (day: number, months: number): number => {
    const { date, month, year } = civilOf(day);
    const target = new Date(Date.UTC(year, month + months, 1));
    const targetYear = target.getUTCFullYear();
    const targetMonth = target.getUTCMonth();
    return dayFromCivil(targetYear, targetMonth, Math.min(date, monthLength(targetYear, targetMonth)));
};

const slotsOf = (year: number, month: number, days: readonly MonthDay[]): number[] => {
    const length = monthLength(year, month);
    const dates = days.map((day) => dayFromCivil(year, month, day === "last" ? length : Math.min(day, length)));
    return [...new Set(dates)].toSorted((a, b) => a - b);
};

const nextSlot = (after: number, days: readonly MonthDay[]): number => {
    const { month, year } = civilOf(after);
    for (let offset = 0; ; offset += 1) {
        const target = new Date(Date.UTC(year, month + offset, 1));
        const found = slotsOf(target.getUTCFullYear(), target.getUTCMonth(), days).find((slot) => slot > after);
        if (found !== undefined) {
            return found;
        }
    }
};

// The cuota days a plan produces when generateSchedule starts from the purchase day, with no first due.
function cuotaDaysOf(plan: TermsHistory): number[] {
    const purchase = FIRST_DAY + plan.purchaseOffset;
    const interval = EVERY_OPTIONS[plan.every];
    if (interval.kind === "days") {
        return Array.from({ length: plan.count }, (_, index) => purchase + (index + 1) * interval.every);
    }
    if (interval.kind === "months") {
        return Array.from({ length: plan.count }, (_, index) => addMonths(purchase, (index + 1) * interval.every));
    }
    const dates = [nextSlot(purchase, interval.days)];
    while (dates.length < plan.count) {
        dates.push(nextSlot(dates.at(-1) ?? purchase, interval.days));
    }
    return dates;
}

// Whether the six options can explain the dates, each the way generateSchedule lays it out from the first cuota.
function cadenceFits(days: readonly number[], every: EveryName): boolean {
    const [start] = days;
    if (start === undefined) {
        return false;
    }
    const interval = EVERY_OPTIONS[every];
    if (interval.kind === "days") {
        return days.every((day, index) => day === start + index * interval.every);
    }
    if (interval.kind === "months") {
        const { month, year } = civilOf(start);
        const anchor = Math.max(...days.map((day) => civilOf(day).date));
        return days.every((day, index) => {
            const target = new Date(Date.UTC(year, month + index, 1));
            const targetYear = target.getUTCFullYear();
            const targetMonth = target.getUTCMonth();
            return (
                day === dayFromCivil(targetYear, targetMonth, Math.min(anchor, monthLength(targetYear, targetMonth)))
            );
        });
    }
    let previous = start;
    for (const day of days.slice(1)) {
        previous = nextSlot(previous, interval.days);
        if (previous !== day) {
            return false;
        }
    }
    return true;
}

const isAmbiguous = (plan: TermsHistory): boolean =>
    EVERY_NAMES.filter((name) => cadenceFits(cuotaDaysOf(plan), name)).length > 1;

const cadenceConstructed = constructed.map((entry) => ({
    ...entry,
    enters: [isAmbiguous(entry.build()) ? "ambiguous" : "unique"],
}));

describe("termsFromPlan", () => {
    oracleProperty<TermsHistory, { count: number; upfront: { amount: number } | { share: number } }>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const terms = trace[0]?.value as Observed | undefined;
                    return terms === undefined
                        ? undefined
                        : [{ checkpoint: "terms", value: { ...terms, count: (terms.count ?? 0) + 1 } }];
                },
                history: fixed("a single cuota with nothing upfront"),
                law: "count and upfront share come back",
                name: "count off by one",
            },
        ],
        check: (_plan, observations, expected) => {
            const terms = observations.find(({ checkpoint }) => checkpoint === "terms")?.value as Observed | undefined;
            return (
                differs("terms", "count and upfront share come back", terms?.count, expected.count) ??
                differs("terms", "count and upfront share come back", terms?.upfront, expected.upfront) ??
                pass
            );
        },
        driver,
        histories: {
            arbitrary: histories,
            constructed,
            fixedSeeds: [1],
            runs: 150,
            measured: ["many-cuotas", "upfront"],
            states: [...states],
        },
        id: "installment-terms.count-and-upfront",
        law: {
            authority:
                'installment-terms.ts:42 `Only what the rows show for sure`; installment-terms.ts:34 `Cents rounding moves a saved ratio off its share ($33.33 of $100), so a near match takes the share itself`; installment-terms.test.ts "reads count, cadence and upfront share from a fortnightly plan" and "keeps a third upfront a third once cents rounding moved it"',
            limits: "Prices of one dollar or more in USD cents; below that, rounding moves the ratio past the share's tolerance (a $0.99 price at half upfront reads 0.51). The upfront shares are the known five.",
            statement:
                "For every plan generateSchedule built from a known upfront share (or none), a count of one to twelve and any cadence, termsFromPlan returns the count of cuotas and that same share, or an upfront amount of 0 when there is no upfront.",
        },
        model: (plan) => ({
            count: plan.count,
            upfront: plan.shareIndex === 0 ? { amount: 0 } : { share: SHARES[plan.shareIndex - 1] ?? 0 },
        }),
        owns: ["src/installment-terms.ts#termsFromPlan"],
        reached: reach,
    });

    oracleProperty<TermsHistory, EveryName | null>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const terms = trace[0]?.value as Observed | undefined;
                    return terms === undefined
                        ? undefined
                        : [{ checkpoint: "terms", value: { ...terms, every: "weekly" } }];
                },
                history: fixed("monthly bought on the 31st"),
                law: "cadence is never named wrongly",
                name: "weekly claimed for a monthly plan",
            },
        ],
        check: (plan, observations) => {
            const terms = observations.find(({ checkpoint }) => checkpoint === "terms")?.value as Observed | undefined;
            if (terms === undefined) {
                return violation(
                    "terms",
                    "termsFromPlan threw on rows it was built from",
                    "cadence is never named wrongly"
                );
            }
            const named = terms.every ?? null;
            return named === null || named === plan.every
                ? pass
                : violation(
                      "terms",
                      `rows built as ${plan.every} read back as ${named}`,
                      "cadence is never named wrongly",
                      {
                          actual: named,
                          expected: plan.every,
                      }
                  );
        },
        driver,
        histories: {
            arbitrary: histories,
            constructed,
            fixedSeeds: [1],
            runs: 200,
            measured: ["many-cuotas", "upfront"],
            states: [...states],
        },
        id: "installment-terms.cadence-never-wrong",
        law: {
            authority:
                'installment-terms.ts:42 `Only what the rows show for sure; a cadence the user edited away from every option is left out`; installment-terms.test.ts "keeps a plan bought on the 31st monthly when its first cuota is clamped" and "leaves the cadence out when an edited date fits no option"',
            limits: "The cadence a plan was generated with. It allows leaving the cadence out for any plan; the ambiguity law below asks for that when several options fit.",
            statement:
                "For every plan generateSchedule built from one of the six cadences, termsFromPlan either leaves the cadence out or names the cadence that built the rows.",
        },
        model: (plan) => (plan.count < 2 ? null : plan.every),
        owns: ["src/installment-terms.ts#termsFromPlan"],
        reached: reach,
    });

    oracleProperty<TermsHistory, { ambiguous: boolean }>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const terms = trace[0]?.value as Observed | undefined;
                    return terms === undefined
                        ? undefined
                        : [{ checkpoint: "terms", value: { ...terms, every: "fifteenthAndLast" } }];
                },
                history: fixed("two weekly cuotas, Jan 24 and Jan 31"),
                law: "an ambiguous cadence is left out",
                name: "a cadence named where two fit",
            },
        ],
        check: (_plan, observations, expected) => {
            const terms = observations.find(({ checkpoint }) => checkpoint === "terms")?.value as Observed | undefined;
            if (terms === undefined) {
                return violation(
                    "terms",
                    "termsFromPlan threw on rows it was built from",
                    "an ambiguous cadence is left out"
                );
            }
            return expected.ambiguous && terms.every !== null
                ? violation(
                      "terms",
                      `an ambiguous plan read back as ${terms.every}`,
                      "an ambiguous cadence is left out",
                      {
                          actual: terms.every,
                          expected: null,
                      }
                  )
                : pass;
        },
        driver,
        histories: {
            arbitrary: histories,
            constructed: cadenceConstructed,
            fixedSeeds: [1],
            runs: 200,
            states: ["ambiguous", "unique"],
        },
        id: "installment-terms.ambiguous-cadence",
        law: {
            authority:
                "Decision by Daniel (GitHub danestves), 2026-12-04: a cadence is returned only when it is the only one the dates fit, otherwise it is left out",
            limits: "The cadence a plan was generated with. A single cuota fits every cadence, so its cadence is left out.",
            statement:
                "For every plan generateSchedule built from one of the six cadences, when two or more cadences fit the cuota dates termsFromPlan leaves the cadence out.",
        },
        model: (plan) => ({ ambiguous: isAmbiguous(plan) }),
        owns: ["src/installment-terms.ts#termsFromPlan"],
        reached: (plan) => [isAmbiguous(plan) ? "ambiguous" : "unique"],
    });
});
