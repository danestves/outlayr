import { expect, it } from "vite-plus/test";

import { decodeQuotes, parseRates } from "./rates";
import type { RateSlug } from "./rates";

const NOW = Date.parse("2026-11-03T20:00:00Z");

const read = (slug: RateSlug, body: unknown) => parseRates(slug, decodeQuotes(body), NOW);

const VENEZUELA = [
    {
        compra: null,
        fechaActualizacion: "2026-11-03T19:04:50.264Z",
        fuente: "paralelo",
        moneda: "USD",
        promedio: 1004.143982,
        venta: null,
    },
    {
        compra: null,
        fechaActualizacion: "2026-11-03T00:00:00-04:00",
        fuente: "oficial",
        moneda: "USD",
        promedio: 891.1054,
        venta: null,
    },
    {
        compra: null,
        fechaActualizacion: "2026-11-03T19:04:50.264Z",
        fuente: "paralelo",
        moneda: "EUR",
        promedio: 1153.41,
        venta: null,
    },
    {
        compra: null,
        fechaActualizacion: "2026-11-03T00:00:00-04:00",
        fuente: "oficial",
        moneda: "EUR",
        promedio: 985.2201,
        venta: null,
    },
];

const [, BCV] = VENEZUELA;

const ARGENTINA = [
    { casa: "oficial", compra: 1520, fechaActualizacion: "2026-11-03T16:00:00.000Z", moneda: "USD", venta: 1570 },
    { casa: "blue", compra: 1550, fechaActualizacion: "2026-11-03T19:02:00.000Z", moneda: "USD", venta: 1570 },
    { casa: "bolsa", compra: 1572, fechaActualizacion: "2026-11-03T19:02:00.000Z", moneda: "USD", venta: 1573.9 },
    { casa: "tarjeta", compra: 1976, fechaActualizacion: "2026-11-03T16:00:00.000Z", moneda: "USD", venta: 2041 },
];

it("keeps the BCV dollar and euro and the parallel dollar for Venezuela, never the parallel euro", () => {
    expect(read("dolar-bcv-hoy", VENEZUELA)).toEqual([
        {
            base: "USD",
            buy: null,
            dateOnly: true,
            kind: "bcv",
            rate: 891.1054,
            source: "https://www.bcv.org.ve/",
            updatedAt: "2026-11-03T00:00:00-04:00",
        },
        {
            base: "EUR",
            buy: null,
            dateOnly: true,
            kind: "bcvEur",
            rate: 985.2201,
            source: "https://www.bcv.org.ve/",
            updatedAt: "2026-11-03T00:00:00-04:00",
        },
        {
            base: "USD",
            buy: null,
            dateOnly: false,
            kind: "paralelo",
            rate: 1004.143982,
            source: "https://dolarapi.com/docs/venezuela/",
            updatedAt: "2026-11-03T19:04:50.264Z",
        },
    ]);
});

it("reads only the average for Venezuela, even when a row carries buy and sell prices", () => {
    const body = [
        { ...BCV, compra: 990, venta: 1004.32 },
        { ...BCV, compra: 1090, fuente: "paralelo", promedio: 1100, venta: 1110 },
    ];
    expect(read("dolar-bcv-hoy", body).map(({ buy, rate }) => [buy, rate])).toEqual([
        [null, 891.1054],
        [null, 1100],
    ]);
});

it("ignores rows in another currency or with a broken shape, and keeps the valid ones", () => {
    const body = [
        { ...BCV, moneda: "GBP", promedio: 960 },
        { ...BCV, fechaActualizacion: null, fuente: "paralelo" },
        { ...BCV, fuente: "paralelo", promedio: "1004.32" },
        BCV,
    ];
    expect(read("dolar-bcv-hoy", body).map(({ rate }) => rate)).toEqual([891.1054]);
});

it("reads Bolivia's Binance P2P and BCB quotes with buy and sell, the BCB one as a date", () => {
    const body = [
        { casa: "oficial", compra: 11.81, fechaActualizacion: "2026-11-03T00:00:00.000Z", moneda: "USD", venta: 11.81 },
        { casa: "binance", compra: 11.97, fechaActualizacion: "2026-11-03T19:02:09.713Z", moneda: "USD", venta: 12.01 },
    ];
    expect(read("dolar-hoy-bolivia", body).map(({ buy, dateOnly, kind, rate }) => [kind, buy, rate, dateOnly])).toEqual(
        [
            ["binance", 11.97, 12.01, false],
            ["bcb", 11.81, 11.81, true],
        ]
    );
});

it("takes the sell price as the rate in Argentina, keeps the buy price, and orders by the market's list", () => {
    const rates = read("dolar-hoy-argentina", ARGENTINA);
    expect(rates.map(({ buy, kind, rate }) => [kind, buy, rate])).toEqual([
        ["blue", 1550, 1570],
        ["oficial", 1520, 1570],
        ["mep", 1572, 1573.9],
        ["tarjeta", 1976, 2041],
    ]);
});

it("drops a quote with no usable price or older than its market allows, and keeps the rest", () => {
    expect(read("dolar-bcv-hoy", [{ ...BCV, promedio: null }])).toEqual([]);
    expect(read("dolar-bcv-hoy", [{ ...BCV, fechaActualizacion: "2026-10-20T00:00:00Z" }])).toEqual([]);
    expect(read("dolar-bcv-hoy", [{ ...BCV, fechaActualizacion: "2026-10-30T00:00:00-04:00" }])).toHaveLength(1);
    expect(
        read("dolar-bcv-hoy", [{ ...BCV, fechaActualizacion: "2026-10-20T00:00:00Z", promedio: 1 }, BCV]).map(
            ({ rate }) => rate
        )
    ).toEqual([891.1054]);
    expect(read("dolar-hoy-argentina", [{ ...ARGENTINA[1], fechaActualizacion: "2026-11-01T12:00:00Z" }])).toEqual([]);
    expect(read("dolar-hoy-argentina", [{ ...ARGENTINA[1], compra: 0 }]).map(({ buy, kind }) => [kind, buy])).toEqual([
        ["blue", null],
    ]);
});

it("falls back to the average when the sell price is not positive", () => {
    const body = [{ ...ARGENTINA[1], promedio: 1560, venta: 0 }];
    expect(read("dolar-hoy-argentina", body).map(({ kind, rate }) => [kind, rate])).toEqual([["blue", 1560]]);
});

it("rejects a body that is not a list, and drops rows without a timestamp", () => {
    expect(() => decodeQuotes({ error: "unavailable" })).toThrow();
    expect(decodeQuotes([{ fuente: "oficial", moneda: "USD" }])).toEqual([]);
});
