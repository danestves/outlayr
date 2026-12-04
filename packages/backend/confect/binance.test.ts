/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");

type Asset = "USDC" | "USDT";

const sellAd = (price: number, userType: "merchant" | "user", asset: Asset = "USDT") => ({
    advertiser: { monthOrderCount: 120, nickName: "seller", userType },
    asset,
    fiat: "VES",
    price,
});

type AdStub = unknown[] | { status: number };

function stubAdList(byAsset: Partial<Record<Asset, AdStub>>) {
    const fetchMock = vi.fn((_input: URL, _init?: RequestInit) => {
        const asset = new URL(String(_input)).searchParams.get("asset") as Asset | null;
        const stub = asset === null ? undefined : byAsset[asset];
        if (Array.isArray(stub)) {
            return Promise.resolve(Response.json({ code: "000000", data: { items: stub }, success: true }));
        }
        return Promise.resolve(new Response(null, { status: stub?.status ?? 500 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("binance.fetchRates", () => {
    it("replaces each stablecoin's day row with its highest merchant bid", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-30T12:00:00Z"));
        const t = convexTest(schema, modules);
        await t.run((ctx) =>
            ctx.db.insert("exchangeRates", {
                date: "2026-10-30",
                fetchedAt: 1,
                quote: "VES",
                rate: 990,
                rateType: "binance",
                source: "cotizave",
            })
        );
        const fetchMock = stubAdList({
            USDC: [sellAd(1200, "user", "USDC"), sellAd(995, "merchant", "USDC")],
            USDT: [
                sellAd(1000, "user"),
                sellAd(997.1, "merchant"),
                sellAd(998, "merchant"),
                { ...sellAd(1005, "merchant"), fiat: "COP" },
            ],
        });

        await t.action(internal.binance.fetchRates, {});

        const assets = fetchMock.mock.calls
            .map(([input]) => new URL(String(input)).searchParams.get("asset"))
            .toSorted();
        expect(assets).toStrictEqual(["USDC", "USDT"]);
        expect(new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get("tradeType")).toBe("SELL");

        const rows = await t.run((ctx) => ctx.db.query("exchangeRates").collect());
        expect(rows).toHaveLength(2);
        expect(rows.find((row) => row.rateType === "binance")).toMatchObject({
            date: "2026-10-30",
            quote: "VES",
            rate: 998,
            source: "binance",
        });
        expect(rows.find((row) => row.rateType === "binance_usdc")).toMatchObject({
            date: "2026-10-30",
            quote: "VES",
            rate: 995,
            source: "binance",
        });
    });

    it("keeps the prior row when no merchant ad is listed", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-30T12:00:00Z"));
        const t = convexTest(schema, modules);
        await t.run((ctx) =>
            ctx.db.insert("exchangeRates", {
                date: "2026-10-30",
                fetchedAt: 1,
                quote: "VES",
                rate: 996,
                rateType: "binance",
                source: "binance",
            })
        );
        const errorSpy = vi.spyOn(console, "error").mockReturnValue(undefined);
        stubAdList({ USDC: [], USDT: [sellAd(1000, "user"), sellAd(980.54, "user")] });

        await t.action(internal.binance.fetchRates, {});

        const rows = await t.run((ctx) => ctx.db.query("exchangeRates").collect());
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ fetchedAt: 1, rate: 996 });
        expect(errorSpy).toHaveBeenCalledWith("Binance P2P response for USDT contained no merchant ads");
        expect(errorSpy).toHaveBeenCalledWith("Binance P2P response for USDC contained no merchant ads");
    });

    it("values the other coin when one request fails", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-30T12:00:00Z"));
        const t = convexTest(schema, modules);
        const errorSpy = vi.spyOn(console, "error").mockReturnValue(undefined);
        stubAdList({ USDC: { status: 500 }, USDT: [sellAd(997, "merchant")] });

        await t.action(internal.binance.fetchRates, {});

        const rows = await t.run((ctx) => ctx.db.query("exchangeRates").collect());
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ quote: "VES", rate: 997, rateType: "binance", source: "binance" });
        expect(errorSpy).toHaveBeenCalledWith("Binance P2P fetch failed with HTTP 500");
    });
});
