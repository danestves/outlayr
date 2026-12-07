import { describe, expect, it } from "vite-plus/test";

import { descriptorKey, isMatchableKey, knowledgeKeys, merchantKey } from "./merchant-key";

describe("merchantKey across scripts", () => {
    it("keeps voiced marks and long vowels apart", () => {
        expect(merchantKey("ドトール")).not.toBe(merchantKey("トトール"));
        expect(merchantKey("ドトール")).not.toBe(merchantKey("トトル"));
    });

    it("folds halfwidth katakana to the fullwidth form", () => {
        expect(merchantKey("ﾄﾞﾄｰﾙ")).toBe(merchantKey("ドトール"));
    });

    it("drops invisible characters instead of keeping them as a name", () => {
        expect(merchantKey("\uFE0F\uFE0F\uFE0F")).toBe("");
        expect(merchantKey("\uFFA0\uFFA0")).toBe("");
    });
});

describe(isMatchableKey, () => {
    it("counts code points and lets two-character CJK keys through", () => {
        expect(isMatchableKey("쿠팡")).toBeTruthy();
        expect(isMatchableKey("ab")).toBeFalsy();
        expect(isMatchableKey("無印")).toBeTruthy();
        expect(isMatchableKey("𠮷")).toBeFalsy();
        expect(isMatchableKey("𠮷野")).toBeTruthy();
    });
});

describe(descriptorKey, () => {
    it.each([
        ["AIRBNB * HMASFW2JP2", "airbnb"],
        ["NYX*VenetisABEET", "venetis"],
        ["CARE4BAG AE", "care4bag"],
        ["SQ *BLUE BOTTLE COFFEE", "blue bottle coffee"],
        ["BLUE BOTTLE COFFEE #08761", "blue bottle coffee"],
        ["FIUMICINO AEROPORTO SS", "fiumicino aeroporto ss"],
        ["UBER *EATS PENDING", "uber eats pending"],
        ["PayPal", "paypal"],
        ["Panadería San José", "panaderia san jose"],
        ["ＰＡＹＰＡＬ＊無印　１２３４", "無印"],
    ])("%s decodes to %s", (raw, expected) => {
        expect(descriptorKey(raw)).toBe(expected);
    });
});

describe(knowledgeKeys, () => {
    it("files one answer under the raw name, the decoded descriptor and the merchant's own name", () => {
        expect(knowledgeKeys("NYX*VenetisABEET", "EUR", "Venetis Bakery")).toStrictEqual([
            "nyx venetisabeet|eur",
            "venetis|eur",
            "venetis bakery|eur",
        ]);
    });
});
