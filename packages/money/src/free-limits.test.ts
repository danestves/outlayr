import { describe, expect, it } from "vite-plus/test";

import {
    blocksNewBudget,
    blocksNewCurrency,
    blocksSavedCurrency,
    countedCurrenciesUsed,
    fillsFullCap,
    freeAccountsUsed,
    fullAccountCaps,
} from "./free-limits";

describe("blocksNewBudget", () => {
    it("blocks a category that has no budget yet once the cap is reached", () => {
        expect(blocksNewBudget("groceries", ["rent", "transport"], true)).toBeTruthy();
    });

    it("never blocks editing a budget that already exists", () => {
        expect(blocksNewBudget("rent", ["rent", "transport"], true)).toBeFalsy();
    });

    it("never blocks the overall budget, which is a singleton rather than a slot", () => {
        expect(blocksNewBudget(null, ["rent", "transport"], true)).toBeFalsy();
    });
});

const bank = (currency: string, name = "Banesco") => ({ currency, kind: "asset", name });
const cashea = { currency: "USD", kind: "liability", name: "Cashea" };

describe("blocksNewCurrency", () => {
    it("lets a second currency in, and blocks a third", () => {
        expect(blocksNewCurrency(bank("VES"), [bank("USD")], true)).toBeFalsy();
        expect(blocksNewCurrency(bank("EUR"), [bank("USD"), bank("VES")], true)).toBeTruthy();
    });

    it("never blocks a currency the ledger already holds", () => {
        expect(blocksNewCurrency(bank("USD"), [bank("USD"), bank("VES"), bank("EUR")], true)).toBeFalsy();
    });

    it("blocks nothing while Pro is unlocked or unsellable", () => {
        expect(blocksNewCurrency(bank("EUR"), [bank("USD"), bank("VES")], false)).toBeFalsy();
    });

    it("lets a curated installment app bill in a currency past the cap", () => {
        expect(blocksNewCurrency(cashea, [bank("VES"), bank("EUR")], true)).toBeFalsy();
    });

    it("never lets a curated installment app claim a free currency", () => {
        expect(blocksNewCurrency(bank("EUR"), [cashea, bank("VES")], true)).toBeFalsy();
        expect(blocksNewCurrency(bank("EUR"), [cashea, bank("VES"), bank("COP")], true)).toBeTruthy();
    });

    it("never blocks a person's currency, nor lets a person claim one", () => {
        const pedro = { currency: "USD", kind: "person", name: "Pedro" };
        expect(blocksNewCurrency(pedro, [bank("VES"), bank("EUR")], true)).toBeFalsy();
        expect(blocksNewCurrency(bank("EUR"), [pedro, bank("VES")], true)).toBeFalsy();
    });

    it("counts a card's currency, and an asset named after an app", () => {
        const visa = { currency: "USD", kind: "liability", name: "Visa" };
        expect(blocksNewCurrency(bank("VES"), [visa, bank("EUR")], true)).toBeTruthy();
        expect(blocksNewCurrency(bank("VES"), [bank("USD", "Cashea"), bank("EUR")], true)).toBeTruthy();
    });
});

describe("fullAccountCaps", () => {
    const app = (name: string) => ({ kind: "liability", name });
    const person = (name: string) => ({ currency: "VES", kind: "person", name });

    it("blocks a third installment app on a free ledger", () => {
        expect(fullAccountCaps([app("Cashea")], true).installmentApps).toBeFalsy();
        expect(fullAccountCaps([app("Cashea"), app("Krece")], true).installmentApps).toBeTruthy();
    });

    it("keeps installment apps out of the four free accounts", () => {
        expect(fullAccountCaps([app("Cashea"), app("Krece"), bank("VES"), bank("USD")], true).accounts).toBeFalsy();
        expect(fullAccountCaps([bank("VES"), bank("USD"), bank("EUR"), bank("COP"), app("Visa")], true)).toStrictEqual({
            accounts: true,
            installmentApps: false,
        });
    });

    it("counts people with plain accounts", () => {
        const full = [bank("VES"), person("Ana"), person("Luis"), person("Eva")];
        expect(fullAccountCaps(full, true).accounts).toBeTruthy();
        expect(freeAccountsUsed(full, true)).toBe(4);
        expect(countedCurrenciesUsed(full)).toBe(1);
    });

    it("blocks nothing while Pro is unlocked or unsellable", () => {
        expect(fullAccountCaps([bank("VES"), bank("USD"), app("Cashea"), app("Krece")], false)).toStrictEqual({
            accounts: false,
            installmentApps: false,
        });
    });
});

const visa = { kind: "liability", name: "Visa" };
const bothFull = fullAccountCaps(
    [
        { kind: "asset", name: "Checking" },
        { kind: "asset", name: "Cash" },
        visa,
        cashea,
        { kind: "liability", name: "Klarna" },
        { kind: "asset", name: "Savings" },
        { kind: "asset", name: "Wallet" },
    ],
    true
);

describe("saving an account on a free ledger with both caps full", () => {
    it("caps an edit that moves an account from one cap to the other", () => {
        expect(fillsFullCap(bothFull, visa, cashea)).toBeTruthy();
        expect(fillsFullCap(bothFull, cashea, visa)).toBeTruthy();
    });
});

describe("saving an account's currency on a free ledger", () => {
    const checking = { currency: "USD", kind: "asset", name: "Checking" };
    const euros = { currency: "EUR", kind: "asset", name: "Euros" };
    const pounds = { currency: "GBP", kind: "asset", name: "Pounds" };

    it("claims the currency of an installment app renamed into a plain account", () => {
        const casheaVes = { ...cashea, currency: "VES" };
        expect(blocksSavedCurrency({ ...visa, currency: "VES" }, casheaVes, [checking, euros], true)).toBeTruthy();
    });

    it("lets a plain account keep its currency on a ledger already over the cap", () => {
        const savings = { currency: "VES", kind: "asset", name: "Savings" };
        expect(
            blocksSavedCurrency({ ...savings, name: "Ahorros" }, savings, [checking, euros, pounds], true)
        ).toBeFalsy();
    });
});
