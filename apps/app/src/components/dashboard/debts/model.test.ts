import { ledgerGlance } from "@outlayr/money/ledger-view";
import { describe, expect, it } from "vite-plus/test";

import { prepareLedger } from "../../../lib/dashboard-series-ledger";
import type { LedgerBooks } from "../../../lib/ledger-books";
import { accountRows } from "../accounts/model";
import type { AccountRow } from "../accounts/model";
import {
    debtSchedule,
    debtsModel,
    dueBucket,
    dueGroups,
    dueRows,
    nextPayment,
    payWindow,
    payoffEndedOn,
    planLine,
    rowSections,
    standingOf,
} from "./model";
import type { DebtRow } from "./model";
import { outsideMove } from "./writes";
import type { DebtVerb } from "./writes";

const NOW = Date.parse("2026-11-08T15:00:00Z");

const envelope = (localId: string) => ({
    deletedAt: null,
    deviceId: "device",
    localId,
    seq: 1,
    updatedAt: 0,
    userId: "owner",
});

const move = (localId: string, verb: DebtVerb, amount: number, date: string) => ({
    ...envelope(localId),
    ...outsideMove(
        { exchangeRates: [] },
        { amount, date: Date.parse(date), note: localId, person: { currency: "USD", id: "elena" }, usd: null, verb },
        localId,
        0
    ).fields,
});

function elena(moves: ReturnType<typeof move>[], goals: unknown[] = []) {
    const books = {
        accounts: [
            {
                ...envelope("elena"),
                currency: "USD",
                initialBalance: 0,
                initialBalanceDate: Date.parse("2026-06-01T12:00:00Z"),
                initialBalanceUsd: 0,
                kind: "person",
                name: "Elena",
            },
        ],
        appMeta: [{ key: "timeZone", value: "UTC" }],
        budgetPlans: [],
        budgets: [],
        categories: [],
        exchangeRates: [],
        installmentAllocations: [],
        installmentPlans: [],
        installments: [],
        mainBudget: [],
        outsideMoves: moves,
        outsidePayments: [],
        savingsGoals: goals,
        transactions: [],
        transfers: [],
    } as unknown as LedgerBooks;
    const ledger = prepareLedger(books, NOW);
    return { ledger, model: debtsModel(ledger, accountRows(ledger, ledgerGlance(books, NOW))) };
}

describe("debts model", () => {
    it("reads a loan paid back in part as owed, with each movement's label and the balance it left", () => {
        const { model } = elena([
            move("car", "borrowed", 1900, "2026-06-30T12:00:00Z"),
            move("july", "paidBack", 200, "2026-07-31T12:00:00Z"),
            move("august", "paidBack", 200, "2026-08-31T12:00:00Z"),
        ]);
        const [row] = model.youOwe;
        expect(row?.amount).toBe(1500);
        expect(row?.facts.movements.map(({ amount, balance, kind }) => ({ amount, balance, kind }))).toStrictEqual([
            { amount: -200, balance: 1500, kind: "paidBack" },
            { amount: -200, balance: 1700, kind: "paidBack" },
            { amount: 1900, balance: 1900, kind: "borrowed" },
        ]);
        expect(row?.facts).toMatchObject({
            added: { count: 1, total: 1900 },
            repaid: { count: 2, total: 400 },
            side: "youOwe",
            since: "2026-06-30",
        });
    });

    it("labels money back from someone who owed you as got paid back, and dates a settled debt by its last payment", () => {
        const { model } = elena([
            move("deposit", "lent", 200, "2026-10-12T12:00:00Z"),
            move("half", "gotPaidBack", 80, "2026-10-24T12:00:00Z"),
            move("rest", "gotPaidBack", 120, "2026-10-31T12:00:00Z"),
        ]);
        const [row] = model.settled;
        expect(row?.facts.movements.map((each) => each.kind)).toStrictEqual(["gotPaidBack", "gotPaidBack", "lent"]);
        expect(row?.facts).toMatchObject({ added: { total: 200 }, repaid: { total: 200 }, since: "2026-10-31" });
    });
});

describe("standing", () => {
    it("reads a float residue as settled", () => {
        expect(standingOf(0.1 + 0.2 - 0.3, "USD")).toBe("settled");
    });
});

