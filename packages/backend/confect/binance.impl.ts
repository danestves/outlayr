import { FunctionImpl, GroupImpl } from "@confect/server";
import { USD_PEGGED_CODES } from "@outlayr/money/currency";
import type { UsdPeggedCode } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import refs from "./_generated/refs";
import databaseSchema from "./_generated/schema";
import { MutationRunner } from "./_generated/services";
import { bestMerchantBid, requestSellAds } from "./binance";
import type { BinanceError } from "./binance";
import spec from "./binance.spec";
import { outboundHttp } from "./lib/http";

const logFetchFailure = (error: BinanceError) =>
    error.reason === "transport" ? Console.error(error.message, error.cause) : Console.error(error.message);

const upsertCoinRate = Effect.fn("Binance.upsertCoinRate")(function* upsertCoinRate(coin: UsdPeggedCode) {
    const ads = yield* requestSellAds(coin).pipe(
        Effect.provide(outboundHttp),
        Effect.map(Option.some),
        Effect.catchTags({ BinanceError: (error) => logFetchFailure(error).pipe(Effect.as(Option.none())) })
    );
    if (Option.isNone(ads)) {
        return;
    }

    const rate = bestMerchantBid(ads.value);
    if (rate === undefined) {
        yield* Console.error(`Binance P2P response for ${coin} contained no merchant ads`);
        return;
    }

    const { runMutation } = yield* MutationRunner;
    const fetchedAt = yield* Clock.currentTimeMillis;
    yield* runMutation(refs.internal.exchangeRates.upsertRates, {
        date: utcDateString(fetchedAt),
        fetchedAt,
        rates: [{ quote: P2P_QUOTE, rate, rateType: P2P_RATE_TYPES[coin] }],
        source: "binance",
    });
});

const fetchRates = FunctionImpl.make(
    databaseSchema,
    spec,
    "fetchRates",
    Effect.fn("Binance.fetchRates")(function* fetchRates() {
        // One coin's failure must not cost the other its day's rate.
        for (const coin of USD_PEGGED_CODES) {
            yield* upsertCoinRate(coin);
        }
        return null;
    }, Effect.orDie)
);

export default GroupImpl.make(databaseSchema, spec).pipe(Layer.provide(fetchRates), GroupImpl.finalize);
