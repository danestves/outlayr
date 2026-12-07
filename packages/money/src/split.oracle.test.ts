// Owns src/split.ts and src/split-draft.ts: unallocated, isBalanced and the draft editor's edits, in exact minor units.
// The model is integer arithmetic: a typed part rounds half-even, the last other part absorbs, a removal joins it.
// Limits: NaN or infinite typed amounts, sub-minor totals and part identity with the input draft are not modeled.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vite-plus/test";

import { allocationsFor, isBalanced, unallocated } from "./split";
import type { Allocation } from "./split";
import { addPart, isRealSplit, openDraft, removePart, setPartAmount, setPartCategory } from "./split-draft";

const DECIMALS = [0, 2, 3] as const;
type Decimals = (typeof DECIMALS)[number];
const CATEGORIES = ["food", "home", "pets", null] as const;
type Category = (typeof CATEGORIES)[number];

const ACTION_KINDS = ["add", "remove", "set", "category"] as const;
interface DraftAction {
    category: Category;
    extra: number;
    index: number;
    kind: (typeof ACTION_KINDS)[number];
    minor: number;
}

interface DraftHistory {
    actions: DraftAction[];
    decimals: Decimals;
    initial: Category;
    total: number;
}

interface Part {
    amount: number;
    categoryId: Category;
}

interface Snapshot {
    balanced: boolean;
    parts: Part[];
    real: boolean;
    unallocated: number;
}

const draftActions = fc.array(
    fc.record({
        category: fc.constantFrom(...CATEGORIES),
        extra: fc.integer({ max: 9, min: 0 }),
        index: fc.integer({ max: 5, min: -1 }),
        kind: fc.constantFrom(...ACTION_KINDS),
        minor: fc.integer({ max: 3_000_000_000, min: -1000 }),
    }),
    { maxLength: 8 }
);

const draftHistories: fc.Arbitrary<DraftHistory> = fc.record({
    actions: draftActions,
    decimals: fc.constantFrom(...DECIMALS),
    initial: fc.constantFrom(...CATEGORIES),
    total: fc.integer({ max: 1_000_000_000, min: 0 }),
});

const asMajor = (minor: number, decimals: Decimals): number => minor / 10 ** decimals;

// The tenths of a minor unit the person typed, as the decimal they would have entered.
const typedMajor = ({ extra, minor }: DraftAction, decimals: Decimals): number =>
    (minor * 10 + extra) / 10 ** (decimals + 1);

const snapshotOf = (total: number, draft: readonly Allocation[], decimals: Decimals): Snapshot => ({
    balanced: isBalanced(total, draft, decimals),
    parts: draft.map(({ amount, categoryId }) => ({ amount, categoryId: categoryId as Category })),
    real: isRealSplit(draft),
    unallocated: unallocated(total, draft, decimals),
});

const driveDraft = ({ actions, decimals, initial, total }: DraftHistory, observe: (c: string, v: unknown) => void) => {
    const whole = asMajor(total, decimals);
    let draft = openDraft(whole, initial, decimals);
    observe("draft", snapshotOf(whole, draft, decimals));
    for (const action of actions) {
        switch (action.kind) {
            case "add": {
                draft = addPart(draft, action.category);
                break;
            }
            case "remove": {
                draft = removePart(draft, action.index, decimals);
                break;
            }
            case "set": {
                draft = setPartAmount(whole, draft, action.index, typedMajor(action, decimals), decimals);
                break;
            }
            default: {
                draft = setPartCategory(draft, action.index, action.category);
            }
        }
        observe("draft", snapshotOf(whole, draft, decimals));
    }
};

interface MinorPart {
    categoryId: Category;
    minor: number;
}

const halfEvenTenths = (tenths: number): number => {
    if (tenths <= 0) {
        return 0;
    }
    const whole = Math.floor(tenths / 10);
    const rest = tenths - whole * 10;
    if (rest === 5) {
        return whole % 2 === 0 ? whole : whole + 1;
    }
    return rest > 5 ? whole + 1 : whole;
};

