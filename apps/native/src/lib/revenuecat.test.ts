import * as Effect from "effect/Effect";
import type { CustomerInfo } from "react-native-purchases";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-native-purchases", () => ({
    INTRO_ELIGIBILITY_STATUS: {
        INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2,
        INTRO_ELIGIBILITY_STATUS_INELIGIBLE: 1,
        INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS: 3,
        INTRO_ELIGIBILITY_STATUS_UNKNOWN: 0,
    },
    LOG_LEVEL: { ERROR: "ERROR", WARN: "WARN" },
    __esModule: true,
    default: {
        addCustomerInfoUpdateListener: vi.fn(),
        checkTrialOrIntroductoryPriceEligibility: vi.fn(),
        configure: vi.fn(),
        getCustomerInfo: vi.fn(),
        getOfferings: vi.fn(),
        isAnonymous: vi.fn(),
        logIn: vi.fn(),
        logOut: vi.fn(),
        purchasePackage: vi.fn(),
        removeCustomerInfoUpdateListener: vi.fn(),
        restorePurchases: vi.fn(),
        setDisplayName: vi.fn(),
        setEmail: vi.fn(),
        setLogLevel: vi.fn(),
    },
}));

import Purchases, { INTRO_ELIGIBILITY_STATUS } from "react-native-purchases";

import { logOutUser, trialIneligible, trialMetadataOf } from "./revenuecat";

const purchases = vi.mocked(Purchases);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("logOutUser", () => {
    it("never calls logOut while the SDK user is anonymous, and reports the resulting entitlement", async () => {
        // SAFETY: only `entitlements.active` is read.
        const anonymousPro = { entitlements: { active: { pro: {} } } } as unknown as CustomerInfo;
        const loggedOut = { entitlements: { active: {} } } as unknown as CustomerInfo;
        purchases.isAnonymous.mockResolvedValue(true);
        purchases.getCustomerInfo.mockResolvedValue(anonymousPro);
        await expect(Effect.runPromise(logOutUser())).resolves.toBe(true);
        expect(purchases.logOut).not.toHaveBeenCalled();

        purchases.isAnonymous.mockResolvedValue(false);
        purchases.logOut.mockResolvedValue(loggedOut);
        await expect(Effect.runPromise(logOutUser())).resolves.toBe(false);
        expect(purchases.logOut).toHaveBeenCalledOnce();
    });
});

const offering = (metadata: unknown) => ({ metadata, offeringId: "trial", packages: [] });

describe("trialIneligible", () => {
    it("rules out only the products the store reports as ineligible or without an intro offer", async () => {
        purchases.checkTrialOrIntroductoryPriceEligibility.mockResolvedValue({
            eligible: { description: "", status: INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE },
            ineligible: { description: "", status: INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE },
            missing: {
                description: "",
                status: INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS,
            },
            unknown: { description: "", status: INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_UNKNOWN },
        });

        const ineligible = await Effect.runPromise(trialIneligible(["eligible", "ineligible", "missing", "unknown"]));

        expect(ineligible).toStrictEqual(new Set(["ineligible", "missing"]));
    });

    it("rules nobody out when the store cannot answer", async () => {
        purchases.checkTrialOrIntroductoryPriceEligibility.mockRejectedValue(new Error("offline"));

        const ineligible = await Effect.runPromise(trialIneligible(["pro"]));

        expect(ineligible).toStrictEqual(new Set());
    });
});

describe("trialMetadataOf", () => {
    it("reads the trial days and Play offer tag an experiment stores", () => {
        expect(trialMetadataOf(offering({ annual_trial_days: 3, play_offer_tag: "trial-3d" }))).toStrictEqual({
            annualTrialDays: 3,
            playOfferTag: "trial-3d",
        });
    });

    it("reads missing or malformed metadata as no trial instead of failing", () => {
        const malformed = [
            null,
            undefined,
            {},
            { annual_trial_days: 0 },
            { annual_trial_days: 2.5 },
            { annual_trial_days: "3" },
            { play_offer_tag: 7 },
        ];

        for (const metadata of malformed) {
            expect(trialMetadataOf(offering(metadata))).toStrictEqual({ annualTrialDays: null, playOfferTag: null });
        }
    });
});
