import { describe, expect, it } from "vite-plus/test";

import { NO_FEES, savedRate, solveTransfer, transferGap, transferLegs } from "./transfer-reconcile";
import type { TransferValues } from "./transfer-reconcile";

const VES_DECIMALS = 2;
const USD_DECIMALS = 2;
const RATE_DECIMALS = 4;

function sourceFeeCase(overrides: Partial<TransferValues> = {}): TransferValues {
    return { arrived: 5400.15, fees: { destination: 0, source: 2.7 }, rate: 55.5, sent: 100, ...overrides };
}

describe("solveTransfer rounds a rate to the decimals it was asked for", () => {
    it("refuses a rate too small to survive the rounding it was asked for", () => {
        const tiny: TransferValues = { arrived: 1, fees: NO_FEES, rate: 0, sent: 1_000_000 };
        expect(solveTransfer(tiny, "rate", RATE_DECIMALS)).toBeNull();
    });
});

describe("solveTransfer refuses the unanswerable", () => {
    it("returns null rather than a non-finite figure", () => {
        expect(solveTransfer(sourceFeeCase({ rate: Number.POSITIVE_INFINITY }), "arrived", VES_DECIMALS)).toBeNull();
    });
});

describe("transferLegs stores movement and leaves the fee outside", () => {
    it("refuses a transfer whose source fee is the whole amount", () => {
        expect(
            transferLegs(
                sourceFeeCase({ fees: { destination: 0, source: 100 }, sent: 100 }),
                USD_DECIMALS,
                VES_DECIMALS
            )
        ).toBeNull();
    });
});

describe("savedRate", () => {
    it("reads a rate saved as the ten-decimal ratio of its legs at full precision", () => {
        expect(savedRate(228_196_944, 8954.32, 0.0000392394)).toBe(8954.32 / 228_196_944);
    });

    it("keeps a typed rate the legs do not reproduce", () => {
        expect(savedRate(160, 157_471.66, 957.1)).toBe(957.1);
    });
});

describe("transferGap surfaces the unexplained difference", () => {
    it("reports nothing when the difference is only the arrival rounded to its own cents", () => {
        const bolivares: TransferValues = { arrived: 27.68, fees: NO_FEES, rate: 1 / 36.1234, sent: 1000 };
        expect(transferGap(bolivares, VES_DECIMALS, USD_DECIMALS)).toBe(0);
    });

    it("reports nothing on its own arrival when that arrival sits on a half cent", () => {
        for (const entered of [
            { fees: NO_FEES, rate: 1 / 1031.52, sent: 128.94 },
            { fees: NO_FEES, rate: 36.5, sent: 1.05 },
        ]) {
            const arrived = solveTransfer({ ...entered, arrived: 0 }, "arrived", USD_DECIMALS) ?? 0;
            expect(transferGap({ ...entered, arrived }, USD_DECIMALS, USD_DECIMALS)).toBe(0);
        }
    });
});

describe("resolving a gap as a fee", () => {
    it("takes the dollars lost between Payoneer and a bolívar arrival from the sender", () => {
        const values: TransferValues = { arrived: 157_471.66, fees: NO_FEES, rate: 1031.52, sent: 160 };
        const source = solveTransfer(values, "source", USD_DECIMALS) ?? 0;
        const fees = { destination: 0, source };

        expect(transferGap(values, USD_DECIMALS, VES_DECIMALS)).toBe(7.34);
        expect(source).toBe(7.34);
        expect(transferGap({ ...values, fees }, USD_DECIMALS, VES_DECIMALS)).toBe(0);
        expect(transferLegs({ ...values, fees }, USD_DECIMALS, VES_DECIMALS)).toMatchObject({
            fromAmount: 152.66,
            toAmount: 157_471.66,
        });
    });
});