const sumMinor = (parts: readonly MinorPart[]): number => parts.reduce((sum, part) => sum + part.minor, 0);

const snapshotOfMinor = (total: number, parts: readonly MinorPart[], decimals: Decimals): Snapshot => ({
    balanced: parts.length > 0 && total === sumMinor(parts),
    parts: parts.map(({ categoryId, minor }) => ({ amount: asMajor(minor, decimals), categoryId })),
    real: parts.length > 1,
    unallocated: asMajor(total - sumMinor(parts), decimals),
});

interface ModelRun {
    flags: Set<string>;
    snapshots: Snapshot[];
}

const modelDraft = ({ actions, decimals, initial, total }: DraftHistory): ModelRun => {
    const flags = new Set<string>();
    let parts: MinorPart[] = [{ categoryId: initial, minor: total }];
    const snapshots = [snapshotOfMinor(total, parts, decimals)];
    for (const action of actions) {
        const inRange = action.index >= 0 && action.index < parts.length;
        if (!inRange && action.kind !== "add") {
            flags.add("no-such-index");
        }
        switch (action.kind) {
            case "add": {
                parts.push({ categoryId: action.category, minor: 0 });
                break;
            }
            case "remove": {
                if (inRange) {
                    flags.add("removed");
                    const freed = parts[action.index]?.minor ?? 0;
                    const next = parts.filter((_, at) => at !== action.index);
                    parts = next.map((part, at) =>
                        at === next.length - 1 ? { ...part, minor: part.minor + freed } : part
                    );
                }
                break;
            }
            case "set": {
                if (inRange) {
                    const tenths = action.minor * 10 + action.extra;
                    if (tenths < 0) {
                        flags.add("negative-typed");
                    }
                    if (tenths > 0 && tenths % 10 === 5) {
                        flags.add("typed-on-a-tie");
                    }
                    if (parts.length === 1) {
                        flags.add("lone-part");
                    }
                    const typed = parts.map((part, at) =>
                        at === action.index ? { ...part, minor: halfEvenTenths(tenths) } : part
                    );
                    const absorber = action.index === typed.length - 1 ? typed.length - 2 : typed.length - 1;
                    if (absorber === typed.length - 2) {
                        flags.add("last-part-typed");
                    }
                    const others = typed.reduce((sum, part, at) => (at === absorber ? sum : sum + part.minor), 0);
                    if (absorber >= 0 && total - others < 0) {
                        flags.add("over-typed");
                    }
                    parts = typed.map((part, at) =>
                        at === absorber ? { ...part, minor: Math.max(0, total - others) } : part
                    );
                }
                break;
            }
            default: {
                if (inRange) {
                    parts = parts.map((part, at) =>
                        at === action.index ? { ...part, categoryId: action.category } : part
                    );
                }
            }
        }
        snapshots.push(snapshotOfMinor(total, parts, decimals));
    }
    return { flags, snapshots };
};

const draftStates = [
    "removed",
    "no-such-index",
    "negative-typed",
    "typed-on-a-tie",
    "lone-part",
    "last-part-typed",
    "over-typed",
] as const;

const set = (index: number, minor: number, extra = 0): DraftAction => ({
    category: null,
    extra,
    index,
    kind: "set",
    minor,
});
const add = (category: Category): DraftAction => ({ category, extra: 0, index: 0, kind: "add", minor: 0 });
const remove = (index: number): DraftAction => ({ category: null, extra: 0, index, kind: "remove", minor: 0 });

