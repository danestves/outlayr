// Owns src/transfer-reconcile.ts: solveTransfer, transferLegs and transferGap against exact rational arithmetic.
// The model works in whole minor units and a rate of rn / 10^rs, rounding half-even only once at the end.
// Limits: magnitudes stay under 1e13 minor units; non-finite inputs, savedRate and the rate field are not modeled.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vite-plus/test";

import { solveTransfer, transferGap, transferLegs } from "./transfer-reconcile";
import type { TransferValues } from "./transfer-reconcile";

const DECIMALS = [0, 2, 3] as const;
type Decimals = (typeof DECIMALS)[number];

interface TransferHistory {
    arrived: number;
    arrivalDecimals: Decimals;
    destinationFee: number;
    rateDigits: number;
    rateScale: number;
    sendDecimals: Decimals;
    sent: number;
    sourceFee: number;
}

const transferHistories: fc.Arbitrary<TransferHistory> = fc.record({
    arrivalDecimals: fc.constantFrom(...DECIMALS),
    arrived: fc.integer({ max: 1_000_000, min: 0 }),
    destinationFee: fc.integer({ max: 300_000, min: 0 }),
    rateDigits: fc.integer({ max: 10_000, min: 0 }),
    rateScale: fc.constantFrom(0, 2, 4, 6),
    sendDecimals: fc.constantFrom(...DECIMALS),
    sent: fc.integer({ max: 1_000_000, min: 1 }),
    sourceFee: fc.integer({ max: 200_000, min: 0 }),
});

interface Ratio {
    denominator: bigint;
    numerator: bigint;
}

const ratio = (numerator: bigint, denominator: bigint): Ratio =>
    denominator < 0n ? { denominator: -denominator, numerator: -numerator } : { denominator, numerator };

const minus = (a: Ratio, b: Ratio): Ratio =>
    ratio(a.numerator * b.denominator - b.numerator * a.denominator, a.denominator * b.denominator);

const plus = (a: Ratio, b: Ratio): Ratio =>
    ratio(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);

const times = (a: Ratio, b: Ratio): Ratio => ratio(a.numerator * b.numerator, a.denominator * b.denominator);

const over = (a: Ratio, b: Ratio): Ratio => ratio(a.numerator * b.denominator, a.denominator * b.numerator);

const ten = (power: number): bigint => 10n ** BigInt(power);

interface Grid {
    ceil: number;
    even: number;
    floor: number;
}

const gridOf = (value: Ratio, decimals: number): Grid | null => {
    if (value.numerator < 0n) {
        return null;
    }
    const scaled = times(value, ratio(ten(decimals), 1n));
    const floor = scaled.numerator / scaled.denominator;
    const twice = 2n * (scaled.numerator % scaled.denominator);
    const exact = twice === 0n;
    const ceil = exact ? floor : floor + 1n;
    const evenPick =
        twice > scaled.denominator || (twice === scaled.denominator && floor % 2n === 1n) ? floor + 1n : floor;
    return { ceil: Number(ceil), even: Number(evenPick), floor: Number(floor) };
};

const quantities = (history: TransferHistory) => ({
    arrived: ratio(BigInt(history.arrived), ten(history.arrivalDecimals)),
    destinationFee: ratio(BigInt(history.destinationFee), ten(history.arrivalDecimals)),
    rate: ratio(BigInt(history.rateDigits), ten(history.rateScale)),
    sent: ratio(BigInt(history.sent), ten(history.sendDecimals)),
    sourceFee: ratio(BigInt(history.sourceFee), ten(history.sendDecimals)),
});

const RATE_DECIMALS = 6;

const fieldsOf = (history: TransferHistory) => {
    const one = quantities(history);
    const converted = minus(one.sent, one.sourceFee);
    const preFee = plus(one.arrived, one.destinationFee);
    const priced = history.rateDigits > 0;
    const rate =
        converted.numerator > 0n && preFee.numerator > 0n ? gridOf(over(preFee, converted), RATE_DECIMALS) : null;
    return {
        arrived: gridOf(minus(times(converted, one.rate), one.destinationFee), history.arrivalDecimals),
        destination: priced ? gridOf(minus(times(converted, one.rate), one.arrived), history.arrivalDecimals) : null,
        rate: rate !== null && rate.even > 0 ? rate : null,
        sent: priced ? gridOf(plus(over(preFee, one.rate), one.sourceFee), history.sendDecimals) : null,
        source: priced ? gridOf(minus(one.sent, over(preFee, one.rate)), history.sendDecimals) : null,
    };
};