describe("due dates", () => {
    const today = "2026-12-03";

    it("buckets a day into late, this week, later this month and later months", () => {
        expect(dueBucket("2026-11-30", today)).toBe("late");
        expect(dueBucket("2026-12-03", today)).toBe("thisWeek");
        expect(dueBucket("2026-12-09", today)).toBe("thisWeek");
        expect(dueBucket("2026-12-11", today)).toBe("laterThisMonth");
        expect(dueBucket("2027-01-02", today)).toBe("later");
        expect(dueBucket(null, today)).toBe("none");
    });

    const ledger = prepareLedger(
        {
            accounts: [],
            appMeta: [{ key: "timeZone", value: "UTC" }],
            budgetPlans: [],
            budgets: [],
            categories: [],
            exchangeRates: [],
            installmentPlans: [],
            installments: [],
            mainBudget: [],
            outsideMoves: [],
            outsidePayments: [],
            savingsGoals: [],
            transactions: [],
            transfers: [],
        } as unknown as LedgerBooks,
        NOW
    );

    const row = (
        name: string,
        amount: number,
        standing: "owesYou" | "youOwe",
        line: { behind?: number | null; perMonth: number; start: string; target: string } | null,
        currency = "USD"
    ) =>
        ({
            account: { balance: amount, currency, id: name, kind: "person", name },
            amount,
            card: false,
            facts: {},
            lastDay: "",
            line: line
                ? {
                      behind: line.behind ?? null,
                      endedOn: null,
                      fraction: 0.5,
                      goal: { startAmount: -amount },
                      pace: { monthsLeft: 5, perMonth: line.perMonth },
                      reached: false,
                      startDay: line.start,
                      targetDay: line.target,
                  }
                : null,
            standing,
            value: amount,
        }) as unknown as DebtRow;

    it("reads the next ask as the plan plus what is behind", () => {
        const [late] = dueRows(
            ledger,
            [row("Elena", 500, "youOwe", { behind: 20, perMonth: 100, start: "2026-06-30", target: "2027-02-28" })],
            today
        );
        expect(late).toMatchObject({ behind: 20, day: "2027-02-28", late: false, left: 500, next: 120 });
    });

    it("never asks for more than is left", () => {
        const [small] = dueRows(
            ledger,
            [row("Sam", 50, "youOwe", { perMonth: 100, start: "2026-09-01", target: "2027-06-30" })],
            today
        );
        expect(small?.next).toBe(50);
        const [soon] = dueRows(
            ledger,
            [row("Ana", 500, "youOwe", { behind: 20, perMonth: 100, start: "2026-09-01", target: "2026-12-20" })],
            today
        );
        expect(soon?.next).toBe(500);
    });

    it("keeps this window's scheduled asks in You pay, and only owed-to-you rows in You get", () => {
        const rows = dueRows(
            ledger,
            [
                row("Elena", 500, "youOwe", { behind: 20, perMonth: 100, start: "2026-11-01", target: "2027-03-31" }),
                row("Ana", 120, "owesYou", { perMonth: 120, start: "2026-11-01", target: "2026-12-30" }),
                row("Later", 200, "youOwe", { perMonth: 50, start: "2026-12-01", target: "2027-06-30" }),
                row("No plan", 90, "youOwe", null),
            ],
            today
        );
        const window = payWindow(ledger, rows, today, 30);
        expect(window.pay).toEqual({ count: 2, exact: true, late: 0, total: 170 });
        expect(window.get).toEqual({
            count: 1,
            exact: true,
            late: 0,
            next: { day: "2026-12-30", name: "Ana" },
            total: 120,
        });
    });

    it("reads the window from the schedule, not from the payoff target", () => {
        const day = "2026-01-05";
        const rows = dueRows(
            ledger,
            [row("Elena", 1500, "youOwe", { perMonth: 300, start: "2025-12-01", target: "2026-06-10" })],
            day
        );
        expect(payWindow(ledger, rows, day, 30).pay).toEqual({ count: 1, exact: true, late: 0, total: 300 });
        expect(nextPayment(rows, day)).toEqual({ day: "2026-01-10", name: "Elena" });
    });

    it("marks the window unknown when one of its amounts has no rate", () => {
        const rows = dueRows(
            ledger,
            [row("Elena", 500, "youOwe", { perMonth: 100, start: "2026-11-01", target: "2027-03-31" }, "EUR")],
            today
        );
        expect(payWindow(ledger, rows, today, 30).pay.exact).toBe(false);
    });

    it("counts a catch-up once, even when its target is still ahead", () => {
        const rows = dueRows(
            ledger,
            [row("Elena", 500, "youOwe", { behind: 30, perMonth: 100, start: "2026-11-01", target: "2026-12-20" })],
            today
        );
        expect(payWindow(ledger, rows, today).pay).toEqual({ count: 1, exact: true, late: 0, total: 500 });
    });

    it("counts a behind debt whose target sits past the window as late money, in the total and the count", () => {
        const rows = dueRows(
            ledger,
            [row("Elena", 500, "youOwe", { behind: 30, perMonth: 100, start: "2026-11-01", target: "2027-02-01" })],
            today
        );
        expect(payWindow(ledger, rows, today).pay).toEqual({ count: 2, exact: true, late: 130, total: 230 });
    });

    it("puts each day in one group, so a week row never repeats under its month", () => {
        const groups = dueGroups(
            dueRows(
                ledger,
                [
                    row("Ana", 100, "owesYou", { perMonth: 100, start: "2026-12-01", target: "2027-01-02" }),
                    row("Luis", 100, "owesYou", { perMonth: 100, start: "2026-12-01", target: "2027-01-15" }),
                ],
                "2026-12-29"
            ),
            "2026-12-29"
        );
        expect(
            groups.map((group) => [group.bucket, group.key, group.rows.map((item) => item.account.account.name)])
        ).toStrictEqual([
            ["thisWeek", "week", ["Ana"]],
            ["later", "2027-01", ["Luis"]],
        ]);
        expect(groups.flatMap((group) => group.rows.map((item) => item.account.account.id))).toStrictEqual([
            "Ana",
            "Luis",
        ]);
    });

    it("orders the dock by who owes exactly as the table groups it", () => {
        const rows = dueRows(
            ledger,
            [
                row("Ana", 100, "owesYou", { perMonth: 100, start: "2026-12-01", target: "2026-12-20" }),
                row("Luis", 100, "youOwe", { perMonth: 100, start: "2026-12-01", target: "2026-12-10" }),
                row("Zara", 100, "owesYou", { perMonth: 100, start: "2026-12-01", target: "2026-12-05" }),
            ],
            today
        );
        const order = (sort: "due" | "who") =>
            rowSections(rows, sort, false, today).flatMap((section) =>
                section.rows.map((item) => item.account.account.name)
            );
        expect(order("due")).toStrictEqual(["Zara", "Luis", "Ana"]);
        expect(order("who")).toStrictEqual(["Zara", "Ana", "Luis"]);
    });
});