const draftConstructed = [
    {
        enters: ["removed"],
        history: {
            actions: [add("home"), set(0, 3000), add("pets"), remove(1)],
            decimals: 2,
            initial: "food",
            total: 8400,
        },
        name: "remove a middle part",
    },
    {
        enters: ["no-such-index"],
        history: { actions: [remove(4), set(5, 100), set(-1, 100)], decimals: 2, initial: "food", total: 8400 },
        name: "index that is not there",
    },
    {
        enters: ["negative-typed"],
        history: { actions: [add("home"), set(0, -1000)], decimals: 2, initial: "food", total: 4000 },
        name: "negative typed amount",
    },
    {
        enters: ["typed-on-a-tie"],
        history: { actions: [add("home"), set(0, 267, 5), set(0, 266, 5)], decimals: 2, initial: "food", total: 1000 },
        name: "2.675 and 2.665 at two decimals",
    },
    {
        enters: ["lone-part"],
        history: { actions: [set(0, 2500)], decimals: 2, initial: "food", total: 4000 },
        name: "set the only part",
    },
    {
        enters: ["last-part-typed"],
        history: { actions: [add("home"), add("pets"), set(2, 500)], decimals: 3, initial: "food", total: 10_005 },
        name: "type the last part of three",
    },
    {
        enters: ["over-typed"],
        history: { actions: [add("home"), add("pets"), set(1, 2400)], decimals: 0, initial: "food", total: 84 },
        name: "type more than is left",
    },
] satisfies { enters: readonly (typeof draftStates)[number][]; history: DraftHistory; name: string }[];

const guarded = (observe: (c: string, v: unknown) => void, run: () => void): void => {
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

const observed = (observations: readonly { checkpoint: string; value: unknown }[], checkpoint: string): unknown[] =>
    observations.filter((one) => one.checkpoint === checkpoint).map((one) => one.value);

const sameSnapshots = (
    law: string,
    observations: readonly { checkpoint: string; value: unknown }[],
    expected: Snapshot[]
) => differs("draft", law, observed(observations, "draft"), expected);

describe("split draft", () => {
    oracleProperty<DraftHistory, ModelRun>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const snaps = trace.map((one) => one.value as Snapshot);
                    const last = snaps.at(-1);
                    const first = last?.parts[0];
                    if (last === undefined || first === undefined) {
                        return undefined;
                    }
                    const moved = { ...last, parts: [{ ...first, amount: first.amount + 1 }, ...last.parts.slice(1)] };
                    return [...trace.slice(0, -1), { checkpoint: "draft", value: moved }];
                },
                history: { constructed: "remove a middle part" },
                law: "draft edit equals the edit in whole minor units",
                name: "a part is a unit too big",
            },
        ],
        check: (_plan, observations, expected) =>
            failedWith("draft edit equals the edit in whole minor units", observations) ??
            sameSnapshots("draft edit equals the edit in whole minor units", observations, expected.snapshots) ??
            pass,
        driver: (history, observe) => guarded(observe, () => driveDraft(history, observe)),
        work: { ratio: 1.01 },
        histories: {
            arbitrary: draftHistories,
            constructed: draftConstructed.map(({ enters, history, name }) => ({
                build: (): DraftHistory => history,
                enters,
                name,
            })),
            fixedSeeds: [1],
            runs: 150,
            states: [...draftStates],
        },
        id: "split.draft.minor-units",
        law: {
            authority:
                "split.ts:33 `The last other allocation absorbs the difference because it is the furthest from where the user is typing`; split-draft.ts:17 `Zero, not an even share, so adding a category never restates amounts the user already typed`; split-draft.ts:31-32 `The absorber is floored at zero and the draft may go unbalanced`; split-draft.ts:22 removePart hands the freed amount to the last part left (split-draft.test.ts `hands the freed amount to the last part left, so the draft stays saveable`); split.test.ts `ignores an index that is not there`, `refuses to make a part negative`, `leaves a lone part alone rather than balancing against nothing`; round.ts:8 `Half-even on the exact decimal, not the binary double (2.675 -> 2.68)`.",
            limits: "A NaN or infinite typed amount and a sub-minor total are not modeled. Whether parts are shared objects with the input draft is not observed.",
            statement:
                "For every total, every currency precision of 0, 2 or 3 decimals and every sequence of draft edits, each draft equals the one made by the same edits in whole minor units: a typed part is rounded half-even and floored at zero, the last other part takes the rest of the total (floored at zero), no other amount moves, a removed part's amount joins the last remaining part, an added part holds zero, an index that is not there changes nothing, and unallocated, isBalanced and isRealSplit read off the exact minor-unit difference.",
        },
        model: modelDraft,
        owns: ["src/split.ts", "src/split-draft.ts"],
        reached: (plan) => [...modelDraft(plan).flags],
    });
});