const valuesOf = (history: TransferHistory): TransferValues => {
    const major = (minor: number, decimals: number) => Number(`${minor}e-${decimals}`);
    return {
        arrived: major(history.arrived, history.arrivalDecimals),
        fees: {
            destination: major(history.destinationFee, history.arrivalDecimals),
            source: major(history.sourceFee, history.sendDecimals),
        },
        rate: Number(`${history.rateDigits}e-${history.rateScale}`),
        sent: major(history.sent, history.sendDecimals),
    };
};

const inMinor = (value: number | null, decimals: number): number | null =>
    value === null ? null : Math.round(value * 10 ** decimals);

const observed = (observations: readonly { checkpoint: string; value: unknown }[], checkpoint: string): unknown[] =>
    observations.filter((one) => one.checkpoint === checkpoint).map((one) => one.value);

const guarded = (observe: (checkpoint: string, value: unknown) => void, run: () => void): void => {
    try {
        run();
    } catch (error) {
        observe("error", error instanceof Error ? error.message : String(error));
    }
};

const failedWith = (law: string, observations: readonly { checkpoint: string; value: unknown }[]) => {
    const [error] = observed(observations, "error");
    return error === undefined ? undefined : violation("error", `production threw: ${String(error)}`, law);
};

const observeSolutions = (history: TransferHistory, observe: (checkpoint: string, value: unknown) => void): void => {
    const values = valuesOf(history);
    const { arrivalDecimals, sendDecimals } = history;
    observe("arrived", inMinor(solveTransfer(values, "arrived", arrivalDecimals), arrivalDecimals));
    observe("destination", inMinor(solveTransfer(values, "destination", arrivalDecimals), arrivalDecimals));
    observe("sent", inMinor(solveTransfer(values, "sent", sendDecimals), sendDecimals));
    observe("rate", inMinor(solveTransfer(values, "rate", RATE_DECIMALS), RATE_DECIMALS));
    observe("source", inMinor(solveTransfer(values, "source", sendDecimals), sendDecimals));
};

const FIELDS = ["arrived", "destination", "rate", "sent", "source"] as const;

const isTie = (history: TransferHistory): boolean => {
    const one = quantities(history);
    const converted = minus(one.sent, one.sourceFee);
    const preFee = plus(one.arrived, one.destinationFee);
    const cases: [Ratio, number][] = [
        [minus(times(converted, one.rate), one.destinationFee), history.arrivalDecimals],
        [minus(times(converted, one.rate), one.arrived), history.arrivalDecimals],
        ...(history.rateDigits === 0
            ? []
            : ([
                  [plus(over(preFee, one.rate), one.sourceFee), history.sendDecimals],
                  [minus(one.sent, over(preFee, one.rate)), history.sendDecimals],
              ] as [Ratio, number][])),
    ];
    return cases.some(([value, decimals]) => {
        const scaled = times(value, ratio(ten(decimals), 1n));
        return scaled.numerator >= 0n && 2n * (scaled.numerator % scaled.denominator) === scaled.denominator;
    });
};

const transferStates = [
    "tie",
    "negative-need",
    "no-decimals",
    "three-decimals",
    "reconciled",
    "zero-rate",
    "empty-leg",
] as const;

const reachedStates = (history: TransferHistory) => {
    const grids = fieldsOf(history);
    return [
        ...(isTie(history) ? ["tie" as const] : []),
        ...(grids.arrived === null || grids.destination === null || grids.source === null
            ? ["negative-need" as const]
            : []),
        ...(history.sendDecimals === 0 && history.arrivalDecimals === 0 ? ["no-decimals" as const] : []),
        ...(history.sendDecimals === 3 || history.arrivalDecimals === 3 ? ["three-decimals" as const] : []),
        ...(grids.arrived?.even === history.arrived ? ["reconciled" as const] : []),
        ...(history.rateDigits === 0 ? ["zero-rate" as const] : []),
        ...(history.sent - history.sourceFee <= 0 || history.arrived + history.destinationFee <= 0
            ? ["empty-leg" as const]
            : []),
    ];
};

const base: TransferHistory = {
    arrivalDecimals: 2,
    arrived: 0,
    destinationFee: 0,
    rateDigits: 70,
    rateScale: 2,
    sendDecimals: 0,
    sent: 40,
    sourceFee: 0,
};

