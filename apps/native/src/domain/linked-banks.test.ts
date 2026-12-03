import { DECEMBER_NOTICE_AT_MS } from "@outlayr/backend/confect/legal";
import { describe, expect, it } from "vite-plus/test";

import { balanceSignInFor, banksScreen, byInstitution, needsSignIn, repairFailure, repairTarget } from "./linked-banks";
import type { BankOverviewView, BanksScreenInput, LinkedBankAccount } from "./linked-banks";

function account(overrides: Partial<LinkedBankAccount> = {}): LinkedBankAccount {
    return {
        balance: null,
        balances: false,
        filedSeq: null,
        id: "bank-1" as LinkedBankAccount["id"],
        filesInto: null,
        institution: "Chase",
        kind: "cash",
        last4: "4417",
        linkedAt: 1,
        name: "Checking",
        pendingIds: [],
        provider: "stripe",
        pulledAt: null,
        status: "active",
        transactionsAsOf: null,
        transferLegs: [],
        transferLegsComplete: true,
        ...overrides,
    };
}

function input(overview: Partial<BankOverviewView>, overrides: Partial<BanksScreenInput> = {}): BanksScreenInput {
    return {
        mode: "list",
        overview: {
            kind: "ready",
            overview: { access: "allowed", accounts: [], balancesOpenAt: DECEMBER_NOTICE_AT_MS, ...overview },
        },
        bankingReady: true,
        personal: true,
        signedIn: true,
        syncOn: true,
        ...overrides,
    };
}

describe("banksScreen", () => {
    it("hides bank linking before launch, without a linkable provider, or signed out", () => {
        expect(banksScreen(input({ access: "unavailable", accounts: [account()] })).kind).toBe("hidden");
        expect(banksScreen(input({}, { bankingReady: false })).kind).toBe("hidden");
        expect(banksScreen(input({}, { signedIn: false })).kind).toBe("hidden");
    });

    it("keeps linked accounts listed after the plan lapses, with sync off, outside Personal", () => {
        const screen = banksScreen(
            input({ access: "plan", accounts: [account()] }, { personal: false, syncOn: false })
        );
        expect(screen.kind).toBe("list");
    });

    it("asks for the plan before sync, and sync before the Personal profile", () => {
        expect(banksScreen(input({ access: "plan" }, { personal: false, syncOn: false }))).toStrictEqual({
            gate: "free",
            kind: "gate",
        });
        expect(banksScreen(input({}, { personal: false, syncOn: false }))).toStrictEqual({
            gate: "sync",
            kind: "gate",
        });
        expect(banksScreen(input({}, { personal: false }))).toStrictEqual({ gate: "personal", kind: "gate" });
    });

    it("opens the link entry from the list even when accounts exist", () => {
        expect(banksScreen(input({ accounts: [account()] }, { mode: "link" }))).toStrictEqual({ kind: "entry" });
        expect(banksScreen(input({ access: "plan", accounts: [account()] }, { mode: "link" })).kind).toBe("gate");
    });
});

describe("byInstitution", () => {
    it("groups accounts under their bank, oldest link first", () => {
        const groups = byInstitution([
            account({ id: "a" as LinkedBankAccount["id"], institution: "Amex", linkedAt: 5, name: "Gold" }),
            account({ id: "b" as LinkedBankAccount["id"], institution: "Chase", linkedAt: 2, name: "Savings" }),
            account({ id: "c" as LinkedBankAccount["id"], institution: "Chase", linkedAt: 3, name: "Checking" }),
        ]);
        expect(groups.map((group) => [group.institution, group.accounts.map((row) => row.name)])).toStrictEqual([
            ["Chase", ["Checking", "Savings"]],
            ["Amex", ["Gold"]],
        ]);
    });
});

describe("balanceSignInFor", () => {
    const OPEN = DECEMBER_NOTICE_AT_MS;

    it("offers a sign in only once the phone's clock reaches the notice", () => {
        const lacking = account({ filesInto: "checking" });
        expect(balanceSignInFor(input({ accounts: [lacking] }).overview, "checking", OPEN - 1)).toBeNull();
        expect(
            balanceSignInFor(input({ accounts: [lacking], balancesOpenAt: OPEN + 1000 }).overview, "checking", OPEN)
        ).toBeNull();
        expect(balanceSignInFor({ kind: "loading" }, "checking", OPEN)).toBeNull();
        expect(balanceSignInFor(input({ accounts: [lacking] }).overview, "checking", OPEN)).toBe(lacking);
    });

    it("skips an account that already shares balances", () => {
        const granted = account({ balances: true, filesInto: "checking" });
        expect(balanceSignInFor(input({ accounts: [granted] }).overview, "checking", OPEN)).toBeNull();
    });

    it("skips an account that is not active", () => {
        const expired = account({ filesInto: "checking", status: "relink" });
        expect(balanceSignInFor(input({ accounts: [expired] }).overview, "checking", OPEN)).toBeNull();
    });

    it("stays quiet when two active accounts file into the ledger account", () => {
        const lacking = account({ filesInto: "checking" });
        const granted = account({ balances: true, filesInto: "checking", id: "bank-2" as LinkedBankAccount["id"] });
        expect(balanceSignInFor(input({ accounts: [lacking, granted] }).overview, "checking", OPEN)).toBeNull();
        const expired = account({ filesInto: "checking", id: "bank-3" as LinkedBankAccount["id"], status: "relink" });
        expect(balanceSignInFor(input({ accounts: [lacking, expired] }).overview, "checking", OPEN)).toBe(lacking);
    });

    it("finds the account filing into the one on screen", () => {
        const lacking = account({ filesInto: "checking" });
        const ready = input({ accounts: [lacking] }).overview;
        expect(balanceSignInFor(ready, "checking", OPEN)).toBe(lacking);
        expect(balanceSignInFor(ready, "savings", OPEN)).toBeNull();
    });
});

describe("repairTarget", () => {
    it("tells a stale repair id from no repair at all", () => {
        const linked = account();
        expect(repairTarget([linked], undefined)).toStrictEqual({ kind: "none" });
        expect(repairTarget([linked], linked.id)).toStrictEqual({ account: linked, kind: "found" });
        expect(repairTarget([linked], "gone")).toStrictEqual({ kind: "missing" });
    });
});

describe("repairFailure", () => {
    const repair = "bank-1" as LinkedBankAccount["id"];
    const added = ["bank-2" as LinkedBankAccount["id"]];

    it("fails an unfixed repair even when the link added another account", () => {
        expect(repairFailure({ added, kind: "linked", repaired: false }, repair)).toBe("unrepaired");
        expect(repairFailure({ added: [], kind: "linked", repaired: false }, repair)).toBe("expired");
        expect(repairFailure({ added, kind: "linked", repaired: true }, repair)).toBeNull();
        expect(repairFailure({ added, kind: "linked", repaired: false }, null)).toBeNull();
        expect(repairFailure({ kind: "failed" }, repair)).toBeNull();
    });
});

describe("needsSignIn", () => {
    it("finds an account whose bank sign-in expired", () => {
        const expired = account({ id: "x" as LinkedBankAccount["id"], status: "relink" });
        const ready = input({ accounts: [account(), expired] }).overview;
        expect(needsSignIn(ready)).toBe(expired);
        expect(needsSignIn({ kind: "loading" })).toBeNull();
    });
});