interface PartsHistory {
    decimals: Decimals;
    offset: number;
    parts: number[];
}

const partsHistories: fc.Arbitrary<PartsHistory> = fc.record({
    decimals: fc.constantFrom(...DECIMALS),
    offset: fc.constantFrom(0, 0, 0, 1, -1, 5, -5, 100_000),
    parts: fc.array(fc.integer({ max: 1_000_000_000_000, min: 0 }), { maxLength: 30 }),
});

const totalOf = ({ offset, parts }: PartsHistory): number =>
    Math.max(0, sumMinor(parts.map((minor) => ({ categoryId: null, minor }))) + offset);

const partsExpected = (history: PartsHistory) => {
    const total = totalOf(history);
    const sum = history.parts.reduce((all, minor) => all + minor, 0);
    return {
        balanced: history.parts.length > 0 && total === sum,
        unallocated: asMajor(total - sum, history.decimals),
    };
};

const partsStates = ["empty", "balanced", "under", "over", "many", "wide"] as const;

describe("split totals", () => {
    oracleProperty<PartsHistory, ReturnType<typeof partsExpected>>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const first = trace.find((one) => one.checkpoint === "unallocated");
                    return first === undefined
                        ? undefined
                        : trace.map((one) =>
                              one === first ? { checkpoint: "unallocated", value: (one.value as number) + 0.01 } : one
                          );
                },
                history: { constructed: "balanced to the cent" },
                law: "unallocated is the exact minor-unit difference",
                name: "a cent off",
            },
        ],
        check: (_plan, observations, expected) =>
            failedWith("unallocated is the exact minor-unit difference", observations) ??
            differs(
                "unallocated",
                "unallocated is the exact minor-unit difference",
                observed(observations, "unallocated")[0],
                expected.unallocated
            ) ??
            differs(
                "balanced",
                "isBalanced holds when there is a part and nothing is unallocated",
                observed(observations, "balanced")[0],
                expected.balanced
            ) ??
            pass,
        driver: (history, observe) =>
            guarded(observe, () => {
                const total = asMajor(totalOf(history), history.decimals);
                const allocations = history.parts.map((minor) => ({
                    amount: asMajor(minor, history.decimals),
                    categoryId: null,
                }));
                observe("unallocated", unallocated(total, allocations, history.decimals));
                observe("balanced", isBalanced(total, allocations, history.decimals));
            }),
        histories: {
            arbitrary: partsHistories,
            constructed: [
                {
                    build: (): PartsHistory => ({ decimals: 2, offset: 0, parts: [] }),
                    enters: ["empty"],
                    name: "no parts",
                },
                {
                    build: (): PartsHistory => ({ decimals: 2, offset: 0, parts: [2500, 1500] }),
                    enters: ["balanced"],
                    name: "balanced to the cent",
                },
                {
                    build: (): PartsHistory => ({ decimals: 3, offset: 5, parts: [10, 20, 30] }),
                    enters: ["under"],
                    name: "five thousandths short",
                },
                {
                    build: (): PartsHistory => ({ decimals: 0, offset: -5, parts: [10, 20, 30] }),
                    enters: ["over"],
                    name: "five over in a currency with no decimals",
                },
                {
                    build: (): PartsHistory => ({ decimals: 2, offset: 1, parts: Array.from({ length: 30 }, () => 7) }),
                    enters: ["many", "under"],
                    name: "thirty parts of seven cents",
                },
                {
                    build: (): PartsHistory => ({
                        decimals: 3,
                        offset: 0,
                        parts: [900_000_000_001, 999_999_999_999, 3],
                    }),
                    enters: ["wide", "balanced"],
                    name: "parts near a trillion minor units",
                },
            ],
            fixedSeeds: [1],
            runs: 150,
            states: [...partsStates],
        },
        id: "split.totals.exact",
        law: {
            authority:
                "split.ts:26 `Signed: positive is under-allocated, negative over`; split.test.ts `reports how far off a split is, with a sign`, `accepts parts that sum to the entry`, `refuses parts that fall short`; split.test.ts `balances a three-decimal currency at its own minor units`.",
            limits: "Totals and parts under 1e13 minor units and on the minor grid. A sub-minor total is not a law.",
            statement:
                "For every list of parts that are whole minor units, every total and every precision of 0, 2 or 3 decimals, unallocated is the exact difference of the total and the parts and isBalanced holds exactly when there is at least one part and that difference is zero.",
        },
        model: partsExpected,
        owns: ["src/split.ts#unallocated", "src/split.ts#isBalanced"],
        reached: (history) => {
            const total = totalOf(history);
            const sum = history.parts.reduce((all, minor) => all + minor, 0);
            return [
                ...(history.parts.length === 0 ? ["empty"] : []),
                ...(history.parts.length > 0 && total === sum ? ["balanced"] : []),
                ...(total > sum ? ["under"] : []),
                ...(total < sum ? ["over"] : []),
                ...(history.parts.length >= 20 ? ["many"] : []),
                ...(sum >= 1_000_000_000_000 ? ["wide"] : []),
            ];
        },
    });
});