describe("debt schedule", () => {
    const today = "2026-12-03";
    const ledger = prepareLedger(
        {
            accounts: [],
            appMeta: [{ key: "timeZone", value: "UTC" }],
            budgetPlans: [],
            budgets: [],
            categories: [],
            exchangeRates: [],
            installmentPlans: [],
            installments: [],
            mainBudget: [],
            outsideMoves: [],
            outsidePayments: [],
            savingsGoals: [],
            transactions: [],
            transfers: [],
        } as unknown as LedgerBooks,
        Date.parse("2026-12-03T15:00:00Z")
    );
    const row = (
        amount: number,
        line: { behind: number; perMonth: number; start: string; startAmount?: number | null; target: string }
    ) =>
        ({
            account: { balance: amount, currency: "USD", id: "elena", kind: "person", name: "Elena" },
            amount,
            card: false,
            facts: {},
            lastDay: "",
            line: {
                behind: line.behind,
                endedOn: null,
                fraction: 0.4,
                goal: line.startAmount === null ? {} : { startAmount: -(line.startAmount ?? amount) },
                pace: { monthsLeft: 3, perMonth: line.perMonth },
                reached: false,
                startDay: line.start,
                targetDay: line.target,
            },
            standing: "youOwe",
            value: amount,
        }) as unknown as DebtRow;
    const scheduleOf = (amount: number, line: Parameters<typeof row>[1], day = today) => {
        const [due] = dueRows(ledger, [row(amount, line)], day);
        if (!due) {
            throw new Error("no due row");
        }
        const schedule = debtSchedule(due, day);
        if (!schedule) {
            throw new Error("no schedule");
        }
        return schedule;
    };
    const monthsOf = (schedule: ReturnType<typeof scheduleOf>) =>
        schedule.rows.map((payment) => payment.day?.slice(0, 7) ?? null);

    it("lays Elena's paid-ahead plan over consecutive months and reads progress in money", () => {
        const schedule = scheduleOf(
            1500,
            { behind: 0, perMonth: 300, start: "2026-12-04", startAmount: 2000, target: "2027-04-30" },
            "2026-12-04"
        );
        expect(schedule.rows).toStrictEqual([
            { amount: 300, balance: 1200, catchUp: false, day: "2026-12-30" },
            { amount: 300, balance: 900, catchUp: false, day: "2027-01-30" },
            { amount: 300, balance: 600, catchUp: false, day: "2027-02-28" },
            { amount: 300, balance: 300, catchUp: false, day: "2027-03-30" },
            { amount: 300, balance: 0, catchUp: false, day: "2027-04-30" },
        ]);
        expect(schedule.rows.reduce((total, payment) => total + payment.amount, 0)).toBe(1500);
        expect(schedule.progress).toStrictEqual({ paid: 500, start: 2000 });
    });

    it("asks an expired plan's whole remainder as one late payment", () => {
        const day = "2026-12-04";
        const [due] = dueRows(
            ledger,
            [row(600, { behind: 0, perMonth: 100, start: "2026-10-15", target: "2026-11-15" })],
            day
        );
        if (!due) {
            throw new Error("no due row");
        }
        expect(debtSchedule(due, day)?.rows).toStrictEqual([{ amount: 600, balance: 0, catchUp: false, day: null }]);
        expect(payWindow(ledger, [due], day).pay).toMatchObject({ late: 600, total: 600 });
    });

    it("splits a late catch-up from the target month's due day", () => {
        const schedule = scheduleOf(
            500,
            { behind: 30, perMonth: 100, start: "2026-11-15", target: "2027-01-15" },
            "2026-12-20"
        );
        expect(schedule.rows).toStrictEqual([
            { amount: 130, balance: 370, catchUp: true, day: null },
            { amount: 370, balance: 0, catchUp: false, day: "2027-01-15" },
        ]);
        expect(schedule.rows.reduce((total, payment) => total + payment.amount, 0)).toBe(500);
    });

    it("folds the pace's rounding remainder into the last payment", () => {
        const schedule = scheduleOf(
            700,
            { behind: 0, perMonth: 700 / 12, start: "2026-06-04", startAmount: 1200, target: "2027-12-31" },
            "2026-12-04"
        );
        expect(schedule.rows).toHaveLength(12);
        expect(schedule.rows.at(-1)).toStrictEqual({ amount: 58.37, balance: 0, catchUp: false, day: "2027-11-30" });
    });

    it("never folds a whole payment into the last one as rounding residue", () => {
        const schedule = scheduleOf(0.03, {
            behind: 0,
            perMonth: 0.01,
            start: "2026-12-03",
            startAmount: 0.03,
            target: "2027-12-03",
        });
        expect(schedule.rows.map((payment) => payment.amount)).toStrictEqual([0.01, 0.01, 0.01]);
    });

    it("keeps a late catch-up undated even when it clears the balance in the target month", () => {
        const schedule = scheduleOf(
            500,
            { behind: 500, perMonth: 250, start: "2026-11-15", target: "2027-01-15" },
            "2026-12-20"
        );
        expect(schedule.rows).toStrictEqual([{ amount: 500, balance: 0, catchUp: true, day: null }]);
    });

    it("keeps a plan that clears early on its own month's due day", () => {
        const schedule = scheduleOf(150, {
            behind: 0,
            perMonth: 100,
            start: "2026-12-04",
            startAmount: 150,
            target: "2027-06-04",
        });
        expect(schedule.rows).toStrictEqual([
            { amount: 100, balance: 50, catchUp: false, day: "2026-12-04" },
            { amount: 50, balance: 0, catchUp: false, day: "2027-01-04" },
        ]);
    });

    it("marks only the first row of a behind plan as a catch-up", () => {
        const schedule = scheduleOf(600, {
            behind: 240,
            perMonth: 300,
            start: "2026-10-04",
            target: "2027-03-04",
        });
        expect(schedule.rows.map((payment) => payment.catchUp)).toStrictEqual([true, false]);
        expect(schedule.rows.reduce((total, payment) => total + payment.amount, 0)).toBe(600);
    });

    it("counts an ahead plan's rows once per month", () => {
        const schedule = scheduleOf(100, {
            behind: 0,
            perMonth: 50,
            start: "2026-04-15",
            startAmount: 1200,
            target: "2027-03-15",
        });
        expect(schedule.rows).toHaveLength(2);
        expect(monthsOf(schedule)).toStrictEqual(["2026-12", "2027-01"]);
    });

    it("counts the ten-thousand plan's rows once per month", () => {
        const schedule = scheduleOf(1, {
            behind: 0,
            perMonth: 0.17,
            start: "2026-04-15",
            startAmount: 10_000,
            target: "2027-03-15",
        });
        expect(schedule.rows).toHaveLength(4);
        expect(monthsOf(schedule)).toStrictEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
    });

    it("leaves progress unknown when the plan's starting amount is missing", () => {
        const schedule = scheduleOf(600, {
            behind: 0,
            perMonth: 300,
            start: "2026-10-04",
            startAmount: null,
            target: "2027-03-04",
        });
        expect(schedule.progress).toBeNull();
    });

    it("reads the same row count in the list and the dock", () => {
        const rows = dueRows(
            ledger,
            [
                row(1500, { behind: 0, perMonth: 375, start: "2026-12-04", startAmount: 2000, target: "2027-04-30" }),
                row(600, { behind: 240, perMonth: 300, start: "2026-10-05", startAmount: 600, target: "2027-03-04" }),
            ],
            today
        );
        expect(rows.map((item) => debtSchedule(item, today)?.rows.length)).toStrictEqual([2, 4]);
    });

    it("shows the schedule's first amount as the list's next ask", () => {
        const [item] = dueRows(
            ledger,
            [row(10.22, { behind: 0, perMonth: 10.21, start: "2026-12-03", target: "2027-06-03" })],
            today
        );
        if (!item) {
            throw new Error("no due row");
        }
        expect(item.next).toBe(10.22);
        expect(debtSchedule(item, today)?.rows[0]?.amount).toBe(10.22);
    });

    it("keeps every cent of a twenty-five-year plan's schedule", () => {
        const schedule = scheduleOf(
            30_000,
            { behind: 0, perMonth: 100, start: "2026-01-01", target: "2051-01-10" },
            "2026-01-05"
        );
        expect(schedule.rows.reduce((total, payment) => total + payment.amount, 0)).toBe(30_000);
        expect(schedule.rows.at(-1)?.balance).toBe(0);
    });

    it("folds what the pace cannot clear before the target into the last row", () => {
        const schedule = scheduleOf(
            30_000,
            { behind: 0, perMonth: 10, start: "2026-01-01", target: "2051-01-10" },
            "2026-01-05"
        );
        expect(schedule.rows.reduce((total, payment) => total + payment.amount, 0)).toBe(30_000);
        expect(schedule.rows.at(-1)).toMatchObject({ balance: 0 });
    });

    it("closes a plan past the row cap on its real target day", () => {
        const schedule = scheduleOf(
            121_200,
            { behind: 0, perMonth: 100, start: "2026-01-05", target: "2127-01-10" },
            "2026-01-05"
        );
        expect(schedule.rows.length).toBe(1201);
        expect(schedule.rows.at(-1)).toStrictEqual({
            amount: 1200,
            balance: 0,
            catchUp: false,
            day: "2127-01-10",
        });
        expect(schedule.rows.at(-2)?.balance).toBe(1200);
        expect(schedule.rows.reduce((total, payment) => total + payment.amount, 0)).toBe(121_200);
    });
});

