import { describe, expect, it } from "vite-plus/test";

import { EN } from "@/i18n/catalog";
import type { TranslateFn } from "@/i18n/context";
import { translate } from "@/i18n/translate";

import { isSignInCancellation, signInFailureMessage } from "./account";

const t: TranslateFn = (key, params) => translate(key, { catalog: EN, fallback: EN, params });

describe("sign-in cancellation", () => {
    it("does not swallow a real failure", () => {
        expect(isSignInCancellation({ code: "PLAY_SERVICES_NOT_AVAILABLE" })).toBe(false);
        expect(isSignInCancellation(new Error("network down"))).toBe(false);
        expect(isSignInCancellation("ERR_REQUEST_CANCELED")).toBe(false);
    });
});

describe("sign-in failure message", () => {
    it("reads a reset code checked for an unknown email as a wrong code, so the flow never confirms who has an account", () => {
        expect(signInFailureMessage({ code: "USER_NOT_FOUND", status: 400 }, t)).toBe(
            signInFailureMessage({ code: "INVALID_OTP", status: 400 }, t)
        );
    });
});