interface ReadHistory {
    amount: number;
    category: Category;
    decimals: Decimals;
    explicit: { category: Category; minor: number }[];
}

const readHistories: fc.Arbitrary<ReadHistory> = fc.record({
    amount: fc.integer({ max: 1_000_000_000, min: 0 }),
    category: fc.constantFrom(...CATEGORIES),
    decimals: fc.constantFrom(...DECIMALS),
    explicit: fc.array(
        fc.record({ category: fc.constantFrom(...CATEGORIES), minor: fc.integer({ max: 1_000_000_000, min: 0 }) }),
        { maxLength: 4 }
    ),
});

const readExpected = ({ amount, category, decimals, explicit }: ReadHistory) => {
    const given: Part[] = explicit.map((one) => ({ amount: asMajor(one.minor, decimals), categoryId: one.category }));
    const weight = explicit.reduce((all, one) => all + one.minor, 0);
    const read: Part[] =
        explicit.length < 2 || weight === 0
            ? [{ amount: asMajor(amount, decimals), categoryId: category }]
            : explicit.map((one) => ({
                  amount: asMajor(
                      Number((BigInt(amount) * BigInt(one.minor) * 1_000_000n) / BigInt(weight)) / 1e6,
                      decimals
                  ),
                  categoryId: one.category,
              }));
    return { callerKept: given, read, real: explicit.length > 1 };
};

// A share that does not divide evenly differs from the model by float noise, far under a minor unit.
const settled = (read: unknown, expected: Part[]): unknown =>
    Array.isArray(read)
        ? read.map((one: Part, index) => {
              const wanted = expected[index]?.amount ?? Number.NaN;
              return Math.abs(one.amount - wanted) < 1e-5 ? { ...one, amount: wanted } : one;
          })
        : read;

const readState = (count: number): (typeof readStates)[number] => {
    if (count === 0) {
        return "implicit";
    }
    return count === 1 ? "single-explicit" : "explicit";
};

const readStates = ["implicit", "explicit", "single-explicit"] as const;