describe("plan pace", () => {
    const now = Date.parse("2026-11-15T15:00:00Z");
    const books = {
        accounts: [],
        appMeta: [{ key: "timeZone", value: "UTC" }],
        budgetPlans: [],
        budgets: [],
        categories: [],
        exchangeRates: [],
        installmentPlans: [],
        installments: [],
        mainBudget: [],
        outsideMoves: [],
        outsidePayments: [],
        savingsGoals: [
            {
                ...envelope("plan"),
                accountId: "elena",
                currency: "USD",
                dateCreated: Date.parse("2026-06-15T12:00:00Z"),
                startAmount: -600,
                startAmountUsd: -600,
                targetAmount: 0,
                targetDate: Date.parse("2027-08-16T12:00:00Z"),
            },
        ],
        transactions: [],
        transfers: [],
    } as unknown as LedgerBooks;
    const paceIn = (tz: string) => {
        const before = process.env.TZ;
        process.env.TZ = tz;
        try {
            const ledger = prepareLedger(books, now);
            const row = { balance: -600, currency: "USD", id: "elena", name: "Elena" } as AccountRow;
            const line = planLine(ledger, row, []);
            return { behind: line?.behind, monthsLeft: line?.pace?.monthsLeft };
        } finally {
            if (before === undefined) {
                delete process.env.TZ;
            } else {
                process.env.TZ = before;
            }
        }
    };

    it("counts the same months and the same shortfall whatever zone the process runs in", () => {
        const utc = paceIn("UTC");
        expect(utc.monthsLeft).toBe(9);
        expect(utc.behind).toBeGreaterThan(0);
        expect(paceIn("America/New_York")).toEqual(utc);
        expect(paceIn("Atlantic/Azores")).toEqual(utc);
    });
});

