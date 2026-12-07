import { describe, expect, it } from "vite-plus/test";

import { MoneyValidationError } from "./errors";
import { convertFromUsd } from "./round";

describe("golden vectors — convertFromUsd", () => {
    it("rejects a non-finite amount before applying the identity shortcut", () => {
        expect(() => convertFromUsd(Number.POSITIVE_INFINITY, 1, "USD")).toThrow(MoneyValidationError);
    });

    it("rejects a non-finite rate", () => {
        expect(() => convertFromUsd(100, Number.NaN, "EUR")).toThrow(MoneyValidationError);
    });
});