describe("split reading", () => {
    oracleProperty<ReadHistory, ReturnType<typeof readExpected>>({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((one) =>
                        one.checkpoint === "read"
                            ? { checkpoint: "read", value: [{ amount: 0, categoryId: "food" }] }
                            : one
                    ),
                history: { constructed: "two explicit parts" },
                law: "an entry reads as its amount shared by its explicit allocations or one implicit whole",
                name: "reads nothing",
            },
        ],
        check: (_plan, observations, expected) =>
            failedWith(
                "an entry reads as its amount shared by its explicit allocations or one implicit whole",
                observations
            ) ??
            differs(
                "read",
                "an entry reads as its amount shared by its explicit allocations or one implicit whole",
                settled(observed(observations, "read")[0], expected.read),
                expected.read
            ) ??
            differs(
                "caller",
                "the caller's allocations stay theirs",
                observed(observations, "caller")[0],
                expected.callerKept
            ) ??
            differs("real", "a split is real from two parts", observed(observations, "real")[0], expected.real) ??
            pass,
        driver: ({ amount, category, decimals, explicit }, observe) =>
            guarded(observe, () => {
                const given: Allocation[] = explicit.map((one) => ({
                    amount: asMajor(one.minor, decimals),
                    categoryId: one.category,
                }));
                const result = allocationsFor({ amount: asMajor(amount, decimals), categoryId: category }, given);
                observe(
                    "read",
                    result.map(({ amount: shown, categoryId }) => ({ amount: shown, categoryId }))
                );
                observe("real", isRealSplit(given));
                for (const one of result) {
                    one.amount = -1;
                }
                observe(
                    "caller",
                    given.map(({ amount: kept, categoryId }) => ({ amount: kept, categoryId }))
                );
            }),
        histories: {
            arbitrary: readHistories,
            constructed: [
                {
                    build: (): ReadHistory => ({ amount: 4000, category: "food", decimals: 2, explicit: [] }),
                    enters: ["implicit"],
                    name: "unsplit entry",
                },
                {
                    build: (): ReadHistory => ({
                        amount: 4000,
                        category: "food",
                        decimals: 2,
                        explicit: [
                            { category: "food", minor: 2500 },
                            { category: "home", minor: 1500 },
                        ],
                    }),
                    enters: ["explicit"],
                    name: "two explicit parts",
                },
                {
                    build: (): ReadHistory => ({
                        amount: 5000,
                        category: "food",
                        decimals: 2,
                        explicit: [
                            { category: "food", minor: 2500 },
                            { category: "home", minor: 1500 },
                        ],
                    }),
                    enters: ["explicit"],
                    name: "an amount moved after the split",
                },
                {
                    build: (): ReadHistory => ({
                        amount: 4000,
                        category: "food",
                        decimals: 3,
                        explicit: [{ category: null, minor: 4000 }],
                    }),
                    enters: ["single-explicit"],
                    name: "one explicit part",
                },
            ],
            fixedSeeds: [1],
            runs: 100,
            states: [...readStates],
        },
        id: "split.reading.implicit-whole",
        law: {
            authority:
                "split.ts:1 `An entry with fewer than two explicit allocations has one implicit allocation: its whole amount to its own categoryId`; split.ts `A bank or assistant edit can move the amount without its parts, so they weigh the amount instead of replacing it`; split-draft.ts `A single part is stored as no split: allocationsFor reads it as the implicit whole`.",
            limits: "Only the amounts and categories of the result are observed, not whether the objects are fresh beyond the caller's amounts staying put.",
            statement:
                "For every entry and every list of explicit allocations, allocationsFor reads one allocation of the entry's whole amount and own category when the list has fewer than two parts or they come to nothing and otherwise the entry's amount in proportion to the list's parts, whatever the caller does to the result afterwards leaves the caller's list as it was, and isRealSplit holds from two parts.",
        },
        model: readExpected,
        owns: ["src/split.ts#allocationsFor", "src/split-draft.ts#isRealSplit"],
        reached: ({ explicit }) => [readState(explicit.length)],
    });
});