describe("payoff end day", () => {
    const owed = [{ amount: 500, day: "2026-09-01" }];

    it("ends on the day the balance came back to zero", () => {
        const paid = [...owed, { amount: -200, day: "2026-09-15" }, { amount: -300, day: "2026-10-01" }];
        expect(payoffEndedOn(-500, "2026-09-01", paid, "USD")).toBe("2026-10-01");
    });

    it("still ends when the last payment and a new loan land the same day", () => {
        const again = [...owed, { amount: -500, day: "2026-10-01" }, { amount: 300, day: "2026-10-01" }];
        expect(payoffEndedOn(-500, "2026-09-01", again, "USD")).toBe("2026-10-01");
    });

    it("ends an unknown-start plan the day its debt reaches zero", () => {
        const paid = [
            { amount: 600, day: "2026-09-01" },
            { amount: -600, day: "2026-10-01" },
        ];
        expect(payoffEndedOn(0, "2026-09-01", paid, "USD")).toBe("2026-10-01");
    });

    it("ignores the zero it starts on when the direction is inferred", () => {
        expect(payoffEndedOn(0, "2026-09-01", [{ amount: 600, day: "2026-09-02" }], "USD")).toBeNull();
    });

    it("ends an unknown-start plan that opens on a loan from before its start", () => {
        const paid = [
            { amount: 600, day: "2026-09-01" },
            { amount: -600, day: "2026-10-01" },
        ];
        expect(payoffEndedOn(0, "2026-09-02", paid, "USD")).toBe("2026-10-01");
    });

    it("keeps an unknown-start plan open after a partial repayment", () => {
        const partial = [
            { amount: 600, day: "2026-09-01" },
            { amount: -100, day: "2026-09-15" },
        ];
        expect(payoffEndedOn(0, "2026-09-01", partial, "USD")).toBeNull();
    });

    it("stays open while anything is owed", () => {
        expect(payoffEndedOn(-500, "2026-09-01", [...owed, { amount: -499, day: "2026-10-01" }], "USD")).toBeNull();
    });
});

