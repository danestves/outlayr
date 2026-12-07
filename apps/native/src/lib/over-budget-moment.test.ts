import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Effect from "effect/Effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { claimOverBudgetMoment as claim, overBudgetMomentKey } from "./over-budget-moment";

const claimOverBudgetMoment = (key: string) => Effect.runPromise(claim(key));

vi.mock("@react-native-async-storage/async-storage", async () => {
    vi.stubGlobal("jest", vi);
    return import("@react-native-async-storage/async-storage/jest/async-storage-mock");
});

describe("claimOverBudgetMoment", () => {
    it("keeps every budget that crosses at the same moment", async () => {
        const window = new Date("2026-11-01T00:00:00Z");
        const [fuel, dining] = await Promise.all([
            claimOverBudgetMoment(overBudgetMomentKey("fuel", window)),
            claimOverBudgetMoment(overBudgetMomentKey("dining", window)),
        ]);

        expect([fuel, dining]).toStrictEqual([true, true]);
        const saved = await AsyncStorage.getItem("outlayr.over-budget-seen");
        expect(saved).toContain(overBudgetMomentKey("fuel", window));
        expect(saved).toContain(overBudgetMomentKey("dining", window));
    });
});
