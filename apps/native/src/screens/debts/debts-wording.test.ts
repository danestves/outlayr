import { describe, expect, it } from "vite-plus/test";

import type { Account } from "@/data/accounts-core";
import type { PayoffLine } from "@/data/payoff-plans";
import { debtsOverview } from "@/domain/debts";

import { debtSubtitle, payoffFacts } from "./debts-wording";

type Wording = Parameters<typeof debtSubtitle>[2];

const wording: Wording = {
    currency: "MXN",
    language: "es",
    showCents: true,
    t: ((key: string) => key) as Wording["t"],
};

function cards(...balances: number[]) {
    const rows = balances.map((balance, index) => ({
        account: { currency: "MXN", id: `card-${index}` } as Account,
        balance,
        exact: true,
        id: `card-${index}`,
        kind: "liability" as const,
        multiCurrency: false,
    }));
    return { ...debtsOverview(rows, "MXN"), due: null, installments: new Map() };
}

describe("a card's line on Debts", () => {
    it("says an overpaid card is in your favor, since its row shows the amount unsigned", () => {
        const debts = cards(3322.28);
        const [row] = debts.youOwe;
        if (row === undefined) {
            throw new Error("expected a card");
        }
        expect(debtSubtitle(row, debts, wording)).toStrictEqual({
            text: "debts.card.inFavor",
            tone: "income",
        });
    });

    it("stays quiet for a card you owe on", () => {
        const debts = cards(-6222.08);
        const [row] = debts.youOwe;
        if (row === undefined) {
            throw new Error("expected a card");
        }
        expect(debtSubtitle(row, debts, wording)).toStrictEqual({ text: null, tone: "muted" });
    });
});

describe("a payoff plan's per-month payment", () => {
    const line = (perMonth: number): PayoffLine => ({
        behind: null,
        endedOn: null,
        fraction: 0.1,
        goalId: "plan",
        pace: { monthsLeft: 7, perMonth },
        reached: false,
        targetDate: new Date(2027, 5, 1),
        tick: 0.1,
    });
    const amounts: Wording["t"] = (key, params) =>
        params?.amount === undefined ? key : `${key} ${String(params.amount)}`;

    it("rounds up to a whole unit when cents are hidden, so paying it finishes the debt", () => {
        const { plan } = payoffFacts(line(727.47), "USD", false, Date.now(), { language: "en", t: amounts });
        expect(plan).toContain("$728");
    });

    it("leaves a payment that is already whole alone", () => {
        const { plan } = payoffFacts(line(727), "USD", false, Date.now(), { language: "en", t: amounts });
        expect(plan).toContain("$727");
    });
});
