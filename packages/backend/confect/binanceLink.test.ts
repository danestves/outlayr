/// <reference types="vite/client" />

import { LEDGER_CELLS_VERSION } from "@outlayr/money/ledger-cells";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { WithoutSystemFields } from "convex/server";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { keyedLocalId } from "./mcpEntries";
import { authenticatedAs, seedProUser } from "./test.helpers";
import type { SeededIdentity } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");
const NOW = Date.parse("2026-12-04T15:00:00Z");
const API_KEY = "A".repeat(64);
const SECRET = "B".repeat(64);

type TestClient = ReturnType<typeof setup>;
type Row<Table extends "accounts" | "categories"> = WithoutSystemFields<Doc<Table>>;

let seq = 0;
const envelope = (localId: string, userId: string) => {
    seq += 1;
    return { deletedAt: null, deviceId: "phone", localId, seq, updatedAt: 1, userId };
};

const categoryRow = (userId: string, localId: string, name: string, income = false): Row<"categories"> => ({
    ...envelope(localId, userId),
    color: null,
    dateCreated: null,
    emoji: null,
    icon: null,
    income,
    name,
    parentId: null,
    sortOrder: 0,
});

const accountRow = (userId: string, localId: string): Row<"accounts"> => ({
    ...envelope(localId, userId),
    currency: "USD",
    customColor: null,
    dateCreated: 0,
    emoji: null,
    icon: null,
    imageColor: null,
    imageKey: null,
    initialBalance: 0,
    initialBalanceDate: 0,
    initialBalanceUsd: 0,
    kind: "asset",
    name: "Checking",
    sortOrder: 0,
});

function setup() {
    const t = convexTest(schema, modules);
    revenuecatTest.register(t);
    return t;
}

const seedLedger = (t: TestClient, userId: string) =>
    t.run(async (ctx) => {
        await ctx.db.insert("categories", categoryRow(userId, "groceries", "Groceries"));
        await ctx.db.insert("accounts", accountRow(userId, "checking"));
        await ctx.db.insert("syncState", {
            cells: { building: false, run: 0, version: LEDGER_CELLS_VERSION },
            nextSeq: 1000,
            userId,
        });
    });

const restrictions = (overrides: Record<string, boolean> = {}) =>
    JSON.stringify({
        createTime: NOW,
        enableFixApiTrade: false,
        enableFixReadOnly: true,
        enableFutures: false,
        enableInternalTransfer: false,
        enableMargin: false,
        enablePortfolioMarginTrading: false,
        enableReading: true,
        enableSpotAndMarginTrading: false,
        enableVanillaOptions: false,
        enableWithdrawals: false,
        ipRestrict: false,
        permitsUniversalTransfer: false,
        ...overrides,
    });

const spotAccount = (uid = 4242, free = "10.5") =>
    JSON.stringify({
        accountType: "SPOT",
        balances: [{ asset: "USDT", free, locked: "0" }],
        uid,
    });

const p2pSell = JSON.stringify({
    code: "000000",
    data: [
        {
            amount: "5",
            asset: "USDT",
            createTime: NOW - 60_000,
            fiatSymbol: "Bs",
            orderNumber: "order-sell",
            orderStatus: "COMPLETED",
            payMethodName: "Pago Móvil",
            takerCommission: "0",
            totalPrice: "100",
            tradeType: "SELL",
        },
    ],
    message: "success",
    success: true,
    total: 1,
});

const verifyBodies: Record<string, string> = {
    "verify:account": spotAccount(),
    "verify:funding": "[]",
    "verify:restrictions": restrictions(),
};

const emptyP2P = JSON.stringify({ code: "000000", data: [], message: "success", success: true, total: 0 });
const emptyPay = JSON.stringify({ code: "000000", data: [], message: "success", success: true });
const emptyFiat = JSON.stringify({ code: "000000", data: [], message: "success", success: true, total: 0 });