const constructedTransfers = [
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, arrived: 28 }),
        enters: ["reconciled", "no-decimals"] as const,
        name: "40 sent at 0.7 arrives as 28",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, arrived: 3, rateDigits: 33, sent: 10 }),
        enters: ["reconciled", "no-decimals"] as const,
        name: "10 sent at 0.33 arrives as 3 after rounding",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, rateDigits: 0 }),
        enters: ["zero-rate", "no-decimals"] as const,
        name: "a rate of zero",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, sourceFee: 40 }),
        enters: ["empty-leg", "no-decimals"] as const,
        name: "the whole send eaten by the fee",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, arrived: 0 }),
        enters: ["empty-leg", "no-decimals"] as const,
        name: "nothing arrives",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, sent: 45 }),
        enters: ["tie", "no-decimals"] as const,
        name: "45 sent at 0.7 is 31.5 arrived",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 0, arrived: 33, rateDigits: 440, sent: 1 }),
        enters: ["tie", "no-decimals"] as const,
        name: "33 arrived at 4.4 is 7.5 sent",
    },
    {
        build: (): TransferHistory => ({ ...base, arrivalDecimals: 3, arrived: 50_000, sent: 40, sourceFee: 5 }),
        enters: ["three-decimals", "negative-need"] as const,
        name: "arrival larger than the send can buy",
    },
];

describe("transfer solve", () => {
    for (const exact of [false, true]) {
        const law = exact
            ? "a solved field is the exact value rounded half-even at its currency's decimals"
            : "a solved field is one of the two minor units around the exact value";
        oracleProperty<TransferHistory, ReturnType<typeof fieldsOf>>({
            calibrations: [
                {
                    corrupt: (trace) =>
                        trace.map((one) =>
                            one.checkpoint === "arrived" && typeof one.value === "number"
                                ? { checkpoint: "arrived", value: one.value + 2 }
                                : one
                        ),
                    history: { constructed: "45 sent at 0.7 is 31.5 arrived" },
                    law,
                    name: "arrived two units off",
                },
            ],
            check: (_plan, observations, expected) => {
                const failure = failedWith(law, observations);
                if (failure !== undefined) {
                    return failure;
                }
                for (const field of FIELDS) {
                    const [value] = observed(observations, field);
                    const grid = expected[field];
                    if (grid === null) {
                        const verdict = differs(field, law, value, null);
                        if (verdict !== undefined) {
                            return verdict;
                        }
                    } else if (exact ? value !== grid.even : value !== grid.floor && value !== grid.ceil) {
                        return violation(field, `solved ${String(value)} for exact ${JSON.stringify(grid)}`, law);
                    }
                }
                return pass;
            },
            driver: (history, observe) => guarded(observe, () => observeSolutions(history, observe)),
            histories: {
                arbitrary: transferHistories,
                constructed: constructedTransfers,
                fixedSeeds: [1],
                runs: 150,
                states: [...transferStates],
            },
            id: exact ? "transfer.solve.half-even" : "transfer.solve.nearest-unit",
            law: {
                authority:
                    "round.ts:8 `Half-even on the exact decimal, not the binary double`; transfer-reconcile.ts:84 `The whole fee side would need to charge ... for the arrival to reconcile`; transfer-reconcile.test.ts solves arrived, sent, rate and fees.",
                limits: exact
                    ? "The arithmetic before rounding is in doubles, so exact half-unit ties can land one unit off."
                    : "Only the neighbourhood of the exact value is promised, not which neighbour.",
                statement: `For every send, arrival, fee pair and rate of up to 1e13 minor units in currencies of 0, 2 or 3 decimals, ${law}, and is null exactly when the exact value is negative.`,
            },
            model: fieldsOf,
            owns: ["src/transfer-reconcile.ts#solveTransfer"],
            reached: reachedStates,
            work: { ratio: 1.01 },
        });
    }
});

const signedEven = (value: Ratio, decimals: number): number => {
    const grid = gridOf(value.numerator < 0n ? ratio(-value.numerator, value.denominator) : value, decimals);
    return (value.numerator < 0n ? -1 : 1) * (grid?.even ?? 0);
};

const legsAndGap = (history: TransferHistory) => {
    const one = quantities(history);
    const fromAmount = history.sent - history.sourceFee;
    const toAmount = history.arrived + history.destinationFee;
    const reproduces = fieldsOf(history).arrived?.even === history.arrived;
    const need =
        history.rateDigits === 0
            ? ratio(0n, 1n)
            : minus(one.sent, over(plus(one.arrived, one.destinationFee), one.rate));
    return {
        gap: reproduces || history.rateDigits === 0 ? 0 : signedEven(need, history.sendDecimals) - history.sourceFee,
        legs: fromAmount > 0 && toAmount > 0 ? { fromAmount, toAmount } : null,
    };
};

type Part = "gap" | "legs";

const partLaw = (part: Part): string =>
    part === "legs"
        ? "the legs are the sent less its fee and the arrival plus its fee, in whole minor units"
        : "the gap is the exact source fee still needed, rounded half-even, less the source fee, in the sender's currency";