describe("a plan with no starting amount", () => {
    const plan = {
        ...envelope("plan"),
        accountId: "elena",
        currency: "USD",
        dateCreated: Date.parse("2026-09-01T12:00:00Z"),
        startAmountUsd: null,
        targetAmount: 0,
        targetDate: Date.parse("2027-01-08T12:00:00Z"),
    };

    it("reads no shortfall and asks the plan's pace as its first payment", () => {
        const { ledger, model } = elena([move("loan", "borrowed", 600, "2026-09-01T12:00:00Z")], [plan]);
        const [row] = model.youOwe;
        if (!row) {
            throw new Error("no debt row");
        }
        expect(row.line?.behind).toBeNull();
        expect(row.line?.pace).toStrictEqual({ monthsLeft: 2, perMonth: 300 });
        const [due] = dueRows(ledger, [row], ledger.today);
        if (!due) {
            throw new Error("no due row");
        }
        expect(due).toMatchObject({ behind: 0, next: 300 });
        expect(debtSchedule(due, ledger.today)?.rows[0]).toMatchObject({ amount: 300, catchUp: false });
    });

    it("ends the plan on the day the debt reaches zero", () => {
        const moves = [
            move("loan", "borrowed", 600, "2026-09-01T12:00:00Z"),
            move("settled", "paidBack", 600, "2026-10-05T12:00:00Z"),
        ];
        const { model } = elena(moves, [plan]);
        expect(model.settled[0]?.line?.endedOn).toBe("2026-10-05");
    });
});