const dataBody = (id: string, free = "10.5"): string => {
    if (id === "balances:spot") {
        return spotAccount(4242, free);
    }
    if (id === "balances:funding" || id.startsWith("dep:") || id.startsWith("wd:")) {
        return "[]";
    }
    if (id.startsWith("p2p:")) {
        return emptyP2P;
    }
    if (id.startsWith("pay:")) {
        return emptyPay;
    }
    if (id.startsWith("fiat:")) {
        return emptyFiat;
    }
    return "[]";
};

const linkIdOf = async (t: TestClient) => {
    const [row] = await t.run((ctx) => ctx.db.query("binanceLinks").collect());
    if (row === undefined) {
        throw new Error("expected a binanceLink row");
    }
    return row._id;
};

const nextRoundOrNull = (t: TestClient, identity: SeededIdentity, linkId: Awaited<ReturnType<typeof linkIdOf>>) =>
    authenticatedAs(t, identity).mutation(api.binanceLink.nextRound, {
        force: true,
        linkId,
    });

const nextRound = async (t: TestClient, identity: SeededIdentity, linkId: Awaited<ReturnType<typeof linkIdOf>>) => {
    const round = await nextRoundOrNull(t, identity, linkId);
    if (round === null) {
        throw new Error("expected a round");
    }
    return round;
};

const report = (
    t: TestClient,
    owner: SeededIdentity,
    linkId: Awaited<ReturnType<typeof linkIdOf>>,
    lease: string,
    bodies: Record<string, string>
) =>
    authenticatedAs(t, owner).action(api.binanceLink.report, {
        lease,
        linkId,
        responses: Object.entries(bodies).map(([id, body]) => ({
            body,
            id,
            retryAfter: null,
            status: 200,
        })),
    });

const fillBackfill = async (
    t: TestClient,
    owner: SeededIdentity,
    linkId: Awaited<ReturnType<typeof linkIdOf>>,
    free: string
) => {
    for (let turn = 0; turn < 40; turn += 1) {
        const round = await nextRoundOrNull(t, owner, linkId);
        if (round === null) {
            return;
        }
        const bodies = Object.fromEntries(round.requests.map((request) => [request.id, dataBody(request.id, free)]));
        await report(t, owner, linkId, round.lease, bodies);
    }
    throw new Error("backfill did not finish");
};

const localIdOf = (userId: string, key: string) => Effect.runPromise(keyedLocalId(userId, key));