const partCalibration = (part: Part, history = "45 sent at 0.7 is 31.5 arrived") => ({
    corrupt: (trace: readonly { checkpoint: string; value: unknown }[]) =>
        trace.map((one) =>
            one.checkpoint === part
                ? { checkpoint: part, value: part === "gap" ? 1 : { fromAmount: 1, toAmount: 1 } }
                : one
        ),
    history: { constructed: history },
    law: partLaw(part),
    name: `${part} replaced`,
});

const partCheck =
    (part: Part) =>
    (
        _plan: unknown,
        observations: readonly { checkpoint: string; value: unknown }[],
        expected: ReturnType<typeof legsAndGap>
    ) =>
        failedWith(partLaw(part), observations) ??
        differs(part, partLaw(part), observed(observations, part)[0], expected[part]) ??
        pass;

const partDriver = (part: Part) => (history: TransferHistory, observe: (checkpoint: string, value: unknown) => void) =>
    guarded(observe, () => {
        const values = valuesOf(history);
        const { arrivalDecimals, sendDecimals } = history;
        if (part === "gap") {
            observe("gap", inMinor(transferGap(values, sendDecimals, arrivalDecimals), sendDecimals));
            return;
        }
        const legs = transferLegs(values, sendDecimals, arrivalDecimals);
        observe(
            "legs",
            legs === null
                ? null
                : {
                      fromAmount: inMinor(legs.fromAmount, sendDecimals),
                      toAmount: inMinor(legs.toAmount, arrivalDecimals),
                  }
        );
    });

const partHistories = {
    arbitrary: transferHistories,
    constructed: constructedTransfers,
    fixedSeeds: [1],
    runs: 150,
    states: [...transferStates],
};

describe("transfer legs", () => {
    oracleProperty<TransferHistory, ReturnType<typeof legsAndGap>>({
        calibrations: [partCalibration("legs")],
        check: partCheck("legs"),
        driver: partDriver("legs"),
        histories: partHistories,
        id: "transfer.legs",
        law: {
            authority:
                "transfer-reconcile.ts:105 transferLegs; transfer-reconcile.test.ts leg amounts net of each side's fee.",
            limits: "Sent and fee share the sender's decimals, arrival and fee the destination's.",
            statement: `For every transfer in currencies of 0, 2 or 3 decimals, ${partLaw("legs")}.`,
        },
        model: legsAndGap,
        owns: ["src/transfer-reconcile.ts#transferLegs"],
        reached: reachedStates,
        work: { ratio: 1.01 },
    });
});

describe("transfer gap", () => {
    oracleProperty<TransferHistory, ReturnType<typeof legsAndGap>>({
        calibrations: [partCalibration("gap")],
        check: partCheck("gap"),
        driver: partDriver("gap"),
        histories: partHistories,
        id: "transfer.gap",
        law: {
            authority:
                "transfer-reconcile.ts:127 `Always in the sender's currency: a loss is read in the money that left`; round.ts:8.",
            limits: "Exact half-unit ties inherit the double arithmetic of the solved fee.",
            statement: `For every transfer in currencies of 0, 2 or 3 decimals, ${partLaw("gap")}.`,
        },
        model: legsAndGap,
        owns: ["src/transfer-reconcile.ts#transferGap"],
        reached: reachedStates,
    });
});

describe("transfer gap at a tie", () => {
    oracleProperty<TransferHistory, ReturnType<typeof legsAndGap>>({
        calibrations: [partCalibration("gap", "a fee that lands on a half unit")],
        check: partCheck("gap"),
        driver: partDriver("gap"),
        histories: {
            arbitrary: transferHistories,
            constructed: [
                ...constructedTransfers,
                {
                    build: (): TransferHistory => ({
                        arrivalDecimals: 2,
                        arrived: 2,
                        destinationFee: 252_927,
                        rateDigits: 20,
                        rateScale: 0,
                        sendDecimals: 3,
                        sent: 336_127,
                        sourceFee: 12,
                    }),
                    enters: ["three-decimals", "tie"] as const,
                    name: "a fee that lands on a half unit",
                },
            ],
            fixedSeeds: [1],
            runs: 20,
            states: [...transferStates],
        },
        id: "transfer.gap.tie",
        law: {
            authority:
                "transfer-reconcile.ts:127 `Always in the sender's currency: a loss is read in the money that left`; round.ts:8.",
            limits: "Only the one tie is built; the arbitrary seldom reaches an exact half unit.",
            statement: `For every transfer in currencies of 0, 2 or 3 decimals, ${partLaw("gap")}.`,
        },
        model: legsAndGap,
        reached: reachedStates,
    });
});