describe("binanceLink", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("keeps another user out of nextRound, report and unlink", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const other = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        const round = await nextRound(t, owner, linkId);

        await expect(
            authenticatedAs(t, other).mutation(api.binanceLink.nextRound, { force: true, linkId })
        ).rejects.toThrow("Binance link not found");
        await expect(
            authenticatedAs(t, other).action(api.binanceLink.report, {
                lease: round.lease,
                linkId,
                responses: [],
            })
        ).rejects.toThrow("Binance link not found");
        await expect(authenticatedAs(t, other).mutation(api.binanceLink.unlink, { linkId })).resolves.toBeFalsy();
    });

    it("refuses a lease that is not the round's", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        await nextRound(t, owner, linkId);

        await expect(report(t, owner, linkId, "stale", verifyBodies)).rejects.toThrow(
            "The Binance round is no longer open"
        );
    });

    it("rejects a key with a trading permission and drops its grant", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        const round = await nextRound(t, owner, linkId);
        await report(t, owner, linkId, round.lease, {
            ...verifyBodies,
            "verify:restrictions": restrictions({ enableWithdrawals: true }),
        });

        const row = await t.run((ctx) => ctx.db.get(linkId));
        expect(row).toMatchObject({ problem: "notReadOnly", status: "rejected" });
        expect(row?.grant).toBeUndefined();
    });

    it("creates the USDT asset account and files into a ledger account in USDT", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        const round = await nextRound(t, owner, linkId);
        await report(t, owner, linkId, round.lease, verifyBodies);

        const row = await t.run((ctx) => ctx.db.get(linkId));
        const assets = await t.run((ctx) => ctx.db.query("bankAccounts").collect());
        const ledger = await t.run((ctx) => ctx.db.query("accounts").collect());
        const ledgerId = await localIdOf(owner.userId, `bank-account:binance:${linkId}:4242:USDT`);

        expect(row).toMatchObject({ status: "active", uid: "4242" });
        expect(assets).toMatchObject([
            {
                accountId: `${linkId}:4242:USDT`,
                balances: true,
                connection: linkId,
                currency: "USDT",
                institution: "Binance",
                kind: "cash",
                name: "Binance USDT",
                provider: "binance",
            },
        ]);
        expect(assets[0]?.grant).toBeUndefined();
        expect(ledger.find((account) => account.localId === ledgerId)).toMatchObject({
            currency: "USDT",
            name: "Binance USDT",
        });
    });

    it("files a P2P sell as an expense once, however often the page is reported", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        const verify = await nextRound(t, owner, linkId);
        await report(t, owner, linkId, verify.lease, verifyBodies);

        for (let turn = 0; turn < 2; turn += 1) {
            const round = await nextRound(t, owner, linkId);
            expect(round.requests.some((request) => request.id === "p2p:incremental:SELL")).toBeTruthy();
            await report(t, owner, linkId, round.lease, { "p2p:incremental:SELL": p2pSell });
        }

        const localId = await localIdOf(owner.userId, "bank:binance:p2p:order-sell");
        const ledgerId = await localIdOf(owner.userId, `bank-account:binance:${linkId}:4242:USDT`);
        const transactions = await t.run((ctx) =>
            ctx.db
                .query("transactions")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", localId))
                .collect()
        );
        const entries = await t.run((ctx) => ctx.db.query("bankEntries").collect());

        expect(transactions).toHaveLength(1);
        expect(transactions[0]).toMatchObject({
            accountId: ledgerId,
            amount: 5,
            currency: "USDT",
            income: false,
            note: "P2P · Bs 100 · Pago Móvil",
        });
        expect(entries.filter((entry) => entry.localId === localId)).toHaveLength(1);
    });

    it("anchors a 600 USDT balance with no activity once backfill completes", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        const verify = await nextRound(t, owner, linkId);
        await report(t, owner, linkId, verify.lease, { ...verifyBodies, "verify:account": spotAccount(4242, "600") });
        await fillBackfill(t, owner, linkId, "600");

        const ledgerId = await localIdOf(owner.userId, `bank-account:binance:${linkId}:4242:USDT`);
        const ledger = await t.run((ctx) =>
            ctx.db
                .query("accounts")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", ledgerId))
                .unique()
        );
        const asset = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) =>
                    q.eq("provider", "binance").eq("accountId", `${linkId}:4242:USDT`)
                )
                .unique()
        );

        expect(ledger).toMatchObject({ currency: "USDT", initialBalance: 600, initialBalanceUsd: null });
        expect(asset?.anchoredAt).toBeGreaterThanOrEqual(NOW);
        expect(asset?.balance).toMatchObject({ currency: "USDT", currentMinor: 60_000 });
    });

    it("keeps the stored balance when a balance snapshot comes back incomplete", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const linkId = await authenticatedAs(t, owner)
            .mutation(api.binanceLink.link, { apiKey: API_KEY, secret: SECRET })
            .then(() => linkIdOf(t));
        const verify = await nextRound(t, owner, linkId);
        await report(t, owner, linkId, verify.lease, { ...verifyBodies, "verify:account": spotAccount(4242, "600") });

        const round = await nextRound(t, owner, linkId);
        const bodies = Object.fromEntries(
            round.requests
                .filter((request) => request.id !== "balances:funding")
                .map((request) => [request.id, dataBody(request.id, "600")])
        );
        await report(t, owner, linkId, round.lease, bodies);

        const asset = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) =>
                    q.eq("provider", "binance").eq("accountId", `${linkId}:4242:USDT`)
                )
                .unique()
        );

        expect(asset?.balance).toMatchObject({ currency: "USDT", currentMinor: 60_000 });
    });
});
